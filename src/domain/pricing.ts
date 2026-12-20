import { BP_FULL, D, bpToFraction, toBp, toRpCeil, type Bp, type Rp } from './money';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export type PricingMethod = 'markup' | 'margin' | 'profit';

/** Markup: harga = HPP x (1 + markup%) */
export function priceFromMarkup(hpp: Rp, markupBp: Bp): Result<Rp> {
  if (hpp < 0 || markupBp < 0) return { ok: false, error: 'HPP dan markup tidak boleh negatif.' };
  return { ok: true, value: toRpCeil(D(hpp).times(D(1).plus(bpToFraction(markupBp)))) };
}

/** Target margin: harga = HPP / (1 - margin%) */
export function priceFromMargin(hpp: Rp, marginBp: Bp): Result<Rp> {
  if (hpp < 0 || marginBp < 0) return { ok: false, error: 'HPP dan margin tidak boleh negatif.' };
  if (marginBp >= BP_FULL) return { ok: false, error: 'Margin harus di bawah 100%. Margin 100% artinya harga tak terhingga.' };
  return { ok: true, value: toRpCeil(D(hpp).div(D(1).minus(bpToFraction(marginBp)))) };
}

/** Target laba rupiah: harga = HPP + laba */
export function priceFromProfit(hpp: Rp, profit: Rp): Result<Rp> {
  if (hpp < 0 || profit < 0) return { ok: false, error: 'HPP dan laba tidak boleh negatif.' };
  return { ok: true, value: hpp + profit };
}

export function priceByMethod(hpp: Rp, method: PricingMethod, value: number): Result<Rp> {
  const r = priceByMethodRaw(hpp, method, value);
  if (r.ok && r.value > MAX_PRICE) return { ok: false, error: 'Harga jual melebihi batas hitung (Rp 1.000 triliun). Cek lagi angka biaya.' };
  return r;
}

/** Batas aman harga (jauh di bawah Number.MAX_SAFE_INTEGER). */
export const MAX_PRICE = 1_000_000_000_000_000;

function priceByMethodRaw(hpp: Rp, method: PricingMethod, value: number): Result<Rp> {
  if (method === 'markup') return priceFromMarkup(hpp, value);
  if (method === 'margin') return priceFromMargin(hpp, value);
  return priceFromProfit(hpp, value);
}

/** Margin = (harga - HPP) / harga. Harga 0 -> null. */
export function marginOf(price: Rp, cost: Rp): Bp | null {
  if (price <= 0) return null;
  return toBp(D(price).minus(cost).div(price).times(BP_FULL));
}

/** Markup = (harga - HPP) / HPP. HPP 0 -> null. */
export function markupOf(price: Rp, cost: Rp): Bp | null {
  if (cost <= 0) return null;
  return toBp(D(price).minus(cost).div(cost).times(BP_FULL));
}

export type Status = 'sehat' | 'tipis' | 'rugi';

export interface Thresholds {
  /** Margin di bawah ini dianggap tipis (bp). Default 20%. */
  thinBelowBp: Bp;
}
export const DEFAULT_THRESHOLDS: Thresholds = { thinBelowBp: 2000 };

export function statusOf(marginBp: Bp | null, t: Thresholds = DEFAULT_THRESHOLDS): Status {
  if (marginBp === null || marginBp < 0) return 'rugi';
  if (marginBp < t.thinBelowBp) return 'tipis';
  return 'sehat';
}

export const STATUS_LABEL: Record<Status, string> = { sehat: 'Sehat', tipis: 'Tipis', rugi: 'Rugi' };

/** Perbandingan dengan harga kompetitor: margin & selisih kalau kita jual di harga itu. */
export function compareCompetitor(hpp: Rp, competitorPrice: Rp, t: Thresholds = DEFAULT_THRESHOLDS) {
  const margin = marginOf(competitorPrice, hpp);
  return { price: competitorPrice, profit: competitorPrice - hpp, marginBp: margin, status: statusOf(margin, t) };
}
