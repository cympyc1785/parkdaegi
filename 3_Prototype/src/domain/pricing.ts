// 고정가 (SSRD v0.2 FR-03): 기본 대행비 = 시간당 단가 × 최대 대행 시간,
// 고객 결제액 = 기본 대행비 + 수수료 10%(고객 부담), 대행자 수령액 = 기본 대행비.
// 단가·수수료율은 미확정 항목(A.I) → 가정값.

// 2026-11-07: ₩15,000 → ₩10,000 (현실성 검토 — 시간당 최저임금 수준, 1시간 고객 결제액 ₩11,000)
export const HOURLY_RATE = 10_000;
export const FEE_RATE = 0.1;
export const MAX_HOURS_OPTIONS = [1, 2, 3, 4] as const;

export interface Price {
  hours: number;
  reward: number; // 기본 대행비 = 대행자 수령액
  fee: number;
  total: number; // 고객 결제액
}

export function calcPrice(hours: number): Price {
  if (!Number.isInteger(hours) || hours < 1 || hours > 4) {
    throw new Error(`최대 대행 시간은 1~4시간이어야 합니다: ${hours}`);
  }
  const reward = HOURLY_RATE * hours;
  const fee = Math.round(reward * FEE_RATE);
  return { hours, reward, fee, total: reward + fee };
}

/** 예상 대기(분) 기준 추천 최대 대행 시간 — 대기보다 짧게 잡으면 FAILED 가능성이 높으므로 올림, 1~4시간 */
export function recommendedHours(waitMinutes: number): number {
  return Math.min(4, Math.max(1, Math.ceil(waitMinutes / 60)));
}

export const won = (n: number) => `₩${n.toLocaleString('ko-KR')}`;
