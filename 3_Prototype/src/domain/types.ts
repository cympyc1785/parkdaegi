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

/** 매장의 대기 교대(대행) 허용 정책 — 4단계 (SSRD v0.5 FR-02, 피드백 대응 A)
 *  ALLOWED: 허용 · CONDITIONAL: 조건부 허용(policy_note 조건) · NOT_ALLOWED: 불허 · UNVERIFIED: 미확인 */
export type QueuePolicy = 'ALLOWED' | 'CONDITIONAL' | 'NOT_ALLOWED' | 'UNVERIFIED';
/** 정책 정보 출처 — 제휴 계약 / 매장 확인(전화·방문) / 사용자 제보 */
export type PolicySource = 'PARTNER' | 'STORE_CONFIRMED' | 'USER_REPORT';

/** 대행자 신뢰 장치 (피드백 대응 B) — 인증 단계는 이 값과 실적으로 계산 (agentTier) */
export interface AgentVerification {
  identity: boolean; // 본인인증 (Mock)
  training: boolean; // 대행자 교육 이수 (교대 규칙·분쟁 대응)
}

export type StoreCategory = 'CAFE' | 'FOOD' | 'PARK' | 'HOSPITAL' | 'SHOPPING' | 'ETC';

export interface User {
  user_id: string;
  role: Role;
  nickname: string;
  contact: string; // 이메일 (Prototype 간이 로그인 ID)
  status: 'ACTIVE' | 'SUSPENDED';
  /** 대행자 프로필 (정적 Mock 값) */
  agentProfile?: { rating: number; totalJobs: number; successRate: number; regions: string[]; verification?: AgentVerification };
}

export interface Store {
  store_id: string;
  name: string;
  address: string;
  district: string;
  category: StoreCategory;
  queue_policy: QueuePolicy;
  /** 정책 조건 (CONDITIONAL 일 때 등) */
  policy_note?: string;
  policy_source?: PolicySource;
  /** 정책 확인일 YYYY-MM-DD */
  policy_checked_at?: string;
  /** 제휴 매장 여부 */
  partner?: boolean;
  /** 서비스 권역 (성수·홍대·강남 = 서비스 중, 그 외 = 오픈 예정) */
  area: string;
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
  /** 도착 인증 시 현장 사진·위치 증빙 (Mock) */
  arrival_proof?: boolean;
  /** 고객이 지정한 대행자 (재이용) — 지정된 대행자만 수락 가능 */
  preferred_agent_id?: string;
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
  /** PAYMENT_DISPUTE: 고객 신고(분쟁·결제 보류) / SITE_ISSUE: 현장 분쟁 신고(대행자 → 운영자) */
  kind?: 'PAYMENT_DISPUTE' | 'SITE_ISSUE';
  /** 현장 분쟁 신고 처리 완료 */
  resolved?: boolean;
}

/** 알림 (Mock — 푸시 대신 화면 내 토스트, FR-09 / IR-08) */
export interface Notice {
  id: string;
  user_id: string;
  text: string;
  request_id?: string;
  at: number;
}

/** 커뮤니티 게시글 — 웨이팅 후기·방문 인증·팁 (피드백 대응 D) */
export interface Post {
  post_id: string;
  author_id: string;
  kind: 'REVIEW' | 'BRAG' | 'TIP';
  store_id?: string;
  text: string;
  likes: string[]; // 좋아요 누른 user_id
  created_at: number;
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
  posts: Post[];
}
