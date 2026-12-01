import { useSyncExternalStore } from 'react';

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error';
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function toast(text: string, kind: Toast['kind'] = 'info') {
  const t = { id: nextId++, text, kind };
  toasts = [...toasts, t].slice(-4);
  emit();
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    emit();
  }, kind === 'error' ? 4500 : 3500);
}

/** 도메인 액션 실행 + 실패 시 에러 토스트. 성공 여부 반환. */
export function run(fn: () => void, success?: string): boolean {
  try {
    fn();
    if (success) toast(success);
    return true;
  } catch (e) {
    toast(e instanceof Error ? e.message : String(e), 'error');
    return false;
  }
}

export function useToasts() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
  );
}

/** Mock 기능 클릭 시 안내 */
export const mockOnly = (what: string) => () => toast(`${what}은(는) Prototype에서 Mock 처리된 기능입니다.`);
