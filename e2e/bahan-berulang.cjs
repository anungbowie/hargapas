// Regresi: "tidak bisa menambah bahan kedua" (Android, app terpasang).
// Emulasi Chrome Android 360x800 + layar sentuh; sebagian langkah dengan keyboard virtual terbuka (viewport menyusut).
// Jalankan: npm run build && npx vite preview --port 4173, lalu node e2e/bahan-berulang.cjs (APP_URL=... untuk situs live).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const APP = process.env.APP_URL || 'http://localhost:4173/hargapas/';
const OUT = process.env.OUT || path.join(__dirname, '..', 'audit-artifacts', 'bahan-berulang');
fs.mkdirSync(OUT, { recursive: true });
const UA = 'Mozilla/5.0 (Linux; Android 14; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const FULL = { width: 360, height: 800 };
const KEYBOARD = { width: 360, height: 440 }; // keyboard virtual menutup ±45% layar
const remote = !/^https?:\/\/(localhost|127\.)/.test(APP);
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); };

const SHEET = [['Kulit lumpia', 'pcs', '1.500'], ['Keju', 'kg', '57.000'], ['Telur', 'kg', '28.000'], ['Minyak goreng', 'liter', '18.000'], ['Daun bawang', 'gr', '40']];
const TAB = [['Tepung terigu', 'kg', '12.000'], ['Gula pasir', 'kg', '17.500'], ['Susu cair', 'liter', '21.000'], ['Mentega', 'gr', '95'], ['Plastik kemasan', 'pcs', '350']];

(async () => {
  const browser = await chromium.launch(remote && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  const ctx = await browser.newContext({ viewport: FULL, userAgent: UA, isMobile: true, hasTouch: true, ignoreHTTPSErrors: remote });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/Gagal menyimpan|Simulasi/.test(m.text()) && errs.push(m.text().slice(0, 200)));
  const dbAll = (store) => p.evaluate((s) => new Promise((r) => { const o = indexedDB.open('hargajual_app'); o.onsuccess = () => { const q = o.result.transaction(s).objectStore(s).getAll(); q.onsuccess = () => { o.result.close(); r(q.result); }; }; }), store);
  const recipeNames = () => p.locator('.screen .card.flat .bold').allInnerTexts();

  await p.goto(APP);
  await p.getByRole('button', { name: 'Lewati' }).tap();
  await p.getByText('Mulai dari kosong').tap();
  await p.waitForTimeout(400);

  // ===== Jalur 1: sheet "Bahan baru" di form produk, 5x berturut-turut =====
  await p.getByRole('button', { name: /Tambah produk/ }).first().tap();
  await p.getByLabel('Nama produk').fill('Lumpia keju');
  await p.getByLabel('Hasil per batch').fill('20');
  await p.getByRole('button', { name: /Lanjut/ }).tap();
  for (const [i, [nm, unit, price]] of SHEET.entries()) {
    const kb = i % 2 === 1; // bahan ke-2 & ke-4 dengan keyboard terbuka
    await p.getByRole('button', { name: 'Bahan baru' }).tap();
    const d = p.locator('.dialog');
    await d.waitFor();
    const save = d.getByRole('button', { name: /^(Simpan|Menyimpan…)$/ });
    const fresh = { nama: await d.getByLabel('Nama bahan').inputValue(), satuan: await d.getByLabel('Satuan beli').inputValue(), harga: await d.getByLabel(/Harga per/).inputValue(), error: await d.locator('.save-msg.error').count() };
    check(`Sheet #${i + 1}: dibuka bersih (nama kosong, kg, 0, tanpa error lama)`, fresh.nama === '' && fresh.satuan === 'kg' && fresh.harga === '0' && fresh.error === 0, JSON.stringify(fresh));
    check(`Sheet #${i + 1}: Simpan nonaktif DENGAN alasan tertulis saat nama kosong`, (await save.isDisabled()) && (await d.getByText('Isi nama bahan dulu.').isVisible()));
    if (kb) await p.setViewportSize(KEYBOARD);
    await d.getByLabel('Nama bahan').tap();
    await d.getByLabel('Nama bahan').pressSequentially(nm, { delay: 15 });
    await d.getByLabel('Satuan beli').selectOption(unit);
    await d.getByLabel(/Harga per/).tap();
    await d.getByLabel(/Harga per/).pressSequentially(price, { delay: 15 });
    check(`Sheet #${i + 1}: Simpan aktif setelah diisi${kb ? ' (keyboard terbuka)' : ''}`, (await save.getAttribute('data-state')) === 'ready' && !(await save.isDisabled()));
    if (kb) {
      const box = await save.boundingBox();
      check(`Sheet #${i + 1}: tombol Simpan terlihat di atas keyboard`, box && box.y >= 0 && box.y + box.height <= KEYBOARD.height, `y=${box && Math.round(box.y)}`);
    }
    // catat status tombol selama menyimpan
    await save.evaluate((b) => { window.__states = []; new MutationObserver(() => window.__states.push(b.getAttribute('data-state'))).observe(b, { attributes: true, attributeFilter: ['data-state'] }); });
    await save.tap();
    await p.waitForTimeout(500);
    if (kb) await p.setViewportSize(FULL);
    const states = await p.evaluate(() => window.__states);
    check(`Sheet #${i + 1}: status "menyimpan" tampil saat proses`, states.includes('saving'), JSON.stringify(states));
    check(`Sheet #${i + 1}: sheet tertutup setelah simpan`, (await p.locator('.dialog').count()) === 0);
    const names = await recipeNames();
    check(`Sheet #${i + 1}: "${nm}" otomatis masuk baris resep (total ${i + 1})`, names.length === i + 1 && names[i] === nm, JSON.stringify(names));
    check(`Sheet #${i + 1}: tidak ada baris "Bahan sudah dihapus"`, (await p.getByText('Bahan sudah dihapus').count()) === 0);
  }
  await p.screenshot({ path: path.join(OUT, 'resep-5-bahan.png') });

  // ===== Jalur gagal: penulisan IndexedDB gagal → pesan terlihat, tombol kembali aktif, coba lagi berhasil =====
  await p.getByRole('button', { name: 'Bahan baru' }).tap();
  const d = p.locator('.dialog');
  await d.getByLabel('Nama bahan').fill('Bihun');
  await d.getByLabel(/Harga per/).fill('9000');
  await p.evaluate(() => { window.__origPut = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new DOMException('Simulasi: penyimpanan penuh', 'QuotaExceededError'); }; });
  await d.getByRole('button', { name: 'Simpan', exact: true }).tap();
  await p.waitForTimeout(500);
  const errMsg = d.locator('.save-msg.error');
  check('Gagal simpan: pesan error terlihat di sheet', await errMsg.isVisible(), (await errMsg.count()) ? await errMsg.innerText() : '');
  check('Gagal simpan: sheet tetap terbuka, isian tidak hilang', (await d.count()) === 1 && (await d.getByLabel('Nama bahan').inputValue()) === 'Bihun');
  const btnAfterErr = d.getByRole('button', { name: 'Simpan', exact: true });
  check('Gagal simpan: tombol Simpan kembali aktif (flag menyimpan di-reset)', (await btnAfterErr.count()) === 1 && !(await btnAfterErr.isDisabled()) && (await btnAfterErr.getAttribute('data-state')) === 'ready');
  await p.screenshot({ path: path.join(OUT, 'gagal-simpan-pesan.png') });
  await p.evaluate(() => { IDBObjectStore.prototype.put = window.__origPut; });
  await btnAfterErr.tap();
  await p.waitForTimeout(500);
  check('Coba lagi setelah gagal: tersimpan dan masuk resep', (await p.locator('.dialog').count()) === 0 && (await recipeNames()).includes('Bihun'));

  // Tap ganda tidak membuat bahan dobel
  await p.getByRole('button', { name: 'Bahan baru' }).tap();
  await d.getByLabel('Nama bahan').fill('Bawang putih');
  await p.evaluate(() => { window.__trace = []; const o = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (v, ...a) { if (this.name === 'materials') window.__trace.push(['put', v && v.name, Math.round(performance.now())]); return o.call(this, v, ...a); }; });
  const b2 = d.getByRole('button', { name: 'Simpan', exact: true });
  // Tanpa menunggu: tombol harus sudah aktif tepat setelah mengetik (tidak ada kedipan nonaktif).
  const st = await b2.evaluate((b) => { const s0 = b.getAttribute('data-state'); b.click(); b.click(); return s0; });
  check('Tombol Simpan langsung aktif tepat setelah nama diketik', st === 'ready', `state=${st}`);
  await p.waitForTimeout(500);
  const bp = (await dbAll('materials')).filter((m) => m.name === 'Bawang putih');
  check('Tap ganda: hanya 1 "Bawang putih" tersimpan', bp.length === 1, JSON.stringify(bp.map((m) => [m.id.slice(0, 8), m.updatedAt])) + ' ' + JSON.stringify(await p.evaluate(() => window.__trace || [])));

  // Simpan produk
  await p.locator('.screen .card.flat').filter({ hasText: 'Bawang putih' }).getByRole('button', { name: /Hapus/ }).tap();
  await p.locator('.screen .card.flat').filter({ hasText: 'Bihun' }).getByRole('button', { name: /Hapus/ }).tap();
  for (let k = 0; k < 8 && !(await p.getByRole('button', { name: /Simpan produk/ }).count()); k++) await p.getByRole('button', { name: /Lanjut/ }).tap();
  await p.getByRole('button', { name: /Simpan produk/ }).tap();
  await p.waitForTimeout(600);
  const prod = (await dbAll('products')).find((x) => x.name === 'Lumpia keju');
  check('Produk tersimpan dengan 5 baris resep dari sheet', prod && prod.recipe.length === 5, prod ? `${prod.recipe.length} baris` : 'tidak ada');

  // ===== Jalur 2: tab Bahan, 5x berturut-turut tanpa reload =====
  await p.goto(APP + '#/bahan');
  await p.waitForTimeout(400);

  // Status tombol dibaca dalam tugas JS yang SAMA dengan ketikan: kalau status
  // error baru terdaftar sesudah layar digambar, tombol masih "invalid" di sini
  // dan ketukan cepat di HP diabaikan tanpa pesan.
  await p.getByRole('button', { name: 'Tambah bahan' }).tap();
  await p.getByLabel('Nama bahan').waitFor();
  const sync = await p.evaluate(() => {
    const inp = document.querySelector('input[type=text]');
    const btn = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('Simpan bahan'));
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(inp, 'Uji ketik');
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    return btn.getAttribute('data-state');
  });
  check('Tombol Simpan aktif seketika (tugas JS yang sama dengan ketikan)', sync === 'ready', `state=${sync}`);
  await p.goto(APP + '#/bahan');
  await p.waitForTimeout(300);

  for (const [i, [nm, unit, price]] of TAB.entries()) {
    const kb = i % 2 === 0; // bahan ke-1, 3, 5 dengan keyboard terbuka
    await p.getByRole('button', { name: 'Tambah bahan' }).tap();
    await p.getByLabel('Nama bahan').waitFor();
    check(`Tab Bahan #${i + 1}: form dibuka bersih`, (await p.getByLabel('Nama bahan').inputValue()) === '' && (await p.getByText('Isi nama bahan dulu.').isVisible()));
    if (kb) await p.setViewportSize(KEYBOARD);
    await p.getByLabel('Nama bahan').pressSequentially(nm, { delay: 15 });
    await p.getByLabel('Satuan beli').selectOption(unit);
    await p.getByLabel(/Harga per/).tap();
    await p.getByLabel(/Harga per/).pressSequentially(price, { delay: 15 });
    const save = p.getByRole('button', { name: 'Simpan bahan' });
    await save.scrollIntoViewIfNeeded();
    const box = await save.boundingBox();
    const vh = p.viewportSize().height;
    check(`Tab Bahan #${i + 1}: Simpan aktif & terjangkau${kb ? ' (keyboard terbuka)' : ''}`, !(await save.isDisabled()) && box && box.y + box.height <= vh, `y=${box && Math.round(box.y)} layar=${vh}`);
    await save.tap();
    await p.waitForTimeout(500);
    if (kb) await p.setViewportSize(FULL);
    check(`Tab Bahan #${i + 1}: kembali ke daftar, "${nm}" ada`, (await p.evaluate(() => location.hash)) === '#/bahan' && (await p.locator('.list-item .bold', { hasText: nm }).count()) === 1);
  }

  // ===== Setelah reload: semua tetap ada =====
  await p.reload();
  await p.waitForTimeout(800);
  await p.goto(APP + '#/bahan');
  await p.waitForTimeout(500);
  const listed = await p.locator('.list-item .grow .bold').allInnerTexts();
  const expected = [...SHEET, ...TAB].map((x) => x[0]).concat(['Bihun', 'Bawang putih']);
  check('Setelah reload: 12 bahan ada di daftar Bahan', expected.every((n) => listed.includes(n)) && listed.length === 12, `${listed.length} bahan`);
  await p.goto(APP + '#/produk/baru');
  await p.getByLabel('Nama produk').fill('Cek dropdown');
  await p.getByRole('button', { name: /Lanjut/ }).tap();
  const opts = (await p.getByLabel('Tambah bahan dari daftar').locator('option').allInnerTexts()).slice(1).map((o) => o.replace(/ \(Rp.*$/, ''));
  check('Setelah reload: semua 12 bahan ada di dropdown resep', expected.every((n) => opts.includes(n)) && opts.length === 12, `${opts.length} opsi`);
  const pid = (await dbAll('products')).find((x) => x.name === 'Lumpia keju').id;
  await p.goto(APP + `#/produk/${pid}/edit`);
  await p.getByRole('button', { name: /Lanjut/ }).tap();
  await p.waitForTimeout(300);
  check('Setelah reload: resep produk masih 5 bahan yang benar', JSON.stringify(await recipeNames()) === JSON.stringify(SHEET.map((x) => x[0])), JSON.stringify(await recipeNames()));

  check('Tidak ada error JS tak tertangani', errs.length === 0, JSON.stringify(errs));
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  await browser.close();
  const fail = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fail}/${results.length} lulus`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
