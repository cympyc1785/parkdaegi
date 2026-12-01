import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Logo } from '../../components/TopNav';
import { AgentTrustBadges } from '../../components/trust';
import { Mock, PaymentBadge, ScreenTag, StatusBadge, Timeline } from '../../components/ui';
import { agentOf, logsOf, paymentOf, requestOf, storeOf, userOf } from '../../data/selectors';
import { logout } from '../../data/session';
import { commit, useDB } from '../../data/store';
import { won } from '../../domain/pricing';
import { PAYMENT_LABEL } from '../../domain/stateMachine';
import type { DB, RequestStatus } from '../../domain/types';
import { fmtDateTime } from '../../lib/format';
import { mockOnly, run } from '../../lib/toast';

type Tab = 'dashboard' | 'disputes' | 'users';
const ALL_STATUS: RequestStatus[] = ['REQUESTED', 'MATCHED', 'WAITING', 'READY', 'COMPLETED', 'CANCELLED', 'FAILED', 'DISPUTED'];
const BAR_COLOR: Record<RequestStatus, string> = {
  REQUESTED: '#B0B8C1', MATCHED: '#FFC107', WAITING: '#3182F6', READY: '#FF6B35',
  COMPLETED: '#00C851', CANCELLED: '#D1D6DB', FAILED: '#E5484D', DISPUTED: '#E65100',
};

/** UI-11 관리자 대시보드 · FR-12 (분쟁 처리 FR-09 연계) */
export function AdminDashboard() {
  const db = useDB();
  const nav = useNavigate();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [statusFilter, setStatusFilter] = useState<RequestStatus | 'ALL'>('ALL');
  const sorted = [...db.requests].sort((a, b) => b.created_at - a.created_at);
  const [selId, setSelId] = useState<string | undefined>(sorted[0]?.request_id);
  const sel = requestOf(db, selId) ?? sorted[0];

  const openDisputes = db.requests.filter((r) => r.status === 'DISPUTED' && !r.dispute_resolution);
  const openSite = db.reports.filter((r) => r.kind === 'SITE_ISSUE' && !r.resolved);

  const menu: [string, Tab | null][] = [
    ['대시보드', 'dashboard'], ['사용자 관리', 'users'], ['대행 요청 관리', 'dashboard'], ['매장 관리', null],
    ['정산 관리', null], ['분쟁 관리', 'disputes'], ['설정', null],
  ];

  return (
    <div className="page admin-page" style={{ height: '100%' }}>
      <aside className="col" style={{ width: 210, background: '#1A2238', color: '#fff', padding: '22px 14px', flexShrink: 0, gap: 4 }}>
        <div className="row" style={{ marginBottom: 20, color: '#fff' }}>
          <Logo /> <span className="badge" style={{ background: 'rgba(255,255,255,.12)', color: '#fff' }}>Admin</span>
        </div>
        {menu.map(([label, t], i) => (
          <div key={label}>
            {(i === 0 || i === 4) && <div className="xs bold" style={{ color: 'rgba(255,255,255,.35)', letterSpacing: 1, padding: '12px 10px 6px' }}>{i === 0 ? 'MAIN' : 'FINANCE'}</div>}
            <button
              onClick={t ? () => setTab(t) : mockOnly(label)}
              className="row"
              style={{ width: '100%', height: 38, border: 0, borderRadius: 10, padding: '0 12px', fontSize: 14, color: tab === t && (label !== '대행 요청 관리') ? '#fff' : 'rgba(255,255,255,.6)', background: tab === t && label !== '대행 요청 관리' ? 'rgba(49,130,246,.35)' : 'transparent', justifyContent: 'space-between' }}
            >
              {label}
              {label === '분쟁 관리' && openDisputes.length + openSite.length > 0 && <span className="badge" style={{ background: 'var(--warn)', color: '#fff' }}>{openDisputes.length + openSite.length}</span>}
              {!t && <span className="mock" style={{ color: 'rgba(255,255,255,.4)', borderColor: 'rgba(255,255,255,.2)' }}>Mock</span>}
            </button>
          </div>
        ))}
        <div className="grow" />
        <button className="nav-link small" style={{ color: 'rgba(255,255,255,.5)', textAlign: 'left', padding: 10, marginBottom: 40 }} onClick={() => { logout(); nav('/admin/login'); }}>
          로그아웃
        </button>
      </aside>

      <div className="grow col" style={{ gap: 0, minWidth: 0 }}>
        <header className="topnav" style={{ padding: '0 28px' }}>
          {(['dashboard', 'disputes', 'users'] as Tab[]).map((t) => (
            <button key={t} className={`nav-link${tab === t ? ' active' : ''}`} style={{ fontSize: 15 }} onClick={() => setTab(t)}>
              {t === 'dashboard' ? '대시보드' : t === 'disputes' ? `분쟁 관리${openDisputes.length + openSite.length ? ` (${openDisputes.length + openSite.length})` : ''}` : '사용자 관리'}
            </button>
          ))}
          <div className="grow" />
          <span className="small muted">실시간 반영 · 다른 탭의 거래가 즉시 표시됩니다</span>
        </header>

        <div className="page" style={{ padding: '20px 28px', gap: 20 }}>
          <main className="grow col scroll" style={{ minWidth: 0 }}>
            {tab === 'dashboard' && (
              <Dashboard db={db} sorted={sorted} sel={sel?.request_id} onSelect={setSelId} statusFilter={statusFilter} setStatusFilter={setStatusFilter} />
            )}
            {tab === 'disputes' && <Disputes db={db} onSelect={(id) => { setSelId(id); }} sel={sel?.request_id} />}
            {tab === 'users' && <Users db={db} />}
          </main>
          {sel && tab !== 'users' && <DetailPanel db={db} id={sel.request_id} />}
        </div>
      </div>
      <ScreenTag ui="UI-11" fr="FR-12" />
    </div>
  );
}

function Dashboard({ db, sorted, sel, onSelect, statusFilter, setStatusFilter }: {
  db: DB; sorted: DB['requests']; sel?: string; onSelect: (id: string) => void;
  statusFilter: RequestStatus | 'ALL'; setStatusFilter: (s: RequestStatus | 'ALL') => void;
}) {
  const today = new Date().toDateString();
  const todays = db.requests.filter((r) => new Date(r.created_at).toDateString() === today);
  const count = (s: RequestStatus) => db.requests.filter((r) => r.status === s).length;
  const inProgress = count('MATCHED') + count('WAITING') + count('READY');
  const feeToday = todays.filter((r) => paymentOf(db, r.request_id).payment_status === 'CONFIRMED').reduce((a, r) => a + r.fee, 0);
  const disputes = db.requests.filter((r) => r.status === 'DISPUTED' && !r.dispute_resolution).length;
  const siteOpen = db.reports.filter((r) => r.kind === 'SITE_ISSUE' && !r.resolved).length;
  const total = db.requests.length;
  const hours = Array.from({ length: 12 }, (_, i) => 9 + i);
  const byHour = hours.map((h) => todays.filter((r) => new Date(r.created_at).getHours() === h).length);
  const maxH = Math.max(1, ...byHour);
  const rows = sorted.filter((r) => statusFilter === 'ALL' || r.status === statusFilter);

  return (
    <>
      <div className="grid-4">
        <Kpi label="오늘 총 요청" value={String(todays.length)} sub={`전체 누적 ${total}건`} />
        <Kpi label="현재 진행 중" value={String(inProgress)} sub={`MATCHED ${count('MATCHED')} · WAITING ${count('WAITING')} · READY ${count('READY')}`} />
        <Kpi label="오늘 수수료 수입" value={won(feeToday)} sub="결제 CONFIRMED 기준" />
        <Kpi label="분쟁 대기" value={String(disputes + siteOpen)} sub={`결제 분쟁 ${disputes} · 현장 분쟁 ${siteOpen}`} warn={disputes + siteOpen > 0} />
      </div>

      <div className="row" style={{ gap: 16, alignItems: 'stretch' }}>
        <div className="card grow">
          <div className="card-title">오늘 시간대별 요청 수</div>
          <div className="row" style={{ alignItems: 'flex-end', height: 120, gap: 8 }}>
            {hours.map((h, i) => (
              <div key={h} className="col" style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                <span className="xs muted">{byHour[i] || ''}</span>
                <div style={{ width: '100%', height: Math.max(3, (byHour[i] / maxH) * 80), background: byHour[i] ? 'var(--primary)' : 'var(--line)', borderRadius: 4 }} />
                <span className="xs muted">{h}시</span>
              </div>
            ))}
          </div>
        </div>
        <div className="card" style={{ width: 280, flexShrink: 0 }}>
          <div className="card-title">요청 상태 분포 · {total}건</div>
          {ALL_STATUS.map((s) => {
            const c = count(s);
            return (
              <button key={s} onClick={() => setStatusFilter(statusFilter === s ? 'ALL' : s)} className="col" style={{ width: '100%', gap: 3, border: 0, background: statusFilter === s ? 'var(--primary-weak)' : 'none', borderRadius: 6, padding: '3px 6px', marginBottom: 2 }}>
                <div className="between xs" style={{ width: '100%' }}>
                  <b style={{ color: 'var(--text-2)' }}>{s}</b>
                  <span className="muted">{c} ({total ? Math.round((c / total) * 100) : 0}%)</span>
                </div>
                <div style={{ width: '100%', height: 5, background: 'var(--line-2)', borderRadius: 3 }}>
                  <div style={{ width: `${total ? (c / total) * 100 : 0}%`, height: '100%', background: BAR_COLOR[s], borderRadius: 3 }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="between" style={{ marginBottom: 6 }}>
          <div className="card-title" style={{ margin: 0 }}>대행 요청 목록 {statusFilter !== 'ALL' && <span className="small muted">· {statusFilter} 필터</span>}</div>
          {statusFilter !== 'ALL' && <button className="chip" onClick={() => setStatusFilter('ALL')}>필터 해제 ✕</button>}
        </div>
        <RequestTable db={db} rows={rows} sel={sel} onSelect={onSelect} />
      </div>
    </>
  );
}

function RequestTable({ db, rows, sel, onSelect }: { db: DB; rows: DB['requests']; sel?: string; onSelect: (id: string) => void }) {
  return (
    <table className="table">
      <thead>
        <tr><th>ID</th><th>매장 / 고객</th><th>대행자</th><th>요청 상태</th><th>금액</th><th>결제 상태</th><th>생성</th></tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.request_id} className={`clickable${sel === r.request_id ? ' sel' : ''}`} onClick={() => onSelect(r.request_id)}>
            <td className="bold">#{r.no}</td>
            <td>
              <b>{storeOf(db, r.store_id).name}</b>
              <div className="xs muted">{userOf(db, r.customer_id)?.nickname} 고객</div>
            </td>
            <td>{agentOf(db, r.request_id)?.nickname ?? <span className="muted-2">미배정</span>}</td>
            <td><StatusBadge status={r.status} /></td>
            <td>{won(r.total)}</td>
            <td><PaymentBadge status={paymentOf(db, r.request_id).payment_status} noMock /></td>
            <td className="xs muted">{fmtDateTime(r.created_at)}</td>
          </tr>
        ))}
        {!rows.length && <tr><td colSpan={7} className="empty">해당 상태의 요청이 없습니다.</td></tr>}
      </tbody>
    </table>
  );
}

function DetailPanel({ db, id }: { db: DB; id: string }) {
  const r = requestOf(db, id)!;
  const pay = paymentOf(db, id);
  const cust = userOf(db, r.customer_id)!;
  const agent = agentOf(db, id);
  const report = db.reports.find((x) => x.request_id === id && x.kind !== 'SITE_ISSUE');
  const siteIssues = db.reports.filter((x) => x.request_id === id && x.kind === 'SITE_ISSUE');
  const pending = r.status === 'DISPUTED' && !r.dispute_resolution;
  const resolve = (res: 'CONFIRMED' | 'REFUNDED') =>
    run(() => commit('resolveDispute', id, res), `#${r.no} 분쟁 처리 완료 · ${res === 'CONFIRMED' ? '결제 확정' : '환불'}`);

  return (
    <aside className="col scroll" style={{ width: 360, flexShrink: 0 }}>
      <div className="card col" style={{ gap: 10 }}>
        <div className="between">
          <div className="bold" style={{ fontSize: 17 }}>거래 상세 #{r.no}</div>
        </div>
        <div className="row wrap">
          <StatusBadge status={r.status} />
          <PaymentBadge status={pay.payment_status} />
        </div>
        <div className="small muted">{storeOf(db, r.store_id).name} · {r.desired_date} {r.desired_time} · {r.party_size}명</div>
        <div className="divider" style={{ margin: '2px 0' }} />
        <div className="small bold">참여자</div>
        <div className="kv"><span>고객</span><span>{cust.nickname} · {cust.contact}</span></div>
        <div className="kv"><span>대행자</span><span>{agent ? `${agent.nickname} · ★${agent.agentProfile?.rating}` : '미배정 (매칭 대기)'}</span></div>
        <div className="divider" style={{ margin: '2px 0' }} />
        <div className="small bold">결제 정보 <Mock /></div>
        <div className="kv"><span>기본 대행비 ({r.max_hours}시간)</span><span>{won(r.reward)}</span></div>
        <div className="kv"><span>수수료 10% (고객 부담)</span><span>+{won(r.fee)}</span></div>
        <div className="kv"><span>고객 결제액</span><span className="blue">{won(r.total)}</span></div>
        <div className="kv"><span>대행자 수령액</span><span>{won(r.reward)}</span></div>
      </div>

      {siteIssues.map((x) => (
        <div key={x.report_id} className="card col" style={{ gap: 8, border: '1.5px solid #FFE08A', background: '#FFFBEB' }}>
          <div className="bold" style={{ color: '#8A6100' }}>⚠ 현장 분쟁 신고</div>
          <div className="small">"{x.reason}" <span className="muted">— {userOf(db, x.author_id)?.nickname}, {fmtDateTime(x.created_at)}</span></div>
          {x.resolved ? (
            <div className="small bold green">확인 처리 완료</div>
          ) : (
            <button className="btn btn-sm btn-primary" onClick={() => run(() => commit('resolveSiteIssue', x.report_id), '현장 분쟁 확인 처리 완료')}>
              매장 연락·중재 완료 → 확인 처리
            </button>
          )}
        </div>
      ))}

      {r.status === 'DISPUTED' && (
        <div className="card col" style={{ gap: 8, border: '1.5px solid #FFD9CC', background: '#FFF8F5' }}>
          <div className="bold orange">⚠ 분쟁 처리 (DISPUTED)</div>
          {report && <div className="small">"{report.reason}" <span className="muted">— {userOf(db, report.author_id)?.nickname}, {fmtDateTime(report.created_at)}</span></div>}
          {pending ? (
            <div className="row">
              <button className="btn btn-sm btn-success grow" onClick={() => resolve('CONFIRMED')}>결제 확정 (CONFIRMED)</button>
              <button className="btn btn-sm btn-danger grow" onClick={() => resolve('REFUNDED')}>환불 처리 (REFUNDED)</button>
            </div>
          ) : (
            <div className="small bold green">처리 완료 · {r.dispute_resolution === 'CONFIRMED' ? '결제 확정' : '환불'}</div>
          )}
        </div>
      )}

      <div className="card">
        <div className="card-title">StatusLog 타임라인</div>
        <Timeline logs={logsOf(db, id)} />
      </div>
      <div className="card">
        <div className="card-title">결제 상태 이력 <Mock /></div>
        {[...pay.history].reverse().map((h, i) => (
          <div key={i} className="between small" style={{ padding: '5px 0', borderBottom: '1px solid var(--line-2)' }}>
            <span><b>{h.status}</b> <span className="muted">({PAYMENT_LABEL[h.status]})</span></span>
            <span className="muted xs">{fmtDateTime(h.timestamp)}</span>
          </div>
        ))}
        {pay.payment_status === 'AUTHORIZED' && <div className="xs muted" style={{ marginTop: 6 }}>CONFIRMED (확정) — 완료 시 자동 확정 예정</div>}
      </div>
    </aside>
  );
}

function Disputes({ db, onSelect, sel }: { db: DB; onSelect: (id: string) => void; sel?: string }) {
  const rows = db.requests.filter((r) => r.status === 'DISPUTED').sort((a, b) => Number(!!a.dispute_resolution) - Number(!!b.dispute_resolution) || b.created_at - a.created_at);
  const site = db.reports.filter((x) => x.kind === 'SITE_ISSUE').sort((a, b) => Number(!!a.resolved) - Number(!!b.resolved) || b.created_at - a.created_at);
  return (
    <>
    <div className="card">
      <div className="card-title">현장 분쟁 신고 — 다른 대기 고객·매장과의 마찰</div>
      <div className="small muted" style={{ marginBottom: 10 }}>대행자가 현장에서 신고한 건입니다. 매장(제휴 매장은 담당자)에 연락해 중재한 뒤 확인 처리합니다. 대행 상태·결제에는 영향을 주지 않습니다.</div>
      <table className="table">
        <thead><tr><th>ID</th><th>매장</th><th>신고 대행자</th><th>상황</th><th>접수</th><th>처리</th></tr></thead>
        <tbody>
          {site.map((x) => {
            const r = requestOf(db, x.request_id);
            const st = r && storeOf(db, r.store_id);
            return (
              <tr key={x.report_id} className={`clickable${sel === x.request_id ? ' sel' : ''}`} onClick={() => onSelect(x.request_id)}>
                <td className="bold">#{r?.no}</td>
                <td>{st?.name}{st?.partner ? ' 🤝' : ''}</td>
                <td>{userOf(db, x.author_id)?.nickname}</td>
                <td className="small">{x.reason}</td>
                <td className="small muted">{fmtDateTime(x.created_at)}</td>
                <td className="bold" style={{ color: x.resolved ? 'var(--success-dark)' : 'var(--warn)' }}>{x.resolved ? '확인 완료' : '중재 필요'}</td>
              </tr>
            );
          })}
          {!site.length && <tr><td colSpan={6} className="empty">접수된 현장 분쟁이 없습니다.</td></tr>}
        </tbody>
      </table>
    </div>
    <div className="card">
      <div className="card-title">결제 분쟁 — 고객 신고 거래</div>
      <div className="small muted" style={{ marginBottom: 10 }}>행을 선택하면 오른쪽에서 StatusLog 확인 후 결제 확정 / 환불을 처리할 수 있습니다. (분쟁 처리 정책 미확정 · 제안)</div>
      <table className="table">
        <thead><tr><th>ID</th><th>매장</th><th>고객 → 대행자</th><th>신고 사유</th><th>결제</th><th>처리</th></tr></thead>
        <tbody>
          {rows.map((r) => {
            const rep = db.reports.find((x) => x.request_id === r.request_id && x.kind !== 'SITE_ISSUE');
            return (
              <tr key={r.request_id} className={`clickable${sel === r.request_id ? ' sel' : ''}`} onClick={() => onSelect(r.request_id)}>
                <td className="bold">#{r.no}</td>
                <td>{storeOf(db, r.store_id).name}</td>
                <td>{userOf(db, r.customer_id)?.nickname} → {agentOf(db, r.request_id)?.nickname}</td>
                <td className="small">{rep?.reason}</td>
                <td><PaymentBadge status={paymentOf(db, r.request_id).payment_status} noMock /></td>
                <td className="bold" style={{ color: r.dispute_resolution ? 'var(--success-dark)' : 'var(--warn)' }}>{r.dispute_resolution ? '처리 완료' : '검토 필요'}</td>
              </tr>
            );
          })}
          {!rows.length && <tr><td colSpan={6} className="empty">접수된 분쟁이 없습니다.</td></tr>}
        </tbody>
      </table>
    </div>
    </>
  );
}

function Users({ db }: { db: DB }) {
  const users = db.users.filter((u) => u.role !== 'ADMIN');
  return (
    <div className="card">
      <div className="card-title">사용자 관리 (이용 정지)</div>
      <table className="table">
        <thead><tr><th>이름</th><th>역할</th><th>신뢰 단계</th><th>계정</th><th>받은 신고</th><th>분쟁</th><th>상태</th><th /></tr></thead>
        <tbody>
          {users.map((u) => {
            const reportsAgainst = db.reports.filter((r) => r.target_id === u.user_id).length;
            const reportsBy = db.reports.filter((r) => r.author_id === u.user_id).length;
            const disputes = db.requests.filter((r) => r.status === 'DISPUTED' && (r.customer_id === u.user_id || agentOf(db, r.request_id)?.user_id === u.user_id)).length;
            const suspended = u.status === 'SUSPENDED';
            return (
              <tr key={u.user_id} className={suspended ? 'dim' : ''}>
                <td className="bold">{u.nickname}</td>
                <td>{u.role === 'CUSTOMER' ? '고객' : '대행자'}</td>
                <td>{u.role === 'AGENT' ? <AgentTrustBadges user={u} /> : <span className="muted">-</span>}</td>
                <td className="small">{u.contact}</td>
                <td>{u.role === 'AGENT' ? `${reportsAgainst}건` : `${reportsBy}건 (작성)`}</td>
                <td>{disputes}건</td>
                <td className="bold" style={{ color: suspended ? 'var(--warn)' : 'var(--success-dark)' }}>{suspended ? '이용 정지' : '정상'}</td>
                <td>
                  <button
                    className={`btn btn-sm ${suspended ? 'btn-weak' : 'btn-danger'}`}
                    onClick={() => run(() => commit('setUserStatus', u.user_id, suspended ? 'ACTIVE' : 'SUSPENDED'), `${u.nickname} ${suspended ? '정지 해제' : '이용 정지'} 처리`)}
                  >
                    {suspended ? '정지 해제' : '이용정지'}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="xs muted" style={{ marginTop: 10 }}>정지된 계정은 로그인과 요청 수락이 차단됩니다. 대행자 신뢰 단계: 신규(인증 전) → 인증(본인인증 + 교육) → 우수(평점 4.8↑ · 50회↑ · 성공률 95%↑).</div>
    </div>
  );
}

function Kpi({ label, value, sub, warn }: { label: string; value: string; sub: string; warn?: boolean }) {
  return (
    <div className="card" style={{ padding: 18, border: warn ? '1.5px solid #FFD9CC' : undefined }}>
      <div className="small" style={{ color: warn ? 'var(--warn)' : 'var(--text-3)' }}>{label}</div>
      <div className="bold" style={{ fontSize: 28, margin: '4px 0', color: warn ? 'var(--warn)' : undefined }}>{value}</div>
      <div className="xs muted">{sub}</div>
    </div>
  );
}

