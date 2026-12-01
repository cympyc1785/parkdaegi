import { useSyncExternalStore } from 'react';
import type { Role } from '../domain/types';
import { getDB } from './store';

// 로그인 세션은 탭별(sessionStorage) — 한 브라우저에서 고객 탭·대행자 탭을 동시에 띄워 시연하기 위함.
const KEY = 'parkdaegi:session';
const listeners = new Set<() => void>();

function read(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}
let userId: string | null = read();

const emit = () => listeners.forEach((l) => l());

export class LoginError extends Error {}

/** 간이 로그인 (FR-01: 인증 방식 미확정 → 이메일 + 아무 비밀번호, Mock) */
export function login(email: string, password: string, role: Role) {
  const user = getDB().users.find((u) => u.contact === email.trim().toLowerCase());
  if (!email.trim() || !password) throw new LoginError('이메일과 비밀번호를 입력하세요.');
  if (!user) throw new LoginError('등록되지 않은 계정입니다. (데모 계정은 화면 하단 참고)');
  if (user.role !== role) throw new LoginError('선택한 역할과 계정 유형이 다릅니다.');
  if (user.status === 'SUSPENDED') throw new LoginError('이용이 정지된 계정입니다. 관리자에게 문의하세요.');
  userId = user.user_id;
  try {
    sessionStorage.setItem(KEY, userId);
  } catch {
    /* noop */
  }
  emit();
  return user;
}

export function logout() {
  userId = null;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* noop */
  }
  emit();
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
