import type { Bp, Rp } from './money';
import { marginOf, priceFromMargin } from './pricing';

export interface MarginAlert {
  affected: boolean;
  oldMarginBp: Bp | null;
  newMarginBp: Bp | null;
  /** Harga baru yang disarankan supaya margin kembali ke target. */
  suggestedPrice: Rp | null;
}

/**
 * Setelah harga bahan berubah: kalau margin di harga jual sekarang turun di bawah batas minimum,
 * produk ditandai dan disarankan harga baru dengan target margin.
 */
export function marginAlert(currentPrice: Rp, oldHpp: Rp, newHpp: Rp, minMarginBp: Bp, targetMarginBp: Bp): MarginAlert {
  const oldM = marginOf(currentPrice, oldHpp);
  const newM = marginOf(currentPrice, newHpp);
  const affected = newHpp > oldHpp && (newM === null || newM < minMarginBp);
  const sug = priceFromMargin(newHpp, Math.max(targetMarginBp, minMarginBp));
  return { affected, oldMarginBp: oldM, newMarginBp: newM, suggestedPrice: affected && sug.ok ? sug.value : null };
}
