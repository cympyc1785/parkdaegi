// 인증 (FR-01): 비밀번호 해시·세션 토큰. SQLite 의 credentials · sessions 테이블에 저장
// (사용자에게 전송되는 공유 데이터와 분리).
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Storage } from './storage';

const SESSION_MS = 14 * 86_400_000; // 14일 (사용자 테스트 기간 동안 재로그인 최소화)

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: scryptSync(password, salt, 64).toString('hex') };
}

export function verifyPassword(password: string, c: { salt: string; hash: string }): boolean {
  const a = scryptSync(password, c.salt, 64);
  const b = Buffer.from(c.hash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}

export function createAuthStore(storage: Storage) {
  const s = storage.auth;
  return {
    hasPassword: (userId: string) => Boolean(s.getCredential(userId)),
    checkPassword: (userId: string, password: string) => {
      const c = s.getCredential(userId);
      return c ? verifyPassword(password, c) : false;
    },
    /** 사용자 행이 먼저 저장되어 있어야 함 (외래 키) */
    setPassword(userId: string, password: string) {
      const { salt, hash } = hashPassword(password);
      s.setCredential(userId, salt, hash);
    },
    createSession(userId: string): string {
      s.pruneSessions(Date.now());
      const token = randomBytes(32).toString('hex');
      s.addSession(token, userId, Date.now() + SESSION_MS);
      return token;
    },
    resolve(token: string | null | undefined): string | null {
      if (!token) return null;
      const row = s.getSession(token);
      if (!row) return null;
      if (row.expires < Date.now()) {
        s.deleteSession(token);
        return null;
      }
      return row.user_id;
    },
    destroySession: (token: string) => void s.deleteSession(token),
    /** 데이터 초기화 시: 시드에 없는 사용자(가입자)의 비밀번호·세션 삭제. 시드 계정 세션은 유지 */
    resetTo: (userIds: Set<string>) => s.keepOnly([...userIds]),
  };
}

export type AuthStore = ReturnType<typeof createAuthStore>;

/** 로그인 실패 제한: IP당 10분에 10회 */
export function createRateLimiter(max = 10, windowMs = 10 * 60_000) {
  const hits = new Map<string, number[]>();
  return {
    blocked(key: string) {
      const now = Date.now();
      const list = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      hits.set(key, list);
      return list.length >= max;
    },
    fail(key: string) {
      hits.set(key, [...(hits.get(key) ?? []), Date.now()]);
    },
    clear(key: string) {
      hits.delete(key);
    },
  };
}
