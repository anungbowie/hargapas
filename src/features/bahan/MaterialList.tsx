import { useMemo, useState } from 'react';
import { FileSpreadsheet, Plus, Search } from 'lucide-react';
import type { AppData } from '../../hooks/data';
import { formatRp } from '../../domain/format';
import { UNIT_LABEL } from '../../domain/units';
import { EmptyIllus } from '../../ui/illustrations';
import { go } from '../../hooks/route';

export function MaterialList({ data }: { data: AppData }) {
  const [q, setQ] = useState('');
  const usage = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of data.products) for (const r of p.recipe) m.set(r.materialId, (m.get(r.materialId) ?? 0) + 1);
    return m;
  }, [data.products]);
  const list = data.materials.filter((m) => m.name.toLowerCase().includes(q.trim().toLowerCase()));
  const shown = list.slice(0, 300);

  return (
    <div className="stack">
      <div className="grid-2">
        <button className="btn btn-primary" onClick={() => go('bahan/baru')}><Plus size={20} /> Tambah bahan</button>
        <button className="btn btn-soft" onClick={() => go('bahan/import')}><FileSpreadsheet size={20} /> Import Excel/CSV</button>
      </div>
      {data.materials.length > 0 && (
        <div className="input-wrap">
          <Search size={18} className="muted" aria-hidden />
          <input type="search" placeholder={`Cari di ${data.materials.length} bahan…`} value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari bahan" />
        </div>
      )}
      {data.materials.length === 0 ? (
        <div className="empty card">
          <EmptyIllus />
          <h2 className="card-title">Belum ada bahan</h2>
          <p className="small muted">Masukkan bahan baku dan harganya, atau import dari Excel/CSV (kolom: nama, satuan, harga).</p>
        </div>
      ) : (
        <div className="grid-cards">
          {shown.map((m) => (
            <button key={m.id} className="list-item" onClick={() => go(`bahan/${m.id}`)}>
              <div className="grow">
                <div className="bold" style={{ overflowWrap: 'anywhere' }}>{m.name}</div>
                <div className="tiny muted">Update {new Date(m.updatedAt).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })} · dipakai {usage.get(m.id) ?? 0} produk{m.isSample ? ' · contoh' : ''}</div>
              </div>
              <div className="right">
                <div className="bold num">{formatRp(m.pricePerUnit)}</div>
                <div className="tiny muted">per {UNIT_LABEL[m.unit]}</div>
              </div>
            </button>
          ))}
        </div>
      )}
      {list.length > shown.length && <p className="small muted center">Menampilkan 300 dari {list.length}. Pakai pencarian untuk mempersempit.</p>}
    </div>
  );
}
