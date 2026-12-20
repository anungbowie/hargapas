import { Box, Coffee, Factory, Gem, Palette, Printer, Shirt, Sparkles, UtensilsCrossed, Wrench, type LucideIcon } from 'lucide-react';

export const TYPE_ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  food: { icon: UtensilsCrossed, label: 'Makanan' },
  coffee: { icon: Coffee, label: 'Minuman' },
  shirt: { icon: Shirt, label: 'Garmen' },
  craft: { icon: Palette, label: 'Kerajinan' },
  print: { icon: Printer, label: 'Cetak' },
  factory: { icon: Factory, label: 'Pabrik' },
  service: { icon: Wrench, label: 'Jasa' },
  gem: { icon: Gem, label: 'Aksesoris' },
  box: { icon: Box, label: 'Produk' },
  sparkles: { icon: Sparkles, label: 'Lainnya' },
};

export const TYPE_COLORS = ['#f97316', '#3b82f6', '#ec4899', '#06b6d4', '#6366f1', '#10b981', '#eab308', '#ef4444', '#8b5cf6', '#14b8a6'];

export function TypeIcon({ icon, color, size = 38 }: { icon: string; color: string; size?: number }) {
  const I = (TYPE_ICONS[icon] ?? TYPE_ICONS.box).icon;
  return (
    <span className="type-icon" style={{ width: size, height: size, background: `${color}22`, color }} aria-hidden>
      <I size={Math.round(size * 0.5)} strokeWidth={2.2} />
    </span>
  );
}
