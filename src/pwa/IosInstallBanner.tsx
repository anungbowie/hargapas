import { useState } from 'react';
import { Share, Smartphone, X } from 'lucide-react';
import { go } from '../hooks/route';
import { iosMode, isIOSNonSafari, platform } from './platform';

const HIDE_KEY = 'hargajual_ios_banner_hidden';

/**
 * Banner untuk iPhone/iPad yang membuka HargaPas di Safari biasa (bukan dari ikon layar utama).
 * Bisa disembunyikan, tapi hanya untuk sesi tab ini; muncul lagi saat dibuka ulang.
 */
export function IosInstallBanner() {
  const env = platform();
  const [hidden, setHidden] = useState(() => {
    try { return sessionStorage.getItem(HIDE_KEY) === '1'; } catch { return false; }
  });
  if (iosMode(env) !== 'ios-browser' || hidden) return null;
  const nonSafari = isIOSNonSafari(env);
  const hide = () => {
    try { sessionStorage.setItem(HIDE_KEY, '1'); } catch { /* mode privat */ }
    setHidden(true);
  };
  return (
    <section className="ios-banner" role="region" aria-label="Peringatan penyimpanan iPhone" data-testid="ios-banner">
      <div className="row" style={{ alignItems: 'flex-start', gap: 10 }}>
        <Smartphone size={22} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
        <div className="stack" style={{ gap: 6, minWidth: 0, flex: 1 }}>
          <p className="ios-banner-text">
            <b>Untuk iPhone:</b> ketuk <b>Bagikan <Share size={14} aria-label="ikon Bagikan" style={{ verticalAlign: '-2px' }} /> &gt; Tambah ke Layar Utama</b> DULU, baru isi data. Data di Safari dan di ikon layar utama tersimpan terpisah.
          </p>
          {nonSafari && <p className="small"><b>Kamu sedang di browser lain</b> (Chrome/Instagram/WhatsApp). Salin link ini dan buka di <b>Safari</b> dulu.</p>}
          <div className="row-wrap">
            <button className="btn btn-sm ios-banner-btn" onClick={() => go('bantuan')}>Lihat caranya</button>
            <button className="btn btn-sm ios-banner-btn ghost" onClick={() => go('bantuan/pindah-safari')}>Sudah isi data di Safari? Pindahkan</button>
          </div>
        </div>
        <button className="ios-banner-x" onClick={hide} aria-label="Sembunyikan peringatan untuk sementara"><X size={18} /></button>
      </div>
    </section>
  );
}
