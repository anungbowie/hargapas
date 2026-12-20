import type { AppData } from '../hooks/data';
import { UNIT_LABEL } from '../domain/units';
import { buildReports, fileStamp } from './report';

const RP = '#,##0';
const PCT = '0.0%';
const head = (v: string) => ({ value: v, fontWeight: 'bold' as const, backgroundColor: '#EDE7FF' });
const rp = (v: number | null) => (v === null ? null : { value: v, type: Number, format: RP });
const pct = (bp: number | null) => (bp === null ? null : { value: bp / 10000, type: Number, format: PCT });
const txt = (v: string) => ({ value: v, type: String });

/** Buat file Excel (.xlsx) di browser, tanpa server. */
export async function buildExcel(data: AppData): Promise<File> {
  const { default: writeXlsxFile } = await import('write-excel-file/browser');
  const reports = buildReports(data);

  const ringkasan = [
    ['Produk', 'Jenis', 'Bahan', 'Tenaga kerja', 'Mesin', 'Kemasan', 'Biaya lain', 'Setup', 'Overhead', 'HPP / unit', 'Harga rekomendasi', 'Harga dipakai', 'Laba / unit', 'Margin', 'Status', 'Eceran', 'Reseller', 'Grosir', 'Min. grosir'].map(head),
    ...reports.map((r) => {
      const h = r.calc.hpp;
      const t = (k: string) => r.tiers.find((x) => x.tier === k);
      return [
        txt(r.product.name), txt(r.typeName), rp(h.materials), rp(h.labor), rp(h.machine), rp(h.packaging), rp(h.other), rp(h.setup), rp(h.overhead),
        rp(h.hpp), rp(r.calc.recommended), rp(r.calc.price), rp(r.calc.profit), pct(r.calc.marginBp), txt(r.statusLabel),
        rp(t('eceran')?.price ?? null), rp(t('reseller')?.price ?? null), rp(t('grosir')?.price ?? null), { value: t('grosir')?.minQty ?? 0, type: Number },
      ];
    }),
  ];

  const channel = [
    ['Produk', 'Channel', 'Harga jual', 'Fee', 'Voucher', 'Diskon', 'Pajak', 'Biaya tetap', 'Diterima bersih', 'Laba', 'Margin bersih', 'Catatan'].map(head),
    ...reports.flatMap((r) =>
      r.channels.map((c) => {
        const b = c.breakdown;
        return [
          txt(r.product.name), txt(c.channel.name), rp(c.rounded), rp(b?.fee ?? null), rp(b?.voucher ?? null), rp(b?.discount ?? null), rp(b?.tax ?? null),
          rp(b?.fixed ?? null), rp(b?.net ?? null), rp(b?.profit ?? null), pct(b?.marginBp ?? null), txt(c.error ?? ''),
        ];
      }),
    ),
  ];

  const bahan = [
    ['Nama', 'Satuan', 'Harga per satuan', 'Terakhir update'].map(head),
    ...data.materials.map((m) => [txt(m.name), txt(UNIT_LABEL[m.unit]), rp(m.pricePerUnit), txt(new Date(m.updatedAt).toLocaleDateString('id-ID'))]),
  ];

  const blob = await writeXlsxFile([
    { data: ringkasan, sheet: 'Ringkasan', columns: [{ width: 32 }, { width: 22 }, ...Array(17).fill({ width: 14 })], stickyRowsCount: 1 },
    { data: channel, sheet: 'Harga per channel', columns: [{ width: 32 }, { width: 24 }, ...Array(10).fill({ width: 14 })], stickyRowsCount: 1 },
    { data: bahan, sheet: 'Bahan', columns: [{ width: 32 }, { width: 10 }, { width: 18 }, { width: 16 }], stickyRowsCount: 1 },
  ]).toBlob();
  return new File([blob], `hargapas-${fileStamp()}.xlsx`, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
