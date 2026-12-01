import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createSeed } from '../src/data/seed';
import { runAction } from '../src/domain/registry';
import { hashPassword } from './auth';
import { openStorage } from './storage';

// SQLite 저장소: 메모리 DB 객체 ↔ 테이블 왕복이 정확한지, DB 제약이 동작하는지
const dir = mkdtempSync(join(tmpdir(), 'parkdaegi-sql-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const T = 1_800_000_000_000;

describe('SQLite 저장소 (server/storage.ts)', () => {
  it('시드 + 전체 시나리오를 저장했다가 다시 읽으면 똑같다', () => {
    const file = join(dir, 'a.db');
    const s = openStorage(file);
    const db = createSeed(T);
    s.saveDB(db);
    const r = runAction(db, 'createRequest', [{ customerId: 'c1', storeId: 's1', date: '2030-01-01', time: '10:00', hours: 2, party: 3, memo: '메모', method: 'CARD' }], T + 1);
    runAction(db, 'acceptRequest', [r.request_id, 'a1'], T + 2);
    runAction(db, 'arrive', [r.request_id, 'a1', 9], T + 3);
    runAction(db, 'updateQueue', [r.request_id, 'a1', { queueNo: 4, etaMinutes: 15 }], T + 4);
    runAction(db, 'markReady', [r.request_id, 'a1'], T + 5);
    runAction(db, 'confirmComplete', [r.request_id, 'AGENT', 'a1'], T + 6);
    runAction(db, 'confirmComplete', [r.request_id, 'CUSTOMER', 'c1'], T + 7);
    runAction(db, 'submitReview', [r.request_id, 'c1', 5, ['친절해요']], T + 8);
    s.saveDB(db);
    s.close();

    const s2 = openStorage(file);
    expect(s2.loadDB()).toEqual(db);
    s2.close();
  });

  it('SQL 로 바로 조회할 수 있다 (분석용)', () => {
    const s = openStorage(join(dir, 'b.db'));
    s.saveDB(createSeed(T));
    const byStatus = s.sql.prepare('SELECT status, COUNT(*) n FROM queue_requests GROUP BY status ORDER BY status').all();
    expect(byStatus.length).toBeGreaterThan(0);
    const joined = s.sql.prepare('SELECT r.no, s.name, u.nickname FROM queue_requests r JOIN stores s USING (store_id) JOIN users u ON u.user_id = r.customer_id LIMIT 1').get();
    expect(joined).toHaveProperty('name');
    s.close();
  });

  it('DB 제약: 요청 하나에 매칭 2건은 거부되고 트랜잭션 전체가 취소된다 (LR-03)', () => {
    const s = openStorage(join(dir, 'c.db'));
    const db = createSeed(T);
    s.saveDB(db);
    const r = runAction(db, 'createRequest', [{ customerId: 'c1', storeId: 's1', date: '2030-01-01', time: '10:00', hours: 1, party: 2, memo: '', method: 'CARD' }], T + 1);
    s.saveDB(db);
    const bad = structuredClone(db);
    bad.matches.push({ match_id: 'mx1', request_id: r.request_id, agent_id: 'a1', accepted_at: T }, { match_id: 'mx2', request_id: r.request_id, agent_id: 'a2', accepted_at: T });
    bad.requests.find((x) => x.request_id === r.request_id)!.memo = '이 변경도 함께 취소되어야 함';
    expect(() => s.saveDB(bad)).toThrow(/UNIQUE/);
    const count = s.sql.prepare('SELECT COUNT(*) n FROM matches WHERE request_id = ?').get(r.request_id) as { n: number };
    expect(count.n).toBe(0);
    const memo = s.sql.prepare('SELECT memo FROM queue_requests WHERE request_id = ?').get(r.request_id) as { memo: string };
    expect(memo.memo).toBe('');
    s.close();
  });

  it('예전 JSON 파일(db.json · auth.json) 자동 가져오기', () => {
    const sub = mkdtempSync(join(dir, 'legacy-'));
    const db = createSeed(T);
    const { salt, hash } = hashPassword('secret1');
    writeFileSync(join(sub, 'db.json'), JSON.stringify(db));
    writeFileSync(join(sub, 'auth.json'), JSON.stringify({ credentials: { c1: { salt, hash } }, sessions: { tok: { user_id: 'c1', expires: Date.now() + 60_000 } } }));
    const s = openStorage(join(sub, 'parkdaegi.db'));
    expect(s.importLegacy(join(sub, 'db.json'), join(sub, 'auth.json'), db.version)).toBe(true);
    expect(s.loadDB()).toEqual(db);
    expect(s.auth.getCredential('c1')?.hash).toBe(hash);
    expect(s.auth.getSession('tok')?.user_id).toBe('c1');
    expect(s.importLegacy(join(sub, 'db.json'), join(sub, 'auth.json'), db.version)).toBe(false); // 두 번째는 건너뜀
    s.close();
  });
});
