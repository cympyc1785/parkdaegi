// SQLite 저장소 (Node 내장 node:sqlite — 별도 설치·DB 서버 불필요). SSAD 3.2 ERD 를 테이블로 구현.
// - 업무 규칙(src/domain)은 메모리의 DB 객체를 다루고, 여기서는 '바뀐 행만' 트랜잭션으로 저장한다.
// - 저장이 실패하면 트랜잭션 전체가 취소된다 (메모리와 디스크가 어긋나지 않음).
// - 비밀번호 해시·세션도 같은 DB (credentials, sessions 테이블).
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { DatabaseSync as DatabaseSyncType } from 'node:sqlite';
import type { DB } from '../src/domain/types';

// node:sqlite 는 Vite 5·Vitest 의 내장 모듈 목록에 없어 import 하면 번들러가 찾으려다 실패한다
// → 실행 시점에 Node 에서 직접 가져온다 (Node 22.13+)
const { DatabaseSync } = process.getBuiltinModule('node:sqlite') as typeof import('node:sqlite');
type DatabaseSync = DatabaseSyncType;

// v2 (SSRD v0.5): 매장 정책 4단계·권역·제휴, 현장 증빙·지정 대행자, 신고 종류, 커뮤니티(posts)
export const SCHEMA_VERSION = 2;

type Kind = 'text' | 'int' | 'real' | 'bool' | 'json';
interface TableSpec {
  table: keyof Omit<DB, 'version'>;
  name: string;
  key: string;
  cols: [column: string, field: string, kind: Kind][];
}

// 부모 → 자식 순서 (삭제는 역순, 추가·수정은 정순 → 외래 키 위반 없음)
export const TABLES: TableSpec[] = [
  {
    table: 'users', name: 'users', key: 'user_id',
    cols: [['user_id', 'user_id', 'text'], ['role', 'role', 'text'], ['nickname', 'nickname', 'text'], ['contact', 'contact', 'text'], ['status', 'status', 'text'], ['agent_profile', 'agentProfile', 'json']],
  },
  {
    table: 'stores', name: 'stores', key: 'store_id',
    cols: [
      ['store_id', 'store_id', 'text'], ['name', 'name', 'text'], ['address', 'address', 'text'], ['district', 'district', 'text'], ['category', 'category', 'text'],
      ['queue_policy', 'queue_policy', 'text'], ['rating', 'rating', 'real'], ['review_count', 'reviewCount', 'int'], ['wait_minutes', 'waitMinutes', 'int'],
      ['queue_count', 'queueCount', 'int'], ['hourly_wait', 'hourlyWait', 'json'], ['phone', 'phone', 'text'], ['hours', 'hours', 'text'], ['gradient', 'gradient', 'text'], ['badge', 'badge', 'text'],
      ['policy_note', 'policy_note', 'text'], ['policy_source', 'policy_source', 'text'], ['policy_checked_at', 'policy_checked_at', 'text'], ['partner', 'partner', 'bool'], ['area', 'area', 'text'],
    ],
  },
  {
    table: 'requests', name: 'queue_requests', key: 'request_id',
    cols: [
      ['request_id', 'request_id', 'text'], ['no', 'no', 'int'], ['customer_id', 'customer_id', 'text'], ['store_id', 'store_id', 'text'],
      ['desired_date', 'desired_date', 'text'], ['desired_time', 'desired_time', 'text'], ['max_hours', 'max_hours', 'int'], ['party_size', 'party_size', 'int'],
      ['memo', 'memo', 'text'], ['payment_method', 'payment_method', 'text'], ['reward', 'reward', 'int'], ['fee', 'fee', 'int'], ['total', 'total', 'int'],
      ['status', 'status', 'text'], ['created_at', 'created_at', 'int'], ['queue_start_no', 'queue_start_no', 'int'], ['queue_no', 'queue_no', 'int'], ['eta_at', 'eta_at', 'int'],
      ['agent_confirmed', 'agent_confirmed', 'bool'], ['customer_confirmed', 'customer_confirmed', 'bool'], ['dispute_resolution', 'dispute_resolution', 'text'],
      ['arrival_proof', 'arrival_proof', 'bool'], ['preferred_agent_id', 'preferred_agent_id', 'text'],
    ],
  },
  {
    table: 'matches', name: 'matches', key: 'match_id',
    cols: [['match_id', 'match_id', 'text'], ['request_id', 'request_id', 'text'], ['agent_id', 'agent_id', 'text'], ['accepted_at', 'accepted_at', 'int']],
  },
  {
    table: 'statusLogs', name: 'status_logs', key: 'log_id',
    cols: [['log_id', 'log_id', 'text'], ['request_id', 'request_id', 'text'], ['status', 'status', 'text'], ['timestamp', 'timestamp', 'int'], ['note', 'note', 'text'], ['actor', 'actor', 'text']],
  },
  {
    table: 'payments', name: 'payments', key: 'payment_id',
    cols: [['payment_id', 'payment_id', 'text'], ['request_id', 'request_id', 'text'], ['amount', 'amount', 'int'], ['payment_status', 'payment_status', 'text'], ['settled', 'settled', 'bool'], ['history', 'history', 'json']],
  },
  {
    table: 'reviews', name: 'reviews', key: 'review_id',
    cols: [['review_id', 'review_id', 'text'], ['author_id', 'author_id', 'text'], ['target_id', 'target_id', 'text'], ['request_id', 'request_id', 'text'], ['rating', 'rating', 'int'], ['tags', 'tags', 'json'], ['created_at', 'created_at', 'int']],
  },
  {
    table: 'reports', name: 'reports', key: 'report_id',
    cols: [['report_id', 'report_id', 'text'], ['author_id', 'author_id', 'text'], ['target_id', 'target_id', 'text'], ['request_id', 'request_id', 'text'], ['reason', 'reason', 'text'], ['created_at', 'created_at', 'int'], ['kind', 'kind', 'text'], ['resolved', 'resolved', 'bool']],
  },
  {
    table: 'notices', name: 'notices', key: 'id',
    cols: [['id', 'id', 'text'], ['user_id', 'user_id', 'text'], ['text', 'text', 'text'], ['request_id', 'request_id', 'text'], ['at', 'at', 'int']],
  },
  {
    table: 'posts', name: 'posts', key: 'post_id',
    cols: [['post_id', 'post_id', 'text'], ['author_id', 'author_id', 'text'], ['kind', 'kind', 'text'], ['store_id', 'store_id', 'text'], ['text', 'text', 'text'], ['likes', 'likes', 'json'], ['created_at', 'created_at', 'int']],
  },
];

const DDL = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY, role TEXT NOT NULL CHECK (role IN ('CUSTOMER','AGENT','ADMIN')),
  nickname TEXT NOT NULL, contact TEXT NOT NULL UNIQUE COLLATE NOCASE,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE','SUSPENDED')), agent_profile TEXT
);
CREATE TABLE IF NOT EXISTS stores (
  store_id TEXT PRIMARY KEY, name TEXT NOT NULL, address TEXT NOT NULL, district TEXT NOT NULL, category TEXT NOT NULL,
  queue_policy TEXT NOT NULL CHECK (queue_policy IN ('ALLOWED','CONDITIONAL','NOT_ALLOWED','UNVERIFIED')), rating REAL, review_count INTEGER,
  wait_minutes INTEGER, queue_count INTEGER, hourly_wait TEXT, phone TEXT, hours TEXT, gradient TEXT, badge TEXT,
  policy_note TEXT, policy_source TEXT CHECK (policy_source IN ('PARTNER','STORE_CONFIRMED','USER_REPORT')), policy_checked_at TEXT,
  partner INTEGER, area TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS queue_requests (
  request_id TEXT PRIMARY KEY, no INTEGER NOT NULL UNIQUE,
  customer_id TEXT NOT NULL REFERENCES users(user_id), store_id TEXT NOT NULL REFERENCES stores(store_id),
  desired_date TEXT NOT NULL, desired_time TEXT NOT NULL, max_hours INTEGER NOT NULL, party_size INTEGER NOT NULL, memo TEXT NOT NULL,
  payment_method TEXT NOT NULL, reward INTEGER NOT NULL, fee INTEGER NOT NULL, total INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('REQUESTED','MATCHED','WAITING','READY','COMPLETED','CANCELLED','FAILED','DISPUTED')),
  created_at INTEGER NOT NULL, queue_start_no INTEGER, queue_no INTEGER, eta_at INTEGER,
  agent_confirmed INTEGER, customer_confirmed INTEGER, dispute_resolution TEXT,
  arrival_proof INTEGER, preferred_agent_id TEXT REFERENCES users(user_id)
);
CREATE TABLE IF NOT EXISTS matches (
  match_id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL UNIQUE REFERENCES queue_requests(request_id), -- 요청당 대행자 1명 (LR-03)
  agent_id TEXT NOT NULL REFERENCES users(user_id), accepted_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS status_logs (
  log_id TEXT PRIMARY KEY, request_id TEXT NOT NULL REFERENCES queue_requests(request_id),
  status TEXT NOT NULL, timestamp INTEGER NOT NULL, note TEXT NOT NULL, actor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS payments (
  payment_id TEXT PRIMARY KEY, request_id TEXT NOT NULL UNIQUE REFERENCES queue_requests(request_id),
  amount INTEGER NOT NULL, payment_status TEXT NOT NULL CHECK (payment_status IN ('AUTHORIZED','CONFIRMED','REFUNDED','ON_HOLD')),
  settled INTEGER NOT NULL, history TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reviews (
  review_id TEXT PRIMARY KEY, author_id TEXT NOT NULL REFERENCES users(user_id), target_id TEXT NOT NULL REFERENCES users(user_id),
  request_id TEXT NOT NULL UNIQUE REFERENCES queue_requests(request_id), rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  tags TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  report_id TEXT PRIMARY KEY, author_id TEXT NOT NULL REFERENCES users(user_id), target_id TEXT NOT NULL REFERENCES users(user_id),
  request_id TEXT NOT NULL REFERENCES queue_requests(request_id), reason TEXT NOT NULL, created_at INTEGER NOT NULL,
  kind TEXT CHECK (kind IN ('PAYMENT_DISPUTE','SITE_ISSUE')), resolved INTEGER
);
CREATE TABLE IF NOT EXISTS posts (
  post_id TEXT PRIMARY KEY, author_id TEXT NOT NULL REFERENCES users(user_id),
  kind TEXT NOT NULL CHECK (kind IN ('REVIEW','BRAG','TIP')), store_id TEXT REFERENCES stores(store_id),
  text TEXT NOT NULL, likes TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS notices (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(user_id), text TEXT NOT NULL,
  request_id TEXT REFERENCES queue_requests(request_id), at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS credentials (
  user_id TEXT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE, salt TEXT NOT NULL, hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_requests_status ON queue_requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_customer ON queue_requests(customer_id);
CREATE INDEX IF NOT EXISTS idx_logs_request ON status_logs(request_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_notices_user ON notices(user_id, at);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
`;

type Row = Record<string, string | number | null>;

function toRow(spec: TableSpec, entity: Record<string, unknown>): Row {
  const row: Row = {};
  for (const [col, field, kind] of spec.cols) {
    const v = entity[field];
    if (v === undefined || v === null) row[col] = null;
    else if (kind === 'json') row[col] = JSON.stringify(v);
    else if (kind === 'bool') row[col] = v ? 1 : 0;
    else row[col] = v as string | number;
  }
  return row;
}

function fromRow(spec: TableSpec, row: Row): Record<string, unknown> {
  const e: Record<string, unknown> = {};
  for (const [col, field, kind] of spec.cols) {
    const v = row[col];
    if (v === null || v === undefined) continue; // 선택 항목은 비워 둠 (원래 객체와 동일)
    if (kind === 'json') e[field] = JSON.parse(String(v));
    else if (kind === 'bool') e[field] = v === 1;
    else if (kind === 'int' || kind === 'real') e[field] = Number(v);
    else e[field] = v;
  }
  return e;
}

export function openStorage(file: string) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const sql = new DatabaseSync(file);
  sql.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
  // 스키마 버전이 바뀌면(열 추가 등) 테이블을 다시 만든다 — 시연·사용자 테스트용 DB 라 초기 데이터로 다시 시작
  const hasMeta = sql.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'meta'").get();
  const oldSchema = hasMeta ? (sql.prepare("SELECT value FROM meta WHERE key = 'schema_version'").get() as { value: string } | undefined)?.value : undefined;
  if (oldSchema && Number(oldSchema) !== SCHEMA_VERSION) {
    console.warn(`[storage] 스키마 버전 변경 (${oldSchema} → ${SCHEMA_VERSION}) — 테이블을 새로 만들고 초기 데이터로 시작합니다`);
    sql.exec('PRAGMA foreign_keys = OFF;');
    for (const name of ['sessions', 'credentials', ...TABLES.map((t) => t.name).reverse(), 'meta']) sql.exec(`DROP TABLE IF EXISTS ${name}`);
    sql.exec('PRAGMA foreign_keys = ON;');
  }
  sql.exec(DDL);

  // 마지막으로 저장한 행 (변경 감지용): 테이블 → (키 → 행 JSON)
  const saved = new Map<string, Map<string, string>>();
  const stmts = new Map<string, { upsert: ReturnType<DatabaseSync['prepare']>; del: ReturnType<DatabaseSync['prepare']> }>();
  for (const spec of TABLES) {
    const cols = spec.cols.map((c) => c[0]);
    const updates = cols.filter((c) => c !== spec.key).map((c) => `${c} = excluded.${c}`).join(', ');
    stmts.set(spec.name, {
      upsert: sql.prepare(`INSERT INTO ${spec.name} (${cols.join(', ')}) VALUES (${cols.map((c) => `:${c}`).join(', ')}) ON CONFLICT(${spec.key}) DO UPDATE SET ${updates}`),
      del: sql.prepare(`DELETE FROM ${spec.name} WHERE ${spec.key} = ?`),
    });
  }

  function transaction<T>(fn: () => T): T {
    sql.exec('BEGIN IMMEDIATE');
    try {
      const r = fn();
      sql.exec('COMMIT');
      return r;
    } catch (e) {
      sql.exec('ROLLBACK');
      throw e;
    }
  }

  const getMeta = (k: string) => (sql.prepare('SELECT value FROM meta WHERE key = ?').get(k) as { value: string } | undefined)?.value;
  const setMeta = (k: string, v: string) => sql.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, v);

  /** DB 전체를 읽어 메모리 객체로. 비어 있으면 null */
  function loadDB(): DB | null {
    const version = getMeta('db_version');
    if (!version) return null;
    const db = { version: Number(version) } as DB;
    for (const spec of TABLES) {
      const rows = sql.prepare(`SELECT * FROM ${spec.name} ORDER BY rowid`).all() as Row[];
      const map = new Map<string, string>();
      (db as unknown as Record<string, unknown[]>)[spec.table] = rows.map((r) => {
        map.set(String(r[spec.key]), JSON.stringify(r));
        return fromRow(spec, r);
      });
      saved.set(spec.name, map);
    }
    return db;
  }

  /** 바뀐 행만 저장 (삭제: 자식 → 부모, 추가·수정: 부모 → 자식). 실패 시 전체 취소 */
  function saveDB(db: DB) {
    const next = new Map<string, Map<string, { json: string; row: Row }>>();
    for (const spec of TABLES) {
      const m = new Map<string, { json: string; row: Row }>();
      for (const e of db[spec.table] as unknown as Record<string, unknown>[]) {
        const row = toRow(spec, e);
        m.set(String(row[spec.key]), { json: JSON.stringify(row), row });
      }
      next.set(spec.name, m);
    }
    transaction(() => {
      for (const spec of [...TABLES].reverse()) {
        const before = saved.get(spec.name) ?? new Map();
        const after = next.get(spec.name)!;
        for (const key of before.keys()) if (!after.has(key)) stmts.get(spec.name)!.del.run(key);
      }
      for (const spec of TABLES) {
        const before = saved.get(spec.name) ?? new Map();
        for (const [key, { json, row }] of next.get(spec.name)!) {
          if (before.get(key) !== json) stmts.get(spec.name)!.upsert.run(row);
        }
      }
      setMeta('db_version', String(db.version));
      setMeta('schema_version', String(SCHEMA_VERSION));
    });
    for (const spec of TABLES) {
      saved.set(spec.name, new Map([...next.get(spec.name)!].map(([k, v]) => [k, v.json])));
    }
  }

  // ── 인증 (server/auth.ts 가 사용) ──
  const auth = {
    getCredential: (userId: string) => sql.prepare('SELECT salt, hash FROM credentials WHERE user_id = ?').get(userId) as { salt: string; hash: string } | undefined,
    setCredential: (userId: string, salt: string, hash: string) =>
      sql.prepare('INSERT INTO credentials (user_id, salt, hash) VALUES (?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET salt = excluded.salt, hash = excluded.hash').run(userId, salt, hash),
    getSession: (token: string) => sql.prepare('SELECT user_id, expires FROM sessions WHERE token = ?').get(token) as { user_id: string; expires: number } | undefined,
    addSession: (token: string, userId: string, expires: number) => sql.prepare('INSERT INTO sessions (token, user_id, expires) VALUES (?, ?, ?)').run(token, userId, expires),
    deleteSession: (token: string) => sql.prepare('DELETE FROM sessions WHERE token = ?').run(token),
    pruneSessions: (now: number) => sql.prepare('DELETE FROM sessions WHERE expires < ?').run(now),
    /** 초기화: 남길 사용자 외의 비밀번호·세션 삭제 */
    keepOnly: (userIds: string[]) =>
      transaction(() => {
        const ph = userIds.map(() => '?').join(',') || "''";
        sql.prepare(`DELETE FROM credentials WHERE user_id NOT IN (${ph})`).run(...userIds);
        sql.prepare(`DELETE FROM sessions WHERE user_id NOT IN (${ph})`).run(...userIds);
      }),
  };

  /** 예전 JSON 파일(db.json / auth.json) 가져오기 — DB 가 비어 있을 때 1회. 원본 파일은 그대로 둔다.
   *  데이터 버전이 현재(expectedVersion)와 다르면 형식이 달라 가져오지 않는다 (초기 데이터로 시작) */
  function importLegacy(dbJson: string, authJson: string, expectedVersion: number): boolean {
    if (getMeta('db_version') || !existsSync(dbJson)) return false;
    const db = JSON.parse(readFileSync(dbJson, 'utf8')) as DB;
    if (db.version !== expectedVersion) return false;
    saveDB(db);
    if (existsSync(authJson)) {
      const a = JSON.parse(readFileSync(authJson, 'utf8')) as {
        credentials: Record<string, { salt: string; hash: string }>;
        sessions: Record<string, { user_id: string; expires: number }>;
      };
      const ids = new Set(db.users.map((u) => u.user_id));
      transaction(() => {
        for (const [id, c] of Object.entries(a.credentials ?? {})) if (ids.has(id)) auth.setCredential(id, c.salt, c.hash);
        for (const [t, s] of Object.entries(a.sessions ?? {})) if (ids.has(s.user_id) && s.expires > Date.now()) auth.addSession(t, s.user_id, s.expires);
      });
    }
    return true;
  }

  return { sql, loadDB, saveDB, auth, importLegacy, close: () => sql.close() };
}

export type Storage = ReturnType<typeof openStorage>;
