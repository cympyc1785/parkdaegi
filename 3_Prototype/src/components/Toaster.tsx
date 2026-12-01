import { useEffect } from 'react';
import { useSessionUserId } from '../data/session';
import { serverNow, useDB } from '../data/store';
import { toast, useToasts } from '../lib/toast';

const SEEN_KEY = 'parkdaegi:seen';

// 알림 시각은 서버 기준이므로 '본 시점'도 서버 시각으로 기록 (기기마다 시계가 달라도 누락·중복 없음)
function readSeen(): number {
  try {
    const v = sessionStorage.getItem(SEEN_KEY);
    if (v) return Number(v);
    const now = serverNow();
    sessionStorage.setItem(SEEN_KEY, String(now));
    return now;
  } catch {
    return serverNow();
  }
}

/** 알림 Mock (FR-09 / IR-08): 푸시 대신 내 계정 앞으로 쌓인 알림을 토스트로 표시 */
export function Toaster() {
  const toasts = useToasts();
  const db = useDB();
  const userId = useSessionUserId();

  useEffect(() => {
    if (!userId) return;
    const seen = readSeen();
    const fresh = db.notices.filter((n) => n.user_id === userId && n.at > seen);
    if (!fresh.length) return;
    fresh.forEach((n) => toast(`🔔 ${n.text}`));
    try {
      sessionStorage.setItem(SEEN_KEY, String(Math.max(...fresh.map((n) => n.at))));
    } catch {
      /* noop */
    }
  }, [db.notices, userId]);

  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast${t.kind === 'error' ? ' err' : ''}`}>
          {t.kind === 'error' ? '⚠' : null}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
}
