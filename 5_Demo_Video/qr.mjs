// QR 이미지 만들기
//   node qr.mjs <URL> [파일이름] [제목]
//   예) node qr.mjs https://parkdaegi.pages.dev 시연링크 "박대기 시연 체험하기"
// 결과: out/qr/<파일이름>.png (QR만, 1024px)  ·  out/qr/<파일이름>_카드.png (제목 + QR + 주소, 1200×1400 — 발표 슬라이드·안내문용)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const [url, name = 'qr', title = '박대기 시연 체험하기'] = process.argv.slice(2);
if (!url) {
  console.error('사용법: node qr.mjs <URL> [파일이름] [제목]');
  process.exit(1);
}
const dir = fileURLToPath(new URL('./out/qr/', import.meta.url));
mkdirSync(dir, { recursive: true });
const png = join(dir, `${name}.png`);
await QRCode.toFile(png, url, { width: 1024, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#191F28', light: '#FFFFFF' } });
console.log('QR      :', png);

// 카드 버전: Chrome 으로 HTML 을 그려 PNG 저장 (한글 글꼴·디자인 일관)
const { chromium } = await import('playwright-core');
const qrData = await QRCode.toDataURL(url, { width: 900, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#191F28', light: '#FFFFFF' } });
const host = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
const shown = host.length > 42 ? `${new URL(url).hostname}/…` : host; // 긴 주소(구글폼 등)는 줄여서 표시
const mark = '<svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M8 24V12a8 8 0 1116 0v12" stroke="#3182F6" stroke-width="2.5" stroke-linecap="round"/><circle cx="16" cy="24" r="3" fill="#3182F6"/></svg>';
const html = `<!doctype html><html style="margin:0;overflow:hidden;background:#fff"><body style="margin:0;width:1200px;height:1400px;overflow:hidden;font-family:'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif;background:#fff">
  <div style="height:250px;background:linear-gradient(135deg,#1E3A5F,#3182F6);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center">
    <div style="display:flex;align-items:center;gap:16px;font-size:44px;font-weight:800;opacity:.95"><span style="width:52px;height:52px;border-radius:15px;background:#fff;display:inline-flex;align-items:center;justify-content:center">${mark}</span>박대기</div>
    <div style="font-size:66px;font-weight:800;letter-spacing:-1.5px;margin-top:10px">${title}</div>
  </div>
  <div style="display:flex;justify-content:center;margin-top:50px"><img src="${qrData}" style="width:900px;height:900px"></div>
  <div style="text-align:center;font-size:40px;font-weight:700;color:#191F28;margin-top:36px">${shown}</div>
  <div style="text-align:center;font-size:30px;color:#8B95A1;margin-top:14px">휴대폰 카메라로 스캔하세요 · PC·휴대폰 모두 가능</div>
</body></html>`;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--window-size=1200,1400'] }); // 창이 작으면 캡처가 이어 붙여짐
const page = await browser.newPage({ viewport: { width: 1200, height: 1400 } });
await page.setContent(html);
const card = join(dir, `${name}_카드.png`);
await page.screenshot({ path: card, clip: { x: 0, y: 0, width: 1200, height: 1400 } });
await browser.close();
console.log('QR 카드 :', card);
