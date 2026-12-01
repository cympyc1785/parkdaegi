import { useState } from 'react';
import { CustomerNav } from '../../components/RoleNav';
import { AgentTrustBadges } from '../../components/trust';
import { Avatar, FlowStepper, MapMock, Mock, Modal, PaymentBadge, ScreenTag, StatusBadge, Timeline } from '../../components/ui';
import { agentOf, agentTimer, logsOf, paymentOf, storeOf } from '../../data/selectors';
import { useSessionUserId } from '../../data/session';
import { commit, useDB } from '../../data/store';
import { won } from '../../domain/pricing';
import type { QueueRequest } from '../../domain/types';
import { useNow } from '../../hooks/useNow';
import { fmtClock, fmtTime } from '../../lib/format';
import { mockOnly, run } from '../../lib/toast';

/** UI-06 실시간 대기 현황 · FR-06 (고객 측 완료 확인 FR-07) */
export function LiveQueue({ req }: { req: QueueRequest }) {
  const db = useDB();
  const me = useSessionUserId()!;
  const now = useNow();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const store = storeOf(db, req.store_id);
  const agent = agentOf(db, req.request_id);
  const pay = paymentOf(db, req.request_id);
  const timer = agentTimer(db, req, now);
  const ready = req.status === 'READY';
  const failed = req.status === 'FAILED';

  const start = req.queue_start_no ?? 1;
  const cur = req.queue_no ?? start;
  const progress = start <= 1 ? 100 : Math.round(((start - cur) / (start - 1)) * 100);
  const etaMin = req.eta_at ? Math.max(0, Math.ceil((req.eta_at - now) / 60_000)) : null;

  return (
    <>
      <CustomerNav
        left={
          !failed && (
            <span className="row small bold" style={{ color: ready ? 'var(--warn)' : 'var(--success)' }}>
              <span className="pulse" style={{ width: 8, height: 8, borderRadius: '50%', background: 'currentColor' }} />
              {ready ? '입장 임박' : '대기 진행 중'}
            </span>
          )
        }
      />
      <div className="page page-pad">
        <div className="col grow scroll">
          <div className="card">
            <FlowStepper status={req.status} />
          </div>

          {ready && (
            <div className="between" style={{ background: 'linear-gradient(135deg,#FF6B35,#FF9A3C)', color: '#fff', borderRadius: 20, padding: '22px 28px' }}>
              <div>
                <StatusBadge status="READY" />
                <div className="bold" style={{ fontSize: 22, margin: '10px 0 4px' }}>입장 임박 · 지금 매장으로 이동하세요</div>
                <div style={{ fontSize: 13, opacity: 0.95, marginBottom: 4 }}>📋 입장 차례 전에 합류해 주세요 · 요청한 {req.party_size}명까지만 함께 입장할 수 있습니다</div>
                <div style={{ fontSize: 14, opacity: 0.9 }}>
                  {req.eta_at ? `예상 입장 시각 ${fmtTime(req.eta_at)}` : '대행자가 합류를 기다리고 있어요'} <span className="mock" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.5)' }}>Mock</span>
                </div>
                {/* 모바일: 완료 확인 버튼이 화면 아래쪽에 있어 배너에도 표시 */}
                <button
                  className="btn btn-block m-only"
                  style={{ marginTop: 14, background: '#fff', color: 'var(--warn)' }}
                  disabled={req.customer_confirmed}
                  onClick={() => run(() => commit('confirmComplete', req.request_id, 'CUSTOMER', me))}
                >
                  {req.customer_confirmed ? '✓ 확인 완료 · 대행자 처리 대기' : '✓ 합류·완료 확인'}
                </button>
              </div>
              <div className="m-hide" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 12, opacity: 0.85 }}>대기 순번</div>
                <div className="bold" style={{ fontSize: 44, lineHeight: 1 }}>{cur}</div>
                <div style={{ fontSize: 12, opacity: 0.85 }}>번째</div>
              </div>
            </div>
          )}

          {failed && (
            <div className="card" style={{ background: '#FDECEC', boxShadow: 'none' }}>
              <StatusBadge status="FAILED" />
              <div className="bold" style={{ fontSize: 18, margin: '10px 0 4px' }}>최대 대행 시간이 초과되어 대행이 종료되었습니다</div>
              <div className="small muted">결제 승인이 취소되었습니다 (REFUNDED, Mock)</div>
            </div>
          )}

          <div className="card-dark on-dark">
            <div className="row m-stack" style={{ gap: 32, alignItems: 'center' }}>
              <div style={{ textAlign: 'center', minWidth: 140 }}>
                <div className="small" style={{ color: 'rgba(255,255,255,.55)' }}>현재 대기 순번</div>
                <div className="bold" style={{ fontSize: 72, lineHeight: 1.1, color: '#60B4FF' }}>{cur}</div>
                <div className="small" style={{ color: 'rgba(255,255,255,.55)' }}>번째</div>
              </div>
              <div className="grow col" style={{ gap: 14 }}>
                <div className="row m-wrap" style={{ gap: 28 }}>
                  <div>
                    <div className="small" style={{ color: 'rgba(255,255,255,.5)' }}>예상 남은 대기 <Mock /></div>
                    <div className="bold" style={{ fontSize: 22 }}>{etaMin === null ? '대행자 입력 대기' : `약 ${etaMin}분`}</div>
                  </div>
                  <div>
                    <div className="small" style={{ color: 'rgba(255,255,255,.5)' }}>예상 입장 시각</div>
                    <div className="bold" style={{ fontSize: 22 }}>{req.eta_at ? fmtTime(req.eta_at) : '-'}</div>
                  </div>
                </div>
                <div>
                  <div className="between small" style={{ color: 'rgba(255,255,255,.55)', marginBottom: 6 }}>
                    <span>진행률</span>
                    <span>{progress}%</span>
                  </div>
                  <div style={{ height: 8, background: 'rgba(255,255,255,.12)', borderRadius: 4 }}>
                    <div style={{ width: `${progress}%`, height: '100%', background: '#60B4FF', borderRadius: 4, transition: 'width .4s' }} />
                  </div>
                  <div className="xs" style={{ color: 'rgba(255,255,255,.45)', marginTop: 6 }}>시작 순번 {start} → 현재 {cur} → 목표 1</div>
                </div>
              </div>
              {timer && !failed && (
                <div style={{ background: 'rgba(255,107,53,.15)', border: '1.5px solid rgba(255,107,53,.3)', borderRadius: 16, padding: '16px 20px', textAlign: 'center' }}>
                  <div className="xs" style={{ color: 'rgba(255,255,255,.55)' }}>남은 대행 시간</div>
                  <div className="bold" style={{ fontSize: 30, color: '#FFB800', fontVariantNumeric: 'tabular-nums' }}>{fmtClock(timer.remaining)}</div>
                  <div className="xs" style={{ color: 'rgba(255,255,255,.45)' }}>최대 {req.max_hours}시간</div>
                </div>
              )}
            </div>
          </div>

          {agent && (
            <div className="card between">
              <div className="row" style={{ gap: 14 }}>
                <Avatar name={agent.nickname} size={48} />
                <div>
                  <div className="small muted">담당 대행자</div>
                  <div className="bold" style={{ fontSize: 16 }}>
                    {agent.nickname} <span className="small" style={{ color: 'var(--gold)' }}>★ {agent.agentProfile?.rating}</span>{' '}
                    <span className="small muted-2">({agent.agentProfile?.totalJobs})</span>
                  </div>
                  <div className="small muted">대행 {agent.agentProfile?.totalJobs}회 완료 · {agent.agentProfile?.successRate}% 성공률</div>
                  <div className="row wrap" style={{ gap: 6, marginTop: 6 }}>
                    <AgentTrustBadges user={agent} />
                    {req.arrival_proof && <span className="badge" style={{ background: '#E6F9EE', color: '#00A443' }}>📷 현장 도착 인증 <Mock /></span>}
                  </div>
                </div>
              </div>
              <div className="row">
                <button className="btn btn-sm btn-weak" onClick={mockOnly('채팅')}>💬 채팅</button>
                <button className="btn btn-sm btn-outline" onClick={mockOnly('전화')}>📞 전화</button>
              </div>
            </div>
          )}

          <div className="card">
            <div className="card-title">실시간 업데이트 (StatusLog)</div>
            <Timeline logs={logsOf(db, req.request_id)} />
          </div>
        </div>

        <aside className="side-360 col scroll">
          <MapMock label={`${store.name} 앞 대기 줄`} height={200} />
          <div className="card">
            <div className="card-title">대행 정보 · #{req.no}</div>
            <div className="kv"><span>매장</span><span>{store.name}</span></div>
            <div className="kv"><span>인원</span><span>{req.party_size}명</span></div>
            <div className="kv"><span>요청 메모</span><span>{req.memo || '-'}</span></div>
            <div className="kv"><span>결제금액</span><span className="blue">{won(req.total)}</span></div>
            <div style={{ textAlign: 'right', marginTop: 4 }}><PaymentBadge status={pay.payment_status} /></div>
          </div>
          {!failed && (
            <div className="card col" style={{ gap: 10 }}>
              <button
                className="btn btn-success btn-lg btn-block"
                disabled={!ready || req.customer_confirmed}
                onClick={() => run(() => commit('confirmComplete', req.request_id, 'CUSTOMER', me))}
              >
                ✓ 합류·완료 확인
              </button>
              <div className="xs muted" style={{ textAlign: 'center', lineHeight: 1.6 }}>
                {!ready
                  ? '대행자가 합류 준비(READY)로 바꾸면 활성화됩니다'
                  : req.customer_confirmed
                    ? '확인 완료 · 대행자의 입장 완료 처리를 기다리는 중'
                    : req.agent_confirmed
                      ? '대행자가 입장 완료 처리했어요. 합류 후 눌러주세요'
                      : '매장에서 대행자와 합류한 뒤 눌러주세요 (양측 확인 시 COMPLETED)'}
              </div>
              <button className="btn btn-sm btn-danger" onClick={() => setConfirmCancel(true)}>대행 취소</button>
            </div>
          )}
        </aside>
      </div>

      {confirmCancel && (
        <Modal title="대행을 취소할까요?" onClose={() => setConfirmCancel(false)}>
          <div className="muted" style={{ fontSize: 14 }}>대기 중 취소의 환불 범위는 미확정입니다. Prototype에서는 결제 승인이 전액 취소됩니다 (Mock).</div>
          <div className="row">
            <button className="btn btn-outline grow" onClick={() => setConfirmCancel(false)}>돌아가기</button>
            <button
              className="btn btn-primary grow"
              onClick={() => {
                run(() => commit('cancelRequest', req.request_id, 'CUSTOMER', me), '대행이 취소되었습니다 · REFUNDED');
                setConfirmCancel(false);
              }}
            >
              취소하기
            </button>
          </div>
        </Modal>
      )}
      <ScreenTag ui="UI-06" fr="FR-06, 07" />
    </>
  );
}
