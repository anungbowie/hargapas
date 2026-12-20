// Cek PWA & base path untuk satu URL: manifest, ikon, SW, offline, 404 aset, deep link, halaman tidak blank.
// Jalankan: node audit/pwa-check.cjs http://localhost:4173/hargapas/  (atau URL live)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const APP = process.argv[2] || 'http://localhost:4173/hargapas/';
const tag = new URL(APP).hostname.replace(/[^a-z0-9]/gi, '_');
const OUT = path.join(__dirname, '..', 'audit-artifacts', 'pwa', tag);
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok, info: String(info) }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info ? '| ' + String(info).slice(0, 250) : ''}`); };

(async () => {
  const browser = await chromium.launch(/^https?:\/\/(localhost|127\.)/.test(APP) ? {} : { proxy: { server: process.env.HTTPS_PROXY } });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const bad = []; const external = []; const errs = [];
  ctx.on('response', (r) => { if (r.status() >= 400) bad.push(`${r.status()} ${r.url()}`); });
  ctx.on('request', (r) => { const u = r.url(); if (!u.startsWith(new URL(APP).origin) && !/^(blob|data):/.test(u)) external.push(u); });
  page.on('pageerror', (e) => errs.push(String(e)));

  // Manifest
  const mres = await page.request.get(new URL('manifest.webmanifest', APP).href);
  const mf = await mres.json().catch(() => null);
  check('Manifest dapat diambil (200, JSON)', mres.status() === 200 && mf, `${mres.status()} ${mres.headers()['content-type']}`);
  if (mf) {
    const base = new URL(APP).pathname;
    check('start_url & scope di bawah base path', mf.start_url === base && mf.scope === base, `start_url=${mf.start_url} scope=${mf.scope} id=${mf.id}`);
    check('name/short_name/display/theme_color/background_color', mf.name && mf.short_name && mf.display === 'standalone' && mf.theme_color && mf.background_color, `${mf.short_name} ${mf.display} ${mf.theme_color} ${mf.background_color}`);
    const need = ['192x192:any', '512x512:any', '512x512:maskable'];
    const have = mf.icons.map((i) => `${i.sizes}:${i.purpose || 'any'}`);
    check('Ikon 192, 512, 512 maskable dideklarasikan', need.every((n) => have.includes(n)), have.join(', '));
    for (const i of mf.icons) {
      const r = await page.request.get(new URL(i.src, new URL('manifest.webmanifest', APP)).href);
      const b = await r.body();
      const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
      check(`Ikon ${i.src} ada & ukurannya sesuai`, r.status() === 200 && `${w}x${h}` === i.sizes, `${r.status()} ${w}x${h}`);
    }
  }
  // Halaman & deep link
  await page.goto(APP);
  await page.waitForTimeout(800);
  check('Halaman tidak blank (root berisi konten)', (await page.locator('#root').innerText()).length > 20, '');
  await page.getByRole('button', { name: 'Lewati' }).click();
  await page.getByRole('button', { name: 'Mulai dengan data contoh' }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(OUT, 'home.png') });
  const sw = await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 20000 }).then(() => true).catch(() => false);
  if (!sw) { await page.reload(); await page.waitForTimeout(1500); }
  const reg = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { scope: r?.scope, active: r?.active?.state, script: r?.active?.scriptURL, controller: !!navigator.serviceWorker.controller }; });
  check('Service worker aktif & mengontrol, scope = base path', reg.active === 'activated' && reg.controller && reg.scope === APP, JSON.stringify(reg));
  // tunggu precache selesai
  await page.waitForTimeout(2500);
  const cacheInfo = await page.evaluate(async () => { const keys = await caches.keys(); let n = 0; for (const k of keys) n += (await (await caches.open(k)).keys()).length; return { keys, n }; });
  check('Precache terisi', cacheInfo.n >= 20, JSON.stringify(cacheInfo));

  const deep = await ctx.newPage();
  await deep.goto(APP + '#/harga');
  await deep.waitForTimeout(800);
  const dt = await deep.locator('body').innerText();
  check('Deep link /#/harga tampil (tab Harga, tidak blank)', dt.includes('Ringkasan harga'), '');
  await deep.screenshot({ path: path.join(OUT, 'deeplink-harga.png') });
  // Path tanpa hash yang tidak ada (refresh di sub-path)
  const sub = await page.request.get(APP + 'tidak-ada');
  check('Info: GET sub-path tak dikenal (tanpa SW)', true, `status ${sub.status()} (hash routing, jadi sub-path tidak dipakai app)`);

  // Offline
  await ctx.setOffline(true);
  await deep.reload();
  await deep.waitForTimeout(1000);
  check('Offline: reload deep link #/harga tetap jalan', (await deep.locator('body').innerText()).includes('Ringkasan harga'), '');
  const off2 = await ctx.newPage();
  await off2.goto(APP + '#/produk/smp-p-kaos').catch((e) => errs.push('offline goto ' + e.message));
  await off2.waitForTimeout(1000);
  check('Offline: tab baru detail produk', await off2.locator('.price-hero').isVisible().catch(() => false), '');
  await off2.screenshot({ path: path.join(OUT, 'offline-detail.png') });
  await ctx.setOffline(false);

  check('Tidak ada respons 4xx/5xx', bad.length === 0, bad.join(', '));
  check('Tidak ada request ke origin lain', external.length === 0, external.join(', '));
  check('Tidak ada error JS', errs.length === 0, errs.join(' | '));
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ url: APP, results, manifest: mf }, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(2); });
