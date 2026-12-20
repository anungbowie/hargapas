// Uji alur update PWA: sajikan v1 (salinan dist), lalu ganti ke v2 (salinan dist yang index.html + revisi precache di sw.js diubah),
// pastikan muncul "Versi baru tersedia" + "Perbarui", dan klik Perbarui memuat v2.
// Tidak mengubah dist/ asli. Jalankan: node audit/update-flow.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const TMP = process.env.TMPDIR_AUDIT || fs.mkdtempSync('/tmp/hargapas-update-');
const OUT = path.join(ROOT, 'audit-artifacts', 'update-flow');
fs.mkdirSync(OUT, { recursive: true });
const v1 = path.join(TMP, 'v1'); const v2 = path.join(TMP, 'v2');
fs.rmSync(v1, { recursive: true, force: true }); fs.rmSync(v2, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'dist'), v1, { recursive: true });
fs.cpSync(path.join(ROOT, 'dist'), v2, { recursive: true });
// v2: tandai index.html & perbarui revisi precache-nya di sw.js
const idx2 = fs.readFileSync(path.join(v2, 'index.html'), 'utf8').replace('<head>', '<head>\n    <meta name="audit-version" content="v2" />');
fs.writeFileSync(path.join(v2, 'index.html'), idx2);
const newRev = crypto.createHash('md5').update(idx2).digest('hex');
const sw2 = fs.readFileSync(path.join(v2, 'sw.js'), 'utf8').replace(/(url:"index\.html",revision:")[0-9a-f]+"/, `$1${newRev}"`);
fs.writeFileSync(path.join(v2, 'sw.js'), sw2);

let current = v1;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json' };
const log404 = [];
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (!u.pathname.startsWith('/hargapas/')) { res.writeHead(404); return res.end(); }
  let p = u.pathname.slice('/hargapas/'.length) || 'index.html';
  const f = path.join(current, p);
  if (!f.startsWith(current) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { log404.push(u.pathname); res.writeHead(404); return res.end('nf'); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': p === 'sw.js' || p === 'index.html' ? 'no-cache' : 'max-age=31536000' });
  fs.createReadStream(f).pipe(res);
});

const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); };

server.listen(4181, async () => {
  const APP = 'http://localhost:4181/hargapas/';
  const browser = await chromium.launch();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true });
    const page = await ctx.newPage();
    await page.goto(APP);
    await page.getByRole('button', { name: 'Lewati' }).click();
    await page.getByRole('button', { name: 'Mulai dengan data contoh' }).click();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 }).catch(() => {});
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15000 });
    const offlineToast = await page.getByText('App siap dipakai offline').count();
    check('v1 terpasang, SW mengontrol halaman', true, `toast offline-ready terlihat saat ini: ${offlineToast > 0}`);
    check('v1 tidak punya penanda v2', (await page.locator('meta[name=audit-version]').count()) === 0);

    current = v2; // deploy versi baru
    // picu pengecekan update lewat kode app (listener visibilitychange di UpdatePrompt)
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const shown = await page.getByText('Versi baru tersedia').waitFor({ timeout: 20000 }).then(() => true).catch(() => false);
    await page.screenshot({ path: path.join(OUT, 'banner-versi-baru.png') });
    check('Banner "Versi baru tersedia" muncul', shown);
    check('Tombol "Perbarui" ada', (await page.getByRole('button', { name: /Perbarui/ }).count()) === 1);
    // Sebelum klik, halaman masih v1
    check('Sebelum klik Perbarui masih v1', (await page.locator('meta[name=audit-version]').count()) === 0);
    const nav = page.waitForEvent('framenavigated', { timeout: 20000 }).then(() => true).catch(() => false);
    await page.getByRole('button', { name: /Perbarui/ }).click();
    const reloaded = await nav;
    await page.waitForLoadState('load');
    await page.waitForTimeout(800);
    const v = await page.locator('meta[name=audit-version]').getAttribute('content').catch(() => null);
    check('Klik Perbarui me-reload ke v2', reloaded && v === 'v2', `reload=${reloaded} meta=${v}`);
    check('Data tetap ada setelah update', (await page.locator('.product-card').count()) > 0, `${await page.locator('.product-card').count()} produk`);
    check('Banner hilang setelah update', (await page.getByText('Versi baru tersedia').count()) === 0);
    await page.screenshot({ path: path.join(OUT, 'setelah-update.png') });
    check('Tidak ada 404 selama alur update', log404.length === 0, log404.join(','));
  } catch (e) { check('update-flow error', false, e.message); }
  await browser.close();
  server.close();
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  fs.rmSync(TMP, { recursive: true, force: true });
});
