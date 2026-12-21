// Audit tampilan: screenshot 4 viewport x 5 layar, deteksi overflow horizontal & teks terpotong,
// inputmode, ukuran tap target, dan axe-core (WCAG 2 AA). Jalankan: node audit/layout.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const APP = process.env.APP_URL || 'http://localhost:4173/hargapas/';
const OUT = path.join(__dirname, '..', 'audit-artifacts', 'layout');
fs.mkdirSync(OUT, { recursive: true });
const AXE = fs.readFileSync('/tmp/axe/node_modules/axe-core/axe.min.js', 'utf8');
const VPS = [[360, 640], [390, 844], [768, 1024], [1366, 768]];
const LONG = 'Kue lapis legit premium spesial lebaran ukuran besar 24x24 cm dengan topping keju edam dan kismis (pesanan khusus)';
const LONGWORD = 'Supercalifragilisticexpialidocious_TanpaSpasi_' + 'X'.repeat(60);

const overflowProbe = (rootSel) => {
  const root = rootSel ? document.querySelector(rootSel) : document.body;
  const W = document.documentElement.clientWidth;
  const scrollW = document.scrollingElement.scrollWidth;
  const excluded = (el) => !!el.closest('.table-scroll, .chips-scroll, .steps');
  const offenders = [];
  const clipped = [];
  for (const el of root.querySelectorAll('*')) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (!excluded(el) && (r.right > W + 1 || r.left < -1) && cs.position !== 'fixed') {
      offenders.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 40), text: (el.innerText || '').slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
    }
    // teks terpotong: elemen berisi teks langsung, overflow hidden/clip, dan konten lebih lebar
    const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    if (hasText && !excluded(el) && (el.scrollWidth > el.clientWidth + 1) && /hidden|clip/.test(cs.overflowX) ) {
      clipped.push({ tag: el.tagName.toLowerCase(), cls: String(el.className).slice(0, 40), text: el.innerText.slice(0, 50), sw: el.scrollWidth, cw: el.clientWidth, ellipsis: cs.textOverflow === 'ellipsis' });
    }
  }
  // buang anak dari offender yang sama (laporkan elemen terluar saja)
  return { W, scrollW, docOverflow: scrollW > W, offenders: offenders.slice(0, 15), offenderCount: offenders.length, clipped: clipped.slice(0, 15), clippedCount: clipped.length };
};

(async () => {
  const remote = !/^https?:\/\/(localhost|127\.)/.test(APP);
  const browser = await chromium.launch(remote && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {});
  const summary = [];
  let axeAll = {};
  for (const [w, h] of VPS) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: w < 800, hasTouch: w < 800, bypassCSP: true, deviceScaleFactor: 1, ignoreHTTPSErrors: remote });
    const page = await ctx.newPage();
    await page.goto(APP);
    await page.getByRole('button', { name: 'Lewati' }).click();
    await page.getByRole('button', { name: 'Mulai dengan data contoh' }).click();
    await page.waitForTimeout(400);
    // stress: nama panjang & kata tanpa spasi
    await page.evaluate(([LONG, LONGWORD]) => new Promise((res) => {
      const r = indexedDB.open('hargajual_app');
      r.onsuccess = () => { const db = r.result; const tx = db.transaction(['products', 'materials'], 'readwrite');
        const ps = tx.objectStore('products'); const g = ps.get('smp-p-kaos'); g.onsuccess = () => { ps.put({ ...g.result, id: 'long-1', name: LONG, notes: LONGWORD }); ps.put({ ...g.result, id: 'long-2', name: LONGWORD }); };
        const ms = tx.objectStore('materials'); ms.put({ id: 'long-m', name: LONGWORD, unit: 'kg', pricePerUnit: 999999999, updatedAt: Date.now() });
        tx.oncomplete = () => { db.close(); res(); }; };
    }), [LONG, LONGWORD]);
    await page.reload();
    await page.waitForTimeout(500);
    const screens = [['produk', '#/produk'], ['bahan', '#/bahan'], ['harga', '#/harga'], ['detail', '#/produk/smp-p-kaos'], ['detail-panjang', '#/produk/long-2'], ['form', '#/produk/smp-p-kaos/edit'], ['form-harga', '#/produk/smp-p-kaos/edit']];
    for (const [name, hash] of screens) {
      await page.goto(APP + hash);
      await page.waitForTimeout(350);
      if (name === 'form-harga') { await page.getByRole('button', { name: /Harga/ }).first().click(); await page.waitForTimeout(250); }
      const file = path.join(OUT, `${w}x${h}-${name}.png`);
      const overlay = !['produk', 'bahan', 'harga'].includes(name);
      const probe = await page.evaluate(overflowProbe, overlay ? '.screen' : null);
      if (overlay) {
        const fullH = await page.evaluate(() => { const b = document.querySelector('.screen-body'); return b ? b.scrollHeight + (document.querySelector('.screen-header, header')?.offsetHeight || 80) + 140 : innerHeight; });
        await page.setViewportSize({ width: w, height: Math.min(Math.max(h, fullH), 6000) });
        await page.waitForTimeout(150);
        await page.screenshot({ path: file });
        await page.setViewportSize({ width: w, height: h });
      } else await page.screenshot({ path: file, fullPage: true });
      summary.push({ vp: `${w}x${h}`, screen: name, ...probe, screenshot: path.relative(path.join(__dirname, '..'), file) });
      if (w === 390) {
        await page.addScriptTag({ content: AXE });
        const ax = await page.evaluate(async () => { const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21aa'] } }); return r.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, help: v.help, sample: v.nodes.slice(0, 3).map((n) => n.target.join(' ') + ' :: ' + (n.failureSummary || '').split('\n').slice(1, 2).join('')) })); });
        axeAll[name] = ax;
      }
      // leave form without confirm dialog
      page.removeAllListeners('dialog'); page.on('dialog', (d) => d.accept());
    }
    // inputmode + tap targets di form (semua langkah) pada 390
    if (w === 390) {
      const inputs = [];
      await page.goto(APP + '#/produk/smp-p-kaos/edit');
      await page.waitForTimeout(300);
      const steps = await page.locator('.steps .step').count();
      for (let i = 0; i < steps; i++) {
        await page.locator('.steps .step').nth(i).click();
        await page.waitForTimeout(200);
        inputs.push(...await page.evaluate(() => [...document.querySelectorAll('.screen input, .screen textarea, .screen select')].map((el) => ({ label: (el.labels?.[0]?.innerText || el.getAttribute('aria-label') || '').split('\n')[0].slice(0, 40), type: el.type, inputmode: el.getAttribute('inputmode'), h: Math.round(el.getBoundingClientRect().height) }))));
      }
      fs.writeFileSync(path.join(OUT, 'inputs-form.json'), JSON.stringify(inputs, null, 1));
      // material editor, settings
      for (const hash of ['#/bahan/baru', '#/pengaturan']) {
        await page.goto(APP + hash); await page.waitForTimeout(300);
        inputs.push(...await page.evaluate((hash) => [...document.querySelectorAll('.screen input[type=text]')].map((el) => ({ screen: hash, label: (el.labels?.[0]?.innerText || '').split('\n')[0].slice(0, 40), type: el.type, inputmode: el.getAttribute('inputmode') })), hash));
      }
      fs.writeFileSync(path.join(OUT, 'inputs.json'), JSON.stringify(inputs, null, 1));
      const tap = [];
      for (const hash of ['#/produk', '#/bahan', '#/harga', '#/produk/smp-p-kaos', '#/produk/smp-p-kaos/edit', '#/backup', '#/pengaturan']) {
        await page.goto(APP + hash); await page.waitForTimeout(300);
        tap.push(...await page.evaluate((hash) => [...document.querySelectorAll('button, a, [role=tab], label.btn, summary, input[type=checkbox], input[type=range]')].filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map((el) => { const r = el.getBoundingClientRect(); const cls = String(el.className); return { screen: hash, el: el.tagName.toLowerCase(), cls: cls.slice(0, 40), text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height), primary: /btn-primary|btn-lime|btn-block|tab\b/.test(cls) }; }), hash));
      }
      fs.writeFileSync(path.join(OUT, 'tap-targets.json'), JSON.stringify(tap, null, 1));
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'overflow.json'), JSON.stringify(summary, null, 1));
  fs.writeFileSync(path.join(OUT, 'axe.json'), JSON.stringify(axeAll, null, 1));
  for (const s of summary) console.log(`${s.vp.padEnd(9)} ${s.screen.padEnd(15)} docOverflow=${s.docOverflow} (scrollW ${s.scrollW}/${s.W}) offenders=${s.offenderCount} clipped=${s.clippedCount}`);
  for (const [k, v] of Object.entries(axeAll)) console.log(`axe ${k}: ${v.map((x) => `${x.id}(${x.impact},${x.n})`).join(', ') || 'tidak ada pelanggaran'}`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(2); });
