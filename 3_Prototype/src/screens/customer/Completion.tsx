import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CustomerNav } from '../../components/RoleNav';
import { Mock, Modal, PaymentBadge, ScreenTag, Stars, StatusBadge } from '../../components/ui';
import { activeRequestOf, agentOf, paymentOf, reachedAt, reviewOf, storeOf } from '../../data/selectors';
import { useSessionUserId } from '../../data/session';
import { commit, useDB } from '../../data/store';
import { HOURLY_RATE, won } from '../../domain/pricing';
import type { QueueRequest } from '../../domain/types';
import { fmtDateTime } from '../../lib/format';
import { run } from '../../lib/toast';

const TAGS = ['시간 정확해요', '친절해요', '소통이 빨라요', '믿을 수 있어요'];
const REASONS = ['대행자가 잘못된 줄에 서 있었음', '대행자와 연락이 되지 않았음', '안내받은 순번·시간이 실제와 달랐음'];
const RATING_TEXT = ['', '별로예요', '아쉬워요', '보통이에요', '만족해요', '최고예요'];

/** UI-07 완료 및 리뷰 · FR-07(완료), FR-08(결제 확정), FR-09(리뷰·신고) */
export function Completion({ req }: { req: QueueRequest }) {
  const db = useDB();
  const nav = useNavigate();
  const me = useSessionUserId()!;
  const store = storeOf(db, req.store_id);
  const agent = agentOf(db, req.request_id);
  const pay = paymentOf(db, req.request_id);
  const review = reviewOf(db, req.request_id);
  const disputed = req.status === 'DISPUTED';

  const [rating, setRating] = useState(0);
  const [tags, setTags] = useState<string[]>([]);
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState(REASONS[0]);
  const [custom, setCustom] = useState('');

  const waitStart = reachedAt(db, req.request_id, 'WAITING');
  const doneAt = reachedAt(db, req.request_id, 'COMPLETED');
  const waited = waitStart && doneAt ? Math.round((doneAt - waitStart) / 60_000) : null;

  const submit = () =>
    run(() => commit('submitReview', req.request_id, me, rating, tags), '후기가 등록되었습니다. 감사합니다!');

  const doReport = () => {
    const text = reason === '__custom' ? custom : reason;
    if (run(() => commit('reportRequest', req.request_id, me, text), '신고가 접수되었습니다 · DISPUTED / 결제 ON_HOLD')) setReportOpen(false);
  };

  return (
    <>
      <CustomerNav />
      <div className="page page-pad">
        <div className="col grow scroll">
          <div className="row">
            <StatusBadge status={req.status} large />
            <PaymentBadge status={pay.payment_status} />
          </div>

          <div className="card center" style={{ flexDirection: 'column', padding: 36, gap: 8, background: disputed ? '#FFF8F0' : '#fff' }}>
            <div style={{ fontSize: 52 }}>{disputed ? '⚠️' : '🎉'}</div>
            <h1 style={{ fontSize: 26 }}>{disputed ? '신고가 접수되었습니다' : '대행 완료!'}</h1>
            <div className="muted" style={{ fontSize: 14 }}>
              {disputed
                ? req.dispute_resolution
                  ? `관리자 처리 완료 — ${req.dispute_resolution === 'CONFIRMED' ? '결제 확정' : '환불(승인 취소)'}`
                  : '관리자가 검토 중입니다. 처리 전까지 결제 확정이 보류됩니다 (ON_HOLD).'
                : `${store.name} 입장이 완료되었습니다.`}
            </div>
            <div className="row m-wrap m-center" style={{ gap: 40, marginTop: 18, rowGap: 14 }}>
              <Stat label="총 대기 시간" value={waited === null ? '-' : waited < 1 ? '1분 미만' : `${waited}분`} />
              <Stat label="대행자" value={agent?.nickname ?? '-'} />
              <Stat label="매장" value={store.name} />
              <Stat label="완료 시각" value={doneAt ? fmtDateTime(doneAt) : '-'} />
            </div>
          </div>

          <div className="card">
            <div className="card-title">결제 내역 · #{req.no}</div>
            <div className="kv"><span>기본 대행비 ({req.max_hours}시간 × {won(HOURLY_RATE)})</span><span>{won(req.reward)}</span></div>
            <div className="kv"><span>플랫폼 수수료 10% (고객 부담)</span><span>{won(req.fee)}</span></div>
            <div className="divider" />
            <div className="kv"><span className="bold" style={{ color: 'var(--text)' }}>합계</span><span className="blue" style={{ fontSize: 18 }}>{won(req.total)}</span></div>
            <div className="between" style={{ marginTop: 12, background: 'var(--bg)', borderRadius: 12, padding: '12px 14px' }}>
              <span className="small">
                {pay.payment_status === 'CONFIRMED' && '결제 확정 (CONFIRMED) — 대행 완료 시점에 승인 금액이 확정되었습니다'}
                {pay.payment_status === 'ON_HOLD' && '결제 확정 보류 (ON_HOLD) — 분쟁 처리 후 확정 또는 환불됩니다'}
                {pay.payment_status === 'REFUNDED' && '승인 취소 (REFUNDED) — 결제 금액이 환불되었습니다'}
                {pay.payment_status === 'AUTHORIZED' && '결제 승인 (AUTHORIZED)'}
              </span>
              <span className="row small muted">{req.payment_method === 'KAKAOPAY' ? '카카오페이' : '신용/체크카드'} <Mock /></span>
            </div>
          </div>

          {!disputed && (
            <div className="card between" style={{ background: '#FFF8F5', boxShadow: 'none', border: '1.5px solid #FFD9CC' }}>
              <div>
                <div className="bold">문제가 있으셨나요?</div>
                <div className="small muted">신고 시 → 요청 DISPUTED / 결제 ON_HOLD 처리되고 관리자가 검토합니다</div>
              </div>
              <button className="btn btn-sm btn-danger" onClick={() => setReportOpen(true)}>⚠ 신고하기</button>
            </div>
          )}
        </div>

        <aside className="col" style={{ width: 370, flexShrink: 0 }}>
          <div className="card col" style={{ gap: 14 }}>
            <div>
              <div className="bold" style={{ fontSize: 17 }}>{agent?.nickname} 대행자에게 후기 남기기</div>
              <div className="small muted">솔직한 후기가 더 좋은 서비스를 만들어요</div>
            </div>
            {review ? (
              <div className="col" style={{ gap: 8 }}>
                <Stars value={review.rating} />
                <div className="row wrap">{review.tags.map((t) => <span key={t} className="chip on">{t}</span>)}</div>
                <div className="small green bold">✓ 후기 등록 완료</div>
              </div>
            ) : disputed ? (
              <div className="small muted">분쟁 처리 중인 거래는 후기를 작성할 수 없습니다.</div>
            ) : (
              <>
                <div className="center col" style={{ gap: 4 }}>
                  <Stars value={rating} onChange={setRating} size={34} />
                  <div className="small muted">{rating ? `${rating}점 · ${RATING_TEXT[rating]}` : '별점을 선택하세요'}</div>
                </div>
                <div className="row wrap">
                  {TAGS.map((t) => (
                    <button key={t} className={`chip${tags.includes(t) ? ' on' : ''}`} onClick={() => setTags((x) => (x.includes(t) ? x.filter((y) => y !== t) : [...x, t]))}>
                      {t}
                    </button>
                  ))}
                </div>
                <button className="btn btn-primary btn-block" disabled={!rating} onClick={submit}>후기 등록</button>
              </>
            )}
          </div>
          <div className="card col" style={{ gap: 10 }}>
            <div className="bold">같은 매장 다시 이용하기</div>
            <button className="btn btn-outline btn-block" disabled={!!activeRequestOf(db, me)} onClick={() => nav(`/c/stores/${req.store_id}`)}>
              {store.name} 재방문
            </button>
            {agent && agent.status === 'ACTIVE' && (
              <button
                className="btn btn-primary btn-block"
                disabled={!!activeRequestOf(db, me)}
                onClick={() => nav(`/c/stores/${req.store_id}/request?hours=${req.max_hours}&agent=${agent.user_id}`)}
              >
                🔁 {agent.nickname} 대행자에게 다시 요청
              </button>
            )}
            <button className="btn btn-weak btn-block" onClick={() => nav('/community?write=BRAG&store=' + req.store_id)}>
              💬 커뮤니티에 방문 인증·후기 남기기
            </button>
            <button className="btn btn-weak btn-block" onClick={() => nav('/c')}>홈으로</button>
          </div>
        </aside>
      </div>

      {reportOpen && (
        <Modal title="신고하기" onClose={() => setReportOpen(false)}>
          <div className="small muted">신고가 접수되면 거래가 DISPUTED로 전환되고 결제 확정이 보류(ON_HOLD)됩니다. 처리 정책은 미확정(제안)입니다.</div>
          <div className="col" style={{ gap: 6 }}>
            {[...REASONS, '__custom'].map((r) => (
              <label key={r} className="row" style={{ fontSize: 14, cursor: 'pointer' }}>
                <input type="radio" checked={reason === r} onChange={() => setReason(r)} /> {r === '__custom' ? '직접 입력' : r}
              </label>
            ))}
            {reason === '__custom' && <textarea className="textarea" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="신고 사유를 입력하세요" />}
          </div>
          <div className="row">
            <button className="btn btn-outline grow" onClick={() => setReportOpen(false)}>취소</button>
            <button className="btn btn-primary grow" onClick={doReport}>신고 접수</button>
          </div>
        </Modal>
      )}
      <ScreenTag ui="UI-07" fr="FR-07, 08, 09" />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ textAlign: 'center' }}>
      <div className="small muted">{label}</div>
      <div className="bold" style={{ fontSize: 17, marginTop: 4 }}>{value}</div>
    </div>
  );
}
