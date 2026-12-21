// Uji alur utama di Chromium headless (jalankan: npm run build && npx vite preview --port 4173, lalu node e2e/smoke.cjs)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const APP = process.env.APP_URL || 'http://localhost:4173/hargapas/';
const OUT = process.env.OUT || path.join(__dirname, '..', 'audit-artifacts', 'tmp');
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok, info }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); };

(async () => {
  const remote = !/^https?:\/\/(localhost|127\.)/.test(APP);
  const browser = await chromium.launch(remote && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, isMobile: true, hasTouch: true, ignoreHTTPSErrors: remote });
  const page = await ctx.newPage();
  const errs = [];
  const external = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  page.on('request', (r) => { if (!r.url().startsWith(new URL(APP).origin) && !r.url().startsWith('blob:') && !r.url().startsWith('data:')) external.push(r.url()); });

  await page.goto(APP);
  await page.getByText('Lewati').click();
  await page.getByText('Mulai dari kosong').click();
  await page.waitForTimeout(400);
  check('Mulai kosong: tidak ada produk contoh', (await page.locator('.product-card').count()) === 0);

  // Tambah bahan
  await page.getByRole('tab', { name: /Bahan/ }).click();
  await page.getByRole('button', { name: /Tambah bahan/ }).click();
  await page.getByLabel('Nama bahan').fill('Tepung <script>alert(1)</script>');
  await page.getByLabel('Satuan beli').selectOption('kg');
  await page.getByLabel(/Harga per/).fill('12.000');
  await page.getByRole('button', { name: 'Simpan bahan' }).click();
  await page.waitForTimeout(300);
  check('Tambah bahan tampil di daftar', await page.getByText('Tepung <script>alert(1)</script>').isVisible());

  // Tambah produk: 500 gr tepung per batch 10 pcs, upah 1.000/unit, kemasan 500 -> bahan 600/unit
  await page.getByRole('tab', { name: /Produk/ }).click();
  await page.getByRole('button', { name: /Tambah produk/ }).first().click();
  await page.getByLabel('Nama produk').fill('Roti "Uji" & <b>tebal</b>');
  await page.getByLabel('Hasil per batch').fill('10');
  await page.getByRole('button', { name: /Lanjut/ }).click();
  await page.getByLabel('Tambah bahan dari daftar').selectOption({ index: 1 });
  await page.getByLabel('Jumlah pakai').fill('500');
  await page.getByRole('button', { name: /Lanjut/ }).click();
  await page.getByRole('button', { name: 'Upah per unit' }).click();
  await page.getByLabel(/Upah per porsi/).fill('1000');
  await page.getByRole('button', { name: /Lanjut/ }).click();
  await page.getByLabel('Kemasan per unit').fill('500');
  await page.getByRole('button', { name: /Lanjut/ }).click();
  const hppText = await page.locator('.sb-value').first().innerText();
  // HPP = 600 + 1000 + 500 = 2100 (overhead 0 karena mulai kosong)
  check('HPP real-time di bar bawah = Rp 2.100', hppText.replace(/\s/g, ' ') === 'Rp 2.100', hppText);
  const priceText = await page.locator('.sb-value.big').innerText();
  // margin 40% -> 3500, pembulatan default r500 -> 3500
  check('Harga real-time = Rp 3.500', priceText.replace(/\s/g, ' ') === 'Rp 3.500', priceText);
  // Input tidak valid tidak boleh lolos
  await page.getByLabel('Target margin').fill('-5');
  check('Input negatif ditolak', await page.getByText('Tidak boleh negatif').isVisible());
  // error didaftarkan lewat effect; beri waktu satu render
  const simpanBtn = page.getByRole('button', { name: /Simpan produk/ });
  let disabled = false;
  for (let i = 0; i < 20 && !disabled; i++) { disabled = await simpanBtn.isDisabled(); if (!disabled) await page.waitForTimeout(100); }
  check('Tombol simpan nonaktif saat ada error', disabled);
  await page.getByLabel('Target margin').fill('40');
  await page.getByRole('button', { name: /Simpan produk/ }).click();
  await page.waitForTimeout(400);
  check('Detail produk terbuka setelah simpan', await page.locator('.price-hero').isVisible());
  check('Nama dengan HTML tampil sebagai teks (XSS aman)', await page.getByRole('heading', { name: 'Roti "Uji" & <b>tebal</b>' }).isVisible());

  // Salin WA
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: /Salin teks WA/ }).click();
  const wa = await page.evaluate(() => navigator.clipboard.readText());
  check('Teks WA berisi harga eceran', wa.includes('Eceran: Rp 3.500'), JSON.stringify(wa.slice(0, 120)));

  // PDF (di bawah CSP ketat)
  const [pdfDl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.getByRole('button', { name: /PDF kartu HPP/ }).click()]);
  const pdfPath = path.join(OUT, await pdfDl.suggestedFilename());
  await pdfDl.saveAs(pdfPath);
  check('PDF kartu HPP terunduh', fs.statSync(pdfPath).size > 2000, path.basename(pdfPath));

  // Excel
  await page.goto(APP + '#/harga');
  await page.waitForTimeout(400);
  const [xDl] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.getByRole('button', { name: /Excel/ }).click()]);
  const xPath = path.join(OUT, await xDl.suggestedFilename());
  await xDl.saveAs(xPath);
  check('Excel terunduh', fs.statSync(xPath).size > 2000, path.basename(xPath));

  // Backup
  await page.goto(APP + '#/backup');
  await page.waitForTimeout(300);
  const [bDl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Unduh file backup/ }).click()]);
  const bPath = path.join(OUT, 'backup.json');
  await bDl.saveAs(bPath);
  const backup1 = JSON.parse(fs.readFileSync(bPath, 'utf8'));
  check('Backup berisi 1 produk & 1 bahan', backup1.data.products.length === 1 && backup1.data.materials.length === 1);

  // Reload: data tetap ada
  await page.goto(APP + '#/produk');
  await page.reload();
  await page.waitForTimeout(500);
  check('Data tetap ada setelah reload', (await page.locator('.product-card').count()) === 1);

  // File rusak ditolak
  fs.writeFileSync(path.join(OUT, 'rusak.json'), '{"app":"hargapas","schemaVersion":1,"data":{}}');
  await page.goto(APP + '#/backup');
  await page.getByLabel('Pilih file backup').setInputFiles(path.join(OUT, 'rusak.json'));
  await page.waitForTimeout(300);
  check('File backup rusak ditolak dengan pesan', await page.getByText(/rusak atau tidak lengkap/).isVisible());

  // Hapus semua data (simulasi HP baru) lalu restore
  await page.evaluate(() => new Promise((res) => { const r = indexedDB.deleteDatabase('hargajual_app'); r.onsuccess = r.onerror = r.onblocked = () => res(); }));
  await page.goto('about:blank');
  await page.goto(APP);
  await page.waitForTimeout(500);
  await page.getByText('Lewati').click();
  await page.getByText('Mulai dari kosong').click();
  await page.goto(APP + '#/backup');
  await page.getByLabel('Pilih file backup').setInputFiles(bPath);
  await page.getByRole('button', { name: 'Ya, timpa' }).click();
  await page.waitForTimeout(500);
  await page.goto(APP + '#/backup');
  const [b2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Unduh file backup/ }).click()]);
  const b2Path = path.join(OUT, 'backup2.json');
  await b2.saveAs(b2Path);
  const backup2 = JSON.parse(fs.readFileSync(b2Path, 'utf8'));
  // Bandingkan isi (urutan key JSON diabaikan)
  const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
  const norm = (b) => JSON.stringify(canon({ ...b.data, settings: b.data.settings.map((s) => ({ ...s, lastBackupAt: 0, onboardingDone: true })) }));
  check('Round-trip backup: data identik', norm(backup1) === norm(backup2));

  // Offline
  await page.goto(APP);
  await page.waitForTimeout(1500);
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForTimeout(800);
  check('App jalan offline setelah reload', await page.locator('.product-card').first().isVisible());
  await ctx.setOffline(false);

  check('Tidak ada error JS', errs.length === 0, errs.join(' | '));
  check('Tidak ada request ke luar domain app', external.length === 0, external.join(', '));
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'smoke-results.json'), JSON.stringify(results, null, 1));
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
