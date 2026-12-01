import { agentTier, POLICY_LABEL, POLICY_SOURCE_LABEL, QUEUE_RULES, isServiceArea, type AgentTier } from '../domain/policy';
import type { QueuePolicy, Store, User } from '../domain/types';

// 피드백 대응 공통 UI (SSRD v0.5): 매장 정책 배지 · 제휴 표시 · 대행자 신뢰 배지 · 교대 규칙 카드

const POLICY_COLOR: Record<QueuePolicy, [string, string]> = {
  ALLOWED: ['#E6F9EE', '#00A443'],
  CONDITIONAL: ['#FFF3CD', '#856404'],
  NOT_ALLOWED: ['#FDECEC', '#D93A3A'],
  UNVERIFIED: ['#F2F4F6', '#6B7684'],
};
const POLICY_ICON: Record<QueuePolicy, string> = { ALLOWED: '✓', CONDITIONAL: '!', NOT_ALLOWED: '✕', UNVERIFIED: '?' };

/** 매장 대행 허용 정책 배지 (4단계) */
export function PolicyBadge({ policy, onDark }: { policy: QueuePolicy; onDark?: boolean }) {
  const [bg, fg] = POLICY_COLOR[policy];
  return (
    <span className="badge" style={onDark ? { background: fg, color: '#fff' } : { background: bg, color: fg, border: `1px solid ${fg}33` }}>
      {POLICY_ICON[policy]} {POLICY_LABEL[policy]}
    </span>
  );
}

export const PartnerMark = ({ onDark }: { onDark?: boolean }) => (
  <span className="badge" style={onDark ? { background: '#3182F6', color: '#fff' } : { background: '#EBF3FF', color: '#1660C8', border: '1px solid #3182F633' }}>
    🤝 제휴 매장
  </span>
);

export const SoonMark = () => (
  <span className="badge" style={{ background: '#191F28', color: '#fff' }}>
    🗓 오픈 예정 지역
  </span>
);

/** 매장 배지 묶음: 오픈 예정이면 그것만, 아니면 정책 + 제휴 */
export function StoreBadges({ store, onDark }: { store: Store; onDark?: boolean }) {
  if (!isServiceArea(store.area)) return <SoonMark />;
  return (
    <>
      <PolicyBadge policy={store.queue_policy} onDark={onDark} />
      {store.partner && <PartnerMark onDark={onDark} />}
    </>
  );
}

/** 정책 출처·확인일 한 줄 */
export function PolicySource({ store }: { store: Store }) {
  if (!store.policy_source) return null;
  return (
    <span className="xs muted">
      출처: {POLICY_SOURCE_LABEL[store.policy_source]}
      {store.policy_checked_at ? ` · 확인일 ${store.policy_checked_at.replace(/-/g, '.')}` : ''}
    </span>
  );
}

const TIER_STYLE: Record<AgentTier, [string, string, string]> = {
  신규: ['#F2F4F6', '#6B7684', '🌱 신규 대행자'],
  인증: ['#EBF3FF', '#1660C8', '🛡 인증 대행자'],
  우수: ['#FFF3CD', '#8A6100', '🏅 우수 대행자'],
};

/** 대행자 신뢰 배지: 단계 + 본인인증·교육 이수 여부 */
export function AgentTrustBadges({ user, onDark, compact }: { user: User | undefined; onDark?: boolean; compact?: boolean }) {
  if (!user) return null;
  const tier = agentTier(user);
  const v = user.agentProfile?.verification ?? { identity: false, training: false };
  const [bg, fg, label] = TIER_STYLE[tier];
  const chip = (ok: boolean, text: string) => (
    <span
      className="badge"
      style={onDark ? { background: 'rgba(255,255,255,.12)', color: ok ? '#9BE7B4' : 'rgba(255,255,255,.5)' } : { background: ok ? '#E6F9EE' : '#F2F4F6', color: ok ? '#00A443' : '#8B95A1' }}
    >
      {ok ? '✓' : '·'} {text}
    </span>
  );
  return (
    <span className="row wrap" style={{ gap: 4, display: 'inline-flex' }}>
      <span className="badge" style={{ background: bg, color: fg }}>{label}</span>
      {!compact && chip(v.identity, '본인인증')}
      {!compact && chip(v.training, '교육 이수')}
    </span>
  );
}

/** 현장 교대 규칙 카드 (고객 동의 · 대행자 상시 표시) */
export function RulesCard({ note, title = '현장 교대 규칙' }: { note?: string; title?: string }) {
  return (
    <div className="card" style={{ background: '#F8FAFF', boxShadow: 'none', border: '1.5px solid #DCE7FB' }}>
      <div className="bold" style={{ marginBottom: 8 }}>📋 {title}</div>
      <ol style={{ margin: 0, paddingLeft: 18, fontSize: 13, lineHeight: 1.75, color: 'var(--text-2)' }}>
        {QUEUE_RULES.map((r) => <li key={r}>{r}</li>)}
      </ol>
      {note && (
        <div className="small" style={{ marginTop: 8, background: '#FFF3CD', color: '#6B4E00', borderRadius: 8, padding: '6px 10px' }}>
          이 매장 조건: {note}
        </div>
      )}
    </div>
  );
}
