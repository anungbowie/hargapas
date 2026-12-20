/**
 * Deteksi platform untuk masalah penyimpanan iPhone/iPad:
 * di iOS, data situs di Safari dan data app yang dipasang ke layar utama
 * tersimpan TERPISAH. Fungsi di sini murni (tanpa akses window) supaya bisa
 * diuji dengan user agent nyata; `readPlatformEnv()` yang membaca browser.
 */
export interface PlatformEnv {
  userAgent: string;
  /** navigator.maxTouchPoints: iPadOS 13+ mengaku "Macintosh", bedanya ada layar sentuh. */
  maxTouchPoints: number;
  /** navigator.standalone: khusus iOS, true jika dibuka dari ikon layar utama. */
  navigatorStandalone?: boolean;
  /** matchMedia('(display-mode: standalone)') atau 'fullscreen'. */
  displayModeStandalone: boolean;
}

export function isIOS(env: PlatformEnv): boolean {
  if (/iPhone|iPad|iPod/i.test(env.userAgent)) return true;
  // iPadOS 13+ memakai UA desktop Mac; Mac asli tidak punya layar sentuh.
  return /Macintosh/i.test(env.userAgent) && env.maxTouchPoints > 1;
}

export function isStandalone(env: PlatformEnv): boolean {
  return env.navigatorStandalone === true || env.displayModeStandalone;
}

/**
 * Browser iOS yang bukan Safari: Chrome (CriOS), Firefox (FxiOS), Edge (EdgiOS),
 * Opera, atau browser di dalam app (Instagram, Facebook, LINE, TikTok, dsb.).
 * Di sana "Tambah ke Layar Utama" sering tidak ada atau datanya terpisah lagi.
 */
export function isIOSNonSafari(env: PlatformEnv): boolean {
  if (!isIOS(env)) return false;
  return /CriOS|FxiOS|EdgiOS|OPiOS|OPT\/|GSA\/|FBAN|FBAV|Instagram|Line\/|musical_ly|BytedanceWebview|Twitter/i.test(env.userAgent);
}

export type IOSMode = 'not-ios' | 'ios-standalone' | 'ios-browser';

/** 'ios-browser' = iPhone/iPad di Safari (atau browser lain) biasa: data belum aman di app layar utama. */
export function iosMode(env: PlatformEnv): IOSMode {
  if (!isIOS(env)) return 'not-ios';
  return isStandalone(env) ? 'ios-standalone' : 'ios-browser';
}

export function readPlatformEnv(): PlatformEnv {
  const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { standalone?: boolean }) : undefined;
  const mm = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : undefined;
  return {
    userAgent: nav?.userAgent ?? '',
    maxTouchPoints: nav?.maxTouchPoints ?? 0,
    navigatorStandalone: nav?.standalone,
    displayModeStandalone: !!mm && (mm('(display-mode: standalone)').matches || mm('(display-mode: fullscreen)').matches),
  };
}

/** Nilai untuk sesi ini (mode tampilan tidak berubah tanpa memuat ulang halaman). */
let cached: PlatformEnv | null = null;
export function platform(): PlatformEnv {
  return (cached ??= readPlatformEnv());
}
