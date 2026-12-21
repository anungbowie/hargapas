import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { AppData } from '../../hooks/data';
import type { Material, PriceHistory } from '../../data/types';
import { db } from '../../data/db';
import { deleteMaterial, saveMaterial, type AffectedProduct } from '../../data/repo';
import { formatBp, formatRp } from '../../domain/format';
import { UNIT_LABEL, UNITS, type Unit } from '../../domain/units';
import { Dialog, FormErrorsProvider, Notice, NumberField, SaveButton, Screen, SelectField, TextField, useConfirm, useFormErrors, useSaveAction, useToast } from '../../ui/kit';
import { back, go } from '../../hooks/route';

export function MaterialEditor({ data, material }: { data: AppData; material?: Material }) {
  const [name, setName] = useState(material?.name ?? '');
  const [unit, setUnit] = useState<Unit>(material?.unit ?? 'kg');
  const [price, setPrice] = useState(material?.pricePerUnit ?? 0);
  const [affected, setAffected] = useState<AffectedProduct[] | null>(null);
  const errors = useFormErrors();
  const confirm = useConfirm();
  const toast = useToast();
  const history = useLiveQuery(async (): Promise<PriceHistory[]> => (material ? (await db.priceHistory.where('materialId').equals(material.id).sortBy('changedAt')).reverse() : []), [material?.id]);
  const usedBy = material ? data.products.filter((p) => p.recipe.some((r) => r.materialId === material.id)) : [];
  const save = useSaveAction();
  const reason = name.trim() === '' ? 'Isi nama bahan dulu.' : errors.count > 0 ? 'Perbaiki kolom yang bertanda merah.' : null;
  const ok = reason === null;
  const unitChangedWhileUsed = material && usedBy.length > 0 && unit !== material.unit;

  const onSave = async () => {
    if (!ok) return;
    if (unitChangedWhileUsed && !(await confirm({ title: 'Ganti satuan?', message: 'Bahan ini dipakai di resep. Pastikan satuan pakai di resep masih sejenis (mis. kg ↔ gram).', confirmLabel: 'Tetap ganti' }))) return;
    await save.run(async () => {
      const res = await saveMaterial({ id: material?.id, name: name.trim(), unit, pricePerUnit: price });
      toast(material ? 'Bahan diperbarui' : 'Bahan ditambahkan');
      if (res.affected.length) setAffected(res.affected);
      else back('bahan');
    });
  };
  const onDelete = async () => {
    if (!material) return;
    if (!(await confirm({ title: 'Hapus bahan?', message: `"${material.name}" dan riwayat harganya akan dihapus.`, confirmLabel: 'Hapus', danger: true }))) return;
    await save.run(async () => {
      const r = await deleteMaterial(material.id);
      if (!r.ok) { toast(`Masih dipakai: ${r.usedBy.slice(0, 2).join(', ')}`, 'error'); return; }
      toast('Bahan dihapus');
      back('bahan');
    });
  };

  return (
    <Screen title={material ? 'Edit bahan' : 'Tambah bahan'} onBack={() => back('bahan')}>
      <FormErrorsProvider value={errors.ctx}>
        <div className="stack-lg">
          <div className="stack">
            <TextField label="Nama bahan" value={name} onChange={setName} required autoFocus={!material} placeholder="mis. Tepung terigu" />
            <div className="grid-2">
              <SelectField label="Satuan beli" value={unit} onChange={setUnit} options={UNITS.map((u) => ({ value: u, label: UNIT_LABEL[u] }))} hint="gram/kg dan ml/liter dikonversi otomatis" />
              <NumberField label={`Harga per ${UNIT_LABEL[unit]}`} prefix="Rp" value={price} onChange={setPrice} />
            </div>
            {material && price !== material.pricePerUnit && usedBy.length > 0 && (
              <Notice kind="info">Harga baru akan langsung mengubah HPP {usedBy.length} produk. Produk yang margin-nya jadi di bawah batas akan ditandai.</Notice>
            )}
            <SaveButton block label="Simpan bahan" onClick={() => void onSave()} saving={save.saving} disabledReason={reason} error={save.error} />
          </div>

          {material && (
            <>
              <section className="card stack">
                <h2 className="section-title">Riwayat harga</h2>
                {!history?.length ? <p className="small muted">Belum ada riwayat.</p> : (
                  <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabel, geser ke samping untuk melihat semua kolom">
                    <table className="tbl">
                      <thead><tr><th>Tanggal</th><th className="num">Harga</th><th className="num">Perubahan</th></tr></thead>
                      <tbody>
                        {history.map((h, i) => {
                          const prev = history[i + 1];
                          const diff = prev && prev.price > 0 && prev.unit === h.unit ? Math.round(((h.price - prev.price) / prev.price) * 10000) : null;
                          return (
                            <tr key={h.id}>
                              <td>{new Date(h.changedAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                              <td className="num">{formatRp(h.price)} / {UNIT_LABEL[h.unit]}</td>
                              <td className="num" style={{ color: diff === null ? undefined : diff > 0 ? 'var(--rugi)' : 'var(--sehat)' }}>{diff === null ? '–' : `${diff > 0 ? '+' : ''}${formatBp(diff)}`}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
              <section className="card stack">
                <h2 className="section-title">Dipakai di</h2>
                {usedBy.length === 0 ? <p className="small muted">Belum dipakai di produk mana pun.</p> : usedBy.map((p) => (
                  <button key={p.id} className="list-item" onClick={() => go(`produk/${p.id}`)}><span className="grow bold">{p.name}</span><span className="small muted">HPP {formatRp(data.calcs.get(p.id)?.hpp.hpp ?? 0)}</span></button>
                ))}
              </section>
              <button className="btn btn-danger" onClick={onDelete} disabled={usedBy.length > 0}><Trash2 size={18} /> {usedBy.length ? 'Tidak bisa dihapus (masih dipakai)' : 'Hapus bahan'}</button>
            </>
          )}
        </div>
      </FormErrorsProvider>
      {affected && (
        <Dialog title="⚠️ Margin produk turun" onClose={() => back('bahan')}>
          <div className="stack">
            <p className="small muted">Kenaikan harga bahan bikin margin produk ini di bawah batas minimum {formatBp(data.settings.minMarginBp)}:</p>
            {affected.map((a) => (
              <button key={a.id} className="list-item" onClick={() => go(`produk/${a.id}`, { replace: true })}>
                <div className="grow">
                  <div className="bold">{a.name}</div>
                  <div className="tiny muted">HPP {formatRp(a.oldHpp ?? 0)} → {formatRp(a.hpp)} · margin {a.marginBp === null ? '–' : formatBp(a.marginBp)}</div>
                </div>
                {a.suggested && <div className="right"><div className="tiny muted">Saran</div><div className="bold num">{formatRp(a.suggested)}</div></div>}
              </button>
            ))}
            <button className="btn btn-primary" onClick={() => back('bahan')}>Oke, mengerti</button>
          </div>
        </Dialog>
      )}
    </Screen>
  );
}
