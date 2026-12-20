import type { AppData } from '../hooks/data';
import type { Product } from '../data/types';
import { computeChannels, computeTiers, type ChannelRow, type ProductCalc } from '../data/compute';
import type { TierPrice } from '../domain/tiers';
import { STATUS_LABEL } from '../domain/pricing';

/** Satu sumber angka untuk layar, Excel, PDF, dan WhatsApp. */
export interface ProductReport {
  product: Product;
  typeName: string;
  calc: ProductCalc;
  channels: ChannelRow[];
  tiers: TierPrice[];
  statusLabel: string;
}

export function buildReport(p: Product, data: AppData): ProductReport {
  const calc = data.calcs.get(p.id)!;
  return {
    product: p,
    typeName: data.typeMap.get(p.typeId)?.name ?? '-',
    calc,
    channels: computeChannels(p, calc, data.channels, data.settings),
    tiers: computeTiers(p, calc, data.settings),
    statusLabel: STATUS_LABEL[calc.status],
  };
}

export function buildReports(data: AppData, ids?: string[]): ProductReport[] {
  const list = ids ? data.products.filter((p) => ids.includes(p.id)) : [...data.products].sort((a, b) => a.name.localeCompare(b.name, 'id'));
  return list.map((p) => buildReport(p, data));
}

/** Bersihkan teks dari karakter kontrol (dipakai untuk WA, PDF, nama file). */
export function cleanText(s: string, max = 200): string {
  // eslint-disable-next-line no-control-regex
  return s.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function dateLabel(d = new Date()): string {
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function fileStamp(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
}

export function safeFileName(s: string): string {
  return cleanText(s, 60).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'produk';
}
