import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AgentTrustBadges } from '../../components/trust';
import { AgentNav, CustomerNav } from '../../components/RoleNav';
import { Avatar, Mock, ScreenTag } from '../../components/ui';
import { storeOf, userOf } from '../../data/selectors';
import { useSessionUserId } from '../../data/session';
import { commit, useDB } from '../../data/store';
import { isServiceArea } from '../../domain/policy';
import type { Post } from '../../domain/types';
import { useNow } from '../../hooks/useNow';
import { fmtAgo } from '../../lib/format';
import { run, toast } from '../../lib/toast';

type Kind = Post['kind'];
const KIND_LABEL: Record<Kind, string> = { REVIEW: '⭐ 이용 후기', BRAG: '📸 방문 인증', TIP: '💡 대기 팁' };
const KIND_COLOR: Record<Kind, [string, string]> = { REVIEW: ['#EBF3FF', '#1660C8'], BRAG: ['#FFF0E8', '#D9541E'], TIP: ['#E6F9EE', '#00A443'] };
type Tab = 'feed' | 'events' | 'invite';

const EVENTS = [
  { icon: '📍', title: '성수 · 홍대 · 강남 오픈 기념', desc: '첫 이용 수수료 0원 — 시범 지역 제휴 매장 한정', period: '~ 2026.12.31' },
  { icon: '🎟', title: '친구 초대 쿠폰', desc: '초대한 친구가 첫 대행을 완료하면 두 사람 모두 ₩3,000 쿠폰', period: '상시' },
  { icon: '📸', title: '후기 인증 이벤트', desc: '커뮤니티에 이용 후기·방문 인증을 올리면 매주 10명 추첨 커피 쿠폰', period: '매주 월요일 발표' },
  { icon: '🏅', title: '우수 대행자 리그', desc: '월간 평점·성공률 상위 대행자에게 정산 보너스 5%', period: '대행자 대상 · 매월' },
];

/** UI-13 커뮤니티 · FR-13 (피드백 대응 D: 초기 고객·대행자 풀 확보) */
export function Community() {
  const db = useDB();
  const nav = useNavigate();
  const now = useNow();
  const me = useSessionUserId()!;
  const meUser = userOf(db, me)!;
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>('feed');
  const [filter, setFilter] = useState<Kind | 'ALL'>('ALL');
  const [kind, setKind] = useState<Kind>(() => {
    const w = params.get('write');
    return w === 'REVIEW' || w === 'BRAG' || w === 'TIP' ? w : meUser.role === 'AGENT' ? 'TIP' : 'REVIEW';
  });
  const [storeId, setStoreId] = useState(params.get('store') ?? '');
  const [text, setText] = useState('');

  const Nav = meUser.role === 'AGENT' ? AgentNav : CustomerNav;
  const stores = useMemo(() => db.stores.filter((s) => isServiceArea(s.area)), [db.stores]);
  const posts = [...db.posts].filter((p) => filter === 'ALL' || p.kind === filter).sort((a, b) => b.created_at - a.created_at);
  const code = `PARK-${me.toUpperCase()}`;

  const submit = () => {
    if (run(() => commit('createPost', me, { kind, storeId: storeId || undefined, text }), '게시글이 등록되었습니다')) {
      setText('');
      setFilter('ALL');
    }
  };

  return (
    <>
      <Nav />
      <div className="page page-pad">
        <div className="col grow scroll" style={{ gap: 18 }}>
          <div>
            <h1 style={{ fontSize: 24 }}>커뮤니티</h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>이용 후기 · 방문 인증 · 대기 팁을 나누고 이벤트에 참여하세요</div>
          </div>
          <div className="row" style={{ gap: 6 }}>
            {([['feed', '피드'], ['events', '이벤트'], ['invite', '친구 초대']] as [Tab, string][]).map(([t, l]) => (
              <button key={t} className={`chip${tab === t ? ' on' : ''}`} onClick={() => setTab(t)}>{l}</button>
            ))}
          </div>

          {tab === 'feed' && (
            <>
              <div className="card col" style={{ gap: 10 }}>
                <div className="row wrap" style={{ gap: 6 }}>
                  {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
                    <button key={k} className={`opt${kind === k ? ' on' : ''}`} style={{ height: 36 }} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>
                  ))}
                  <select className="input" style={{ width: 200, height: 36 }} value={storeId} onChange={(e) => setStoreId(e.target.value)} aria-label="매장 선택">
                    <option value="">매장 선택 (선택)</option>
                    {stores.map((s) => <option key={s.store_id} value={s.store_id}>{s.name}</option>)}
                  </select>
                </div>
                <textarea
                  className="textarea"
                  maxLength={300}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={kind === 'TIP' ? '대기 시간대, 합류 요령 등 다른 사람에게 도움이 될 팁을 적어주세요' : kind === 'BRAG' ? '방문 인증! 대행으로 다녀온 매장 이야기를 남겨 주세요' : '대행 이용 경험을 들려주세요'}
                />
                <div className="between">
                  <span className="xs muted">{text.length}/300 · 사진 첨부 <Mock /></span>
                  <button className="btn btn-sm btn-primary" disabled={text.trim().length < 5} onClick={submit}>등록</button>
                </div>
              </div>

              <div className="row wrap" style={{ gap: 6 }}>
                <button className={`chip${filter === 'ALL' ? ' on' : ''}`} onClick={() => setFilter('ALL')}>전체 {db.posts.length}</button>
                {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
                  <button key={k} className={`chip${filter === k ? ' on' : ''}`} onClick={() => setFilter(k)}>{KIND_LABEL[k]}</button>
                ))}
              </div>

              {posts.length === 0 && <div className="card empty">아직 글이 없습니다. 첫 글을 남겨보세요.</div>}
              {posts.map((p) => {
                const author = userOf(db, p.author_id);
                const liked = p.likes.includes(me);
                const [bg, fg] = KIND_COLOR[p.kind];
                const store = p.store_id ? db.stores.find((s) => s.store_id === p.store_id) : undefined;
                return (
                  <div key={p.post_id} className="card col" style={{ gap: 10 }}>
                    <div className="row" style={{ gap: 10 }}>
                      <Avatar name={author?.nickname ?? '?'} size={36} />
                      <div className="grow">
                        <div className="row wrap" style={{ gap: 6 }}>
                          <b style={{ fontSize: 14 }}>{author?.nickname ?? '탈퇴 회원'}</b>
                          {author?.role === 'AGENT' ? <AgentTrustBadges user={author} compact /> : <span className="xs muted">고객</span>}
                        </div>
                        <div className="xs muted">{fmtAgo(p.created_at, now)}</div>
                      </div>
                      <span className="badge" style={{ background: bg, color: fg }}>{KIND_LABEL[p.kind]}</span>
                    </div>
                    <div style={{ fontSize: 14, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{p.text}</div>
                    <div className="between">
                      {store ? (
                        <button className="nav-link small blue" onClick={() => meUser.role === 'CUSTOMER' && nav(`/c/stores/${store.store_id}`)}>📍 {store.name}</button>
                      ) : <span />}
                      <button
                        className="chip"
                        style={liked ? { background: '#FFF0F0', borderColor: '#FFB3B3', color: '#E5484D' } : undefined}
                        onClick={() => run(() => commit('toggleLike', p.post_id, me))}
                      >
                        {liked ? '♥' : '♡'} {p.likes.length}
                      </button>
                    </div>
                  </div>
                );
              })}
            </>
          )}

          {tab === 'events' && (
            <div className="grid-2">
              {EVENTS.map((e) => (
                <div key={e.title} className="card col" style={{ gap: 6 }}>
                  <div style={{ fontSize: 28 }}>{e.icon}</div>
                  <div className="bold" style={{ fontSize: 16 }}>{e.title}</div>
                  <div className="small muted" style={{ lineHeight: 1.6 }}>{e.desc}</div>
                  <div className="between" style={{ marginTop: 6 }}>
                    <span className="xs muted-2">{e.period}</span>
                    <button className="btn btn-sm btn-weak" onClick={() => toast(`🎉 '${e.title}' 참여 신청 완료 (Mock)`)}>참여하기 <Mock /></button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'invite' && (
            <div className="card col" style={{ gap: 14, maxWidth: 520 }}>
              <div className="bold" style={{ fontSize: 17 }}>친구 초대하고 ₩3,000 쿠폰 받기</div>
              <div className="small muted" style={{ lineHeight: 1.7 }}>
                친구가 아래 코드로 가입해 첫 대행을 완료하면 두 사람 모두 쿠폰을 받습니다.{meUser.role === 'AGENT' ? ' 대행자 친구를 초대하면 첫 정산 보너스 ₩5,000이 추가됩니다.' : ''}
              </div>
              <div className="row" style={{ gap: 8 }}>
                <div className="bold" style={{ flex: 1, fontSize: 22, letterSpacing: 2, textAlign: 'center', padding: '12px 0', border: '1.5px dashed var(--primary)', borderRadius: 12, color: 'var(--primary)' }}>{code}</div>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    navigator.clipboard?.writeText(code).catch(() => undefined);
                    toast(`초대 코드 ${code} 를 복사했습니다`);
                  }}
                >
                  복사
                </button>
              </div>
              <div className="xs muted">초대 현황 · 쿠폰 지급 <Mock /></div>
            </div>
          )}
        </div>

        <aside className="side-360 col m-hide">
          <div className="card col" style={{ gap: 8 }}>
            <div className="card-title" style={{ margin: 0 }}>🔥 이번 주 인기 매장</div>
            {Object.entries(
              db.posts.reduce<Record<string, number>>((acc, p) => (p.store_id ? { ...acc, [p.store_id]: (acc[p.store_id] ?? 0) + 1 + p.likes.length } : acc), {}),
            )
              .sort((a, b) => b[1] - a[1])
              .slice(0, 5)
              .map(([sid, score], i) => (
                <div key={sid} className="between small">
                  <span><b className="blue">{i + 1}</b> {storeOf(db, sid).name}</span>
                  <span className="muted">♥ {score}</span>
                </div>
              ))}
          </div>
          <div className="card small muted" style={{ lineHeight: 1.7 }}>
            커뮤니티 운영 원칙: 다른 대기 고객·매장을 비방하는 글, 자리 거래·되팔기 글은 운영자가 숨김 처리합니다. <Mock />
          </div>
        </aside>
      </div>
      <ScreenTag ui="UI-13" fr="FR-13" />
    </>
  );
}
