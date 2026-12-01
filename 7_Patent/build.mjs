// 특허 제안서(발명내용설명서) PDF 만들기
//   node 7_Patent/build.mjs   → 7_Patent/박대기_특허제안서.pdf
// 본문은 content.mjs, 도면은 figures.mjs 에서 고친다. (Chrome 으로 HTML → A4 PDF)
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '../5_Demo_Video/node_modules/playwright-core/index.mjs';
import { HTML } from './content.mjs';

const here = fileURLToPath(new URL('./', import.meta.url));
const out = join(here, '박대기_특허제안서.pdf');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.setContent(HTML, { waitUntil: 'load' });
await page.evaluate(() => document.fonts.ready);
await page.pdf({
  path: out, format: 'A4', printBackground: true,
  margin: { top: '22mm', bottom: '20mm', left: '20mm', right: '20mm' },
  displayHeaderFooter: true,
  headerTemplate: '<div style="font-size:7.5px;color:#8B95A1;width:100%;padding:0 20mm;text-align:right;font-family:sans-serif">박대기 특허 제안서 (발명내용설명서) · 대외비</div>',
  footerTemplate: '<div style="font-size:8px;color:#8B95A1;width:100%;text-align:center;font-family:sans-serif"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',
});
await browser.close();
console.log('saved', out);
