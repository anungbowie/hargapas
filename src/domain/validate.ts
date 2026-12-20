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
  const intPart = cleaned.split(',')[0];
  // Titik ribuan harus berpola benar: 1.250.000 (bukan 1.2.3 atau 12.5)
  if (intPart.includes('.') && !/^\d{1,3}(\.\d{3})+$/.test(intPart))
    return { ok: false, error: 'Format ribuan salah. Contoh: 12.500 atau 12500' };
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

/**
 * Parse angka desimal (jumlah pakai, jam, persen).
 * - Koma = desimal: "1,25" -> 1.25; titik + koma: "1.250,5" -> 1250.5
 * - SATU titik = desimal (keyboard desimal iPhone sering hanya punya "."): "0.250" -> 0.25, "1.250" -> 1.25
 * - Dua titik atau lebih berpola ribuan: "1.000.000" -> 1000000
 */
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
  if (s.includes(',')) {
    const intPart = s.split(',')[0];
    if (intPart.includes('.') && !/^\d{1,3}(\.\d{3})+$/.test(intPart)) return { ok: false, error: 'Format angka salah. Contoh: 1,25 atau 1.250,5' };
    normalized = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3}){2,}$/.test(s)) normalized = s.replace(/\./g, ''); // 1.000.000
  else if ((s.match(/\./g) ?? []).length > 1) return { ok: false, error: 'Format angka salah. Pakai koma untuk desimal, mis. 1,25' };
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
