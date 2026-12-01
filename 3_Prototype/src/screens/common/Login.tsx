import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../../components/TopNav';
import { ScreenTag } from '../../components/ui';
import { DEMO_ACCOUNTS } from '../../data/seed';
import { HOME_BY_ROLE, LoginError, login, signup } from '../../data/session';
import { getConfig, getMode } from '../../data/store';
import type { Role } from '../../domain/types';
import { mockOnly, toast } from '../../lib/toast';

// 공개 로그인 화면은 고객·대행자만. 관리자는 별도 주소(#/admin/login)로만 접속
const TABS: { role: Role; label: string }[] = [
  { role: 'CUSTOMER', label: '고객' },
  { role: 'AGENT', label: '대행자' },
];

const FEATURES = [
  ['실시간 대기 현황', '현재 대기 순번을 실시간으로 확인'],
  ['검증된 대행자', '평점 시스템으로 신뢰할 수 있는 대행'],
  ['간편 결제', '요청 시 승인 · 완료 시 확정 (Mock)'],
];

/** UI-01 로그인/회원가입 · FR-01 — admin: 관리자 전용 로그인 페이지 (#/admin/login) */
export function Login({ admin = false }: { admin?: boolean }) {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const server = getMode() === 'server';
  const { demoMode, signup: signupMode } = getConfig();
  // 시연 모드(또는 서버 없음)에서만 데모 계정 자동 입력
  const demo = !server || demoMode;
  const canSignup = server && signupMode !== 'closed';

  const initial = (params.get('as')?.toUpperCase() as Role) || 'CUSTOMER';
  const [role, setRole] = useState<Role>(admin ? 'ADMIN' : TABS.some((t) => t.role === initial) ? initial : 'CUSTOMER');
  const [view, setView] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [nickname, setNickname] = useState('');
  const [invite, setInvite] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // 데모 편의: 역할 탭을 바꾸면 해당 데모 계정을 미리 채움
  useEffect(() => {
    if (admin) {
      // 관리자: 아이디만 채우고 비밀번호는 직접 입력 (시연 모드는 아무 값, 서버 운영 시 ADMIN_PASSWORD)
      setEmail(demo ? DEMO_ACCOUNTS.ADMIN : '');
      setPw('');
    } else if (view === 'login' && demo) {
      setEmail(DEMO_ACCOUNTS[role]);
      setPw('demo');
    } else {
      setEmail('');
      setPw('');
    }
    setPw2('');
    setError('');
  }, [role, view, demo, admin]);

  const isAdmin = role === 'ADMIN';
  const signingUp = view === 'signup';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    if (signingUp) {
      if (pw.length < 6) return setError('비밀번호는 6자 이상으로 입력하세요.');
      if (pw !== pw2) return setError('비밀번호 확인이 일치하지 않습니다.');
    }
    setBusy(true);
    try {
      const u = signingUp
        ? await signup({ role: role as 'CUSTOMER' | 'AGENT', nickname, loginId: email, password: pw, inviteCode: invite })
        : await login(email, pw, role);
      if (signingUp) toast(`${u.nickname}님, 가입을 환영합니다!`);
      nav(HOME_BY_ROLE[u.role]);
    } catch (err) {
      setError(err instanceof LoginError ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  const openSignup = () => {
    if (!canSignup) {
      if (server) toast('지금은 가입을 받지 않습니다. 운영자에게 계정을 요청하세요.');
      else mockOnly('회원가입')();
      return;
    }
    if (isAdmin) setRole('CUSTOMER');
    setView('signup');
  };

  return (
    <div className="page login-page" style={{ height: '100%' }}>
      <section
        className="center login-hero"
        style={{ background: 'linear-gradient(145deg,#0F172A 0%,#1E3A5F 50%,#3182F6 100%)', color: '#fff', flexDirection: 'column', position: 'relative', overflow: 'hidden' }}
      >
        <div className="login-deco" style={{ position: 'absolute', top: -80, right: -80, width: 320, height: 320, borderRadius: '50%', background: 'rgba(49,130,246,.15)' }} />
        <div className="login-deco" style={{ position: 'absolute', bottom: -60, left: -60, width: 240, height: 240, borderRadius: '50%', background: 'rgba(255,255,255,.05)' }} />
        <div className="login-logo" style={{ transform: 'scale(1.6)', marginBottom: 40, color: '#fff' }}>
          <Logo />
        </div>
        <p style={{ fontSize: 18, color: 'rgba(255,255,255,.75)', textAlign: 'center', lineHeight: 1.6, marginBottom: 44 }}>
          줄 서기 귀찮으세요?
          <br />
          <strong style={{ color: '#fff' }}>박대기</strong>가 대신 기다려 드려요
        </p>
        <div className="col login-features" style={{ gap: 16 }}>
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

      <section className="grow center login-main" style={{ background: 'var(--bg)' }}>
        <form onSubmit={submit} className="col login-form" style={{ gap: 14 }}>
          <div>
            <h1 style={{ fontSize: 26 }}>{admin ? '관리자 로그인' : signingUp ? (role === 'AGENT' ? '대행자 신청' : '회원가입') : '시작하기'}</h1>
            <p className="muted" style={{ fontSize: 14, marginTop: 6 }}>
              {admin ? '운영자 전용 페이지입니다' : signingUp ? '정보를 입력하면 가입 후 바로 시작합니다' : '계정에 로그인하거나 새로 가입하세요'}
            </p>
          </div>
          {!admin && (
            <div className="seg" role="tablist">
              {TABS.map((t) => (
                <button type="button" key={t.role} className={role === t.role ? 'on' : ''} onClick={() => setRole(t.role)}>
                  {t.label}
                </button>
              ))}
            </div>
          )}
          {role === 'AGENT' && !signingUp && (
            <div className="card" style={{ padding: '12px 14px', boxShadow: 'none', background: '#EBF3FF' }}>
              <div className="bold small" style={{ color: 'var(--primary-dark)' }}>대행자 전용 로그인</div>
              <div className="small muted">로그인하면 요청 목록과 수행 화면으로 이동합니다.</div>
            </div>
          )}
          {isAdmin && (
            <div className="card" style={{ padding: '12px 14px', boxShadow: 'none', background: '#FFF3E0' }}>
              <div className="bold small" style={{ color: '#E65100' }}>관리자 전용 영역</div>
              <div className="small muted">관리자 계정으로만 접근 가능합니다.{demo ? ' (시연 모드: 비밀번호는 아무 값)' : ''}</div>
            </div>
          )}
          {signingUp && (
            <label className="field">
              <span className="label">이름 (다른 사용자에게 표시)</span>
              <input className="input" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="예: 홍길동" maxLength={20} />
            </label>
          )}
          <label className="field">
            <span className="label">{isAdmin ? '관리자 ID' : signingUp ? '아이디 (이메일 권장)' : '이메일'}</span>
            <input className={`input${error ? ' err' : ''}`} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="이메일 주소를 입력하세요" autoComplete="username" />
          </label>
          <label className="field">
            <span className="label">비밀번호{signingUp ? ' (6자 이상)' : ''}</span>
            <input className={`input${error ? ' err' : ''}`} type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="비밀번호를 입력하세요" autoComplete={signingUp ? 'new-password' : 'current-password'} />
          </label>
          {signingUp && (
            <label className="field">
              <span className="label">비밀번호 확인</span>
              <input className="input" type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} placeholder="비밀번호를 한 번 더 입력하세요" autoComplete="new-password" />
            </label>
          )}
          {signingUp && signupMode === 'invite' && (
            <label className="field">
              <span className="label">초대 코드</span>
              <input className="input" value={invite} onChange={(e) => setInvite(e.target.value)} placeholder="안내받은 초대 코드를 입력하세요" />
            </label>
          )}
          {error && <div className="error">{error}</div>}
          <button className={`btn btn-lg btn-block ${isAdmin ? 'btn-dark' : 'btn-primary'}`} type="submit" disabled={busy}>
            {busy ? '처리 중…' : signingUp ? '가입하고 시작하기' : role === 'CUSTOMER' ? '로그인' : role === 'AGENT' ? '대행자로 로그인' : '관리자 로그인'}
          </button>
          {role === 'CUSTOMER' && !signingUp && (
            <button type="button" className="btn btn-lg btn-block btn-kakao" onClick={mockOnly('카카오 로그인')}>
              카카오로 계속하기 <span className="mock">Mock</span>
            </button>
          )}
          {!isAdmin && (
            <p className="muted" style={{ textAlign: 'center', fontSize: 14 }}>
              {signingUp ? (
                <>
                  이미 계정이 있으신가요?{' '}
                  <button type="button" className="nav-link blue bold" onClick={() => setView('login')}>로그인</button>
                </>
              ) : (
                <>
                  계정이 없으신가요?{' '}
                  <button type="button" className="nav-link blue bold" onClick={openSignup}>
                    {role === 'AGENT' ? '대행자 신청' : '회원가입'}
                  </button>
                </>
              )}
            </p>
          )}
          {admin && (
            <button type="button" className="nav-link small" style={{ textAlign: 'center' }} onClick={() => nav('/login')}>
              ← 고객·대행자 로그인으로
            </button>
          )}
          {!admin && <div className="xs muted-2" style={{ textAlign: 'center', lineHeight: 1.6 }}>
            {!server
              ? '간이 로그인 (서버 없음 · Mock) — 역할 탭을 고르면 데모 계정이 자동 입력됩니다'
              : demoMode
                ? '시연 모드 — 데모 계정은 아무 비밀번호로 로그인됩니다 (역할 탭을 고르면 자동 입력)'
                : '비밀번호는 안전하게 암호화되어 저장됩니다'}
          </div>}
        </form>
      </section>
      <ScreenTag ui="UI-01" fr="FR-01" />
    </div>
  );
}
