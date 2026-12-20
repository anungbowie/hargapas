import { useMemo, useState } from 'react';
import { Plus, Search, Sparkles } from 'lucide-react';
import type { AppData } from '../../hooks/data';
import type { Status } from '../../domain/pricing';
import { formatBp, formatRp } from '../../domain/format';
import { StatusBadge } from '../../ui/kit';
import { TypeIcon } from '../../ui/icons';
import { EmptyIllus } from '../../ui/illustrations';
import { go } from '../../hooks/route';

export function ProductList({ data }: { data: AppData }) {
  const [type, setType] = useState<string>('all');
  const [status, setStatus] = useState<Status | 'all'>('all');
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const qq = q.trim().toLowerCase();
    return data.products.filter((p) => {
      const c = data.calcs.get(p.id)!;
      return (type === 'all' || p.typeId === type) && (status === 'all' || c.status === status) && (!qq || p.name.toLowerCase().includes(qq));
    });
  }, [data, type, status, q]);

  const usedTypes = data.types.filter((t) => data.products.some((p) => p.typeId === t.id));
  const hasSample = data.products.some((p) => p.isSample);

  return (
    <div className="stack">
      {data.products.length > 0 && (
        <>
          <div className="input-wrap">
            <Search size={18} className="muted" aria-hidden />
            <input type="search" placeholder="Cari produk…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari produk" />
          </div>
          <div className="chips-scroll" role="group" aria-label="Filter jenis produksi">
            <button className="chip" aria-pressed={type === 'all'} onClick={() => setType('all')}>Semua jenis</button>
            {usedTypes.map((t) => (
              <button key={t.id} className="chip" aria-pressed={type === t.id} onClick={() => setType(t.id)}>
                <span style={{ width: 8, height: 8, borderRadius: 9, background: t.color }} aria-hidden />{t.name}
              </button>
            ))}
          </div>
          <div className="chips-scroll" role="group" aria-label="Filter status">
            {(['all', 'sehat', 'tipis', 'rugi'] as const).map((s) => (
              <button key={s} className="chip" aria-pressed={status === s} onClick={() => setStatus(s)}>
                {s === 'all' ? 'Semua status' : s === 'sehat' ? '🟢 Sehat' : s === 'tipis' ? '🟡 Tipis' : '🔴 Rugi'}
              </button>
            ))}
          </div>
        </>
      )}

      {hasSample && (
        <div className="notice info">
          <Sparkles size={18} aria-hidden />
          <div>Produk bertanda <b>(contoh)</b> cuma untuk latihan. Hapus semuanya sekali klik di <button className="btn-link" onClick={() => go('pengaturan')} style={{ background: 'none', border: 0, padding: 0, color: 'inherit', textDecoration: 'underline', fontWeight: 800 }}>Pengaturan</button>.</div>
        </div>
      )}

      {data.products.length === 0 ? (
        <div className="empty card">
          <EmptyIllus />
          <h2 className="card-title">Belum ada produk</h2>
          <p className="muted small">Tambahkan produk pertamamu. HPP dan harga jualnya langsung dihitung.</p>
          <button className="btn btn-primary" onClick={() => go('produk/baru')}><Plus size={20} /> Tambah produk</button>
        </div>
      ) : list.length === 0 ? (
        <div className="empty"><EmptyIllus kind="search" /><p className="muted">Tidak ada produk yang cocok dengan filter.</p></div>
      ) : (
        <div className="grid-cards">
          {list.map((p) => {
            const c = data.calcs.get(p.id)!;
            const t = data.typeMap.get(p.typeId);
            const color = t?.color ?? '#8b5cf6';
            return (
              <button key={p.id} className="card product-card" onClick={() => go(`produk/${p.id}`)}>
                <span className="accent" style={{ background: color }} aria-hidden />
                <div className="row">
                  <TypeIcon icon={t?.icon ?? 'box'} color={color} />
                  <div className="grow">
                    <div className="bold" style={{ overflowWrap: 'anywhere' }}>{p.name}</div>
                    <div className="tiny muted">{t?.name ?? 'Tanpa jenis'}</div>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
                <div className="kv">
                  <div className="kv-item"><div className="kv-label">HPP</div><div className="kv-value">{formatRp(c.hpp.hpp)}</div></div>
                  <div className="kv-item"><div className="kv-label">Harga</div><div className="kv-value" style={{ color: 'var(--primary)' }}>{c.price === null ? '–' : formatRp(c.price)}</div></div>
                  <div className="kv-item"><div className="kv-label">Margin</div><div className="kv-value">{c.marginBp === null ? '–' : formatBp(c.marginBp)}</div></div>
                </div>
                {(c.errors.length > 0 || c.belowMin) && (
                  <div className={`notice ${c.errors.length || c.belowHpp ? 'error' : 'warn'}`} style={{ padding: '8px 10px' }}>
                    <span className="tiny">
                      {c.errors[0] ?? (c.belowHpp ? 'Harga jual di bawah HPP!' : `Margin di bawah batas minimum${c.suggested ? `. Saran harga: ${formatRp(c.suggested)}` : ''}`)}
                    </span>
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}
      <button className="btn btn-lime fab" onClick={() => go('produk/baru')}><Plus size={22} strokeWidth={3} /> Tambah produk</button>
    </div>
  );
}
