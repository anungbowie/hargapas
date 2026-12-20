import { useState } from 'react';
import { Share } from 'lucide-react';
import { InstallIllus, OnboardIllus } from '../../ui/illustrations';
import { deleteSampleData, updateSettings } from '../../data/repo';
import { go } from '../../hooks/route';
import { iosMode, isIOSNonSafari, platform } from '../../pwa/platform';

type Slide = { kind: 'info'; illus: 0 | 1 | 2; title: string; text: string } | { kind: 'install-ios' } | { kind: 'start' };

const INFO: Slide[] = [
  { kind: 'info', illus: 0, title: 'Hitung HPP tanpa ribet', text: 'Masukkan bahan, tenaga kerja, kemasan, dan biaya lain. HPP per unit langsung kelihatan.' },
  { kind: 'info', illus: 1, title: 'Harga jual yang tetap cuan', text: 'Markup atau target margin, harga per channel (Shopee, Tokopedia, reseller), plus simulasi kalau harga bahan naik.' },
];

/** Urutan slide: di iPhone/iPad yang masih di Safari, langkah pasang ke layar utama ada SEBELUM isi data contoh. */
export function onboardingSlides(mode: ReturnType<typeof iosMode>): Slide[] {
  return [...INFO, ...(mode === 'ios-browser' ? [{ kind: 'install-ios' } as Slide] : []), { kind: 'start' }];
}

export function Onboarding() {
  const env = platform();
  const mode = iosMode(env);
  const slides = onboardingSlides(mode);
  const [i, setI] = useState(0);
  const s = slides[i];
  // "Lewati" tidak boleh melompati langkah pasang ke layar utama.
  const skipTo = slides.findIndex((x) => x.kind !== 'info');
  const finish = async (keepSample: boolean) => {
    if (!keepSample) await deleteSampleData();
    await updateSettings({ onboardingDone: true });
  };
  const moveFromSafari = async () => {
    await updateSettings({ onboardingDone: true });
    go('bantuan/pindah-safari');
  };
  return (
    <div className="onboard" role="dialog" aria-modal="true" aria-label="Selamat datang">
      <div className="row between">
        <div className="brand"><div className="brand-logo" aria-hidden>Rp</div><b style={{ fontSize: '1.2rem' }}>HargaPas</b></div>
        {s.kind === 'info' && <button className="pill-btn" onClick={() => setI(skipTo)}>Lewati</button>}
      </div>
      <div className="onboard-illus">{s.kind === 'install-ios' ? <InstallIllus /> : <OnboardIllus step={s.kind === 'info' ? s.illus : 2} />}</div>
      <div className="stack" style={{ maxWidth: 480, margin: '0 auto', width: '100%' }}>
        <div className="dots" aria-hidden>{slides.map((_, j) => <span key={j} className={j === i ? 'on' : ''} />)}</div>
        {s.kind === 'info' && (
          <>
            <h1 className="onboard-title">{s.title}</h1>
            <p style={{ textAlign: 'center', opacity: 0.92 }}>{s.text}</p>
            <button className="btn btn-lime btn-block mt" onClick={() => setI(i + 1)}>Lanjut</button>
          </>
        )}
        {s.kind === 'install-ios' && (
          <>
            <h1 className="onboard-title">Pasang ke Layar Utama dulu</h1>
            <p style={{ textAlign: 'center', opacity: 0.92 }}>Di iPhone, data di Safari dan di ikon layar utama <b>tersimpan terpisah</b>. Pasang dulu, baru isi data, supaya data tidak “hilang”.</p>
            {isIOSNonSafari(env) && <p className="small" style={{ textAlign: 'center' }}><b>Kamu sedang di browser lain.</b> Salin link ini lalu buka di <b>Safari</b>.</p>}
            <ol className="onboard-steps">
              <li>Ketuk <b>Bagikan</b> <Share size={15} aria-label="ikon Bagikan" style={{ verticalAlign: '-2px' }} /> di bawah layar Safari.</li>
              <li>Pilih <b>Tambah ke Layar Utama</b>, lalu <b>Tambah</b>.</li>
              <li>Tutup Safari, buka <b>HargaPas dari ikon</b> di layar utama. Lanjutkan perkenalan di sana.</li>
            </ol>
            <button className="btn btn-block mt" style={{ background: 'rgba(255,255,255,.15)', color: '#fff' }} onClick={() => setI(i + 1)}>Lanjut di Safari saja (tidak disarankan)</button>
          </>
        )}
        {s.kind === 'start' && (
          <>
            <h1 className="onboard-title">Data aman di HP kamu</h1>
            <p style={{ textAlign: 'center', opacity: 0.92 }}>Tanpa login, bisa offline. Karena data ada di HP, rajin backup ke WhatsApp/Drive ya!</p>
            <div className="stack mt">
              <button className="btn btn-lime btn-block" onClick={() => finish(true)}>Mulai dengan data contoh</button>
              <button className="btn btn-block" style={{ background: 'rgba(255,255,255,.15)', color: '#fff' }} onClick={() => finish(false)}>Mulai dari kosong</button>
              {mode === 'ios-standalone' && (
                <button className="btn btn-block" style={{ background: 'transparent', color: '#fff', border: '1.5px solid rgba(255,255,255,.5)' }} onClick={moveFromSafari}>Sudah isi data di Safari? Pindahkan ke sini</button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
