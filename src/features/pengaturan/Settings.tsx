import { useRef, useState } from 'react';
import { Plus, Trash2, Pencil } from 'lucide-react';
import type { AppData } from '../../hooks/data';
import type { Channel, Overhead, ProductionType, SectionKey, Settings as S } from '../../data/types';
import { db, newId } from '../../data/db';
import { deleteSampleData, updateSettings } from '../../data/repo';
import { formatRp } from '../../domain/format';
import { ROUNDING_LABEL, type RoundingMode } from '../../domain/rounding';
import { Dialog, FormErrorsProvider, Notice, NumberField, SaveButton, Screen, Segmented, SelectField, TextField, Toggle, useConfirm, useFormErrors, useSaveAction, useToast } from '../../ui/kit';
import { friendlyError, withDbRetry } from '../../data/errors';
import { TYPE_COLORS, TYPE_ICONS, TypeIcon } from '../../ui/icons';
import { back } from '../../hooks/route';

export function SettingsScreen({ data }: { data: AppData }) {
  const s = data.settings;
  const set = (patch: Partial<S>) => updateSettings(patch);
  const confirm = useConfirm();
  const toast = useToast();
  const errors = useFormErrors();
  const [editType, setEditType] = useState<ProductionType | 'new' | null>(null);
  const [typeKey, setTypeKey] = useState(0);
  const openType = (t: ProductionType | 'new') => { setTypeKey((k) => k + 1); setEditType(t); };
  const [newOverheadId, setNewOverheadId] = useState<string | null>(null);
  const [newChannelId, setNewChannelId] = useState<string | null>(null);
  // Semua tulisan langsung dari Pengaturan: gagal = pesan terlihat, koneksi terputus = dicoba ulang sekali.
  const write = (fn: () => Promise<unknown>) => { withDbRetry(fn).catch((e) => toast(friendlyError(e), 'error')); };
  const sampleCount = data.products.filter((p) => p.isSample).length + data.materials.filter((m) => m.isSample).length + data.overheads.filter((o) => o.isSample).length;

  // update() hanya mengubah kolom yang disentuh, jadi ketikan di satu kolom tidak menimpa kolom lain dengan nilai lama.
  const updOverhead = (o: Overhead, patch: Partial<Overhead>) => write(() => db.overheads.update(o.id, { ...patch, isSample: undefined }));
  const updChannel = (c: Channel, patch: Partial<Channel>) => write(() => db.channels.update(c.id, patch));
  const addOverhead = () => { const id = newId(); setNewOverheadId(id); write(() => db.overheads.add({ id, name: '', monthlyRp: 0, createdAt: Date.now() })); };
  const addChannel = () => {
    const id = newId(); setNewChannelId(id);
    const order = Math.max(0, ...data.channels.map((c) => c.order)) + 1;
    write(() => db.channels.add({ id, name: `Channel baru ${data.channels.length + 1}`, feeBp: 0, voucherBp: 0, discountBp: 0, serviceFeeRp: 0, shippingSubsidyRp: 0, enabled: true, order }));
  };

  return (
    <Screen title="Pengaturan" onBack={() => back('produk')}>
      <FormErrorsProvider value={errors.ctx}>
        <div className="stack-lg">
          <section className="card stack">
            <h2 className="section-title">🏪 Usaha</h2>
            <TextField label="Nama usaha (opsional)" value={s.businessName} onChange={(businessName) => set({ businessName })} maxLength={60} placeholder="mis. Dapur Mama Rina" hint="Muncul di teks WhatsApp dan kartu HPP." />
          </section>

          <section className="card stack">
            <h2 className="section-title">🏠 Overhead bulanan</h2>
            <p className="small muted">Biaya tetap tiap bulan (sewa, listrik, internet, penyusutan alat). Dibebankan ke setiap unit produk.</p>
            {data.overheads.map((o) => (
              <OverheadRow key={o.id} o={o} isNew={o.id === newOverheadId} onChange={(patch) => updOverhead(o, patch)} onDelete={() => write(() => db.overheads.delete(o.id))} />
            ))}
            <button className="btn btn-soft btn-sm" onClick={addOverhead}><Plus size={18} /> Tambah overhead</button>
            <div className="row between"><b>Total</b><b className="num">{formatRp(data.ctx.overheadTotal)} / bulan</b></div>
            <div className="divider" />
            <span className="field-label">Cara membagi overhead</span>
            <Segmented label="Metode alokasi overhead" value={s.overheadMethod} onChange={(overheadMethod) => set({ overheadMethod })} options={[{ value: 'perUnit', label: 'Rata per unit' }, { value: 'perHour', label: 'Per jam kerja' }]} />
            {s.overheadMethod === 'perUnit' ? (
              <NumberField label="Target produksi per bulan (semua produk)" kind="int" suffix="unit" value={s.monthlyUnits} onChange={(monthlyUnits) => set({ monthlyUnits })} allowEmpty
                hint={s.monthlyUnits > 0 ? `= ${formatRp(Math.round(data.ctx.overheadTotal / s.monthlyUnits))} per unit` : 'Isi supaya overhead terbagi'} />
            ) : (
              <NumberField label="Total jam kerja produksi per bulan" kind="decimal" suffix="jam" value={s.monthlyHours} onChange={(monthlyHours) => set({ monthlyHours })} allowEmpty
                hint={s.monthlyHours > 0 ? `= ${formatRp(Math.round(data.ctx.overheadTotal / s.monthlyHours))} per jam kerja. Produk dengan jam kerja lebih lama menanggung lebih banyak.` : 'Isi supaya overhead terbagi'} />
            )}
          </section>

          <section className="card stack">
            <h2 className="section-title">🎯 Batas margin & harga</h2>
            <div className="grid-2">
              <NumberField label="Margin dianggap tipis di bawah" kind="percent" suffix="%" value={s.thinBelowBp} onChange={(thinBelowBp) => set({ thinBelowBp })} maxPercent={99} />
              <NumberField label="Batas minimum (alert)" kind="percent" suffix="%" value={s.minMarginBp} onChange={(minMarginBp) => set({ minMarginBp })} maxPercent={99} />
            </div>
            <div className="grid-2">
              <NumberField label="Target margin default" kind="percent" suffix="%" value={s.defaultMarginBp} onChange={(defaultMarginBp) => set({ defaultMarginBp })} maxPercent={95} />
              <SelectField<RoundingMode> label="Pembulatan default" value={s.defaultRounding} onChange={(defaultRounding) => set({ defaultRounding })} options={(Object.keys(ROUNDING_LABEL) as RoundingMode[]).map((k) => ({ value: k, label: ROUNDING_LABEL[k] }))} />
            </div>
          </section>

          <section className="card stack">
            <h2 className="section-title">🛒 Channel jual</h2>
            <Notice kind="warn">Fee marketplace sering berubah dan beda per kategori/program. Angka bawaan hanya contoh, cek di aplikasi seller kamu.</Notice>
            {data.channels.map((c) => (
              <ChannelRow key={c.id} c={c} isNew={c.id === newChannelId} onChange={(patch) => updChannel(c, patch)}
                onDelete={async () => { if (await confirm({ title: 'Hapus channel?', message: c.name, danger: true, confirmLabel: 'Hapus' })) write(() => db.channels.delete(c.id)); }} />
            ))}
            <button className="btn btn-soft btn-sm" onClick={addChannel}><Plus size={18} /> Tambah channel</button>
          </section>

          <section className="card stack">
            <h2 className="section-title">🧾 Pajak (opsional)</h2>
            <Toggle label="PPh final UMKM" hint="Dipotong dari omzet, ikut diperhitungkan di harga channel." checked={s.pphEnabled} onChange={(pphEnabled) => set({ pphEnabled })} />
            {s.pphEnabled && <NumberField label="Tarif PPh" kind="percent" suffix="%" value={s.pphBp} onChange={(pphBp) => set({ pphBp })} maxPercent={30} />}
            <Toggle label="PPN (kalau sudah PKP)" hint="Ditambahkan di atas harga jual (dibayar pembeli)." checked={s.ppnEnabled} onChange={(ppnEnabled) => set({ ppnEnabled })} />
            {s.ppnEnabled && <NumberField label="Tarif PPN" kind="percent" suffix="%" value={s.ppnBp} onChange={(ppnBp) => set({ ppnBp })} maxPercent={30} />}
            <p className="tiny muted">Ini alat bantu hitung, bukan nasihat pajak. Cek aturan terbaru ke DJP atau konsultan pajak.</p>
          </section>

          <section className="card stack">
            <h2 className="section-title">🧩 Jenis produksi</h2>
            {data.types.map((t) => (
              <button key={t.id} className="list-item" onClick={() => openType(t)}>
                <TypeIcon icon={t.icon} color={t.color} />
                <div className="grow"><div className="bold">{t.name}</div><div className="tiny muted">{t.description}</div></div>
                <Pencil size={16} className="muted" />
              </button>
            ))}
            <button className="btn btn-soft btn-sm" onClick={() => openType('new')}><Plus size={18} /> Tambah jenis produksi</button>
          </section>

          <section className="card stack">
            <h2 className="section-title">🧹 Data contoh</h2>
            <p className="small muted">{sampleCount ? `Ada ${sampleCount} data contoh (produk, bahan, overhead). Data contoh yang sudah kamu edit tidak ikut terhapus.` : 'Tidak ada data contoh.'}</p>
            <button className="btn btn-danger" disabled={!sampleCount} onClick={async () => {
              if (!(await confirm({ title: 'Hapus semua data contoh?', message: 'Produk, bahan, dan overhead bertanda contoh akan dihapus.', confirmLabel: 'Hapus contoh', danger: true }))) return;
              const r = await deleteSampleData();
              toast(`${r.products} produk & ${r.materials} bahan contoh dihapus`);
            }}><Trash2 size={18} /> Hapus data contoh</button>
          </section>
        </div>
      </FormErrorsProvider>
      {editType && <TypeEditor key={typeKey} data={data} type={editType === 'new' ? undefined : editType} onClose={() => setEditType(null)} />}
    </Screen>
  );
}

const SECTION_LABEL: Record<SectionKey, string> = { bahan: 'Bahan / BOM', tenaga: 'Tenaga kerja', mesin: 'Jam mesin', kemasan: 'Kemasan', biayaLain: 'Biaya lain', setup: 'Biaya setup per order' };

function TypeEditor({ data, type, onClose }: { data: AppData; type?: ProductionType; onClose: () => void }) {
  const [t, setT] = useState<ProductionType>(type ?? { id: '', name: '', icon: 'box', color: TYPE_COLORS[data.types.length % TYPE_COLORS.length], description: '', sections: ['bahan', 'tenaga', 'kemasan', 'biayaLain'], defaultLaborMode: 'hourly', unitLabel: 'pcs', builtin: false, order: data.types.length + 1 });
  const errors = useFormErrors();
  const confirm = useConfirm();
  const used = type ? data.products.filter((p) => p.typeId === type.id).length : 0;
  const toggle = (k: SectionKey) => setT({ ...t, sections: t.sections.includes(k) ? t.sections.filter((x) => x !== k) : [...t.sections, k] });
  const save = useSaveAction();
  const reason = t.name.trim() === '' ? 'Isi nama jenis produksi dulu.' : t.sections.length === 0 ? 'Pilih minimal satu komponen biaya.' : errors.count > 0 ? 'Perbaiki kolom yang bertanda merah.' : null;
  return (
    <Dialog title={type ? 'Edit jenis produksi' : 'Jenis produksi baru'} onClose={onClose}>
      <FormErrorsProvider value={errors.ctx}>
        <div className="stack">
          <TextField label="Nama" value={t.name} onChange={(name) => setT({ ...t, name })} required maxLength={60} placeholder="mis. Kosmetik / Skincare" />
          <TextField label="Keterangan" value={t.description} onChange={(description) => setT({ ...t, description })} maxLength={200} />
          <div className="field">
            <span className="field-label">Ikon & warna</span>
            <div className="row-wrap">
              {Object.keys(TYPE_ICONS).map((k) => (
                <button key={k} type="button" className="icon-btn" aria-pressed={t.icon === k} aria-label={TYPE_ICONS[k].label} onClick={() => setT({ ...t, icon: k })} style={t.icon === k ? { borderColor: t.color, borderWidth: 2 } : undefined}>
                  <TypeIcon icon={k} color={t.color} size={30} />
                </button>
              ))}
            </div>
            <div className="row-wrap">
              {TYPE_COLORS.map((c) => <button key={c} type="button" aria-label={`Warna ${c}`} aria-pressed={t.color === c} onClick={() => setT({ ...t, color: c })} style={{ width: 34, height: 34, borderRadius: 10, background: c, border: t.color === c ? '3px solid var(--text)' : '0' }} />)}
            </div>
          </div>
          <div className="field">
            <span className="field-label">Komponen biaya di form</span>
            {(Object.keys(SECTION_LABEL) as SectionKey[]).map((k) => (
              <label key={k} className="row" style={{ minHeight: 40 }}><input type="checkbox" checked={t.sections.includes(k)} onChange={() => toggle(k)} style={{ width: 22, height: 22, accentColor: 'var(--primary)' }} />{SECTION_LABEL[k]}</label>
            ))}
          </div>
          <div className="grid-2">
            <SelectField label="Tenaga kerja default" value={t.defaultLaborMode} onChange={(defaultLaborMode) => setT({ ...t, defaultLaborMode })} options={[{ value: 'hourly', label: 'Jam × tarif' }, { value: 'perUnit', label: 'Upah per unit' }]} />
            <TextField label="Nama satuan hasil" value={t.unitLabel} onChange={(unitLabel) => setT({ ...t, unitLabel })} maxLength={20} placeholder="pcs / porsi / job" />
          </div>
          <div className="grid-2 mt" style={{ alignItems: 'start' }}>
            {type && !type.builtin ? (
              <button className="btn btn-danger" disabled={used > 0 || save.saving} onClick={async () => { if (await confirm({ title: 'Hapus jenis produksi?', message: t.name, danger: true, confirmLabel: 'Hapus' })) await save.run(async () => { await db.productionTypes.delete(type.id); onClose(); }); }}>{used ? `Dipakai ${used}` : 'Hapus'}</button>
            ) : <button className="btn btn-ghost" onClick={onClose} disabled={save.saving}>Batal</button>}
            <SaveButton onClick={() => { if (!reason) void save.run(async () => { await db.productionTypes.put({ ...t, name: t.name.trim(), id: t.id || newId() }); onClose(); }); }} saving={save.saving} disabledReason={reason} error={save.error} />
          </div>
        </div>
      </FormErrorsProvider>
    </Dialog>
  );
}

/** Baris overhead: isi kolom disimpan di state lokal, jadi ketikan tidak menunggu IndexedDB (tidak ada huruf hilang). */
function OverheadRow({ o, isNew, onChange, onDelete }: { o: Overhead; isNew: boolean; onChange: (p: Partial<Overhead>) => void; onDelete: () => void }) {
  const [name, setName] = useState(o.name);
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref} className="row" style={{ alignItems: 'flex-end' }} data-overhead-id={o.id}>
      <div className="grow"><TextField label="Nama" value={name} onChange={(v) => { setName(v); onChange({ name: v }); }} maxLength={80} autoFocus={isNew} placeholder="mis. Sewa tempat" /></div>
      <div style={{ width: '42%' }}><NumberField label="Per bulan" prefix="Rp" value={o.monthlyRp} onChange={(monthlyRp) => onChange({ monthlyRp })} allowEmpty /></div>
      <button className="icon-btn" onClick={onDelete} aria-label={`Hapus ${name || 'overhead'}`} style={{ marginBottom: 3 }}><Trash2 size={18} /></button>
    </div>
  );
}

/** Channel: yang baru ditambahkan langsung terbuka dan kolom namanya difokus. */
function ChannelRow({ c, isNew, onChange, onDelete }: { c: Channel; isNew: boolean; onChange: (p: Partial<Channel>) => void; onDelete: () => void }) {
  const [name, setName] = useState(c.name);
  return (
    <details className="card flat" open={isNew || undefined} data-channel-id={c.id}>
      <summary className="row between" style={{ cursor: 'pointer', minHeight: 44 }}>
        <b>{name || 'Channel tanpa nama'}</b>
        <span className="small muted">{c.enabled ? `fee ${(c.feeBp / 100).toLocaleString('id-ID')}%` : 'nonaktif'}</span>
      </summary>
      <div className="stack mt">
        <Toggle label="Aktif" checked={c.enabled} onChange={(enabled) => onChange({ enabled })} />
        <TextField label="Nama channel" value={name} onChange={(v) => { setName(v); onChange({ name: v }); }} maxLength={60} autoFocus={isNew} />
        <div className="grid-3">
          <NumberField label="Fee/komisi" kind="percent" suffix="%" value={c.feeBp} onChange={(feeBp) => onChange({ feeBp })} allowEmpty />
          <NumberField label="Voucher/promo" kind="percent" suffix="%" value={c.voucherBp} onChange={(voucherBp) => onChange({ voucherBp })} allowEmpty />
          <NumberField label="Diskon" kind="percent" suffix="%" value={c.discountBp} onChange={(discountBp) => onChange({ discountBp })} allowEmpty />
        </div>
        <div className="grid-2">
          <NumberField label="Biaya layanan / order" prefix="Rp" value={c.serviceFeeRp} onChange={(serviceFeeRp) => onChange({ serviceFeeRp })} allowEmpty />
          <NumberField label="Ongkir ditanggung / order" prefix="Rp" value={c.shippingSubsidyRp} onChange={(shippingSubsidyRp) => onChange({ shippingSubsidyRp })} allowEmpty />
        </div>
        <button className="btn btn-danger btn-sm" onClick={onDelete}><Trash2 size={16} /> Hapus channel</button>
      </div>
    </details>
  );
}
