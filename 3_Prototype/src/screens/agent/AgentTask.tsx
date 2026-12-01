import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { AgentNav } from '../../components/RoleNav';
import { PolicyBadge, RulesCard } from '../../components/trust';
import { Avatar, FlowStepper, MapMock, Mock, Modal, PaymentBadge, ScreenTag, StatusBadge, Timeline } from '../../components/ui';
import { agentTimer, logsOf, matchOf, paymentOf, requestOf, storeOf, userOf } from '../../data/selectors';
import { useSessionUserId } from '../../data/session';
import { commit, useDB } from '../../data/store';
import { won } from '../../domain/pricing';
import { useNow } from '../../hooks/useNow';
import { fmtClock, fmtDesired, fmtTime } from '../../lib/format';
import { mockOnly, run } from '../../lib/toast';

/** UI-09 대행 수행 · FR-06(대기 갱신), FR-07(도착·합류·완료 인증) */
export function AgentTask() {
  const { requestId } = useParams();
  const db = useDB();
  const nav = useNavigate();
  const me = useSessionUserId()!;
  const now = useNow();
  const req = requestOf(db, requestId);
  const match = req && matchOf(db, req.request_id);
  const store = req ? storeOf(db, req.store_id) : undefined;

  const [queueNo, setQueueNo] = useState<number>(() => req?.queue_no ?? store?.queueCount ?? 10);
  const [eta, setEta] = useState(20);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [issueOpen, setIssueOpen] = useState(false);
  const [issue, setIssue] = useState(SITE_ISSUES[0]);
  const [issueText, setIssueText] = useState('');

  if (!req || !store || !match || match.agent_id !== me) return <Navigate to="/a" replace />;

  const customer = userOf(db, req.customer_id)!;
  const pay = paymentOf(db, req.request_id);
  const timer = agentTimer(db, req, now);
  const s = req.status;
  const inQueue = s === 'WAITING' || s === 'READY';
  const act = (fn: () => void, msg?: string) => run(fn, msg);

  return (
    <>
      <AgentNav
        left={
          <span className="row small bold" style={{ color: inQueue ? 'var(--success)' : 'var(--text-3)' }}>
            {inQueue && <span className="pulse" style={{ width: 8, height: 8, borderRadius: '50%', background: 'currentColor' }} />}
            #{req.no} {inQueue ? '대행 진행 중' : ''}
          </span>
        }
        right={<button className="btn btn-sm btn-outline" onClick={mockOnly('고객 채팅')}>💬 고객 채팅 <Mock /></button>}
      />
      <div className="page page-pad">
        <div className="col grow scroll">
          <div className="card">
            <FlowStepper status={s} />
          </div>

          <div className="card-dark on-dark">
            <div className="row m-stack" style={{ gap: 32, alignItems: 'center' }}>
              <div style={{ textAlign: 'center', minWidth: 150 }}>
                <div className="small" style={{ color: 'rgba(255,255,255,.5)' }}>대행 경과 시간</div>
                <div className="bold" style={{ fontSize: 52, lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{timer ? fmtClock(timer.elapsed) : '00:00'}</div>
                <div className="small" style={{ color: 'rgba(255,255,255,.4)' }}>최대 {req.max_hours}시간</div>
              </div>
              <div className="m-hide" style={{ width: 1.5, height: 100, background: 'rgba(255,255,255,.1)' }} />
              <div className="grow">
                <div className="small" style={{ color: 'rgba(255,255,255,.5)' }}>{inQueue ? '현재 대기 중인 매장' : '대행 매장'}</div>
                <div className="bold" style={{ fontSize: 24, margin: '4px 0' }}>{store.name}</div>
                <div className="small" style={{ color: 'rgba(255,255,255,.5)', marginBottom: 14 }}>
                  {store.address} · {fmtDesired(req.desired_date, req.desired_time)}
                </div>
                <div className="row m-wrap" style={{ gap: 24 }}>
                  <Dark label="현재 대기 순번" value={req.queue_no ? `${req.queue_no}번째` : '-'} color="#60B4FF" />
                  <Dark label="입장 인원" value={`${req.party_size}명`} />
                  <Dark label="고객 메모" value={req.memo || '-'} color="#FFB800" small />
                </div>
              </div>
              {timer && inQueue && (
                <div style={{ background: 'rgba(255,107,53,.15)', border: '1.5px solid rgba(255,107,53,.3)', borderRadius: 16, padding: '16px 20px', textAlign: 'center' }}>
                  <div className="xs" style={{ color: 'rgba(255,255,255,.5)' }}>남은 대행 시간</div>
                  <div className="bold" style={{ fontSize: 30, color: '#FFB800', fontVariantNumeric: 'tabular-nums' }}>{fmtClock(timer.remaining)}</div>
                  <div className="xs" style={{ color: 'rgba(255,255,255,.4)' }}>초과 시 자동 종료(FAILED)</div>
                </div>
              )}
            </div>
          </div>

          <div className="card between">
            <div className="row" style={{ gap: 14 }}>
              <Avatar name={customer.nickname} size={48} />
              <div>
                <div className="small muted">고객 정보</div>
                <div className="bold" style={{ fontSize: 16 }}>{customer.nickname} 고객님</div>
                <div className="small muted">연락처는 매칭 기간에만 표시 (LR-04 · Mock)</div>
              </div>
            </div>
            <div className="row">
              <button className="btn btn-sm btn-weak" onClick={mockOnly('채팅')}>💬 채팅</button>
              <button className="btn btn-sm btn-outline" onClick={mockOnly('전화')}>📞 전화</button>
            </div>
          </div>

          <div className="card">
            <div className="card-title">상태 업데이트 기록 (StatusLog)</div>
            <Timeline logs={logsOf(db, req.request_id)} />
          </div>
        </div>

        {/* 모바일: 대행자가 누를 버튼이 있는 패널을 맨 위로 */}
        <aside className="side-360 col scroll m-first">
          <MapMock label={`${store.name} 앞 대기 줄`} height={180} className="m-hide" />

          <div className="card col" style={{ gap: 12 }}>
            <div className="between">
              <StatusBadge status={s} />
              <PaymentBadge status={pay.payment_status} />
            </div>

            {s === 'MATCHED' && (
              <>
                <div className="bold">① 현장 도착 인증</div>
                <div className="small muted">매장에 도착해 줄을 선 뒤, 현장 사진을 첨부하고 현재 순번을 입력해 인증하세요. 사진·위치는 고객 화면에 &apos;현장 도착 인증&apos;으로 표시됩니다.</div>
                <button
                  className={`btn btn-block btn-sm ${req.arrival_proof ? 'btn-outline' : 'btn-weak'}`}
                  disabled={req.arrival_proof}
                  onClick={() => act(() => commit('attachArrivalProof', req.request_id, me), '현장 사진·위치 증빙을 첨부했습니다 (Mock)')}
                >
                  {req.arrival_proof ? '✓ 현장 사진·위치 첨부됨' : '📷 현장 사진 찍기'} <Mock />
                </button>
                <QueueStepper value={queueNo} onChange={setQueueNo} />
                <button className="btn btn-primary btn-block" onClick={() => act(() => commit('arrive', req.request_id, me, queueNo), `도착 인증 완료 · ${queueNo}번째로 대기 시작 (WAITING)`)}>
                  📍 현장 도착 인증 <Mock label="위치 Mock" />
                </button>
              </>
            )}

            {inQueue && (
              <>
                <div className="bold">대기 순번 업데이트</div>
                <QueueStepper value={queueNo} onChange={setQueueNo} />
                <button className="btn btn-weak btn-block btn-sm" onClick={() => act(() => commit('updateQueue', req.request_id, me, { queueNo }), '순번 업데이트 전송 완료')}>
                  순번 업데이트 전송
                </button>
                <div className="divider" style={{ margin: '4px 0' }} />
                <div className="bold">예상 입장 시각 입력 <Mock /></div>
                <div className="row">
                  <input className="input" type="number" min={0} max={240} value={eta} onChange={(e) => setEta(Number(e.target.value))} style={{ width: 90 }} />
                  <span className="small muted grow">분 후 → {fmtTime(now + eta * 60_000)}</span>
                  <button className="btn btn-sm btn-weak" onClick={() => act(() => commit('updateQueue', req.request_id, me, { etaMinutes: eta }), '예상 입장 시각 전송 완료')}>전송</button>
                </div>
              </>
            )}

            {s === 'WAITING' && (
              <button className="btn btn-block" style={{ background: 'var(--warn)', color: '#fff' }} onClick={() => act(() => commit('markReady', req.request_id, me), '합류 준비 완료 · READY (고객에게 이동 알림)')}>
                🚪 합류 준비 완료 → READY
              </button>
            )}

            {s === 'READY' && (
              <>
                <button
                  className="btn btn-success btn-lg btn-block"
                  disabled={req.agent_confirmed}
                  onClick={() => act(() => commit('confirmComplete', req.request_id, 'AGENT', me))}
                >
                  ✓ 입장 완료 처리
                </button>
                <div className="xs muted" style={{ textAlign: 'center' }}>
                  {req.agent_confirmed ? '처리 완료 · 고객의 합류·완료 확인을 기다리는 중' : req.customer_confirmed ? '고객이 합류를 확인했어요' : '고객과 합류 후 처리하세요 (양측 확인 시 COMPLETED)'}
                </div>
              </>
            )}

            {s === 'COMPLETED' && (
              <>
                <div className="bold green">🎉 대행 완료 · 결제 확정</div>
                <div className="small muted">수령액 {won(req.reward)}이 정산 예정에 추가되었습니다.</div>
                <button className="btn btn-primary btn-block" onClick={() => nav('/a/settlement')}>정산 내역 보기 →</button>
              </>
            )}
            {(s === 'CANCELLED' || s === 'FAILED' || s === 'DISPUTED') && (
              <>
                <div className="small muted">
                  {s === 'DISPUTED' ? '고객 신고로 분쟁 처리 중입니다. 정산이 보류됩니다 (ON_HOLD).' : '종료된 대행입니다. 결제 승인이 취소되었습니다 (REFUNDED).'}
                </div>
                <button className="btn btn-outline btn-block" onClick={() => nav('/a')}>요청 목록으로</button>
              </>
            )}
          </div>

          <div className="card">
            <div className="bold" style={{ marginBottom: 10 }}>입장 QR 확인 <Mock /></div>
            <div className="center small muted-2" style={{ height: 90, border: '1.5px dashed var(--line)', borderRadius: 12, background: 'var(--bg)' }}>
              {s === 'READY' ? '▣ 입장 QR (Mock)' : '입장 차례 시 QR 표시'}
            </div>
          </div>

          {(s === 'MATCHED' || inQueue) && (
            <>
              <RulesCard note={store.queue_policy === 'CONDITIONAL' ? store.policy_note : undefined} />
              <div className="card col" style={{ gap: 8 }}>
                <div className="between">
                  <span className="bold">매장 허용 안내</span>
                  <PolicyBadge policy={store.queue_policy} />
                </div>
                <div className="small muted">다른 대기 고객이 문제를 제기하면 이 화면을 보여주세요.{store.partner ? ' 🤝 제휴 매장이라 매장 직원이 확인해 줍니다.' : ''}</div>
                <button className="btn btn-outline btn-sm" onClick={() => setIssueOpen(true)}>⚠ 현장 분쟁 신고</button>
              </div>
              <button className="btn btn-danger btn-sm" onClick={() => setCancelOpen(true)}>대행 취소 요청</button>
            </>
          )}
        </aside>
      </div>

      {cancelOpen && (
        <Modal title="대행을 취소할까요?" onClose={() => setCancelOpen(false)}>
          <div className="muted" style={{ fontSize: 14 }}>고객의 결제 승인이 취소되고(REFUNDED) 요청이 CANCELLED 로 종료됩니다.</div>
          <div className="row">
            <button className="btn btn-outline grow" onClick={() => setCancelOpen(false)}>돌아가기</button>
            <button
              className="btn btn-primary grow"
              onClick={() => {
                if (act(() => commit('cancelRequest', req.request_id, 'AGENT', me), '대행이 취소되었습니다')) nav('/a');
                setCancelOpen(false);
              }}
            >
              취소하기
            </button>
          </div>
        </Modal>
      )}
      {issueOpen && (
        <Modal title="현장 분쟁 신고" onClose={() => setIssueOpen(false)}>
          <div className="small muted">다투지 말고 먼저 매장 직원을 호출하세요. 신고 내용은 운영자와 고객에게 즉시 전달되며, 대행 상태는 그대로 유지됩니다.</div>
          <div className="col" style={{ gap: 6 }}>
            {SITE_ISSUES.map((t) => (
              <label key={t} className="row small" style={{ gap: 8, cursor: 'pointer' }}>
                <input type="radio" name="issue" checked={issue === t} onChange={() => setIssue(t)} /> {t}
              </label>
            ))}
          </div>
          <textarea className="textarea" maxLength={100} value={issueText} onChange={(e) => setIssueText(e.target.value)} placeholder="상황 설명 (선택)" />
          <div className="row">
            <button className="btn btn-outline grow" onClick={() => setIssueOpen(false)}>취소</button>
            <button
              className="btn btn-primary grow"
              onClick={() => {
                const reason = issueText.trim() ? `${issue} — ${issueText.trim()}` : issue;
                if (act(() => commit('reportSiteIssue', req.request_id, me, reason), '현장 분쟁 신고가 접수되었습니다 · 운영자 확인 중')) {
                  setIssueOpen(false);
                  setIssueText('');
                }
              }}
            >
              신고 접수
            </button>
          </div>
        </Modal>
      )}
      <ScreenTag ui="UI-09" fr="FR-06, 07" />
    </>
  );
}

const SITE_ISSUES = ['다른 대기 고객이 대리 대기에 항의', '매장 직원이 대행을 제지', '고객 합류 인원이 요청보다 많음', '기타'];

function QueueStepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="stepper-num">
      <button onClick={() => onChange(Math.max(1, value - 1))} aria-label="순번 감소">−</button>
      <div className="val">{value}번째</div>
      <button onClick={() => onChange(value + 1)} aria-label="순번 증가">+</button>
    </div>
  );
}

function Dark({ label, value, color = '#fff', small }: { label: string; value: string; color?: string; small?: boolean }) {
  return (
    <div>
      <div className="xs" style={{ color: 'rgba(255,255,255,.4)', marginBottom: 3 }}>{label}</div>
      <div className="bold" style={{ fontSize: small ? 15 : 24, color }}>{value}</div>
    </div>
  );
}
