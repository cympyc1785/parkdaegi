import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { userOf } from '../data/selectors';
import { logout, useSessionUserId } from '../data/session';
import { useDB } from '../data/store';
import { Avatar } from './ui';

export function Logo({ onClick }: { onClick?: () => void }) {
  return (
    <div className="logo" onClick={onClick} style={{ cursor: onClick ? 'pointer' : undefined }}>
      <div className="logo-mark center">
        <svg width="20" height="20" viewBox="0 0 32 32" fill="none" aria-hidden="true">
          <path d="M8 24V12a8 8 0 1116 0v12" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="16" cy="24" r="3" fill="#fff" />
        </svg>
      </div>
      박대기
    </div>
  );
}

export interface NavLinkItem {
  label: string;
  to: string;
  active?: boolean;
  /** 모바일 하단 탭 바 아이콘 */
  icon?: string;
}

/** 상단 바. 모바일에서는 links 가 하단 탭 바로, right 는 숨김 (global.css) */
export function TopNav({ links = [], left, right, home }: { links?: NavLinkItem[]; left?: ReactNode; right?: ReactNode; home: string }) {
  const nav = useNavigate();
  const db = useDB();
  const me = userOf(db, useSessionUserId() ?? undefined);
  return (
    <header className="topnav">
      <Logo onClick={() => nav(home)} />
      {left && <div className="topnav-slot">{left}</div>}
      <div className="grow" />
      {right && <div className="topnav-right row">{right}</div>}
      <nav className="topnav-links" aria-label="메뉴">
        {links.map((l) => (
          <button key={l.to} className={`nav-link${l.active ? ' active' : ''}`} onClick={() => nav(l.to)} aria-current={l.active ? 'page' : undefined}>
            {l.icon && <span className="tab-icon m-only" aria-hidden="true">{l.icon}</span>}
            {l.label}
          </button>
        ))}
      </nav>
      {me && (
        <div className="row" style={{ gap: 10, flexShrink: 0 }}>
          <Avatar name={me.nickname} size={34} />
          <div style={{ lineHeight: 1.2 }}>
            <div className="bold topnav-user-name" style={{ fontSize: 13 }}>{me.nickname}</div>
            <button
              className="nav-link xs"
              onClick={() => {
                logout();
                nav('/login');
              }}
            >
              로그아웃
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
