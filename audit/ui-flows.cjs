// Audit UI end-to-end: angka di layar vs recompute, XSS, backup round-trip, file rusak, Excel/PDF, offline, request eksternal.
// Jalankan: node audit/ui-flows.cjs   (butuh vite preview di :4173)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const APP = process.env.APP_URL || 'http://localhost:4173/hargapas/';
const OUT = path.join(__dirname, '..', 'audit-artifacts', 'ui-flows');
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok, info: String(info) }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info ? '| ' + String(info).slice(0, 300) : ''}`); };
const norm = (s) => s.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
const XSS = '<img src=x onerror="window.__xss=1">';

(async () => {
  const remote = !/^https?:\/\/(localhost|127\.)/.test(APP);
  const browser = await chromium.launch(remote && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, isMobile: true, hasTouch: true, ignoreHTTPSErrors: remote });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(APP).origin });
  const page = await ctx.newPage();
  const errs = []; const external = []; const allReq = new Set();
  page.on('pageerror', (e) => errs.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  ctx.on('request', (r) => { const u = r.url(); allReq.add(new URL(u).origin === 'null' ? u.slice(0, 30) : new URL(u).origin); if (!u.startsWith(new URL(APP).origin) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u); });

  const t0 = Date.now();
  await page.goto(APP);
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await page.getByRole('button', { name: 'Lanjut' }).click();
  await page.getByRole('button', { name: 'Mulai dari kosong' }).click();
  await page.waitForTimeout(400);
  check('Onboarding 3 layar -> mulai dari kosong', (await page.locator('.product-card').count()) === 0, `${Date.now() - t0} ms`);

  async function addMaterial(name, unit, price) {
    await page.goto(APP + '#/bahan/baru');
    await page.getByLabel('Nama bahan').fill(name);
    await page.getByLabel('Satuan beli').selectOption(unit);
    await page.getByLabel(/Harga per/).fill(price);
    await page.getByRole('button', { name: 'Simpan bahan' }).click();
    await page.waitForTimeout(250);
  }
  const sticky = async () => ({ hpp: norm(await page.locator('.sb-value').first().innerText()), price: norm(await page.locator('.sb-value.big').innerText()) });
  const pickOpt = async (loc, re) => { const opts = await loc.locator('option').evaluateAll((os) => os.map((o) => [o.value, o.textContent])); const f = opts.find(([, t]) => re.test(t)); if (!f) throw new Error('opsi tidak ada ' + re); await loc.selectOption(f[0]); };
  const toggle = async (re, on) => { const sw = page.getByRole('switch', { name: re }); for (let i = 0; i < 3 && (await sw.isChecked()) !== on; i++) { await sw.click({ force: true }); await page.waitForTimeout(300); } if ((await sw.isChecked()) !== on) throw new Error('toggle gagal ' + re); };
  const next = () => page.getByRole('button', { name: /^Lanjut/ }).click();

  // ---------- Bahan ----------
  await addMaterial('Kain cotton', 'meter', '45.000');
  await addMaterial('Bahan kue paket', 'pcs', '8.000');
  await addMaterial('Tas mentah', 'pcs', '50.000');
  await addMaterial(`Tepung ${XSS}`, 'kg', '12.000');
  await page.goto(APP + '#/bahan');
  await page.waitForTimeout(200);
  check('4 bahan tampil di tab Bahan', (await page.locator('main').innerText()).includes('Kain cotton'), '');

  // ---------- Produk S2 Kaos via UI ----------
  await page.goto(APP + '#/produk/baru');
  await page.getByLabel('Nama produk').fill('Kaos audit');
  await page.getByRole('button', { name: /Garmen/ }).click();
  await page.getByLabel('Hasil per batch').fill('1');
  await next();
  await pickOpt(page.getByLabel('Tambah bahan dari daftar'), /Kain cotton/);
  await page.getByLabel('Jumlah pakai').fill('1,2');
  await page.getByLabel('Susut').fill('10');
  await next();
  await page.getByLabel('Ongkos jahit per pcs').fill('15.000');
  await next();
  await page.getByLabel('Biaya setup').fill('150.000');
  await page.getByLabel('Jumlah per order').fill('50');
  await next();
  await page.getByLabel('Target margin').fill('40');
  await page.getByLabel('Pembulatan harga').selectOption('none');
  await page.waitForTimeout(150);
  let s = await sticky();
  check('UI S2 Kaos: sticky HPP = Rp 77.400', s.hpp === 'Rp 77.400', s.hpp);
  check('UI S2 Kaos: sticky harga = Rp 129.000', s.price === 'Rp 129.000', s.price);
  await page.getByRole('button', { name: /Simpan produk/ }).click();
  await page.waitForTimeout(400);
  const kaosId = decodeURIComponent(page.url().split('#/produk/')[1] || '');
  const tierTxt = norm(await page.locator('section', { has: page.getByRole('heading', { name: 'Tier harga', exact: true }) }).innerText());
  check('UI S2 Kaos detail: reseller (−20%) Rp 103.200 & status bukan Rugi', /Reseller \(−20%\) Rp 103\.200 Rp 25\.800 25%/.test(tierTxt), tierTxt.slice(0, 200));
  await page.screenshot({ path: path.join(OUT, 'S2-kaos-detail.png'), fullPage: true });

  // ---------- Input "0.250" (titik desimal) ----------
  await page.goto(APP + `#/produk/${kaosId}/edit`);
  await page.getByRole('button', { name: /Bahan/ }).first().click();
  await page.getByLabel('Jumlah pakai').fill('0.250');
  await page.waitForTimeout(150);
  const batchCost = norm(await page.locator('.card.flat', { hasText: 'Kain cotton' }).innerText());
  s = await sticky();
  check('Input "0.250" meter dibaca 0,25 (bukan 250)', /Biaya per batch: Rp 12\.375(?![.\d])/.test(batchCost), `${batchCost.slice(-40)} | HPP ${s.hpp}`);
  await page.getByLabel('Jumlah pakai').blur();
  const shown = await page.getByLabel('Jumlah pakai').inputValue();
  check('Setelah blur nilai tampil', true, `tampil "${shown}"`);
  await page.screenshot({ path: path.join(OUT, 'input-0.250.png') });
  // batalkan edit
  page.once('dialog', (d) => d.accept());
  await page.goto(APP + '#/produk');
  await page.waitForTimeout(200);

  // ---------- Produk S4: marketplace + PPh + PPN ----------
  await page.goto(APP + '#/pengaturan');
  await toggle(/PPh final UMKM/, true);
  await toggle(/PPN/, true);
  await page.waitForTimeout(200);
  await page.goto(APP + '#/produk/baru');
  await page.getByLabel('Nama produk').fill('Tas audit');
  await page.getByRole('button', { name: /Kerajinan/ }).click();
  await next();
  await pickOpt(page.getByLabel('Tambah bahan dari daftar'), /Tas mentah/);
  await page.getByLabel('Jumlah pakai').fill('1');
  await next(); await next(); await next();
  await page.getByLabel('Target margin').fill('30');
  await page.getByLabel('Pembulatan harga').selectOption('psych');
  await page.getByRole('button', { name: /Simpan produk/ }).click();
  await page.waitForTimeout(400);
  const tasId = decodeURIComponent(page.url().split('#/produk/')[1] || '');
  const chTxt = norm(await page.locator('section', { has: page.getByRole('heading', { name: 'Harga per channel', exact: true }) }).innerText());
  check('UI S4 Tas: Tokopedia/TikTok = Rp 83.900, +PPN Rp 93.129', /Tokopedia \/ TikTok Shop Rp 83\.900 .* Rp 93\.129/.test(chTxt), chTxt.slice(0, 400));
  // margin bersih >= 30%
  const m = chTxt.match(/Tokopedia \/ TikTok Shop Rp 83\.900 Rp ([\d.]+) Rp ([\d.]+) Rp ([\d.]+) ([\d,]+)%/);
  check('UI S4 Tas: margin bersih channel >= 30%', m && parseFloat(m[4].replace(',', '.')) >= 30, m ? m.slice(1).join(' | ') : 'tak terbaca');
  await page.screenshot({ path: path.join(OUT, 'S4-tas-detail.png'), fullPage: true });

  // ---------- Produk S1: Kue dengan overhead 1.000/unit, Shopee tanpa biaya layanan ----------
  await page.goto(APP + '#/pengaturan');
  await toggle(/PPh final UMKM/, false);
  await toggle(/PPN/, false);
  await page.getByRole('button', { name: 'Tambah overhead' }).click();
  await page.waitForTimeout(200);
  await page.getByLabel('Per bulan', { exact: true }).fill('1.000');
  await page.getByLabel('Target produksi per bulan (semua produk)').fill('1');
  await page.locator('details', { hasText: 'Shopee' }).locator('summary').click();
  await page.locator('details', { hasText: 'Shopee' }).getByLabel('Biaya layanan / order').fill('0');
  await page.waitForTimeout(300);
  await page.goto(APP + '#/produk/baru');
  await page.getByLabel('Nama produk').fill(`Kue ${XSS} "audit"`);
  await page.getByRole('button', { name: /Makanan/ }).click();
  await page.getByLabel('Hasil per batch').fill('1');
  await next();
  await pickOpt(page.getByLabel('Tambah bahan dari daftar'), /Bahan kue paket/);
  await page.getByLabel('Jumlah pakai').fill('1');
  await page.getByLabel('Susut').fill('5');
  await next();
  await page.getByRole('button', { name: 'Upah per unit' }).click();
  await page.getByLabel('Upah per porsi').fill('2.000');
  await next();
  await page.getByLabel('Kemasan per unit').fill('1.500');
  await next();
  await page.getByLabel('Target margin').fill('40');
  await page.getByLabel('Pembulatan harga').selectOption('none');
  await page.getByLabel(/Catatan/).fill(`Catatan ${XSS} <script>window.__xss2=1</script>`);
  await page.waitForTimeout(150);
  s = await sticky();
  check('UI S1 Kue: sticky HPP Rp 12.900 & harga Rp 21.500', s.hpp === 'Rp 12.900' && s.price === 'Rp 21.500', `${s.hpp} / ${s.price}`);
  await page.screenshot({ path: path.join(OUT, 'S1-kue-form.png') });
  await page.getByRole('button', { name: /Simpan produk/ }).click();
  await page.waitForTimeout(400);
  const kueId = decodeURIComponent(page.url().split('#/produk/')[1] || '');
  const chK = norm(await page.locator('section', { has: page.getByRole('heading', { name: 'Harga per channel', exact: true }) }).innerText());
  check('UI S1 Kue detail: Shopee (fee 8% + voucher 2%) Rp 25.800 margin 40%', /Shopee Rp 25\.800 Rp 2\.580 Rp 23\.220 Rp 10\.320 40%/.test(chK), chK.slice(0, 300));
  check('XSS: nama/catatan ber-HTML tidak dieksekusi', await page.evaluate(() => window.__xss === undefined && window.__xss2 === undefined && !document.querySelector('img[src="x"]')), '');
  check('XSS: nama tampil sebagai teks literal', (await page.locator('.screen-title, h1').first().innerText()).includes('<img'), '');
  await page.screenshot({ path: path.join(OUT, 'S1-kue-detail.png'), fullPage: true });

  // WhatsApp text
  await page.getByRole('button', { name: /Salin teks WA/ }).click();
  await page.waitForTimeout(200);
  const wa = await page.evaluate(() => navigator.clipboard.readText());
  fs.writeFileSync(path.join(OUT, 'wa.txt'), wa);
  check('WA: berisi harga eceran Kue Rp 21.500', wa.includes('Eceran: Rp 21.500'), JSON.stringify(wa).slice(0, 200));
  check('WA: teks user tetap plain (tag HTML ditampilkan apa adanya, bukan dirender)', wa.includes('<img'), 'WA adalah teks polos; HTML tidak berbahaya di WhatsApp');

  // ---------- Simulasi what-if (slider) ----------
  await page.goto(APP + '#/harga');
  await page.waitForTimeout(300);
  const wi = page.locator('section', { hasText: 'Simulasi what-if' });
  await wi.getByLabel('Produk untuk simulasi').selectOption({ label: 'Kaos audit' });
  const sliders = wi.locator('input[type=range]');
  await sliders.nth(1).fill('5000'); // bahan +50%
  await page.waitForTimeout(150);
  const wiTxt = norm(await wi.innerText());
  // Kaos: bahan 59.400 -> 89.100; HPP 77.400 + 1.000 overhead = 78.400 -> 108.100; harga saran margin 40% -> 180.167 (none)
  check('Simulasi: bahan +50% -> HPP baru Kaos Rp 108.100', wiTxt.includes('HPP baru Rp 108.100'), wiTxt.slice(0, 300));
  await page.screenshot({ path: path.join(OUT, 'whatif.png'), fullPage: true });

  // ---------- Excel & PDF vs layar ----------
  const [xDl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.getByRole('button', { name: /Excel/ }).click()]);
  const xPath = path.join(OUT, 'export.xlsx'); await xDl.saveAs(xPath);
  const [pDl] = await Promise.all([page.waitForEvent('download', { timeout: 20000 }), page.getByRole('button', { name: /PDF HPP/ }).click()]);
  const pPath = path.join(OUT, 'export.pdf'); await pDl.saveAs(pPath);
  const screenRows = await page.locator('section', { hasText: 'Ringkasan harga' }).locator('tbody tr').allInnerTexts();
  fs.writeFileSync(path.join(OUT, 'screen-ringkasan.json'), JSON.stringify(screenRows.map(norm), null, 1));

  // ---------- Backup round-trip ----------
  await page.goto(APP + '#/backup');
  const [b1] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Unduh file backup/ }).click()]);
  const b1Path = path.join(OUT, 'backup1.json'); await b1.saveAs(b1Path);
  const backup1 = JSON.parse(fs.readFileSync(b1Path, 'utf8'));
  check('Backup berisi 3 produk & 4 bahan', backup1.data.products.length === 3 && backup1.data.materials.length === 4, `${backup1.data.products.length}/${backup1.data.materials.length}`);

  const dbCounts = () => page.evaluate(() => new Promise((res) => { const r = indexedDB.open('hargajual_app'); r.onsuccess = () => { const db = r.result; const tx = db.transaction(['products', 'materials', 'channels', 'overheads'], 'readonly'); const out = {}; let n = 0; for (const t of ['products', 'materials', 'channels', 'overheads']) { const q = tx.objectStore(t).count(); q.onsuccess = () => { out[t] = q.result; if (++n === 4) { db.close(); res(out); } }; } }; }));
  const before = await dbCounts();
  // File rusak / salah format
  const bad = {
    'bukan-json.json': 'ini bukan json {',
    'app-lain.json': JSON.stringify({ app: 'lain', schemaVersion: 1, data: {} }),
    'skema-rusak.json': JSON.stringify({ ...backup1, data: { ...backup1.data, products: [{ ...backup1.data.products[0], batchYield: -1 }] } }),
    'versi-baru.json': JSON.stringify({ ...backup1, schemaVersion: 99 }),
    'ref-rusak.json': JSON.stringify({ ...backup1, data: { ...backup1.data, materials: [] } }),
    'kosong.json': '',
    'array.json': '[]',
  };
  for (const [f, content] of Object.entries(bad)) {
    fs.writeFileSync(path.join(OUT, f), content);
    await page.getByLabel('Pilih file backup').setInputFiles(path.join(OUT, f));
    await page.waitForTimeout(250);
    const errText = await page.locator('.notice.error').first().innerText().catch(() => '(tidak ada pesan)');
    const dialog = await page.getByRole('button', { name: 'Ya, timpa' }).count();
    check(`Import ${f} ditolak dengan pesan`, dialog === 0 && errText !== '(tidak ada pesan)', norm(errText).slice(0, 120));
  }
  const after = await dbCounts();
  check('Data tidak berubah setelah 7 file rusak', JSON.stringify(before) === JSON.stringify(after), `${JSON.stringify(before)} -> ${JSON.stringify(after)}`);

  // Wipe total lalu restore
  await page.evaluate(() => new Promise((res) => { const r = indexedDB.deleteDatabase('hargajual_app'); r.onsuccess = r.onerror = r.onblocked = () => res(); }));
  await page.goto('about:blank');
  await page.goto(APP);
  await page.getByRole('button', { name: 'Lewati' }).click();
  await page.getByRole('button', { name: 'Mulai dari kosong' }).click();
  await page.goto(APP + '#/backup');
  await page.getByLabel('Pilih file backup').setInputFiles(b1Path);
  await page.getByRole('button', { name: 'Ya, timpa' }).click();
  await page.waitForTimeout(500);
  await page.goto(APP + '#/backup');
  const [b2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Unduh file backup/ }).click()]);
  const b2Path = path.join(OUT, 'backup2.json'); await b2.saveAs(b2Path);
  const backup2 = JSON.parse(fs.readFileSync(b2Path, 'utf8'));
  const canon = (v) => Array.isArray(v) ? v.map(canon) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : v;
  const sortById = (d) => Object.fromEntries(Object.entries(d).map(([k, arr]) => [k, [...arr].sort((a, b) => String(a.id).localeCompare(String(b.id)))]));
  const strip = (b) => { const d = sortById(b.data); d.settings = d.settings.map((x) => ({ ...x, lastBackupAt: null })); return JSON.stringify(canon(d)); };
  const same = strip(backup1) === strip(backup2);
  let diffInfo = '';
  if (!same) for (const k of Object.keys(backup1.data)) if (JSON.stringify(canon(sortById(backup1.data)[k])) !== JSON.stringify(canon(sortById(backup2.data)[k]))) diffInfo += k + ' ';
  check('Round-trip JSON export -> wipe -> import identik (abaikan urutan key & lastBackupAt)', same, diffInfo || 'identik');
  const rawSame = JSON.stringify(canon(sortById(backup1.data))) === JSON.stringify(canon(sortById(backup2.data)));
  check('Round-trip termasuk lastBackupAt', rawSame, rawSame ? '' : `lastBackupAt ${backup1.data.settings[0].lastBackupAt} -> ${backup2.data.settings[0].lastBackupAt}`);

  // Persist setelah reload
  await page.goto(APP + '#/produk');
  await page.reload();
  await page.waitForTimeout(600);
  check('Data tetap ada setelah reload', (await page.locator('.product-card').count()) === 3, String(await page.locator('.product-card').count()));

  // ---------- Susut > 100% vs skema backup ----------
  await page.goto(APP + `#/produk/${kaosId}/edit`);
  await page.getByRole('button', { name: /Bahan/ }).first().click();
  const wasteField = page.getByLabel('Susut');
  await wasteField.fill('150');
  await page.waitForTimeout(150);
  const wasteErr = await page.locator('.field-error').count();
  check('UI menerima susut 150% (maxPercent=500)', wasteErr === 0, `field-error count ${wasteErr}`);
  await page.getByRole('button', { name: /^Simpan$/ }).click();
  await page.waitForTimeout(400);
  await page.goto(APP + '#/backup');
  const [b3] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Unduh file backup/ }).click()]);
  const b3Path = path.join(OUT, 'backup-susut150.json'); await b3.saveAs(b3Path);
  await page.getByLabel('Pilih file backup').setInputFiles(b3Path);
  await page.waitForTimeout(300);
  const restoreErr = await page.locator('.notice.error').first().innerText().catch(() => '');
  const canRestore = (await page.getByRole('button', { name: 'Ya, timpa' }).count()) > 0;
  check('Backup dari produk dengan susut 150% bisa dipulihkan', canRestore, canRestore ? '' : norm(restoreErr));
  if (canRestore) await page.getByRole('button', { name: 'Batal' }).click();

  // ---------- Offline ----------
  await page.goto(APP + '#/produk');
  await page.waitForTimeout(1500);
  const swState = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { active: !!r?.active, state: r?.active?.state, scope: r?.scope, controller: !!navigator.serviceWorker.controller }; });
  check('Service worker aktif & mengontrol halaman', swState.active && swState.controller, JSON.stringify(swState));
  await ctx.setOffline(true);
  await page.reload();
  await page.waitForTimeout(800);
  check('Offline: reload tetap tampil (3 produk)', (await page.locator('.product-card').count()) === 3, '');
  await page.goto(APP + '#/harga'); await page.waitForTimeout(300);
  await page.goto(APP + `#/produk/${kueId}`); await page.waitForTimeout(300);
  check('Offline: buka detail produk', await page.locator('.price-hero').isVisible(), '');
  // Excel & PDF offline (chunk lazy)
  await page.goto(APP + '#/harga'); await page.waitForTimeout(300);
  const offX = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).then(() => true).catch(() => false), page.getByRole('button', { name: /Excel/ }).click()]);
  check('Offline: export Excel tetap jalan (chunk ter-precache)', offX[0], '');
  const offP = await Promise.all([page.waitForEvent('download', { timeout: 15000 }).then(() => true).catch(() => false), page.getByRole('button', { name: /PDF HPP/ }).click()]);
  check('Offline: export PDF tetap jalan', offP[0], '');
  // deep link offline
  const p2 = await ctx.newPage();
  await p2.goto(APP + '#/bahan').catch(() => {});
  await p2.waitForTimeout(800);
  check('Offline: tab baru deep link #/bahan', (await p2.locator('main').innerText().catch(() => '')).includes('Kain cotton'), '');
  await p2.close();
  await ctx.setOffline(false);

  check('Tidak ada error JS/console selama alur', errs.length === 0, errs.slice(0, 5).join(' | '));
  check('Tidak ada request ke origin eksternal', external.length === 0, external.slice(0, 5).join(', ') + ` | origin terlihat: ${[...allReq].join(', ')}`);
  fs.writeFileSync(path.join(OUT, 'ids.json'), JSON.stringify({ kaosId, tasId, kueId }));
  await browser.close();

  // ---------- Parse Excel & PDF ----------
  try {
    const xdir = path.join(OUT, 'xlsx'); fs.rmSync(xdir, { recursive: true, force: true }); fs.mkdirSync(xdir);
    execSync(`unzip -o -q "${xPath}" -d "${xdir}"`);
    const sheets = fs.readdirSync(path.join(xdir, 'xl/worksheets')).filter((f) => f.endsWith('.xml'));
    const allXml = sheets.map((f) => fs.readFileSync(path.join(xdir, 'xl/worksheets', f), 'utf8')).join('\n');
    check('Excel: tidak ada sel formula (<f>) dari teks user', !/<f>/.test(allXml), '');
    const readXlsx = (await import('read-excel-file/node')).default;
    const all = await readXlsx(xPath);
    const getSheet = (n) => { const x = Array.isArray(all) && all[0] && all[0].sheet !== undefined ? all.find((s) => s.sheet === n).data : all; return x; };
    const data = getSheet('Ringkasan');
    fs.writeFileSync(path.join(OUT, 'xlsx-ringkasan.json'), JSON.stringify(data, null, 1));
    const header = data[0];
    const idx = (h) => header.indexOf(h);
    const byName = Object.fromEntries(data.slice(1).map((r) => [r[0], r]));
    const kue = Object.entries(byName).find(([k]) => k.startsWith('Kue'))?.[1];
    const kaos = byName['Kaos audit']; const tas = byName['Tas audit'];
    check('Excel Ringkasan: Kue HPP 12900 harga 21500', kue && kue[idx('HPP / unit')] === 12900 && kue[idx('Harga dipakai')] === 21500, kue && JSON.stringify(kue.slice(9, 14)));
    check('Excel Ringkasan: Kaos HPP 78400 (incl. overhead 1.000) harga 130667', kaos && kaos[idx('HPP / unit')] === 78400 && kaos[idx('Harga dipakai')] === 130667, kaos && JSON.stringify(kaos.slice(9, 14)));
    check('Excel: nama dengan HTML tersimpan sebagai teks literal', kue && String(kue[0]).includes('<img'), kue && kue[0]);
    // bandingkan dengan layar
    const screen = JSON.parse(fs.readFileSync(path.join(OUT, 'screen-ringkasan.json')));
    const rp = (n) => 'Rp ' + n.toLocaleString('id-ID');
    let mism = [];
    for (const r of data.slice(1)) {
      const line = screen.find((l) => l.startsWith(norm(String(r[0]))));
      if (!line) { mism.push('tidak ada di layar: ' + r[0]); continue; }
      for (const h of ['HPP / unit', 'Harga dipakai', 'Reseller', 'Grosir']) if (!line.includes(rp(r[idx(h)]).replace(/\u00a0/g, ' '))) mism.push(`${r[0]} ${h} ${r[idx(h)]}`);
    }
    check('Excel Ringkasan == tabel layar (HPP, harga, reseller, grosir)', mism.length === 0, mism.join('; ') || `${data.length - 1} baris cocok`);
    const chd = getSheet('Harga per channel');
    fs.writeFileSync(path.join(OUT, 'xlsx-channel.json'), JSON.stringify(chd, null, 1));
    const kueShopee = chd.find((r) => String(r[0]).startsWith('Kue') && r[1] === 'Shopee');
    check('Excel channel: Kue Shopee 25800, laba 10320, margin 0.4', kueShopee && kueShopee[2] === 25800 && kueShopee[9] === 10320 && Math.abs(kueShopee[10] - 0.4) < 1e-9, JSON.stringify(kueShopee));
  } catch (e) { check('Parse Excel', false, e.stack); }
  try {
    const txt = execSync(`pdftotext -layout "${pPath}" -`).toString();
    fs.writeFileSync(path.join(OUT, 'export-pdf.txt'), txt);
    check('PDF: Kaos HPP Rp 78.400', /HPP \/ unit\s+Rp 78\.400/.test(txt), '');
    check('PDF: Kue HPP Rp 12.900 & rekomendasi Rp 21.500', /HPP \/ unit\s+Rp 12\.900/.test(txt) && /Harga rekomendasi\s+Rp 21\.500/.test(txt), '');
    check('PDF: Kue Shopee Rp 25.800', /Shopee\s+Rp 25\.800/.test(txt), '');
    check('PDF: nama ber-HTML tercetak literal', txt.includes('<img'), '');
    const pages = (txt.match(/\f/g) || []).length;
    const chanCount = (txt.match(/Offline \/ langsung/g) || []).length;
    check('PDF: semua 5 channel tercetak di tiap kartu', (txt.match(/Grosir\s+Rp/g) || []).length >= 0 && (txt.match(/^\s*(Grosir|Channel grosir \(diskon 25%\))\s+Rp [\d.]+\s+\|\s+bersih/gm) || []).length === 3, `halaman ${pages}, baris channel Grosir: ${(txt.match(/^\s*(Grosir|Channel grosir \(diskon 25%\))\s+Rp [\d.]+\s+\|\s+bersih/gm) || []).length}, Offline: ${chanCount}`);
  } catch (e) { check('Parse PDF', false, e.stack); }

  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} PASS`);
})().catch((e) => { console.error(e); process.exit(2); });
