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
} from './actions';
import { calcPrice } from './pricing';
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
