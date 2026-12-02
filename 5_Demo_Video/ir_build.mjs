// 발표 영상 만들기 — IR · TIPS 과제 발표 공용 (슬라이드 + TTS 내레이션 + 압축 시연 영상 → 4분 이내 mp4)
//   준비: VERSION=v3 node tts.mjs && VERSION=v3 npm run record   (압축 시연 out/박대기_시연영상_v3_TTS.mp4)
//   실행: node ir_build.mjs [슬라이드.json] [음성] [속도]   예) node ir_build.mjs tips_slides.json Yuna 160 (기본 ir_slides.json)
//   TIPS 과제 발표: node ir_build.mjs tips_slides.json → out/박대기_TIPS_발표영상.mp4 · out/tips/ · TIPS_대본.md
//   결과: out/박대기_IR_발표영상.mp4 · out/ir/박대기_IR_슬라이드.pdf · out/ir/slides/*.png · IR_대본.md
// 문구·수치는 ir_slides.json 에서 고친다 ([가정] 표시는 예시 수치). macOS say + ffmpeg + Chrome 필요.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import QRCode from 'qrcode';

const here = fileURLToPath(new URL('./', import.meta.url));
const ARGS = process.argv.slice(2);
const SLIDES_FILE = ARGS[0]?.endsWith('.json') ? ARGS.shift() : 'ir_slides.json';
const SRC = JSON.parse(readFileSync(join(here, SLIDES_FILE), 'utf8'));
const M = { key: 'ir', output: '박대기_IR_발표영상', pdf: '박대기_IR_슬라이드', script: 'IR_대본.md', ...SRC.meta };
const OUT = join(here, 'out', M.key);
const SEG = join(OUT, 'seg');
const IMG = join(OUT, 'slides');
const TTS = join(OUT, 'tts');
rmSync(OUT, { recursive: true, force: true });
[SEG, IMG, TTS].forEach((d) => mkdirSync(d, { recursive: true }));

const W = 1920;
const H = 1080;
const VOICE = ARGS[0] ?? 'Yuna';
const RATE = ARGS[1] ?? '160';
const LEAD = 0.35; // 자막이 뜬 뒤 말하기 시작까지
const GAP = 0.45; // 문장 사이
const TAIL = 0.55; // 슬라이드 마지막 문장 뒤
const esc = (t = '') => String(t).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
// [가정] 같은 표시는 주황 배지로
const fx = (t = '') => esc(t).replace(/\[(가정|수정 필요|팀명|이름|역할)\]/g, '<em class="tbd">$1</em>').replace(/\n/g, '<br>');
const MARK = '<svg width="30" height="30" viewBox="0 0 32 32" fill="none"><path d="M8 24V12a8 8 0 1116 0v12" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/><circle cx="16" cy="24" r="3" fill="#fff"/></svg>';
const qr = (url) => QRCode.toDataURL(url, { width: 520, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#191F28', light: '#FFFFFF' } });

const CSS = `
*{box-sizing:border-box}
html,body{margin:0;background:#fff;font-family:'Apple SD Gothic Neo','Noto Sans KR','Malgun Gothic',sans-serif;color:#191F28}
.s{position:relative;width:${W}px;height:${H}px;overflow:hidden;background:#fff;padding:80px 120px 170px;page-break-after:always;display:flex;flex-direction:column;align-items:flex-start}
.s>.tag{align-self:flex-start}
.bd{flex:1;width:100%;display:flex;flex-direction:column;justify-content:center}
.bd>*{margin-top:0!important}
.brand{position:absolute;left:120px;top:44px;display:flex;align-items:center;gap:12px;font-size:26px;font-weight:800;color:#191F28}
.brand i{width:44px;height:44px;border-radius:13px;background:#3182F6;display:inline-flex;align-items:center;justify-content:center}
.pg{position:absolute;right:120px;top:54px;font-size:20px;color:#B0B8C1;font-weight:600}
.tag{display:inline-block;margin-top:56px;padding:10px 26px;border-radius:999px;background:#E8F1FF;color:#3182F6;font-size:26px;font-weight:800}
h1{font-size:56px;letter-spacing:-1.5px;margin:22px 0 0;line-height:1.25}
.tbd{font-style:normal;font-size:.6em;vertical-align:middle;background:#FFF0E5;color:#E8590C;border:1.5px solid #FFC9A3;border-radius:8px;padding:1px 8px;margin:0 4px;font-weight:700;letter-spacing:0}
.src{position:absolute;left:120px;right:120px;bottom:178px;font-size:19px;color:#8B95A1}
.dark .src{color:rgba(255,255,255,.45)}
.c4 .card{padding:50px 38px;min-height:380px}.c4 .card .big{font-size:64px}.c4 .card .lb{font-size:32px}.c4 .card .nt{font-size:25px}
.shots{display:flex;gap:40px}
.shots figure{margin:0}.shots img{width:100%;border-radius:16px;border:2px solid #E5EAF2;box-shadow:0 14px 40px rgba(15,23,42,.12);display:block}
.shots figcaption{margin-top:18px;font-size:25px;color:#6B7684;line-height:1.5}.shots figcaption b{display:block;font-size:31px;color:#191F28;margin-bottom:4px}
.inv{display:flex;gap:60px;align-items:stretch}
.ask{width:600px;flex-shrink:0;border-radius:28px;background:#0F172A;color:#fff;padding:48px 46px}
.ask .al{font-size:28px;color:#9CC3FF;font-weight:700}.ask .av{font-size:96px;font-weight:800;letter-spacing:-2px;margin-top:8px;color:#60B4FF}
.ask .ad{font-size:26px;opacity:.8;margin-top:8px;line-height:1.5}
.ms{margin-top:34px;border-top:1px solid rgba(255,255,255,.14);padding-top:22px;display:flex;flex-direction:column;gap:16px}
.mi{display:flex;justify-content:space-between;gap:20px;font-size:25px}.mi b{color:#9CC3FF;white-space:nowrap}.mi span{text-align:right}
.use{flex:1}.use h3{font-size:36px;margin:6px 0 30px}
.ub{display:flex;align-items:center;gap:26px;margin-bottom:30px}
.ul{width:330px;flex-shrink:0}.ul b{display:block;font-size:31px}.ul span{display:block;font-size:22px;color:#6B7684;margin-top:4px}
.ut{flex:1;height:30px;border-radius:15px;background:#EEF1F5;overflow:hidden}.uf{height:100%;border-radius:15px;background:linear-gradient(90deg,#7DB1FA,#3182F6)}
.uv{width:150px;text-align:right}.uv b{display:block;font-size:34px;color:#3182F6}.uv span{font-size:22px;color:#6B7684}
.s.nocap{padding-bottom:90px}.s.nocap .src{bottom:40px}
.cap{position:absolute;left:0;right:0;bottom:0;height:150px;display:flex;align-items:center;justify-content:center;text-align:center;
     background:linear-gradient(rgba(15,23,42,0),rgba(15,23,42,.92) 38%);color:#fff;font-size:38px;font-weight:700;letter-spacing:-.5px;padding:0 120px;text-shadow:0 2px 8px rgba(0,0,0,.5)}
/* cover / section / closing */
.dark{background:radial-gradient(1200px 700px at 20% 10%,#1E3A5F 0%,#0F172A 62%);color:#fff}
.dark .brand{color:#fff}.dark .pg{color:rgba(255,255,255,.35)}
.dark .tag{background:rgba(49,130,246,.22);color:#9CC3FF}
.cover h1{font-size:92px;letter-spacing:-3px;margin-top:150px}
.cover .sub{font-size:36px;opacity:.8;margin-top:30px}
.cover .team{position:absolute;left:120px;bottom:200px;font-size:40px;opacity:.75}
.section{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding-top:0}
.section h1{font-size:110px;letter-spacing:-3px;margin-top:30px}
.section .sub{font-size:34px;opacity:.7;margin-top:24px}
/* cards */
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:36px;margin-top:70px}
.s h1{max-width:1680px}
.card{border-radius:28px;background:#F7F9FC;border:2px solid #E5EAF2;padding:60px 50px;min-height:440px}
.card .big{font-size:84px;font-weight:800;color:#3182F6;letter-spacing:-2px}
.card .lb{font-size:40px;font-weight:800;margin-top:26px}
.card .nt{font-size:30px;color:#6B7684;margin-top:20px;line-height:1.5}
/* market */
.mk{display:flex;align-items:center;gap:80px;margin-top:40px}
.rings{position:relative;width:640px;height:640px;flex-shrink:0;transform:scale(.8);transform-origin:left center;margin:-64px 0 -64px}
.rings div{position:absolute;border-radius:50%;left:50%;bottom:0;transform:translateX(-50%);display:flex;justify-content:center;padding-top:26px;font-weight:800;font-size:30px}
.mk ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:34px}
.mk li b{display:block;font-size:32px;color:#3182F6}.mk li span{display:block;font-size:52px;font-weight:800;margin-top:4px}.mk li p{margin:6px 0 0;font-size:30px;color:#6B7684}
/* flow */
.flow{display:flex;align-items:stretch;gap:24px;margin-top:90px}
.st{flex:1;border-radius:28px;background:#F7F9FC;border:2px solid #E5EAF2;padding:60px 34px;text-align:center}
.st .ic{font-size:96px}.st .t{font-size:38px;font-weight:800;margin-top:22px}.st .d{font-size:28px;color:#6B7684;margin-top:16px;line-height:1.5}
.ar{display:flex;align-items:center;font-size:48px;color:#B0C9F2}
/* table */
table{width:100%;border-collapse:separate;border-spacing:0;margin-top:46px;font-size:33px}
th{background:#191F28;color:#fff;text-align:left;padding:24px 30px;font-weight:700}
th:first-child{border-radius:16px 0 0 0}th:last-child{border-radius:0 16px 0 0}
td{padding:28px 30px;border-bottom:2px solid #EEF1F5}
td:first-child{font-weight:800;width:25%}td:last-child{color:#3182F6;font-weight:700;width:30%}
/* matrix */
.mx{display:flex;gap:70px;margin-top:30px}
.plane{position:relative;width:1000px;height:600px;flex-shrink:0;border-radius:24px;background:#F7F9FC;border:2px solid #E5EAF2}
.plane:before{content:'';position:absolute;left:50%;top:30px;bottom:30px;border-left:2px dashed #D1D6DB}
.plane:after{content:'';position:absolute;top:50%;left:30px;right:30px;border-top:2px dashed #D1D6DB}
.ax{position:absolute;font-size:22px;color:#8B95A1;font-weight:700}
.pt{position:absolute;transform:translate(-50%,-50%);padding:16px 24px;border-radius:16px;background:#fff;border:2px solid #D1D6DB;font-size:28px;font-weight:800;white-space:nowrap;z-index:2}
.pt.me{background:#3182F6;border-color:#3182F6;color:#fff;font-size:36px;box-shadow:0 10px 30px rgba(49,130,246,.35)}
.side h3{font-size:38px;margin:20px 0 28px}.side li{font-size:33px;margin:0 0 26px;font-weight:700}.side .nt{font-size:24px;color:#8B95A1;margin-top:30px}
/* bm */
.bm{display:flex;gap:60px;margin-top:56px}
.unit{width:640px;flex-shrink:0;border-radius:28px;background:#0F172A;color:#fff;padding:52px 48px}
.unit h3{margin:0 0 30px;font-size:34px;color:#9CC3FF}
.unit .r{display:flex;justify-content:space-between;font-size:36px;padding:24px 0;border-bottom:1px solid rgba(255,255,255,.12)}
.unit .r:last-child{border:0;color:#60B4FF;font-weight:800}
.streams{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:26px}
.sm{border-radius:24px;border:2px solid #E5EAF2;background:#F7F9FC;padding:38px 34px}
.sm.now{border-color:#3182F6;background:#EEF5FF}
.sm b{font-size:36px}.sm p{font-size:27px;color:#6B7684;margin:12px 0 0;line-height:1.5}
.sm i{font-style:normal;font-size:20px;background:#3182F6;color:#fff;border-radius:8px;padding:2px 10px;margin-left:10px;vertical-align:middle}
/* roadmap */
.rm{position:relative;display:grid;grid-template-columns:repeat(4,1fr);gap:28px;margin-top:40px!important}
.rm:before{content:'';position:absolute;left:0;right:0;top:-34px;height:6px;border-radius:3px;background:linear-gradient(90deg,#B0C9F2,#3182F6)}
.ph{border-radius:24px;background:#F7F9FC;border:2px solid #E5EAF2;padding:44px 36px;min-height:380px}
.ph .w{font-size:27px;color:#3182F6;font-weight:800}.ph .t{font-size:40px;font-weight:800;margin-top:18px}.ph .d{font-size:29px;color:#6B7684;margin-top:16px;line-height:1.5}
/* closing */
.cl{display:flex;gap:70px;margin-top:50px;align-items:flex-start}
.tm{flex:1;display:grid;grid-template-columns:1fr 1fr;gap:22px}
.mb{border-radius:22px;background:rgba(255,255,255,.07);border:1.5px solid rgba(255,255,255,.12);padding:28px}
.mb{padding:36px 30px}.mb b{font-size:36px;display:block}.mb span{font-size:27px;opacity:.7;display:block;margin-top:8px}
.qrs{display:flex;gap:40px}
.q{text-align:center;font-size:24px;font-weight:700}
.q img{width:290px;height:290px;border-radius:18px;background:#fff;padding:12px;display:block;margin-bottom:14px}
`;

async function body(s, i, total) {
  const head = `<div class="brand"><i>${MARK}</i>박대기</div><div class="pg">${i}/${total}</div>`;
  const tag = s.tag ? `<div class="tag">${esc(s.tag)}</div>` : '';
  switch (s.type) {
    case 'cover':
      return { cls: 'dark cover', html: `${head}${tag}<h1>${fx(s.title)}</h1><div class="sub">${fx(s.sub)}</div><div class="team">${fx(SRC.meta.team)}</div>` };
    case 'section':
      return { cls: 'dark section', html: `${head}${tag}<h1>${fx(s.title)}</h1><div class="sub">${fx(s.sub)}</div>` };
    case 'cards':
      return { cls: '', html: `${head}${tag}<h1>${fx(s.title)}</h1><div class="cards${s.cards.length > 3 ? ' c4' : ''}" style="grid-template-columns:repeat(${s.cards.length},1fr)">${s.cards.map((c) => `<div class="card"><div class="big">${fx(c.big)}</div><div class="lb">${fx(c.label)}</div><div class="nt">${fx(c.note)}</div></div>`).join('')}</div>` };
    case 'shots': {
      const n = s.shots.length;
      const w = Math.floor((1680 - 40 * (n - 1)) / n);
      const imgs = s.shots.map((x) => `<figure style="width:${w}px"><img src="data:image/png;base64,${readFileSync(join(here, x.file)).toString('base64')}"><figcaption><b>${fx(x.t)}</b>${fx(x.d)}</figcaption></figure>`).join('');
      return { cls: '', html: `${head}${tag}<h1>${fx(s.title)}</h1><div class="shots">${imgs}</div>` };
    }
    case 'invest': {
      const max = Math.max(...s.usage.map((u) => u.pct));
      const bars = s.usage.map((u) => `<div class="ub"><div class="ul"><b>${fx(u.t)}</b><span>${fx(u.d)}</span></div><div class="ut"><div class="uf" style="width:${(u.pct / max) * 100}%"></div></div><div class="uv"><b>${u.pct}%</b><span>${fx(u.amt)}</span></div></div>`).join('');
      const ms = s.milestones.map((m) => `<div class="mi"><b>${fx(m.k)}</b><span>${fx(m.v)}</span></div>`).join('');
      return { cls: '', html: `${head}${tag}<h1>${fx(s.title)}</h1><div class="inv"><div class="ask"><div class="al">${fx(s.ask.label)}</div><div class="av">${fx(s.ask.amount)}</div><div class="ad">${fx(s.ask.detail)}</div><div class="ms">${ms}</div></div><div class="use"><h3>투자금 사용처</h3>${bars}</div></div>` };
    }
    case 'market': {
      const sz = [640, 450, 260];
      const bg = ['#E8F1FF', '#B9D4FB', '#3182F6'];
      const fg = ['#3182F6', '#1660C8', '#fff'];
      return { cls: '', html: `${head}${tag}<h1>${fx(s.title)}</h1><div class="mk"><div class="rings">${s.rings.map((r, k) => `<div style="width:${sz[k]}px;height:${sz[k]}px;background:${bg[k]};color:${fg[k]}">${r.k}</div>`).join('')}</div><ul>${s.rings.map((r) => `<li><b>${r.k}</b><span>${fx(r.v)}</span><p>${fx(r.d)}</p></li>`).join('')}</ul></div>` };
    }
    case 'flow':
      return { cls: '', html: `${head}${tag}<h1>${fx(s.title)}</h1><div class="flow">${s.steps.map((x, k) => `${k ? '<div class="ar">›</div>' : ''}<div class="st"><div class="ic">${x.icon}</div><div class="t">${fx(x.t)}</div><div class="d">${fx(x.d)}</div></div>`).join('')}</div>` };
    case 'table':
      return { cls: '', html: `${head}${tag}<h1>${fx(s.title)}</h1><table><tr>${s.head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${s.rows.map((r) => `<tr>${r.map((c) => `<td>${fx(c)}</td>`).join('')}</tr>`).join('')}</table>` };
    case 'matrix': {
      const pts = s.points.map((p) => `<div class="pt${p.me ? ' me' : ''}" style="left:${p.x * 100}%;top:${(1 - p.y) * 100}%">${esc(p.name)}</div>`).join('');
      const ax = `<div class="ax" style="left:30px;bottom:-40px">← ${esc(s.x[0])}</div><div class="ax" style="right:30px;bottom:-40px">${esc(s.x[1])} →</div><div class="ax" style="left:24px;top:16px">↑ ${esc(s.y[1])}</div><div class="ax" style="left:24px;bottom:16px">↓ ${esc(s.y[0])}</div>`;
      return { cls: '', html: `${head}${tag}<h1>${fx(s.title)}</h1><div class="mx" style="margin-top:70px"><div class="plane">${ax}${pts}</div><div class="side"><h3>박대기의 진입장벽</h3><ul style="padding-left:30px;margin:0">${s.bullets.map((b) => `<li>${fx(b)}</li>`).join('')}</ul><div class="nt">${fx(s.note)}</div></div></div>` };
    }
    case 'bm':
      return { cls: '', html: `${head}${tag}<h1>${fx(s.title)}</h1><div class="bm"><div class="unit"><h3>${fx(s.unit.title)}</h3>${s.unit.rows.map(([k, v]) => `<div class="r"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div><div class="streams">${s.streams.map((x) => `<div class="sm${x.now ? ' now' : ''}"><b>${fx(x.t)}</b>${x.now ? '<i>현재</i>' : ''}<p>${fx(x.d)}</p></div>`).join('')}</div></div>` };
    case 'roadmap':
      return { cls: '', html: `${head}${tag}<h1>${fx(s.title)}</h1><div class="rm">${s.phases.map((p) => `<div class="ph"><div class="w">${fx(p.when)}</div><div class="t">${fx(p.t)}</div><div class="d">${fx(p.d)}</div></div>`).join('')}</div>` };
    case 'closing': {
      const [a, b] = await Promise.all([qr(SRC.meta.demo_url), qr(SRC.meta.survey_url)]);
      return { cls: 'dark', html: `${head}${tag}<h1>${fx(s.title)}</h1><div class="cl"><div class="tm">${s.team.map((m) => `<div class="mb"><b>${fx(m.name)}</b><span>${fx(m.role)}</span></div>`).join('')}</div><div class="qrs"><div class="q"><img src="${a}">시연 체험</div><div class="q"><img src="${b}">의견 설문</div></div></div>` };
    }
  }
  throw new Error('unknown slide type ' + s.type);
}

// ───────── 1) 슬라이드 렌더링 (자막 없는 원본 + 문장별 자막판) ─────────
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: [`--window-size=${W},${H}`] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
const slides = SRC.slides.filter((s) => s.type !== 'video');
const bodies = [];
for (const [k, s] of slides.entries()) {
  const b = await body(s, k + 1, slides.length);
  if (s.src) b.html += `<div class="src">${fx(s.src)}</div>`; // 출처 각주
  bodies.push(b);
}
const wrap = (b) => (/cover|section/.test(b.cls) ? b.html : b.html.replace('</h1>', '</h1><div class="bd">') + '</div>');
const render = async (b, capText, file) => {
  await page.setContent(`<style>${CSS}</style><div class="s ${b.cls}">${wrap(b)}${capText ? `<div class="cap">${esc(capText)}</div>` : ''}</div>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: file, clip: { x: 0, y: 0, width: W, height: H } });
};
const PDF_ONLY = M.video === false; // IR 발표 자료처럼 영상 없이 PDF·이미지만 만들 때
if (PDF_ONLY) bodies.forEach((b) => (b.cls += ' nocap'));
const shots = {}; // slide id → [png per sentence]
for (const [k, s] of slides.entries()) {
  await render(bodies[k], '', join(IMG, `${String(k + 1).padStart(2, '0')}_${s.id}.png`));
  shots[s.id] = [];
  for (const [j, line] of (PDF_ONLY ? [] : s.say).entries()) {
    const f = join(SEG, `${s.id}_${j}.png`);
    await render(bodies[k], line, f);
    shots[s.id].push(f);
  }
}
// PDF (자막 없음, 편집·배포용)
await page.setContent(`<style>${CSS}@page{size:${W}px ${H}px;margin:0}</style>${bodies.map((b) => `<div class="s ${b.cls}">${wrap(b)}</div>`).join('')}`);
await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: join(OUT, `${M.pdf}.pdf`), width: `${W}px`, height: `${H}px`, printBackground: true });
await browser.close();
if (PDF_ONLY) {
  rmSync(SEG, { recursive: true, force: true });
  rmSync(TTS, { recursive: true, force: true });
  if (M.copyTo) {
    const dest = join(here, M.copyTo);
    mkdirSync(dest, { recursive: true });
    execFileSync('cp', [join(OUT, `${M.pdf}.pdf`), join(dest, `${M.pdf}.pdf`)]);
  }
  console.log(`saved out/${M.key}/${M.pdf}.pdf (${slides.length}장)${M.copyTo ? ` → ${M.copyTo}/` : ''}`);
  process.exit(0);
}

// ───────── 2) 문장별 TTS → 슬라이드 구간 영상 ─────────
const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], { encoding: 'utf8' }).trim());
const ENC = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-color_range', 'tv', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2'];
const parts = [];
const script = [];
let clock = 0;
for (const s of SRC.slides) {
  if (s.type === 'video') {
    const src = join(here, s.file);
    if (!existsSync(src)) throw new Error(`시연 영상이 없습니다: ${s.file} (VERSION=v3 npm run record 먼저)`);
    const out = join(SEG, `${s.id}.mp4`);
    // 시연 영상은 JPEG(풀 레인지, yuvj420p) 프레임으로 만들어져 슬라이드 구간과 색 범위가 다름 → 일반 범위(tv)로 맞춰야 일부 플레이어에서 멈춤·검은 화면이 생기지 않음
    ff(['-i', src, '-vf', `scale=${W}:${H}:out_range=tv,fps=30,format=yuv420p`, ...ENC, out]);
    const d = dur(out);
    script.push(`| ${fmt(clock)} – ${fmt(clock + d)} | 시연 (${s.file}) | 시연 영상 내레이션 — 대본_v3.md 참고 |`);
    clock += d;
    parts.push(out);
    continue;
  }
  for (const [j, line] of s.say.entries()) {
    const aiff = join(TTS, `${s.id}_${j}.aiff`);
    const wav = join(TTS, `${s.id}_${j}.wav`);
    execFileSync('say', ['-v', VOICE, '-r', String(RATE), '-o', aiff, line]);
    ff(['-i', aiff, '-ar', '48000', '-ac', '2', wav]);
    const a = dur(wav);
    const lead = j === 0 ? LEAD + 0.3 : LEAD;
    const total = +(lead + a + (j === s.say.length - 1 ? TAIL : GAP)).toFixed(2);
    const out = join(SEG, `${s.id}_${j}.mp4`);
    ff(['-loop', '1', '-framerate', '30', '-t', String(total), '-i', shots[s.id][j], '-i', wav,
      '-filter_complex', `[1:a]adelay=${Math.round(lead * 1000)}:all=1,apad[a]`, '-map', '0:v', '-map', '[a]', '-t', String(total), ...ENC, out]);
    script.push(`| ${fmt(clock)} – ${fmt(clock + total)} | ${esc(s.tag ?? s.id)} | ${line} |`);
    clock += total;
    parts.push(out);
  }
}
function fmt(t) {
  return `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
}

// ───────── 3) 이어 붙이기 ─────────
const list = join(SEG, 'list.txt');
writeFileSync(list, parts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'));
const final = join(here, 'out', `${M.output}.mp4`);
ff(['-f', 'concat', '-safe', '0', '-i', list, ...ENC, '-movflags', '+faststart', final]);
const total = dur(final);
writeFileSync(join(here, M.script), `# ${M.output} 대본 (${fmt(total)})

> \`node ir_build.mjs ${SLIDES_FILE}\` 실행 시 자동 생성. 문구·수치는 \`${SLIDES_FILE}\`, 시연 부분은 \`narration_v3.json\` 에서 고칩니다. **[가정]** 은 예시 수치입니다.

| 시각 | 슬라이드 | 내레이션 (= 자막) |
|---|---|---|
${script.join('\n')}
`);
console.log(`saved ${final} (${fmt(total)}) · slides ${slides.length} · PDF out/${M.key}/${M.pdf}.pdf`);
if (total > 240) console.warn(`⚠ 4분을 넘었습니다. ${SLIDES_FILE} 의 문장을 줄이세요.`);
