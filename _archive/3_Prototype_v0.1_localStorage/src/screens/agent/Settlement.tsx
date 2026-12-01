import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AgentNav } from '../../components/RoleNav';
import { Mock, PaymentBadge, ScreenTag, Stars } from '../../components/ui';
import { agentStats, storeOf } from '../../data/selectors';
import { useSessionUserId } from '../../data/session';
import { commit, useDB } from '../../data/store';
import { runSettlement } from '../../domain/actions';
import { HOURLY_RATE, won } from '../../domain/pricing';
import { type SettlementStatus, settlementStatus } from '../../domain/stateMachine';
import { CATEGORY_LABEL, fmtDateTime } from '../../lib/format';
import { mockOnly, run, toast } from '../../lib/toast';

type Tab = '전체' | SettlementStatus;
const TABS: Tab[] = ['전체', '정산 예정', '정산 완료', '취소(REFUNDED)', '보류(ON_HOLD)'];
const ST_COLOR: Record<SettlementStatus, string> = {
  '정산 완료': 'var(--success-dark)',
  '정산 예정': 'var(--primary)',
  '취소(REFUNDED)': 'var(--text-4)',
  '보류(ON_HOLD)': '#856404',
  '진행 중': 'var(--text-3)',
};
const DAY = 86_400_000;

/** UI-10 정산 · FR-08 */
export function Settlement() {
  const db = useDB();
  const nav = useNavigate();
  const me = useSessionUserId()!;
  const [tab, setTab] = useState<Tab>('전체');
  const now = Date.now();
  const st = agentStats(db, me, now);

  const rows = st.rows
    .map((x) => ({ ...x, s: settlementStatus(x.p.payment_status, x.p.settled) }))
    .filter((x) => tab === '전체' || x.s === tab);

  // 최근 7일 일별 수령액 (CONFIRMED 기준)
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now - (6 - i) * DAY);
    const key = d.toDateString();
    const sum = st.rows.filter((x) => x.p.payment_status === 'CONFIRMED' && new Date(x.r.created_at).toDateString() === key).reduce((a, x) => a + x.r.reward, 0);
    return { label: '일월화수목금토'[d.getDay()], sum };
  });
  const maxDay = Math.max(1, ...days.map((d) => d.sum));

  return (
    <>
      <AgentNav right={<button className="btn btn-sm btn-outline" onClick={mockOnly('내보내기')}>내보내기 <Mock /></button>} />
      <div className="page page-pad">
        <div className="col grow scroll">
          <div className="between">
            <h1 style={{ fontSize: 22 }}>정산 내역</h1>
            <span className="small muted">기간: 최근 30일</span>
          </div>
          <div className="grid-4">
            <Sum label="총 수령액" value={won(st.income)} sub="수령액 = 기본 대행비 (수수료는 고객 부담)" />
            <Sum label="완료 건수" value={`${st.completedCount}건`} sub="결제 CONFIRMED 기준" />
            <Sum label="정산 예정" value={won(st.pendingAmount)} sub="매주 금요일 자동 정산 (Mock)" accent />
            <Sum label="평균 단가" value={st.avgReward ? won(st.avgReward) : '-'} sub={`${won(HOURLY_RATE)} × 대행 시간`} />
          </div>

          <div className="card">
            <div className="between" style={{ marginBottom: 10 }}>
              <div className="card-title" style={{ margin: 0 }}>거래 내역</div>
              <div className="row">
                {TABS.map((t) => (
                  <button key={t} className={`chip${tab === t ? ' on' : ''}`} onClick={() => setTab(t)}>{t}</button>
                ))}
              </div>
            </div>
            <table className="table">
              <thead>
                <tr>
                  <th>매장</th><th>날짜</th><th>시간</th><th>고객 결제액</th><th>수령액</th><th>결제 상태</th><th>정산 상태</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ r, p, s }) => {
                  const store = storeOf(db, r.store_id);
                  const dim = s === '취소(REFUNDED)' || s === '보류(ON_HOLD)';
                  return (
                    <tr key={r.request_id} className={`clickable${dim ? ' dim' : ''}`} onClick={() => nav(`/a/tasks/${r.request_id}`)}>
                      <td>
                        <b>{store.name}</b>
                        <div className="xs muted">#{r.no} · {CATEGORY_LABEL[store.category]}</div>
                      </td>
                      <td>{fmtDateTime(r.created_at)}</td>
                      <td>{r.max_hours}시간</td>
                      <td>{won(r.total)}</td>
                      <td className="bold">{won(r.reward)}</td>
                      <td><PaymentBadge status={p.payment_status} noMock /></td>
                      <td className="bold" style={{ color: ST_COLOR[s] }}>{s}</td>
                    </tr>
                  );
                })}
                {!rows.length && (
                  <tr><td colSpan={7} className="empty">해당하는 거래가 없습니다.</td></tr>
                )}
              </tbody>
            </table>
            <div className="small muted" style={{ marginTop: 12, lineHeight: 1.7 }}>
              수령액 = 기본 대행비 ({won(HOURLY_RATE)} × 대행 시간) · 수수료 10%는 고객 부담
              <br />결제 CONFIRMED인 건만 정산 대상입니다. REFUNDED·ON_HOLD 건은 정산에서 제외됩니다.
            </div>
          </div>
        </div>

        <aside className="col" style={{ width: 300, flexShrink: 0 }}>
          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title" style={{ margin: 0 }}>정산 계좌 <Mock /></div>
            <div className="bold">카카오뱅크 3333-04-1234567</div>
            <div className="small muted">매주 금요일 오전 11시에 자동 정산됩니다.</div>
            <button
              className="btn btn-sm btn-weak"
              disabled={!st.pendingAmount}
              onClick={() => {
                let n = 0;
                if (run(() => { n = commit((d, t) => runSettlement(d, me, t)); })) toast(`${n}건 정산 지급 처리 (Mock)`);
              }}
            >
              지금 정산 실행 (데모)
            </button>
          </div>
          <div className="card">
            <div className="card-title">주간 수령액 현황</div>
            <div className="row" style={{ alignItems: 'flex-end', height: 110, gap: 8 }}>
              {days.map((d, i) => (
                <div key={i} className="col" style={{ flex: 1, alignItems: 'center', gap: 4 }}>
                  <div style={{ width: '100%', height: Math.max(4, (d.sum / maxDay) * 80), borderRadius: 4, background: i === 6 ? 'var(--primary)' : '#D6E6FD' }} title={won(d.sum)} />
                  <span className="xs muted">{d.label}</span>
                </div>
              ))}
            </div>
            <div className="kv" style={{ marginTop: 8 }}><span>이번 주 수령액</span><span className="blue">{won(st.weekIncome)}</span></div>
          </div>
          <div className="card">
            <div className="card-title">받은 후기</div>
            <div className="row" style={{ gap: 10 }}>
              <span className="bold" style={{ fontSize: 28 }}>{st.avgRating ? st.avgRating.toFixed(1) : '-'}</span>
              <Stars value={Math.round(st.avgRating)} size={18} />
              <span className="small muted">({st.reviews.length})</span>
            </div>
            {st.reviews.slice(-2).reverse().map((rv) => (
              <div key={rv.review_id} className="small muted" style={{ marginTop: 8 }}>
                ★{rv.rating} · {rv.tags.join(', ') || '태그 없음'}
              </div>
            ))}
          </div>
        </aside>
      </div>
      <ScreenTag ui="UI-10" fr="FR-08" />
    </>
  );
}

function Sum({ label, value, sub, accent }: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div className="card" style={{ padding: 18 }}>
      <div className="small muted">{label}</div>
      <div className="bold" style={{ fontSize: 22, margin: '4px 0', color: accent ? 'var(--primary)' : undefined }}>{value}</div>
      <div className="xs muted">{sub}</div>
    </div>
  );
}
