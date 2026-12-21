import { db } from './db';

/**
 * Pesan error penyimpanan yang bisa dipahami orang awam.
 * Dipakai di semua tombol Simpan supaya kegagalan tidak pernah ditelan diam-diam.
 */
export function friendlyError(e: unknown): string {
  const name = errName(e);
  const msg = errMessage(e);
  if (name === 'QuotaExceededError' || /quota/i.test(msg)) return 'Penyimpanan HP penuh. Hapus foto/video atau aplikasi yang tidak dipakai, lalu coba Simpan lagi.';
  if (name === 'VersionError') return 'Ada versi HargaPas lain yang masih terbuka (tab atau jendela lain). Tutup yang lain, buka ulang HargaPas, lalu coba lagi.';
  if (isConnectionError(e)) return 'Koneksi ke penyimpanan HP terputus (biasanya setelah app lama di latar belakang). Ketuk Simpan sekali lagi. Kalau tetap gagal, tutup lalu buka ulang HargaPas.';
  if (name === 'ConstraintError') return 'Data dengan ID yang sama sudah ada. Coba Simpan sekali lagi.';
  return `Gagal menyimpan${msg ? `: ${msg}` : ''}. Data lain tetap aman. Coba lagi.`;
}

function errName(e: unknown): string {
  if (e && typeof e === 'object') {
    const o = e as { name?: string; inner?: { name?: string } };
    return o.inner?.name || o.name || '';
  }
  return '';
}
function errMessage(e: unknown): string {
  if (e instanceof Error || (e && typeof e === 'object' && 'message' in e)) return String((e as { message: unknown }).message ?? '').slice(0, 160);
  return typeof e === 'string' ? e.slice(0, 160) : '';
}

/** Error yang biasanya hilang setelah koneksi IndexedDB dibuka ulang. */
export function isConnectionError(e: unknown): boolean {
  const name = errName(e);
  const msg = errMessage(e);
  return name === 'DatabaseClosedError' || name === 'InvalidStateError' || name === 'TransactionInactiveError'
    || (name === 'UnknownError' && /connection|closing|lost/i.test(msg))
    || /connection is closing|connection to indexed database server lost/i.test(msg);
}

/**
 * Jalankan penulisan; kalau gagal karena koneksi IndexedDB ditutup browser
 * (Chrome Android/Safari setelah app di latar belakang), buka ulang sekali lalu coba lagi.
 */
export async function withDbRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (!isConnectionError(e)) throw e;
    try { db.close(); } catch { /* sudah tertutup */ }
    await db.open();
    return fn();
  }
}
