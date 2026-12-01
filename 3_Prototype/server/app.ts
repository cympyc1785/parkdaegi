// 박대기 Backend API (사용자 테스트용 최소 서버).
// - 데이터는 SQLite (server/storage.ts, 기본 server-data/parkdaegi.db). 메모리에 사본을 두고 변경분만 저장
// - 유스케이스는 src/domain 의 함수를 그대로 실행 → Prototype과 같은 규칙 (LR-03)
// - 모든 동작은 로그인 세션으로 '누가' 하는지 확인 (server/permissions.ts)
// - 상태 변경은 SSE(/api/events)로 모든 접속자에게 즉시 전달 (LR-01, SSAD API-19)
// Node는 단일 스레드라 요청이 하나씩 순서대로 처리된다 → 동시 수락 시 한 명만 성공.
import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, join } from 'node:path';
import { DomainError } from '../src/domain/actions';
import { isActionName, runAction } from '../src/domain/registry';
import { TransitionError } from '../src/domain/stateMachine';
import type { DB, Role, User } from '../src/domain/types';
import { DB_VERSION, createSeed } from '../src/data/seed';
import { createAuthStore, createRateLimiter } from './auth';
import { PermissionError, RULES } from './permissions';
import { openStorage, type Storage } from './storage';

export interface ApiOptions {
  /** SQLite 파일 경로 (':memory:' 가능) */
  dbFile: string;
  /**
   * 시연 모드 (기본 true): 데모 계정은 아무 비밀번호로 로그인, 시연 패널(초기화·시간 초과) 사용 가능.
   * false: 실제 사용자 테스트용 — 비밀번호 필수, 시연 도구 차단.
   */
  demoMode: boolean;
  /** 설정 시 회원가입에 이 초대 코드 필요. 시연 모드가 아니면 이 값이 있어야 가입 가능 */
  inviteCode?: string;
  /** 설정 시 관리자 계정은 이 비밀번호로만 로그인 */
  adminPassword?: string;
}

export interface Snapshot {
  rev: number;
  serverNow: number;
  db: DB;
}

type Next = (err?: unknown) => void;

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function apiOptionsFromEnv(env: NodeJS.ProcessEnv, dbFile: string): ApiOptions {
  return {
    dbFile,
    demoMode: env.DEMO_MODE !== 'false',
    inviteCode: env.INVITE_CODE || undefined,
    adminPassword: env.ADMIN_PASSWORD || undefined,
  };
}

/** SQLite 열기 + 비어 있으면 (예전 JSON 가져오기 또는) 초기 데이터 */
function openData(dbFile: string): { storage: Storage; db: DB } {
  const storage = openStorage(dbFile);
  if (dbFile !== ':memory:') {
    const dir = dirname(dbFile);
    if (storage.importLegacy(join(dir, 'db.json'), join(dir, 'auth.json'), DB_VERSION)) {
      console.log(`[api] 예전 JSON 데이터(db.json·auth.json)를 SQLite 로 가져왔습니다 (원본 파일은 그대로 둠)`);
    }
  }
  let db = storage.loadDB();
  if (db && db.version !== DB_VERSION) {
    console.warn(`[api] 데이터 버전이 달라 초기 데이터로 다시 시작합니다 (${db.version} → ${DB_VERSION})`);
    db = null;
  }
  if (!db) {
    db = createSeed();
    storage.saveDB(db);
  } else {
    console.log(`[api] 데이터 불러옴: ${dbFile} (요청 ${db.requests.length}건, 사용자 ${db.users.length}명)`);
  }
  return { storage, db };
}

export function createApi(opts: ApiOptions) {
  const opened = openData(opts.dbFile);
  const storage = opened.storage;
  const auth = createAuthStore(storage);
  const limiter = createRateLimiter();
  let db = opened.db;
  let rev = Date.now(); // 서버를 재시작해도 계속 증가하도록 시각에서 시작
  const clients = new Set<{ res: ServerResponse; userId: string }>();

  if (!opts.demoMode && !opts.adminPassword) console.warn('[api] DEMO_MODE=false 인데 ADMIN_PASSWORD 가 없어 관리자 로그인이 불가능합니다.');
  if (!opts.demoMode && !opts.inviteCode) console.warn('[api] DEMO_MODE=false 인데 INVITE_CODE 가 없어 회원가입이 닫혀 있습니다.');

  const signupMode = (): 'open' | 'invite' | 'closed' => (opts.inviteCode ? 'invite' : opts.demoMode ? 'open' : 'closed');
  const userById = (id: string | null) => (id ? db.users.find((u) => u.user_id === id) : undefined);

  /** 관리자 외에는 다른 사용자의 연락처(로그인 ID)를 보내지 않음 (LR-04) */
  function viewFor(me: User): DB {
    if (me.role === 'ADMIN') return db;
    return { ...db, users: db.users.map((u) => (u.user_id === me.user_id ? u : { ...u, contact: '' })) };
  }
  const snapshotFor = (me: User): Snapshot => ({ rev, serverNow: Date.now(), db: viewFor(me) });

  function commitChange(next: DB) {
    storage.saveDB(next); // 먼저 DB 에 저장 (실패하면 예외 → 메모리도 그대로)
    db = next;
    rev++;
    for (const c of clients) {
      const me = userById(c.userId);
      if (!me || me.status !== 'ACTIVE') {
        c.res.end(); // 정지·삭제된 계정은 연결 종료 → 화면이 로그아웃 처리
        clients.delete(c);
        continue;
      }
      c.res.write(`event: db\ndata: ${JSON.stringify(snapshotFor(me))}\n\n`);
    }
  }

  // 프록시·호스팅의 유휴 연결 끊김 방지
  const heartbeat = setInterval(() => {
    for (const c of clients) c.res.write(': ping\n\n');
  }, 25_000);
  heartbeat.unref?.();

  function send(res: ServerResponse, status: number, body: unknown) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.end(JSON.stringify(body));
  }

  async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req) {
      size += (chunk as Buffer).length;
      if (size > 100_000) throw new HttpError(413, '요청 본문이 너무 큽니다.');
      chunks.push(chunk as Buffer);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    try {
      const v = text ? JSON.parse(text) : {};
      return v && typeof v === 'object' ? v : {};
    } catch {
      throw new HttpError(400, 'JSON 형식이 아닙니다.');
    }
  }

  const tokenOf = (req: IncomingMessage, url: URL) => {
    const h = req.headers.authorization;
    if (h?.startsWith('Bearer ')) return h.slice(7);
    return url.searchParams.get('token'); // EventSource 는 헤더를 못 붙여 쿼리로 전달
  };

  /** 로그인한 활성 사용자. 아니면 401 */
  function requireUser(req: IncomingMessage, url: URL): { me: User; token: string } {
    const token = tokenOf(req, url);
    const me = userById(auth.resolve(token));
    if (!token || !me) throw new HttpError(401, '로그인이 필요합니다.');
    if (me.status !== 'ACTIVE') throw new HttpError(401, '이용이 정지된 계정입니다. 관리자에게 문의하세요.');
    return { me, token };
  }

  const ipOf = (req: IncomingMessage) =>
    String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() || req.socket.remoteAddress || '?';

  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

  // ───────── 로그인 · 가입 ─────────

  function login(body: Record<string, unknown>, ip: string) {
    if (limiter.blocked(ip)) throw new HttpError(429, '로그인 시도가 너무 많습니다. 10분 후 다시 시도하세요.');
    const loginId = str(body.loginId).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    const role = body.role as Role;
    if (!loginId || !password) throw new HttpError(400, '아이디와 비밀번호를 입력하세요.');
    const user = db.users.find((u) => u.contact.toLowerCase() === loginId);
    const fail = (msg = '아이디 또는 비밀번호가 올바르지 않습니다.') => {
      limiter.fail(ip);
      return new HttpError(401, msg);
    };
    if (!user) throw fail();

    let okPw: boolean;
    if (auth.hasPassword(user.user_id)) okPw = auth.checkPassword(user.user_id, password);
    else if (user.role === 'ADMIN' && opts.adminPassword) okPw = safeEqual(password, opts.adminPassword);
    else if (opts.demoMode) okPw = true; // 시연용 데모 계정: 아무 비밀번호
    else throw fail('비밀번호가 설정되지 않은 계정입니다. 관리자에게 문의하세요.');
    if (!okPw) throw fail();

    if (user.role !== role) throw new HttpError(401, '선택한 역할과 계정 유형이 다릅니다.');
    if (user.status !== 'ACTIVE') throw new HttpError(401, '이용이 정지된 계정입니다. 관리자에게 문의하세요.');
    limiter.clear(ip);
    return { token: auth.createSession(user.user_id), userId: user.user_id };
  }

  function signup(body: Record<string, unknown>, ip: string) {
    const mode = signupMode();
    if (mode === 'closed') throw new HttpError(403, '지금은 가입을 받지 않습니다. 운영자에게 문의하세요.');
    if (limiter.blocked(ip)) throw new HttpError(429, '시도가 너무 많습니다. 10분 후 다시 시도하세요.');
    if (mode === 'invite' && !safeEqual(str(body.inviteCode), opts.inviteCode!)) {
      limiter.fail(ip);
      throw new HttpError(403, '초대 코드가 올바르지 않습니다.');
    }
    const role = body.role;
    if (role !== 'CUSTOMER' && role !== 'AGENT') throw new HttpError(400, '고객 또는 대행자만 가입할 수 있습니다.');
    const nickname = str(body.nickname);
    const loginId = str(body.loginId).toLowerCase();
    const password = typeof body.password === 'string' ? body.password : '';
    if (nickname.length < 1 || nickname.length > 20) throw new HttpError(400, '이름(닉네임)은 1~20자로 입력하세요.');
    if (!/^[^\s]{3,50}$/.test(loginId)) throw new HttpError(400, '아이디는 공백 없이 3~50자로 입력하세요 (이메일 형식 권장).');
    if (password.length < 6 || password.length > 100) throw new HttpError(400, '비밀번호는 6자 이상으로 입력하세요.');
    if (db.users.some((u) => u.contact.toLowerCase() === loginId)) throw new HttpError(409, '이미 사용 중인 아이디입니다.');

    const user: User = {
      user_id: `u${randomBytes(5).toString('hex')}`,
      role,
      nickname,
      contact: loginId,
      status: 'ACTIVE',
      ...(role === 'AGENT' ? { agentProfile: { rating: 0, totalJobs: 0, successRate: 0, regions: [] } } : {}),
    };
    const next = structuredClone(db);
    next.users.push(user);
    commitChange(next); // 사용자 행 먼저 (비밀번호 행이 사용자 행을 참조)
    auth.setPassword(user.user_id, password);
    return { token: auth.createSession(user.user_id), userId: user.user_id };
  }

  /** Node http / Vite(connect) 공용 미들웨어. /api 이외 경로는 next() */
  async function handle(req: IncomingMessage, res: ServerResponse, next?: Next) {
    const url = new URL(req.url ?? '/', 'http://x');
    const path = url.pathname.replace(/\/+$/, '');
    if (!path.startsWith('/api')) return next ? next() : send(res, 404, { error: 'Not found' });
    const route = `${req.method} ${path}`;

    try {
      // ── 공개 ──
      if (route === 'GET /api/health') return send(res, 200, { ok: true, rev });
      if (route === 'GET /api/config') return send(res, 200, { demoMode: opts.demoMode, signup: signupMode() });
      if (route === 'POST /api/auth/login') return send(res, 200, login(await readBody(req), ipOf(req)));
      if (route === 'POST /api/auth/signup') return send(res, 200, signup(await readBody(req), ipOf(req)));

      // ── 로그인 필요 ──
      const { me, token } = requireUser(req, url);

      if (route === 'GET /api/auth/me') return send(res, 200, { userId: me.user_id });
      if (route === 'POST /api/auth/logout') {
        auth.destroySession(token);
        return send(res, 200, { ok: true });
      }
      if (route === 'GET /api/db') return send(res, 200, snapshotFor(me));

      if (route === 'GET /api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        res.write(`retry: 2000\nevent: db\ndata: ${JSON.stringify(snapshotFor(me))}\n\n`);
        const client = { res, userId: me.user_id };
        clients.add(client);
        req.on('close', () => clients.delete(client));
        return;
      }

      const m = path.match(/^\/api\/actions\/([A-Za-z]+)$/);
      if (req.method === 'POST' && m) {
        const name = m[1];
        if (!isActionName(name)) return send(res, 404, { error: `알 수 없는 동작: ${name}` });
        const body = await readBody(req);
        if (!Array.isArray(body.args)) return send(res, 400, { error: 'args 배열이 필요합니다.' });
        try {
          RULES[name](me, body.args, opts.demoMode);
        } catch (e) {
          if (e instanceof PermissionError) return send(res, 403, { error: e.message, ...snapshotFor(me) });
          throw e;
        }
        const draft = structuredClone(db);
        try {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const result = runAction(draft, name, body.args as any, Date.now());
          commitChange(draft);
          return send(res, 200, { result, ...snapshotFor(me) });
        } catch (e) {
          if (e instanceof DomainError || e instanceof TransitionError) {
            // 규칙 위반: 409 + 현재 서버 상태 (클라이언트가 낙관적 반영을 되돌림)
            return send(res, 409, { error: e.message, ...snapshotFor(me) });
          }
          throw e;
        }
      }

      if (route === 'POST /api/reset') {
        if (!opts.demoMode && me.role !== 'ADMIN') return send(res, 403, { error: '데이터 초기화는 시연 모드에서만 할 수 있습니다.' });
        const seeded = createSeed();
        auth.resetTo(new Set(seeded.users.map((u) => u.user_id)));
        commitChange(seeded);
        const still = userById(me.user_id);
        return send(res, 200, still ? snapshotFor(still) : { rev, serverNow: Date.now(), db: null });
      }

      return send(res, 404, { error: 'Not found' });
    } catch (e) {
      if (e instanceof HttpError) return send(res, e.status, { error: e.message });
      console.error('[api]', e);
      return send(res, 500, { error: '서버 오류가 발생했습니다.' });
    }
  }

  return {
    handle,
    close() {
      clearInterval(heartbeat);
      for (const c of clients) c.res.end();
      storage.close();
    },
  };
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
