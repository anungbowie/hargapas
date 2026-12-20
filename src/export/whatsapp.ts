import { formatRp } from '../domain/format';
import { cleanText, dateLabel, type ProductReport } from './report';

/** Hilangkan karakter format WhatsApp (*, _, ~, `) dari teks user supaya tidak merusak tampilan. */
export function waSafe(s: string): string {
  return cleanText(s, 120).replace(/[*_~`]/g, '');
}

export function whatsappText(reports: ProductReport[], businessName: string, opts: { date?: Date } = {}): string {
  const lines: string[] = [];
  const title = businessName.trim() ? `Daftar Harga ${waSafe(businessName)}` : 'Daftar Harga';
  lines.push(`*${title}*`);
  lines.push(`_Update ${dateLabel(opts.date)}_`);
  for (const r of reports) {
    if (!r.tiers.length) continue;
    lines.push('');
    lines.push(`*${waSafe(r.product.name)}*`);
    for (const t of r.tiers) {
      const minQty = t.tier === 'grosir' ? ` (min. ${t.minQty})` : '';
      lines.push(`• ${t.label}${minQty}: ${formatRp(t.price)}`);
    }
  }
  lines.push('');
  lines.push('Silakan chat untuk order 🙏');
  return lines.join('\n');
}
