import { D, MAX_RP, percentToBp, type Bp, type Rp } from './money';

export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string };

/**
 * Parse input rupiah dari teks: "1.250.000", "Rp 1.250.000", "1250000".
 * Kosong, negatif, NaN, dan angka di atas Rp 1 triliun ditolak.
 */
export function parseRupiah(input: string | number | null | undefined, opts: { allowEmpty?: boolean } = {}): Parsed<Rp> {
  if (typeof input === 'number') return checkRp(input);
  const raw = (input ?? '').toString().trim();
  if (raw === '') return opts.allowEmpty ? { ok: true, value: 0 } : { ok: false, error: 'Wajib diisi' };
  if (/^-/.test(raw.replace(/^rp\s*/i, ''))) return { ok: false, error: 'Tidak boleh negatif' };
  const cleaned = raw.replace(/^rp\s*/i, '').replace(/\s/g, '');
  // Format Indonesia: titik = ribuan, koma = desimal. Rupiah dibulatkan.
  if (!/^[0-9.]*(,[0-9]*)?$/.test(cleaned)) return { ok: false, error: 'Hanya angka' };
  const normalized = cleaned.replace(/\./g, '').replace(',', '.');
  if (normalized === '' || normalized === '.') return { ok: false, error: 'Hanya angka' };
  const n = Number(normalized);
  return checkRp(Math.round(n));
}

function checkRp(n: number): Parsed<Rp> {
  if (!Number.isFinite(n)) return { ok: false, error: 'Angka tidak valid' };
  if (n < 0) return { ok: false, error: 'Tidak boleh negatif' };
  if (n > MAX_RP) return { ok: false, error: 'Angka terlalu besar (maks Rp 1 triliun)' };
  return { ok: true, value: Math.round(n) };
}

/** Parse angka desimal (jumlah pakai, jam, dll). "1,2" atau "1.2" -> 1.2 */
export function parseDecimal(input: string | number | null | undefined, opts: { allowEmpty?: boolean; max?: number } = {}): Parsed<number> {
  const max = opts.max ?? 1_000_000_000;
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return { ok: false, error: 'Angka tidak valid' };
    if (input < 0) return { ok: false, error: 'Tidak boleh negatif' };
    if (input > max) return { ok: false, error: 'Angka terlalu besar' };
    return { ok: true, value: input };
  }
  const raw = (input ?? '').toString().trim();
  if (raw === '') return opts.allowEmpty ? { ok: true, value: 0 } : { ok: false, error: 'Wajib diisi' };
  if (raw.startsWith('-')) return { ok: false, error: 'Tidak boleh negatif' };
  const s = raw.replace(/\s/g, '');
  let normalized: string;
  if (s.includes(',')) normalized = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) normalized = s.replace(/\./g, ''); // 1.000 = seribu
  else normalized = s;
  if (!/^\d*\.?\d*$/.test(normalized) || normalized === '' || normalized === '.') return { ok: false, error: 'Hanya angka' };
  const n = Number(normalized);
  return parseDecimal(n, opts);
}

/** Parse persen "8", "8,5" -> bp. Batas 0..100% kecuali opts.max (dalam persen). */
export function parsePercent(input: string | number | null | undefined, opts: { allowEmpty?: boolean; maxPercent?: number } = {}): Parsed<Bp> {
  const r = parseDecimal(input, { allowEmpty: opts.allowEmpty, max: opts.maxPercent ?? 100 });
  if (!r.ok) return r.error === 'Angka terlalu besar' ? { ok: false, error: `Maksimal ${opts.maxPercent ?? 100}%` } : r;
  return { ok: true, value: percentToBp(r.value) };
}

export function isValidQty(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0;
}

export { D };
