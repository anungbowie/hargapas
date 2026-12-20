import type { AppData } from '../hooks/data';
import { formatBp, formatRp } from '../domain/format';
import { buildReports, cleanText, dateLabel, fileStamp, safeFileName, type ProductReport } from './report';
import { ROUNDING_LABEL } from '../domain/rounding';

/** Font standar PDF hanya mendukung Latin-1: buang emoji/karakter lain supaya tidak jadi simbol aneh. */
export function pdfSafe(s: string, max = 90): string {
  return cleanText(s, max).replace(/[^\u0020-\u007e\u00a0-\u00ff]/g, '').trim() || '-';
}

/** Kartu HPP (PDF, 1 halaman per produk), dibuat di browser. */
export async function buildPdf(data: AppData, ids?: string[]): Promise<File> {
  const { jsPDF } = await import('jspdf');
  const reports = buildReports(data, ids);
  const doc = new jsPDF({ unit: 'mm', format: 'a5' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 10;
  const business = pdfSafe(data.settings.businessName || '', 60);

  reports.forEach((r, i) => {
    if (i > 0) doc.addPage();
    drawCard(doc, r, { W, H, M, business, data });
  });
  if (!reports.length) doc.text('Belum ada produk.', M, 20);

  const name = ids && reports.length === 1 ? `kartu-hpp-${safeFileName(reports[0].product.name)}-${fileStamp()}.pdf` : `kartu-hpp-semua-${fileStamp()}.pdf`;
  return new File([doc.output('blob')], name, { type: 'application/pdf' });
}

type Doc = InstanceType<typeof import('jspdf').jsPDF>;

function drawCard(doc: Doc, r: ProductReport, o: { W: number; H: number; M: number; business: string; data: AppData }) {
  const { W, H, M } = o;
  const c = r.calc;
  // header
  doc.setFillColor(109, 40, 217);
  doc.rect(0, 0, W, 34, 'F');
  doc.setFillColor(198, 244, 50);
  doc.circle(W - 6, 4, 16, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(`KARTU HPP${o.business !== '-' ? ` - ${o.business.toUpperCase()}` : ''}`, M, 9);
  doc.setFontSize(15);
  const lines: string[] = doc.splitTextToSize(pdfSafe(r.product.name, 120), W - 2 * M - 14);
  const title = lines.length > 2 ? [lines[0], `${lines[1].replace(/\s*\S{0,3}$/, '')}...`] : lines;
  doc.text(title, M, 17);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`${pdfSafe(r.typeName)} | ${dateLabel()}`, M, 30);

  let y = 43;
  doc.setTextColor(28, 20, 51);
  const ensureSpace = (need: number) => {
    if (y + need > H - 12) {
      doc.addPage();
      y = 16;
      doc.setFontSize(8);
      doc.setTextColor(95, 88, 128);
      doc.text(`${pdfSafe(r.product.name, 60)} (lanjutan)`, M, 9);
      doc.setTextColor(28, 20, 51);
    }
  };
  const row = (label: string, value: string, bold = false) => {
    ensureSpace(6);
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(bold ? 10 : 9);
    doc.text(label, M, y);
    doc.text(value, W - M, y, { align: 'right' });
    y += bold ? 6.5 : 5.5;
  };
  const section = (t: string) => {
    ensureSpace(16);
    y += 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(109, 40, 217);
    doc.text(t.toUpperCase(), M, y);
    doc.setTextColor(28, 20, 51);
    doc.setDrawColor(230, 222, 252);
    doc.line(M, y + 1.5, W - M, y + 1.5);
    y += 6;
  };

  section('Rincian HPP per unit');
  const h = c.hpp;
  const parts: [string, number][] = [
    ['Bahan (termasuk susut)', h.materials], ['Tenaga kerja', h.labor], ['Jam mesin', h.machine], ['Kemasan', h.packaging],
    ['Biaya lain', h.other], ['Setup (dibagi order)', h.setup], ['Overhead', h.overhead],
  ];
  parts.filter(([, v]) => v > 0).forEach(([l, v]) => row(l, formatRp(v)));
  doc.setDrawColor(28, 20, 51);
  doc.line(M, y - 3.5, W - M, y - 3.5);
  row('HPP / unit', formatRp(h.hpp), true);

  section('Harga jual');
  row('Harga rekomendasi', c.recommended === null ? '-' : formatRp(c.recommended));
  if (r.product.currentPrice) row('Harga dipakai', formatRp(r.product.currentPrice));
  row('Pembulatan', ROUNDING_LABEL[r.product.rounding]);
  row('Laba / unit', c.profit === null ? '-' : formatRp(c.profit));
  row('Margin', `${c.marginBp === null ? '-' : formatBp(c.marginBp)} (${r.statusLabel})`, true);

  if (r.tiers.length) {
    section('Tier harga (eceran dikurangi diskon)');
    r.tiers.forEach((t) => row(`${t.label}${t.tier === 'grosir' ? ` (min ${t.minQty})` : ''}`, `${formatRp(t.price)}  |  margin ${t.marginBp === null ? '-' : formatBp(t.marginBp)}`));
  }

  if (r.channels.length) {
    section('Harga per channel (agar margin bersih tetap)');
    r.channels.forEach((ch) => {
      row(pdfSafe(ch.channel.name, 40), ch.ok && ch.rounded !== null ? `${formatRp(ch.rounded)}  |  bersih ${formatRp(ch.breakdown!.net)}` : 'Tidak bisa dihitung');
    });
  }

  doc.setFontSize(7);
  doc.setTextColor(95, 88, 128);
  doc.setFont('helvetica', 'normal');
  doc.text('Dibuat dengan HargaPas - kalkulator harga jual offline', M, doc.internal.pageSize.getHeight() - 6);
}
