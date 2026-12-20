import { useState } from 'react';
import { FileDown, MessageCircle, Pencil, Trash2, CopyPlus } from 'lucide-react';
import type { AppData } from '../../hooks/data';
import type { Product } from '../../data/types';
import { db } from '../../data/db';
import { duplicateProduct } from '../../data/repo';
import { formatBp, formatRp } from '../../domain/format';
import { breakEvenUnits } from '../../domain/breakeven';
import { compareCompetitor } from '../../domain/pricing';
import { ROUNDING_LABEL } from '../../domain/rounding';
import { UNIT_LABEL } from '../../domain/units';
import { buildReport } from '../../export/report';
import { whatsappText } from '../../export/whatsapp';
import { copyText, shareOrDownload } from '../../export/share';
import { Notice, Screen, StatusBadge, useConfirm, useToast } from '../../ui/kit';
import { TypeIcon } from '../../ui/icons';
import { back, go } from '../../hooks/route';

const PART_COLORS = ['#8b5cf6', '#f472b6', '#06b6d4', '#f59e0b', '#10b981', '#6366f1', '#a3e635'];

export function ProductDetail({ data, product }: { data: AppData; product: Product }) {
  const r = buildReport(product, data);
  const c = r.calc;
  const t = data.typeMap.get(product.typeId);
  const confirm = useConfirm();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const parts = [
    ['Bahan', c.hpp.materials], ['Tenaga kerja', c.hpp.labor], ['Jam mesin', c.hpp.machine], ['Kemasan', c.hpp.packaging],
    ['Biaya lain', c.hpp.other], ['Setup', c.hpp.setup], ['Overhead', c.hpp.overhead],
  ].filter(([, v]) => (v as number) > 0) as [string, number][];
  const total = Math.max(1, parts.reduce((s, [, v]) => s + v, 0));
  const fixedMonthly = data.ctx.overheadTotal;
  const bep = c.price !== null ? breakEvenUnits(fixedMonthly, c.price, c.hpp.variable) : null;
  const comp = product.competitorPrice ? compareCompetitor(c.hpp.hpp, product.competitorPrice, { thinBelowBp: data.settings.thinBelowBp }) : null;

  const onDelete = async () => {
    if (!(await confirm({ title: 'Hapus produk?', message: `"${product.name}" akan dihapus permanen dari HP ini.`, confirmLabel: 'Hapus', danger: true }))) return;
    await db.products.delete(product.id);
    toast('Produk dihapus');
    back('produk');
  };
  const onWa = async () => {
    const ok = await copyText(whatsappText([r], data.settings.businessName));
    toast(ok ? 'Teks harga disalin, tinggal tempel di WhatsApp' : 'Gagal menyalin');
  };
  const onPdf = async () => {
    setBusy(true);
    try {
      const { buildPdf } = await import('../../export/pdf');
      const file = await buildPdf(data, [product.id]);
      const res = await shareOrDownload(file, `Kartu HPP ${product.name}`);
      if (res === 'downloaded') toast('PDF kartu HPP diunduh');
    } finally { setBusy(false); }
  };

  return (
    <Screen title={product.name} onBack={() => back('produk')} actions={<button className="icon-btn" onClick={() => go(`produk/${product.id}/edit`)} aria-label="Edit produk"><Pencil size={18} /></button>}>
      <div className="stack-lg">
        <div className="price-hero">
          <div className="row" style={{ position: 'relative', zIndex: 1 }}>
            <TypeIcon icon={t?.icon ?? 'box'} color="#c6f432" />
            <div className="grow small" style={{ opacity: 0.9 }}>{t?.name ?? 'Tanpa jenis'}{product.isSample ? ' · contoh' : ''}</div>
            <StatusBadge status={c.status} />
          </div>
          <div style={{ position: 'relative', zIndex: 1, marginTop: 10, fontWeight: 800, fontSize: '1.05rem', overflowWrap: 'anywhere' }}>{product.name}</div>
          <div style={{ position: 'relative', zIndex: 1, marginTop: 10 }}>
            <div className="small" style={{ opacity: 0.85 }}>{product.currentPrice ? 'Harga jual dipakai' : 'Harga jual rekomendasi'}</div>
            <div className="big">{c.price === null ? '–' : formatRp(c.price)}</div>
            <div className="row-wrap small" style={{ marginTop: 6, opacity: 0.95 }}>
              <span>HPP <b>{formatRp(c.hpp.hpp)}</b></span><span>·</span>
              <span>Laba <b>{c.profit === null ? '–' : formatRp(c.profit)}</b></span><span>·</span>
              <span>Margin <b>{c.marginBp === null ? '–' : formatBp(c.marginBp)}</b></span>
            </div>
            {product.currentPrice && c.recommended !== null && <div className="tiny" style={{ opacity: 0.85, marginTop: 4 }}>Rekomendasi app: {formatRp(c.recommended)}</div>}
          </div>
        </div>

        {c.errors.map((e) => <Notice key={e} kind="error">{e}</Notice>)}
        {c.priceError && <Notice kind="error">{c.priceError}</Notice>}
        {c.belowHpp && <Notice kind="error">Harga jual di bawah HPP. Setiap unit terjual rugi {formatRp(c.hpp.hpp - (c.price ?? 0))}.</Notice>}
        {!c.belowHpp && c.belowMin && <Notice kind="warn">Margin di bawah batas minimum {formatBp(data.settings.minMarginBp)}.{c.suggested ? <> Saran harga baru: <b>{formatRp(c.suggested)}</b>.</> : null}</Notice>}
        {c.warnings.map((w) => <Notice key={w} kind="warn">{w}</Notice>)}

        <div className="grid-2">
          <button className="btn btn-lime" onClick={onWa}><MessageCircle size={18} /> Salin teks WA</button>
          <button className="btn btn-soft" onClick={onPdf} disabled={busy}><FileDown size={18} /> PDF kartu HPP</button>
        </div>

        <section className="card stack">
          <h2 className="section-title">Rincian HPP per unit</h2>
          <div className="bar" aria-hidden>{parts.map(([l, v], i) => <span key={l} style={{ width: `${(v / total) * 100}%`, background: PART_COLORS[i % PART_COLORS.length] }} />)}</div>
          <div>
            {parts.map(([l, v], i) => (
              <div className="bd-row" key={l}>
                <span className="row"><span style={{ width: 10, height: 10, borderRadius: 3, background: PART_COLORS[i % PART_COLORS.length] }} />{l}</span>
                <span className="num">{formatRp(v)} <span className="muted tiny">({Math.round((v / total) * 100)}%)</span></span>
              </div>
            ))}
            <div className="bd-row total"><span>HPP / unit</span><span>{formatRp(c.hpp.hpp)}</span></div>
          </div>
          {product.recipe.length > 0 && (
            <details>
              <summary className="small bold" style={{ cursor: 'pointer', minHeight: 32 }}>Lihat resep / BOM ({product.recipe.length} bahan, per batch {product.batchYield} {t?.unitLabel ?? 'unit'})</summary>
              <div className="table-scroll mt" tabIndex={0} role="region" aria-label="Tabel, geser ke samping untuk melihat semua kolom">
                <table className="tbl">
                  <thead><tr><th className="sticky-col">Bahan</th><th className="num">Jumlah</th><th className="num">Susut</th></tr></thead>
                  <tbody>
                    {product.recipe.map((line, i) => {
                      const m = data.ctx.materials.get(line.materialId);
                      return <tr key={i}><td className="sticky-col">{m?.name ?? '(dihapus)'}</td><td className="num">{line.qty.toLocaleString('id-ID')} {UNIT_LABEL[line.qtyUnit]}</td><td className="num">{formatBp(line.wasteBp)}</td></tr>;
                    })}
                  </tbody>
                </table>
              </div>
            </details>
          )}
        </section>

        <section className="card stack">
          <h2 className="section-title">Tier harga</h2>
          <p className="small muted">Harga eceran dikurangi diskon. Ini yang kamu kasih ke reseller/pembeli grosir.</p>
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabel, geser ke samping untuk melihat semua kolom">
            <table className="tbl">
              <thead><tr><th className="sticky-col">Tier</th><th className="num">Harga</th><th className="num">Laba</th><th className="num">Margin</th><th>Status</th></tr></thead>
              <tbody>
                {r.tiers.map((tp) => (
                  <tr key={tp.tier}>
                    <td className="sticky-col">{tp.label}{tp.tier === 'grosir' ? ` (min ${tp.minQty})` : tp.discountBp ? ` (−${formatBp(tp.discountBp)})` : ''}</td>
                    <td className="num bold">{formatRp(tp.price)}</td>
                    <td className="num">{formatRp(tp.profit)}</td>
                    <td className="num">{tp.marginBp === null ? '–' : formatBp(tp.marginBp)}</td>
                    <td><StatusBadge status={tp.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.tiers.some((tp) => !tp.profitable) && <Notice kind="error">Ada tier yang rugi. Kurangi diskon atau naikkan harga eceran.</Notice>}
        </section>

        <section className="card stack">
          <h2 className="section-title">Harga per channel</h2>
          <p className="small muted">Harga yang harus dipasang supaya margin bersih tetap sesuai target setelah fee, voucher, diskon{data.settings.pphEnabled ? ', PPh' : ''}, dan biaya per order. Beda dengan <b>Tier harga</b> di atas (harga eceran dikurangi diskon reseller/grosir).</p>
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabel, geser ke samping untuk melihat semua kolom">
            <table className="tbl">
              <thead><tr><th className="sticky-col">Channel</th><th className="num">Harga jual</th><th className="num">Potongan</th><th className="num">Diterima</th><th className="num">Laba</th><th className="num">Margin</th>{data.settings.ppnEnabled && <th className="num">+PPN</th>}</tr></thead>
              <tbody>
                {r.channels.map((ch) => ch.ok && ch.breakdown ? (
                  <tr key={ch.channel.id}>
                    <td className="sticky-col">{ch.channel.name}</td>
                    <td className="num bold">{formatRp(ch.rounded!)}</td>
                    <td className="num">{formatRp(ch.rounded! - ch.breakdown.net)}</td>
                    <td className="num">{formatRp(ch.breakdown.net)}</td>
                    <td className="num">{formatRp(ch.breakdown.profit)}</td>
                    <td className="num">{ch.breakdown.marginBp === null ? '–' : formatBp(ch.breakdown.marginBp)}</td>
                    {data.settings.ppnEnabled && <td className="num">{formatRp(ch.priceWithPpn ?? 0)}</td>}
                  </tr>
                ) : (
                  <tr key={ch.channel.id}><td className="sticky-col">{ch.channel.name}</td><td colSpan={data.settings.ppnEnabled ? 6 : 5} style={{ whiteSpace: 'normal', color: 'var(--rugi)', fontWeight: 700, minWidth: 220 }}>{ch.error}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={() => go('pengaturan')}>Atur fee channel</button>
        </section>

        <section className="card stack">
          <h2 className="section-title">Break-even & pasar</h2>
          {bep && (bep.ok ? (
            <p>Untuk menutup biaya tetap {formatRp(fixedMonthly)}/bulan, perlu jual <b>{bep.value.units.toLocaleString('id-ID')} unit/bulan</b> produk ini saja (kontribusi {formatRp(bep.value.contribution)}/unit).</p>
          ) : <Notice kind="error">{bep.error}</Notice>)}
          {comp ? (
            <div className="row between"><span>Kalau jual di harga kompetitor <b>{formatRp(comp.price)}</b></span><span className="row"><b className="num">{comp.marginBp === null ? '–' : formatBp(comp.marginBp)}</b><StatusBadge status={comp.status} /></span></div>
          ) : <p className="small muted">Isi harga kompetitor di form untuk membandingkan.</p>}
          <div className="small muted">Metode: {product.pricing.method === 'margin' ? `target margin ${formatBp(product.pricing.value)}` : product.pricing.method === 'markup' ? `markup ${formatBp(product.pricing.value)}` : `laba ${formatRp(product.pricing.value)}/unit`} · {ROUNDING_LABEL[product.rounding]}</div>
          {product.notes && <div className="small" style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>📝 {product.notes}</div>}
        </section>

        <div className="grid-2">
          <button className="btn btn-ghost" onClick={async () => { const id = await duplicateProduct(product.id); if (id) { toast('Produk diduplikat'); go(`produk/${id}/edit`, { replace: true }); } }}><CopyPlus size={18} /> Duplikat</button>
          <button className="btn btn-danger" onClick={onDelete}><Trash2 size={18} /> Hapus</button>
        </div>
        <button className="btn btn-primary btn-block" onClick={() => go(`produk/${product.id}/edit`)}><Pencil size={18} /> Edit produk</button>
      </div>
    </Screen>
  );
}
