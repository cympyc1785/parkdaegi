import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { createApi, type ApiOptions } from './app';

// Backend API 통합 테스트: 실제 HTTP 서버를 띄워 요청 (FR-01, LR-01, LR-03, LR-04, LR-05)
const dirs: string[] = [];
const servers: Server[] = [];
const apis: { close(): void }[] = [];
afterAll(() => {
  servers.forEach((s) => s.close());
  apis.forEach((a) => { try { a.close(); } catch { /* 이미 닫힘 */ } });
  dirs.forEach((d) => rmSync(d, { recursive: true, force: true }));
});

async function boot(opts: Partial<ApiOptions> = {}, dir = mkdtempSync(join(tmpdir(), 'parkdaegi-'))) {
  dirs.push(dir);
  const api = createApi({ dbFile: join(dir, 'parkdaegi.db'), demoMode: true, ...opts });
  apis.push(api);
  const s = createServer((req, res) => void api.handle(req, res));
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', () => r()));
  servers.push(s);
  const base = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
  const call = async (path: string, body?: unknown, token?: string) => {
    const r = await fetch(`${base}/api/${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, body: await r.json() };
  };
  const login = async (loginId: string, role: string, password = 'demo') => {
    const r = await call('auth/login', { loginId, password, role });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body.token as string;
  };
  const act = (token: string, name: string, ...args: unknown[]) => call(`actions/${name}`, { args }, token);
  return { s, dir, base, call, login, act };
}

const input = { customerId: 'c1', storeId: 's1', date: '2030-01-01', time: '10:00', hours: 1, party: 2, memo: '', method: 'KAKAOPAY' };

describe('시연 모드 (DEMO_MODE 기본값)', () => {
  it('로그인 없이는 데이터·동작 접근 불가 (401)', async () => {
    const { call } = await boot();
    expect((await call('db')).status).toBe(401);
    expect((await call('actions/createRequest', { args: [input] })).status).toBe(401);
    expect((await call('config')).body).toEqual({ demoMode: true, signup: 'open' });
  });

  it('데모 계정은 아무 비밀번호로 로그인, 역할이 다르면 거부', async () => {
    const { call, login } = await boot();
    expect(await login('customer@parkdaegi.kr', 'CUSTOMER', 'anything')).toMatch(/^[0-9a-f]{64}$/);
    expect((await call('auth/login', { loginId: 'customer@parkdaegi.kr', password: 'x', role: 'AGENT' })).status).toBe(401);
  });

  it('동시 수락: 정확히 한 명만 성공, 나머지는 409 (LR-03)', async () => {
    const { login, act, call } = await boot();
    const c = await login('customer@parkdaegi.kr', 'CUSTOMER');
    const id = (await act(c, 'createRequest', input)).body.result.request_id;
    const agents = await Promise.all([['agent@parkdaegi.kr', 'a1'], ['jihoon@email.com', 'a2'], ['sujin@email.com', 'a3']].map(async ([e, uid]) => ({ t: await login(e, 'AGENT'), uid })));
    const results = await Promise.all(agents.map(({ t, uid }) => act(t, 'acceptRequest', id, uid)));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    const db = (await call('db', undefined, c)).body.db;
    expect(db.matches.filter((m: { request_id: string }) => m.request_id === id)).toHaveLength(1);
  });

  it('다른 사람 행세 불가: 세션 사용자와 인자가 다르면 403', async () => {
    const { login, act } = await boot();
    const c = await login('customer@parkdaegi.kr', 'CUSTOMER');
    const a = await login('agent@parkdaegi.kr', 'AGENT');
    expect((await act(c, 'createRequest', { ...input, customerId: 'c2' })).status).toBe(403); // 남의 이름으로 요청
    const id = (await act(c, 'createRequest', input)).body.result.request_id;
    expect((await act(a, 'acceptRequest', id, 'a2')).status).toBe(403); // 다른 대행자인 척
    expect((await act(c, 'acceptRequest', id, 'c1')).status).toBe(403); // 고객이 수락
    expect((await act(a, 'setUserStatus', 'c1', 'SUSPENDED')).status).toBe(403); // 관리자 기능
  });

  it('관리자가 아니면 다른 사용자의 연락처(로그인 ID)를 받지 않음 (LR-04)', async () => {
    const { login, call } = await boot();
    const c = await login('customer@parkdaegi.kr', 'CUSTOMER');
    const users = (await call('db', undefined, c)).body.db.users as { user_id: string; contact: string }[];
    expect(users.find((u) => u.user_id === 'c1')!.contact).toBe('customer@parkdaegi.kr');
    expect(users.filter((u) => u.user_id !== 'c1').every((u) => u.contact === '')).toBe(true);
    const adm = await login('admin@parkdaegi.kr', 'ADMIN');
    expect((await call('db', undefined, adm)).body.db.users.find((u: { user_id: string }) => u.user_id === 'a1').contact).toBe('agent@parkdaegi.kr');
  });

  it('이용 정지 → 기존 세션도 즉시 차단 (LR-05)', async () => {
    const { login, act, call } = await boot();
    const a = await login('agent@parkdaegi.kr', 'AGENT');
    const adm = await login('admin@parkdaegi.kr', 'ADMIN');
    expect((await act(adm, 'setUserStatus', 'a1', 'SUSPENDED')).status).toBe(200);
    expect((await call('db', undefined, a)).status).toBe(401);
    expect((await call('auth/login', { loginId: 'agent@parkdaegi.kr', password: 'x', role: 'AGENT' })).status).toBe(401);
  });

  it('로그아웃하면 토큰 무효', async () => {
    const { login, call } = await boot();
    const c = await login('customer@parkdaegi.kr', 'CUSTOMER');
    expect((await call('auth/logout', {}, c)).status).toBe(200);
    expect((await call('db', undefined, c)).status).toBe(401);
  });
});

describe('사용자 테스트 모드 (DEMO_MODE=false)', () => {
  const opts = { demoMode: false, inviteCode: 'PARK2026', adminPassword: 'admin-secret' };

  it('데모 계정 비밀번호 없이 로그인 불가, 관리자는 ADMIN_PASSWORD 로만', async () => {
    const { call, login } = await boot(opts);
    expect((await call('config')).body).toEqual({ demoMode: false, signup: 'invite' });
    expect((await call('auth/login', { loginId: 'customer@parkdaegi.kr', password: 'demo', role: 'CUSTOMER' })).status).toBe(401);
    expect((await call('auth/login', { loginId: 'admin@parkdaegi.kr', password: 'wrong', role: 'ADMIN' })).status).toBe(401);
    await login('admin@parkdaegi.kr', 'ADMIN', 'admin-secret');
  });

  it('초대 코드로 가입 → 바로 로그인, 비밀번호는 해시로만 저장', async () => {
    const { call, act, dir } = await boot(opts);
    const bad = await call('auth/signup', { role: 'CUSTOMER', nickname: '참가자1', loginId: 'p1@test.kr', password: 'secret1', inviteCode: 'WRONG' });
    expect(bad.status).toBe(403);
    const ok = await call('auth/signup', { role: 'CUSTOMER', nickname: '참가자1', loginId: 'P1@test.kr', password: 'secret1', inviteCode: 'PARK2026' });
    expect(ok.status).toBe(200);
    const me = ok.body.userId;
    expect((await call('auth/signup', { role: 'AGENT', nickname: 'x', loginId: 'p1@test.kr', password: 'secret1', inviteCode: 'PARK2026' })).status).toBe(409);
    expect((await call('auth/login', { loginId: 'p1@test.kr', password: 'wrongpw', role: 'CUSTOMER' })).status).toBe(401);
    const t = (await call('auth/login', { loginId: 'p1@test.kr', password: 'secret1', role: 'CUSTOMER' })).body.token;
    expect((await act(t, 'createRequest', { ...input, customerId: me })).status).toBe(200);
    // DB 파일(본체 + WAL)에 비밀번호 원문이 없어야 함
    const raw = ['parkdaegi.db', 'parkdaegi.db-wal'].filter((f) => existsSync(join(dir, f))).map((f) => readFileSync(join(dir, f)).toString('latin1')).join('');
    expect(raw).toContain('p1@test.kr'); // (검사 대상이 맞는지 확인)
    expect(raw).not.toContain('secret1');
  });

  it('시연 도구 차단: 고객의 초기화·시간 초과 시뮬레이션 거부', async () => {
    const { call, act } = await boot(opts);
    const t = (await call('auth/signup', { role: 'CUSTOMER', nickname: 'p', loginId: 'p2@test.kr', password: 'secret1', inviteCode: 'PARK2026' })).body.token;
    expect((await call('reset', {}, t)).status).toBe(403);
    expect((await act(t, 'failRequest', 'r4801')).status).toBe(403);
  });

  it('INVITE_CODE 없으면 가입 닫힘', async () => {
    const { call } = await boot({ demoMode: false });
    expect((await call('auth/signup', { role: 'CUSTOMER', nickname: 'p', loginId: 'p3@test.kr', password: 'secret1' })).status).toBe(403);
  });

  it('로그인 실패 10회 → 일시 차단 (429)', async () => {
    const { call } = await boot(opts);
    for (let i = 0; i < 10; i++) await call('auth/login', { loginId: 'admin@parkdaegi.kr', password: `x${i}`, role: 'ADMIN' });
    expect((await call('auth/login', { loginId: 'admin@parkdaegi.kr', password: 'admin-secret', role: 'ADMIN' })).status).toBe(429);
  });

  it('서버 재시작 후에도 데이터·계정·세션 유지', async () => {
    const first = await boot(opts);
    const t = (await first.call('auth/signup', { role: 'AGENT', nickname: '대행참가자', loginId: 'ag@test.kr', password: 'secret1', inviteCode: 'PARK2026' })).body.token;
    first.s.close();
    const second = await boot(opts, first.dir);
    expect((await second.call('db', undefined, t)).status).toBe(200);
    expect((await second.call('auth/login', { loginId: 'ag@test.kr', password: 'secret1', role: 'AGENT' })).status).toBe(200);
  });
});

describe('피드백 대응 (SSRD v0.5) — 서버 권한·저장', () => {
  it('신규 동작도 본인·역할 확인: 남의 인증·남의 이름으로 글쓰기·관리자 전용 처리 거부 (403)', async () => {
    const { login, act } = await boot();
    const agent = await login('agent@parkdaegi.kr', 'AGENT');
    const customer = await login('customer@parkdaegi.kr', 'CUSTOMER');
    expect((await act(agent, 'verifyAgent', 'a4', 'identity')).status).toBe(403); // 다른 대행자 인증
    expect((await act(customer, 'createPost', 'c2', { kind: 'BRAG', text: '남의 이름으로 쓰기' })).status).toBe(403);
    expect((await act(agent, 'resolveSiteIssue', 'rs4817')).status).toBe(403); // 관리자만
    const ok = await act(customer, 'createPost', 'c1', { kind: 'BRAG', storeId: 's7', text: '한정판 득템 인증!' });
    expect(ok.status).toBe(200);
    expect(ok.body.db.posts.some((p: { text: string }) => p.text === '한정판 득템 인증!')).toBe(true);
  });

  it('권역 밖·정책 미확인 매장 요청은 409, 새 열(정책·증빙·신고 종류·게시글)은 재시작 후에도 유지', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'parkdaegi-'));
    const first = await boot({}, dir);
    const customer = await first.login('customer@parkdaegi.kr', 'CUSTOMER');
    expect((await first.act(customer, 'createRequest', { ...input, storeId: 's12' })).status).toBe(409);
    const made = await first.act(customer, 'createRequest', input);
    const id = made.body.result.request_id as string;
    const agent = await first.login('agent@parkdaegi.kr', 'AGENT');
    expect((await first.act(agent, 'acceptRequest', id, 'a1')).status).toBe(200);
    expect((await first.act(agent, 'attachArrivalProof', id, 'a1')).status).toBe(200);
    expect((await first.act(agent, 'reportSiteIssue', id, 'a1', '앞줄 항의')).status).toBe(200);
    first.s.close();
    apis.splice(apis.length - 1, 1)[0].close();

    const second = await boot({}, dir);
    const db = (await second.call('db', undefined, await second.login('admin@parkdaegi.kr', 'ADMIN'))).body.db;
    const r = db.requests.find((x: { request_id: string }) => x.request_id === id);
    expect(r.arrival_proof).toBe(true);
    expect(db.reports.some((x: { request_id: string; kind: string; resolved: boolean }) => x.request_id === id && x.kind === 'SITE_ISSUE' && x.resolved === false)).toBe(true);
    const s1 = db.stores.find((x: { store_id: string }) => x.store_id === 's1');
    expect([s1.area, s1.partner, s1.policy_source]).toEqual(['성수', true, 'PARTNER']);
    expect(db.posts.length).toBeGreaterThan(0);
  });

  it('예전 형식(데이터 버전이 다른) db.json 은 가져오지 않고 초기 데이터로 시작', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'parkdaegi-'));
    writeFileSync(join(dir, 'db.json'), JSON.stringify({ version: 1, users: [], stores: [], requests: [], matches: [], statusLogs: [], payments: [], reviews: [], reports: [], notices: [] }));
    const { call, login } = await boot({}, dir);
    const db = (await call('db', undefined, await login('admin@parkdaegi.kr', 'ADMIN'))).body.db;
    expect(db.stores.length).toBeGreaterThan(0);
    expect(db.posts.length).toBeGreaterThan(0);
  });
});
