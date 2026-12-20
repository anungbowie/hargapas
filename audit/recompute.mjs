// Audit independen: implementasi ulang rumus dari SPESIFIKASI (tidak mengimpor src/).
// Pakai BigInt-rasional (pembilang/penyebut) supaya tidak ada error float.
// Jalankan: node audit/recompute.mjs  -> menulis audit-artifacts/recompute.json

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------- Rasional eksak ----------
const gcd = (a, b) => { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) [a, b] = [b, a % b]; return a; };
class Q {
  constructor(n, d = 1n) { if (d === 0n) throw new Error('div0'); if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; this.n = n / g; this.d = d / g; }
  static of(x) {
    if (x instanceof Q) return x;
    if (typeof x === 'bigint') return new Q(x);
    const s = String(x);
    if (!/^-?\d+(\.\d+)?$/.test(s)) throw new Error('bad num ' + s);
    const [i, f = ''] = s.replace('-', '').split('.');
    const n = BigInt(i + f) * (s.startsWith('-') ? -1n : 1n);
    return new Q(n, 10n ** BigInt(f.length));
  }
  add(o) { o = Q.of(o); return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { o = Q.of(o); return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { o = Q.of(o); return new Q(this.n * o.n, this.d * o.d); }
  div(o) { o = Q.of(o); return new Q(this.n * o.d, this.d * o.n); }
  ceil() { const q = this.n / this.d; return (this.n % this.d !== 0n && this.n > 0n) ? q + 1n : q; }
  roundHalfUp() { // untuk nilai >= 0
    const twice = this.mul(2); const q = this.n / this.d; const r = this.sub(new Q(q));
    return r.mul(2).n >= r.mul(2).d ? q + 1n : q;
  }
  num() { return Number(this.n) / Number(this.d); }
  sign() { return this.n === 0n ? 0 : this.n > 0n ? 1 : -1; }
}
const q = Q.of;
const pct = (bp) => q(bp).div(10000);

// ---------- Spesifikasi ----------
const UNIT = { gr: ['m', 1], kg: ['m', 1000], ml: ['v', 1], liter: ['v', 1000], pcs: ['n', 1], cm: ['l', 1], meter: ['l', 100], jam: ['t', 1] };
function conv(qty, from, to) { if (UNIT[from][0] !== UNIT[to][0]) return null; return q(qty).mul(UNIT[from][1]).div(UNIT[to][1]); }

/** HPP per unit sesuai spesifikasi: bahan x (1+susut) / yield + tenaga + kemasan + lain + setup + mesin + overhead. */
function hpp(s) {
  const y = q(s.batchYield);
  let mat = q(0);
  for (const m of s.materials) mat = mat.add(conv(m.qty, m.qtyUnit, m.priceUnit).mul(m.price).mul(q(1).add(pct(m.wasteBp))));
  mat = mat.div(y);
  let labor = q(0), hoursPerUnit = q(0);
  if (s.labor.mode === 'perUnit') labor = q(s.labor.perUnit);
  else { labor = q(s.labor.hours).mul(s.labor.rate).div(y); hoursPerUnit = q(s.labor.hours).div(y); }
  const pack = q(s.packaging ?? 0);
  let other = q(0);
  for (const c of s.other ?? []) other = other.add(c.per === 'unit' ? q(c.amount) : q(c.amount).div(y));
  const setup = s.setup ? q(s.setup.cost).div(s.setup.qty) : q(0);
  const machine = s.machine ? q(s.machine.hours).mul(s.machine.rate).div(y) : q(0);
  let oh = q(0);
  if (s.overhead) {
    if (s.overhead.method === 'perUnit') oh = q(s.overhead.monthly).div(s.overhead.units);
    else oh = q(s.overhead.monthly).div(s.overhead.hours).mul(hoursPerUnit);
  }
  if (s.overheadPerUnit) oh = q(s.overheadPerUnit);
  const total = mat.add(labor).add(pack).add(other).add(setup).add(machine).add(oh);
  return { exact: total, rp: total.roundHalfUp(), parts: { mat: mat.num(), labor: labor.num(), pack: pack.num(), other: other.num(), setup: setup.num(), machine: machine.num(), oh: oh.num() } };
}

function roundMode(p, mode) {
  p = BigInt(p);
  const ceilTo = (k) => ((p + k - 1n) / k) * k;
  if (mode === 'r500') return ceilTo(500n);
  if (mode === 'r1000') return ceilTo(1000n);
  if (mode === 'psych') { // harga terkecil berakhiran ...900 yang >= p
    let base = (p / 1000n) * 1000n + 900n; if (base < p) base += 1000n; return base;
  }
  return p;
}

/** Target margin setara untuk channel. markup m -> m/(1+m) (dibulatkan ke bp, half-up, seperti spesifikasi bp integer). */
function targetMarginBp(pricing) {
  if (pricing.method === 'margin') return { bp: pricing.value };
  if (pricing.method === 'markup') { const m = pct(pricing.value); return { bp: Number(m.div(q(1).add(m)).mul(10000).roundHalfUp()) }; }
  return { profit: pricing.value };
}

function basePrice(hppRp, pricing) {
  if (pricing.method === 'margin') { if (pricing.value >= 10000) return null; return q(hppRp).div(q(1).sub(pct(pricing.value))).ceil(); }
  if (pricing.method === 'markup') return q(hppRp).mul(q(1).add(pct(pricing.value))).ceil();
  return BigInt(hppRp) + BigInt(pricing.value);
}

function channel(hppRp, ch, taxBp, pricing, rounding, ppnBp = 0) {
  const t = targetMarginBp(pricing);
  const cutsBp = ch.feeBp + ch.voucherBp + ch.discountBp + taxBp;
  const denomBp = 10000 - cutsBp - (t.bp ?? 0);
  if (denomBp <= 0) return { error: `penyebut ${denomBp} bp <= 0` };
  const fixed = q(ch.serviceFeeRp ?? 0).add(ch.shippingRp ?? 0);
  const num = q(hppRp).add(fixed).add(t.profit ?? 0);
  const raw = num.div(pct(denomBp)).ceil();
  const rounded = roundMode(raw, rounding);
  const P = q(rounded);
  const cuts = P.mul(pct(cutsBp)).add(fixed);
  const profit = P.sub(cuts).sub(hppRp);
  const margin = profit.div(P);
  // margin sebelum pembulatan mode (harga raw)
  const Praw = q(raw); const profitRaw = Praw.sub(Praw.mul(pct(cutsBp)).add(fixed)).sub(hppRp);
  return {
    raw: Number(raw), rounded: Number(rounded), net: Number(P.sub(cuts).roundHalfUp()), profitExact: profit.num(), marginPct: margin.num() * 100,
    marginRawPct: profitRaw.div(Praw).num() * 100, targetMarginPct: t.bp !== undefined ? t.bp / 100 : null,
    marginOk: t.bp !== undefined ? margin.sub(pct(t.bp)).sign() >= 0 : profit.sub(t.profit).sign() >= 0,
    withPpn: ppnBp ? Number(P.mul(q(1).add(pct(ppnBp))).ceil()) : null,
  };
}

// ---------- Skenario ----------
const NONE = { feeBp: 0, voucherBp: 0, discountBp: 0, serviceFeeRp: 0 };
export const SCENARIOS = [
  {
    id: 'S1-kue', title: 'Kue: bahan 8.000 susut 5%, tenaga 2.000, kemasan 1.500, overhead 1.000/unit, margin 40%',
    input: { batchYield: 1, materials: [{ qty: 1, qtyUnit: 'pcs', priceUnit: 'pcs', price: 8000, wasteBp: 500 }], labor: { mode: 'perUnit', perUnit: 2000 }, packaging: 1500, overheadPerUnit: 1000 },
    pricing: { method: 'margin', value: 4000 }, rounding: 'none', taxBp: 0,
    channels: { offline: NONE, shopee: { feeBp: 800, voucherBp: 200, discountBp: 0, serviceFeeRp: 0 } },
    expect: { hpp: 12900, price: 21500, ch: { shopee: 25800 } },
  },
  {
    id: 'S2-kaos', title: 'Kaos: kain 1,2 m @45.000 susut 10%, jahit 15.000, setup 150.000/50, margin 40%, reseller -20%',
    input: { batchYield: 1, materials: [{ qty: 1.2, qtyUnit: 'meter', priceUnit: 'meter', price: 45000, wasteBp: 1000 }], labor: { mode: 'perUnit', perUnit: 15000 }, packaging: 0, setup: { cost: 150000, qty: 50 } },
    pricing: { method: 'margin', value: 4000 }, rounding: 'none', taxBp: 0, resellerBp: 2000,
    channels: { offline: NONE },
    expect: { hpp: 77400, price: 129000, reseller: 103200 },
  },
  {
    id: 'S3-rajut-jam', title: 'Rajut: yield 4/batch, benang 120 gr @120.000/kg susut 5%, 3 jam x 20.000, kemasan 1.000, overhead per jam 1.750.000/200 jam, margin 35%, bulat 1.000',
    input: { batchYield: 4, materials: [{ qty: 120, qtyUnit: 'gr', priceUnit: 'kg', price: 120000, wasteBp: 500 }], labor: { mode: 'hourly', hours: 3, rate: 20000 }, packaging: 1000, overhead: { method: 'perHour', monthly: 1750000, hours: 200 } },
    pricing: { method: 'margin', value: 3500 }, rounding: 'r1000', taxBp: 0,
    channels: { offline: NONE },
    expect: { hpp: 26343 },
  },
  {
    id: 'S4-marketplace-pph', title: 'Marketplace: HPP 50.000, fee 6,5% + voucher 2% + Rp1.000/order, PPh 0,5%, margin 30%, psikologis, PPN 11%',
    input: { batchYield: 1, materials: [{ qty: 1, qtyUnit: 'pcs', priceUnit: 'pcs', price: 50000, wasteBp: 0 }], labor: { mode: 'perUnit', perUnit: 0 } },
    pricing: { method: 'margin', value: 3000 }, rounding: 'psych', taxBp: 50, ppnBp: 1100,
    channels: { tokotiktok: { feeBp: 650, voucherBp: 200, discountBp: 0, serviceFeeRp: 1000 } },
    expect: { hpp: 50000, ch: { tokotiktok: 83900 } },
  },
  {
    id: 'S5-markup', title: 'Markup 60%: HPP 30.000 -> 48.000; channel Shopee 8%+2%+Rp1.250 dengan margin setara 37,5%, bulat 500',
    input: { batchYield: 1, materials: [{ qty: 1, qtyUnit: 'pcs', priceUnit: 'pcs', price: 20000, wasteBp: 0 }], labor: { mode: 'perUnit', perUnit: 10000 } },
    pricing: { method: 'markup', value: 6000 }, rounding: 'r500', taxBp: 0,
    channels: { offline: NONE, shopee: { feeBp: 800, voucherBp: 200, discountBp: 0, serviceFeeRp: 1250 } },
    expect: { hpp: 30000, price: 48000, ch: { shopee: 60000 } },
  },
  {
    id: 'S6-laba-rp', title: 'Target laba Rp 5.000, HPP 10.000, Shopee 8%+2%+Rp1.250 (target laba)',
    input: { batchYield: 1, materials: [{ qty: 1, qtyUnit: 'pcs', priceUnit: 'pcs', price: 10000, wasteBp: 0 }], labor: { mode: 'perUnit', perUnit: 0 } },
    pricing: { method: 'profit', value: 5000 }, rounding: 'none', taxBp: 0,
    channels: { shopee: { feeBp: 800, voucherBp: 200, discountBp: 0, serviceFeeRp: 1250 } },
    expect: { hpp: 10000, price: 15000, ch: { shopee: 18056 } },
  },
  {
    id: 'S7-penyebut-nol', title: 'Fee 30% + margin 70% => penyebut 0 => harus error',
    input: { batchYield: 1, materials: [{ qty: 1, qtyUnit: 'pcs', priceUnit: 'pcs', price: 10000, wasteBp: 0 }], labor: { mode: 'perUnit', perUnit: 0 } },
    pricing: { method: 'margin', value: 7000 }, rounding: 'none', taxBp: 0,
    channels: { mahal: { feeBp: 3000, voucherBp: 0, discountBp: 0, serviceFeeRp: 0 } },
    expect: { hpp: 10000, chError: { mahal: true } },
  },
  {
    id: 'S8-triliun', title: 'Angka sangat besar: bahan Rp 1 triliun/pcs, margin 40%, bulat 1.000',
    input: { batchYield: 1, materials: [{ qty: 1, qtyUnit: 'pcs', priceUnit: 'pcs', price: 1_000_000_000_000, wasteBp: 0 }], labor: { mode: 'perUnit', perUnit: 0 } },
    pricing: { method: 'margin', value: 4000 }, rounding: 'r1000', taxBp: 0,
    channels: { shopee: { feeBp: 800, voucherBp: 200, discountBp: 0, serviceFeeRp: 1250 } },
    expect: { hpp: 1_000_000_000_000 },
  },
];

export function run(s) {
  const h = hpp(s.input);
  const bp = basePrice(Number(h.rp), s.pricing);
  const price = bp === null ? null : Number(roundMode(bp, s.rounding));
  const out = { id: s.id, hpp: Number(h.rp), hppExact: h.exact.num(), parts: h.parts, rawPrice: bp === null ? null : Number(bp), price, channels: {} };
  if (s.resellerBp) out.reseller = Number(q(price).mul(q(1).sub(pct(s.resellerBp))).roundHalfUp());
  for (const [k, ch] of Object.entries(s.channels)) out.channels[k] = channel(Number(h.rp), ch, s.taxBp, s.pricing, s.rounding, s.ppnBp ?? 0);
  // cek ekspektasi pemilik produk
  const fails = [];
  const e = s.expect;
  if (e.hpp !== undefined && e.hpp !== out.hpp) fails.push(`hpp ${out.hpp} != ${e.hpp}`);
  if (e.price !== undefined && e.price !== out.price) fails.push(`price ${out.price} != ${e.price}`);
  if (e.reseller !== undefined && e.reseller !== out.reseller) fails.push(`reseller ${out.reseller} != ${e.reseller}`);
  for (const [k, v] of Object.entries(e.ch ?? {})) if (out.channels[k].rounded !== v) fails.push(`ch.${k} ${out.channels[k].rounded} != ${v}`);
  for (const k of Object.keys(e.chError ?? {})) if (!out.channels[k].error) fails.push(`ch.${k} harusnya error`);
  for (const [k, c] of Object.entries(out.channels)) if (!c.error && !c.marginOk) fails.push(`ch.${k} margin ${c.marginPct} < target`);
  out.expectOk = fails.length === 0; out.fails = fails;
  return out;
}

// Edge pembulatan
export const ROUNDING_CASES = [
  [21150, 'r500', 21500], [21500, 'r500', 21500], [21150, 'r1000', 22000], [21000, 'r1000', 21000],
  [21500, 'psych', 21900], [21900, 'psych', 21900], [21901, 'psych', 22900], [500, 'psych', 900], [1, 'psych', 900], [900, 'psych', 900], [901, 'psych', 1900], [1, 'r500', 500], [1, 'none', 1],
];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const results = SCENARIOS.map(run);
  const rounding = ROUNDING_CASES.map(([p, m, exp]) => ({ p, m, exp, got: Number(roundMode(p, m)) }));
  for (const r of results) {
    console.log(`${r.expectOk ? 'OK  ' : 'FAIL'} ${r.id}: HPP ${r.hpp} (eksak ${r.hppExact}) harga ${r.price} ${r.reseller ? 'reseller ' + r.reseller : ''}`);
    for (const [k, c] of Object.entries(r.channels)) console.log(`      ${k}: ${c.error ?? `raw ${c.raw} -> ${c.rounded}, margin ${c.marginPct.toFixed(3)}% (sebelum bulat ${c.marginRawPct.toFixed(3)}%, target ${c.targetMarginPct}%)${c.withPpn ? ', +PPN ' + c.withPpn : ''}`}`);
    if (r.fails.length) console.log('      ' + r.fails.join('; '));
  }
  console.log('Pembulatan:', rounding.every((x) => x.got === x.exp) ? 'semua OK' : rounding.filter((x) => x.got !== x.exp));
  fs.mkdirSync(path.join(__dirname, '..', 'audit-artifacts'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, '..', 'audit-artifacts', 'recompute.json'), JSON.stringify({ results, rounding }, null, 2));
}
