import { D, type Bp, type Rp } from './money';

const nf = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });

/** Format Rupiah: Rp 1.250.000 (negatif: -Rp 1.250.000). */
export function formatRp(v: Rp): string {
  if (!Number.isFinite(v)) return 'Rp -';
  const abs = nf.format(Math.abs(Math.round(v)));
  return `${v < 0 ? '-' : ''}Rp ${abs}`;
}

/** Angka ribuan tanpa "Rp": 1.250.000 */
export function formatNumber(v: number, maxFraction = 0): string {
  if (!Number.isFinite(v)) return '-';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: maxFraction }).format(v);
}

/** Format persen dari bp: 4000 -> "40%", 850 -> "8,5%". */
export function formatBp(bp: Bp, maxFraction = 1): string {
  if (!Number.isFinite(bp)) return '-';
  const pct = D(bp).div(100).toNumber();
  return `${new Intl.NumberFormat('id-ID', { maximumFractionDigits: maxFraction }).format(pct)}%`;
}
