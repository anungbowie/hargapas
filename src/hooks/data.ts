import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../data/db';
import { makeCtx, computeProduct, type Ctx, type ProductCalc } from '../data/compute';
import type { Channel, Material, Overhead, Product, ProductionType, Settings } from '../data/types';

export interface AppData {
  ready: boolean;
  settings: Settings;
  types: ProductionType[];
  typeMap: Map<string, ProductionType>;
  materials: Material[];
  products: Product[];
  overheads: Overhead[];
  channels: Channel[];
  ctx: Ctx;
  calcs: Map<string, ProductCalc>;
}

export function useAppData(): AppData | null {
  const settings = useLiveQuery(() => db.settings.get('app'));
  const types = useLiveQuery(() => db.productionTypes.orderBy('order').toArray());
  const materials = useLiveQuery(() => db.materials.orderBy('name').toArray());
  const products = useLiveQuery(() => db.products.orderBy('updatedAt').reverse().toArray());
  // Urut stabil: yang lama dulu, baris baru di bawah (bukan urutan acak ID).
  const overheads = useLiveQuery(async () => (await db.overheads.toArray()).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0) || a.id.localeCompare(b.id)));
  const channels = useLiveQuery(() => db.channels.orderBy('order').toArray());

  return useMemo(() => {
    if (!settings || !types || !materials || !products || !overheads || !channels) return null;
    const ctx = makeCtx(materials, overheads, settings);
    const calcs = new Map(products.map((p) => [p.id, computeProduct(p, ctx)]));
    return { ready: true, settings, types, typeMap: new Map(types.map((t) => [t.id, t])), materials, products, overheads, channels, ctx, calcs };
  }, [settings, types, materials, products, overheads, channels]);
}
