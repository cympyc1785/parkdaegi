import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DEMO_ACCOUNTS } from '../data/seed';
import { activeRequestOf, agentRequests, paymentOf, storeOf, userOf } from '../data/selectors';
import { HOME_BY_ROLE, login, logout, useSessionUserId } from '../data/session';
import { commit, getConfig, getMode, resetDB, useDB } from '../data/store';
import { isActive } from '../domain/stateMachine';
import type { Role } from '../domain/types';
import { run, toast } from '../lib/toast';
import { PaymentBadge, StatusBadge } from './ui';

const ROLES: { role: Role; label: string; email: string }[] = [
  { role: 'CUSTOMER', label: '고객 박대기', email: DEMO_ACCOUNTS.CUSTOMER },
  { role: 'AGENT', label: '대행자 이준혁', email: DEMO_ACCOUNTS.AGENT },
  { role: 'ADMIN', label: '관리자', email: DEMO_ACCOUNTS.ADMIN },
];

/** 시연 보조 패널 — 실제 서비스 기능이 아님. 사용자 테스트 모드(DEMO_MODE=false)에서는 숨김 */
export function DemoPanel() {
  if (getMode() === 'server' && !getConfig().demoMode) return null;
  return <DemoPanelInner />;
}

function DemoPanelInner() {
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const db = useDB();
  const me = userOf(db, useSessionUserId() ?? undefined);
  const server = getMode() === 'server';

  const current =
    me?.role === 'CUSTOMER'
      ? activeRequestOf(db, me.user_id)
      : me?.role === 'AGENT'
        ? agentRequests(db, me.user_id).find((r) => isActive(r.status))
        : undefined;

  const quickLogin = async (role: Role, email: string) => {
    try {
      if (me) logout();
      await login(email, 'demo', role);
      nav(HOME_BY_ROLE[role]);
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), 'error');
    }
  };

  const openTab = (role: Role) => {
    const url = `${location.href.split('#')[0]}#/login?as=${role.toLowerCase()}`;
    window.open(url, '_blank');
  };

  return (
    <div className="demo">
      {open && (
        <div className="demo-body">
          <div className="between">
            <b style={{ fontSize: 14 }}>🎬 시연 패널</b>
            <span className="mock">Prototype 전용</span>
          </div>
          <div className="muted small" style={{ lineHeight: 1.5 }}>
            {server
              ? '서버 모드 · 모든 기기·사용자가 같은 데이터를 보며 실시간으로 동기화됩니다 (LR-01).'
              : 'localStorage 모드 · 같은 브라우저의 고객 탭과 대행자 탭이 실시간으로 동기화됩니다 (LR-01).'}
          </div>

          <h4>이 탭에서 로그인</h4>
          <div className="row wrap">
            {ROLES.map((r) => (
              <button key={r.role} className={`chip${me?.role === r.role ? ' on' : ''}`} onClick={() => quickLogin(r.role, r.email)}>
                {r.label}
              </button>
            ))}
          </div>

          <h4>새 탭으로 열기</h4>
          <div className="row wrap">
            {ROLES.map((r) => (
              <button key={r.role} className="chip" onClick={() => openTab(r.role)}>
                ↗ {r.label}
              </button>
            ))}
          </div>

          {current && (
            <>
              <h4>현재 진행 중인 요청</h4>
              <div className="card" style={{ padding: 12, boxShadow: 'none', border: '1px solid var(--line)' }}>
                <div className="bold" style={{ fontSize: 13 }}>#{current.no} {storeOf(db, current.store_id).name}</div>
                <div className="row wrap" style={{ marginTop: 6 }}>
                  <StatusBadge status={current.status} />
                  <PaymentBadge status={paymentOf(db, current.request_id).payment_status} noMock />
                </div>
                {(current.status === 'WAITING' || current.status === 'READY') && (
                  <button
                    className="btn btn-sm btn-danger btn-block"
                    style={{ marginTop: 10 }}
                    onClick={() => run(() => commit('failRequest', current.request_id), '시간 초과 시뮬레이션 → FAILED')}
                  >
                    ⏱ 최대 대행 시간 초과 시뮬레이션 (FAILED)
                  </button>
                )}
              </div>
            </>
          )}

          <h4>데이터</h4>
          <button
            className="btn btn-sm btn-outline"
            onClick={async () => {
              if (server && !window.confirm('서버의 데이터를 초기 상태로 되돌립니다.\n지금 접속한 모든 사용자의 요청·기록이 사라집니다. 계속할까요?')) return;
              try {
                await resetDB();
              } catch (e) {
                toast(e instanceof Error ? e.message : String(e), 'error');
                return;
              }
              logout();
              nav('/login');
              toast('Mock 데이터를 초기 상태로 되돌렸습니다.');
            }}
          >
            ↺ 데이터 초기화 ({server ? '모든 사용자 적용' : '모든 탭 적용'})
          </button>
        </div>
      )}
      <button className="demo-toggle" onClick={() => setOpen((v) => !v)}>
        {open ? '✕ 닫기' : '🎬 시연 패널'}
      </button>
    </div>
  );
}
