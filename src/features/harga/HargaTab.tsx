import { useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, MessageCircle, RotateCcw } from 'lucide-react';
import type { AppData } from '../../hooks/data';
import { computeChannels, computeProduct, toHppInput } from '../../data/compute';
import { applyWhatIf } from '../../domain/simulate';
import { breakEvenUnits } from '../../domain/breakeven';
import { priceFromMargin, marginOf, statusOf } from '../../domain/pricing';
import { roundPrice } from '../../domain/rounding';
import { formatBp, formatRp } from '../../domain/format';
import { buildReports } from '../../export/report';
import { whatsappText } from '../../export/whatsapp';
import { copyText, shareOrDownload } from '../../export/share';
import { Notice, StatusBadge, useToast } from '../../ui/kit';
import { EmptyIllus } from '../../ui/illustrations';
import { go } from '../../hooks/route';

export function HargaTab({ data }: { data: AppData }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const products = useMemo(() => [...data.products].sort((a, b) => a.name.localeCompare(b.name, 'id')), [data.products]);

  if (!products.length)
    return (
      <div className="empty card"><EmptyIllus /><h2 className="card-title">Belum ada produk</h2><p className="small muted">Tambah produk dulu untuk melihat ringkasan harga.</p>
        <button className="btn btn-primary" onClick={() => go('produk/baru')}>Tambah produk</button></div>
    );

  const run = async (key: string, fn: () => Promise<void>) => { setBusy(key); try { await fn(); } catch { toast('Gagal membuat file'); } finally { setBusy(null); } };
  const onWa = async () => {
    const ok = await copyText(whatsappText(buildReports(data), data.settings.businessName));
    toast(ok ? 'Daftar harga disalin, tempel di WhatsApp' : 'Gagal menyalin');
  };
  const onExcel = () => run('xlsx', async () => {
    const { buildExcel } = await import('../../export/excel');
    const f = await buildExcel(data);
    if ((await shareOrDownload(f, 'Data HargaPas')) === 'downloaded') toast('File Excel diunduh');
  });
  const onPdf = () => run('pdf', async () => {
    const { buildPdf } = await import('../../export/pdf');
    const f = await buildPdf(data);
    if ((await shareOrDownload(f, 'Kartu HPP')) === 'downloaded') toast('PDF diunduh');
  });

  return (
    <div className="stack-lg">
      <section className="stack">
        <div className="row between"><h2 className="section-title">Ringkasan harga</h2><span className="small muted">{products.length} produk</span></div>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabel, geser ke samping untuk melihat semua kolom">
          <table className="tbl">
            <thead><tr><th className="sticky-col">Produk</th><th className="num">HPP</th><th className="num">Eceran</th><th className="num">Margin</th><th>Status</th><th className="num">Reseller</th><th className="num">Grosir</th></tr></thead>
            <tbody>
              {products.map((p) => {
                const c = data.calcs.get(p.id)!;
                const tiers = c.price === null ? [] : buildReports(data, [p.id])[0].tiers;
                const tp = (k: string) => tiers.find((t) => t.tier === k);
                return (
                  <tr key={p.id} onClick={() => go(`produk/${p.id}`)} style={{ cursor: 'pointer' }}>
                    <td className="sticky-col bold">{p.name}</td>
                    <td className="num">{formatRp(c.hpp.hpp)}</td>
                    <td className="num bold" style={{ color: 'var(--primary)' }}>{c.price === null ? '–' : formatRp(c.price)}</td>
                    <td className="num">{c.marginBp === null ? '–' : formatBp(c.marginBp)}</td>
                    <td><StatusBadge status={c.status} /></td>
                    <td className="num" style={{ color: tp('reseller') && !tp('reseller')!.profitable ? 'var(--rugi)' : undefined }}>{tp('reseller') ? formatRp(tp('reseller')!.price) : '–'}</td>
                    <td className="num" style={{ color: tp('grosir') && !tp('grosir')!.profitable ? 'var(--rugi)' : undefined }}>{tp('grosir') ? formatRp(tp('grosir')!.price) : '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="grid-3">
          <button className="btn btn-lime btn-sm" onClick={onWa}><MessageCircle size={18} /> Salin WA</button>
          <button className="btn btn-soft btn-sm" onClick={onExcel} disabled={!!busy}><FileSpreadsheet size={18} /> {busy === 'xlsx' ? 'Membuat…' : 'Excel'}</button>
          <button className="btn btn-soft btn-sm" onClick={onPdf} disabled={!!busy}><FileDown size={18} /> {busy === 'pdf' ? 'Membuat…' : 'PDF HPP'}</button>
        </div>
      </section>

      <WhatIf data={data} products={products} />
      <ChannelCompare data={data} products={products} />
      <BreakEven data={data} products={products} />
    </div>
  );
}

type P = AppData['products'];

function ProductPicker({ products, value, onChange, label }: { products: P; value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="input-wrap">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
      </select>
    </div>
  );
}

function Slider({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt: (v: number) => string }) {
  return (
    <label className="field">
      <span className="row between"><span className="field-label">{label}</span><b className="num" style={{ color: 'var(--primary)' }}>{fmt(value)}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function WhatIf({ data, products }: { data: AppData; products: P }) {
  const [pid, setPid] = useState(products[0].id);
  const p = products.find((x) => x.id === pid) ?? products[0];
  const base = data.calcs.get(p.id)!;
  const defaultMargin = p.pricing.method === 'margin' ? p.pricing.value : (base.marginBp ?? data.settings.defaultMarginBp);
  const [margin, setMargin] = useState<number | null>(null);
  const [mat, setMat] = useState(0);
  const [vol, setVol] = useState(0);
  const m = margin ?? Math.max(0, Math.min(8000, defaultMargin));

  const sim = useMemo(() => {
    const { input } = toHppInput(p, data.ctx);
    const c = computeProduct(p, data.ctx, applyWhatIf(input, { materialChangeBp: mat, volumeChangeBp: vol }));
    const pr = priceFromMargin(c.hpp.hpp, m);
    const newPrice = pr.ok ? roundPrice(pr.value, p.rounding) : null;
    const curPrice = base.price;
    const curMargin = curPrice === null ? null : marginOf(curPrice, c.hpp.hpp);
    return { hpp: c.hpp.hpp, newPrice, newMargin: newPrice === null ? null : marginOf(newPrice, c.hpp.hpp), curPrice, curMargin };
  }, [p, data.ctx, mat, vol, m, base.price]);

  const allSim = useMemo(() => {
    if (mat === 0 && vol === 0) return null;
    return products.map((x) => {
      const { input } = toHppInput(x, data.ctx);
      const c = computeProduct(x, data.ctx, applyWhatIf(input, { materialChangeBp: mat, volumeChangeBp: vol }));
      const price = data.calcs.get(x.id)!.price;
      const mg = price === null ? null : marginOf(price, c.hpp.hpp);
      return { p: x, hpp: c.hpp.hpp, oldHpp: data.calcs.get(x.id)!.hpp.hpp, price, margin: mg, status: statusOf(mg, { thinBelowBp: data.settings.thinBelowBp }) };
    });
  }, [products, data, mat, vol]);

  const reset = () => { setMargin(null); setMat(0); setVol(0); };
  return (
    <section className="card stack">
      <div className="row between"><h2 className="section-title">🧪 Simulasi what-if</h2><button className="icon-btn" onClick={reset} aria-label="Reset simulasi"><RotateCcw size={18} /></button></div>
      <ProductPicker products={products} value={p.id} onChange={(v) => { setPid(v); setMargin(null); }} label="Produk untuk simulasi" />
      <Slider label="Target margin" value={m} min={0} max={8000} step={100} onChange={setMargin} fmt={(v) => formatBp(v)} />
      <Slider label="Harga bahan naik/turun" value={mat} min={-5000} max={10000} step={500} onChange={setMat} fmt={(v) => `${v > 0 ? '+' : ''}${formatBp(v)}`} />
      <Slider label="Volume produksi bulanan" value={vol} min={-5000} max={20000} step={500} onChange={setVol} fmt={(v) => `${v > 0 ? '+' : ''}${formatBp(v)}`} />
      <div className="kv">
        <div className="kv-item"><div className="kv-label">HPP baru</div><div className="kv-value">{formatRp(sim.hpp)}</div><div className="tiny muted">dari {formatRp(base.hpp.hpp)}</div></div>
        <div className="kv-item"><div className="kv-label">Harga saran</div><div className="kv-value" style={{ color: 'var(--primary)' }}>{sim.newPrice === null ? '–' : formatRp(sim.newPrice)}</div><div className="tiny muted">margin {sim.newMargin === null ? '–' : formatBp(sim.newMargin)}</div></div>
        <div className="kv-item"><div className="kv-label">Di harga sekarang</div><div className="kv-value">{sim.curMargin === null ? '–' : formatBp(sim.curMargin)}</div><div className="tiny muted">{sim.curPrice === null ? '' : formatRp(sim.curPrice)}</div></div>
      </div>
      {sim.curMargin !== null && sim.curMargin < data.settings.minMarginBp && <Notice kind="warn">Dengan skenario ini margin di harga sekarang jatuh di bawah {formatBp(data.settings.minMarginBp)}. Pertimbangkan harga {sim.newPrice ? formatRp(sim.newPrice) : 'baru'}.</Notice>}
      {allSim && (
        <details open>
          <summary className="small bold" style={{ cursor: 'pointer' }}>Dampak ke semua produk (di harga sekarang)</summary>
          <div className="table-scroll mt" tabIndex={0} role="region" aria-label="Tabel, geser ke samping untuk melihat semua kolom">
            <table className="tbl">
              <thead><tr><th className="sticky-col">Produk</th><th className="num">HPP lama</th><th className="num">HPP baru</th><th className="num">Margin</th><th>Status</th></tr></thead>
              <tbody>{allSim.map((r) => <tr key={r.p.id}><td className="sticky-col">{r.p.name}</td><td className="num">{formatRp(r.oldHpp)}</td><td className="num bold">{formatRp(r.hpp)}</td><td className="num">{r.margin === null ? '–' : formatBp(r.margin)}</td><td><StatusBadge status={r.status} /></td></tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
      <p className="tiny muted">Simulasi tidak mengubah data. Volume memengaruhi alokasi overhead per unit.</p>
    </section>
  );
}

function ChannelCompare({ data, products }: { data: AppData; products: P }) {
  const [pid, setPid] = useState(products[0].id);
  const p = products.find((x) => x.id === pid) ?? products[0];
  const c = data.calcs.get(p.id)!;
  const rows = computeChannels(p, c, data.channels, data.settings);
  const max = Math.max(1, ...rows.map((r) => r.rounded ?? 0));
  return (
    <section className="card stack">
      <h2 className="section-title">🛒 Perbandingan channel</h2>
      <p className="small muted">Harga yang perlu dipasang di tiap channel supaya margin bersih tetap sesuai target. Untuk harga ke reseller/grosir dari harga eceran, lihat kolom Reseller/Grosir di ringkasan (tier harga).</p>
      <ProductPicker products={products} value={p.id} onChange={setPid} label="Produk untuk perbandingan channel" />
      <div className="stack">
        {rows.map((r) => (
          <div key={r.channel.id} className="stack" style={{ gap: 4 }}>
            <div className="row between small"><b>{r.channel.name}</b><b className="num">{r.ok ? formatRp(r.rounded!) : '–'}</b></div>
            {r.ok && r.breakdown ? (
              <>
                <div className="bar" aria-hidden><span style={{ width: `${(r.breakdown.net / max) * 100}%`, background: 'var(--primary-2)' }} /><span style={{ width: `${((r.rounded! - r.breakdown.net) / max) * 100}%`, background: 'var(--pink)' }} /></div>
                <div className="tiny muted">Diterima {formatRp(r.breakdown.net)} · potongan {formatRp(r.rounded! - r.breakdown.net)} · laba {formatRp(r.breakdown.profit)} ({r.breakdown.marginBp === null ? '–' : formatBp(r.breakdown.marginBp)})</div>
              </>
            ) : <Notice kind="error">{r.error}</Notice>}
          </div>
        ))}
      </div>
      <div className="row tiny muted"><span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--primary-2)' }} />Diterima bersih <span style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--pink)', marginLeft: 8 }} />Fee/voucher/diskon/pajak</div>
      <button className="btn btn-ghost btn-sm" onClick={() => go('pengaturan')}>Atur fee & channel</button>
    </section>
  );
}

function BreakEven({ data, products }: { data: AppData; products: P }) {
  const fixed = data.ctx.overheadTotal;
  return (
    <section className="card stack">
      <h2 className="section-title">⚖️ Break-even</h2>
      <p className="small muted">Biaya tetap bulanan (overhead) <b>{formatRp(fixed)}</b>. Berapa unit harus terjual per bulan kalau hanya menjual satu produk:</p>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabel, geser ke samping untuk melihat semua kolom">
        <table className="tbl">
          <thead><tr><th className="sticky-col">Produk</th><th className="num">Harga</th><th className="num">Biaya variabel</th><th className="num">Kontribusi</th><th className="num">BEP / bulan</th></tr></thead>
          <tbody>
            {products.map((p) => {
              const c = data.calcs.get(p.id)!;
              const b = c.price === null ? null : breakEvenUnits(fixed, c.price, c.hpp.variable);
              return (
                <tr key={p.id}>
                  <td className="sticky-col">{p.name}</td>
                  <td className="num">{c.price === null ? '–' : formatRp(c.price)}</td>
                  <td className="num">{formatRp(c.hpp.variable)}</td>
                  <td className="num">{b?.ok ? formatRp(b.value.contribution) : '–'}</td>
                  <td className="num bold" style={{ color: b && !b.ok ? 'var(--rugi)' : undefined }}>{b === null ? '–' : b.ok ? `${b.value.units.toLocaleString('id-ID')} unit` : 'Tidak balik modal'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {fixed === 0 && <Notice kind="info">Overhead bulanan masih Rp 0. Isi di Pengaturan supaya break-even bermakna.</Notice>}
    </section>
  );
}
