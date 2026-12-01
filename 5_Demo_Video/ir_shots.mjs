// IR 발표 자료용 실제 프로토타입 화면 캡처 → out/ir_shots/*.png
//   node ir_shots.mjs   (APP_URL 기본 https://parkdaegi.pages.dev)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const APP = process.env.APP_URL ?? 'https://parkdaegi.pages.dev';
const OUT = fileURLToPath(new URL('./out/ir_shots/', import.meta.url));
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--window-size=1440,900'] });

async function session(role) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
  const p = await ctx.newPage();
  await p.goto(`${APP}/#/login`);
  await p.waitForSelector('button');
  const click = (t, exact = false) =>
    p.evaluate(({ t, exact }) => [...document.querySelectorAll('button')].find((b) => (exact ? b.innerText.trim() === t : b.innerText.includes(t))).click(), { t, exact });
  if (role === 'agent') {
    await click('대행자', true);
    await sleep(400);
    await click('대행자로 로그인');
  } else await click('로그인', true);
  await sleep(1500);
  await p.addStyleTag({ content: '.demo,.screen-tag{display:none!important}' });
  return p;
}
const shot = async (p, name) => {
  await sleep(900);
  await p.addStyleTag({ content: '.demo,.screen-tag{display:none!important}' });
  await p.screenshot({ path: join(OUT, `${name}.png`) });
  console.log('shot', name);
};

const c = await session('customer');
await shot(c, '1_home');
await c.evaluate(() => (location.hash = '#/c/stores/s2'));
await shot(c, '2_policy');
await c.evaluate(() => (location.hash = '#/community'));
await shot(c, '4_community');
const a = await session('agent');
await shot(a, '3_agent');
await browser.close();
