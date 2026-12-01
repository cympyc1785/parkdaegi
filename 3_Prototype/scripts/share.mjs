// npm run share — 시연용 임시 공개 주소 만들기 (Windows · macOS 공통)
//   1) 화면 빌드  2) 샌드박스 서버 실행(API·DB 없음 → 접속자마다 독립 실행)  3) Cloudflare Quick Tunnel 로 HTTPS 공개 주소 발급
// 이 PC가 켜져 있고 이 창이 열려 있는 동안만 접속 가능하며, 실행할 때마다 주소가 바뀜. 종료: Ctrl+C
// 고정 주소는 npm run deploy (Cloudflare Pages: https://parkdaegi.pages.dev)
// 옵션: --no-build (빌드 생략), 환경 변수 PORT (기본 8787)
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT ?? 8787);
const isWin = process.platform === 'win32';

// 0. cloudflared 확인
const cf = spawnSync('cloudflared', ['--version'], { encoding: 'utf8', shell: isWin });
if (cf.status !== 0) {
  console.error('\n[share] cloudflared 가 설치되어 있지 않습니다. 설치 후 다시 실행하세요.');
  console.error('  macOS  : brew install cloudflared');
  console.error('  Windows: winget install --id Cloudflare.cloudflared   (설치 후 터미널을 새로 열기)\n');
  process.exit(1);
}

// 1. 빌드
if (!process.argv.includes('--no-build') || !existsSync(join(root, 'dist-server', 'index.js'))) {
  console.log('[share] 화면 빌드 중 (npm run build) ...');
  const npmCli = process.env.npm_execpath;
  const r = npmCli && /\.c?js$/.test(npmCli)
    ? spawnSync(process.execPath, [npmCli, 'run', 'build'], { cwd: root, stdio: 'inherit' })
    : spawnSync('npm run build', { cwd: root, stdio: 'inherit', shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// 2. 샌드박스 서버
const server = spawn(process.execPath, ['dist-server/index.js', '--sandbox'], {
  cwd: root,
  env: { ...process.env, PORT: String(port), HOST: '127.0.0.1' },
  stdio: ['ignore', 'inherit', 'inherit'],
});

// 3. Quick Tunnel (계정 불필요, 실행할 때마다 주소가 바뀜)
const tunnel = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], {
  cwd: root,
  shell: isWin,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let shown = false;
const onData = (chunk) => {
  const m = String(chunk).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
  if (m && !shown) {
    shown = true;
    const line = '═'.repeat(64);
    console.log(`\n${line}\n  시연 주소 (이 주소를 공유하세요):  ${m[0]}\n${line}`);
    try {
      // 휴대폰 카메라로 바로 접속할 수 있게 QR 코드 출력
      const qr = createRequire(import.meta.url)('qrcode-terminal');
      qr.generate(m[0], { small: true }, (code) => console.log(`\n  📱 휴대폰 카메라로 스캔:\n\n${code}`));
    } catch {
      /* QR 라이브러리 없으면 주소만 표시 */
    }
    console.log('  · PC·휴대폰 브라우저 모두 접속 가능 (휴대폰은 모바일 화면으로 자동 전환)');
    console.log('  · 접속자마다 데이터가 따로 저장됩니다 (서로 영향 없음)');
    console.log('  · 로그인 화면에서 역할 탭을 고르고 [로그인] — 비밀번호 입력 불필요(자동 입력)');
    console.log('  · 이 PC와 이 창을 켜 두세요. 종료: Ctrl+C\n');
  }
};
tunnel.stdout.on('data', onData);
tunnel.stderr.on('data', onData);
setTimeout(() => {
  if (!shown) console.log('[share] 아직 주소가 나오지 않았습니다. 인터넷 연결 또는 방화벽을 확인하세요 (계속 기다리는 중) ...');
}, 20_000).unref();

const stop = () => {
  tunnel.kill();
  server.kill();
  setTimeout(() => process.exit(0), 500).unref();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
server.on('exit', (code) => {
  if (code) console.error(`[share] 서버가 종료되었습니다 (code ${code})`);
  tunnel.kill();
  process.exit(code ?? 0);
});
tunnel.on('exit', (code) => {
  console.error(`[share] 터널이 종료되었습니다 (code ${code})`);
  server.kill();
  process.exit(code ?? 1);
});
