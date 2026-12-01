import type { PaymentStatus, RequestStatus } from './types';

// 요청 상태 전이 규칙 (SSRD 3.1.3, FR-05/07, LR-03).
// 정의되지 않은 전이·역방향 전이는 허용하지 않는다.
export const REQUEST_TRANSITIONS: Record<RequestStatus, RequestStatus[]> = {
  REQUESTED: ['MATCHED', 'CANCELLED'],
  MATCHED: ['WAITING', 'CANCELLED'],
  WAITING: ['READY', 'CANCELLED', 'FAILED'],
  READY: ['COMPLETED', 'CANCELLED', 'FAILED'],
  COMPLETED: ['DISPUTED'],
  CANCELLED: [],
  FAILED: [],
  DISPUTED: [], // 관리자 처리 결과는 dispute_resolution 으로 기록 (FEEDBACK.md F-01)
};

// 결제 상태 전이 규칙 (SSRD v0.2: 요청 시 승인 → 완료 시 확정)
export const PAYMENT_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  AUTHORIZED: ['CONFIRMED', 'REFUNDED'],
  CONFIRMED: ['ON_HOLD'],
  ON_HOLD: ['CONFIRMED', 'REFUNDED'],
  REFUNDED: [],
};

export function canTransition(from: RequestStatus, to: RequestStatus): boolean {
  return REQUEST_TRANSITIONS[from].includes(to);
}

export function canTransitionPayment(from: PaymentStatus, to: PaymentStatus): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to);
}

export class TransitionError extends Error {
  constructor(from: string, to: string) {
    super(`허용되지 않는 상태 전이: ${from} → ${to}`);
    this.name = 'TransitionError';
  }
}

/** 요청 상태가 바뀔 때 결제 상태가 따라가야 하는 값 */
export function paymentEffect(to: RequestStatus): PaymentStatus | null {
  switch (to) {
    case 'COMPLETED':
      return 'CONFIRMED';
    case 'CANCELLED':
    case 'FAILED':
      return 'REFUNDED';
    case 'DISPUTED':
      return 'ON_HOLD';
    default:
      return null;
  }
}

/** 정상 흐름 스텝 (스텝퍼 표시용) */
export const NOMINAL_FLOW: RequestStatus[] = ['REQUESTED', 'MATCHED', 'WAITING', 'READY', 'COMPLETED'];

export const ACTIVE_STATUSES: RequestStatus[] = ['REQUESTED', 'MATCHED', 'WAITING', 'READY'];
export const isActive = (s: RequestStatus) => ACTIVE_STATUSES.includes(s);

export const STATUS_LABEL: Record<RequestStatus, string> = {
  REQUESTED: '요청됨',
  MATCHED: '매칭됨',
  WAITING: '대기 중',
  READY: '합류 준비',
  COMPLETED: '완료',
  CANCELLED: '취소',
  FAILED: '실패',
  DISPUTED: '분쟁',
};

export const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  AUTHORIZED: '승인',
  CONFIRMED: '확정',
  REFUNDED: '승인 취소',
  ON_HOLD: '보류',
};

/** 대행자 정산 상태 (UI-10) — 결제 상태에서 파생 */
export type SettlementStatus = '정산 완료' | '정산 예정' | '취소(REFUNDED)' | '보류(ON_HOLD)' | '진행 중';
export function settlementStatus(p: PaymentStatus, settled: boolean): SettlementStatus {
  if (p === 'CONFIRMED') return settled ? '정산 완료' : '정산 예정';
  if (p === 'REFUNDED') return '취소(REFUNDED)';
  if (p === 'ON_HOLD') return '보류(ON_HOLD)';
  return '진행 중';
}
