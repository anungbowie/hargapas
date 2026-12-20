// Render ikon PNG dari SVG memakai Chromium (dijalankan sekali saat dev, hasil di-commit).
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
import { writeFileSync } from 'node:fs';

const svg = (maskable) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5b21b6"/><stop offset=".55" stop-color="#7c3aed"/><stop offset="1" stop-color="#a855f7"/></linearGradient>
  <radialGradient id="l" cx=".85" cy=".1" r=".5"><stop offset="0" stop-color="#c6f432" stop-opacity=".7"/><stop offset="1" stop-color="#c6f432" stop-opacity="0"/></radialGradient></defs>
  <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="url(#g)"/>
  <rect width="512" height="512" rx="${maskable ? 0 : 112}" fill="url(#l)"/>
  <g transform="${maskable ? 'translate(256 256) scale(.72) translate(-256 -256)' : ''}">
    <rect x="96" y="120" width="320" height="272" rx="72" fill="#c6f432"/>
    <text x="256" y="300" font-family="Arial,Helvetica,sans-serif" font-size="150" font-weight="900" text-anchor="middle" fill="#2e1065">Rp</text>
    <path d="M380 92l10 26 26 10-26 10-10 26-10-26-26-10 26-10z" fill="#fff"/>
  </g>
</svg>`;

const browser = await chromium.launch();
const page = await browser.newPage();
for (const [name, size, mask] of [['icons/icon-192.png', 192, false], ['icons/icon-512.png', 512, false], ['icons/maskable-512.png', 512, true], ['apple-touch-icon.png', 180, true]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0">${svg(mask).replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  writeFileSync(`public/${name}`, await page.screenshot({ omitBackground: false, clip: { x: 0, y: 0, width: size, height: size } }));
  console.log('wrote', name);
}
await browser.close();
