import Decimal from 'decimal.js-light';

/**
 * Konvensi angka:
 * - Rupiah selalu integer (Rp).
 * - Persen disimpan sebagai basis point (bp): 1% = 100 bp, 100% = 10000 bp.
 * - Perhitungan antara memakai Decimal (bukan float), dibulatkan ke rupiah di akhir.
 */
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export { Decimal };
export type Rp = number;
export type Bp = number;

export const BP_FULL = 10000;
/** Batas atas wajar untuk satu nilai rupiah: Rp 1 triliun. */
export const MAX_RP = 1_000_000_000_000;

export type DecValue = number | string | Decimal;
export const D = (v: DecValue): Decimal => new Decimal(v);

export function bpToFraction(bp: Bp): Decimal {
  return D(bp).div(BP_FULL);
}

/** Bulatkan Decimal ke rupiah (half up). */
export function toRp(v: Decimal): Rp {
  return v.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

/** Bulatkan Decimal ke rupiah ke atas (dipakai untuk harga jual agar margin tidak tergerus). */
export function toRpCeil(v: Decimal): Rp {
  return v.toDecimalPlaces(0, Decimal.ROUND_UP).toNumber();
}

/** Bulatkan Decimal ke bp (half up). */
export function toBp(v: Decimal): Bp {
  return v.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

export function percentToBp(percent: number): Bp {
  return toBp(D(percent).times(100));
}

export function bpToPercent(bp: Bp): number {
  return D(bp).div(100).toNumber();
}

export function isSafeAmount(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= MAX_RP;
}
