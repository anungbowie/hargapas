// Bandingkan hasil recompute independen (audit/recompute.mjs) dengan fungsi asli app (src/).
// Build & jalankan: npx rolldown audit/compare.ts -p node -f esm -o audit/.build/compare.mjs && node audit/.build/compare.mjs
import fs from 'node:fs';
import { SCENARIOS, run, ROUNDING_CASES } from './recompute.mjs';
import { computeProduct, computeChannels, makeCtx } from '../src/data/compute';
import { roundPrice } from '../src/domain/rounding';
import { channelPrice, channelBreakdown, NO_FEES } from '../src/domain/channel';
import { calcHpp } from '../src/domain/hpp';
import { priceFromMargin, priceFromMarkup, marginOf } from '../src/domain/pricing';
import { parseDecimal, parseRupiah, parsePercent } from '../src/domain/validate';
import { tierPrices } from '../src/domain/tiers';
import { DEFAULT_SETTINGS } from '../src/data/seed';
import type { Product, Material, Channel, Settings } from '../src/data/types';

type AnyS = (typeof SCENARIOS)[number] & Record<string, any>;

function toApp(s: AnyS) {
  const mats: Material[] = s.input.materials.map((m: any, i: number) => ({ id: `m${i}`, name: `m${i}`, unit: m.priceUnit, pricePerUnit: m.price, updatedAt: 0 }));
  const settings: Settings = { ...DEFAULT_SETTINGS(0), pphEnabled: s.taxBp > 0, pphBp: s.taxBp || 50, ppnEnabled: !!s.ppnBp, ppnBp: s.ppnBp || 1100 };
  let overheads: { id: string; name: string; monthlyRp: number }[] = [];
  if (s.input.overheadPerUnit) { overheads = [{ id: 'o', name: 'o', monthlyRp: s.input.overheadPerUnit }]; settings.overheadMethod = 'perUnit'; settings.monthlyUnits = 1; }
  else if (s.input.overhead) { overheads = [{ id: 'o', name: 'o', monthlyRp: s.input.overhead.monthly }]; settings.overheadMethod = s.input.overhead.method; settings.monthlyHours = s.input.overhead.hours ?? 0; settings.monthlyUnits = s.input.overhead.units ?? 0; }
  const labor = s.input.labor.mode === 'perUnit' ? { mode: 'perUnit' as const, perUnitRp: s.input.labor.perUnit } : { mode: 'hourly' as const, hoursPerBatch: s.input.labor.hours, ratePerHour: s.input.labor.rate };
  const p: Product = {
    id: s.id, name: s.id, typeId: 'makanan', batchYield: s.input.batchYield,
    recipe: s.input.materials.map((m: any, i: number) => ({ materialId: `m${i}`, qty: m.qty, qtyUnit: m.qtyUnit, wasteBp: m.wasteBp })),
    labor, packagingPerUnit: s.input.packaging ?? 0, otherCosts: [],
    setup: s.input.setup ? { cost: s.input.setup.cost, orderQty: s.input.setup.qty } : undefined,
    pricing: s.pricing, rounding: s.rounding, tiers: { resellerDiscountBp: s.resellerBp ?? 2000, grosirDiscountBp: 2500, grosirMinQty: 12 }, notes: '', createdAt: 0, updatedAt: 0,
  } as Product;
  const channels: Channel[] = Object.entries(s.channels).map(([k, c]: [string, any], i) => ({ id: k, name: k, enabled: true, order: i, feeBp: c.feeBp, voucherBp: c.voucherBp, discountBp: c.discountBp, serviceFeeRp: c.serviceFeeRp, shippingSubsidyRp: 0 }));
  const ctx = makeCtx(mats, overheads as any, settings);
  const calc = computeProduct(p, ctx);
  const rows = computeChannels(p, calc, channels, settings);
  const tiers = calc.price === null ? [] : tierPrices(calc.price, calc.hpp.hpp, p.tiers);
  return { calc, rows, tiers };
}

const report: any[] = [];
let mismatches = 0;
for (const s of SCENARIOS as AnyS[]) {
  const ind = run(s);
  const app = toApp(s);
  const diffs: string[] = [];
  if (app.calc.hpp.hpp !== ind.hpp) diffs.push(`HPP app ${app.calc.hpp.hpp} vs independen ${ind.hpp}`);
  if (app.calc.price !== ind.price) diffs.push(`harga app ${app.calc.price} vs ${ind.price}`);
  if (ind.reseller !== undefined) { const r = app.tiers.find((t) => t.tier === 'reseller'); if (r?.price !== ind.reseller) diffs.push(`reseller app ${r?.price} vs ${ind.reseller}`); }
  for (const row of app.rows) {
    const c = ind.channels[row.channel.id];
    if (c.error) { if (row.ok) diffs.push(`channel ${row.channel.id}: app TIDAK error (harga ${row.rounded})`); continue; }
    if (!row.ok) { diffs.push(`channel ${row.channel.id}: app error ${row.error}`); continue; }
    if (row.price !== c.raw) diffs.push(`channel ${row.channel.id} raw app ${row.price} vs ${c.raw}`);
    if (row.rounded !== c.rounded) diffs.push(`channel ${row.channel.id} bulat app ${row.rounded} vs ${c.rounded}`);
    if (c.withPpn && row.priceWithPpn !== c.withPpn) diffs.push(`PPN app ${row.priceWithPpn} vs ${c.withPpn}`);
    if (row.breakdown && Math.abs(row.breakdown.net - c.net) > 0) diffs.push(`net app ${row.breakdown.net} vs ${c.net}`);
  }
  if (diffs.length) mismatches++;
  report.push({ id: s.id, independen: { hpp: ind.hpp, price: ind.price, reseller: ind.reseller, channels: Object.fromEntries(Object.entries(ind.channels).map(([k, v]: any) => [k, v.error ?? v.rounded])) },
    app: { hpp: app.calc.hpp.hpp, price: app.calc.price, priceError: app.calc.priceError, channels: Object.fromEntries(app.rows.map((r) => [r.channel.id, r.ok ? r.rounded : r.error])), marginBp: app.calc.marginBp, channelMarginBp: Object.fromEntries(app.rows.map((r) => [r.channel.id, r.breakdown?.marginBp ?? null])) }, diffs });
  console.log(`${diffs.length ? 'BEDA' : 'SAMA'} ${s.id}: app HPP ${app.calc.hpp.hpp} harga ${app.calc.price} | channel ${app.rows.map((r) => `${r.channel.id}=${r.ok ? r.rounded : 'ERR'}`).join(', ')}${diffs.length ? '\n   ' + diffs.join('\n   ') : ''}`);
}

// Pembulatan
const rnd = ROUNDING_CASES.map(([p, m, e]: any) => ({ p, m, e, app: roundPrice(p, m) }));
const rndBad = rnd.filter((x) => x.app !== x.e);
console.log('Pembulatan app vs spesifikasi:', rndBad.length ? rndBad : `semua ${rnd.length} kasus sama`);

// Edge cases langsung ke fungsi app
const edge: Record<string, unknown> = {};
const base = { batchYield: 1, materials: [], labor: { mode: 'perUnit' as const, perUnitRp: 0 }, packagingPerUnit: 0, otherCosts: [] };
edge['calcHpp yield 0'] = calcHpp({ ...base, batchYield: 0 }).errors;
edge['calcHpp yield NaN'] = calcHpp({ ...base, batchYield: NaN }).errors;
edge['calcHpp nilai negatif (perUnit -5000)'] = calcHpp({ ...base, labor: { mode: 'perUnit', perUnitRp: -5000 } }).hpp;
edge['calcHpp NaN kemasan'] = calcHpp({ ...base, packagingPerUnit: NaN }).hpp;
edge['calcHpp Infinity kemasan'] = calcHpp({ ...base, packagingPerUnit: Infinity }).hpp;
edge['calcHpp satuan tidak cocok kg vs liter'] = calcHpp({ ...base, materials: [{ name: 'x', pricePerUnit: 1000, priceUnit: 'kg', qty: 1, qtyUnit: 'liter', wasteBp: 0 }] }).errors;
edge['priceFromMargin 100%'] = priceFromMargin(1000, 10000);
edge['priceFromMargin 99,99%'] = priceFromMargin(1000, 9999);
edge['priceFromMargin negatif'] = priceFromMargin(1000, -1);
edge['priceFromMarkup HPP 0'] = priceFromMarkup(0, 5000);
edge['marginOf harga 0'] = marginOf(0, 100);
edge['channelPrice penyebut tepat 0'] = channelPrice({ hpp: 1000, fees: { ...NO_FEES, feeBp: 6000 }, taxBp: 0, target: { kind: 'margin', bp: 4000 } });
edge['channelPrice penyebut negatif'] = channelPrice({ hpp: 1000, fees: { ...NO_FEES, feeBp: 9000 }, taxBp: 500, target: { kind: 'margin', bp: 4000 } });
edge['channelPrice NaN fee'] = channelPrice({ hpp: 1000, fees: { ...NO_FEES, feeBp: NaN }, taxBp: 0, target: { kind: 'margin', bp: 4000 } });
edge['channelPrice target laba, potongan 100%'] = channelPrice({ hpp: 1000, fees: { ...NO_FEES, feeBp: 10000 }, taxBp: 0, target: { kind: 'profit', rp: 100 } });
edge['channelBreakdown harga 0'] = channelBreakdown(0, 1000, NO_FEES, 0).marginBp;
edge['roundPrice NaN'] = roundPrice(NaN, 'r500');
edge['roundPrice negatif'] = roundPrice(-100, 'psych');
edge['roundPrice 0 psych'] = roundPrice(0, 'psych');
edge['roundPrice 1e15 psych'] = roundPrice(1e15, 'psych');
edge['parseRupiah ""'] = parseRupiah('');
edge['parseRupiah "-1"'] = parseRupiah('-1');
edge['parseRupiah "abc"'] = parseRupiah('abc');
edge['parseRupiah "1.000.000.000.001"'] = parseRupiah('1.000.000.000.001');
edge['parseRupiah "1.000.000.000.000"'] = parseRupiah('1.000.000.000.000');
edge['parseRupiah "NaN"'] = parseRupiah('NaN');
edge['parseRupiah "1e5"'] = parseRupiah('1e5');
edge['parseRupiah "1.2.3"'] = parseRupiah('1.2.3');
edge['parseDecimal "1,25"'] = parseDecimal('1,25');
edge['parseDecimal "1.25"'] = parseDecimal('1.25');
edge['parseDecimal "1.250" (ambigu)'] = parseDecimal('1.250');
edge['parseDecimal "0.250"'] = parseDecimal('0.250');
edge['parseDecimal "Infinity"'] = parseDecimal('Infinity');
edge['parsePercent "100,5"'] = parsePercent('100,5');
edge['parsePercent "8,555"'] = parsePercent('8,555');
// Konsistensi besar: Rp 1 triliun x qty 1e9 (batas maks input)
const huge = calcHpp({ ...base, materials: [{ name: 'x', pricePerUnit: 1e12, priceUnit: 'pcs', qty: 1e9, qtyUnit: 'pcs', wasteBp: 0 }] });
edge['calcHpp Rp1T x 1e9 (melebihi MAX_SAFE_INTEGER?)'] = { hpp: huge.hpp, safe: Number.isSafeInteger(huge.hpp), exact: huge.exact.hpp.toString() };

// Sweep konsistensi: margin bersih channel >= target untuk banyak kombinasi acak
let sweepN = 0, sweepBad: any[] = [], maxOver = 0;
let seed = 42; const rnd01 = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
for (let i = 0; i < 20000; i++) {
  const hpp = Math.floor(rnd01() * 2_000_000) + 1;
  const fees = { feeBp: Math.floor(rnd01() * 1500), voucherBp: Math.floor(rnd01() * 500), discountBp: Math.floor(rnd01() * 3000), serviceFeeRp: Math.floor(rnd01() * 5000), shippingSubsidyRp: Math.floor(rnd01() * 10000) };
  const tax = rnd01() < 0.5 ? 50 : 0;
  const mbp = Math.floor(rnd01() * 6000);
  const modes = ['none', 'r500', 'r1000', 'psych'] as const; const mode = modes[i % 4];
  const r = channelPrice({ hpp, fees, taxBp: tax, target: { kind: 'margin', bp: mbp } });
  if (!r.ok) continue;
  sweepN++;
  const rounded = roundPrice(r.value.price, mode);
  const b = channelBreakdown(rounded, hpp, fees, tax);
  // margin eksak = exactProfit / price
  const exactMarginBp = b.exactProfit.div(rounded).times(10000).toNumber();
  if (exactMarginBp < mbp - 1e-9) sweepBad.push({ hpp, fees, tax, mbp, mode, price: r.value.price, rounded, exactMarginBp });
  if (mode === 'none') maxOver = Math.max(maxOver, exactMarginBp - mbp);
}
console.log(`Sweep ${sweepN} kombinasi: margin < target = ${sweepBad.length}; kelebihan margin maks (tanpa pembulatan mode) = ${maxOver.toFixed(4)} bp`);
for (const [k, v] of Object.entries(edge)) console.log(`  ${k}:`, JSON.stringify(v));

fs.mkdirSync('audit-artifacts', { recursive: true });
fs.writeFileSync('audit-artifacts/compare.json', JSON.stringify({ report, mismatches, rounding: rnd, edge, sweep: { n: sweepN, bad: sweepBad.slice(0, 20), badCount: sweepBad.length, maxOverBp: maxOver } }, null, 2));
console.log(`\nSELISIH skenario: ${mismatches}`);
