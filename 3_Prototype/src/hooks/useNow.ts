import { useEffect, useState } from 'react';
import { serverNow } from '../data/store';

/** 1초마다 갱신되는 현재 시각 (타이머 표시용, 서버 시각 기준) */
export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    const t = setInterval(() => setNow(serverNow()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}
