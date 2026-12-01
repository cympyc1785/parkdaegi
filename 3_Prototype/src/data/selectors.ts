import { isActive } from '../domain/stateMachine';
import type { DB, QueueRequest } from '../domain/types';

export const storeOf = (db: DB, id: string) => db.stores.find((s) => s.store_id === id)!;
export const userOf = (db: DB, id: string | undefined) => db.users.find((u) => u.user_id === id);
export const paymentOf = (db: DB, requestId: string) => db.payments.find((p) => p.request_id === requestId)!;
export const matchOf = (db: DB, requestId: string) => db.matches.find((m) => m.request_id === requestId);
export const agentOf = (db: DB, requestId: string) => userOf(db, matchOf(db, requestId)?.agent_id);
export const requestOf = (db: DB, id: string | undefined) => db.requests.find((r) => r.request_id === id);
export const logsOf = (db: DB, requestId: string) =>
  db.statusLogs.filter((l) => l.request_id === requestId).sort((a, b) => a.timestamp - b.timestamp);
export const reviewOf = (db: DB, requestId: string) => db.reviews.find((r) => r.request_id === requestId);

/** 특정 상태에 처음 도달한 시각 (StatusLog 기준) */
export const reachedAt = (db: DB, requestId: string, status: QueueRequest['status']) =>
  logsOf(db, requestId).find((l) => l.status === status)?.timestamp;

/** 대행 타이머: 도착 인증(WAITING) 시점부터 최대 대행 시간까지 */
export function agentTimer(db: DB, req: QueueRequest, now: number) {
  const start = reachedAt(db, req.request_id, 'WAITING');
  if (!start) return null;
  const limit = req.max_hours * 3_600_000;
  // 종료된 요청은 종료 시점에서 타이머 정지
  const ended = isActive(req.status) ? undefined : logsOf(db, req.request_id).find((l) => !isActive(l.status))?.timestamp;
  const elapsed = (ended ?? now) - start;
  return { start, elapsed, remaining: limit - elapsed, limit };
}

/** 고객의 진행 중 요청 (없으면 가장 최근 요청) */
export function activeRequestOf(db: DB, customerId: string): QueueRequest | undefined {
  const mine = db.requests.filter((r) => r.customer_id === customerId).sort((a, b) => b.created_at - a.created_at);
  return mine.find((r) => isActive(r.status));
}
export function latestRequestOf(db: DB, customerId: string): QueueRequest | undefined {
  return db.requests.filter((r) => r.customer_id === customerId).sort((a, b) => b.created_at - a.created_at)[0];
}

/** 대행자가 맡은 요청 (최신순) */
export function agentRequests(db: DB, agentId: string) {
  const ids = new Set(db.matches.filter((m) => m.agent_id === agentId).map((m) => m.request_id));
  return db.requests.filter((r) => ids.has(r.request_id)).sort((a, b) => b.created_at - a.created_at);
}

const DAY = 86_400_000;

/** 대행자 정산 통계 — UI-08, UI-10 이 같은 함수를 써서 수치가 항상 일치 */
export function agentStats(db: DB, agentId: string, now = Date.now(), periodDays = 30) {
  const reqs = agentRequests(db, agentId).filter((r) => now - r.created_at <= periodDays * DAY);
  const withPay = reqs.map((r) => ({ r, p: paymentOf(db, r.request_id) }));
  const confirmed = withPay.filter((x) => x.p.payment_status === 'CONFIRMED');
  const pending = confirmed.filter((x) => !x.p.settled);
  const weekStart = now - 7 * DAY;
  const reviews = db.reviews.filter((rv) => rv.target_id === agentId);
  return {
    rows: withPay,
    completedCount: confirmed.length,
    income: confirmed.reduce((s, x) => s + x.r.reward, 0),
    pendingAmount: pending.reduce((s, x) => s + x.r.reward, 0),
    weekIncome: confirmed.filter((x) => x.r.created_at >= weekStart).reduce((s, x) => s + x.r.reward, 0),
    avgReward: confirmed.length ? Math.round(confirmed.reduce((s, x) => s + x.r.reward, 0) / confirmed.length) : 0,
    reviews,
    avgRating: reviews.length ? reviews.reduce((s, r) => s + r.rating, 0) / reviews.length : 0,
  };
}
