import { useSyncExternalStore } from 'react';
import { runAction, type ActionArgs, type ActionName, type ActionResult } from '../domain/registry';
import type { DB } from '../domain/types';
import { toast } from '../lib/toast';
import { DB_VERSION, createSeed } from './seed';

// 데이터 저장소. 두 가지 모드:
//  - server : Backend API(server/app.ts)가 DB 원본을 가짐. 로그인한 사용자만 데이터를 받고,
//             변경은 SSE(/api/events)로 실시간 반영 (LR-01). 사용자 테스트용.
//  - local  : 서버가 없을 때(정적 호스팅 등) localStorage = Mock 백엔드. 같은 브라우저의 탭끼리만 동기화.
// 화면 코드는 모드와 무관하게 useDB() / commit() 만 사용한다. 로그인은 session.ts 담당.

export type StoreMode = 'server' | 'local';
export interface ServerConfig {
  demoMode: boolean;
  signup: 'open' | 'invite' | 'closed';
}

const KEY = 'parkdaegi:db';
const listeners = new Set<() => void>();
let mode: StoreMode = 'local';
let config: ServerConfig = { demoMode: true, signup: 'closed' };
let db: DB = emptyDB();
let rev = 0;
let clockOffset = 0; // 서버 시각 - 내 PC 시각 (타이머·알림 기준을 서버 시각에 맞춤)
let connected = true;
let token: string | null = null;
let events: EventSource | null = null;
let onUnauthorized: () => void = () => {};

const emit = () => listeners.forEach((l) => l());

// 'api/...' 상대 경로 → 하위 경로에 배포해도 동작 (vite base './')
export const apiUrl = (p: string) => new URL(`api/${p}`, location.href.split('#')[0]).toString();

export const getMode = () => mode;
export const getConfig = () => config;
export const getDB = () => db;
/** 서버 기준 현재 시각 (local 모드는 내 PC 시각) */
export const serverNow = () => Date.now() + clockOffset;

export function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useDB(): DB {
  return useSyncExternalStore(subscribe, getDB);
}

export function useConnection() {
  return useSyncExternalStore(subscribe, () => (mode === 'server' && token ? connected : true));
}

/** 세션 만료·정지 등으로 401 을 받으면 호출 (session.ts 가 등록) */
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn;
}

function emptyDB(): DB {
  return { version: DB_VERSION, users: [], stores: [], requests: [], matches: [], statusLogs: [], payments: [], reviews: [], reports: [], notices: [], posts: [] };
}

/** API 호출 (로그인 토큰 자동 첨부). 401 이면 로그아웃 처리 */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(apiUrl(path), { ...init, headers, cache: 'no-store' });
  if (res.status === 401 && token) {
    disconnect();
    onUnauthorized();
  }
  return res;
}

// ───────── 초기화 · 연결 ─────────

/** 앱 시작 시 1회. 서버가 응답하면 server 모드, 아니면 local 모드 */
export async function initStore(): Promise<StoreMode> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(apiUrl('config'), { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('application/json')) throw new Error('no api');
    config = await res.json();
    mode = 'server';
  } catch {
    mode = 'local';
    db = loadLocal();
    window.addEventListener('storage', onStorage);
    // 모바일 브라우저는 뒤에 있는 탭을 멈춰 storage 이벤트를 놓칠 수 있음 → 다시 보일 때 최신 데이터로 맞춤
    document.addEventListener('visibilitychange', resyncLocal);
    window.addEventListener('pageshow', resyncLocal);
  }
  return mode;
}

/** 로그인 후: 토큰으로 데이터 받기 + 실시간 연결. 토큰이 유효하지 않으면 false */
export async function connect(t: string): Promise<boolean> {
  token = t;
  const res = await apiFetch('db');
  if (!res.ok) {
    token = null;
    return false;
  }
  applySnapshot(await res.json(), true);
  openEvents();
  return true;
}

/** 로그아웃: 연결 종료, 데이터 비움 */
export function disconnect() {
  token = null;
  events?.close();
  events = null;
  db = emptyDB();
  rev = 0;
  connected = true;
  emit();
}

interface Snapshot {
  rev: number;
  serverNow: number;
  db: DB | null;
}

function applySnapshot(s: Snapshot, force = false) {
  if (!s?.db) return;
  if (!force && s.rev <= rev) return; // 늦게 도착한 옛 상태는 무시
  rev = s.rev;
  clockOffset = s.serverNow - Date.now();
  db = s.db;
  emit();
}

function openEvents() {
  events?.close();
  const es = new EventSource(apiUrl(`events?token=${encodeURIComponent(token ?? '')}`));
  events = es;
  let fresh = true; // (재)연결 직후 첫 상태는 무조건 반영 (서버 재시작 대비)
  es.onopen = () => {
    fresh = true;
  };
  es.addEventListener('db', (e) => {
    applySnapshot(JSON.parse((e as MessageEvent).data), fresh);
    fresh = false;
    if (!connected) {
      connected = true;
      emit();
    }
  });
  es.onerror = () => {
    if (events !== es) return;
    if (connected) {
      connected = false;
      emit();
    }
    // 네트워크 오류는 브라우저가 자동 재연결. 서버가 거부(401 등)해서 닫힌 경우만 직접 처리
    if (es.readyState === EventSource.CLOSED) {
      setTimeout(async () => {
        if (events !== es) return;
        try {
          const res = await apiFetch('auth/me'); // 401 이면 apiFetch 가 로그아웃 처리
          if (res.ok && events === es) openEvents();
        } catch {
          if (events === es) setTimeout(() => events === es && openEvents(), 3000);
        }
      }, 1000);
    }
  };
}

// ───────── 변경 ─────────

/**
 * 유스케이스 실행. 예: commit('acceptRequest', requestId, agentId)
 * 1) 내 화면에서 먼저 실행 → 규칙 위반이면 즉시 예외(에러 토스트), 성공이면 바로 화면 반영
 * 2) server 모드면 서버에 같은 동작을 보내 확정. 서버가 거부하면(예: 다른 대행자가 먼저 수락) 서버 상태로 되돌리고 알림
 */
export function commit<K extends ActionName>(name: K, ...args: ActionArgs<K>): ActionResult<K> {
  return start(name, args).local;
}

/**
 * commit 과 같지만 서버 확정 결과를 기다린다 (서버가 번호를 정하는 요청 생성 등).
 * 규칙 위반은 즉시 예외, 서버 거부·연결 실패는 null (에러 토스트는 이미 표시됨).
 */
export async function commitConfirmed<K extends ActionName>(name: K, ...args: ActionArgs<K>): Promise<ActionResult<K> | null> {
  const { local, server } = start(name, args);
  return server ? server : local;
}

function start<K extends ActionName>(name: K, args: ActionArgs<K>) {
  const draft = structuredClone(db);
  const local = runAction(draft, name, args, serverNow());
  if (mode === 'local') {
    db = draft;
    saveLocal(db);
    emit();
    return { local, server: null };
  }
  draft.notices = db.notices; // 알림은 서버가 확정한 것만 표시 (중복 토스트 방지)
  db = draft;
  emit();
  return { local, server: sendAction<ActionResult<K>>(name, args) };
}

async function sendAction<R>(name: string, args: unknown[]): Promise<R | null> {
  try {
    const res = await apiFetch(`actions/${name}`, { method: 'POST', body: JSON.stringify({ args }) });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      applySnapshot(body);
      return body.result as R;
    }
    applySnapshot(body, true);
    toast(body.error ?? `서버 오류 (${res.status})`, 'error');
  } catch {
    toast('서버에 연결할 수 없어 반영되지 않았습니다. 네트워크를 확인하세요.', 'error');
    void resync();
  }
  return null;
}

async function resync() {
  try {
    const res = await apiFetch('db');
    if (res.ok) applySnapshot(await res.json(), true);
  } catch {
    /* 재연결 시 SSE 가 최신 상태를 보내줌 */
  }
}

/** 데이터 초기화. server 모드에서는 모든 사용자에게 적용된다 */
export async function resetDB(): Promise<void> {
  if (mode === 'local') {
    db = createSeed();
    saveLocal(db);
    emit();
    return;
  }
  const res = await apiFetch('reset', { method: 'POST' });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `서버 오류 (${res.status})`);
  applySnapshot(body, true);
}

// ───────── local 모드 (localStorage) ─────────

function loadLocal(): DB {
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
  saveLocal(seeded);
  return seeded;
}

function saveLocal(next: DB) {
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* 저장 불가(시크릿 모드 등) → 메모리로만 동작 */
  }
}

function resyncLocal() {
  if (mode !== 'local' || document.visibilityState === 'hidden') return;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw && raw !== JSON.stringify(db)) {
      db = loadLocal();
      emit();
    }
  } catch {
    /* noop */
  }
}

function onStorage(e: StorageEvent) {
  if (e.key !== KEY) return;
  db = e.newValue === null ? loadLocal() : (JSON.parse(e.newValue) as DB);
  emit();
}
