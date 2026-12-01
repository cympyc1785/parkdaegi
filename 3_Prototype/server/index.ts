// 운영(배포)용 서버: 빌드된 화면(dist/) + Backend API 를 한 포트에서 제공.
//   npm run build && npm start   →  http://localhost:8787
// 환경 변수: PORT(기본 8787), HOST(기본 0.0.0.0), DB_FILE(기본 ./server-data/parkdaegi.db — SQLite),
//           DEMO_MODE(기본 true), INVITE_CODE, ADMIN_PASSWORD — 3_Prototype/README.md 참고
// --sandbox (npm run start:sandbox / npm run share): API·DB 없이 화면만 제공.
//   → 접속자마다 자기 브라우저 안에서 따로 동작(local 모드)하므로, 여러 사람이 동시에 시연을 눌러봐도 서로 섞이지 않음
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';
import { apiOptionsFromEnv, createApi } from './app';

const root = process.cwd();
const distDir = resolve(root, 'dist');
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? '0.0.0.0';
const dbFile = resolve(root, process.env.DB_FILE ?? 'server-data/parkdaegi.db');
const sandbox = process.argv.includes('--sandbox') || process.env.SANDBOX === 'true';
const options = apiOptionsFromEnv(process.env, dbFile);

if (!existsSync(join(distDir, 'index.html'))) {
  console.error('[server] dist/index.html 이 없습니다. 먼저 `npm run build` 를 실행하세요.');
  process.exit(1);
}

const api = sandbox ? null : createApi(options);

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function serveStatic(req: import('node:http').IncomingMessage, res: import('node:http').ServerResponse) {
    // 정적 파일 (HashRouter 라 index.html 하나로 모든 화면 처리)
    const pathname = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    let file = normalize(join(distDir, pathname));
    if (!file.startsWith(distDir)) {
      res.statusCode = 403;
      return res.end();
    }
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(distDir, 'index.html');
    const ext = extname(file);
    res.setHeader('Content-Type', TYPES[ext] ?? 'application/octet-stream');
    // 해시가 붙은 assets 는 오래 캐시, index.html 은 매번 확인
    res.setHeader('Cache-Control', file.includes(`${join('dist', 'assets')}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
    createReadStream(file).pipe(res);
}

const server = createServer((req, res) => {
  if (!api) {
    // sandbox: /api 는 없음 → 화면이 local 모드로 동작
    if ((req.url ?? '').startsWith('/api')) {
      res.statusCode = 404;
      return res.end();
    }
    return serveStatic(req, res);
  }
  void api.handle(req, res, () => serveStatic(req, res));
});

server.listen(port, host, () => {
  if (!api) {
    console.log(`[server] 박대기 http://localhost:${port}`);
    console.log('[server] 샌드박스 모드 — API·DB 없음. 접속자마다 자기 브라우저에서 독립 실행 (데이터는 각자 localStorage)');
    return;
  }
  const signup = options.inviteCode ? '초대 코드 필요' : options.demoMode ? '누구나' : '닫힘';
  console.log(`[server] 박대기 http://localhost:${port}`);
  console.log(`[server] ${options.demoMode ? '시연 모드 (데모 계정 아무 비밀번호)' : '사용자 테스트 모드 (비밀번호 필수, 시연 도구 차단)'} · 가입: ${signup} · DB(SQLite): ${dbFile}`);
});

const shutdown = () => {
  api?.close(); // SQLite 정상 종료
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
