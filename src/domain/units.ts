import { D, Decimal, type DecValue } from './money';

export const UNITS = ['kg', 'gr', 'liter', 'ml', 'pcs', 'meter', 'cm', 'jam'] as const;
export type Unit = (typeof UNITS)[number];

export const UNIT_LABEL: Record<Unit, string> = {
  kg: 'kg', gr: 'gram', liter: 'liter', ml: 'ml', pcs: 'pcs', meter: 'meter', cm: 'cm', jam: 'jam',
};

type Family = 'massa' | 'volume' | 'jumlah' | 'panjang' | 'waktu';
const FACTOR: Record<Unit, { family: Family; toBase: number }> = {
  gr: { family: 'massa', toBase: 1 },
  kg: { family: 'massa', toBase: 1000 },
  ml: { family: 'volume', toBase: 1 },
  liter: { family: 'volume', toBase: 1000 },
  pcs: { family: 'jumlah', toBase: 1 },
  cm: { family: 'panjang', toBase: 1 },
  meter: { family: 'panjang', toBase: 100 },
  jam: { family: 'waktu', toBase: 1 },
};

export function isUnit(u: unknown): u is Unit {
  return typeof u === 'string' && (UNITS as readonly string[]).includes(u);
}

export function compatibleUnits(u: Unit): Unit[] {
  return UNITS.filter((x) => FACTOR[x].family === FACTOR[u].family);
}

export function areCompatible(a: Unit, b: Unit): boolean {
  return FACTOR[a].family === FACTOR[b].family;
}

/** Konversi jumlah antar satuan. Mengembalikan null kalau satuan tidak sejenis (mis. kg ke liter). */
export function convertQty(qty: DecValue, from: Unit, to: Unit): Decimal | null {
  if (!areCompatible(from, to)) return null;
  return D(qty).times(FACTOR[from].toBase).div(FACTOR[to].toBase);
}
