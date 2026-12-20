// Uji performa: seed 500 bahan + 200 produk langsung ke IndexedDB, ukur render & interaksi.
// Diukur tanpa throttling dan dengan CPU throttling 4x (perkiraan HP menengah). Jalankan: node audit/perf.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const APP = process.env.APP_URL || 'http://localhost:4173/hargapas/';
const OUT = path.join(__dirname, '..', 'audit-artifacts', 'perf');
fs.mkdirSync(OUT, { recursive: true });

const seed = () => new Promise((res, rej) => {
  const r = indexedDB.open('hargajual_app');
  r.onerror = () => rej(r.error);
  r.onsuccess = () => {
    const db = r.result;
    const tx = db.transaction(['materials', 'products', 'priceHistory'], 'readwrite');
    const units = ['kg', 'gr', 'liter', 'ml', 'pcs', 'meter', 'cm'];
    const recipeUnit = { kg: 'gr', gr: 'gr', liter: 'ml', ml: 'ml', pcs: 'pcs', meter: 'cm', cm: 'cm' };
    const now = Date.now();
    const mats = [];
    for (let i = 0; i < 500; i++) {
      const u = units[i % units.length];
      const m = { id: `perf-m-${i}`, name: `Bahan uji ${String(i).padStart(3, '0')}`, unit: u, pricePerUnit: 1000 + ((i * 7919) % 200000), updatedAt: now };
      mats.push(m); tx.objectStore('materials').put(m);
      tx.objectStore('priceHistory').add({ materialId: m.id, price: m.pricePerUnit, unit: u, changedAt: now });
    }
    const types = ['makanan', 'garmen', 'kerajinan', 'percetakan', 'manufaktur', 'jasa'];
    for (let i = 0; i < 200; i++) {
      const recipe = [];
      for (let k = 0; k < 6; k++) { const m = mats[(i * 13 + k * 37) % 500]; recipe.push({ materialId: m.id, qty: 1 + (k % 3), qtyUnit: recipeUnit[m.unit], wasteBp: (k % 3) * 250 }); }
      tx.objectStore('products').put({
        id: `perf-p-${i}`, name: `Produk uji ${String(i).padStart(3, '0')}`, typeId: types[i % 6], batchYield: 1 + (i % 20), recipe,
        labor: i % 2 ? { mode: 'hourly', hoursPerBatch: 1 + (i % 4), ratePerHour: 20000 } : { mode: 'perUnit', perUnitRp: 5000 },
        packagingPerUnit: 1000, otherCosts: [{ label: 'Gas', amount: 3000, per: 'batch' }], setup: i % 5 === 0 ? { cost: 100000, orderQty: 50 } : undefined,
        machine: i % 6 === 4 ? { hoursPerBatch: 0.5, ratePerHour: 30000 } : undefined,
        pricing: { method: ['margin', 'markup', 'profit'][i % 3], value: [4000, 6000, 10000][i % 3] }, rounding: ['none', 'r500', 'r1000', 'psych'][i % 4],
        tiers: { resellerDiscountBp: 2000, grosirDiscountBp: 2500, grosirMinQty: 12 }, notes: '', createdAt: now, updatedAt: now - i,
      });
    }
    tx.oncomplete = () => { db.close(); res(); };
    tx.onerror = () => rej(tx.error);
  };
});

// ukur di dalam halaman: aksi -> tunggu kondisi -> 2x rAF (frame tergambar)
const measureIn = (page, actionSrc, condSrc) => page.evaluate(async ([a, c]) => {
  const act = new Function(`return (async () => { ${a} })()`); const cond = new Function(`return (${c})`);
  const t0 = performance.now();
  await act();
  await new Promise((res) => { const tick = () => (cond() || performance.now() - t0 > 20000 ? res() : requestAnimationFrame(tick)); tick(); });
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return Math.round(performance.now() - t0);
}, [actionSrc, condSrc]);

async function run(throttle) {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, bypassCSP: true });
  const page = await ctx.newPage();
  await page.goto(APP);
  await page.getByRole('button', { name: 'Lewati' }).click();
  await page.getByRole('button', { name: 'Mulai dengan data contoh' }).click();
  await page.waitForTimeout(300);
  await page.evaluate(seed);
  const cdp = await ctx.newCDPSession(page);
  if (throttle) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  const r = {};
  // render home (reload penuh sampai 206 kartu tergambar)
  const reloads = [];
  for (let i = 0; i < 3; i++) {
    await page.goto('about:blank'); await page.goto(APP + '#/produk');
    await page.waitForFunction(() => document.querySelectorAll('.product-card').length >= 206, null, { timeout: 60000 });
    reloads.push(await page.evaluate(() => new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(() => res(Math.round(performance.now())))))));
  }
  r.homeRenderMs = reloads;
  console.error('home', reloads);
  r.cards = await page.locator('.product-card').count();
  r.tabBahanMs = await measureIn(page, `document.querySelectorAll('[role=tab]')[1].click()`, `document.body.innerText.includes('Menampilkan 300 dari')`);
  console.error('tabBahanMs', JSON.stringify(r.tabBahanMs));
  r.tabHargaMs = await measureIn(page, `document.querySelectorAll('[role=tab]')[2].click()`, `!!document.querySelector('section .tbl tbody tr') && document.body.innerText.includes('Produk uji 199')`);
  console.error('tabHargaMs', JSON.stringify(r.tabHargaMs));
  r.tabProdukMs = await measureIn(page, `document.querySelectorAll('[role=tab]')[0].click()`, `document.querySelectorAll('.product-card').length >= 206`);
  console.error('tabProdukMs', JSON.stringify(r.tabProdukMs));
  r.openFormMs = await measureIn(page, `location.hash = '#/produk/perf-p-7/edit'`, `!!document.querySelector('.sticky-bar .sb-value')`);
  console.error('openFormMs', JSON.stringify(r.openFormMs));
  // input latency: ketik di "Hasil per batch" -> sticky bar berubah
  const lat = [];
  for (let i = 0; i < 10; i++) {
    lat.push(await measureIn(page, `const el=[...document.querySelectorAll('.screen input')].find(e=>e.labels[0]?.innerText.startsWith('Hasil per batch')); window.__prev=document.querySelector('.sb-value').innerText; const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(el,String(${i + 2})); el.dispatchEvent(new Event('input',{bubbles:true}));`, `document.querySelector('.sb-value').innerText !== window.__prev`));
  }
  r.inputLatencyMs = lat; console.error('input', lat);
  // keyboard nyata (Playwright) - waktu per karakter
  const inp = page.getByLabel('Hasil per batch');
  await inp.fill('');
  const tk = Date.now(); await inp.pressSequentially('123456', { delay: 0 }); r.typing6charsMs = Date.now() - tk;
  page.on('dialog', (d) => d.accept());
  await page.goto(APP + '#/harga');
  await page.waitForSelector('input[type=range]');
  const sl = [];
  for (let i = 0; i < 10; i++) {
    sl.push(await measureIn(page, `const s=document.querySelectorAll('input[type=range]')[1]; window.__prev=document.querySelector('.kv-item .kv-value').innerText; const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(s,String(${(i + 1) * 500})); s.dispatchEvent(new Event('input',{bubbles:true}));`, `document.querySelector('.kv-item .kv-value').innerText !== window.__prev`));
  }
  r.sliderMaterialMs = sl;
  console.error('sliderMaterialMs', JSON.stringify(r.sliderMaterialMs));
  const vs = [];
  for (let i = 0; i < 5; i++) {
    vs.push(await measureIn(page, `const s=document.querySelectorAll('input[type=range]')[2]; const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(s,String(${(i + 1) * 1000})); s.dispatchEvent(new Event('input',{bubbles:true}));`, `true`));
  }
  r.sliderVolumeMs = vs;
  console.error('sliderVolumeMs', JSON.stringify(r.sliderVolumeMs));
  await page.screenshot({ path: path.join(OUT, `harga-200produk-throttle${throttle || 1}.png`) });
  await browser.close();
  return r;
}

(async () => {
  const modes = process.argv[2] ? process.argv[2].split(',').map(Number) : [0, 4];
  const out = {}; for (const m of modes) out[m ? `cpu${m}x` : 'noThrottle'] = await run(m);
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  for (const [k, v] of Object.entries(out)) console.log(k, JSON.stringify({ ...v, inputMedian: med(v.inputLatencyMs), inputMax: Math.max(...v.inputLatencyMs), sliderMedian: med(v.sliderMaterialMs), sliderMax: Math.max(...v.sliderMaterialMs) }));
  fs.writeFileSync(path.join(OUT, 'perf.json'), JSON.stringify(out, null, 1));
})().catch((e) => { console.error(e); process.exit(2); });
