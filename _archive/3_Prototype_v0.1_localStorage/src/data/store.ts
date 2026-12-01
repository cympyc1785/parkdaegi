import { useSyncExternalStore } from 'react';
import type { DB } from '../domain/types';
import { DB_VERSION, createSeed } from './seed';

// localStorage = Mock 백엔드 (PR-06). 같은 브라우저의 다른 탭과 storage 이벤트로 동기화한다 (LR-01).

const KEY = 'parkdaegi:db';
const listeners = new Set<() => void>();
let db: DB = load();

function load(): DB {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      if (parsed.version === DB_VERSION) return parsed;
    }
  } catch {
    /* 손상된 데이터 → 초기화 */
  }
  const seeded = createSeed();
  save(seeded);
  return seeded;
}

function save(next: DB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* 저장 불가(시크릿 모드 등) → 메모리로만 동작 */
  }
}

const emit = () => listeners.forEach((l) => l());

window.addEventListener('storage', (e) => {
  if (e.key !== KEY) return;
  if (e.newValue === null) db = load();
  else db = JSON.parse(e.newValue) as DB;
  emit();
});

export const getDB = () => db;

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** 복사본에 변경을 적용하고 저장. 예외 발생 시 아무것도 저장하지 않는다. */
export function commit<T>(mutate: (draft: DB, now: number) => T): T {
  const draft = structuredClone(db);
  const result = mutate(draft, Date.now());
  db = draft;
  save(db);
  emit();
  return result;
}

export function resetDB() {
  db = createSeed();
  save(db);
  emit();
}

export function useDB(): DB {
  return useSyncExternalStore(subscribe, getDB);
}
