import { describe, expect, it } from 'vitest';
import { createSeed } from '../data/seed';
import {
  DomainError,
  acceptRequest,
  arrive,
  cancelRequest,
  confirmComplete,
  createRequest,
  markReady,
  reportRequest,
  resolveDispute,
  runSettlement,
  submitReview,
  updateQueue,
  verifyAgent,
  attachArrivalProof,
  reportSiteIssue,
  resolveSiteIssue,
  createPost,
  toggleLike,
} from './actions';
import { calcPrice } from './pricing';
import { agentTier, requestability } from './policy';
import { TransitionError, canTransition } from './stateMachine';
import type { DB } from './types';

const T = 1_800_000_000_000;
const pay = (db: DB, id: string) => db.payments.find((p) => p.request_id === id)!;
const req = (db: DB, id: string) => db.requests.find((r) => r.request_id === id)!;
const input = { customerId: 'c1', storeId: 's1', date: '2026-11-05', time: '10:00', hours: 1, party: 2, memo: '창가 자리 선호', method: 'KAKAOPAY' as const };

describe('pricing (FR-03 고정가)', () => {
  it('1시간 = 10,000 + 1,000 = 11,000', () => {
    expect(calcPrice(1)).toEqual({ hours: 1, reward: 10000, fee: 1000, total: 11000 });
  });
  it('3시간 = 30,000 + 3,000 = 33,000', () => expect(calcPrice(3).total).toBe(33000));
  it('범위 밖 시간은 거부', () => expect(() => calcPrice(5)).toThrow());
});

describe('검증 시나리오 (공통 컨텍스트 9장 / LR-01)', () => {
  it('요청 → 수락 → WAITING → READY → 양측 완료 → COMPLETED, 결제 승인→확정', () => {
    const db = createSeed(T);
    const r = createRequest(db, input, T);
    expect(r.status).toBe('REQUESTED');
    expect(r.total).toBe(11000);
    expect(pay(db, r.request_id).payment_status).toBe('AUTHORIZED');

    acceptRequest(db, r.request_id, 'a1', T + 1);
    expect(req(db, r.request_id).status).toBe('MATCHED');
    // LR-03: 한 요청은 한 명의 대행자에게만
    expect(() => acceptRequest(db, r.request_id, 'a2', T + 2)).toThrow(DomainError);

    arrive(db, r.request_id, 'a1', 18, T + 3);
    expect(req(db, r.request_id).status).toBe('WAITING');
    updateQueue(db, r.request_id, 'a1', { queueNo: 12, etaMinutes: 30 }, T + 4);
    expect(req(db, r.request_id).queue_no).toBe(12);

    markReady(db, r.request_id, 'a1', T + 5);
    confirmComplete(db, r.request_id, 'AGENT', 'a1', T + 6);
    expect(req(db, r.request_id).status).toBe('READY'); // 고객 확인 전
    confirmComplete(db, r.request_id, 'CUSTOMER', 'c1', T + 7);
    expect(req(db, r.request_id).status).toBe('COMPLETED');
    expect(pay(db, r.request_id).payment_status).toBe('CONFIRMED');

    const statuses = db.statusLogs.filter((l) => l.request_id === r.request_id).map((l) => l.status);
    expect(statuses).toEqual(expect.arrayContaining(['REQUESTED', 'MATCHED', 'WAITING', 'READY', 'COMPLETED']));

    submitReview(db, r.request_id, 'c1', 5, ['친절해요'], T + 8);
    expect(() => submitReview(db, r.request_id, 'c1', 4, [], T + 9)).toThrow(DomainError);

    expect(runSettlement(db, 'a1', T + 10)).toBeGreaterThan(0);
    expect(pay(db, r.request_id).settled).toBe(true);
  });

  it('역방향·건너뛰기 전이 거부 (FR-07)', () => {
    expect(canTransition('WAITING', 'MATCHED')).toBe(false);
    expect(canTransition('MATCHED', 'READY')).toBe(false);
    const db = createSeed(T);
    const r = createRequest(db, input, T);
    expect(() => markReady(db, r.request_id, 'a1', T)).toThrow(DomainError); // 매칭 전, 담당 아님
    acceptRequest(db, r.request_id, 'a1', T);
    expect(() => markReady(db, r.request_id, 'a1', T)).toThrow(TransitionError);
  });

  it('같은 순번 재전송은 거부 (불필요한 StatusLog 방지)', () => {
    const db = createSeed(T);
    const r = createRequest(db, input, T);
    acceptRequest(db, r.request_id, 'a1', T);
    arrive(db, r.request_id, 'a1', 10, T);
    const before = db.statusLogs.length;
    expect(() => updateQueue(db, r.request_id, 'a1', { queueNo: 10 }, T)).toThrow(DomainError);
    expect(db.statusLogs.length).toBe(before);
    updateQueue(db, r.request_id, 'a1', { queueNo: 10, etaMinutes: 5 }, T); // 순번 같아도 예상시각만 갱신은 허용
    expect(db.statusLogs.length).toBe(before + 1);
  });

  it('매칭 전 취소 → CANCELLED · REFUNDED', () => {
    const db = createSeed(T);
    const r = createRequest(db, input, T);
    cancelRequest(db, r.request_id, 'CUSTOMER', 'c1', T + 1);
    expect(req(db, r.request_id).status).toBe('CANCELLED');
    expect(pay(db, r.request_id).payment_status).toBe('REFUNDED');
  });

  it('신고 → DISPUTED · ON_HOLD → 관리자 환불', () => {
    const db = createSeed(T);
    const r = createRequest(db, input, T);
    acceptRequest(db, r.request_id, 'a1', T);
    arrive(db, r.request_id, 'a1', 5, T);
    markReady(db, r.request_id, 'a1', T);
    confirmComplete(db, r.request_id, 'AGENT', 'a1', T);
    confirmComplete(db, r.request_id, 'CUSTOMER', 'c1', T);
    reportRequest(db, r.request_id, 'c1', '잘못된 줄', T + 1);
    expect(req(db, r.request_id).status).toBe('DISPUTED');
    expect(pay(db, r.request_id).payment_status).toBe('ON_HOLD');
    resolveDispute(db, r.request_id, 'REFUNDED', T + 2);
    expect(pay(db, r.request_id).payment_status).toBe('REFUNDED');
    expect(() => resolveDispute(db, r.request_id, 'CONFIRMED', T + 3)).toThrow(DomainError);
  });

  it('필수값 누락·불허 매장·중복 요청 거부', () => {
    const db = createSeed(T);
    expect(() => createRequest(db, { ...input, date: '' }, T)).toThrow(DomainError);
    expect(() => createRequest(db, { ...input, storeId: 's6' }, T)).toThrow(/허용되지 않는/);
    createRequest(db, input, T);
    expect(() => createRequest(db, input, T)).toThrow(/진행 중인/);
  });
});

describe('seed 일관성', () => {
  it('모든 요청의 결제 금액 = 고정가 규칙', () => {
    const db = createSeed(T);
    for (const r of db.requests) {
      expect(r.total).toBe(calcPrice(r.max_hours).total);
      expect(pay(db, r.request_id).amount).toBe(r.total);
    }
  });
  it('매칭된 요청에는 Match 가 정확히 1개', () => {
    const db = createSeed(T);
    for (const r of db.requests.filter((x) => x.status !== 'REQUESTED')) {
      expect(db.matches.filter((m) => m.request_id === r.request_id)).toHaveLength(1);
    }
  });
});

describe('피드백 대응 (SSRD v0.5)', () => {
  it('A. 서비스 권역 + 매장 정책 4단계: 허용·조건부만 요청 가능', () => {
    const db = createSeed(T);
    const st = (id: string) => db.stores.find((x) => x.store_id === id)!;
    expect(requestability(st('s1')).ok).toBe(true); // 성수 · 허용(제휴)
    expect(requestability(st('s2')).ok).toBe(true); // 홍대 · 조건부 허용
    expect(requestability(st('s6')).reason).toMatch(/허용되지 않는/); // 성수 · 불허
    expect(requestability(st('s10')).reason).toMatch(/확인되지 않은/); // 홍대 · 미확인
    expect(requestability(st('s12')).reason).toMatch(/오픈 예정/); // 대전 · 권역 밖
    expect(() => createRequest(db, { ...input, storeId: 's12' }, T)).toThrow(/오픈 예정/);
    expect(() => createRequest(db, { ...input, storeId: 's10' }, T)).toThrow(/확인되지 않은/);
    expect(createRequest(db, { ...input, storeId: 's2' }, T).status).toBe('REQUESTED');
  });

  it('B. 본인인증 전 대행자는 수락 불가 → 인증 후 가능, 교육은 본인인증 뒤에만', () => {
    const db = createSeed(T);
    const a4 = db.users.find((u) => u.user_id === 'a4')!;
    expect(agentTier(a4)).toBe('신규');
    const r = createRequest(db, input, T);
    expect(() => acceptRequest(db, r.request_id, 'a4', T)).toThrow(/본인인증/);
    expect(() => verifyAgent(db, 'a4', 'training', T)).toThrow(/본인인증을 먼저/);
    verifyAgent(db, 'a4', 'identity', T);
    verifyAgent(db, 'a4', 'training', T);
    expect(agentTier(a4)).toBe('인증');
    expect(agentTier(db.users.find((u) => u.user_id === 'a1'))).toBe('우수');
    acceptRequest(db, r.request_id, 'a4', T);
    expect(req(db, r.request_id).status).toBe('MATCHED');
  });

  it('B. 대행자 지정 재이용: 지정된 대행자만 수락', () => {
    const db = createSeed(T);
    const r = createRequest(db, { ...input, preferredAgentId: 'a1' }, T);
    expect(() => acceptRequest(db, r.request_id, 'a3', T)).toThrow(/다른 대행자를 지정/);
    acceptRequest(db, r.request_id, 'a1', T);
    expect(req(db, r.request_id).status).toBe('MATCHED');
  });

  it('B·C. 현장 증빙 첨부, 현장 분쟁 신고 → 운영자 처리 (요청 상태·결제는 그대로)', () => {
    const db = createSeed(T);
    const r = createRequest(db, input, T);
    acceptRequest(db, r.request_id, 'a1', T);
    attachArrivalProof(db, r.request_id, 'a1', T);
    expect(req(db, r.request_id).arrival_proof).toBe(true);
    expect(() => attachArrivalProof(db, r.request_id, 'a1', T)).toThrow(/이미/);
    arrive(db, r.request_id, 'a1', 12, T);
    expect(() => reportSiteIssue(db, r.request_id, 'a3', '항의', T)).toThrow(DomainError); // 담당 아님
    reportSiteIssue(db, r.request_id, 'a1', '앞줄 손님 항의', T);
    const rep = db.reports.find((x) => x.request_id === r.request_id && x.kind === 'SITE_ISSUE')!;
    expect(rep.resolved).toBe(false);
    expect(req(db, r.request_id).status).toBe('WAITING');
    expect(pay(db, r.request_id).payment_status).toBe('AUTHORIZED');
    resolveSiteIssue(db, rep.report_id, T);
    expect(rep.resolved).toBe(true);
    expect(() => resolveSiteIssue(db, rep.report_id, T)).toThrow(/이미 처리/);
  });

  it('D. 커뮤니티 글쓰기·좋아요 토글', () => {
    const db = createSeed(T);
    expect(() => createPost(db, 'c1', { kind: 'BRAG', text: '짧음' }, T)).toThrow(/5~300자/);
    expect(() => createPost(db, 'admin', { kind: 'TIP', text: '관리자는 쓸 수 없음' }, T)).toThrow(DomainError);
    const p = createPost(db, 'c1', { kind: 'BRAG', storeId: 's7', text: '한정판 팝업 방문 인증합니다!' }, T);
    toggleLike(db, p.post_id, 'c2');
    expect(db.posts.find((x) => x.post_id === p.post_id)!.likes).toEqual(['c2']);
    toggleLike(db, p.post_id, 'c2');
    expect(db.posts.find((x) => x.post_id === p.post_id)!.likes).toEqual([]);
  });
});
