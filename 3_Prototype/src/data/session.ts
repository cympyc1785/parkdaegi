import { useSyncExternalStore } from 'react';
import type { Role, User } from '../domain/types';
import { apiFetch, connect, disconnect, getConfig, getDB, getMode, setUnauthorizedHandler } from './store';

// 로그인 세션 (FR-01)
//  - server 모드: 서버가 비밀번호 확인 후 토큰 발급. 이후 모든 요청에 토큰 첨부 → 서버가 '누구'인지 판단
//      · 시연 모드: 탭별 세션(sessionStorage) — 한 브라우저에서 고객 탭·대행자 탭 동시 시연
//      · 사용자 테스트 모드: 브라우저에 유지(localStorage) — 참가자가 앱을 닫았다 열어도 로그인 유지
//  - local 모드: 서버 없음. 이메일 + 아무 비밀번호 (간이 Mock 로그인), 탭별 세션
const KEY = 'parkdaegi:session';
const listeners = new Set<() => void>();
let userId: string | null = null;

const emit = () => listeners.forEach((l) => l());

export class LoginError extends Error {}

interface Saved {
  userId: string;
  token?: string;
}

const storage = (): Storage => (getMode() === 'server' && !getConfig().demoMode ? localStorage : sessionStorage);

function readSaved(): Saved | null {
  try {
    const raw = storage().getItem(KEY);
    if (!raw) return null;
    // v0.1 은 userId 문자열만 저장
    return raw.startsWith('{') ? (JSON.parse(raw) as Saved) : { userId: raw };
  } catch {
    return null;
  }
}

function save(s: Saved | null) {
  try {
    if (s) storage().setItem(KEY, JSON.stringify(s));
    else storage().removeItem(KEY);
  } catch {
    /* noop */
  }
  userId = s?.userId ?? null;
  emit();
}

setUnauthorizedHandler(() => save(null)); // 세션 만료·이용 정지 → 로그인 화면으로

/** 앱 시작 시 저장된 로그인 복원 (initStore 다음에 호출) */
export async function restoreSession() {
  const saved = readSaved();
  if (!saved) return;
  if (getMode() === 'local') {
    userId = saved.userId;
    return;
  }
  try {
    if (saved.token && (await connect(saved.token))) userId = saved.userId;
    else save(null);
  } catch {
    save(null); // 서버 연결 실패 → 다시 로그인
  }
}

async function postAuth(path: string, body: unknown): Promise<{ token: string; userId: string }> {
  let res: Response;
  try {
    res = await apiFetch(path, { method: 'POST', body: JSON.stringify(body) });
  } catch {
    throw new LoginError('서버에 연결할 수 없습니다. 네트워크를 확인하세요.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new LoginError(data.error ?? `로그인 실패 (${res.status})`);
  return data;
}

async function startSession(r: { token: string; userId: string }): Promise<User> {
  if (!(await connect(r.token))) throw new LoginError('세션을 시작하지 못했습니다. 다시 시도하세요.');
  save({ userId: r.userId, token: r.token });
  const user = getDB().users.find((u) => u.user_id === r.userId);
  if (!user) throw new LoginError('계정 정보를 불러오지 못했습니다.');
  return user;
}

export async function login(loginId: string, password: string, role: Role): Promise<User> {
  if (!loginId.trim() || !password) throw new LoginError('아이디와 비밀번호를 입력하세요.');
  if (getMode() === 'server') return startSession(await postAuth('auth/login', { loginId, password, role }));

  // local 모드: 간이 Mock 로그인 (인증 방식 미확정 → 이메일 + 아무 비밀번호)
  const user = getDB().users.find((u) => u.contact === loginId.trim().toLowerCase());
  if (!user) throw new LoginError('등록되지 않은 계정입니다. (데모 계정은 화면 하단 참고)');
  if (user.role !== role) throw new LoginError('선택한 역할과 계정 유형이 다릅니다.');
  if (user.status === 'SUSPENDED') throw new LoginError('이용이 정지된 계정입니다. 관리자에게 문의하세요.');
  save({ userId: user.user_id });
  return user;
}

export interface SignupInput {
  role: 'CUSTOMER' | 'AGENT';
  nickname: string;
  loginId: string;
  password: string;
  inviteCode?: string;
}

/** 회원가입 후 바로 로그인 (server 모드 전용) */
export async function signup(input: SignupInput): Promise<User> {
  if (getMode() !== 'server') throw new LoginError('서버 모드에서만 가입할 수 있습니다.');
  return startSession(await postAuth('auth/signup', input));
}

export function logout() {
  if (getMode() === 'server' && readSaved()?.token) {
    void apiFetch('auth/logout', { method: 'POST' }).catch(() => {});
  }
  if (getMode() === 'server') disconnect();
  save(null);
}

export function useSessionUserId() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => userId,
  );
}

export const HOME_BY_ROLE: Record<Role, string> = {
  CUSTOMER: '/c',
  AGENT: '/a',
  ADMIN: '/admin',
};
