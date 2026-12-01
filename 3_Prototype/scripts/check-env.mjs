// npm run dev / build / test / preview 직전에 자동 실행 (package.json의 pre* 스크립트).
// node_modules가 다른 OS·CPU에서 설치된 것(예: macOS에서 복사해 온 폴더)이면
// 현재 PC에 맞게 `npm ci`로 다시 설치한다. Windows · macOS · Linux 공통.
import { existsSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');
const { platform, arch } = process;
const isWin = platform === 'win32';

// 1. Node.js 버전 (package.json engines: >=22.13 — 서버 DB 로 쓰는 내장 SQLite(node:sqlite) 필요)
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`\n[check-env] Node.js ${process.versions.node} 은(는) 지원하지 않습니다. 22.13 이상(최신 LTS 권장)을 설치하세요: https://nodejs.org\n`);
  process.exit(1);
}

// 2. node_modules가 이 PC(OS·CPU)용인지 확인
function hasPkgWithPrefix(scope, prefix) {
  const dir = join(nm, scope);
  if (!existsSync(dir)) return false;
  return readdirSync(dir).some((name) => name.startsWith(prefix));
}

function problem() {
  if (!existsSync(nm)) return 'node_modules 없음 (최초 설치)';
  // vite가 쓰는 네이티브 바이너리: rollup, esbuild
  if (!hasPkgWithPrefix('@rollup', `rollup-${platform}-${arch}`)) return `@rollup/rollup-${platform}-${arch}* 없음`;
  if (!hasPkgWithPrefix('@esbuild', `${platform}-${arch}`)) return `@esbuild/${platform}-${arch} 없음`;
  // 실행 파일 링크 (Windows는 .cmd, macOS/Linux는 심볼릭 링크)
  const bin = join(nm, '.bin', isWin ? 'vite.cmd' : 'vite');
  if (!existsSync(bin)) return `${isWin ? 'vite.cmd' : 'vite'} 실행 링크 없음`;
  return null;
}

const reason = problem();
if (reason) {
  console.log(`\n[check-env] node_modules가 이 PC(${platform}-${arch})용이 아닙니다: ${reason}`);
  console.log('[check-env] package-lock.json 기준으로 다시 설치합니다 (npm ci) ...\n');
  const args = ['ci', '--no-audit', '--no-fund'];
  // npm run 으로 실행되면 npm_execpath = npm-cli.js → node로 직접 실행 (OS 무관, 셸 불필요)
  const npmCli = process.env.npm_execpath;
  const r = npmCli && /\.c?js$/.test(npmCli)
    ? spawnSync(process.execPath, [npmCli, ...args], { cwd: root, stdio: 'inherit' })
    : spawnSync(`npm ${args.join(' ')}`, { cwd: root, stdio: 'inherit', shell: true });
  if (r.status !== 0) {
    console.error('\n[check-env] npm ci 실패. 3_Prototype 폴더에서 node_modules를 지우고 `npm ci`를 직접 실행해 보세요.\n');
    process.exit(r.status ?? 1);
  }
  const still = problem();
  if (still) {
    console.error(`\n[check-env] 재설치 후에도 문제가 남아 있습니다: ${still}\n`);
    process.exit(1);
  }
  console.log('\n[check-env] 설치 완료.\n');
}
