import { useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CustomerNav } from '../../components/RoleNav';
import { AgentTrustBadges, RulesCard } from '../../components/trust';
import { Avatar, Mock, ScreenTag } from '../../components/ui';
import { ymd } from '../../data/seed';
import { useSessionUserId } from '../../data/session';
import { commitConfirmed, serverNow, useDB } from '../../data/store';
import { validateRequestInput } from '../../domain/actions';
import { SAFE_COMPENSATION } from '../../domain/policy';
import { HOURLY_RATE, MAX_HOURS_OPTIONS, calcPrice, won } from '../../domain/pricing';
import { fmtDesired } from '../../lib/format';
import { run, toast } from '../../lib/toast';

/** UI-04 대행 요청 작성 · FR-03 */
export function RequestForm() {
  const { storeId } = useParams();
  const [params] = useSearchParams();
  const db = useDB();
  const nav = useNavigate();
  const me = useSessionUserId()!;
  const store = db.stores.find((s) => s.store_id === storeId);

  const today = ymd(serverNow());
  const [date, setDate] = useState(ymd(serverNow() + 86_400_000));
  const [submitting, setSubmitting] = useState(false);
  const [time, setTime] = useState('10:00');
  const [hours, setHours] = useState(() => {
    const h = Number(params.get('hours'));
    return h >= 1 && h <= 4 ? h : 1;
  });
  const [party, setParty] = useState(2);
  const [memo, setMemo] = useState('');
  const [method, setMethod] = useState<'KAKAOPAY' | 'CARD'>('KAKAOPAY');
  const [errors, setErrors] = useState<string[]>([]);
  const [agreed, setAgreed] = useState(false);
  // '이 대행자에게 다시 요청' (피드백 대응 B) — ?agent=a1
  const preferred = db.users.find((u) => u.user_id === params.get('agent') && u.role === 'AGENT' && u.status === 'ACTIVE');

  if (!store) return <Navigate to="/c" replace />;
  const price = calcPrice(hours);

  const submit = async () => {
    if (submitting) return;
    const input = { customerId: me, storeId: store.store_id, date, time, hours, party, memo, method, ...(preferred ? { preferredAgentId: preferred.user_id } : {}) };
    const errs = validateRequestInput(input);
    if (!agreed) errs.push('현장 교대 규칙에 동의해 주세요.');
    if (date && date < today) errs.push('희망 날짜는 오늘 이후여야 합니다.');
    setErrors(errs);
    if (errs.length) return;
    // 요청 번호는 서버가 정하므로 서버 확정 후 이동
    let pending: ReturnType<typeof commitConfirmed<'createRequest'>> | undefined;
    if (!run(() => { pending = commitConfirmed('createRequest', input); })) return;
    setSubmitting(true);
    const created = await pending;
    setSubmitting(false);
    if (!created) return;
    toast(`결제 승인 완료(Mock) · ${won(price.total)} — 대행자를 찾고 있어요`);
    nav(`/c/requests/${created.request_id}`);
  };

  return (
    <>
      <CustomerNav
        left={
          <span className="small muted">
            <button className="nav-link" onClick={() => nav(`/c/stores/${store.store_id}`)}>← {store.name}</button> › <b style={{ color: 'var(--text)' }}>대행 요청 작성</b>
          </span>
        }
      />
      <div className="page page-pad">
        <div className="col grow scroll" style={{ gap: 20 }}>
          <div>
            <h1 style={{ fontSize: 24 }}>대행 요청 작성</h1>
            <div className="muted" style={{ fontSize: 14, marginTop: 4 }}>요청 사항을 입력하면 근처 대행자와 매칭됩니다</div>
          </div>

          <div className="card between">
            <div className="row" style={{ gap: 14 }}>
              <div style={{ width: 52, height: 52, borderRadius: 14, background: store.gradient }} />
              <div>
                <div className="bold" style={{ fontSize: 16 }}>{store.name}</div>
                <div className="small muted">{store.address} · 현재 대기 약 {store.waitMinutes}분 <Mock /></div>
              </div>
            </div>
            <button className="btn btn-sm btn-outline" onClick={() => nav('/c')}>변경</button>
          </div>

          <div className="card col" style={{ gap: 22 }}>
            <div className="grid-2" style={{ gap: 16 }}>
              <label className="field">
                <span className="label">희망 날짜 *</span>
                <input className="input" type="date" min={today} value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
              <label className="field">
                <span className="label">희망 시작 시간 *</span>
                <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
              </label>
            </div>

            <div className="field">
              <span className="label">최대 대행 시간 *</span>
              <span className="small muted">설정한 시간 내 입장하지 못하면 자동 종료됩니다 (FAILED · 결제 승인 취소)</span>
              <div className="row m-wrap" style={{ marginTop: 4 }}>
                {MAX_HOURS_OPTIONS.map((h) => (
                  <button key={h} className={`opt${hours === h ? ' on' : ''}`} onClick={() => setHours(h)}>{h}시간</button>
                ))}
              </div>
            </div>

            <div className="field">
              <span className="label">입장 인원 *</span>
              <div className="stepper-num" style={{ width: 220 }}>
                <button onClick={() => setParty((p) => Math.max(1, p - 1))} aria-label="인원 감소">−</button>
                <div className="val">{party}명</div>
                <button onClick={() => setParty((p) => Math.min(6, p + 1))} aria-label="인원 증가">+</button>
              </div>
              <span className="xs muted">최대 6명</span>
            </div>

            <label className="field">
              <span className="label">요청 메모 (선택)</span>
              <textarea className="textarea" maxLength={100} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="대행자에게 전달할 사항 (예: 창가 자리 선호)" />
              <span className="xs muted" style={{ textAlign: 'right' }}>{memo.length}/100</span>
            </label>

            {preferred && (
              <div className="field">
                <span className="label">지정 대행자</span>
                <div className="row" style={{ gap: 12, background: '#F8FAFF', border: '1.5px solid #DCE7FB', borderRadius: 12, padding: '10px 14px' }}>
                  <Avatar name={preferred.nickname} size={36} />
                  <div className="grow">
                    <div className="bold" style={{ fontSize: 14 }}>{preferred.nickname} 대행자에게만 요청</div>
                    <AgentTrustBadges user={preferred} compact />
                  </div>
                  <button className="btn btn-sm btn-outline" onClick={() => nav(`/c/stores/${store.store_id}/request?hours=${hours}`)}>지정 해제</button>
                </div>
                <span className="xs muted">지정한 대행자만 이 요청을 수락할 수 있습니다</span>
              </div>
            )}

            <div className="field">
              <span className="label">결제 수단 <Mock /></span>
              <div className="row">
                <button className={`opt${method === 'KAKAOPAY' ? ' on' : ''}`} onClick={() => setMethod('KAKAOPAY')}>카카오페이</button>
                <button className={`opt${method === 'CARD' ? ' on' : ''}`} onClick={() => setMethod('CARD')}>신용/체크카드</button>
              </div>
            </div>
          </div>

          <div className="col" style={{ gap: 10, paddingBottom: 48 }}>
            <RulesCard note={store.queue_policy === 'CONDITIONAL' ? store.policy_note : undefined} title="현장 교대 규칙 (다른 대기 고객과의 분쟁 방지)" />
            <label className="row" style={{ gap: 8, fontSize: 14, cursor: 'pointer' }}>
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>위 현장 교대 규칙을 확인했고 지키겠습니다 <b className="orange">(필수)</b></span>
            </label>
          </div>
        </div>

        <aside className="side-360 col">
          <div className="card col" style={{ gap: 12 }}>
            <div className="card-title" style={{ margin: 0 }}>요청 요약</div>
            <div className="kv"><span>매장</span><span>{store.name}</span></div>
            <div className="kv"><span>희망 일시</span><span>{date && time ? fmtDesired(date, time) : '-'}</span></div>
            <div className="kv"><span>최대 시간</span><span>{hours}시간</span></div>
            <div className="kv"><span>입장 인원</span><span>{party}명</span></div>
            {preferred && <div className="kv"><span>지정 대행자</span><span>{preferred.nickname}</span></div>}
            <div className="kv"><span>결제 수단</span><span>{method === 'KAKAOPAY' ? '카카오페이' : '신용/체크카드'}</span></div>
            <div className="divider" />
            <div className="small bold">결제 금액 계산 (고정가)</div>
            <div className="kv"><span>기본 대행비 ({won(HOURLY_RATE)} × {hours}시간)</span><span>{won(price.reward)}</span></div>
            <div className="kv"><span>수수료 (10%, 고객 부담)</span><span>{won(price.fee)}</span></div>
            <div className="kv"><span className="bold" style={{ color: 'var(--text)' }}>고객 결제액</span><span className="blue" style={{ fontSize: 20 }}>{won(price.total)}</span></div>
            <div className="kv"><span>대행자 수령액</span><span>{won(price.reward)}</span></div>
            {errors.length > 0 && (
              <div className="error">
                {errors.map((e) => <div key={e}>• {e}</div>)}
              </div>
            )}
            <button className="btn btn-primary btn-lg btn-block" onClick={submit} disabled={submitting}>{submitting ? '요청 보내는 중…' : '결제 승인하고 요청하기'}</button>
            <div className="xs muted" style={{ textAlign: 'center' }}>완료 시 결제 확정 · 취소 시 승인 취소 <Mock /></div>
            <div className="small muted" style={{ lineHeight: 1.8 }}>
              ✅ 매칭 전 취소 시 전액 승인 취소
              <br />✅ 대행 완료(COMPLETED) 시점에 결제 확정
              <br />🛡 안심 보상: {SAFE_COMPENSATION} <Mock />
            </div>
          </div>
        </aside>
      </div>
      <ScreenTag ui="UI-04" fr="FR-03" />
    </>
  );
}
