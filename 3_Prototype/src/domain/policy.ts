import type { AgentVerification, PolicySource, QueuePolicy, Store, User } from './types';

// 피드백 대응 규칙 (SSRD v0.5)
//  A. 초기 서비스 권역 한정 + 매장 대행 허용 정책 4단계
//  B. 대행자 신뢰 단계

/** 초기 서비스 권역 — 이 밖의 매장은 '오픈 예정' (요청 불가, 알림 신청만) */
export const SERVICE_AREAS = ['성수', '홍대', '강남'] as const;
export const isServiceArea = (area: string) => (SERVICE_AREAS as readonly string[]).includes(area);

export const POLICY_LABEL: Record<QueuePolicy, string> = {
  ALLOWED: '대행 허용',
  CONDITIONAL: '조건부 허용',
  NOT_ALLOWED: '대행 불가',
  UNVERIFIED: '정책 미확인',
};
export const POLICY_SOURCE_LABEL: Record<PolicySource, string> = {
  PARTNER: '제휴 계약',
  STORE_CONFIRMED: '매장 확인',
  USER_REPORT: '사용자 제보',
};

/** 요청 가능 여부와 사유 — 서비스 권역 안 + 허용/조건부 허용 매장만 */
export function requestability(store: Store): { ok: boolean; reason?: string } {
  if (!isServiceArea(store.area)) return { ok: false, reason: `${store.area} 지역은 오픈 예정입니다 (현재 성수·홍대·강남만 운영)` };
  if (store.queue_policy === 'NOT_ALLOWED') return { ok: false, reason: '대기 교대가 허용되지 않는 매장입니다 (PR-07)' };
  if (store.queue_policy === 'UNVERIFIED') return { ok: false, reason: '대행 허용 여부가 아직 확인되지 않은 매장입니다' };
  return { ok: true };
}

/** 현장 교대 규칙 — 고객 요청 시 동의, 대행자 화면에 상시 표시 (피드백 대응 C) */
export const QUEUE_RULES = [
  '대행자 1명은 1팀만 대기합니다 (여러 자리 맡기 금지)',
  '입장은 요청한 인원까지만 합류할 수 있습니다',
  '고객은 입장 차례 전에 반드시 합류해야 합니다 (READY 알림 후 이동)',
  '대행자는 박대기 표식(명찰)을 착용하고, 요청 시 매장 허용 안내 화면을 보여줍니다',
  '현장 분쟁이 생기면 다투지 말고 매장 직원 호출 → 앱에서 현장 분쟁 신고',
] as const;

export type AgentTier = '신규' | '인증' | '우수';
/** 대행자 신뢰 단계: 신규(인증 전) → 인증(본인인증 + 교육 이수) → 우수(인증 + 평점 4.8↑ + 50회↑ + 성공률 95%↑) */
export function agentTier(u: Pick<User, 'agentProfile'> | undefined): AgentTier {
  const p = u?.agentProfile;
  const v: AgentVerification = p?.verification ?? { identity: false, training: false };
  if (!p || !v.identity || !v.training) return '신규';
  if (p.rating >= 4.8 && p.totalJobs >= 50 && p.successRate >= 95) return '우수';
  return '인증';
}

/** 안심 보상 정책 (Mock) — 대행자 귀책 실패 시 */
export const SAFE_COMPENSATION = '대행자 귀책으로 입장하지 못하면 결제 전액 승인 취소 + ₩3,000 쿠폰';
