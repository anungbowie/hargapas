import { D, Decimal, type Rp } from './money';
import type { Result } from './pricing';

/**
 * Break-even: unit yang harus terjual per bulan untuk menutup biaya tetap bulanan.
 *   BEP = biaya tetap / (harga bersih per unit - biaya variabel per unit)
 */
export function breakEvenUnits(fixedMonthly: Rp, netPricePerUnit: Rp, variablePerUnit: Rp): Result<{ units: number; contribution: Rp; revenue: Rp }> {
  if ([fixedMonthly, netPricePerUnit, variablePerUnit].some((n) => !Number.isFinite(n) || n < 0))
    return { ok: false, error: 'Angka break-even tidak valid.' };
  const contribution = netPricePerUnit - variablePerUnit;
  if (contribution <= 0)
    return { ok: false, error: 'Harga jual belum menutup biaya variabel per unit, jadi tidak akan pernah balik modal. Naikkan harga atau tekan biaya.' };
  if (fixedMonthly === 0) return { ok: true, value: { units: 0, contribution, revenue: 0 } };
  const units = D(fixedMonthly).div(contribution).toDecimalPlaces(0, Decimal.ROUND_UP).toNumber();
  return { ok: true, value: { units, contribution, revenue: units * netPricePerUnit } };
}
