import { D, bpToFraction, toRp, type Bp, type Rp } from './money';
import { marginOf, statusOf, DEFAULT_THRESHOLDS, type Status, type Thresholds } from './pricing';

export interface TierConfig {
  resellerDiscountBp: Bp;
  grosirDiscountBp: Bp;
  grosirMinQty: number;
}

export const DEFAULT_TIERS: TierConfig = { resellerDiscountBp: 2000, grosirDiscountBp: 2500, grosirMinQty: 12 };

export interface TierPrice {
  tier: 'eceran' | 'reseller' | 'grosir';
  label: string;
  price: Rp;
  discountBp: Bp;
  minQty: number;
  profit: Rp;
  marginBp: Bp | null;
  status: Status;
  /** Masih untung (harga > HPP)? */
  profitable: boolean;
}

export function tierPrices(retailPrice: Rp, hpp: Rp, cfg: TierConfig, t: Thresholds = DEFAULT_THRESHOLDS): TierPrice[] {
  const mk = (tier: TierPrice['tier'], label: string, discountBp: Bp, minQty: number): TierPrice => {
    const price = toRp(D(retailPrice).times(D(1).minus(bpToFraction(Math.min(discountBp, 10000)))));
    const m = marginOf(price, hpp);
    return { tier, label, price, discountBp, minQty, profit: price - hpp, marginBp: m, status: statusOf(m, t), profitable: price > hpp };
  };
  return [
    mk('eceran', 'Eceran', 0, 1),
    mk('reseller', 'Reseller', cfg.resellerDiscountBp, 1),
    mk('grosir', 'Grosir', cfg.grosirDiscountBp, Math.max(1, cfg.grosirMinQty)),
  ];
}
