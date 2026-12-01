import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { activeRequestOf, latestRequestOf } from '../data/selectors';
import { useSessionUserId } from '../data/session';
import { useDB } from '../data/store';
import { TopNav } from './TopNav';

export function CustomerNav({ left, right }: { left?: ReactNode; right?: ReactNode }) {
  const db = useDB();
  const me = useSessionUserId()!;
  const { pathname } = useLocation();
  const mine = activeRequestOf(db, me) ?? latestRequestOf(db, me);
  return (
    <TopNav
      home="/c"
      left={left}
      right={right}
      links={[
        { label: '홈', to: '/c', icon: '🏠', active: pathname === '/c' || pathname.startsWith('/c/stores') },
        ...(mine ? [{ label: '내 요청', to: `/c/requests/${mine.request_id}`, icon: '⏱️', active: pathname.startsWith('/c/requests') }] : []),
        { label: '커뮤니티', to: '/community', icon: '💬', active: pathname === '/community' },
        { label: '공동 대리구매', to: '/c/group-buy', icon: '🛍️', active: pathname === '/c/group-buy' },
      ]}
    />
  );
}

export function AgentNav({ left, right }: { left?: ReactNode; right?: ReactNode }) {
  const { pathname } = useLocation();
  return (
    <TopNav
      home="/a"
      left={
        <>
          <span className="badge" style={{ background: '#EBF3FF', color: '#3182F6' }}>대행자 모드</span>
          {left}
        </>
      }
      right={right}
      links={[
        { label: '요청 목록', to: '/a', icon: '📋', active: pathname === '/a' || pathname.startsWith('/a/tasks') },
        { label: '정산 내역', to: '/a/settlement', icon: '💰', active: pathname === '/a/settlement' },
        { label: '커뮤니티', to: '/community', icon: '💬', active: pathname === '/community' },
      ]}
    />
  );
}
