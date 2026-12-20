import { D, Decimal, MAX_RP, bpToFraction, toRp, type Bp, type Rp } from './money';
import { convertQty, type Unit } from './units';

export interface MaterialLine {
  name: string;
  /** Harga beli per satuan bahan (mis. Rp 45.000 per meter). */
  pricePerUnit: Rp;
  priceUnit: Unit;
  /** Jumlah pakai per batch, dalam qtyUnit. */
  qty: number;
  qtyUnit: Unit;
  /** Susut / waste (bp). Biaya bahan x (1 + susut%). */
  wasteBp: Bp;
}

export type LaborInput =
  | { mode: 'perUnit'; perUnitRp: Rp }
  | { mode: 'hourly'; hoursPerBatch: number; ratePerHour: Rp };

export interface OtherCost {
  label: string;
  amount: Rp;
  per: 'unit' | 'batch';
}

export interface OverheadInput {
  method: 'perUnit' | 'perHour';
  /** Total overhead bulanan (sewa, listrik, internet, penyusutan). */
  monthlyTotal: Rp;
  /** Target produksi per bulan (semua produk), untuk metode per unit. */
  monthlyUnits: number;
  /** Total jam kerja produksi per bulan, untuk metode per jam. */
  monthlyHours: number;
}

export interface HppInput {
  /** Jumlah unit jadi per batch (mis. 1 adonan = 40 kue). Minimal > 0. */
  batchYield: number;
  materials: MaterialLine[];
  labor: LaborInput;
  packagingPerUnit: Rp;
  otherCosts: OtherCost[];
  /** Biaya setup (mis. screen sablon) dibagi jumlah order. */
  setup?: { cost: Rp; orderQty: number };
  /** Jam mesin per batch x tarif mesin per jam. */
  machine?: { hoursPerBatch: number; ratePerHour: Rp };
  overhead?: OverheadInput;
}

export interface HppBreakdown {
  materials: Rp;
  labor: Rp;
  packaging: Rp;
  other: Rp;
  setup: Rp;
  machine: Rp;
  overhead: Rp;
  /** HPP per unit (dibulatkan ke rupiah). */
  hpp: Rp;
  /** HPP per unit tanpa alokasi overhead (= biaya variabel, untuk break-even). */
  variable: Rp;
  /** Nilai presisi (belum dibulatkan) untuk perhitungan lanjutan. */
  exact: { hpp: Decimal; variable: Decimal; overhead: Decimal };
  /** Jam kerja per unit (untuk alokasi overhead per jam). */
  hoursPerUnit: number;
  warnings: string[];
  errors: string[];
}

const ZERO = D(0);

function safeNum(n: unknown): number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0;
}

/** Biaya satu baris bahan per batch, termasuk susut. Null kalau satuan tidak cocok. */
export function materialLineCost(m: MaterialLine): Decimal | null {
  const qtyInPriceUnit = convertQty(safeNum(m.qty), m.qtyUnit, m.priceUnit);
  if (qtyInPriceUnit === null) return null;
  return qtyInPriceUnit.times(safeNum(m.pricePerUnit)).times(D(1).plus(bpToFraction(safeNum(m.wasteBp))));
}

/** Overhead per unit, aman terhadap bagi nol. */
export function overheadPerUnit(o: OverheadInput | undefined, hoursPerUnit: number): { value: Decimal; warning?: string } {
  if (!o || safeNum(o.monthlyTotal) === 0) return { value: ZERO };
  if (o.method === 'perUnit') {
    if (safeNum(o.monthlyUnits) === 0)
      return { value: ZERO, warning: 'Target produksi per bulan masih 0, overhead belum dibebankan ke produk.' };
    return { value: D(o.monthlyTotal).div(o.monthlyUnits) };
  }
  if (safeNum(o.monthlyHours) === 0)
    return { value: ZERO, warning: 'Jam kerja per bulan masih 0, overhead belum dibebankan ke produk.' };
  if (hoursPerUnit === 0)
    return { value: ZERO, warning: 'Produk ini belum punya jam kerja, overhead per jam tidak bisa dibebankan.' };
  return { value: D(o.monthlyTotal).div(o.monthlyHours).times(hoursPerUnit) };
}

export function calcHpp(input: HppInput): HppBreakdown {
  const warnings: string[] = [];
  const errors: string[] = [];
  const yieldN = safeNum(input.batchYield);
  if (yieldN === 0) errors.push('Hasil per batch harus lebih dari 0.');
  const per = (batchCost: Decimal) => (yieldN === 0 ? ZERO : batchCost.div(yieldN));

  let materialsBatch = ZERO;
  for (const m of input.materials) {
    const c = materialLineCost(m);
    if (c === null) {
      errors.push(`Satuan "${m.name}" tidak cocok (${m.qtyUnit} vs ${m.priceUnit}).`);
      continue;
    }
    if (safeNum(m.qty) === 0) warnings.push(`Jumlah pakai "${m.name}" masih 0.`);
    if (safeNum(m.pricePerUnit) === 0) warnings.push(`Harga "${m.name}" masih Rp 0.`);
    materialsBatch = materialsBatch.plus(c);
  }
  const materials = per(materialsBatch);

  let labor = ZERO;
  let hoursPerUnit = 0;
  if (input.labor.mode === 'perUnit') {
    labor = D(safeNum(input.labor.perUnitRp));
  } else {
    const h = safeNum(input.labor.hoursPerBatch);
    labor = per(D(h).times(safeNum(input.labor.ratePerHour)));
    hoursPerUnit = yieldN === 0 ? 0 : D(h).div(yieldN).toNumber();
  }

  const packaging = D(safeNum(input.packagingPerUnit));

  let other = ZERO;
  for (const c of input.otherCosts) {
    const amt = D(safeNum(c.amount));
    other = other.plus(c.per === 'unit' ? amt : per(amt));
  }

  let setup = ZERO;
  if (input.setup && safeNum(input.setup.cost) > 0) {
    if (safeNum(input.setup.orderQty) === 0) warnings.push('Jumlah order untuk biaya setup masih 0, setup belum dibebankan.');
    else setup = D(input.setup.cost).div(input.setup.orderQty);
  }

  let machine = ZERO;
  if (input.machine) {
    machine = per(D(safeNum(input.machine.hoursPerBatch)).times(safeNum(input.machine.ratePerHour)));
  }

  const oh = overheadPerUnit(input.overhead, hoursPerUnit);
  if (oh.warning) warnings.push(oh.warning);

  const variable = materials.plus(labor).plus(packaging).plus(other).plus(setup).plus(machine);
  const hpp = variable.plus(oh.value);
  if (hpp.gt(MAX_RP)) errors.push('HPP per unit melebihi Rp 1 triliun. Cek lagi jumlah pakai dan satuan (mis. gram vs kg).');

  return {
    materials: toRp(materials),
    labor: toRp(labor),
    packaging: toRp(packaging),
    other: toRp(other),
    setup: toRp(setup),
    machine: toRp(machine),
    overhead: toRp(oh.value),
    hpp: toRp(hpp),
    variable: toRp(variable),
    exact: { hpp, variable, overhead: oh.value },
    hoursPerUnit,
    warnings,
    errors,
  };
}
