import { HelpCircle, MoreVertical } from 'lucide-react';
import { HeroIllus } from '../ui/illustrations';
import { formatBp } from '../domain/format';
import { go } from '../hooks/route';
import type { AppData } from '../hooks/data';

export function Header({ data }: { data: AppData }) {
  const calcs = [...data.calcs.values()];
  const margins = calcs.map((c) => c.marginBp).filter((m): m is number => m !== null);
  const avg = margins.length ? Math.round(margins.reduce((a, b) => a + b, 0) / margins.length) : null;
  const warn = calcs.filter((c) => c.status !== 'sehat').length;
  return (
    <>
      <header className="hero">
        <div className="hero-top">
          <div className="brand">
            <div className="brand-logo" aria-hidden>Rp</div>
            <div>
              <div className="brand-name">HargaPas</div>
              <div className="brand-tag">Harga pas, cuan jelas ✨</div>
            </div>
          </div>
          <div className="row">
            <button className="pill-btn" onClick={() => go('bantuan')}><HelpCircle size={18} className="hide-xs" /> Cara pakai</button>
            <button className="pill-btn icon" onClick={() => go('menu')} aria-label="Menu lainnya"><MoreVertical size={20} /></button>
          </div>
        </div>
        <div className="hero-body">
          <div className="grow">
            <div className="hero-title">{data.settings.businessName ? `Halo, ${data.settings.businessName}!` : 'Hitung HPP, pasang harga yang bikin cuan.'}</div>
            <p className="small" style={{ opacity: 0.9, marginTop: 6 }}>Semua data tersimpan di HP kamu, bisa dipakai offline.</p>
          </div>
          <HeroIllus className="hero-illus" />
        </div>
      </header>
      <section className="summary" aria-label="Ringkasan">
        <div className="summary-item">
          <div className="summary-value num">{data.products.length}</div>
          <div className="summary-label">Produk</div>
        </div>
        <div className="summary-item">
          <div className="summary-value num" style={{ color: 'var(--primary)' }}>{avg === null ? '–' : formatBp(avg)}</div>
          <div className="summary-label">Rata-rata margin</div>
        </div>
        <div className="summary-item">
          <div className="summary-value num" style={{ color: warn ? 'var(--rugi)' : 'var(--sehat)' }}>{warn}</div>
          <div className="summary-label">Tipis / rugi</div>
        </div>
      </section>
    </>
  );
}
