import { calcPrice } from '../domain/pricing';
import { paymentEffect } from '../domain/stateMachine';
import type { DB, Payment, PaymentStatus, QueueRequest, RequestStatus, Store, StatusLog, User } from '../domain/types';

// Mock 초기 데이터. 화면 간 수치 불일치를 막기 위해 통계는 화면에서 이 데이터로부터 계산한다.
// 데모 계정: 고객 customer@parkdaegi.kr / 대행자 agent@parkdaegi.kr / 관리자 admin@parkdaegi.kr (비밀번호 아무 값)

export const DB_VERSION = 1;

export const DEMO_ACCOUNTS = {
  CUSTOMER: 'customer@parkdaegi.kr',
  AGENT: 'agent@parkdaegi.kr',
  ADMIN: 'admin@parkdaegi.kr',
} as const;

const users: User[] = [
  { user_id: 'c1', role: 'CUSTOMER', nickname: '박대기', contact: DEMO_ACCOUNTS.CUSTOMER, status: 'ACTIVE' },
  { user_id: 'c2', role: 'CUSTOMER', nickname: '김민수', contact: 'minsu@email.com', status: 'ACTIVE' },
  { user_id: 'c3', role: 'CUSTOMER', nickname: '이서연', contact: 'seoyeon@email.com', status: 'ACTIVE' },
  { user_id: 'c4', role: 'CUSTOMER', nickname: '최정우', contact: 'jungwoo@email.com', status: 'ACTIVE' },
  {
    user_id: 'a1', role: 'AGENT', nickname: '이준혁', contact: DEMO_ACCOUNTS.AGENT, status: 'ACTIVE',
    agentProfile: { rating: 4.9, totalJobs: 127, successRate: 98, regions: ['강남구', '서초구'] },
  },
  {
    user_id: 'a2', role: 'AGENT', nickname: '박지훈', contact: 'jihoon@email.com', status: 'ACTIVE',
    agentProfile: { rating: 4.6, totalJobs: 52, successRate: 95, regions: ['강남구'] },
  },
  {
    user_id: 'a3', role: 'AGENT', nickname: '박수진', contact: 'sujin@email.com', status: 'ACTIVE',
    agentProfile: { rating: 4.8, totalJobs: 88, successRate: 97, regions: ['강남구', '송파구'] },
  },
  {
    user_id: 'a4', role: 'AGENT', nickname: '정유진', contact: 'yujin@email.com', status: 'ACTIVE',
    agentProfile: { rating: 4.5, totalJobs: 31, successRate: 93, regions: ['송파구'] },
  },
  { user_id: 'admin', role: 'ADMIN', nickname: '운영자', contact: DEMO_ACCOUNTS.ADMIN, status: 'ACTIVE' },
];

const H = [8, 9, 10, 11, 12, 13, 14, 15];
const store = (s: Omit<Store, 'hours' | 'phone' | 'hourlyWait'> & Partial<Store>): Store => ({
  hours: '10:00 – 22:00',
  phone: '02-0000-0000',
  hourlyWait: H.map((h) => Math.max(5, Math.round(s.waitMinutes * (1 - Math.abs(h - 10) * 0.15)))),
  ...s,
});

export const stores: Store[] = [
  store({ store_id: 's1', name: '스타벅스 강남점', address: '서울 강남구 강남대로 390', district: '강남구', category: 'CAFE', queue_policy: 'ALLOWED', rating: 4.8, reviewCount: 234, waitMinutes: 45, queueCount: 18, gradient: 'linear-gradient(135deg,#667eea,#764ba2)', badge: '🔥 인기', hours: '07:00 – 22:00 (연중무휴)', phone: '02-1234-5678' }),
  store({ store_id: 's2', name: '맥도날드 강남역점', address: '서울 강남구 강남대로 305', district: '강남구', category: 'FOOD', queue_policy: 'ALLOWED', rating: 4.5, reviewCount: 89, waitMinutes: 20, queueCount: 8, gradient: 'linear-gradient(135deg,#f6d365,#fda085)' }),
  store({ store_id: 's3', name: '롯데월드 자이로스핀', address: '서울 송파구 올림픽로 240', district: '송파구', category: 'PARK', queue_policy: 'ALLOWED', rating: 4.9, reviewCount: 512, waitMinutes: 120, queueCount: 64, gradient: 'linear-gradient(135deg,#4facfe,#00f2fe)', badge: '⏱ 핫플' }),
  store({ store_id: 's4', name: '이디야 커피 역삼점', address: '서울 강남구 역삼로 175', district: '강남구', category: 'CAFE', queue_policy: 'ALLOWED', rating: 4.3, reviewCount: 67, waitMinutes: 15, queueCount: 6, gradient: 'linear-gradient(135deg,#43e97b,#38f9d7)' }),
  store({ store_id: 's5', name: '봉피양 강남점', address: '서울 강남구 테헤란로 101', district: '강남구', category: 'FOOD', queue_policy: 'ALLOWED', rating: 4.7, reviewCount: 143, waitMinutes: 60, queueCount: 22, gradient: 'linear-gradient(135deg,#fa709a,#fee140)', badge: '신규' }),
  store({ store_id: 's6', name: '헬리오 팝업 스토어', address: '서울 강남구 압구정로 421', district: '강남구', category: 'SHOPPING', queue_policy: 'NOT_ALLOWED', rating: 4.6, reviewCount: 88, waitMinutes: 90, queueCount: 40, gradient: 'linear-gradient(135deg,#a18cd1,#fbc2eb)' }),
  store({ store_id: 's7', name: '오마카세 강남 본점', address: '서울 강남구 압구정로 154', district: '강남구', category: 'FOOD', queue_policy: 'ALLOWED', rating: 4.8, reviewCount: 61, waitMinutes: 80, queueCount: 12, gradient: 'linear-gradient(135deg,#ff9a9e,#fecfef)' }),
  store({ store_id: 's8', name: '강남성심병원 외래', address: '서울 강남구 도산대로 180', district: '강남구', category: 'HOSPITAL', queue_policy: 'ALLOWED', rating: 4.4, reviewCount: 40, waitMinutes: 110, queueCount: 35, gradient: 'linear-gradient(135deg,#89f7fe,#66a6ff)' }),
  store({ store_id: 's9', name: 'CGV 강남점', address: '서울 강남구 강남대로 438', district: '강남구', category: 'ETC', queue_policy: 'ALLOWED', rating: 4.2, reviewCount: 55, waitMinutes: 30, queueCount: 15, gradient: 'linear-gradient(135deg,#30cfd0,#330867)' }),
  store({ store_id: 's10', name: '맥도날드 강남점', address: '서울 강남구 테헤란로 152', district: '강남구', category: 'FOOD', queue_policy: 'ALLOWED', rating: 4.1, reviewCount: 72, waitMinutes: 25, queueCount: 10, gradient: 'linear-gradient(135deg,#f6d365,#fda085)' }),
  store({ store_id: 's11', name: '롯데월드 어드벤처', address: '서울 송파구 올림픽로 240', district: '송파구', category: 'PARK', queue_policy: 'ALLOWED', rating: 4.7, reviewCount: 301, waitMinutes: 70, queueCount: 50, gradient: 'linear-gradient(135deg,#4facfe,#00f2fe)' }),
];

/** 고객 홈 '인기 매장'에 노출되는 매장 (UI-02 시안 순서) */
export const FEATURED_STORE_IDS = ['s1', 's2', 's3', 's4', 's5', 's6'];

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export const ymd = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

interface SeedSpec {
  no: number;
  customer: string;
  agent?: string;
  store: string;
  hours: number;
  party: number;
  memo?: string;
  createdAgo: number; // ms
  desiredInDays: number;
  desiredTime: string;
  /** 정상 흐름에서 도달할 상태 (예외 상태는 final 로 지정) */
  reach: RequestStatus;
  final?: 'CANCELLED' | 'FAILED' | 'DISPUTED';
  settled?: boolean;
  queue?: [number, number];
  reportReason?: string;
}

const specs: SeedSpec[] = [
  // 이준혁(a1) 정산 이력 — UI-10
  { no: 4812, customer: 'c2', agent: 'a1', store: 's10', hours: 1, party: 2, createdAgo: 5 * DAY, desiredInDays: -5, desiredTime: '12:30', reach: 'COMPLETED', final: 'DISPUTED', queue: [14, 1], reportReason: '대행자와 연락이 30분간 되지 않았음' },
  { no: 4813, customer: 'c4', agent: 'a1', store: 's9', hours: 2, party: 2, createdAgo: 3 * DAY, desiredInDays: -3, desiredTime: '18:00', reach: 'MATCHED', final: 'CANCELLED' },
  { no: 4815, customer: 'c2', agent: 'a1', store: 's1', hours: 1, party: 2, createdAgo: 2 * DAY, desiredInDays: -2, desiredTime: '10:00', reach: 'COMPLETED', settled: true, queue: [16, 1] },
  { no: 4816, customer: 'c3', agent: 'a1', store: 's8', hours: 3, party: 1, memo: '내과 접수 부탁', createdAgo: DAY, desiredInDays: -1, desiredTime: '09:00', reach: 'COMPLETED', queue: [30, 1] },
  // 다른 대행자 거래 — UI-11 관리자 모니터링
  { no: 4817, customer: 'c3', agent: 'a2', store: 's5', hours: 1, party: 2, createdAgo: 6 * HOUR, desiredInDays: 0, desiredTime: '11:30', reach: 'WAITING', final: 'FAILED', queue: [22, 15] },
  { no: 4818, customer: 'c4', agent: 'a4', store: 's11', hours: 1, party: 2, createdAgo: 5 * HOUR, desiredInDays: 0, desiredTime: '10:00', reach: 'COMPLETED', final: 'DISPUTED', queue: [40, 1], reportReason: '대행자가 잘못된 줄에 서 있었음' },
  { no: 4819, customer: 'c3', agent: 'a2', store: 's8', hours: 3, party: 1, memo: '내과 접수 부탁', createdAgo: 3 * HOUR, desiredInDays: 3, desiredTime: '09:00', reach: 'MATCHED' },
  { no: 4820, customer: 'c2', agent: 'a3', store: 's7', hours: 2, party: 4, createdAgo: 2 * HOUR, desiredInDays: 0, desiredTime: '12:00', reach: 'COMPLETED', settled: false, queue: [12, 1] },
  // 대행자 목록에 보이는 미매칭 요청 — UI-08
  { no: 4814, customer: 'c2', store: 's7', hours: 2, party: 4, createdAgo: 8 * MIN, desiredInDays: 4, desiredTime: '18:30', reach: 'REQUESTED' },
];

const LOG_NOTES: Record<RequestStatus, string> = {
  REQUESTED: '고객 요청 생성 · 결제 승인(Mock)',
  MATCHED: '대행자 매칭 완료',
  WAITING: '도착 인증(위치 Mock) · 대기 시작',
  READY: '합류 준비 · 입장 임박',
  COMPLETED: '양측 완료 확인 · 결제 확정(Mock)',
  CANCELLED: '요청 취소 · 결제 승인 취소(Mock)',
  FAILED: '최대 대행 시간 초과 · 결제 승인 취소(Mock)',
  DISPUTED: '고객 신고 접수 · 결제 확정 보류',
};

export function createSeed(now = Date.now()): DB {
  const db: DB = {
    version: DB_VERSION,
    users: structuredClone(users),
    stores: structuredClone(stores),
    requests: [],
    matches: [],
    statusLogs: [],
    payments: [],
    reviews: [],
    reports: [],
    notices: [],
  };

  for (const s of specs) {
    const id = `r${s.no}`;
    const created = now - s.createdAgo;
    const price = calcPrice(s.hours);
    const flow: RequestStatus[] = ['REQUESTED', 'MATCHED', 'WAITING', 'READY', 'COMPLETED'];
    const path = flow.slice(0, flow.indexOf(s.reach) + 1);
    if (s.final) path.push(s.final);

    const req: QueueRequest = {
      request_id: id, no: s.no, customer_id: s.customer, store_id: s.store,
      desired_date: ymd(now + s.desiredInDays * DAY), desired_time: s.desiredTime,
      max_hours: s.hours, party_size: s.party, memo: s.memo ?? '', payment_method: 'KAKAOPAY',
      reward: price.reward, fee: price.fee, total: price.total,
      status: path[path.length - 1], created_at: created,
    };
    if (s.queue) {
      req.queue_start_no = s.queue[0];
      req.queue_no = s.queue[1];
    }
    if (path.includes('COMPLETED')) {
      req.agent_confirmed = true;
      req.customer_confirmed = true;
    }

    const pay: Payment = {
      payment_id: `p${s.no}`, request_id: id, amount: price.total, payment_status: 'AUTHORIZED',
      settled: !!s.settled, history: [{ status: 'AUTHORIZED', timestamp: created, note: `${price.total.toLocaleString()}원 선승인` }],
    };

    path.forEach((st, i) => {
      const t = created + i * 3 * MIN + (i >= 3 ? 35 * MIN : 0);
      const log: StatusLog = {
        log_id: `${id}-l${i}`, request_id: id, status: st, timestamp: t, note: LOG_NOTES[st],
        actor: st === 'REQUESTED' || st === 'DISPUTED' ? 'CUSTOMER' : st === 'FAILED' ? 'SYSTEM' : 'AGENT',
      };
      if (st === 'WAITING' && s.queue) log.note = `도착 인증(위치 Mock) · ${s.queue[0]}번째로 대기 시작`;
      if (st === 'MATCHED' && s.agent) {
        const agent = users.find((u) => u.user_id === s.agent)!;
        log.note = `${agent.nickname} 대행자 매칭 완료`;
        db.matches.push({ match_id: `m${s.no}`, request_id: id, agent_id: s.agent, accepted_at: t });
      }
      db.statusLogs.push(log);
      const pe: PaymentStatus | null = paymentEffect(st);
      if (pe) {
        pay.payment_status = pe;
        pay.history.push({ status: pe, timestamp: t, note: LOG_NOTES[st] });
      }
    });

    if (s.reportReason) {
      db.reports.push({
        report_id: `rp${s.no}`, author_id: s.customer, target_id: s.agent!, request_id: id,
        reason: s.reportReason, created_at: created + 50 * MIN,
      });
    }
    if (s.reach === 'COMPLETED' && !s.final) {
      db.reviews.push({
        review_id: `rv${s.no}`, author_id: s.customer, target_id: s.agent!, request_id: id, rating: 5,
        tags: ['시간 정확해요', '소통이 빨라요'], created_at: created + 60 * MIN,
      });
    }
    db.requests.push(req);
    db.payments.push(pay);
  }
  return db;
}
