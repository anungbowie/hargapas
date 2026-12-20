// Uji alur iPhone: banner Safari, langkah onboarding pasang ke layar utama, dan pindah data Safari → layar utama.
// Jalankan: npm run build && npx vite preview --port 4173, lalu node e2e/ios.cjs (APP_URL=... untuk situs live).
// Safari iPhone diemulasikan di Chromium: user agent + layar sentuh. Mode layar utama = navigator.standalone true
// (persis yang dipasang iOS saat app dibuka dari ikon). Tiap "mode" memakai context terpisah = penyimpanan terpisah,
// sama seperti iOS memisahkan data Safari dan data app layar utama.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const APP = process.env.APP_URL || 'http://localhost:4173/hargapas/';
const OUT = process.env.OUT || path.join(__dirname, '..', 'audit-artifacts', 'ios');
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const check = (name, ok, info = '') => { results.push({ name, ok: !!ok, info }); console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${info}`); };
const norm = (s) => s.replace(/\s+/g, ' ').trim();

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  iphoneHome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
  android: 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
};
const BANNER = 'Untuk iPhone: ketuk Bagikan > Tambah ke Layar Utama DULU, baru isi data. Data di Safari dan di ikon layar utama tersimpan terpisah.';
const remote = !/^https?:\/\/(localhost|127\.)/.test(APP);

(async () => {
  const browser = await chromium.launch(remote && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  const mk = async (userAgent, standalone = false) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent, isMobile: true, hasTouch: true, acceptDownloads: true, ignoreHTTPSErrors: remote });
    if (standalone) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, 'standalone', { get: () => true, configurable: true }));
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    return { ctx, page, errs };
  };
  const banner = (page) => page.getByTestId('ios-banner');

  // ===== 1. iPhone di Safari biasa =====
  const sf = await mk(UA.iphone);
  let page = sf.page;
  await page.goto(APP);
  await page.getByRole('button', { name: 'Lanjut' }).waitFor();
  check('Safari: onboarding punya 4 titik langkah (ada langkah pasang)', (await page.locator('.dots span').count()) === 4);
  await page.getByRole('button', { name: 'Lewati' }).click();
  check('Safari: "Lewati" berhenti di langkah pasang, bukan langsung isi data', await page.getByRole('heading', { name: 'Pasang ke Layar Utama dulu' }).isVisible() && !(await page.getByText('Mulai dengan data contoh').isVisible()));
  const steps = await page.locator('.onboard-steps li').allInnerTexts();
  check('Safari: langkah pasang berisi Bagikan → Tambah ke Layar Utama → buka dari ikon', steps.length === 3 && /Bagikan/.test(steps[0]) && /Tambah ke Layar Utama/.test(steps[1]) && /dari ikon/.test(steps[2]), JSON.stringify(steps));
  await page.screenshot({ path: path.join(OUT, 'safari-onboarding-pasang.png') });
  // Urutan: langkah pasang sebelum langkah data contoh
  await page.getByRole('button', { name: /Lanjut di Safari saja/ }).click();
  check('Safari: langkah data contoh muncul SETELAH langkah pasang', await page.getByText('Mulai dengan data contoh').isVisible());
  check('Safari: tidak ada tombol "Pindahkan ke sini" (itu hanya untuk app layar utama)', (await page.getByRole('button', { name: /Pindahkan ke sini/ }).count()) === 0);
  await page.getByText('Mulai dari kosong').click();
  await page.waitForTimeout(300);

  check('Safari: banner peringatan tampil', await banner(page).isVisible());
  const bText = norm(await banner(page).locator('.ios-banner-text').innerText());
  check('Safari: teks banner persis', bText === BANNER, bText);
  const bBox = await banner(page).boundingBox();
  const hBox = await page.locator('.hero, header').first().boundingBox();
  check('Safari: banner di paling atas (di atas header)', bBox && hBox && bBox.y < hBox.y && bBox.y < 40, `banner y=${bBox && bBox.y}, header y=${hBox && hBox.y}`);
  check('Safari: banner tidak melebar keluar layar 390 px', bBox && bBox.x >= 0 && bBox.x + bBox.width <= 390, JSON.stringify(bBox));
  await page.screenshot({ path: path.join(OUT, 'safari-banner.png') });

  // Isi data di Safari: satu produk unik
  await page.getByRole('button', { name: /Tambah produk/ }).first().click();
  await page.getByLabel('Nama produk').fill('Bolu Safari Unik');
  await page.getByLabel('Hasil per batch').fill('10');
  for (let k = 0; k < 6 && !(await page.getByRole('button', { name: /Simpan produk/ }).count()); k++) await page.getByRole('button', { name: /Lanjut/ }).click();
  await page.getByRole('button', { name: /Simpan produk/ }).click();
  await page.waitForTimeout(400);
  await page.goto(APP + '#/produk');
  await page.waitForTimeout(300);
  check('Safari: produk tersimpan di Safari', await page.getByText('Bolu Safari Unik').first().isVisible());

  // Banner → panduan pindah data
  await banner(page).getByRole('button', { name: /Pindahkan/ }).click();
  await page.waitForTimeout(400);
  const sec = page.locator('#pindah-safari');
  const li = await page.getByTestId('pindah-safari-steps').locator('li').allInnerTexts();
  check('Cara pakai: panduan "Pindahkan data dari Safari" 3 langkah', li.length === 3 && /Backup & bagikan/.test(li[0]) && /Tambah ke Layar Utama/.test(li[1]) && /Pilih file backup/.test(li[2]), JSON.stringify(li));
  const tBox = await page.locator('#pindah-safari-title').boundingBox();
  const headBox = await page.locator('.screen-head').boundingBox();
  check('Cara pakai: tombol banner menggulir ke panduan, judul tidak tertutup header', tBox && headBox && tBox.y >= headBox.y + headBox.height && tBox.y < 300, `judul y=${tBox && Math.round(tBox.y)}, header bawah=${headBox && Math.round(headBox.y + headBox.height)}`);
  check('Cara pakai (Safari): penanda "Kamu sekarang di Safari"', await sec.getByText(/Kamu sekarang di/).isVisible() && /Safari/.test(await sec.locator('.notice').innerText()));
  await page.screenshot({ path: path.join(OUT, 'safari-panduan-pindah.png') });

  // Langkah 1: backup di Safari
  await page.goto(APP + '#/backup');
  check('Backup (Safari): pengingat pindah data tampil', await page.getByText(/Kamu membuka HargaPas di/).isVisible());
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Unduh file backup/ }).click()]);
  const bPath = path.join(OUT, 'backup-dari-safari.json');
  await dl.saveAs(bPath);
  const bk = JSON.parse(fs.readFileSync(bPath, 'utf8'));
  check('Backup (Safari): file berisi produk dari Safari', bk.data.products.some((p) => p.name === 'Bolu Safari Unik'));

  // Sembunyikan banner: hanya untuk tab ini
  await page.goto(APP + '#/produk');
  await banner(page).getByRole('button', { name: /Sembunyikan/ }).click();
  check('Banner bisa disembunyikan', (await banner(page).count()) === 0);
  await page.reload();
  await page.waitForTimeout(400);
  check('Banner tetap tersembunyi saat reload di tab yang sama', (await banner(page).count()) === 0);
  const tab2 = await sf.ctx.newPage();
  await tab2.goto(APP);
  await tab2.waitForTimeout(500);
  check('Banner muncul lagi di tab baru', await banner(tab2).isVisible());

  // ===== 2. iPhone dari ikon layar utama (penyimpanan terpisah) =====
  const hs = await mk(UA.iphoneHome, true);
  page = hs.page;
  await page.goto(APP);
  await page.getByRole('button', { name: 'Lanjut' }).waitFor();
  check('Layar utama: onboarding 3 langkah (tanpa langkah pasang)', (await page.locator('.dots span').count()) === 3);
  await page.getByRole('button', { name: 'Lewati' }).click();
  check('Layar utama: langsung ke langkah data', await page.getByText('Mulai dengan data contoh').isVisible() && (await page.getByText('Pasang ke Layar Utama dulu').count()) === 0);
  check('Layar utama: penyimpanan terpisah, produk Safari TIDAK ada', (await page.getByText('Bolu Safari Unik').count()) === 0);
  await page.getByRole('button', { name: /Pindahkan ke sini/ }).click();
  await page.waitForTimeout(400);
  check('Layar utama: "Pindahkan ke sini" membuka panduan pindah', await page.locator('#pindah-safari').isVisible() && /app layar utama/.test(await page.locator('#pindah-safari .notice').innerText()));
  check('Layar utama: banner Safari TIDAK tampil', (await banner(page).count()) === 0);
  await page.getByRole('button', { name: /Buka Pulihkan/ }).click();
  await page.getByLabel('Pilih file backup').setInputFiles(bPath);
  await page.getByRole('button', { name: 'Ya, timpa' }).click();
  await page.waitForTimeout(600);
  await page.goto(APP + '#/produk');
  await page.waitForTimeout(400);
  check('Layar utama: setelah Pulihkan, produk dari Safari ada', await page.getByText('Bolu Safari Unik').first().isVisible());
  check('Layar utama: halaman Backup tanpa pengingat Safari', await (async () => { await page.goto(APP + '#/backup'); await page.waitForTimeout(300); return (await page.getByText(/Kamu membuka HargaPas di/).count()) === 0; })());
  await page.screenshot({ path: path.join(OUT, 'layar-utama-setelah-pulihkan.png') });

  // ===== 3. Android: tidak ada banner iPhone =====
  const an = await mk(UA.android);
  await an.page.goto(APP);
  await an.page.getByRole('button', { name: 'Lanjut' }).waitFor();
  check('Android: onboarding 3 langkah', (await an.page.locator('.dots span').count()) === 3);
  await an.page.getByRole('button', { name: 'Lewati' }).click();
  await an.page.getByText('Mulai dari kosong').click();
  await an.page.waitForTimeout(300);
  check('Android: banner iPhone tidak tampil', (await banner(an.page).count()) === 0);

  check('Tidak ada error JS', [...sf.errs, ...hs.errs, ...an.errs].length === 0, [...sf.errs, ...hs.errs, ...an.errs].join(' | '));
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  await browser.close();
  const fail = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - fail}/${results.length} lulus`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
