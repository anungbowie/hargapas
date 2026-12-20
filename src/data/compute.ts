import { calcHpp, type HppBreakdown, type HppInput, type MaterialLine } from '../domain/hpp';
import { priceByMethod, marginOf, statusOf, type Status, type Thresholds } from '../domain/pricing';
import { roundPrice } from '../domain/rounding';
import { channelPrice, channelBreakdown, withPpn, type Target, type ChannelBreakdown } from '../domain/channel';
import { tierPrices, type TierPrice } from '../domain/tiers';
import { BP_FULL, D, toBp, type Bp, type Rp } from '../domain/money';
import type { Channel, Material, Overhead, Product, Settings } from './types';

export interface Ctx {
  materials: Map<string, Material>;
  overheadTotal: Rp;
  settings: Settings;
}

export function makeCtx(materials: Material[], overheads: Overhead[], settings: Settings): Ctx {
  return {
    materials: new Map(materials.map((m) => [m.id, m])),
    overheadTotal: overheads.reduce((s, o) => s + (Number.isFinite(o.monthlyRp) ? o.monthlyRp : 0), 0),
    settings,
  };
}

export function thresholds(s: Settings): Thresholds {
  return { thinBelowBp: s.thinBelowBp };
}

export function taxBp(s: Settings): Bp {
  return s.pphEnabled ? s.pphBp : 0;
}

export function toHppInput(p: Product, ctx: Ctx): { input: HppInput; missing: string[] } {
  const missing: string[] = [];
  const materials: MaterialLine[] = [];
  for (const line of p.recipe) {
    const m = ctx.materials.get(line.materialId);
    if (!m) {
      missing.push(line.materialId);
      continue;
    }
    materials.push({ name: m.name, pricePerUnit: m.pricePerUnit, priceUnit: m.unit, qty: line.qty, qtyUnit: line.qtyUnit, wasteBp: line.wasteBp });
  }
  return {
    missing,
    input: {
      batchYield: p.batchYield,
      materials,
      labor: p.labor,
      packagingPerUnit: p.packagingPerUnit,
      otherCosts: p.otherCosts,
      setup: p.setup,
      machine: p.machine,
      overhead: {
        method: ctx.settings.overheadMethod,
        monthlyTotal: ctx.overheadTotal,
        monthlyUnits: ctx.settings.monthlyUnits,
        monthlyHours: ctx.settings.monthlyHours,
      },
    },
  };
}

export interface ProductCalc {
  hpp: HppBreakdown;
  /** Harga dari metode (sebelum pembulatan). */
  rawPrice: Rp | null;
  /** Harga rekomendasi setelah pembulatan. */
  recommended: Rp | null;
  /** Harga yang dipakai: currentPrice kalau diisi, kalau tidak = rekomendasi. */
  price: Rp | null;
  marginBp: Bp | null;
  profit: Rp | null;
  status: Status;
  priceError?: string;
  /** Harga di bawah HPP. */
  belowHpp: boolean;
  /** Margin di bawah batas minimum (alert). */
  belowMin: boolean;
  /** Saran harga baru kalau belowMin. */
  suggested: Rp | null;
  warnings: string[];
  errors: string[];
}

/** Target margin yang setara untuk dipakai di channel. Markup m -> margin m/(1+m). */
export function channelTarget(p: Product): Target {
  if (p.pricing.method === 'profit') return { kind: 'profit', rp: p.pricing.value };
  if (p.pricing.method === 'margin') return { kind: 'margin', bp: p.pricing.value };
  const m = D(p.pricing.value).div(BP_FULL);
  return { kind: 'margin', bp: toBp(m.div(D(1).plus(m)).times(BP_FULL)) };
}

export function computeProduct(p: Product, ctx: Ctx, hppInputOverride?: HppInput): ProductCalc {
  const { input, missing } = toHppInput(p, ctx);
  const hpp = calcHpp(hppInputOverride ?? input);
  const errors = [...hpp.errors];
  if (missing.length) errors.push(`${missing.length} bahan di resep sudah dihapus dari daftar bahan.`);
  const r = priceByMethod(hpp.hpp, p.pricing.method, p.pricing.value);
  const rawPrice = r.ok ? r.value : null;
  const recommended = rawPrice === null ? null : roundPrice(rawPrice, p.rounding);
  const price = p.currentPrice && p.currentPrice > 0 ? p.currentPrice : recommended;
  const marginBp = price === null ? null : marginOf(price, hpp.hpp);
  const t = thresholds(ctx.settings);
  const belowMin = marginBp !== null && marginBp < ctx.settings.minMarginBp;
  let suggested: Rp | null = null;
  if (belowMin) {
    const target = Math.max(ctx.settings.minMarginBp, p.pricing.method === 'margin' ? p.pricing.value : ctx.settings.defaultMarginBp);
    const s = priceByMethod(hpp.hpp, 'margin', target);
    suggested = s.ok ? roundPrice(s.value, p.rounding) : null;
  }
  return {
    hpp,
    rawPrice,
    recommended,
    price,
    marginBp,
    profit: price === null ? null : price - hpp.hpp,
    status: statusOf(marginBp, t),
    priceError: r.ok ? undefined : r.error,
    belowHpp: price !== null && price < hpp.hpp,
    belowMin,
    suggested,
    warnings: hpp.warnings,
    errors,
  };
}

export interface ChannelRow {
  channel: Channel;
  ok: boolean;
  error?: string;
  price: Rp | null;
  rounded: Rp | null;
  priceWithPpn: Rp | null;
  breakdown: ChannelBreakdown | null;
}

export function computeChannels(p: Product, calc: ProductCalc, channels: Channel[], s: Settings): ChannelRow[] {
  const target = channelTarget(p);
  return channels
    .filter((c) => c.enabled)
    .sort((a, b) => a.order - b.order)
    .map((c) => {
      const r = channelPrice({ hpp: calc.hpp.hpp, fees: c, taxBp: taxBp(s), target });
      if (!r.ok) return { channel: c, ok: false, error: r.error, price: null, rounded: null, priceWithPpn: null, breakdown: null };
      const rounded = roundPrice(r.value.price, p.rounding);
      return {
        channel: c,
        ok: true,
        price: r.value.price,
        rounded,
        priceWithPpn: s.ppnEnabled ? withPpn(rounded, s.ppnBp) : null,
        breakdown: channelBreakdown(rounded, calc.hpp.hpp, c, taxBp(s)),
      };
    });
}

export function computeTiers(p: Product, calc: ProductCalc, s: Settings): TierPrice[] {
  if (calc.price === null) return [];
  return tierPrices(calc.price, calc.hpp.hpp, p.tiers, thresholds(s));
}
