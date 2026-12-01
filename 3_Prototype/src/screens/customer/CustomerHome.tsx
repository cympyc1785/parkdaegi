import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CustomerNav } from '../../components/RoleNav';
import { StoreBadges } from '../../components/trust';
import { PaymentBadge, ScreenTag, StatusBadge } from '../../components/ui';
import { FEATURED_STORE_IDS } from '../../data/seed';
import { activeRequestOf, paymentOf, storeOf } from '../../data/selectors';
import { useSessionUserId } from '../../data/session';
import { useDB } from '../../data/store';
import { SERVICE_AREAS, isServiceArea, requestability } from '../../domain/policy';
import { calcPrice, recommendedHours, won } from '../../domain/pricing';
import { toast } from '../../lib/toast';
import type { StoreCategory } from '../../domain/types';
import { CATEGORY_ICON, CATEGORY_LABEL } from '../../lib/format';

const CATS: (StoreCategory | 'ALL')[] = ['ALL', 'CAFE', 'FOOD', 'PARK', 'HOSPITAL', 'SHOPPING'];
const SOON = '오픈 예정';
const AREAS = [...SERVICE_AREAS, SOON];
type Sort = 'popular' | 'short' | 'near';

/** UI-02 고객 홈 · FR-02 */
export function CustomerHome() {
  const db = useDB();
  const nav = useNavigate();
  const me = useSessionUserId()!;
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<StoreCategory | 'ALL'>('ALL');
  const [district, setDistrict] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('popular');

  const active = activeRequestOf(db, me);
  const filtering = q.trim() !== '' || cat !== 'ALL' || district !== null;

  const list = useMemo(() => {
    let s = filtering ? db.stores : db.stores.filter((x) => FEATURED_STORE_IDS.includes(x.store_id));
    const kw = q.trim();
    if (kw) s = s.filter((x) => x.name.includes(kw) || x.address.includes(kw) || x.district.includes(kw));
    if (cat !== 'ALL') s = s.filter((x) => x.category === cat);
    if (district === SOON) s = s.filter((x) => !isServiceArea(x.area));
    else if (district) s = s.filter((x) => x.area === district);
    if (sort === 'popular') s = [...s].sort((a, b) => b.reviewCount * b.rating - a.reviewCount * a.rating);
    if (sort === 'short') s = [...s].sort((a, b) => a.waitMinutes - b.waitMinutes);
    // 서비스 지역 매장 먼저, 오픈 예정 지역은 뒤로 (안정 정렬이라 기존 순서 유지)
    return [...s].sort((a, b) => Number(!isServiceArea(a.area)) - Number(!isServiceArea(b.area)));
  }, [db.stores, q, cat, district, sort, filtering]);


  return (
    <>
      <CustomerNav
        left={
          <div className="search">
            <span>🔍</span>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="매장명, 지역 검색..." aria-label="매장 검색" />
            {q && <button className="nav-link" onClick={() => setQ('')}>✕</button>}
          </div>
        }
      />
      <div className="page">
        <aside style={{ width: 220, background: '#fff', borderRight: '1.5px solid var(--line)', padding: '24px 16px', flexShrink: 0 }} className="col scroll home-side">
          <div className="xs bold muted-2 side-label" style={{ letterSpacing: 1, padding: '0 8px' }}>카테고리</div>
          <div className="col" style={{ gap: 2 }}>
            {CATS.map((c) => (
              <SideItem key={c} on={cat === c} onClick={() => setCat(c)} icon={c === 'ALL' ? '🏠' : CATEGORY_ICON[c]} label={c === 'ALL' ? '전체' : CATEGORY_LABEL[c]} />
            ))}
          </div>
          <div className="xs bold muted-2 side-label" style={{ letterSpacing: 1, padding: '12px 8px 0' }}>서비스 지역</div>
          <div className="col" style={{ gap: 2 }}>
            {AREAS.map((d) => (
              <SideItem key={d} on={district === d} onClick={() => setDistrict(district === d ? null : d)} icon={d === SOON ? '🗓' : '📍'} label={d} />
            ))}
          </div>
        </aside>

        <main className="grow scroll" style={{ padding: '28px 32px' }}>
          {active && (
            <button
              onClick={() => nav(`/c/requests/${active.request_id}`)}
              className="between on-dark"
              style={{ width: '100%', border: 0, textAlign: 'left', background: 'linear-gradient(135deg,#191F28,#2D4A6B)', borderRadius: 16, padding: '20px 24px', marginBottom: 24, color: '#fff' }}
            >
              <div>
                <div className="small" style={{ color: 'rgba(255,255,255,.6)', marginBottom: 6 }}>진행 중인 대행 · #{active.no}</div>
                <div className="bold" style={{ fontSize: 15, marginBottom: 8 }}>
                  {storeOf(db, active.store_id).name}
                  {active.queue_no ? ` · 현재 ${active.queue_no}번째` : ''}
                </div>
                <div className="row">
                  <StatusBadge status={active.status} />
                  <PaymentBadge status={paymentOf(db, active.request_id).payment_status} />
                </div>
              </div>
              <div className="row" style={{ gap: 12 }}>
                <div style={{ textAlign: 'right' }}>
                  <div className="small" style={{ color: 'rgba(255,255,255,.5)' }}>결제 금액</div>
                  <div className="bold" style={{ fontSize: 18, color: '#60B4FF' }}>{won(active.total)}</div>
                </div>
                <span style={{ fontSize: 20 }}>›</span>
              </div>
            </button>
          )}

          <div
            className="between wrap"
            style={{ gap: 12, background: '#EBF3FF', border: '1.5px solid #CFE0FB', borderRadius: 14, padding: '14px 18px', marginBottom: 20 }}
          >
            <div>
              <div className="bold" style={{ fontSize: 14 }}>📍 지금은 성수 · 홍대 · 강남에서 먼저 운영합니다</div>
              <div className="small muted" style={{ marginTop: 2 }}>매장마다 대행 허용 여부를 확인해 표시하고, 🤝 제휴 매장은 매장과 직접 협의된 곳입니다</div>
            </div>
            <button className="btn btn-weak btn-sm" onClick={() => toast('🔔 우리 동네 오픈 알림을 신청했습니다 (Mock)')}>
              우리 동네 오픈 알림 신청 <span className="mock" style={{ marginLeft: 4 }}>Mock</span>
            </button>
          </div>

          <div className="between" style={{ marginBottom: 16 }}>
            <div>
              <h2 style={{ fontSize: 20 }}>{filtering ? `검색 결과 ${list.length}곳` : '인기 웨이팅 매장'}</h2>
              <div className="xs muted" style={{ marginTop: 2 }}>시연용 매장 정보(대기 정책·대기 시간은 가정값) · 금액은 예상 대기 기준 추천 시간의 결제액</div>
            </div>
            <div className="row m-scroll-x">
              {(
                [
                  ['popular', '인기순'],
                  ['short', '대기 짧은 순'],
                  ['near', '가까운 순'],
                ] as [Sort, string][]
              ).map(([k, l]) => (
                <button key={k} className={`chip${sort === k ? ' on' : ''}`} onClick={() => setSort(k)}>
                  {l}
                  {k === 'near' && <span className="mock" style={{ marginLeft: 4 }}>Mock</span>}
                </button>
              ))}
            </div>
          </div>

          {list.length === 0 ? (
            <div className="empty card">조건에 맞는 매장이 없습니다.</div>
          ) : (
            <div className="grid-3">
              {list.map((s) => {
                const blocked = !requestability(s).ok;
                const soon = !isServiceArea(s.area);
                return (
                  <button
                    key={s.store_id}
                    onClick={() => nav(`/c/stores/${s.store_id}`)}
                    style={{ border: 0, padding: 0, textAlign: 'left', background: '#fff', borderRadius: 16, overflow: 'hidden', boxShadow: 'var(--shadow)', opacity: blocked ? 0.75 : 1 }}
                  >
                    <div style={{ height: 150, background: s.gradient, position: 'relative' }}>
                      {s.badge && (
                        <span className="badge" style={{ position: 'absolute', top: 12, left: 12, background: 'rgba(0,0,0,.4)', color: '#fff' }}>{s.badge}</span>
                      )}
                      <span className="row" style={{ position: 'absolute', top: 12, right: 12, gap: 4 }}>
                        <StoreBadges store={s} onDark />
                      </span>
                      <span className="badge" style={{ position: 'absolute', bottom: 12, right: 12, background: '#fff', color: 'var(--warn)', fontSize: 12 }}>
                        대기 {s.waitMinutes >= 60 ? `${Math.floor(s.waitMinutes / 60)}시간${s.waitMinutes % 60 ? ` ${s.waitMinutes % 60}분` : ''}` : `${s.waitMinutes}분`}
                      </span>
                    </div>
                    <div style={{ padding: '14px 16px' }}>
                      <div className="bold" style={{ fontSize: 15, marginBottom: 4 }}>{s.name}</div>
                      <div className="small muted" style={{ marginBottom: 10 }}>📍 {s.area} · {s.address}</div>
                      <div className="between">
                        <span className="small">
                          <span style={{ color: 'var(--gold)' }}>★</span> <b>{s.rating}</b> <span className="muted-2">({s.reviewCount})</span>
                        </span>
                        <span className="bold blue" style={{ fontSize: 13 }}>{soon ? '오픈 예정' : blocked ? '요청 불가' : `${won(calcPrice(recommendedHours(s.waitMinutes)).total)}`}</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </main>
      </div>
      <ScreenTag ui="UI-02" fr="FR-02" />
    </>
  );
}

function SideItem({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon?: string; label: string }) {
  return (
    <button
      onClick={onClick}
      className="row side-item"
      style={{ height: 40, border: 0, borderRadius: 10, padding: '0 12px', gap: 10, background: on ? 'var(--primary-weak)' : 'transparent', color: on ? 'var(--primary)' : 'var(--text-2)', fontWeight: on ? 700 : 400, fontSize: 14 }}
    >
      {icon && <span style={{ fontSize: 16 }}>{icon}</span>}
      {label}
    </button>
  );
}
