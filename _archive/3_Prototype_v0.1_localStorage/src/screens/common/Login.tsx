import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../../components/TopNav';
import { ScreenTag } from '../../components/ui';
import { DEMO_ACCOUNTS } from '../../data/seed';
import { HOME_BY_ROLE, LoginError, login } from '../../data/session';
import type { Role } from '../../domain/types';
import { mockOnly } from '../../lib/toast';

const TABS: { role: Role; label: string }[] = [
  { role: 'CUSTOMER', label: '고객' },
  { role: 'AGENT', label: '대행자' },
  { role: 'ADMIN', label: '관리자' },
];

const FEATURES = [
  ['실시간 대기 현황', '현재 대기 순번을 실시간으로 확인'],
  ['검증된 대행자', '평점 시스템으로 신뢰할 수 있는 대행'],
  ['간편 결제', '요청 시 승인 · 완료 시 확정 (Mock)'],
];

/** UI-01 로그인/회원가입 · FR-01 */
export function Login() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const initial = (params.get('as')?.toUpperCase() as Role) || 'CUSTOMER';
  const [role, setRole] = useState<Role>(TABS.some((t) => t.role === initial) ? initial : 'CUSTOMER');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [error, setError] = useState('');

  // 데모 편의: 역할 탭을 바꾸면 해당 데모 계정을 미리 채움
  useEffect(() => {
    setEmail(DEMO_ACCOUNTS[role]);
    setPw('demo');
    setError('');
  }, [role]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const u = login(email, pw, role);
      nav(HOME_BY_ROLE[u.role]);
    } catch (err) {
      setError(err instanceof LoginError ? err.message : String(err));
    }
  };

  const isAdmin = role === 'ADMIN';

  return (
    <div className="page" style={{ height: '100%' }}>
      <section
        className="center"
        style={{ width: 680, flexShrink: 0, background: 'linear-gradient(145deg,#0F172A 0%,#1E3A5F 50%,#3182F6 100%)', color: '#fff', flexDirection: 'column', padding: 60, position: 'relative', overflow: 'hidden' }}
      >
        <div style={{ position: 'absolute', top: -80, right: -80, width: 320, height: 320, borderRadius: '50%', background: 'rgba(49,130,246,.15)' }} />
        <div style={{ position: 'absolute', bottom: -60, left: -60, width: 240, height: 240, borderRadius: '50%', background: 'rgba(255,255,255,.05)' }} />
        <div style={{ transform: 'scale(1.6)', marginBottom: 40, color: '#fff' }}>
          <Logo />
        </div>
        <p style={{ fontSize: 18, color: 'rgba(255,255,255,.75)', textAlign: 'center', lineHeight: 1.6, marginBottom: 44 }}>
          줄 서기 귀찮으세요?
          <br />
          <strong style={{ color: '#fff' }}>박대기</strong>가 대신 기다려 드려요
        </p>
        <div className="col" style={{ gap: 16 }}>
          {FEATURES.map(([t, d]) => (
            <div key={t} className="row" style={{ gap: 14 }}>
              <div className="center" style={{ width: 40, height: 40, borderRadius: 12, background: 'rgba(255,255,255,.1)', color: '#60B4FF' }}>✓</div>
              <div>
                <div className="bold" style={{ fontSize: 14 }}>{t}</div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,.55)' }}>{d}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="grow center" style={{ background: 'var(--bg)', padding: 60 }}>
        <form onSubmit={submit} className="col" style={{ width: 400, gap: 14 }}>
          <div>
            <h1 style={{ fontSize: 26 }}>시작하기</h1>
            <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>계정에 로그인하거나 새로 가입하세요</p>
          </div>
          <div className="seg" role="tablist">
            {TABS.map((t) => (
              <button type="button" key={t.role} className={role === t.role ? 'on' : ''} onClick={() => setRole(t.role)}>
                {t.label}
              </button>
            ))}
          </div>
          {role === 'AGENT' && (
            <div className="card" style={{ padding: '12px 14px', boxShadow: 'none', background: '#EBF3FF' }}>
              <div className="bold small" style={{ color: 'var(--primary-dark)' }}>대행자 전용 로그인</div>
              <div className="small muted">로그인하면 요청 목록과 수행 화면으로 이동합니다.</div>
            </div>
          )}
          {isAdmin && (
            <div className="card" style={{ padding: '12px 14px', boxShadow: 'none', background: '#FFF3E0' }}>
              <div className="bold small" style={{ color: '#E65100' }}>관리자 전용 영역</div>
              <div className="small muted">관리자 계정으로만 접근 가능합니다.</div>
            </div>
          )}
          <label className="field">
            <span className="label">{isAdmin ? '관리자 ID' : '이메일'}</span>
            <input className={`input${error ? ' err' : ''}`} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="이메일 주소를 입력하세요" />
          </label>
          <label className="field">
            <span className="label">비밀번호</span>
            <input className={`input${error ? ' err' : ''}`} type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="비밀번호를 입력하세요" />
          </label>
          {error && <div className="error">{error}</div>}
          <button className={`btn btn-lg btn-block ${isAdmin ? 'btn-dark' : 'btn-primary'}`} type="submit">
            {role === 'CUSTOMER' ? '로그인' : role === 'AGENT' ? '대행자로 로그인' : '관리자 로그인'}
          </button>
          {role === 'CUSTOMER' && (
            <button type="button" className="btn btn-lg btn-block btn-kakao" onClick={mockOnly('카카오 로그인')}>
              카카오로 계속하기 <span className="mock">Mock</span>
            </button>
          )}
          {!isAdmin && (
            <p className="muted" style={{ textAlign: 'center', fontSize: 14 }}>
              계정이 없으신가요?{' '}
              <button type="button" className="nav-link blue bold" onClick={mockOnly('회원가입')}>
                {role === 'AGENT' ? '대행자 신청' : '회원가입'}
              </button>
            </p>
          )}
          <div className="xs muted-2" style={{ textAlign: 'center', lineHeight: 1.6 }}>
            간이 로그인 (인증 방식 미확정 · Mock) — 역할 탭을 고르면 데모 계정이 자동 입력됩니다
          </div>
        </form>
      </section>
      <ScreenTag ui="UI-01" fr="FR-01" />
    </div>
  );
}
