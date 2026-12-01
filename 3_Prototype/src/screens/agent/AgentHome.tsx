import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AgentNav } from '../../components/RoleNav';
import { AgentTrustBadges, PolicyBadge } from '../../components/trust';
import { Avatar, Mock, ScreenTag, StatusBadge } from '../../components/ui';
import { agentRequests, agentStats, matchOf, storeOf, userOf } from '../../data/selectors';
import { useSessionUserId } from '../../data/session';
import { commit, useDB } from '../../data/store';
import { agentTier } from '../../domain/policy';
import { won } from '../../domain/pricing';
import { isActive } from '../../domain/stateMachine';
import type { StoreCategory } from '../../domain/types';
import { CATEGORY_ICON, fmtAgo, fmtDesired } from '../../lib/format';
import { mockOnly, run } from '../../lib/toast';

type Filter = 'ALL' | StoreCategory | 'ONE_HOUR';
const FILTERS: [Filter, string][] = [
  ['ALL', '전체'],
  ['CAFE', '☕ 카페'],
  ['FOOD', '🍽️ 음식점'],
  ['HOSPITAL', '🏥 병원'],
  ['ONE_HOUR', '1시간 이내'],
];
const DAY = 86_400_000;

/** UI-08 대행자 홈 · FR-04(목록·필터·수락), FR-05(매칭) */
export function AgentHome() {
  const db = useDB();
  const nav = useNavigate();
  const me = useSessionUserId()!;
  const agent = userOf(db, me)!;
  const [filter, setFilter] = useState<Filter>('ALL');
  const stats = agentStats(db, me);
  const myActive = agentRequests(db, me).filter((r) => isActive(r.status));
  const now = Date.now();

  // 수락 가능한 요청 + 최근 다른 대행자에게 매칭된 요청(비활성 표시)
  const list = db.requests
    .filter((r) => {
      if (r.status === 'REQUESTED') return true;
      const m = matchOf(db, r.request_id);
      return r.status === 'MATCHED' && m && m.agent_id !== me && now - m.accepted_at < DAY;
    })
    .filter((r) => {
      if (filter === 'ALL') return true;
      if (filter === 'ONE_HOUR') return r.max_hours === 1;
      return storeOf(db, r.store_id).category === filter;
    })
    .sort((a, b) => (a.status === b.status ? b.created_at - a.created_at : a.status === 'REQUESTED' ? -1 : 1));

  const open = db.requests.filter((r) => r.status === 'REQUESTED').length;
  const ver = agent.agentProfile?.verification ?? { identity: false, training: false };
  const tier = agentTier(agent);

  return (
    <>
      <AgentNav
        right={
          <span className="row small bold green">
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--success)' }} /> 수락 가능
          </span>
        }
      />
      <div className="page">
        <aside className="col scroll m-last" style={{ width: 260, background: '#fff', borderRight: '1.5px solid var(--line)', padding: 24, flexShrink: 0 }}>
          <div className="row" style={{ gap: 12 }}>
            <Avatar name={agent.nickname} size={48} />
            <div>
              <div className="bold" style={{ fontSize: 16 }}>{agent.nickname}</div>
              <div className="small">
                <span style={{ color: 'var(--gold)' }}>★</span> {agent.agentProfile?.rating} <span className="muted-2">({agent.agentProfile?.totalJobs}회)</span>
              </div>
            </div>
          </div>
          <div style={{ marginTop: 10 }}>
            <AgentTrustBadges user={agent} />
          </div>
          <div className="card col" style={{ background: '#F8FAFF', boxShadow: 'none', border: '1.5px solid #DCE7FB', padding: 14, gap: 8, marginTop: 10 }}>
            <div className="small bold">🛡 신뢰 단계 · {tier}</div>
            <VerifyStep done={ver.identity} label="본인인증 (휴대폰·신분증)" onClick={() => run(() => commit('verifyAgent', me, 'identity'), '본인인증이 완료되었습니다 (Mock)')} />
            <VerifyStep
              done={ver.training}
              disabled={!ver.identity}
              label="현장 교대 규칙 교육 (5분)"
              onClick={() => run(() => commit('verifyAgent', me, 'training'), '교육 이수 완료 · 인증 대행자가 되었습니다')}
            />
            <div className="xs muted" style={{ lineHeight: 1.6 }}>
              본인인증 후 요청 수락 가능 · 교육까지 마치면 '인증' 배지 · 평점 4.8↑ · 50회↑ · 성공률 95%↑이면 '우수'
            </div>
          </div>
          <div className="divider" />
          <SideStat label="최근 30일 완료" value={`${stats.completedCount}건`} />
          <SideStat label="최근 30일 수령액" value={won(stats.income)} />
          <SideStat label="성공률" value={`${agent.agentProfile?.successRate}%`} />
          <div className="divider" />
          <div className="small muted">활동 지역</div>
          <div className="row wrap">
            {agent.agentProfile?.regions.map((r) => <span key={r} className="chip on">{r}</span>)}
            <button className="chip" onClick={mockOnly('지역 추가')}>+ 지역 추가</button>
          </div>
          <div className="card" style={{ background: 'var(--primary-weak)', boxShadow: 'none', padding: 16, marginTop: 8 }}>
            <div className="small muted">정산 예정</div>
            <div className="bold blue" style={{ fontSize: 20 }}>{won(stats.pendingAmount)}</div>
            <button className="nav-link blue small bold" style={{ marginTop: 6 }} onClick={() => nav('/a/settlement')}>정산 내역 보기 →</button>
          </div>
        </aside>

        <main className="grow scroll col" style={{ padding: '28px 32px' }}>
          {myActive.map((r) => (
            <button
              key={r.request_id}
              onClick={() => nav(`/a/tasks/${r.request_id}`)}
              className="between on-dark"
              style={{ border: 0, textAlign: 'left', background: 'linear-gradient(135deg,#191F28,#2D4A6B)', color: '#fff', borderRadius: 16, padding: '18px 24px' }}
            >
              <div>
                <div className="small" style={{ color: 'rgba(255,255,255,.6)' }}>진행 중인 대행 · #{r.no}</div>
                <div className="bold" style={{ fontSize: 16, margin: '4px 0 8px' }}>{storeOf(db, r.store_id).name} · {fmtDesired(r.desired_date, r.desired_time)}</div>
                <StatusBadge status={r.status} />
              </div>
              <span className="btn btn-sm btn-primary">작업 화면으로 →</span>
            </button>
          ))}

          <div className="between">
            <div>
              <h2 style={{ fontSize: 20 }}>새 대행 요청</h2>
              <div className="small muted">현재 수락 가능한 요청 {open}건</div>
            </div>
            <button className="chip" onClick={mockOnly('자동 수락')}>🔔 자동 수락 <Mock /></button>
          </div>
          <div className="row wrap">
            {FILTERS.map(([k, l]) => (
              <button key={k} className={`chip${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{l}</button>
            ))}
          </div>

          {!ver.identity && (
            <div className="card between wrap" style={{ background: '#FFF3CD', boxShadow: 'none', gap: 10 }}>
              <div className="small" style={{ color: '#6B4E00' }}>
                <b>본인인증을 완료해야 요청을 수락할 수 있습니다.</b> 고객이 안심하고 맡길 수 있도록 모든 대행자는 인증을 거칩니다.
              </div>
              <button className="btn btn-sm btn-primary" onClick={() => run(() => commit('verifyAgent', me, 'identity'), '본인인증이 완료되었습니다 (Mock)')}>
                본인인증 하기 <Mock />
              </button>
            </div>
          )}
          {list.length === 0 && <div className="card empty">조건에 맞는 요청이 없습니다. 고객 탭에서 새 요청을 만들어 보세요.</div>}
          {list.map((r) => {
            const store = storeOf(db, r.store_id);
            const taken = r.status !== 'REQUESTED';
            const forMe = r.preferred_agent_id === me;
            const forOther = !!r.preferred_agent_id && !forMe;
            const blocked = taken || forOther || !ver.identity;
            return (
              <div key={r.request_id} className="card" style={{ opacity: taken ? 0.55 : 1, border: !taken && now - r.created_at < 10 * 60_000 ? '1.5px solid var(--primary)' : '1.5px solid transparent' }}>
                <div className="row m-wrap" style={{ gap: 16, alignItems: 'flex-start' }}>
                  <div className="center" style={{ width: 52, height: 52, borderRadius: 14, background: store.gradient, fontSize: 22, flexShrink: 0 }}>{CATEGORY_ICON[store.category]}</div>
                  <div className="grow col" style={{ gap: 6 }}>
                    <div className="row m-wrap">
                      <b style={{ fontSize: 16 }}>{store.name}</b>
                      <span className="xs muted-2">#{r.no}</span>
                      {taken ? <StatusBadge status="MATCHED" /> : now - r.created_at < 10 * 60_000 && <span className="badge" style={{ background: 'var(--warn)', color: '#fff' }}>NEW</span>}
                      {!taken && forMe && <span className="badge" style={{ background: '#FFF3CD', color: '#8A6100' }}>⭐ 회원님 지정 요청</span>}
                      {!taken && forOther && <span className="badge" style={{ background: '#F2F4F6', color: '#6B7684' }}>다른 대행자 지정</span>}
                      {store.queue_policy === 'CONDITIONAL' && <PolicyBadge policy="CONDITIONAL" />}
                    </div>
                    <div className="row wrap small" style={{ gap: 14, color: 'var(--text-2)' }}>
                      <span>📅 {fmtDesired(r.desired_date, r.desired_time)}</span>
                      <span>📍 {store.address.replace('서울 ', '')}</span>
                      <span>👥 {r.party_size}명</span>
                      <span>⏰ 최대 {r.max_hours}시간</span>
                    </div>
                    {r.memo && <div className="small muted">💬 {r.memo}</div>}
                    {store.queue_policy === 'CONDITIONAL' && store.policy_note && <div className="small" style={{ color: '#8A6100' }}>! 매장 조건: {store.policy_note}</div>}
                    <div className="xs muted">예상 {store.waitMinutes}분 대기 <Mock /> · 요청 {fmtAgo(r.created_at, now)}</div>
                  </div>
                  <div className="col req-side" style={{ alignItems: 'flex-end', gap: 6 }}>
                    <div className="bold" style={{ fontSize: 20 }}>{won(r.reward)}</div>
                    <div className="xs muted">대행자 수령액</div>
                    <button
                      className="btn btn-sm btn-primary"
                      disabled={blocked}
                      onClick={() => {
                        if (run(() => commit('acceptRequest', r.request_id, me), `#${r.no} 수락 완료 · MATCHED`)) nav(`/a/tasks/${r.request_id}`);
                      }}
                    >
                      {taken ? '매칭됨' : forOther ? '수락 불가' : '수락하기'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </main>
      </div>
      <ScreenTag ui="UI-08" fr="FR-04, 05" />
    </>
  );
}

function VerifyStep({ done, label, onClick, disabled }: { done: boolean; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <div className="between" style={{ fontSize: 13, gap: 6 }}>
      <span style={{ color: done ? 'var(--success)' : 'var(--text-2)' }}>{done ? '✓' : '○'} {label}</span>
      {!done && (
        <button className="btn btn-sm btn-weak" style={{ height: 28, padding: '0 10px', fontSize: 12 }} disabled={disabled} onClick={onClick}>
          진행
        </button>
      )}
    </div>
  );
}

function SideStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="between" style={{ fontSize: 14 }}>
      <span className="muted">{label}</span>
      <b>{value}</b>
    </div>
  );
}
