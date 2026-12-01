// 박대기 안내용 시연 영상 자동 녹화 (1920×1080, 30fps)
//   준비: node tts.mjs (선택 — 자막 단위 내레이션 음성)
//   실행: npm run record   (환경 변수 APP_URL 기본 https://parkdaegi.pages.dev — 로컬은 http://127.0.0.1:8787 등)
//   결과: out/박대기_시연영상.mp4 (무음), out/박대기_시연영상_TTS.mp4 (내레이션), out/timeline.json, out/spoken.json, 대본.md
//   v2 (최종 prototype 기능): VERSION=v2 npm run record → narration_v2.json · out/tts_v2 · out/박대기_시연영상_v2(_TTS).mp4 · 대본_v2.md
//   v3 (IR 발표 영상용 압축 시연, 타이틀·엔딩 없음): VERSION=v3 npm run record → out/박대기_시연영상_v3(_TTS).mp4 · 대본_v3.md
// 실제 프로토타입을 Chrome 으로 조작하며 녹화한다. 누르는 위치는 빨간 링 + "👆 버튼명" + 물결로 표시.
// 자막·타이틀·엔딩·QR 문구는 narration.json 에서 관리. 자막 1줄 = TTS 1문장이며, 다음 자막은 앞 문장이 끝난 뒤에 나온다.
import { execFileSync } from 'node:child_process';
import { existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import QRCode from 'qrcode';
import { speechUnits } from './units.mjs';

const APP = process.env.APP_URL ?? 'https://parkdaegi.pages.dev';
const here = fileURLToPath(new URL('./', import.meta.url));
const OUT = fileURLToPath(new URL('./out/', import.meta.url)); // 한글 경로 대응 (pathname 은 %인코딩됨)
const V = ['v2', 'v3'].includes(process.env.VERSION) ? process.env.VERSION : 'v1';
const SUF = V === 'v1' ? '' : `_${V}`; // v1 결과 파일명은 그대로
const RAW = join(OUT, `raw${SUF}`);
rmSync(RAW, { recursive: true, force: true });
mkdirSync(RAW, { recursive: true });

const NAR = JSON.parse(readFileSync(join(here, `narration${SUF}.json`), 'utf8'));
const TTS_DIR = join(OUT, `tts${SUF}`);
const TTS_FILE = join(TTS_DIR, 'durations.json');
const TTS = existsSync(TTS_FILE) ? JSON.parse(readFileSync(TTS_FILE, 'utf8')) : null;
const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);

// 엔딩 QR (narration.json end.qr)
const END_QR = (
  await Promise.all(
    (NAR.end.qr ?? []).map(async (q) =>
      `<div class="qr"><img src="${await QRCode.toDataURL(q.url, { width: 600, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#191F28', light: '#FFFFFF' } })}"><span>${esc(q.label)}</span></div>`),
  )
).join('');

const W = 1920;
const H = 1080;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// 연출 속도: 장면 안의 멈춤·터치 표시 시간 배율 (PACE=1 이면 빠른 버전)
const PACE = Number(process.env.PACE ?? (process.env.VERSION === 'v3' ? 1 : 1.5));
const GAP = Number(process.env.GAP ?? (process.env.VERSION === 'v3' ? 0.45 : 0.7)); // 한 문장이 끝난 뒤 다음 자막까지 쉬는 시간(초)
const pause = (ms) => sleep(ms * PACE);

// 앱 로고 (src/components/TopNav.tsx 와 같은 모양)
const MARK = '<svg width="48" height="48" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M8 24V12a8 8 0 1116 0v12" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><circle cx="16" cy="24" r="3" fill="#fff"/></svg>';

// ───────── 무대(부모 페이지) ─────────
const STAGE = `
<style>
  html,body{margin:0;width:${W}px;height:${H}px;overflow:hidden;background:#0F172A;font-family:'Noto Sans KR','Apple SD Gothic Neo',sans-serif}
  #bg{position:fixed;inset:0;background:radial-gradient(1200px 700px at 20% 10%,#1E3A5F 0%,#0F172A 60%)}
  iframe{position:absolute;border:0;border-radius:18px;background:#fff;box-shadow:0 20px 60px rgba(0,0,0,.45);
         transform-origin:0 0;transition:all .7s cubic-bezier(.2,.8,.2,1);opacity:0}
  .lbl{position:absolute;z-index:40;color:#fff;font-size:24px;font-weight:700;letter-spacing:-.3px;opacity:0;transition:opacity .5s}
  .lbl span{display:inline-block;padding:6px 16px;border-radius:999px;background:#3182F6}
  #lblA span{background:#00A443}
  #cap{position:fixed;left:0;right:0;bottom:0;height:150px;display:flex;align-items:center;justify-content:center;z-index:50;
       background:linear-gradient(rgba(15,23,42,0),rgba(15,23,42,.92) 40%);color:#fff;font-size:40px;font-weight:700;letter-spacing:-.5px;
       text-shadow:0 2px 8px rgba(0,0,0,.6);transition:opacity .35s;padding:0 80px;text-align:center}
  #cap small{display:block;font-size:22px;font-weight:500;opacity:.8;margin-top:4px}
  .card{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;
        text-align:center;transition:opacity .6s;opacity:0;pointer-events:none}
  .card h1{font-size:76px;margin:0 0 18px;letter-spacing:-2px}
  .card p{font-size:36px;margin:6px 0;opacity:.85}
  .logo{display:inline-flex;align-items:center;gap:18px;font-size:64px;font-weight:800;margin-bottom:36px}
  .logo i{width:84px;height:84px;border-radius:24px;background:#3182F6;display:inline-flex;align-items:center;justify-content:center}
  .qrs{display:flex;gap:56px;justify-content:center;margin-top:34px}
  .qr{display:flex;flex-direction:column;align-items:center;gap:14px;font-size:26px;font-weight:700}
  .qr img{width:300px;height:300px;border-radius:20px;background:#fff;padding:14px;box-shadow:0 12px 40px rgba(0,0,0,.4)}
</style>
<div id="bg"></div>
<iframe id="fc" name="c" src="${APP}/#/login"></iframe>
<iframe id="fa" name="a" src="${APP}/#/login?as=agent"></iframe>
<div id="lblC" class="lbl"><span>고객 화면</span></div>
<div id="lblA" class="lbl"><span>대행자 화면</span></div>
<div id="title" class="card">
  <div class="logo"><i>${MARK}</i>박대기</div>
  <h1>${esc(NAR.title.h1)}</h1>
  <p>${esc(NAR.title.p)}</p>
</div>
<div id="end" class="card">
  <div class="logo"><i>${MARK}</i>박대기</div>
  <h1>${esc(NAR.end.h1)}</h1>
  <p>${esc(NAR.end.p)}</p>
  <div class="qrs">${END_QR}</div>
</div>
<div id="cap" style="opacity:0"></div>`;

// 레이아웃: 앱 화면을 지정 크기로 렌더링 후 축소/확대
const LAYOUT = {
  hidden: { c: null, a: null },
  singleC: { c: { x: (W - 1280 * 1.1) / 2, y: 24, s: 1.1, w: 1280, h: 800 }, a: null },
  singleA: { c: null, a: { x: (W - 1680) / 2, y: 24, s: 1, w: 1680, h: 880 } },
  split: { c: { x: 28, y: 84, s: 0.722, w: 1280, h: 1060 }, a: { x: W / 2 + 14, y: 84, s: 0.722, w: 1280, h: 1060 } },
};

// ───────── 프레임 안에 넣는 표시 도구 ─────────
const FRAME_KIT = () => {
  if (window.__kit) return;
  window.__kit = true;
  const st = document.createElement('style');
  st.textContent = `
    .demo,.screen-tag{display:none!important}
    .__ring{position:fixed;z-index:99999;border:5px solid #FF3B30;border-radius:14px;pointer-events:none;
            box-shadow:0 0 0 6px rgba(255,59,48,.25),0 0 30px rgba(255,59,48,.5);animation:__p .6s ease-in-out infinite alternate}
    @keyframes __p{from{transform:scale(1)}to{transform:scale(1.06)}}
    .__chip{position:fixed;z-index:99999;background:#FF3B30;color:#fff;font:800 20px 'Noto Sans KR',sans-serif;padding:6px 14px;
            border-radius:999px;white-space:nowrap;pointer-events:none;box-shadow:0 6px 16px rgba(0,0,0,.25)}
    .__rip{position:fixed;z-index:99999;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;background:rgba(255,59,48,.55);
           pointer-events:none;animation:__r .6s ease-out forwards}
    @keyframes __r{to{transform:scale(5);opacity:0}}`;
  document.head.appendChild(st);
  window.__find = (q) => {
    if (q.sel) return document.querySelector(q.sel);
    const els = [...document.querySelectorAll(q.tag || 'button')].filter((e) => !e.disabled && e.offsetParent !== null);
    return els.find((e) => (q.exact ? e.innerText.trim() === q.text : e.innerText.includes(q.text)));
  };
  window.__tap = async (q, label, holdMs, noClick) => {
    const el = window.__find(q);
    if (!el) throw new Error('not found: ' + JSON.stringify(q));
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 120));
    const r = el.getBoundingClientRect();
    const ring = document.createElement('div');
    ring.className = '__ring';
    Object.assign(ring.style, { left: r.left - 8 + 'px', top: r.top - 8 + 'px', width: r.width + 16 + 'px', height: r.height + 16 + 'px' });
    const chip = document.createElement('div');
    chip.className = '__chip';
    chip.textContent = '👆 ' + label;
    document.body.append(ring, chip);
    const cw = chip.offsetWidth;
    const above = r.top > 60;
    Object.assign(chip.style, {
      left: Math.min(Math.max(8, r.left + r.width / 2 - cw / 2), innerWidth - cw - 8) + 'px',
      top: (above ? r.top - 56 : r.bottom + 14) + 'px',
    });
    await new Promise((res) => setTimeout(res, holdMs));
    const rip = document.createElement('div');
    rip.className = '__rip';
    Object.assign(rip.style, { left: r.left + r.width / 2 + 'px', top: r.top + r.height / 2 + 'px' });
    document.body.append(rip);
    ring.remove(); // 화면이 바뀌어도 표시가 남지 않도록 클릭 직전에 제거
    chip.remove();
    if (!noClick) el.click();
    setTimeout(() => rip.remove(), 700);
  };
};

// ───────── 녹화 ─────────
// --window-size 가 없으면 headless 캡처 높이가 993px 로 잘림
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [`--window-size=${W},${H}`] });
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
const page = await context.newPage();

// 화면 캡처: Chrome DevTools 스크린캐스트(JPEG 프레임) → 수신 시각(벽시계) 기준 30fps 시퀀스 → ffmpeg
const FRAMES = join(RAW, 'frames');
mkdirSync(FRAMES, { recursive: true });
const cdp = await context.newCDPSession(page);
const frames = [];
cdp.on('Page.screencastFrame', async ({ data, sessionId }) => {
  const file = `${String(frames.length).padStart(6, '0')}.jpg`;
  writeFileSync(join(FRAMES, file), Buffer.from(data, 'base64'));
  frames.push({ file, t: Date.now() / 1000 });
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
const startCapture = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });

await page.goto(`${APP}/#/login`);
await page.evaluate(() => {
  localStorage.clear();
  sessionStorage.clear();
});
await page.evaluate((html) => {
  document.open();
  document.write(html);
  document.close();
}, STAGE);

const frame = async (name) => {
  for (let i = 0; i < 100; i++) {
    const f = page.frame({ name });
    if (f && (await f.evaluate(() => !!document.querySelector('#root > *')).catch(() => false))) {
      await f.evaluate(FRAME_KIT);
      return f;
    }
    await sleep(100);
  }
  throw new Error('frame not ready: ' + name);
};
const C = await frame('c');
const A = await frame('a');
await page.evaluate(() => document.fonts.ready);

const layout = (name) =>
  page.evaluate(({ L }) => {
    for (const k of ['c', 'a']) {
      const el = document.getElementById('f' + k);
      const lbl = document.getElementById(k === 'c' ? 'lblC' : 'lblA');
      const p = L[k];
      if (!p) {
        el.style.opacity = '0';
        lbl.style.opacity = '0';
        continue;
      }
      el.style.opacity = '1';
      el.style.width = p.w + 'px';
      el.style.height = p.h + 'px';
      el.style.left = p.x + 'px';
      el.style.top = p.y + 'px';
      el.style.transform = `scale(${p.s})`;
      const split = L.c && L.a;
      lbl.style.opacity = split ? '1' : '0';
      lbl.style.left = p.x + 'px';
      lbl.style.top = p.y - 56 + 'px';
    }
  }, { L: LAYOUT[name] });
const caption = (main, sub = '') =>
  page.evaluate(({ main, sub }) => {
    const c = document.getElementById('cap');
    c.innerHTML = main ? `<div>${main}${sub ? `<small>${sub}</small>` : ''}</div>` : '';
    c.style.opacity = main ? '1' : '0';
  }, { main, sub });
const card = (id, on) => page.evaluate(({ id, on }) => (document.getElementById(id).style.opacity = on ? '1' : '0'), { id, on });
const tap = (f, q, label, hold = 650) => f.evaluate(({ q, label, hold }) => window.__tap(q, label, hold), { q, label, hold: hold * PACE });
// 누르지 않고 위치만 표시 (v2: 다시 요청 버튼 등)
const point = (f, q, label, hold = 1200) => f.evaluate(({ q, label, hold }) => window.__tap(q, label, hold, true), { q, label, hold: hold * PACE });
const fastClick = (f, sel, n) =>
  f.evaluate(async ({ sel, n }) => {
    for (let i = 0; i < n; i++) {
      document.querySelector(sel).click();
      await new Promise((r) => setTimeout(r, 160));
    }
  }, { sel, n });

const timeline = [];
const spoken = []; // { id, start } — 자막(=TTS 문장)이 화면에 나온 시각
let t0 = 0;
let speechEnd = 0;
// 자막 단위 싱크: 새 자막/장면은 이전 문장 음성이 끝난 뒤(+GAP)에만 나온다 → 음성과 자막이 항상 일치
const waitSpeech = async () => {
  const w = speechEnd - Date.now();
  if (w > 0) await sleep(w);
};
const speak = (uid) => {
  const now = Date.now();
  spoken.push({ id: uid, start: +((now - t0) / 1000).toFixed(2) });
  speechEnd = now + ((TTS?.durations[uid] ?? 0) + GAP) * 1000;
};
const scene = async (id) => {
  await waitSpeech();
  timeline.push({ id, title: NAR.scenes[id]?.title ?? '끝', start: +((Date.now() - t0) / 1000).toFixed(1) });
  if (NAR.scenes[id]?.say) speak(`${id}-say`);
};
const cap = async (id, i = 0) => {
  await waitSpeech();
  const [main, sub = ''] = NAR.scenes[id].captions[i];
  await caption(main, sub);
  speak(`${id}-${i}`);
};

let endWall;
if (V === 'v1') {
// ── S0 타이틀 ──
await layout('hidden');
await card('title', true);
await startCapture();
await sleep(300);
t0 = Date.now();
await scene('S0');
await pause(4200);

// ── S1 고객 로그인 → 홈 ──
await card('title', false);
await layout('singleC');
await pause(700);
await scene('S1');
await cap('S1');
await tap(C, { text: '로그인', exact: true }, '로그인');
await pause(2600);

// 숨긴 대행자 화면 로그인 (고객 로그인 뒤에 — 탭 세션 충돌 방지)
await A.evaluate(() => window.__find({ text: '대행자로 로그인' }).click());

// ── S2 매장 상세 → 요청 작성 → 결제 승인 ──
await scene('S2');
await cap('S2', 0);
await tap(C, { text: '성수 베이글 하우스' }, '매장 선택');
await pause(1800);
await tap(C, { text: '대행 요청하기', exact: true }, '대행 요청하기');
await pause(1500);
await cap('S2', 1);
await tap(C, { text: '결제 승인하고 요청하기' }, '결제 승인하고 요청하기', 800);
await pause(2000);

// ── S3 분할: 대행자 수락 → 고객 화면 자동 MATCHED ──
await layout('split');
await pause(800);
await scene('S3');
await cap('S3');
await tap(A, { text: '수락하기', exact: true }, '수락하기', 800);
await pause(2600);

// ── S4 도착 → 순번 갱신 → READY ──
await scene('S4');
await cap('S4', 0);
await tap(A, { text: '현장 도착 인증' }, '현장 도착 인증');
await pause(1300);
await tap(A, { sel: '[aria-label="순번 감소"]' }, '순번 줄이기', 450);
await fastClick(A, '[aria-label="순번 감소"]', 10);
await tap(A, { text: '순번 업데이트 전송' }, '순번 전송', 500);
await pause(1200);
await tap(A, { text: '전송', exact: true }, '예상 입장 시각 전송', 500);
await pause(1300);
await cap('S4', 1);
await tap(A, { text: '합류 준비 완료' }, '합류 준비 완료', 650);
await pause(2300);

// ── S5 양측 완료 확인 → 결제 확정 → 후기 ──
await scene('S5');
await cap('S5', 0);
await tap(A, { text: '입장 완료 처리' }, '입장 완료 처리', 550);
await pause(900);
await tap(C, { text: '합류·완료 확인' }, '합류·완료 확인', 550);
await pause(1800);
await cap('S5', 1);
await tap(C, { sel: '[aria-label="5점"]' }, '별점', 400);
await tap(C, { text: '후기 등록', exact: true }, '후기 등록', 450);
await pause(1500);

// ── S6 관리자: 거래 이력 확인 (관리자 전용 주소) ──
await A.evaluate(() => (location.hash = '#/admin/login'));
await pause(500);
await A.fill('input[type="password"]', 'demo');
await A.evaluate(() => window.__find({ text: '관리자 로그인', exact: true }).click());
await pause(700);
await layout('singleA');
await pause(800);
await scene('S6');
await cap('S6');
await tap(A, { tag: 'tr', text: '#4821' }, '거래 선택', 600);
await pause(2600);

// ── S7 엔딩 ──
await caption('');
await layout('hidden');
await card('end', true);
await scene('S7');
await pause(5000);
await scene('END');
endWall = Date.now() / 1000; // 마지막 정지 화면도 끝까지 유지
} else if (V === 'v2') {
  endWall = await runV2();
} else {
  endWall = await runV3();
}

// ───────── v2 시나리오 (최종 prototype — 피드백 대응 기능) ─────────
async function runV2() {
  // S0 타이틀
  await layout('hidden');
  await card('title', true);
  await startCapture();
  await sleep(300);
  t0 = Date.now();
  await scene('S0');
  await pause(4000);

  // S1 고객 로그인 → 홈 (시범 권역 배너 · 정책/제휴 배지)
  await card('title', false);
  await layout('singleC');
  await pause(700);
  await scene('S1');
  await tap(C, { text: '로그인', exact: true }, '로그인');
  await A.evaluate(() => window.__find({ text: '대행자로 로그인' }).click()); // 숨긴 대행자 화면 (고객 뒤에)
  await pause(1200);
  await cap('S1');
  await point(C, { text: '우리 동네 오픈 알림 신청' }, '시범 권역 안내', 1100);
  await pause(1600);

  // S2 매장 정책: 조건부 허용 매장 → 오픈 예정 매장
  await scene('S2');
  await cap('S2', 0);
  await tap(C, { text: '연남 수제 도넛 공방' }, '조건부 허용 매장');
  await pause(1300);
  await C.evaluate(() => document.querySelector('.card-title')?.closest('.card')?.scrollIntoView({ block: 'center' }));
  await pause(2600);
  await C.evaluate(() => (location.hash = '#/c'));
  await pause(900);
  await cap('S2', 1);
  await tap(C, { text: '성심당 본점' }, '오픈 예정 지역 매장');
  await pause(1300);
  await point(C, { text: '오픈 알림 신청' }, '오픈 알림 신청 (Mock)', 1200);
  await pause(1500);

  // S3 성수 베이글 하우스 요청: 현장 교대 규칙 동의 + 안심 보상
  await C.evaluate(() => (location.hash = '#/c'));
  await pause(800);
  await scene('S3');
  await tap(C, { text: '성수 베이글 하우스' }, '매장 선택');
  await pause(1300);
  await tap(C, { text: '대행 요청하기', exact: true }, '대행 요청하기');
  await pause(1100);
  await cap('S3', 0);
  await C.evaluate(() => window.__find({ tag: 'label', text: '현장 교대 규칙을 확인했고' }).scrollIntoView({ block: 'center' }));
  await pause(1800);
  await tap(C, { tag: 'label', text: '현장 교대 규칙을 확인했고' }, '규칙 동의', 900);
  await pause(1000);
  await cap('S3', 1);
  await C.evaluate(() => {
    const el = [...document.querySelectorAll('.small.muted')].find((e) => e.innerText.includes('안심 보상'));
    el?.scrollIntoView({ block: 'center' });
    if (el) { el.style.outline = '4px solid #FF3B30'; el.style.borderRadius = '8px'; setTimeout(() => (el.style.outline = ''), 3500); }
  });
  await pause(2600);
  await tap(C, { text: '결제 승인하고 요청하기' }, '결제 승인하고 요청하기', 800);
  await pause(1800);

  // S4 분할: 대행자 신뢰 배지 → 수락 → 고객 화면 신뢰 배지
  await layout('split');
  await pause(800);
  await scene('S4');
  await cap('S4', 0);
  await A.evaluate(() => {
    const el = [...document.querySelectorAll('.card')].find((e) => e.innerText.includes('신뢰 단계'));
    if (el) { el.style.outline = '5px solid #FF3B30'; setTimeout(() => (el.style.outline = ''), 3000); }
  });
  await pause(2400);
  await tap(A, { text: '수락하기', exact: true }, '수락하기', 800);
  await pause(1500);
  await cap('S4', 1);
  await C.evaluate(() => {
    const el = [...document.querySelectorAll('.badge')].find((e) => e.innerText.includes('대행자') && /우수|인증|신규/.test(e.innerText));
    el?.scrollIntoView({ block: 'center' });
    if (el) { el.style.outline = '4px solid #FF3B30'; setTimeout(() => (el.style.outline = ''), 3000); }
  });
  await pause(2400);

  // S5 현장 사진·위치 → 도착 인증 → 고객 화면 '현장 도착 인증'
  await scene('S5');
  await cap('S5', 0);
  await tap(A, { text: '현장 사진 찍기' }, '📷 현장 사진 찍기', 800);
  await pause(1000);
  await tap(A, { text: '현장 도착 인증' }, '현장 도착 인증', 650);
  await pause(1500);
  await C.evaluate(() => {
    const el = [...document.querySelectorAll('.badge')].find((e) => e.innerText.includes('현장 도착 인증'));
    el?.scrollIntoView({ block: 'center' });
    if (el) { el.style.outline = '4px solid #FF3B30'; setTimeout(() => (el.style.outline = ''), 3000); }
  });
  await pause(2200);

  // S6 현장 분쟁 신고 → READY → 양측 완료
  await scene('S6');
  await cap('S6', 0);
  await tap(A, { text: '현장 분쟁 신고' }, '⚠ 현장 분쟁 신고', 700);
  await pause(1200);
  await tap(A, { text: '신고 접수', exact: true }, '신고 접수', 700);
  await pause(2200);
  await cap('S6', 1);
  await tap(A, { text: '합류 준비 완료' }, '합류 준비 완료', 600);
  await pause(1500);
  await tap(A, { text: '입장 완료 처리' }, '입장 완료 처리', 500);
  await pause(800);
  await tap(C, { text: '합류·완료 확인' }, '합류·완료 확인', 500);
  await pause(1800);

  // S7 완료 → 다시 요청 · 커뮤니티 (고객 화면 크게)
  await layout('singleC');
  await pause(700);
  await scene('S7');
  await cap('S7', 0);
  await tap(C, { sel: '[aria-label="5점"]' }, '별점', 400);
  await tap(C, { text: '후기 등록', exact: true }, '후기 등록', 450);
  await pause(900);
  await point(C, { text: '대행자에게 다시 요청' }, '같은 대행자에게 다시 요청', 1600);
  await pause(900);
  await cap('S7', 1);
  await tap(C, { text: '커뮤니티에 방문 인증' }, '커뮤니티에 방문 인증', 700);
  await pause(1100);
  await C.fill('textarea', '성수 베이글 오픈런 대행 성공! 입장 직전에 합류해서 바로 들어갔어요 🥯');
  await pause(900);
  await tap(C, { text: '등록', exact: true }, '등록', 600);
  await pause(1600);
  await tap(C, { text: '이벤트', exact: true }, '이벤트', 500);
  await pause(2200);

  // S8 관리자: 현장 분쟁 확인 처리
  await A.evaluate(() => (location.hash = '#/admin/login'));
  await pause(500);
  await A.fill('input[type="password"]', 'demo');
  await A.evaluate(() => window.__find({ text: '관리자 로그인', exact: true }).click());
  await pause(800);
  await A.evaluate(() => window.__find({ text: '분쟁 관리' })?.click());
  await pause(500);
  await layout('singleA');
  await pause(800);
  await scene('S8');
  await cap('S8', 0);
  await tap(A, { tag: 'tr', text: '#4821' }, '현장 분쟁 신고 선택', 700);
  await pause(1200);
  await tap(A, { text: '확인 처리' }, '중재 완료 → 확인 처리', 900);
  await pause(2400);

  // S9 엔딩
  await caption('');
  await layout('hidden');
  await card('end', true);
  await scene('S9');
  await pause(5000);
  await scene('END');
  return Date.now() / 1000;
}

// ───────── v3 시나리오 (IR 발표 영상용 압축 시연 ≈ 80초) ─────────
// 타이틀·엔딩 카드 없음(IR 슬라이드가 대신함). 로그인은 녹화 시작 전에 끝내 둔다.
async function runV3() {
  const hl = (f, finder, ms = 2600) =>
    f.evaluate(({ finder, ms }) => {
      const el = new Function('return ' + finder)()();
      el?.scrollIntoView({ block: 'center' });
      if (el) { el.style.outline = '5px solid #FF3B30'; el.style.outlineOffset = '3px'; el.style.borderRadius = '10px'; setTimeout(() => (el.style.outline = ''), ms); }
    }, { finder: finder.toString(), ms });

  await layout('hidden');
  await C.evaluate(() => window.__find({ text: '로그인', exact: true }).click());
  await sleep(1200);
  await A.evaluate(() => window.__find({ text: '대행자로 로그인' }).click());
  await sleep(1200);
  await layout('singleC');
  await sleep(900);
  await startCapture();
  await sleep(300);
  t0 = Date.now();

  // S1 홈: 시범 권역 배너 · 정책/제휴 배지
  await scene('S1');
  await cap('S1');
  await point(C, { text: '우리 동네 오픈 알림 신청' }, '시범 권역 안내', 1300);
  await hl(C, () => [...document.querySelectorAll('.badge')].find((e) => e.innerText.includes('조건부 허용')), 2400);
  await pause(2200);

  // S2 요청: 규칙 동의 · 안심 보상
  await scene('S2');
  await tap(C, { text: '성수 베이글 하우스' }, '매장 선택', 500);
  await pause(900);
  await tap(C, { text: '대행 요청하기', exact: true }, '대행 요청하기', 500);
  await pause(800);
  await cap('S2', 0);
  await C.evaluate(() => window.__find({ tag: 'label', text: '현장 교대 규칙을 확인했고' }).scrollIntoView({ block: 'center' }));
  await pause(1400);
  await tap(C, { tag: 'label', text: '현장 교대 규칙을 확인했고' }, '규칙 동의', 700);
  await pause(600);
  await cap('S2', 1);
  await hl(C, () => [...document.querySelectorAll('.small.muted')].find((e) => e.innerText.includes('안심 보상')), 3000);
  await pause(1800);
  await tap(C, { text: '결제 승인하고 요청하기' }, '결제 승인하고 요청하기', 600);
  await pause(1200);

  // S3 분할: 신뢰 단계 → 수락
  await layout('split');
  await pause(700);
  await scene('S3');
  await cap('S3', 0);
  await hl(A, () => [...document.querySelectorAll('.card')].find((e) => e.innerText.includes('신뢰 단계')), 2600);
  await pause(2000);
  await tap(A, { text: '수락하기', exact: true }, '수락하기', 600);
  await pause(1000);
  await hl(C, () => [...document.querySelectorAll('.badge')].find((e) => e.innerText.includes('대행자') && /우수|인증|신규/.test(e.innerText)), 2400);
  await pause(1200);

  // S4 도착 인증
  await scene('S4');
  await cap('S4', 0);
  await tap(A, { text: '현장 사진 찍기' }, '📷 현장 사진 찍기', 600);
  await pause(600);
  await tap(A, { text: '현장 도착 인증' }, '현장 도착 인증', 500);
  await pause(1000);
  await hl(C, () => [...document.querySelectorAll('.badge')].find((e) => e.innerText.includes('현장 도착 인증')), 2400);
  await pause(1500);

  // S5 현장 분쟁 신고 → 합류 → 완료
  await scene('S5');
  await cap('S5', 0);
  await tap(A, { text: '현장 분쟁 신고' }, '⚠ 현장 분쟁 신고', 600);
  await pause(800);
  await tap(A, { text: '신고 접수', exact: true }, '신고 접수', 600);
  await pause(1300);
  await cap('S5', 1);
  await tap(A, { text: '합류 준비 완료' }, '합류 준비 완료', 450);
  await pause(1000);
  await tap(A, { text: '입장 완료 처리' }, '입장 완료 처리', 400);
  await pause(600);
  await tap(C, { text: '합류·완료 확인' }, '합류·완료 확인', 400);
  await pause(1300);

  // S6 커뮤니티 (고객 화면 크게)
  await layout('singleC');
  await pause(600);
  await scene('S6');
  await cap('S6', 0);
  await point(C, { text: '대행자에게 다시 요청' }, '같은 대행자에게 다시 요청', 1100);
  await tap(C, { text: '커뮤니티에 방문 인증' }, '커뮤니티에 방문 인증', 500);
  await pause(800);
  await C.fill('textarea', '성수 베이글 오픈런 대행 성공! 입장 직전에 합류해서 바로 들어갔어요 🥯');
  await pause(600);
  await tap(C, { text: '등록', exact: true }, '등록', 500);
  await pause(1400);

  // S7 운영자 중재
  await A.evaluate(() => (location.hash = '#/admin/login'));
  await pause(400);
  await A.fill('input[type="password"]', 'demo');
  await A.evaluate(() => window.__find({ text: '관리자 로그인', exact: true }).click());
  await pause(700);
  await A.evaluate(() => window.__find({ text: '분쟁 관리' })?.click());
  await pause(400);
  await layout('singleA');
  await pause(700);
  await scene('S7');
  await cap('S7', 0);
  await tap(A, { tag: 'tr', text: '#4821' }, '현장 분쟁 신고 선택', 500);
  await pause(800);
  await tap(A, { text: '확인 처리' }, '중재 완료 → 확인 처리', 700);
  await pause(1600);
  await scene('END');
  await caption('');
  await sleep(500);
  return Date.now() / 1000;
}

// ───────── 프레임 → mp4 ─────────
await cdp.send('Page.stopScreencast').catch(() => {});
await context.close();
await browser.close();
// 30fps 고정 시퀀스: 각 출력 프레임 시각에 가장 최근 캡처 프레임을 하드링크
const SEQ = join(RAW, 'seq');
mkdirSync(SEQ, { recursive: true });
const startT = t0 / 1000;
const total = Math.round((endWall - startT) * 30);
let j = 0;
for (let k = 0; k < total; k++) {
  const tk = startT + k / 30;
  while (j + 1 < frames.length && frames[j + 1].t <= tk) j++;
  linkSync(join(FRAMES, frames[j].file), join(SEQ, `${String(k).padStart(6, '0')}.jpg`));
}
const mp4 = join(OUT, `박대기_시연영상${SUF}.mp4`);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '30', '-i', join(SEQ, '%06d.jpg'),
  '-vf', 'format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-movflags', '+faststart', mp4]);
writeFileSync(join(OUT, `timeline${SUF}.json`), JSON.stringify(timeline, null, 2));
writeFileSync(join(OUT, `spoken${SUF}.json`), JSON.stringify(spoken, null, 2));
console.log(`saved ${mp4} (${frames.length} frames)`);

// ───────── TTS 내레이션 합성본 (out/tts 가 있을 때) — 자막이 나온 시각에 그 문장 음성을 배치 ─────────
const startOf = Object.fromEntries(timeline.map((t) => [t.id, t.start]));
if (TTS) {
  const list = spoken.filter((u) => TTS.durations[u.id] !== undefined);
  const inputs = list.flatMap((u) => ['-i', join(TTS_DIR, `${u.id}.wav`)]);
  const delays = list.map((u, i) => `[${i + 1}:a]adelay=${Math.round(u.start * 1000 + 80)}:all=1[a${i}]`).join(';');
  const mix = `${delays};${list.map((_, i) => `[a${i}]`).join('')}amix=inputs=${list.length}:normalize=0,apad[aout]`;
  const ttsMp4 = join(OUT, `박대기_시연영상${SUF}_TTS.mp4`);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp4, ...inputs, '-filter_complex', mix, '-map', '0:v', '-map', '[aout]',
    '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', ttsMp4]);
  console.log(`saved ${ttsMp4} (음성: ${TTS.voice}, 문장 ${list.length}개)`);
}

// ───────── 대본.md (실제 장면 시각으로 갱신) ─────────
const fmt = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const unitText = Object.fromEntries(speechUnits(NAR).map((u) => [u.id, u]));
const rows = spoken.map((u, i) => {
  const unit = unitText[u.id];
  const end = TTS?.durations[u.id] ? u.start + TTS.durations[u.id] : spoken[i + 1]?.start ?? startOf.END;
  return `| **${fmt(u.start)} – ${fmt(end)}** | ${NAR.scenes[unit.scene].title} | ${unit.text} |`;
});
const scriptMd = `# 박대기 시연 영상${SUF ? ` ${V} (최종 prototype)` : ''} 내레이션 대본 (${startOf.END.toFixed(1)}초)

> 이 파일은 \`${SUF ? `VERSION=${V} ` : ''}npm run record\` 할 때 자동으로 다시 만들어집니다. 문구는 \`narration${SUF}.json\` 에서 고치세요.

- **자막 1줄 = 문장 1개**입니다. 각 문장은 그 자막이 화면에 나오는 순간 시작하고, 다음 자막은 앞 문장이 끝난 뒤에 나옵니다.
- 영상: \`out/박대기_시연영상${SUF}.mp4\` (무음) · \`out/박대기_시연영상${SUF}_TTS.mp4\` (macOS ${TTS ? TTS.voice : '-'} 음성)
- 직접 녹음할 때: 무음 영상을 보면서 **자막이 바뀔 때마다 해당 문장을 읽으면** 싱크가 맞습니다.

| 시작 – 끝 (TTS 기준) | 장면 | 읽을 문장 (= 화면 자막) |
|---|---|---|
${rows.join('\n')}

## 이어 읽기

${spoken.map((u) => `> ${unitText[u.id].text}`).join('\n')}
`;
writeFileSync(join(here, `대본${SUF}.md`), scriptMd);
rmSync(RAW, { recursive: true, force: true });
console.table(timeline);
