import type { ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { DemoPanel } from './components/DemoPanel';
import { Toaster } from './components/Toaster';
import { userOf } from './data/selectors';
import { HOME_BY_ROLE, useSessionUserId } from './data/session';
import { useConnection, useDB } from './data/store';
import type { Role } from './domain/types';
import { AdminDashboard } from './screens/admin/AdminDashboard';
import { AgentHome } from './screens/agent/AgentHome';
import { AgentTask } from './screens/agent/AgentTask';
import { Settlement } from './screens/agent/Settlement';
import { Community } from './screens/common/Community';
import { Login } from './screens/common/Login';
import { CustomerHome } from './screens/customer/CustomerHome';
import { GroupBuy } from './screens/customer/GroupBuy';
import { RequestForm } from './screens/customer/RequestForm';
import { RequestTracker } from './screens/customer/RequestTracker';
import { StoreDetail } from './screens/customer/StoreDetail';

/** 역할별 접근 제어 (FR-01, IR-02) */
function RequireRole({ role, children }: { role: Role | Role[]; children: ReactNode }) {
  const db = useDB();
  const me = userOf(db, useSessionUserId() ?? undefined);
  const roles = Array.isArray(role) ? role : [role];
  if (!me || me.status !== 'ACTIVE') return <Navigate to={roles.includes('ADMIN') ? '/admin/login' : '/login'} replace />;
  if (!roles.includes(me.role)) return <Navigate to={HOME_BY_ROLE[me.role]} replace />;
  return <>{children}</>;
}

function Fallback() {
  const db = useDB();
  const me = userOf(db, useSessionUserId() ?? undefined);
  return <Navigate to={me ? HOME_BY_ROLE[me.role] : '/login'} replace />;
}

/** 서버 모드에서 실시간 연결이 끊기면 표시 (자동 재연결) */
function ConnectionBanner() {
  if (useConnection()) return null;
  return (
    <div className="conn-banner" role="status">
      서버와 연결이 끊겼습니다 · 다시 연결하는 중… (이 동안의 변경은 반영되지 않을 수 있어요)
    </div>
  );
}

export function App() {
  return (
    <HashRouter>
      <div className="app">
        <ConnectionBanner />
        <Routes>
          <Route path="/login" element={<Login key="user" />} />
          <Route path="/admin/login" element={<Login key="admin" admin />} />
          {/* 고객 */}
          <Route path="/c" element={<RequireRole role="CUSTOMER"><CustomerHome /></RequireRole>} />
          <Route path="/c/stores/:storeId" element={<RequireRole role="CUSTOMER"><StoreDetail /></RequireRole>} />
          <Route path="/c/stores/:storeId/request" element={<RequireRole role="CUSTOMER"><RequestForm /></RequireRole>} />
          <Route path="/c/requests/:requestId" element={<RequireRole role="CUSTOMER"><RequestTracker /></RequireRole>} />
          <Route path="/c/group-buy" element={<RequireRole role="CUSTOMER"><GroupBuy /></RequireRole>} />
          {/* 대행자 */}
          <Route path="/a" element={<RequireRole role="AGENT"><AgentHome /></RequireRole>} />
          <Route path="/a/tasks/:requestId" element={<RequireRole role="AGENT"><AgentTask /></RequireRole>} />
          <Route path="/a/settlement" element={<RequireRole role="AGENT"><Settlement /></RequireRole>} />
          {/* 커뮤니티 (고객·대행자 공용, 피드백 대응 D) */}
          <Route path="/community" element={<RequireRole role={['CUSTOMER', 'AGENT']}><Community /></RequireRole>} />
          {/* 관리자 */}
          <Route path="/admin" element={<RequireRole role="ADMIN"><AdminDashboard /></RequireRole>} />
          <Route path="*" element={<Fallback />} />
        </Routes>
        <Toaster />
        <DemoPanel />
      </div>
    </HashRouter>
  );
}
