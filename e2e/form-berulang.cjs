// Regresi pola "tambah lalu tambah lagi" di form lain (3x berturut-turut), emulasi Chrome Android 360x800 + sentuh:
// overhead, channel, jenis produksi, produk + tier, edit bahan. DELAY=jeda antar huruf (ms), 0 = ketik secepat mungkin.
// Jalankan: node e2e/form-berulang.cjs (APP_URL=... untuk situs live).
const { chromium } = require('playwright');
const DELAY = Number(process.env.DELAY ?? 0);
const APP = process.env.APP_URL || 'http://localhost:4173/hargapas/';
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const res = []; const check = (n, ok, info = '') => { res.push({ n, ok }); console.log(`${ok ? 'PASS' : 'FAIL'} ${n} ${info}`); };
(async () => {
  const remote = !/^https?:\/\/(localhost|127\.)/.test(APP);
  const b = await chromium.launch(remote && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  const ctx = await b.newContext({ viewport: { width: 360, height: 800 }, userAgent: UA, isMobile: true, hasTouch: true, ignoreHTTPSErrors: remote });
  const p = await ctx.newPage(); const errs = [];
  p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push(m.text().slice(0, 150)));
  const all = (store) => p.evaluate((s) => new Promise((r) => { const o = indexedDB.open('hargajual_app'); o.onsuccess = () => { const q = o.result.transaction(s).objectStore(s).getAll(); q.onsuccess = () => { o.result.close(); r(q.result); }; }; }), store);
  await p.goto(APP); await p.getByRole('button', { name: 'Lewati' }).tap(); await p.getByText('Mulai dari kosong').tap(); await p.waitForTimeout(400);

  // Overhead
  await p.goto(APP + '#/pengaturan'); await p.waitForTimeout(400);
  const ohBefore = new Set((await all('overheads')).map((x) => x.id));
  for (let i = 1; i <= 3; i++) {
    await p.getByRole('button', { name: 'Tambah overhead' }).tap(); await p.waitForTimeout(250);
    const names = await p.getByLabel('Nama', { exact: true }).evaluateAll((els) => els.map((e) => e.value));
    check(`Overhead #${i}: baris baru (kosong) muncul paling bawah`, names[names.length - 1] === '' && names.filter((n) => n === '').length === 1, JSON.stringify(names));
    const nameF = p.getByLabel('Nama', { exact: true }).last();
    await nameF.tap(); await nameF.pressSequentially(`Sewa tempat ${i}`, { delay: DELAY });
    const amtF = p.getByLabel('Per bulan', { exact: true }).last();
    await amtF.tap(); await amtF.pressSequentially(`${i}50000`, { delay: DELAY });
    await p.waitForTimeout(300);
  }
  await p.getByRole('heading', { name: /Batas margin/ }).tap(); await p.waitForTimeout(400);
  const oh = (await all('overheads')).filter((x) => !ohBefore.has(x.id));
  check('Overhead: 3 baris baru tersimpan', oh.length === 3, `jumlah=${oh.length}`);
  check('Overhead: nama & nominal tepat (ketik cepat)', JSON.stringify(oh.map((o) => [o.name, o.monthlyRp]).sort()) === JSON.stringify([['Sewa tempat 1', 150000], ['Sewa tempat 2', 250000], ['Sewa tempat 3', 350000]]), JSON.stringify(oh.map((o) => [o.name, o.monthlyRp])));

  // Channel
  const chBefore = new Set((await all('channels')).map((x) => x.id));
  for (let i = 1; i <= 3; i++) {
    await p.getByRole('button', { name: 'Tambah channel' }).tap(); await p.waitForTimeout(300);
    const terbuka = await p.getByLabel('Nama channel').last().isVisible();
    check(`Channel #${i}: form channel baru langsung terbuka`, terbuka);
    if (!terbuka) { await p.locator('details summary').last().tap(); await p.waitForTimeout(200); }
    const nameF = p.getByLabel('Nama channel').last();
    await nameF.tap(); await nameF.fill(''); await nameF.pressSequentially(`Toko uji ${i}`, { delay: DELAY });
    const fee = p.getByLabel('Fee/komisi').last(); await fee.tap(); await fee.pressSequentially(`${i}`, { delay: 0 });
    await p.waitForTimeout(300);
  }
  await p.getByRole('heading', { name: /Batas margin/ }).tap(); await p.waitForTimeout(400);
  const ch = (await all('channels')).filter((x) => !chBefore.has(x.id));
  check('Channel: 3 channel baru tersimpan', ch.length === 3, `jumlah=${ch.length}`);
  check('Channel: nama & fee tepat (ketik cepat)', JSON.stringify(ch.map((c) => [c.name, c.feeBp]).sort()) === JSON.stringify([['Toko uji 1', 100], ['Toko uji 2', 200], ['Toko uji 3', 300]]), JSON.stringify(ch.map((c) => [c.name, c.feeBp])));

  // Jenis produksi
  const tyBefore = (await all('productionTypes')).length;
  for (let i = 1; i <= 3; i++) {
    await p.getByRole('button', { name: 'Tambah jenis produksi' }).tap(); await p.waitForTimeout(250);
    const d = p.locator('.dialog');
    const awal = await d.getByLabel('Nama', { exact: true }).inputValue();
    await d.getByLabel('Nama', { exact: true }).fill(`Jenis uji ${i}`);
    const sv = d.getByRole('button', { name: 'Simpan', exact: true });
    if (i === 1) {
      await d.getByLabel('Nama', { exact: true }).fill('');
      check('Jenis produksi: Simpan nonaktif DENGAN alasan saat nama kosong', (await sv.isDisabled()) && (await d.getByText('Isi nama jenis produksi dulu.').isVisible()));
      await d.getByLabel('Nama', { exact: true }).fill(`Jenis uji ${i}`);
    }
    const dis = await sv.isDisabled();
    await sv.tap(); await p.waitForTimeout(400);
    check(`Jenis produksi #${i}: sheet kosong saat dibuka, Simpan aktif, sheet tertutup`, awal === '' && !dis && (await p.locator('.dialog').count()) === 0, `awal="${awal}" disabled=${dis}`);
  }
  check('Jenis produksi: 3 tersimpan', (await all('productionTypes')).length - tyBefore === 3);

  // Produk 3x + tier
  for (let i = 1; i <= 3; i++) {
    await p.goto(APP + '#/produk'); await p.waitForTimeout(300);
    await p.getByRole('button', { name: /Tambah produk/ }).first().tap();
    await p.getByLabel('Nama produk').fill(`Produk ${i}`);
    for (let k = 0; k < 8 && !(await p.getByRole('button', { name: /Simpan produk/ }).count()); k++) await p.getByRole('button', { name: /Lanjut/ }).tap();
    await p.getByLabel('Diskon reseller').fill(`${10 + i}`);
    await p.getByRole('button', { name: /Simpan produk/ }).tap(); await p.waitForTimeout(500);
  }
  const pr = await all('products');
  check('Produk: 3 berturut-turut tersimpan, tier reseller sesuai', pr.length === 3 && JSON.stringify(pr.map((x) => [x.name, x.tiers.resellerDiscountBp]).sort()) === JSON.stringify([['Produk 1', 1100], ['Produk 2', 1200], ['Produk 3', 1300]]), JSON.stringify(pr.map((x) => [x.name, x.tiers.resellerDiscountBp])));
  // Tier: edit 3x
  const pid = pr.find((x) => x.name === 'Produk 1').id;
  for (const v of ['15', '18', '22']) {
    await p.goto(APP + `#/produk/${pid}/edit`); await p.waitForTimeout(300);
    for (let k = 0; k < 8 && !(await p.getByLabel('Diskon reseller').count()); k++) await p.getByRole('button', { name: /Lanjut/ }).tap();
    await p.getByLabel('Diskon reseller').fill(v);
    await p.getByRole('button', { name: /Simpan produk/ }).tap(); await p.waitForTimeout(500);
  }
  check('Tier: edit 3x berturut-turut, nilai terakhir tersimpan (22%)', (await all('products')).find((x) => x.id === pid).tiers.resellerDiscountBp === 2200);

  // Edit bahan 3x
  await p.goto(APP + '#/bahan/baru'); await p.waitForTimeout(300);
  await p.getByLabel('Nama bahan').fill('Bahan edit'); await p.getByLabel(/Harga per/).fill('1000'); await p.getByRole('button', { name: 'Simpan bahan' }).tap(); await p.waitForTimeout(400);
  for (const v of ['2000', '3000', '4000']) {
    await p.goto(APP + '#/bahan'); await p.waitForTimeout(300);
    await p.getByText('Bahan edit').tap(); await p.waitForTimeout(300);
    await p.getByLabel(/Harga per/).fill(v);
    await p.getByRole('button', { name: 'Simpan bahan' }).tap(); await p.waitForTimeout(500);
  }
  const me = (await all('materials')).find((m) => m.name === 'Bahan edit');
  const hist = (await all('priceHistory')).filter((h) => h.materialId === me.id);
  check('Edit bahan 3x: harga akhir Rp 4.000 dan 4 riwayat harga', me.pricePerUnit === 4000 && hist.length === 4, `harga=${me.pricePerUnit} riwayat=${hist.length}`);
  check('Tidak ada error konsol', errs.length === 0, JSON.stringify(errs));
  await b.close();
  const f = res.filter((r) => !r.ok).length; console.log(`${res.length - f}/${res.length} lulus`); process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
