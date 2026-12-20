import { describe, expect, it } from 'vitest';
import { calcHpp, type HppInput } from '../hpp';
import { priceFromMarkup, priceFromMargin, priceFromProfit, marginOf, markupOf, compareCompetitor, priceByMethod } from '../pricing';
import { channelPrice, channelBreakdown, withPpn, NO_FEES } from '../channel';
import { roundPrice } from '../rounding';
import { breakEvenUnits } from '../breakeven';
import { applyWhatIf } from '../simulate';
import { marginAlert } from '../alerts';
import { convertQty } from '../units';
import { MAX_RP } from '../money';

const base = (over: Partial<HppInput> = {}): HppInput => ({
  batchYield: 1,
  materials: [],
  labor: { mode: 'perUnit', perUnitRp: 0 },
  packagingPerUnit: 0,
  otherCosts: [],
  ...over,
});

describe('Metode harga', () => {
  it('markup 50% dari HPP 12.900 = 19.350', () => expect(priceFromMarkup(12900, 5000)).toEqual({ ok: true, value: 19350 }));
  it('laba target Rp 5.000 dari HPP 12.900 = 17.900', () => expect(priceFromProfit(12900, 5000)).toEqual({ ok: true, value: 17900 }));
  it('markup 50% != margin 50%', () => {
    expect(priceFromMarkup(10000, 5000)).toEqual({ ok: true, value: 15000 });
    expect(priceFromMargin(10000, 5000)).toEqual({ ok: true, value: 20000 });
    expect(markupOf(15000, 10000)).toBe(5000);
    expect(marginOf(15000, 10000)).toBe(3333);
  });
  it('margin 100% ditolak', () => expect(priceFromMargin(10000, 10000).ok).toBe(false));
  it('harga dibulatkan ke atas ke rupiah (10.000 / 0,7 = 14.285,7 -> 14.286)', () =>
    expect(priceFromMargin(10000, 3000)).toEqual({ ok: true, value: 14286 }));
  it('priceByMethod meneruskan ke metode yang benar', () => {
    expect(priceByMethod(10000, 'markup', 2000)).toEqual({ ok: true, value: 12000 });
    expect(priceByMethod(10000, 'margin', 2000)).toEqual({ ok: true, value: 12500 });
    expect(priceByMethod(10000, 'profit', 2000)).toEqual({ ok: true, value: 12000 });
  });
  it('pembanding kompetitor: jual Rp 18.000 dengan HPP 12.900 -> laba 5.100, margin 28,33%', () => {
    const c = compareCompetitor(12900, 18000);
    expect(c.profit).toBe(5100);
    expect(c.marginBp).toBe(2833);
    expect(c.status).toBe('sehat');
  });
  it('harga 0 -> margin null (tidak bagi nol)', () => expect(marginOf(0, 100)).toBeNull());
});

describe('HPP: batch, jam kerja, overhead per jam', () => {
  it('1 adonan Rp 320.000 jadi 40 kue = Rp 8.000/kue; tenaga 2 jam x 40.000 / 40 = 1.000', () => {
    const r = calcHpp(base({
      batchYield: 40,
      materials: [{ name: 'Adonan', pricePerUnit: 320000, priceUnit: 'pcs', qty: 1, qtyUnit: 'pcs', wasteBp: 0 }],
      labor: { mode: 'hourly', hoursPerBatch: 2, ratePerHour: 20000 },
      overhead: { method: 'perHour', monthlyTotal: 1_000_000, monthlyUnits: 0, monthlyHours: 200 },
    }));
    expect(r.materials).toBe(8000);
    expect(r.labor).toBe(1000);
    expect(r.hoursPerUnit).toBe(0.05);
    expect(r.overhead).toBe(250); // 1.000.000/200 jam = 5.000/jam x 0,05 jam
    expect(r.hpp).toBe(9250);
    expect(r.variable).toBe(9000);
  });
  it('biaya lain per batch dibagi hasil batch, per unit tidak', () => {
    const r = calcHpp(base({ batchYield: 10, otherCosts: [{ label: 'Gas', amount: 5000, per: 'batch' }, { label: 'Stiker', amount: 300, per: 'unit' }] }));
    expect(r.other).toBe(800);
  });
  it('jam mesin per batch x tarif / hasil batch', () => {
    const r = calcHpp(base({ batchYield: 100, machine: { hoursPerBatch: 3, ratePerHour: 50000 } }));
    expect(r.machine).toBe(1500);
  });
  it('konversi satuan otomatis: pakai 250 gr tepung @ Rp 12.000/kg = Rp 3.000', () => {
    const r = calcHpp(base({ materials: [{ name: 'Tepung', pricePerUnit: 12000, priceUnit: 'kg', qty: 250, qtyUnit: 'gr', wasteBp: 0 }] }));
    expect(r.materials).toBe(3000);
  });
});

describe('Edge case', () => {
  it('bahan harga 0 -> HPP tetap terhitung + peringatan', () => {
    const r = calcHpp(base({ materials: [{ name: 'Air', pricePerUnit: 0, priceUnit: 'liter', qty: 1, qtyUnit: 'liter', wasteBp: 0 }] }));
    expect(r.hpp).toBe(0);
    expect(r.warnings.join()).toContain('Rp 0');
  });
  it('jumlah pakai 0 -> peringatan, biaya 0', () => {
    const r = calcHpp(base({ materials: [{ name: 'Gula', pricePerUnit: 15000, priceUnit: 'kg', qty: 0, qtyUnit: 'gr', wasteBp: 0 }] }));
    expect(r.materials).toBe(0);
    expect(r.warnings.join()).toContain('masih 0');
  });
  it('produksi per bulan 0 -> overhead tidak dibagi nol, ada peringatan', () => {
    const r = calcHpp(base({ overhead: { method: 'perUnit', monthlyTotal: 500000, monthlyUnits: 0, monthlyHours: 0 } }));
    expect(r.overhead).toBe(0);
    expect(Number.isFinite(r.hpp)).toBe(true);
    expect(r.warnings.join()).toContain('Target produksi');
  });
  it('jam kerja bulanan 0 (metode per jam) -> aman', () => {
    const r = calcHpp(base({ labor: { mode: 'hourly', hoursPerBatch: 1, ratePerHour: 10000 }, overhead: { method: 'perHour', monthlyTotal: 500000, monthlyUnits: 0, monthlyHours: 0 } }));
    expect(r.overhead).toBe(0);
    expect(r.warnings.length).toBeGreaterThan(0);
  });
  it('hasil batch 0 -> error, tidak NaN', () => {
    const r = calcHpp(base({ batchYield: 0, materials: [{ name: 'X', pricePerUnit: 1000, priceUnit: 'pcs', qty: 1, qtyUnit: 'pcs', wasteBp: 0 }] }));
    expect(r.errors.length).toBe(1);
    expect(r.hpp).toBe(0);
  });
  it('setup cost dengan order 0 -> tidak bagi nol', () => {
    const r = calcHpp(base({ setup: { cost: 150000, orderQty: 0 } }));
    expect(r.setup).toBe(0);
    expect(r.warnings.length).toBe(1);
  });
  it('satuan tidak sejenis (kg vs liter) -> error', () => {
    const r = calcHpp(base({ materials: [{ name: 'Minyak', pricePerUnit: 20000, priceUnit: 'liter', qty: 1, qtyUnit: 'kg', wasteBp: 0 }] }));
    expect(r.errors[0]).toContain('tidak cocok');
  });
  it('NaN / negatif di input diperlakukan 0, tidak bocor ke hasil', () => {
    const r = calcHpp(base({ packagingPerUnit: NaN, labor: { mode: 'perUnit', perUnitRp: -5000 } }));
    expect(r.hpp).toBe(0);
  });
  it('angka sangat besar tetap presisi (HPP Rp 999.999.999.999, margin 40%)', () => {
    const p = priceFromMargin(999_999_999_999, 4000);
    expect(p).toEqual({ ok: true, value: 1_666_666_666_665 });
    expect(Number.isSafeInteger(1_666_666_666_665)).toBe(true);
    const r = calcHpp(base({ materials: [{ name: 'Mesin', pricePerUnit: MAX_RP, priceUnit: 'pcs', qty: 3, qtyUnit: 'pcs', wasteBp: 0 }] }));
    expect(r.hpp).toBe(3 * MAX_RP);
  });
  it('HPP di atas Rp 1 triliun (salah satuan) -> error jelas, harga tidak dihitung dari angka tak aman', () => {
    const r = calcHpp(base({ materials: [{ name: 'Mesin', pricePerUnit: MAX_RP, priceUnit: 'pcs', qty: 1e9, qtyUnit: 'pcs', wasteBp: 0 }] }));
    expect(r.errors.join()).toContain('melebihi');
    expect(priceByMethod(1e18, 'markup', 0).ok).toBe(false);
  });
  it('tidak ada error float: 0,1 + 0,2 style (3 x Rp 33.333,33)', () => {
    const r = calcHpp(base({ batchYield: 3, materials: [{ name: 'X', pricePerUnit: 100000, priceUnit: 'pcs', qty: 1, qtyUnit: 'pcs', wasteBp: 0 }] }));
    expect(r.hpp).toBe(33333);
  });
});

describe('Pembulatan', () => {
  it.each([
    [21150, 'r500', 21500], [21500, 'r500', 21500], [21501, 'r500', 22000],
    [21150, 'r1000', 22000], [22000, 'r1000', 22000],
    [21500, 'psych', 21900], [21900, 'psych', 21900], [21901, 'psych', 22900], [500, 'psych', 900], [129000, 'psych', 129900],
    [21537, 'none', 21537],
  ] as const)('%i dengan %s -> %i', (p, mode, exp) => expect(roundPrice(p, mode)).toBe(exp));
  it('margin setelah pembulatan psikologis 21.500 -> 21.900 (HPP 12.900) = 41,1%', () =>
    expect(marginOf(roundPrice(21500, 'psych'), 12900)).toBe(4110));
  it('harga 0 atau negatif tidak dibulatkan jadi aneh', () => {
    expect(roundPrice(0, 'psych')).toBe(0);
    expect(roundPrice(-10, 'r1000')).toBe(0);
  });
});

describe('Konversi satuan', () => {
  it('250 gr = 0,25 kg', () => expect(convertQty(250, 'gr', 'kg')!.toNumber()).toBe(0.25));
  it('1,5 liter = 1.500 ml', () => expect(convertQty(1.5, 'liter', 'ml')!.toNumber()).toBe(1500));
  it('120 cm = 1,2 meter', () => expect(convertQty(120, 'cm', 'meter')!.toNumber()).toBe(1.2));
  it('kg ke liter tidak bisa', () => expect(convertQty(1, 'kg', 'liter')).toBeNull());
});

describe('Channel: biaya tetap, pajak, PPN, laba rupiah', () => {
  it('Tokopedia fee 6,5% + layanan Rp 1.000 + ongkir Rp 2.000, PPh 0,5%, margin 30% (HPP 20.000)', () => {
    const fees = { ...NO_FEES, feeBp: 650, serviceFeeRp: 1000, shippingSubsidyRp: 2000 };
    const r = channelPrice({ hpp: 20000, fees, taxBp: 50, target: { kind: 'margin', bp: 3000 } });
    // (20.000 + 3.000) / (1 - 0,065 - 0,005 - 0,30) = 23.000 / 0,63 = 36.507,9 -> 36.508
    expect(r.ok && r.value.price).toBe(36508);
    const b = channelBreakdown(36508, 20000, fees, 50);
    expect(b.marginBp).toBe(3000);
    expect(b.profit).toBeGreaterThanOrEqual(10952);
  });
  it('target laba Rp 5.000 bersih di Shopee 10%', () => {
    const fees = { ...NO_FEES, feeBp: 1000 };
    const r = channelPrice({ hpp: 12900, fees, taxBp: 0, target: { kind: 'profit', rp: 5000 } });
    expect(r.ok && r.value.price).toBe(19889); // 17.900 / 0,9
    expect(channelBreakdown(19889, 12900, fees, 0).profit).toBe(5000);
  });
  it('biaya per order dibagi unit per order', () => {
    const r = channelPrice({ hpp: 10000, fees: { ...NO_FEES, shippingSubsidyRp: 10000 }, taxBp: 0, target: { kind: 'margin', bp: 0 }, unitsPerOrder: 5 });
    expect(r.ok && r.value.price).toBe(12000);
  });
  it('PPN 11% ditambahkan di atas harga: 21.500 -> 23.865', () => expect(withPpn(21500, 1100)).toBe(23865));
  it('input negatif ditolak', () => expect(channelPrice({ hpp: -1, fees: NO_FEES, taxBp: 0, target: { kind: 'margin', bp: 0 } }).ok).toBe(false));
});

describe('Break-even', () => {
  it('biaya tetap Rp 1.000.000, harga 21.500, variabel 11.900 -> 105 unit', () => {
    const r = breakEvenUnits(1_000_000, 21500, 11900);
    expect(r.ok && r.value.units).toBe(105);
    expect(r.ok && r.value.contribution).toBe(9600);
  });
  it('harga <= biaya variabel -> pesan jelas', () => {
    const r = breakEvenUnits(1_000_000, 10000, 12000);
    expect(r.ok).toBe(false);
  });
  it('biaya tetap 0 -> 0 unit', () => expect(breakEvenUnits(0, 100, 50)).toMatchObject({ ok: true, value: { units: 0 } }));
});

describe('Simulasi what-if', () => {
  const kue: HppInput = base({
    materials: [{ name: 'Bahan', pricePerUnit: 8000, priceUnit: 'pcs', qty: 1, qtyUnit: 'pcs', wasteBp: 500 }],
    labor: { mode: 'perUnit', perUnitRp: 2000 },
    packagingPerUnit: 1500,
    overhead: { method: 'perUnit', monthlyTotal: 100000, monthlyUnits: 100, monthlyHours: 0 },
  });
  it('harga bahan naik 10% -> bahan 9.240, HPP 13.740', () => {
    const r = calcHpp(applyWhatIf(kue, { materialChangeBp: 1000, volumeChangeBp: 0 }));
    expect(r.materials).toBe(9240);
    expect(r.hpp).toBe(13740);
  });
  it('volume naik 100% -> overhead per unit turun jadi 500', () => {
    const r = calcHpp(applyWhatIf(kue, { materialChangeBp: 0, volumeChangeBp: 10000 }));
    expect(r.overhead).toBe(500);
    expect(r.hpp).toBe(12400);
  });
  it('volume turun 100% -> tidak bagi nol', () => {
    const r = calcHpp(applyWhatIf(kue, { materialChangeBp: 0, volumeChangeBp: -10000 }));
    expect(r.overhead).toBe(0);
  });
  it('input asli tidak berubah', () => {
    applyWhatIf(kue, { materialChangeBp: 5000, volumeChangeBp: 0 });
    expect(kue.materials[0].pricePerUnit).toBe(8000);
  });
});

describe('Alert harga bahan naik', () => {
  it('HPP naik ke 15.000, harga 21.500 -> margin 30,2%, tidak terdampak (batas 20%)', () => {
    const a = marginAlert(21500, 12900, 15000, 2000, 4000);
    expect(a.affected).toBe(false);
    expect(a.newMarginBp).toBe(3023);
  });
  it('HPP naik ke 18.000 -> margin 16,3% < 20%: terdampak, saran harga 30.000 (margin 40%)', () => {
    const a = marginAlert(21500, 12900, 18000, 2000, 4000);
    expect(a.affected).toBe(true);
    expect(a.newMarginBp).toBe(1628);
    expect(a.suggestedPrice).toBe(30000);
  });
  it('HPP turun tidak memicu alert', () => expect(marginAlert(21500, 12900, 10000, 2000, 4000).affected).toBe(false));
});
