const pad = (n: number) => String(n).padStart(2, '0');

/** 오전 9:41 */
export function fmtTime(t: number) {
  const d = new Date(t);
  const h = d.getHours();
  return `${h < 12 ? '오전' : '오후'} ${h % 12 === 0 ? 12 : h % 12}:${pad(d.getMinutes())}`;
}

/** 11.02 10:23 */
export const fmtDateTime = (t: number) => {
  const d = new Date(t);
  return `${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** 2026-11-05 + 10:00 → 11.05 (목) 오전 10:00 */
export function fmtDesired(date: string, time: string) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const day = '일월화수목금토'[new Date(y, m - 1, d).getDay()];
  return `${pad(m)}.${pad(d)} (${day}) ${hh < 12 ? '오전' : '오후'} ${hh % 12 === 0 ? 12 : hh % 12}:${pad(mm)}`;
}

/** mm:ss (음수면 00:00) */
export function fmtClock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

export function fmtAgo(t: number, now = Date.now()) {
  const m = Math.floor((now - t) / 60_000);
  if (m < 1) return '방금 전';
  if (m < 60) return `${m}분 전`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}시간 전` : `${Math.floor(h / 24)}일 전`;
}

export const CATEGORY_LABEL = {
  CAFE: '카페', FOOD: '음식점', PARK: '놀이공원', HOSPITAL: '병원/클리닉', SHOPPING: '쇼핑/팝업', ETC: '기타',
} as const;
export const CATEGORY_ICON = {
  CAFE: '☕', FOOD: '🍽️', PARK: '🎢', HOSPITAL: '🏥', SHOPPING: '🛍', ETC: '🎬',
} as const;
