// SSRD v0.2 · 공통 컨텍스트 6장(엔터티) 기준 도메인 타입.
// 상태명은 모든 산출물에서 동일하게 사용한다 (PR-08, IR-03).

export type Role = 'CUSTOMER' | 'AGENT' | 'ADMIN';

/** 요청 상태 (SSRD 3.1.3) */
export type RequestStatus =
  | 'REQUESTED'
  | 'MATCHED'
  | 'WAITING'
  | 'READY'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'FAILED'
  | 'DISPUTED';

/** 결제 상태 — 요청 상태와 별도 관리 (SSRD 3.1.3, FR-08) */
export type PaymentStatus = 'AUTHORIZED' | 'CONFIRMED' | 'REFUNDED' | 'ON_HOLD';

export type QueuePolicy = 'ALLOWED' | 'NOT_ALLOWED';

export type StoreCategory = 'CAFE' | 'FOOD' | 'PARK' | 'HOSPITAL' | 'SHOPPING' | 'ETC';

export interface User {
  user_id: string;
  role: Role;
  nickname: string;
  contact: string; // 이메일 (Prototype 간이 로그인 ID)
  status: 'ACTIVE' | 'SUSPENDED';
  /** 대행자 프로필 (정적 Mock 값) */
  agentProfile?: { rating: number; totalJobs: number; successRate: number; regions: string[] };
}

export interface Store {
  store_id: string;
  name: string;
  address: string;
  district: string;
  category: StoreCategory;
  queue_policy: QueuePolicy;
  rating: number;
  reviewCount: number;
  /** Mock: 현재 예상 대기(분)·대기 인원·시간대별 대기 */
  waitMinutes: number;
  queueCount: number;
  hourlyWait: number[]; // 8시~15시
  phone: string;
  hours: string;
  gradient: string;
  badge?: string;
}

export interface QueueRequest {
  request_id: string;
  no: number; // 화면 표시용 일련번호 (#4821)
  customer_id: string;
  store_id: string;
  desired_date: string; // YYYY-MM-DD
  desired_time: string; // HH:mm
  max_hours: number; // 1~4
  party_size: number;
  memo: string;
  payment_method: 'KAKAOPAY' | 'CARD';
  reward: number; // 기본 대행비 = 대행자 수령액
  fee: number;
  total: number; // 고객 결제액
  status: RequestStatus;
  created_at: number;
  /** 대행자가 수동 갱신하는 대기 정보 (FR-06) */
  queue_start_no?: number;
  queue_no?: number;
  eta_at?: number;
  /** 양측 완료 확인 (FR-07) */
  agent_confirmed?: boolean;
  customer_confirmed?: boolean;
  /** 분쟁 처리 결과 (SSRD 미정의 → FEEDBACK.md) */
  dispute_resolution?: 'CONFIRMED' | 'REFUNDED';
}

export interface Match {
  match_id: string;
  request_id: string;
  agent_id: string;
  accepted_at: number;
}

export interface StatusLog {
  log_id: string;
  request_id: string;
  status: RequestStatus;
  timestamp: number;
  note: string;
  actor: Role | 'SYSTEM';
}

export interface Payment {
  payment_id: string;
  request_id: string;
  amount: number;
  payment_status: PaymentStatus;
  /** 대행자 정산 지급 완료 여부 (Mock: 매주 금요일 자동 정산) */
  settled: boolean;
  history: { status: PaymentStatus; timestamp: number; note: string }[];
}

export interface Review {
  review_id: string;
  author_id: string;
  target_id: string;
  request_id: string;
  rating: number;
  tags: string[];
  created_at: number;
}

export interface Report {
  report_id: string;
  author_id: string;
  target_id: string;
  request_id: string;
  reason: string;
  created_at: number;
}

/** 알림 (Mock — 푸시 대신 화면 내 토스트, FR-09 / IR-08) */
export interface Notice {
  id: string;
  user_id: string;
  text: string;
  request_id?: string;
  at: number;
}

export interface DB {
  version: number;
  users: User[];
  stores: Store[];
  requests: QueueRequest[];
  matches: Match[];
  statusLogs: StatusLog[];
  payments: Payment[];
  reviews: Review[];
  reports: Report[];
  notices: Notice[];
}
