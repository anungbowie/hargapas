import { describe, expect, it } from 'vitest';
import { calcHpp, type HppInput } from '../hpp';
import { priceFromMargin, marginOf, statusOf } from '../pricing';
import { channelPrice, channelBreakdown, NO_FEES } from '../channel';
import { tierPrices } from '../tiers';

/** Kasus 1 — Kue */
const kue: HppInput = {
  batchYield: 1,
  materials: [{ name: 'Bahan kue', pricePerUnit: 8000, priceUnit: 'pcs', qty: 1, qtyUnit: 'pcs', wasteBp: 500 }],
  labor: { mode: 'perUnit', perUnitRp: 2000 },
  packagingPerUnit: 1500,
  otherCosts: [],
  overhead: { method: 'perUnit', monthlyTotal: 100_000, monthlyUnits: 100, monthlyHours: 0 }, // = Rp 1.000/unit
};

describe('Kasus wajib: Kue', () => {
  const r = calcHpp(kue);
  it('bahan 8.000 + waste 5% = 8.400', () => expect(r.materials).toBe(8400));
  it('overhead Rp 1.000/unit', () => expect(r.overhead).toBe(1000));
  it('HPP = 8.400 + 2.000 + 1.500 + 1.000 = Rp 12.900', () => expect(r.hpp).toBe(12900));
  it('harga target margin 40% = 12.900 / 0,6 = Rp 21.500', () => {
    const p = priceFromMargin(r.hpp, 4000);
    expect(p).toEqual({ ok: true, value: 21500 });
    expect(marginOf(21500, 12900)).toBe(4000);
  });
  it('Shopee fee 8% + voucher 2%, margin 40%: 12.900 / 0,5 = Rp 25.800', () => {
    const fees = { ...NO_FEES, feeBp: 800, voucherBp: 200 };
    const p = channelPrice({ hpp: r.hpp, fees, taxBp: 0, target: { kind: 'margin', bp: 4000 } });
    expect(p.ok && p.value.price).toBe(25800);
    // Konsistensi: harga - fee (2.064) - voucher (516) = 23.220; laba 10.320 = 40% dari 25.800
    const b = channelBreakdown(25800, r.hpp, fees, 0);
    expect(b.fee).toBe(2064);
    expect(b.voucher).toBe(516);
    expect(b.net).toBe(23220);
    expect(b.profit).toBe(10320);
    expect(b.marginBp).toBe(4000);
  });
});

/** Kasus 2 — Kaos */
const kaos: HppInput = {
  batchYield: 1,
  materials: [{ name: 'Kain cotton combed', pricePerUnit: 45000, priceUnit: 'meter', qty: 1.2, qtyUnit: 'meter', wasteBp: 1000 }],
  labor: { mode: 'perUnit', perUnitRp: 15000 },
  packagingPerUnit: 0,
  otherCosts: [],
  setup: { cost: 150_000, orderQty: 50 },
};

describe('Kasus wajib: Kaos', () => {
  const r = calcHpp(kaos);
  it('kain 1,2 m x 45.000 x 1,1 = Rp 59.400', () => expect(r.materials).toBe(59400));
  it('setup sablon 150.000 / 50 pcs = Rp 3.000', () => expect(r.setup).toBe(3000));
  it('HPP = 59.400 + 15.000 + 3.000 = Rp 77.400', () => expect(r.hpp).toBe(77400));
  it('eceran margin 40% = Rp 129.000; reseller diskon 20% = Rp 103.200 masih untung (margin 25%)', () => {
    const p = priceFromMargin(r.hpp, 4000);
    expect(p.ok && p.value).toBe(129000);
    const tiers = tierPrices(129000, r.hpp, { resellerDiscountBp: 2000, grosirDiscountBp: 3000, grosirMinQty: 12 });
    const reseller = tiers.find((t) => t.tier === 'reseller')!;
    expect(reseller.price).toBe(103200);
    expect(reseller.profit).toBe(25800);
    expect(reseller.marginBp).toBe(2500);
    expect(reseller.profitable).toBe(true);
    expect(reseller.status).toBe('sehat');
  });
  it('kalau eceran cuma markup 20% (Rp 92.880), reseller diskon 20% jadi RUGI', () => {
    const tiers = tierPrices(92880, 77400, { resellerDiscountBp: 2000, grosirDiscountBp: 3000, grosirMinQty: 12 });
    const reseller = tiers.find((t) => t.tier === 'reseller')!;
    expect(reseller.price).toBe(74304);
    expect(reseller.profitable).toBe(false);
    expect(reseller.status).toBe('rugi');
  });
});

describe('Kasus wajib: Error potongan >= 100%', () => {
  it('fee 8% + voucher 2% + pajak 0,5% + margin 89,5% = 100% -> error jelas', () => {
    const r = channelPrice({ hpp: 12900, fees: { ...NO_FEES, feeBp: 800, voucherBp: 200 }, taxBp: 50, target: { kind: 'margin', bp: 8950 } });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain('100%');
      expect(r.error).toContain('Turunkan target margin');
    }
  });
  it('lebih dari 100% juga error, tidak pernah menghasilkan harga negatif/tak terhingga', () => {
    const r = channelPrice({ hpp: 12900, fees: { ...NO_FEES, feeBp: 3000, voucherBp: 2000 }, taxBp: 50, target: { kind: 'margin', bp: 6000 } });
    expect(r.ok).toBe(false);
  });
  it('status: margin negatif = rugi, 10% = tipis, 25% = sehat', () => {
    expect(statusOf(-100)).toBe('rugi');
    expect(statusOf(1000)).toBe('tipis');
    expect(statusOf(2500)).toBe('sehat');
    expect(statusOf(null)).toBe('rugi');
  });
});
