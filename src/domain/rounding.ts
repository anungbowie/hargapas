import { D, Decimal, type Rp } from './money';

export type RoundingMode = 'none' | 'r500' | 'r1000' | 'psych';

export const ROUNDING_LABEL: Record<RoundingMode, string> = {
  none: 'Tanpa pembulatan',
  r500: 'Ke atas, kelipatan 500',
  r1000: 'Ke atas, kelipatan 1.000',
  psych: 'Psikologis (xx.900)',
};

/**
 * Pembulatan harga jual. Selalu ke ATAS supaya margin tidak turun.
 * - r500:  21.150 -> 21.500
 * - r1000: 21.150 -> 22.000
 * - psych: 21.500 -> 21.900, 21.900 -> 21.900, 21.901 -> 22.900, 500 -> 900
 */
export function roundPrice(price: Rp, mode: RoundingMode): Rp {
  if (!Number.isFinite(price) || price <= 0) return Math.max(0, Math.round(price || 0));
  const p = D(price);
  const ceilTo = (step: number) => p.div(step).toDecimalPlaces(0, Decimal.ROUND_UP).times(step).toNumber();
  switch (mode) {
    case 'r500':
      return ceilTo(500);
    case 'r1000':
      return ceilTo(1000);
    case 'psych':
      return p.plus(100).div(1000).toDecimalPlaces(0, Decimal.ROUND_UP).times(1000).minus(100).toNumber();
    default:
      return price;
  }
}
