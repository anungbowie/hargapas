import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import type { AppData } from '../../hooks/data';
import type { Material, Product, ProductionType, RecipeLine, SectionKey } from '../../data/types';
import { computeProduct } from '../../data/compute';
import { saveMaterial, saveProduct } from '../../data/repo';
import { formatBp, formatRp } from '../../domain/format';
import { materialLineCost } from '../../domain/hpp';
import { compareCompetitor } from '../../domain/pricing';
import { ROUNDING_LABEL, type RoundingMode } from '../../domain/rounding';
import { DEFAULT_TIERS } from '../../domain/tiers';
import { compatibleUnits, UNIT_LABEL, UNITS, type Unit } from '../../domain/units';
import { Dialog, FormErrorsProvider, Notice, NumberField, Screen, Segmented, SelectField, SaveButton, StatusBadge, TextField, Toggle, useConfirm, useFormErrors, useSaveAction, useToast } from '../../ui/kit';
import { TypeIcon } from '../../ui/icons';
import { back, go } from '../../hooks/route';

type StepKey = 'info' | 'bahan' | 'tenaga' | 'biaya' | 'harga';
const STEP_LABEL: Record<StepKey, string> = { info: 'Info', bahan: 'Bahan', tenaga: 'Tenaga kerja', biaya: 'Kemasan & lain', harga: 'Harga' };

/** Label khusus per jenis produksi bawaan. */
const LABELS: Record<string, { perUnit: string; bahan: string; other: string }> = {
  makanan: { perUnit: 'Upah per porsi', bahan: 'Resep (bahan per 1 batch adonan)', other: 'Gas, listrik, dll.' },
  garmen: { perUnit: 'Ongkos jahit per pcs', bahan: 'Kain & aksesoris', other: 'Finishing, lipat, dll.' },
  kerajinan: { perUnit: 'Upah per unit', bahan: 'Bahan', other: 'Biaya lain' },
  percetakan: { perUnit: 'Ongkos cetak per pcs', bahan: 'Bahan cetak', other: 'Biaya lain' },
  manufaktur: { perUnit: 'Upah langsung per unit', bahan: 'BOM (daftar komponen)', other: 'Biaya lain' },
  jasa: { perUnit: 'Tarif tenaga per job', bahan: 'Alat & bahan habis pakai', other: 'Transport, parkir, dll.' },
};
const label = (typeId: string) => LABELS[typeId] ?? { perUnit: 'Upah per unit', bahan: 'Bahan', other: 'Biaya lain' };

function stepsFor(t: ProductionType | undefined): StepKey[] {
  const s = new Set<SectionKey>(t?.sections ?? ['bahan', 'tenaga', 'kemasan', 'biayaLain']);
  const steps: StepKey[] = ['info'];
  if (s.has('bahan')) steps.push('bahan');
  if (s.has('tenaga') || s.has('mesin')) steps.push('tenaga');
  if (s.has('kemasan') || s.has('biayaLain') || s.has('setup')) steps.push('biaya');
  steps.push('harga');
  return steps;
}

export function newProductDraft(data: AppData, typeId?: string): Product {
  const t = data.types.find((x) => x.id === typeId) ?? data.types[0];
  const now = Date.now();
  return {
    id: '', name: '', typeId: t?.id ?? 'makanan', batchYield: 1, recipe: [],
    labor: t?.defaultLaborMode === 'perUnit' ? { mode: 'perUnit', perUnitRp: 0 } : { mode: 'hourly', hoursPerBatch: 0, ratePerHour: 0 },
    packagingPerUnit: 0, otherCosts: [], pricing: { method: 'margin', value: data.settings.defaultMarginBp },
    rounding: data.settings.defaultRounding, tiers: { ...DEFAULT_TIERS }, notes: '', createdAt: now, updatedAt: now,
  };
}

export function ProductForm({ data, product }: { data: AppData; product?: Product }) {
  const [draft, setDraft] = useState<Product>(() => product ? structuredClone(product) : newProductDraft(data));
  const [dirty, setDirty] = useState(false);
  const type = data.typeMap.get(draft.typeId);
  const steps = stepsFor(type);
  const [stepIdx, setStepIdx] = useState(0);
  const step = steps[Math.min(stepIdx, steps.length - 1)];
  const errors = useFormErrors();
  const confirm = useConfirm();
  const toast = useToast();
  const saveAct = useSaveAction();
  const saving = saveAct.saving;
  const sections = new Set(type?.sections ?? []);

  // Patch boleh berupa fungsi dari draft terbaru, supaya pembaruan setelah await tidak memakai draft lama.
  const set: SetFn = (patch) => { setDraft((d) => ({ ...d, ...(typeof patch === 'function' ? patch(d) : patch) })); setDirty(true); };
  const calc = useMemo(() => computeProduct(draft, data.ctx), [draft, data.ctx]);
  const canSave = draft.name.trim() !== '' && draft.batchYield > 0 && errors.count === 0 && !saving;

  const onBack = async () => {
    if (dirty && !(await confirm({ title: 'Keluar tanpa simpan?', message: 'Perubahan yang belum disimpan akan hilang.', confirmLabel: 'Keluar', danger: true }))) return;
    back(product ? `produk/${product.id}` : 'produk');
  };

  const saveBlocker = draft.name.trim() === '' ? 'Isi nama produk dulu (langkah 1 Info).'
    : !(draft.batchYield > 0) ? 'Isi hasil per batch minimal 1.'
    : errors.count > 0 ? 'Ada kolom yang salah. Perbaiki yang bertanda merah.' : null;
  const onSave = () => {
    if (!canSave) return;
    return saveAct.run(async () => {
      const { id, createdAt, updatedAt: _u, ...rest } = draft;
      void _u;
      const nid = await saveProduct({ ...rest, name: rest.name.trim(), id: id || undefined, createdAt });
      toast(product ? 'Produk diperbarui' : 'Produk tersimpan 🎉');
      go(`produk/${nid}`, { replace: true });
    });
  };

  return (
    <Screen title={product ? 'Edit produk' : 'Tambah produk'} onBack={onBack} bodyClass="has-sticky">
      <FormErrorsProvider value={errors.ctx}>
        <nav className="steps" aria-label="Langkah">
          {steps.map((s, i) => (
            <button key={s} className={`step ${i < stepIdx ? 'done' : ''}`} aria-current={s === step ? 'step' : undefined} onClick={() => setStepIdx(i)}>
              <span className="n">{i + 1}</span>{STEP_LABEL[s]}
            </button>
          ))}
        </nav>

        <div className="stack-lg">
          {step === 'info' && <InfoStep data={data} draft={draft} set={set} />}
          {step === 'bahan' && <BahanStep data={data} draft={draft} set={set} />}
          {step === 'tenaga' && (
            <div className="stack">
              <h2 className="section-title">Tenaga kerja</h2>
              {(sections.has('tenaga') || !sections.has('mesin')) && (
                <>
                  <Segmented label="Cara hitung tenaga kerja" value={draft.labor.mode} onChange={(m) => set({ labor: m === 'perUnit' ? { mode: 'perUnit', perUnitRp: draft.labor.mode === 'perUnit' ? draft.labor.perUnitRp : 0 } : { mode: 'hourly', hoursPerBatch: draft.labor.mode === 'hourly' ? draft.labor.hoursPerBatch : 0, ratePerHour: draft.labor.mode === 'hourly' ? draft.labor.ratePerHour : 0 } })}
                    options={[{ value: 'hourly', label: 'Jam × tarif' }, { value: 'perUnit', label: 'Upah per unit' }]} />
                  {draft.labor.mode === 'perUnit' ? (
                    <NumberField label={label(draft.typeId).perUnit} prefix="Rp" value={draft.labor.perUnitRp} onChange={(v) => set({ labor: { mode: 'perUnit', perUnitRp: v } })} allowEmpty />
                  ) : (
                    <div className="grid-2">
                      <NumberField label="Jam kerja per batch" kind="decimal" suffix="jam" value={draft.labor.hoursPerBatch} hint={draft.batchYield > 1 ? `untuk ${draft.batchYield} ${type?.unitLabel ?? 'unit'}` : '0,5 = 30 menit'}
                        onChange={(v) => draft.labor.mode === 'hourly' && set({ labor: { ...draft.labor, hoursPerBatch: v } })} allowEmpty />
                      <NumberField label="Tarif per jam" prefix="Rp" value={draft.labor.ratePerHour} onChange={(v) => draft.labor.mode === 'hourly' && set({ labor: { ...draft.labor, ratePerHour: v } })} allowEmpty />
                    </div>
                  )}
                </>
              )}
              {sections.has('mesin') && (
                <div className="card flat stack">
                  <div className="card-title">Jam mesin</div>
                  <div className="grid-2">
                    <NumberField label="Jam mesin per batch" kind="decimal" suffix="jam" value={draft.machine?.hoursPerBatch ?? 0} onChange={(v) => set({ machine: { ratePerHour: draft.machine?.ratePerHour ?? 0, hoursPerBatch: v } })} allowEmpty />
                    <NumberField label="Tarif mesin per jam" prefix="Rp" value={draft.machine?.ratePerHour ?? 0} onChange={(v) => set({ machine: { hoursPerBatch: draft.machine?.hoursPerBatch ?? 0, ratePerHour: v } })} allowEmpty hint="listrik + penyusutan mesin" />
                  </div>
                </div>
              )}
              <OverheadInfo data={data} hoursPerUnit={calc.hpp.hoursPerUnit} overhead={calc.hpp.overhead} />
            </div>
          )}
          {step === 'biaya' && (
            <div className="stack">
              <h2 className="section-title">Kemasan & biaya lain</h2>
              {sections.has('kemasan') && <NumberField label="Kemasan per unit" prefix="Rp" value={draft.packagingPerUnit} onChange={(v) => set({ packagingPerUnit: v })} allowEmpty hint="box, plastik, stiker, label" />}
              {sections.has('setup') && (
                <div className="card flat stack">
                  <div className="card-title">Biaya setup</div>
                  <p className="small muted">Mis. bikin screen sablon / plat cetak. Dibagi rata ke jumlah pcs per order.</p>
                  <div className="grid-2">
                    <NumberField label="Biaya setup" prefix="Rp" value={draft.setup?.cost ?? 0} onChange={(v) => set({ setup: { orderQty: draft.setup?.orderQty ?? 1, cost: v } })} allowEmpty />
                    <NumberField label="Jumlah per order" kind="int" suffix="pcs" value={draft.setup?.orderQty ?? 1} onChange={(v) => set({ setup: { cost: draft.setup?.cost ?? 0, orderQty: v } })} min={1} />
                  </div>
                  {draft.setup && draft.setup.cost > 0 && <div className="small muted">= {formatRp(calc.hpp.setup)} per pcs</div>}
                </div>
              )}
              {(sections.has('biayaLain') || sections.size === 0) && <OtherCosts draft={draft} set={set} title={label(draft.typeId).other} unitLabel={type?.unitLabel ?? 'unit'} />}
            </div>
          )}
          {step === 'harga' && <HargaStep data={data} draft={draft} set={set} calc={calc} />}

          {calc.errors.map((e) => <Notice key={e} kind="error">{e}</Notice>)}
          {calc.warnings.map((w) => <Notice key={w} kind="warn">{w}</Notice>)}
          {calc.priceError && <Notice kind="error">{calc.priceError}</Notice>}
        </div>
      </FormErrorsProvider>

      <div className="sticky-bar">
        <div className="sticky-wide">
          <div className="sticky-stats" aria-live="polite">
            <div className="sb-stat">
              <div className="sb-label">HPP / unit</div>
              <div className="sb-value">{formatRp(calc.hpp.hpp)}</div>
            </div>
            <div className="sb-stat grow">
              <div className="sb-label">Harga jual</div>
              <div className="sb-value big">{calc.price === null ? '–' : formatRp(calc.price)}</div>
            </div>
            <div className="sb-stat right">
              <div className="sb-label">{calc.marginBp === null ? 'Margin' : formatBp(calc.marginBp)}</div>
              <StatusBadge status={calc.status} />
            </div>
          </div>
          <div className="sticky-actions">
            {stepIdx > 0 && <button className="icon-btn" style={{ height: 46 }} onClick={() => setStepIdx(stepIdx - 1)} aria-label="Langkah sebelumnya"><ChevronLeft /></button>}
            {product && stepIdx < steps.length - 1 && <button className="btn btn-ghost btn-sm" onClick={onSave} disabled={!canSave} aria-busy={saving || undefined}>{saving ? 'Menyimpan…' : 'Simpan'}</button>}
            {stepIdx < steps.length - 1 ? (
              <button className="btn btn-primary btn-sm" onClick={() => setStepIdx(stepIdx + 1)} disabled={step === 'info' && draft.name.trim() === ''}>Lanjut: {STEP_LABEL[steps[stepIdx + 1]]} <ChevronRight size={18} /></button>
            ) : (
              <button className="btn btn-lime btn-sm" onClick={onSave} disabled={!canSave} aria-busy={saving || undefined} aria-describedby="sb-save-msg" data-state={saving ? 'saving' : saveBlocker ? 'invalid' : 'ready'}>
                {saving ? <><Loader2 size={18} className="spin" aria-hidden /> Menyimpan…</> : <><Save size={18} /> Simpan produk</>}
              </button>
            )}
          </div>
          {(saveAct.error || (saveBlocker && (stepIdx === steps.length - 1 || product))) && (
            <div id="sb-save-msg" className={`save-msg ${saveAct.error ? 'error' : ''}`} role={saveAct.error ? 'alert' : undefined} style={{ maxWidth: 760, margin: '6px auto 0' }}>{saveAct.error ?? saveBlocker}</div>
          )}
        </div>
      </div>
    </Screen>
  );
}

type SetFn = (p: Partial<Product> | ((d: Product) => Partial<Product>)) => void;

function InfoStep({ data, draft, set }: { data: AppData; draft: Product; set: SetFn }) {
  const type = data.typeMap.get(draft.typeId);
  return (
    <div className="stack">
      <TextField label="Nama produk" value={draft.name} onChange={(name) => set({ name })} placeholder="mis. Brownies cokelat" required autoFocus={!draft.id} />
      <div className="field">
        <span className="field-label">Jenis produksi</span>
        <div className="grid-2">
          {data.types.map((t) => (
            <button key={t.id} type="button" className="list-item" aria-pressed={t.id === draft.typeId}
              style={t.id === draft.typeId ? { borderColor: t.color, boxShadow: `0 0 0 3px ${t.color}33` } : undefined}
              onClick={() => {
                if (t.id === draft.typeId) return;
                const laborEmpty = draft.labor.mode === 'perUnit' ? draft.labor.perUnitRp === 0 : draft.labor.hoursPerBatch === 0 && draft.labor.ratePerHour === 0;
                set({ typeId: t.id, ...(laborEmpty ? { labor: t.defaultLaborMode === 'perUnit' ? { mode: 'perUnit', perUnitRp: 0 } : { mode: 'hourly', hoursPerBatch: 0, ratePerHour: 0 } } : {}) });
              }}>
              <TypeIcon icon={t.icon} color={t.color} size={34} />
              <span className="small bold" style={{ lineHeight: 1.2 }}>{t.name}</span>
            </button>
          ))}
        </div>
        {type && <span className="field-hint">{type.description}</span>}
      </div>
      <NumberField label="Hasil per batch" kind="decimal" suffix={type?.unitLabel ?? 'unit'} value={draft.batchYield} min={0.0001} onChange={(batchYield) => set({ batchYield })}
        hint={`Sekali produksi jadi berapa ${type?.unitLabel ?? 'unit'}? Mis. 1 adonan = 20 potong. Kalau dihitung per pcs, isi 1.`} />
    </div>
  );
}

function BahanStep({ data, draft, set }: { data: AppData; draft: Product; set: SetFn }) {
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  // Bahan yang baru dibuat lewat sheet, dipakai sampai data.materials ikut diperbarui.
  const [created, setCreated] = useState<Map<string, Material>>(() => new Map());
  const matMap = data.ctx.materials;
  const findMat = (id: string) => matMap.get(id) ?? created.get(id);
  const update = (i: number, patch: Partial<RecipeLine>) => set((d) => ({ recipe: d.recipe.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const remove = (i: number) => set((d) => ({ recipe: d.recipe.filter((_, j) => j !== i) }));
  // Menerima objek bahan langsung: bahan yang baru disimpan belum ada di data.materials
  // (useLiveQuery memperbarui sesudahnya), jadi jangan dicari lewat matMap.
  const addLine = (m: Material) => {
    const qtyUnit: Unit = m.unit === 'kg' ? 'gr' : m.unit === 'liter' ? 'ml' : m.unit;
    set((d) => (d.recipe.some((r) => r.materialId === m.id) ? {} : { recipe: [...d.recipe, { materialId: m.id, qty: 0, qtyUnit, wasteBp: 0 }] }));
  };
  const [sheetKey, setSheetKey] = useState(0);
  const openSheet = () => { setSheetKey((k) => k + 1); setAdding(true); };
  const unused = data.materials.filter((m) => !draft.recipe.some((r) => r.materialId === m.id));

  return (
    <div className="stack">
      <h2 className="section-title">{label(draft.typeId).bahan}</h2>
      {draft.batchYield > 1 && <Notice kind="info">Isi jumlah untuk <b>1 batch</b> (jadi {draft.batchYield} unit). App membagi otomatis.</Notice>}
      {draft.recipe.length === 0 && <p className="muted small">Belum ada bahan. Pilih dari daftar bahan atau buat bahan baru.</p>}
      {draft.recipe.map((r, i) => {
        const m = findMat(r.materialId);
        if (!m) return <Notice key={i} kind="error">Bahan sudah dihapus. <button className="btn btn-sm btn-danger" onClick={() => remove(i)}>Hapus baris</button></Notice>;
        const cost = materialLineCost({ name: m.name, pricePerUnit: m.pricePerUnit, priceUnit: m.unit, qty: r.qty, qtyUnit: r.qtyUnit, wasteBp: r.wasteBp });
        return (
          <div key={`${r.materialId}-${i}`} className="card flat stack">
            <div className="row between">
              <div className="grow">
                <div className="bold" style={{ overflowWrap: 'anywhere' }}>{m.name}</div>
                <div className="tiny muted">{formatRp(m.pricePerUnit)} / {UNIT_LABEL[m.unit]}</div>
              </div>
              <button className="icon-btn" onClick={() => remove(i)} aria-label={`Hapus ${m.name}`}><Trash2 size={18} /></button>
            </div>
            <div className="grid-3">
              <NumberField label="Jumlah pakai" kind="decimal" value={r.qty} onChange={(qty) => update(i, { qty })} allowEmpty />
              <SelectField label="Satuan" value={r.qtyUnit} onChange={(qtyUnit) => update(i, { qtyUnit })} options={compatibleUnits(m.unit).map((u) => ({ value: u, label: UNIT_LABEL[u] }))} />
              <NumberField label="Susut" kind="percent" suffix="%" value={r.wasteBp} onChange={(wasteBp) => update(i, { wasteBp })} allowEmpty maxPercent={500} />
            </div>
            <div className="small muted right">Biaya per batch: <b className="num" style={{ color: 'var(--text)' }}>{cost ? formatRp(Math.round(cost.toNumber())) : '–'}</b></div>
          </div>
        );
      })}
      <div className="grid-2">
        <div className="input-wrap">
          <select aria-label="Tambah bahan dari daftar" value="" onChange={(e) => { const m = matMap.get(e.target.value); if (m) addLine(m); }}>
            <option value="">+ Pilih bahan…</option>
            {unused.map((m) => <option key={m.id} value={m.id}>{m.name} ({formatRp(m.pricePerUnit)}/{UNIT_LABEL[m.unit]})</option>)}
          </select>
        </div>
        <button className="btn btn-soft" onClick={openSheet}><Plus size={18} /> Bahan baru</button>
      </div>
      {/* key baru setiap dibuka: sheet selalu mulai dari state bersih (isi, flag menyimpan, error). */}
      {adding && <QuickMaterial key={sheetKey} onClose={() => setAdding(false)} onCreated={(m) => { setCreated((c) => new Map(c).set(m.id, m)); setAdding(false); addLine(m); toast(`"${m.name}" ditambahkan ke resep`); }} />}
    </div>
  );
}

export function QuickMaterial({ onClose, onCreated }: { onClose: () => void; onCreated: (m: Material) => void }) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState<Unit>('kg');
  const [price, setPrice] = useState(0);
  const errors = useFormErrors();
  const save = useSaveAction();
  const reason = name.trim() === '' ? 'Isi nama bahan dulu.' : errors.count > 0 ? 'Perbaiki kolom yang bertanda merah.' : null;
  const onSave = () => {
    if (reason) return;
    void save.run(async () => {
      const { material } = await saveMaterial({ name: name.trim(), unit, pricePerUnit: price });
      onCreated(material);
    });
  };
  return (
    <Dialog title="Bahan baru" onClose={() => { if (!save.saving) onClose(); }}>
      <FormErrorsProvider value={errors.ctx}>
        <div className="stack">
          <TextField label="Nama bahan" value={name} onChange={setName} required autoFocus placeholder="mis. Gula aren" />
          <div className="grid-2">
            <SelectField label="Satuan beli" value={unit} onChange={setUnit} options={UNITS.map((u) => ({ value: u, label: UNIT_LABEL[u] }))} />
            <NumberField label={`Harga per ${UNIT_LABEL[unit]}`} prefix="Rp" value={price} onChange={setPrice} />
          </div>
          <div className="grid-2 mt" style={{ alignItems: 'start' }}>
            <button className="btn btn-ghost" onClick={onClose} disabled={save.saving}>Batal</button>
            <SaveButton onClick={onSave} saving={save.saving} disabledReason={reason} error={save.error} />
          </div>
        </div>
      </FormErrorsProvider>
    </Dialog>
  );
}

function OtherCosts({ draft, set, title, unitLabel }: { draft: Product; set: SetFn; title: string; unitLabel: string }) {
  const upd = (i: number, patch: Partial<Product['otherCosts'][number]>) => set({ otherCosts: draft.otherCosts.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  return (
    <div className="card flat stack">
      <div className="card-title">{title}</div>
      {draft.otherCosts.map((c, i) => (
        <div key={i} className="stack" style={{ paddingBottom: 10, borderBottom: '1px dashed var(--line)' }}>
          <div className="row">
            <div className="grow"><TextField label="Nama biaya" value={c.label} onChange={(l) => upd(i, { label: l })} placeholder="mis. Gas" maxLength={80} /></div>
            <button className="icon-btn" style={{ marginTop: 26 }} onClick={() => set({ otherCosts: draft.otherCosts.filter((_, j) => j !== i) })} aria-label="Hapus biaya"><Trash2 size={18} /></button>
          </div>
          <div className="grid-2">
            <NumberField label="Jumlah" prefix="Rp" value={c.amount} onChange={(amount) => upd(i, { amount })} allowEmpty />
            <SelectField label="Dihitung per" value={c.per} onChange={(per) => upd(i, { per })} options={[{ value: 'unit', label: `per ${unitLabel}` }, { value: 'batch', label: 'per batch' }]} />
          </div>
        </div>
      ))}
      <button className="btn btn-soft btn-sm" onClick={() => set({ otherCosts: [...draft.otherCosts, { label: '', amount: 0, per: 'unit' }] })}><Plus size={18} /> Tambah biaya</button>
    </div>
  );
}

function OverheadInfo({ data, overhead, hoursPerUnit }: { data: AppData; overhead: number; hoursPerUnit: number }) {
  const s = data.settings;
  return (
    <div className="notice info">
      <div>
        Overhead bulanan {formatRp(data.ctx.overheadTotal)} dibebankan <b>{formatRp(overhead)}/unit</b>{' '}
        ({s.overheadMethod === 'perUnit' ? `dibagi rata ${s.monthlyUnits} unit/bulan` : `per jam kerja: ${hoursPerUnit.toLocaleString('id-ID', { maximumFractionDigits: 3 })} jam/unit`}).{' '}
        <button onClick={() => go('pengaturan')} style={{ background: 'none', border: 0, padding: 0, color: 'inherit', textDecoration: 'underline', fontWeight: 800 }}>Ubah</button>
      </div>
    </div>
  );
}

function HargaStep({ data, draft, set, calc }: { data: AppData; draft: Product; set: SetFn; calc: ReturnType<typeof computeProduct> }) {
  const comp = draft.competitorPrice ? compareCompetitor(calc.hpp.hpp, draft.competitorPrice, { thinBelowBp: data.settings.thinBelowBp }) : null;
  const useOwn = draft.currentPrice !== undefined;
  return (
    <div className="stack">
      <h2 className="section-title">Cara menentukan harga</h2>
      <Segmented label="Metode harga" value={draft.pricing.method}
        onChange={(method) => set({ pricing: { method, value: method === 'profit' ? Math.max(1000, Math.round(calc.hpp.hpp * 0.3)) : data.settings.defaultMarginBp } })}
        options={[{ value: 'margin', label: 'Target margin' }, { value: 'markup', label: 'Markup' }, { value: 'profit', label: 'Laba Rp' }]} />
      {draft.pricing.method === 'profit' ? (
        <NumberField label="Laba yang diinginkan per unit" prefix="Rp" value={draft.pricing.value} onChange={(value) => set({ pricing: { method: 'profit', value } })} hint="Harga = HPP + laba" />
      ) : (
        <NumberField key={draft.pricing.method} label={draft.pricing.method === 'margin' ? 'Target margin' : 'Markup'} kind="percent" suffix="%" value={draft.pricing.value}
          maxPercent={draft.pricing.method === 'margin' ? 99 : 1000} onChange={(value) => set({ pricing: { method: draft.pricing.method, value } })}
          hint={draft.pricing.method === 'margin' ? 'Margin = laba ÷ harga jual. Harga = HPP ÷ (1 − margin).' : 'Markup = laba ÷ HPP. Harga = HPP × (1 + markup).'} />
      )}
      <SelectField<RoundingMode> label="Pembulatan harga" value={draft.rounding} onChange={(rounding) => set({ rounding })} options={(Object.keys(ROUNDING_LABEL) as RoundingMode[]).map((k) => ({ value: k, label: ROUNDING_LABEL[k] }))} />
      {calc.rawPrice !== null && calc.recommended !== null && calc.rawPrice !== calc.recommended && (
        <p className="small muted">Harga hitungan {formatRp(calc.rawPrice)} → dibulatkan {formatRp(calc.recommended)}</p>
      )}

      <div className="card flat stack">
        <Toggle label="Pakai harga jual sendiri" hint="Nyalakan kalau harga jualmu sudah ditentukan. App cek masih untung atau tidak." checked={useOwn}
          onChange={(on) => set({ currentPrice: on ? calc.recommended ?? calc.hpp.hpp : undefined })} />
        {useOwn && <NumberField label="Harga jual sekarang" prefix="Rp" value={draft.currentPrice} onChange={(currentPrice) => set({ currentPrice })} />}
        <div className="row between">
          <span className="small muted">Margin di harga ini</span>
          <span className="row"><b className="num">{calc.marginBp === null ? '–' : formatBp(calc.marginBp)}</b><StatusBadge status={calc.status} /></span>
        </div>
        {calc.belowHpp && <Notice kind="error">Harga jual di bawah HPP, setiap penjualan rugi {formatRp(calc.hpp.hpp - (calc.price ?? 0))}.</Notice>}
        {!calc.belowHpp && calc.belowMin && <Notice kind="warn">Margin di bawah batas minimum {formatBp(data.settings.minMarginBp)}.{calc.suggested ? ` Saran harga: ${formatRp(calc.suggested)}.` : ''}</Notice>}
      </div>

      <div className="card flat stack">
        <div className="card-title">Pembanding pasar</div>
        <NumberField label="Harga kompetitor (opsional)" prefix="Rp" value={draft.competitorPrice} allowEmpty onChange={(v) => set({ competitorPrice: v || undefined })} />
        {comp && (
          <div className="row between small">
            <span className="muted">Kalau kamu jual {formatRp(comp.price)}</span>
            <span className="row"><b className="num">{comp.marginBp === null ? '–' : formatBp(comp.marginBp)}</b><StatusBadge status={comp.status} /></span>
          </div>
        )}
      </div>

      <div className="card flat stack">
        <div className="card-title">Tier harga</div>
        <div className="grid-3">
          <NumberField label="Diskon reseller" kind="percent" suffix="%" value={draft.tiers.resellerDiscountBp} onChange={(v) => set({ tiers: { ...draft.tiers, resellerDiscountBp: v } })} allowEmpty />
          <NumberField label="Diskon grosir" kind="percent" suffix="%" value={draft.tiers.grosirDiscountBp} onChange={(v) => set({ tiers: { ...draft.tiers, grosirDiscountBp: v } })} allowEmpty />
          <NumberField label="Min. grosir" kind="int" suffix="pcs" value={draft.tiers.grosirMinQty} min={1} onChange={(v) => set({ tiers: { ...draft.tiers, grosirMinQty: v } })} />
        </div>
      </div>
      <TextField label="Catatan (opsional)" value={draft.notes} onChange={(notes) => set({ notes })} multiline maxLength={1000} />
    </div>
  );
}
