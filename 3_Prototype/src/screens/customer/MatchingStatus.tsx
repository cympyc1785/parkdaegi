import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CustomerNav } from '../../components/RoleNav';
import { AgentTrustBadges } from '../../components/trust';
import { Avatar, FlowStepper, MapMock, Mock, Modal, PaymentBadge, ScreenTag, StatusBadge, Timeline } from '../../components/ui';
import { agentOf, logsOf, paymentOf, storeOf, userOf } from '../../data/selectors';
import { useSessionUserId } from '../../data/session';
import { commit, useDB } from '../../data/store';
import { won } from '../../domain/pricing';
import type { QueueRequest } from '../../domain/types';
import { fmtDesired } from '../../lib/format';
import { mockOnly, run } from '../../lib/toast';

/** UI-05 매칭 현황 · FR-05 */
export function MatchingStatus({ req }: { req: QueueRequest }) {
  const db = useDB();
  const nav = useNavigate();
  const me = useSessionUserId()!;
  const [confirmCancel, setConfirmCancel] = useState(false);
  const store = storeOf(db, req.store_id);
  const agent = agentOf(db, req.request_id);
  const pay = paymentOf(db, req.request_id);
  const ended = req.status === 'CANCELLED' || req.status === 'FAILED';

  return (
    <>
      <CustomerNav />
      <div className="page page-pad">
        <div className="col grow scroll">
          <div className="card">
            <FlowStepper status={req.status} />
          </div>

          <div className="card-dark on-dark" style={{ background: ended ? 'linear-gradient(145deg,#3a3f47,#555b63)' : 'linear-gradient(145deg,#1A2F50,#2D4A6B)' }}>
            <div className="row m-stack" style={{ alignItems: 'flex-start', gap: 28 }}>
              <div className="grow">
                <StatusBadge status={req.status} large />
                {req.status === 'REQUESTED' && (
                  <>
                    <h2 style={{ fontSize: 24, margin: '14px 0 6px' }} className="pulse">대행자 매칭 중...</h2>
                    <div style={{ color: 'rgba(255,255,255,.65)', fontSize: 14 }}>
                      {req.preferred_agent_id
                        ? `지정한 ${userOf(db, req.preferred_agent_id)?.nickname ?? ''} 대행자에게만 요청을 보냈어요. 수락되면 바로 알려드릴게요.`
                        : '본인인증을 마친 주변 대행자에게 요청을 전송하고 있어요. 수락되면 바로 알려드릴게요.'}
                    </div>
                  </>
                )}
                {req.status === 'MATCHED' && agent && (
                  <>
                    <h2 style={{ fontSize: 24, margin: '14px 0 6px' }}>대행자가 배정되었어요!</h2>
                    <div style={{ color: 'rgba(255,255,255,.65)', fontSize: 14, marginBottom: 18 }}>대행자가 현장에 도착하면 대기가 시작됩니다 (WAITING)</div>
                    <div className="row m-wrap" style={{ background: 'rgba(255,255,255,.08)', borderRadius: 14, padding: 16, gap: 14 }}>
                      <Avatar name={agent.nickname} size={52} />
                      <div className="grow">
                        <div className="row">
                          <b style={{ fontSize: 16 }}>{agent.nickname}</b>
                          <span className="badge" style={{ background: 'rgba(255,184,0,.2)', color: '#FFB800' }}>★ {agent.agentProfile?.rating} ({agent.agentProfile?.totalJobs})</span>
                        </div>
                        <div className="small" style={{ color: 'rgba(255,255,255,.55)', marginTop: 4 }}>
                          대행 {agent.agentProfile?.totalJobs}회 완료 · {agent.agentProfile?.successRate}% 성공률
                        </div>
                        <div style={{ marginTop: 8 }}>
                          <AgentTrustBadges user={agent} onDark />
                        </div>
                        {req.arrival_proof && (
                          <div className="small" style={{ marginTop: 8, color: '#9BE7B4' }}>📷 현장 도착 사진·위치 인증됨 <Mock /></div>
                        )}
                      </div>
                      <button className="btn btn-sm btn-kakao" onClick={mockOnly('대행자 채팅')}>💬 채팅 <Mock /></button>
                    </div>
                  </>
                )}
                {ended && (
                  <>
                    <h2 style={{ fontSize: 24, margin: '14px 0 6px' }}>{req.status === 'CANCELLED' ? '요청이 취소되었습니다' : '대행이 종료되었습니다'}</h2>
                    <div style={{ color: 'rgba(255,255,255,.7)', fontSize: 14, marginBottom: 14 }}>결제 승인이 취소되었습니다 (REFUNDED, Mock)</div>
                    <button className="btn btn-sm btn-weak" onClick={() => nav(`/c/stores/${req.store_id}`)}>같은 매장에 다시 요청하기</button>
                  </>
                )}
              </div>
              <div className="m-full" style={{ width: 240, flexShrink: 0 }}>
                <div className="small" style={{ color: 'rgba(255,255,255,.45)', marginBottom: 8 }}>요청 정보 · #{req.no}</div>
                <DarkKV k="매장" v={store.name} />
                <DarkKV k="희망 일시" v={fmtDesired(req.desired_date, req.desired_time)} />
                <DarkKV k="최대 시간" v={`${req.max_hours}시간`} />
                <DarkKV k="입장 인원" v={`${req.party_size}명`} />
                <div style={{ height: 1, background: 'rgba(255,255,255,.12)', margin: '8px 0' }} />
                <DarkKV k="결제금액" v={won(req.total)} accent />
                <div style={{ marginTop: 6, textAlign: 'right' }}>
                  <PaymentBadge status={pay.payment_status} />
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-title">진행 기록 (StatusLog)</div>
            <Timeline logs={logsOf(db, req.request_id)} />
          </div>
        </div>

        <aside className="col" style={{ width: 340, flexShrink: 0 }}>
          <MapMock label={store.address} height={220} />
          <div className="card">
            <div className="card-title" style={{ marginBottom: 6 }}>알림 안내 <Mock /></div>
            <div className="small muted" style={{ lineHeight: 1.6 }}>대행자 수락, 줄 서기 시작, 입장 임박 시 알림이 전송됩니다. (Prototype: 화면 우측 상단 알림)</div>
          </div>
          {(req.status === 'REQUESTED' || req.status === 'MATCHED') && (
            <div className="card col" style={{ gap: 8 }}>
              <button className="btn btn-danger btn-block" onClick={() => setConfirmCancel(true)}>요청 취소하기</button>
              <div className="xs muted" style={{ textAlign: 'center' }}>
                {req.status === 'REQUESTED' ? '매칭 전 취소 시 → 승인 취소(REFUNDED) 처리됩니다' : '매칭 후 취소 환불 범위는 미확정 — Prototype은 전액 승인 취소'}
              </div>
            </div>
          )}
        </aside>
      </div>

      {confirmCancel && (
        <Modal title="요청을 취소할까요?" onClose={() => setConfirmCancel(false)}>
          <div className="muted" style={{ fontSize: 14 }}>
            #{req.no} {store.name} 요청이 취소되고 결제 승인 {won(req.total)}이 취소됩니다 (Mock).
          </div>
          <div className="row">
            <button className="btn btn-outline grow" onClick={() => setConfirmCancel(false)}>돌아가기</button>
            <button
              className="btn btn-primary grow"
              onClick={() => {
                run(() => commit('cancelRequest', req.request_id, 'CUSTOMER', me), '요청이 취소되었습니다 · REFUNDED');
                setConfirmCancel(false);
              }}
            >
              취소하기
            </button>
          </div>
        </Modal>
      )}
      <ScreenTag ui="UI-05" fr="FR-05" />
    </>
  );
}

function DarkKV({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <div className="between" style={{ padding: '3px 0', fontSize: 13 }}>
      <span style={{ color: 'rgba(255,255,255,.5)' }}>{k}</span>
      <span style={{ fontWeight: accent ? 700 : 600, color: accent ? '#60B4FF' : '#fff', fontSize: accent ? 15 : 13 }}>{v}</span>
    </div>
  );
}
