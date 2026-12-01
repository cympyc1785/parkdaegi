// 내레이션 TTS 생성 (macOS 내장 음성, 무료·오프라인)
//   node tts.mjs [음성이름] [말하기속도]     예) node tts.mjs Yuna 160
//   v2 영상(최종 prototype): VERSION=v2 node tts.mjs → narration_v2.json · out/tts_v2/
//   v3 영상(IR 발표용 압축 시연): VERSION=v3 node tts.mjs → narration_v3.json · out/tts_v3/
// 결과: out/tts/<자막ID>.wav (자막 1줄당 1개), out/tts/durations.json (길이 → record.mjs 가 다음 자막까지 기다림)
// 더 자연스러운 음성: 시스템 설정 → 손쉬운 사용 → 음성 콘텐츠 → 시스템 음성 → 음성 관리 → 한국어 "유나(프리미엄)" 다운로드 후
//   node tts.mjs "Yuna (Premium)"  처럼 이름을 지정 (설치된 이름은 `say -v '?' | grep ko_KR` 로 확인)
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { speechUnits } from './units.mjs';

if (process.platform !== 'darwin') {
  console.error('[tts] macOS 의 say 명령을 사용합니다. Windows 에서는 대본.md 를 보고 직접 녹음하거나 다른 TTS 를 사용하세요.');
  process.exit(1);
}
const here = fileURLToPath(new URL('./', import.meta.url));
const V = ['v2', 'v3'].includes(process.env.VERSION) ? process.env.VERSION : 'v1';
const SUF = V === 'v1' ? '' : `_${V}`;
const units = speechUnits(JSON.parse(readFileSync(join(here, `narration${SUF}.json`), 'utf8')));
const voices = execFileSync('say', ['-v', '?'], { encoding: 'utf8' });
const pick = process.argv[2] ?? ['Yuna (Premium)', 'Yuna (Enhanced)', 'Yuna'].find((v) => voices.includes(`${v} `) || voices.startsWith(v));
const rate = process.argv[3] ?? '160';
const dir = join(here, 'out', `tts${SUF}`);
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });

const durations = {};
for (const { id, text } of units) {
  const aiff = join(dir, `${id}.aiff`);
  const wav = join(dir, `${id}.wav`);
  execFileSync('say', ['-v', pick, '-r', String(rate), '-o', aiff, text]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', aiff, '-ar', '48000', '-ac', '2', wav]);
  rmSync(aiff);
  const sec = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', wav], { encoding: 'utf8' }).trim());
  durations[id] = +sec.toFixed(2);
  console.log(`${id.padEnd(7)} ${sec.toFixed(1)}s  ${text}`);
}
writeFileSync(join(dir, 'durations.json'), JSON.stringify({ voice: pick, rate: Number(rate), durations }, null, 2));
console.log(`\n[tts] 음성: ${pick}, 속도: ${rate} → out/tts${SUF}/ (합계 ${Object.values(durations).reduce((a, b) => a + b, 0).toFixed(1)}초)`);
