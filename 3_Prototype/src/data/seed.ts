import { calcPrice } from '../domain/pricing';
import { paymentEffect } from '../domain/stateMachine';
import type { DB, Payment, PaymentStatus, Post, QueueRequest, RequestStatus, Store, StatusLog, User } from '../domain/types';

// Mock 초기 데이터. 화면 간 수치 불일치를 막기 위해 통계는 화면에서 이 데이터로부터 계산한다.
// 데모 계정: 고객 customer@parkdaegi.kr / 대행자 agent@parkdaegi.kr / 관리자 admin@parkdaegi.kr (비밀번호 아무 값)

export const DB_VERSION = 5; // v2: 매장 데이터 교체 · v3: 단가 ₩10,000, 성심당 · v4: 피드백 대응(매장 정책 4단계·서비스 권역, 대행자 인증, 현장 분쟁 신고, 커뮤니티) · v5: 커뮤니티 "득템 자랑" → "방문 인증"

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
    agentProfile: { rating: 4.9, totalJobs: 127, successRate: 98, regions: ['성동구', '강남구'], verification: { identity: true, training: true } },
  },
  {
    user_id: 'a2', role: 'AGENT', nickname: '박지훈', contact: 'jihoon@email.com', status: 'ACTIVE',
    agentProfile: { rating: 4.6, totalJobs: 52, successRate: 95, regions: ['강남구', '마포구'], verification: { identity: true, training: false } },
  },
  {
    user_id: 'a3', role: 'AGENT', nickname: '박수진', contact: 'sujin@email.com', status: 'ACTIVE',
    agentProfile: { rating: 4.8, totalJobs: 88, successRate: 97, regions: ['성동구', '송파구'], verification: { identity: true, training: true } },
  },
  {
    user_id: 'a4', role: 'AGENT', nickname: '정유진', contact: 'yujin@email.com', status: 'ACTIVE',
    agentProfile: { rating: 4.5, totalJobs: 31, successRate: 93, regions: ['송파구'], verification: { identity: false, training: false } },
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

// 시연용 매장 — 성심당 본점(s12)만 실존 매장(대전 대표 웨이팅 맛집), 나머지는 가상. 대기 정책·대기 시간은 모두 시연용 가정값이며
// 실제 매장의 정책과 무관하다 (매장 상세에 안내 문구 표시).
// 배달·원격 웨이팅으로 해결되는 일반 체인점은 제외하고, 현장 대기가 1시간 안팎 이상인 오픈런·웨이팅 맛집·한정판 팝업·
// 소아과 오픈런·테마파크 위주로 구성. 결제 금액은 예상 대기 기준 추천 시간(recommendedHours)으로 표시한다.
export const stores: Store[] = [
  store({ store_id: 's1', name: '성수 베이글 하우스', address: '서울 성동구 성수동 연무장길 (가상)', district: '성동구', category: 'CAFE', queue_policy: 'ALLOWED', rating: 4.8, reviewCount: 1240, waitMinutes: 50, queueCount: 28, gradient: 'linear-gradient(135deg,#f6d365,#fda085)', badge: '🔥 오픈런', hours: '08:00 – 18:00 (재료 소진 시 마감)', phone: '0507-0000-0001', area: '성수', partner: true, policy_source: 'PARTNER', policy_checked_at: '2026-11-20' }),
  store({ store_id: 's2', name: '연남 수제 도넛 공방', address: '서울 마포구 연남동 (가상)', district: '마포구', category: 'CAFE', rating: 4.7, reviewCount: 860, waitMinutes: 60, queueCount: 30, gradient: 'linear-gradient(135deg,#ff9a9e,#fecfef)', badge: '한정 수량', hours: '11:00 – 20:00', area: '홍대', queue_policy: 'CONDITIONAL', policy_note: '입장 10분 전까지 고객 합류 필수 · 1인 2박스 한정', policy_source: 'STORE_CONFIRMED', policy_checked_at: '2026-11-18' }),
  store({ store_id: 's3', name: '잠실 어드벤처 파크 · 자이로 드롭', address: '서울 송파구 잠실동 (가상)', district: '송파구', category: 'PARK', queue_policy: 'ALLOWED', rating: 4.9, reviewCount: 5120, waitMinutes: 120, queueCount: 180, gradient: 'linear-gradient(135deg,#4facfe,#00f2fe)', badge: '⏱ 핫플', hours: '10:00 – 21:00', area: '잠실', policy_source: 'STORE_CONFIRMED', policy_checked_at: '2026-11-10' }),
  store({ store_id: 's4', name: '안국 한옥 디저트 카페', address: '서울 종로구 안국동 (가상)', district: '종로구', category: 'CAFE', rating: 4.6, reviewCount: 2310, waitMinutes: 70, queueCount: 35, gradient: 'linear-gradient(135deg,#a8edea,#fed6e3)', area: '안국', queue_policy: 'UNVERIFIED', policy_source: 'USER_REPORT', policy_checked_at: '2026-11-05' }),
  store({ store_id: 's5', name: '을지로 노포 평양냉면', address: '서울 중구 을지로 (가상)', district: '중구', category: 'FOOD', queue_policy: 'ALLOWED', rating: 4.7, reviewCount: 1830, waitMinutes: 60, queueCount: 40, gradient: 'linear-gradient(135deg,#fa709a,#fee140)', badge: '웨이팅 맛집', hours: '11:00 – 21:00', area: '을지로', policy_source: 'STORE_CONFIRMED', policy_checked_at: '2026-11-12' }),
  store({ store_id: 's6', name: '성수 명품 브랜드 팝업', address: '서울 성동구 성수동 (가상)', district: '성동구', category: 'SHOPPING', queue_policy: 'NOT_ALLOWED', rating: 4.5, reviewCount: 640, waitMinutes: 150, queueCount: 90, gradient: 'linear-gradient(135deg,#434343,#a18cd1)', hours: '11:00 – 20:00 (기간 한정)', area: '성수', policy_note: '브랜드 정책상 본인 대기만 허용', policy_source: 'STORE_CONFIRMED', policy_checked_at: '2026-11-15' }),
  store({ store_id: 's7', name: '성수 캐릭터 굿즈 팝업', address: '서울 성동구 성수동 (가상)', district: '성동구', category: 'SHOPPING', queue_policy: 'ALLOWED', rating: 4.8, reviewCount: 920, waitMinutes: 180, queueCount: 120, gradient: 'linear-gradient(135deg,#a18cd1,#fbc2eb)', badge: '🎁 한정판', hours: '10:30 – 20:00 (11.20까지)', area: '성수', partner: true, policy_source: 'PARTNER', policy_checked_at: '2026-11-21' }),
  store({ store_id: 's8', name: '도곡 튼튼소아청소년과', address: '서울 강남구 도곡동 (가상)', district: '강남구', category: 'HOSPITAL', rating: 4.6, reviewCount: 410, waitMinutes: 110, queueCount: 45, gradient: 'linear-gradient(135deg,#89f7fe,#66a6ff)', badge: '오픈런', hours: '08:30 – 18:00 (접수 마감 17:00)', area: '강남', queue_policy: 'CONDITIONAL', policy_note: '대행자는 대기만 가능 · 접수는 보호자 본인 확인 후 진행', policy_source: 'STORE_CONFIRMED', policy_checked_at: '2026-11-19' }),
  store({ store_id: 's9', name: '홍대 돈코츠 라멘 본점', address: '서울 마포구 서교동 (가상)', district: '마포구', category: 'FOOD', queue_policy: 'ALLOWED', rating: 4.6, reviewCount: 1520, waitMinutes: 70, queueCount: 32, gradient: 'linear-gradient(135deg,#f093fb,#f5576c)', area: '홍대', partner: true, policy_source: 'PARTNER', policy_checked_at: '2026-11-22' }),
  store({ store_id: 's10', name: '망원 소금빵 베이커리', address: '서울 마포구 망원동 (가상)', district: '마포구', category: 'CAFE', rating: 4.5, reviewCount: 780, waitMinutes: 55, queueCount: 26, gradient: 'linear-gradient(135deg,#f6d365,#fda085)', hours: '09:00 – 소진 시', area: '홍대', queue_policy: 'UNVERIFIED', policy_source: 'USER_REPORT', policy_checked_at: '2026-11-08' }),
  store({ store_id: 's12', name: '성심당 본점', address: '대전 중구 은행동', district: '대전 중구', category: 'CAFE', rating: 4.9, reviewCount: 12800, waitMinutes: 80, queueCount: 70, gradient: 'linear-gradient(135deg,#c79081,#dfa579)', badge: '🥖 대전 명물', hours: '08:00 – 22:00 (시연용 정보)', phone: '(시연용 정보)', area: '대전', queue_policy: 'UNVERIFIED', policy_source: 'USER_REPORT', policy_checked_at: '2026-11-07' }),
  store({ store_id: 's11', name: '용인 판타지 랜드 · 우든 코스터', address: '경기 용인시 처인구 (가상)', district: '경기 용인', category: 'PARK', queue_policy: 'ALLOWED', rating: 4.8, reviewCount: 4300, waitMinutes: 150, queueCount: 220, gradient: 'linear-gradient(135deg,#43e97b,#38f9d7)', hours: '10:00 – 22:00', area: '용인', policy_source: 'STORE_CONFIRMED', policy_checked_at: '2026-11-09' }),
];

/** 고객 홈 '인기 매장' — 서비스 권역(성수·홍대·강남) 매장을 앞에 */
export const FEATURED_STORE_IDS = ['s1', 's7', 's9', 's2', 's8', 's6', 's10', 's12', 's3'];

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
  siteIssue?: string;
}

const specs: SeedSpec[] = [
  // 이준혁(a1) 정산 이력 — UI-10
  { no: 4812, customer: 'c2', agent: 'a1', store: 's2', hours: 1, party: 2, createdAgo: 5 * DAY, desiredInDays: -5, desiredTime: '12:30', reach: 'COMPLETED', final: 'DISPUTED', queue: [14, 1], reportReason: '대행자와 연락이 30분간 되지 않았음' },
  { no: 4813, customer: 'c4', agent: 'a1', store: 's9', hours: 2, party: 2, createdAgo: 3 * DAY, desiredInDays: -3, desiredTime: '18:00', reach: 'MATCHED', final: 'CANCELLED' },
  { no: 4815, customer: 'c2', agent: 'a1', store: 's1', hours: 1, party: 2, createdAgo: 2 * DAY, desiredInDays: -2, desiredTime: '10:00', reach: 'COMPLETED', settled: true, queue: [16, 1] },
  { no: 4816, customer: 'c3', agent: 'a1', store: 's8', hours: 3, party: 1, memo: '소아과 오픈런 접수 부탁 (아이 1명)', createdAgo: DAY, desiredInDays: -1, desiredTime: '09:00', reach: 'COMPLETED', queue: [30, 1] },
  // 다른 대행자 거래 — UI-11 관리자 모니터링
  { no: 4817, customer: 'c3', agent: 'a2', store: 's9', hours: 1, party: 2, createdAgo: 6 * HOUR, desiredInDays: 0, desiredTime: '11:30', reach: 'WAITING', final: 'FAILED', queue: [22, 15], siteIssue: '앞줄 손님이 대리 대기에 항의 — 매장 직원이 허용 매장임을 안내했으나 시간 지연' },
  { no: 4818, customer: 'c4', agent: 'a4', store: 's7', hours: 1, party: 2, createdAgo: 5 * HOUR, desiredInDays: 0, desiredTime: '10:00', reach: 'COMPLETED', final: 'DISPUTED', queue: [40, 1], reportReason: '대행자가 잘못된 줄에 서 있었음' },
  { no: 4819, customer: 'c3', agent: 'a2', store: 's8', hours: 3, party: 1, memo: '소아과 오픈런 접수 부탁 (아이 1명)', createdAgo: 3 * HOUR, desiredInDays: 3, desiredTime: '09:00', reach: 'MATCHED' },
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

const POSTS: (Omit<Post, 'created_at' | 'likes'> & { ago: number; likes: number })[] = [
  { post_id: 'po1', author_id: 'c2', kind: 'BRAG', store_id: 's7', text: '한정판 피규어 3시간 대기였는데 대행 덕분에 카페에서 기다리다 입장 직전에 합류했어요. 방문 인증합니다 📸', ago: 3 * 60 * 60_000, likes: 3 },
  { post_id: 'po2', author_id: 'c3', kind: 'REVIEW', store_id: 's8', text: '소아과 오픈런, 아이 데리고 1시간 넘게 서 있을 필요가 없었어요. 접수는 제가 직접 해야 한다는 안내가 미리 있어서 좋았습니다.', ago: 26 * 60 * 60_000, likes: 5 },
  { post_id: 'po3', author_id: 'a1', kind: 'TIP', store_id: 's1', text: '[대행자 팁] 성수 베이글은 10시 전후가 제일 길어요. 9시 반 요청이면 합류 알림이 10시 20분쯤 갑니다.', ago: 2 * 24 * 60 * 60_000, likes: 4 },
  { post_id: 'po4', author_id: 'c4', kind: 'REVIEW', store_id: 's9', text: '라멘 웨이팅 70분… 대행자님이 순번을 계속 업데이트해 주셔서 근처 소품샵 구경하다 딱 맞춰 들어갔어요.', ago: 3 * 24 * 60 * 60_000, likes: 2 },
];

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
    posts: POSTS.map(({ ago, likes, ...p }) => ({ ...p, created_at: now - ago, likes: ['c2', 'c3', 'c4', 'a1', 'a2', 'a3'].slice(0, likes).filter((u) => u !== p.author_id) })),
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
        reason: s.reportReason, created_at: created + 50 * MIN, kind: 'PAYMENT_DISPUTE',
      });
    }
    // 현장 분쟁 신고 예시 (대행자 → 운영자, 피드백 대응 C)
    if (s.siteIssue) {
      db.reports.push({
        report_id: `rs${s.no}`, author_id: s.agent!, target_id: s.customer, request_id: id,
        reason: s.siteIssue, created_at: created + 20 * MIN, kind: 'SITE_ISSUE', resolved: false,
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
