import { BP_FULL, D, Decimal, bpToFraction, toBp, toRp, toRpCeil, type Bp, type Rp } from './money';
import type { Result } from './pricing';

export interface ChannelFees {
  /** Fee / komisi marketplace (bp dari harga jual). */
  feeBp: Bp;
  /** Voucher / promo yang ditanggung penjual (bp). */
  voucherBp: Bp;
  /** Diskon langsung (bp). */
  discountBp: Bp;
  /** Biaya layanan tetap per order (Rp). */
  serviceFeeRp: Rp;
  /** Ongkir yang ditanggung penjual per order (Rp). */
  shippingSubsidyRp: Rp;
}

export const NO_FEES: ChannelFees = { feeBp: 0, voucherBp: 0, discountBp: 0, serviceFeeRp: 0, shippingSubsidyRp: 0 };

export type Target = { kind: 'margin'; bp: Bp } | { kind: 'profit'; rp: Rp };

export interface ChannelPriceInput {
  hpp: Rp;
  fees: ChannelFees;
  /** Pajak yang dipotong dari omzet (mis. PPh final 0,5% = 50 bp). */
  taxBp: Bp;
  target: Target;
  /** Jumlah unit per order, untuk membagi biaya tetap per order. Default 1. */
  unitsPerOrder?: number;
}

export interface ChannelPriceOk {
  price: Rp;
  /** Biaya tetap per order yang dibebankan ke 1 unit. */
  fixedPerUnit: Rp;
  /** Total persen potongan (fee + voucher + diskon + pajak) dalam bp. */
  totalCutBp: Bp;
}

export function percentCutsBp(fees: ChannelFees, taxBp: Bp): Bp {
  return fees.feeBp + fees.voucherBp + fees.discountBp + taxBp;
}

/**
 * Harga per channel:
 *   harga = (HPP + biaya tetap per order) / (1 - fee% - voucher% - diskon% - pajak% - margin%)
 * Target laba rupiah:
 *   harga = (HPP + biaya tetap + laba) / (1 - fee% - voucher% - diskon% - pajak%)
 * Kalau penyebut <= 0 -> error yang jelas (bukan angka aneh).
 */
export function channelPrice(input: ChannelPriceInput): Result<ChannelPriceOk> {
  const { hpp, fees, taxBp, target } = input;
  const units = input.unitsPerOrder && input.unitsPerOrder > 0 ? input.unitsPerOrder : 1;
  const nums = [hpp, fees.feeBp, fees.voucherBp, fees.discountBp, fees.serviceFeeRp, fees.shippingSubsidyRp, taxBp];
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return { ok: false, error: 'Ada angka biaya yang kosong atau negatif.' };
  const cuts = percentCutsBp(fees, taxBp);
  const marginBp = target.kind === 'margin' ? target.bp : 0;
  if (target.kind === 'margin' && (!Number.isFinite(target.bp) || target.bp < 0))
    return { ok: false, error: 'Target margin tidak valid.' };
  if (target.kind === 'profit' && (!Number.isFinite(target.rp) || target.rp < 0))
    return { ok: false, error: 'Target laba tidak valid.' };
  const denomBp = BP_FULL - cuts - marginBp;
  if (denomBp <= 0) {
    const pct = (n: number) => `${D(n).div(100).toString().replace('.', ',')}%`;
    return {
      ok: false,
      error:
        `Total potongan ${pct(cuts)} + target margin ${pct(marginBp)} = ${pct(cuts + marginBp)}, ` +
        'sudah 100% atau lebih. Harga tidak mungkin dihitung. Turunkan target margin atau kurangi fee/voucher/diskon.',
    };
  }
  const fixedPerUnit = D(fees.serviceFeeRp + fees.shippingSubsidyRp).div(units);
  const numerator = D(hpp).plus(fixedPerUnit).plus(target.kind === 'profit' ? target.rp : 0);
  const price = toRpCeil(numerator.div(D(denomBp).div(BP_FULL)));
  return { ok: true, value: { price, fixedPerUnit: toRp(fixedPerUnit), totalCutBp: cuts } };
}

export interface ChannelBreakdown {
  price: Rp;
  fee: Rp;
  voucher: Rp;
  discount: Rp;
  tax: Rp;
  fixed: Rp;
  /** Uang bersih yang diterima penjual per unit. */
  net: Rp;
  profit: Rp;
  /** Margin bersih terhadap harga jual (bp). */
  marginBp: Bp | null;
  exactProfit: Decimal;
}

/** Rincian dari harga jual tertentu: berapa terpotong, berapa bersih, berapa laba. */
export function channelBreakdown(price: Rp, hpp: Rp, fees: ChannelFees, taxBp: Bp, unitsPerOrder = 1): ChannelBreakdown {
  const p = D(price);
  const units = unitsPerOrder > 0 ? unitsPerOrder : 1;
  const fee = p.times(bpToFraction(fees.feeBp));
  const voucher = p.times(bpToFraction(fees.voucherBp));
  const discount = p.times(bpToFraction(fees.discountBp));
  const tax = p.times(bpToFraction(taxBp));
  const fixed = D(fees.serviceFeeRp + fees.shippingSubsidyRp).div(units);
  const net = p.minus(fee).minus(voucher).minus(discount).minus(tax).minus(fixed);
  const profit = net.minus(hpp);
  return {
    price,
    fee: toRp(fee),
    voucher: toRp(voucher),
    discount: toRp(discount),
    tax: toRp(tax),
    fixed: toRp(fixed),
    net: toRp(net),
    profit: toRp(profit),
    marginBp: price > 0 ? toBp(profit.div(p).times(BP_FULL)) : null,
    exactProfit: profit,
  };
}

/** PPN 11% ditambahkan di atas harga (dibayar pembeli), bukan memotong margin. */
export function withPpn(price: Rp, ppnBp: Bp): Rp {
  return toRpCeil(D(price).times(D(1).plus(bpToFraction(ppnBp))));
}
