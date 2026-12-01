import { calcPrice } from './pricing';
import {
  STATUS_LABEL,
  TransitionError,
  canTransition,
  canTransitionPayment,
  isActive,
  paymentEffect,
} from './stateMachine';
import type { DB, PaymentStatus, QueueRequest, RequestStatus, Role } from './types';

// 비즈니스 규칙 (Backend API 역할을 대신하는 순수 함수).
// 모든 함수는 전달받은 db 를 직접 변경한다 — store.ts 가 복사본을 넘기고 저장한다.

export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DomainError';
  }
}

let seq = 0;
const uid = (p: string, now: number) => `${p}${now.toString(36)}${(seq++).toString(36)}`;

export const findRequest = (db: DB, id: string) => {
  const r = db.requests.find((x) => x.request_id === id);
  if (!r) throw new DomainError('요청을 찾을 수 없습니다.');
  return r;
};
export const findPayment = (db: DB, requestId: string) => {
  const p = db.payments.find((x) => x.request_id === requestId);
  if (!p) throw new DomainError('결제 정보를 찾을 수 없습니다.');
  return p;
};
export const findMatch = (db: DB, requestId: string) => db.matches.find((m) => m.request_id === requestId);
const userName = (db: DB, id: string) => db.users.find((u) => u.user_id === id)?.nickname ?? id;

function notify(db: DB, userId: string, text: string, now: number, requestId?: string) {
  db.notices.push({ id: uid('n', now), user_id: userId, text, at: now, request_id: requestId });
  if (db.notices.length > 200) db.notices.splice(0, db.notices.length - 200);
}

function log(db: DB, req: QueueRequest, note: string, actor: Role | 'SYSTEM', now: number, status = req.status) {
  db.statusLogs.push({ log_id: uid('l', now), request_id: req.request_id, status, timestamp: now, note, actor });
}

function setPayment(db: DB, requestId: string, to: PaymentStatus, note: string, now: number) {
  const p = findPayment(db, requestId);
  if (!canTransitionPayment(p.payment_status, to)) throw new TransitionError(p.payment_status, to);
  p.payment_status = to;
  p.history.push({ status: to, timestamp: now, note });
}

/** 상태 전이 + StatusLog 기록 + 결제 상태 연동 (LR-03) */
function transition(db: DB, req: QueueRequest, to: RequestStatus, note: string, actor: Role | 'SYSTEM', now: number) {
  if (!canTransition(req.status, to)) throw new TransitionError(req.status, to);
  req.status = to;
  log(db, req, note, actor, now);
  const pe = paymentEffect(to);
  if (pe) setPayment(db, req.request_id, pe, note, now);
}

function requireAgent(db: DB, req: QueueRequest, agentId: string) {
  const m = findMatch(db, req.request_id);
  if (!m || m.agent_id !== agentId) throw new DomainError('담당 대행자만 처리할 수 있습니다.');
  return m;
}

function notifyBoth(db: DB, req: QueueRequest, text: string, now: number) {
  notify(db, req.customer_id, text, now, req.request_id);
  const m = findMatch(db, req.request_id);
  if (m) notify(db, m.agent_id, text, now, req.request_id);
}

// ───────── FR-03 대행 요청 작성 ─────────
export interface CreateRequestInput {
  customerId: string;
  storeId: string;
  date: string;
  time: string;
  hours: number;
  party: number;
  memo: string;
  method: 'KAKAOPAY' | 'CARD';
}

export function validateRequestInput(i: Partial<CreateRequestInput>): string[] {
  const errors: string[] = [];
  if (!i.storeId) errors.push('매장을 선택하세요.');
  if (!i.date) errors.push('희망 날짜를 입력하세요.');
  if (!i.time) errors.push('희망 시작 시간을 입력하세요.');
  if (!i.hours || i.hours < 1 || i.hours > 4) errors.push('최대 대행 시간을 선택하세요.');
  if (!i.party || i.party < 1 || i.party > 6) errors.push('입장 인원은 1~6명입니다.');
  return errors;
}

export function createRequest(db: DB, input: CreateRequestInput, now: number): QueueRequest {
  const errors = validateRequestInput(input);
  if (errors.length) throw new DomainError(errors[0]);
  const store = db.stores.find((s) => s.store_id === input.storeId);
  if (!store) throw new DomainError('매장을 찾을 수 없습니다.');
  if (store.queue_policy !== 'ALLOWED') throw new DomainError('대기 교대가 허용되지 않는 매장입니다 (PR-07).');
  if (db.requests.some((r) => r.customer_id === input.customerId && isActive(r.status))) {
    throw new DomainError('이미 진행 중인 대행 요청이 있습니다.');
  }
  const price = calcPrice(input.hours);
  const no = Math.max(4800, ...db.requests.map((r) => r.no)) + 1;
  const req: QueueRequest = {
    request_id: `r${no}`, no, customer_id: input.customerId, store_id: input.storeId,
    desired_date: input.date, desired_time: input.time, max_hours: input.hours, party_size: input.party,
    memo: input.memo.trim(), payment_method: input.method,
    reward: price.reward, fee: price.fee, total: price.total, status: 'REQUESTED', created_at: now,
  };
  db.requests.push(req);
  db.payments.push({
    payment_id: `p${no}`, request_id: req.request_id, amount: price.total, payment_status: 'AUTHORIZED',
    settled: false, history: [{ status: 'AUTHORIZED', timestamp: now, note: `${price.total.toLocaleString()}원 선승인` }],
  });
  log(db, req, '고객 요청 생성 · 결제 승인(Mock)', 'CUSTOMER', now);
  db.users
    .filter((u) => u.role === 'AGENT' && u.status === 'ACTIVE')
    .forEach((u) => notify(db, u.user_id, `새 대행 요청 · ${store.name} (${input.hours}시간)`, now, req.request_id));
  return req;
}

// ───────── FR-04/05 수락·매칭 ─────────
export function acceptRequest(db: DB, requestId: string, agentId: string, now: number) {
  const req = findRequest(db, requestId);
  const agent = db.users.find((u) => u.user_id === agentId);
  if (!agent || agent.role !== 'AGENT') throw new DomainError('대행자만 수락할 수 있습니다.');
  if (agent.status !== 'ACTIVE') throw new DomainError('이용 정지된 계정입니다.');
  if (req.status !== 'REQUESTED' || findMatch(db, requestId)) {
    throw new DomainError('이미 다른 대행자에게 매칭된 요청입니다.');
  }
  db.matches.push({ match_id: uid('m', now), request_id: requestId, agent_id: agentId, accepted_at: now });
  transition(db, req, 'MATCHED', `${agent.nickname} 대행자 매칭 완료`, 'AGENT', now);
  notify(db, req.customer_id, `대행자 ${agent.nickname}님이 요청을 수락했어요 (MATCHED)`, now, requestId);
}

// ───────── FR-07 도착 인증 ─────────
export function arrive(db: DB, requestId: string, agentId: string, queueNo: number, now: number) {
  const req = findRequest(db, requestId);
  requireAgent(db, req, agentId);
  if (!Number.isInteger(queueNo) || queueNo < 1) throw new DomainError('현재 대기 순번을 입력하세요.');
  req.queue_start_no = queueNo;
  req.queue_no = queueNo;
  transition(db, req, 'WAITING', `도착 인증(위치 Mock) · ${queueNo}번째로 대기 시작`, 'AGENT', now);
  notify(db, req.customer_id, `대행자가 현장에 도착해 ${queueNo}번째로 대기 중이에요 (WAITING)`, now, requestId);
}

// ───────── FR-06 대기 순번·예상 입장시각 갱신 ─────────
export function updateQueue(
  db: DB, requestId: string, agentId: string, patch: { queueNo?: number; etaMinutes?: number }, now: number,
) {
  const req = findRequest(db, requestId);
  requireAgent(db, req, agentId);
  if (req.status !== 'WAITING' && req.status !== 'READY') throw new DomainError('대기 중일 때만 갱신할 수 있습니다.');
  const notes: string[] = [];
  if (patch.queueNo !== undefined) {
    if (!Number.isInteger(patch.queueNo) || patch.queueNo < 1) throw new DomainError('순번은 1 이상이어야 합니다.');
    const prev = req.queue_no ?? patch.queueNo;
    if (prev === patch.queueNo && patch.etaMinutes === undefined) throw new DomainError('현재 순번과 같습니다. 바뀐 순번을 입력하세요.');
    if (prev !== patch.queueNo) {
      req.queue_no = patch.queueNo;
      const moved = prev - patch.queueNo;
      notes.push(`${prev}번 → ${patch.queueNo}번${moved > 0 ? ` (${moved}칸 이동)` : ''}`);
    }
  }
  if (patch.etaMinutes !== undefined) {
    if (patch.etaMinutes < 0 || patch.etaMinutes > 240) throw new DomainError('예상 시간은 0~240분입니다.');
    req.eta_at = now + patch.etaMinutes * 60_000;
    const d = new Date(req.eta_at);
    notes.push(`예상 입장 ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
  }
  if (!notes.length) return;
  log(db, req, `대기 정보 갱신 · ${notes.join(' · ')}`, 'AGENT', now);
  notify(db, req.customer_id, `대기 현황 업데이트 · ${notes.join(' · ')}`, now, requestId);
}

// ───────── FR-07 합류 준비 ─────────
export function markReady(db: DB, requestId: string, agentId: string, now: number) {
  const req = findRequest(db, requestId);
  requireAgent(db, req, agentId);
  transition(db, req, 'READY', '합류 준비 · 입장 임박', 'AGENT', now);
  notify(db, req.customer_id, '입장 임박! 매장으로 이동해 대행자와 합류하세요 (READY)', now, requestId);
}

// ───────── FR-07 양측 완료 확인 → COMPLETED / FR-08 결제 확정 ─────────
export function confirmComplete(db: DB, requestId: string, role: 'CUSTOMER' | 'AGENT', actorId: string, now: number) {
  const req = findRequest(db, requestId);
  if (req.status !== 'READY') throw new DomainError('합류 준비(READY) 상태에서만 완료 확인할 수 있습니다.');
  if (role === 'AGENT') {
    requireAgent(db, req, actorId);
    req.agent_confirmed = true;
  } else {
    if (req.customer_id !== actorId) throw new DomainError('본인 요청만 확인할 수 있습니다.');
    req.customer_confirmed = true;
  }
  if (req.agent_confirmed && req.customer_confirmed) {
    transition(db, req, 'COMPLETED', '양측 완료 확인 · 결제 확정(Mock)', role, now);
    notifyBoth(db, req, '대행이 완료되었습니다 · 결제 확정(CONFIRMED)', now);
  } else {
    log(db, req, role === 'AGENT' ? '대행자 입장 완료 처리 (고객 확인 대기)' : '고객 합류 확인 (대행자 확인 대기)', role, now);
    const m = findMatch(db, requestId);
    const other = role === 'AGENT' ? req.customer_id : m?.agent_id;
    if (other) notify(db, other, role === 'AGENT' ? '대행자가 입장 완료 처리했어요. 합류·완료 확인을 눌러주세요' : '고객이 합류를 확인했어요. 입장 완료 처리를 눌러주세요', now, requestId);
  }
}

// ───────── FR-09 취소 / 실패 ─────────
export function cancelRequest(db: DB, requestId: string, role: 'CUSTOMER' | 'AGENT', actorId: string, now: number) {
  const req = findRequest(db, requestId);
  if (role === 'CUSTOMER' && req.customer_id !== actorId) throw new DomainError('본인 요청만 취소할 수 있습니다.');
  if (role === 'AGENT') requireAgent(db, req, actorId);
  const before = req.status;
  const who = role === 'CUSTOMER' ? '고객' : '대행자';
  transition(db, req, 'CANCELLED', `${who} 취소 (${STATUS_LABEL[before]} 단계) · 결제 승인 취소(Mock)`, role, now);
  notifyBoth(db, req, `요청이 취소되었습니다 · 결제 승인 취소(REFUNDED)`, now);
}

export function failRequest(db: DB, requestId: string, now: number) {
  const req = findRequest(db, requestId);
  transition(db, req, 'FAILED', '최대 대행 시간 초과 · 결제 승인 취소(Mock)', 'SYSTEM', now);
  notifyBoth(db, req, '최대 대행 시간이 초과되어 대행이 종료되었습니다 (FAILED · REFUNDED)', now);
}

// ───────── FR-09 리뷰 / 신고 ─────────
export function submitReview(db: DB, requestId: string, customerId: string, rating: number, tags: string[], now: number) {
  const req = findRequest(db, requestId);
  if (req.customer_id !== customerId) throw new DomainError('본인 요청만 리뷰할 수 있습니다.');
  if (req.status !== 'COMPLETED') throw new DomainError('완료된 거래만 리뷰할 수 있습니다.');
  if (rating < 1 || rating > 5) throw new DomainError('별점을 선택하세요.');
  if (db.reviews.some((r) => r.request_id === requestId)) throw new DomainError('이미 리뷰를 등록했습니다.');
  const m = findMatch(db, requestId)!;
  db.reviews.push({ review_id: uid('rv', now), author_id: customerId, target_id: m.agent_id, request_id: requestId, rating, tags, created_at: now });
  notify(db, m.agent_id, `새 후기 ★${rating}`, now, requestId);
}

export function reportRequest(db: DB, requestId: string, customerId: string, reason: string, now: number) {
  const req = findRequest(db, requestId);
  if (req.customer_id !== customerId) throw new DomainError('본인 요청만 신고할 수 있습니다.');
  if (!reason.trim()) throw new DomainError('신고 사유를 입력하세요.');
  const m = findMatch(db, requestId)!;
  transition(db, req, 'DISPUTED', `고객 신고 접수 · 결제 확정 보류 — "${reason.trim()}"`, 'CUSTOMER', now);
  db.reports.push({ report_id: uid('rp', now), author_id: customerId, target_id: m.agent_id, request_id: requestId, reason: reason.trim(), created_at: now });
  db.users.filter((u) => u.role === 'ADMIN').forEach((u) => notify(db, u.user_id, `신고 접수 #${req.no} · 분쟁 처리 필요`, now, requestId));
  notify(db, m.agent_id, `#${req.no} 거래에 신고가 접수되어 정산이 보류되었습니다 (ON_HOLD)`, now, requestId);
}

// ───────── FR-12 관리자 ─────────
export function resolveDispute(db: DB, requestId: string, resolution: 'CONFIRMED' | 'REFUNDED', now: number) {
  const req = findRequest(db, requestId);
  if (req.status !== 'DISPUTED' || req.dispute_resolution) throw new DomainError('처리 대기 중인 분쟁이 아닙니다.');
  const note = resolution === 'CONFIRMED' ? '관리자 분쟁 처리 · 결제 확정' : '관리자 분쟁 처리 · 환불';
  setPayment(db, requestId, resolution, note, now);
  req.dispute_resolution = resolution;
  log(db, req, note, 'ADMIN', now);
  notifyBoth(db, req, `#${req.no} 분쟁 처리 완료 · ${resolution === 'CONFIRMED' ? '결제 확정' : '환불'}`, now);
}

export function setUserStatus(db: DB, userId: string, status: 'ACTIVE' | 'SUSPENDED') {
  const u = db.users.find((x) => x.user_id === userId);
  if (!u) throw new DomainError('사용자를 찾을 수 없습니다.');
  if (u.role === 'ADMIN') throw new DomainError('관리자 계정은 정지할 수 없습니다.');
  u.status = status;
}

/** Mock 정산 실행 — 결제 확정(CONFIRMED) 건만 지급 처리 */
export function runSettlement(db: DB, agentId: string, now: number): number {
  let count = 0;
  for (const m of db.matches.filter((x) => x.agent_id === agentId)) {
    const p = db.payments.find((x) => x.request_id === m.request_id);
    if (p && p.payment_status === 'CONFIRMED' && !p.settled) {
      p.settled = true;
      count++;
    }
  }
  if (count) notify(db, agentId, `${count}건 정산 지급 완료 (Mock)`, now);
  return count;
}

export { userName };
