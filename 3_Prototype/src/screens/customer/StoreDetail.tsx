import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { CustomerNav } from '../../components/RoleNav';
import { PolicySource, StoreBadges } from '../../components/trust';
import { Mock, ScreenTag } from '../../components/ui';
import { activeRequestOf } from '../../data/selectors';
import { useSessionUserId } from '../../data/session';
import { useDB } from '../../data/store';
import { POLICY_LABEL, isServiceArea, requestability } from '../../domain/policy';
import { toast } from '../../lib/toast';
import { HOURLY_RATE, MAX_HOURS_OPTIONS, calcPrice, recommendedHours, won } from '../../domain/pricing';
import { CATEGORY_LABEL } from '../../lib/format';

/** UI-03 매장 상세 · FR-02 (요청 작성 진입) */
export function StoreDetail() {
  const { storeId } = useParams();
  const db = useDB();
  const nav = useNavigate();
  const me = useSessionUserId()!;
  const store = db.stores.find((s) => s.store_id === storeId);
  // 기본값 = 예상 대기 기준 추천 시간 (대기보다 짧으면 시간 초과 FAILED 가능)
  const [hours, setHours] = useState(() => recommendedHours(store?.waitMinutes ?? 60));
  if (!store) return <Navigate to="/c" replace />;

  const able = requestability(store);
  const allowed = able.ok;
  const inArea = isServiceArea(store.area);
  const active = activeRequestOf(db, me);
  const price = calcPrice(hours);
  const maxBar = Math.max(...store.hourlyWait);
  const nowHour = new Date().getHours();
  const totalJobs = 1200 + db.requests.filter((r) => r.store_id === store.store_id).length;

  return (
    <>
      <CustomerNav
        left={
          <span className="small muted">
            {store.district} › <b style={{ color: 'var(--text)' }}>{store.name}</b>
          </span>
        }
      />
      <div className="page page-pad">
        <div className="col grow scroll">
          <div style={{ height: 200, borderRadius: 20, background: store.gradient, padding: 28, color: '#fff', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end' }}>
            <div className="row" style={{ marginBottom: 8 }}>
              <span className="badge" style={{ background: 'rgba(255,255,255,.25)', color: '#fff' }}>{CATEGORY_LABEL[store.category]}</span>
              <StoreBadges store={store} onDark />
            </div>
            <h1 style={{ fontSize: 28 }}>{store.name}</h1>
          </div>

          <div className="grid-4">
            <Info label="현재 예상 대기" value={`약 ${store.waitMinutes}분`} mock />
            <Info label="평점" value={`★ ${store.rating}`} sub={`(${store.reviewCount})`} />
            <Info label="총 대행 건수" value={`${totalJobs.toLocaleString()}건`} />
            <Info label="평균 대기시간" value={`${Math.round(store.hourlyWait.reduce((a, b) => a + b, 0) / store.hourlyWait.length)}분`} mock />
          </div>

          <div
            className="card"
            style={{
              boxShadow: 'none',
              ...(allowed && store.queue_policy === 'CONDITIONAL'
                ? { background: '#FFFBEB', border: '1.5px solid #FFE08A' }
                : allowed
                  ? { background: '#F0FBF4', border: '1.5px solid #B8EBCB' }
                  : { background: '#F7F8FA', border: '1.5px solid var(--line)' }),
            }}
          >
            <div className="between wrap" style={{ gap: 8, marginBottom: 10 }}>
              <div className="card-title" style={{ margin: 0 }}>대행 허용 정보 · {inArea ? POLICY_LABEL[store.queue_policy] : '오픈 예정 지역'}</div>
              <PolicySource store={store} />
            </div>
            {!inArea ? (
              <div style={{ fontSize: 14, color: 'var(--text-2)' }}>
                {store.area} 지역은 아직 서비스 전입니다. 현재 <b>성수 · 홍대 · 강남</b>에서 먼저 운영하며, 지역별로 매장 정책을 확인한 뒤 순차 오픈합니다.
              </div>
            ) : store.queue_policy === 'ALLOWED' ? (
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.8, color: 'var(--text-2)' }}>
                <li>대기 교대 허용 매장 — 대행자가 줄 서는 중 고객이 합류할 수 있습니다</li>
                <li>입장 전 고객 도착 시 순번 양도 가능</li>
                {store.partner && <li><b>🤝 제휴 매장</b> — 매장과 대행 운영 방식을 직접 협의했습니다 (현장 분쟁 시 매장 직원이 확인)</li>}
              </ul>
            ) : store.queue_policy === 'CONDITIONAL' ? (
              <div style={{ fontSize: 14, color: 'var(--text-2)' }}>
                조건을 지키는 경우에만 대행이 허용됩니다.
                <div style={{ marginTop: 8, background: '#FFF3CD', color: '#6B4E00', borderRadius: 8, padding: '8px 12px' }}>조건: {store.policy_note}</div>
              </div>
            ) : store.queue_policy === 'NOT_ALLOWED' ? (
              <div style={{ fontSize: 14, color: 'var(--text-2)' }}>
                이 매장은 대기 교대·대리 대기를 허용하지 않아 <b>대행 요청이 불가</b>합니다 (운영 전제 PR-07).
                {store.policy_note && <div className="small muted" style={{ marginTop: 6 }}>매장 안내: {store.policy_note}</div>}
              </div>
            ) : (
              <div style={{ fontSize: 14, color: 'var(--text-2)' }}>
                아직 매장의 대행 허용 여부를 확인하지 못했습니다. 확인 전에는 분쟁 방지를 위해 <b>요청을 받지 않습니다</b>.
                <div style={{ marginTop: 10 }}>
                  <button className="btn btn-weak btn-sm" onClick={() => toast('📝 정책 정보 제보가 접수되었습니다. 매장 확인 후 반영됩니다 (Mock)')}>
                    이 매장 정책 제보하기 <Mock />
                  </button>
                </div>
              </div>
            )}
            <div className="xs muted" style={{ marginTop: 10 }}>※ 대기 정책·대기 시간은 시연용 가정값이며 실제 매장의 정책·현황과 무관합니다.</div>
          </div>

          <div className="card">
            <div className="card-title">
              시간대별 대기 현황 <Mock />
            </div>
            <div className="row" style={{ alignItems: 'flex-end', gap: 14, height: 140 }}>
              {store.hourlyWait.map((m, i) => {
                const h = 8 + i;
                return (
                  <div key={h} className="col" style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                    <span className="xs muted">{m}분</span>
                    <div style={{ width: '100%', height: (m / maxBar) * 90, borderRadius: 6, background: h === nowHour ? 'var(--primary)' : '#D6E6FD' }} />
                    <span className="xs muted">{h}시</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card">
            <div className="card-title">매장 정보</div>
            <div className="kv"><span>주소</span><span>{store.address}</span></div>
            <div className="kv"><span>영업시간</span><span>{store.hours}</span></div>
            <div className="kv"><span>전화</span><span>{store.phone}</span></div>
          </div>
        </div>

        <aside className="side-360 col">
          <div className="card col" style={{ gap: 14 }}>
            <div>
              <h2 style={{ fontSize: 20 }}>대행 요청하기</h2>
              <div className="small muted">대행자가 직접 줄을 서드려요</div>
            </div>
            <div className="card" style={{ background: 'var(--bg)', boxShadow: 'none', padding: 16 }}>
              <div className="kv"><span>현재 예상 대기</span><span className="orange">약 {store.waitMinutes}분 <Mock /></span></div>
              <div className="kv"><span>현재 대기 인원</span><span>{store.queueCount}팀 (전체 대기 중)</span></div>
            </div>
            <div>
              <div className="label" style={{ marginBottom: 8 }}>최대 대행 시간</div>
              <div className="grid-2">
                {MAX_HOURS_OPTIONS.map((h) => (
                  <button key={h} className={`opt${hours === h ? ' on' : ''}`} onClick={() => setHours(h)}>
                    최대 {h}시간{h === recommendedHours(store.waitMinutes) ? ' · 추천' : ''}
                  </button>
                ))}
              </div>
              {hours * 60 < store.waitMinutes && (
                <div className="xs orange" style={{ marginTop: 6 }}>예상 대기(약 {store.waitMinutes}분)보다 짧아 시간 초과로 종료될 수 있어요</div>
              )}
            </div>
            <div>
              <div className="kv"><span>기본 대행비 ({won(HOURLY_RATE)} × {hours}시간)</span><span>{won(price.reward)}</span></div>
              <div className="kv"><span>수수료 10% (고객 부담)</span><span>{won(price.fee)}</span></div>
              <div className="divider" />
              <div className="kv"><span className="bold" style={{ color: 'var(--text)' }}>고객 결제액</span><span className="blue" style={{ fontSize: 20 }}>{won(price.total)}</span></div>
            </div>
            {active && <div className="error small">이미 진행 중인 요청이 있어 새 요청을 만들 수 없습니다.</div>}
            <button
              className="btn btn-primary btn-lg btn-block"
              disabled={!allowed || !!active}
              onClick={() => nav(`/c/stores/${store.store_id}/request?hours=${hours}`)}
            >
              {allowed ? '대행 요청하기' : !inArea ? '오픈 예정 지역' : '요청 불가 매장'}
            </button>
            {!allowed && <div className="xs muted" style={{ textAlign: 'center' }}>{able.reason}</div>}
            {!inArea && (
              <button className="btn btn-outline btn-block" onClick={() => toast(`🔔 ${store.area} 지역 오픈 알림을 신청했습니다 (Mock)`)}>
                {store.area} 오픈 알림 신청 <Mock />
              </button>
            )}
            <div className="xs muted" style={{ textAlign: 'center' }}>카카오페이 · 신용카드 결제 지원 (Mock)</div>
          </div>
        </aside>
      </div>
      <ScreenTag ui="UI-03" fr="FR-02" />
    </>
  );
}

function Info({ label, value, sub, mock }: { label: string; value: string; sub?: string; mock?: boolean }) {
  return (
    <div className="card" style={{ padding: 18 }}>
      <div className="small muted" style={{ marginBottom: 6 }}>{label} {mock && <Mock />}</div>
      <div className="bold" style={{ fontSize: 20 }}>
        {value} {sub && <span className="small muted-2" style={{ fontWeight: 400 }}>{sub}</span>}
      </div>
    </div>
  );
}
