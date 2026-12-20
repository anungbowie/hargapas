import { parseRupiah } from '../domain/validate';
import type { Unit } from '../domain/units';

export interface ImportRow {
  line: number;
  name: string;
  unit: Unit | null;
  price: number | null;
  error?: string;
}

const UNIT_ALIASES: Record<string, Unit> = {
  kg: 'kg', kilo: 'kg', kilogram: 'kg',
  gr: 'gr', g: 'gr', gram: 'gr', grm: 'gr',
  l: 'liter', lt: 'liter', ltr: 'liter', liter: 'liter', litre: 'liter',
  ml: 'ml', mililiter: 'ml', cc: 'ml',
  pcs: 'pcs', pc: 'pcs', buah: 'pcs', biji: 'pcs', unit: 'pcs', lembar: 'pcs', lbr: 'pcs', butir: 'pcs', pack: 'pcs', pak: 'pcs',
  m: 'meter', meter: 'meter', mtr: 'meter',
  cm: 'cm', centimeter: 'cm', sentimeter: 'cm',
  jam: 'jam',
};

export function normalizeUnit(s: unknown): Unit | null {
  const k = String(s ?? '').trim().toLowerCase().replace(/\./g, '');
  return UNIT_ALIASES[k] ?? null;
}

/** Parse CSV sederhana (pemisah , atau ; atau tab, mendukung tanda kutip). */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  const firstLine = clean.split(/\r?\n/)[0] ?? '';
  const delim = [';', '\t', ','].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (q) {
      if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** Ubah baris tabel (dari CSV / Excel) menjadi baris bahan. Kolom: nama, satuan, harga. */
export function rowsToMaterials(table: unknown[][]): { rows: ImportRow[]; error?: string } {
  if (!table.length) return { rows: [], error: 'File kosong.' };
  const header = table[0].map((c) => String(c ?? '').trim().toLowerCase());
  let iName = header.findIndex((h) => /nama|bahan|name/.test(h));
  let iUnit = header.findIndex((h) => /satuan|unit/.test(h));
  let iPrice = header.findIndex((h) => /harga|price/.test(h));
  let start = 1;
  if (iName < 0 || iUnit < 0 || iPrice < 0) {
    // tanpa header: anggap urutan nama, satuan, harga
    if (table[0].length < 3) return { rows: [], error: 'Kolom harus: nama, satuan, harga.' };
    iName = 0; iUnit = 1; iPrice = 2; start = 0;
  }
  const rows: ImportRow[] = [];
  for (let i = start; i < table.length && rows.length < 5000; i++) {
    const r = table[i];
    const name = String(r[iName] ?? '').replace(/\s+/g, ' ').trim().slice(0, 120);
    const unit = normalizeUnit(r[iUnit]);
    const rawPrice = r[iPrice];
    const pr = typeof rawPrice === 'number' ? parseRupiah(rawPrice) : parseRupiah(String(rawPrice ?? ''));
    const row: ImportRow = { line: i + 1, name, unit, price: pr.ok ? pr.value : null };
    if (!name) row.error = 'Nama kosong';
    else if (!unit) row.error = `Satuan "${String(r[iUnit] ?? '')}" tidak dikenal`;
    else if (!pr.ok) row.error = `Harga: ${pr.error}`;
    rows.push(row);
  }
  return { rows };
}
