import { useState } from 'react';
import { OnboardIllus } from '../../ui/illustrations';
import { deleteSampleData, updateSettings } from '../../data/repo';

const SLIDES = [
  { title: 'Hitung HPP tanpa ribet', text: 'Masukkan bahan, tenaga kerja, kemasan, dan biaya lain. HPP per unit langsung kelihatan.' },
  { title: 'Harga jual yang tetap cuan', text: 'Markup atau target margin, harga per channel (Shopee, Tokopedia, reseller), plus simulasi kalau harga bahan naik.' },
  { title: 'Data aman di HP kamu', text: 'Tanpa login, bisa offline. Karena data ada di HP, rajin backup ke WhatsApp/Drive ya!' },
];

export function Onboarding() {
  const [i, setI] = useState(0);
  const last = i === SLIDES.length - 1;
  const finish = async (keepSample: boolean) => {
    if (!keepSample) await deleteSampleData();
    await updateSettings({ onboardingDone: true });
  };
  return (
    <div className="onboard" role="dialog" aria-modal="true" aria-label="Selamat datang">
      <div className="row between">
        <div className="brand"><div className="brand-logo" aria-hidden>Rp</div><b style={{ fontSize: '1.2rem' }}>HargaPas</b></div>
        {!last && <button className="pill-btn" onClick={() => setI(SLIDES.length - 1)}>Lewati</button>}
      </div>
      <div className="onboard-illus"><OnboardIllus step={i as 0 | 1 | 2} /></div>
      <div className="stack" style={{ maxWidth: 480, margin: '0 auto', width: '100%' }}>
        <div className="dots" aria-hidden>{SLIDES.map((_, j) => <span key={j} className={j === i ? 'on' : ''} />)}</div>
        <h1 style={{ fontSize: '1.7rem', fontWeight: 800, textAlign: 'center', letterSpacing: '-0.02em' }}>{SLIDES[i].title}</h1>
        <p style={{ textAlign: 'center', opacity: 0.92 }}>{SLIDES[i].text}</p>
        {last ? (
          <div className="stack mt">
            <button className="btn btn-lime btn-block" onClick={() => finish(true)}>Mulai dengan data contoh</button>
            <button className="btn btn-block" style={{ background: 'rgba(255,255,255,.15)', color: '#fff' }} onClick={() => finish(false)}>Mulai dari kosong</button>
          </div>
        ) : (
          <button className="btn btn-lime btn-block mt" onClick={() => setI(i + 1)}>Lanjut</button>
        )}
      </div>
    </div>
  );
}
