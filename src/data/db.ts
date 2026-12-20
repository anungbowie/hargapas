import Dexie, { type Table } from 'dexie';
import type { Channel, Material, Overhead, PriceHistory, Product, ProductionType, Settings } from './types';

export const DB_NAME = 'hargajual_app';

export class HargaDB extends Dexie {
  settings!: Table<Settings, string>;
  productionTypes!: Table<ProductionType, string>;
  materials!: Table<Material, string>;
  priceHistory!: Table<PriceHistory, number>;
  products!: Table<Product, string>;
  overheads!: Table<Overhead, string>;
  channels!: Table<Channel, string>;

  constructor(name = DB_NAME) {
    super(name);
    this.version(1).stores({
      settings: 'id',
      productionTypes: 'id, order',
      materials: 'id, name, updatedAt',
      priceHistory: '++id, materialId, changedAt',
      products: 'id, name, typeId, updatedAt',
      overheads: 'id',
      channels: 'id, order',
    });
    // v2: perjelas nama channel bawaan supaya tidak tertukar dengan "Tier harga" reseller/grosir.
    this.version(2).upgrade(async (tx) => {
      const rename: Record<string, [string, string]> = {
        reseller: ['Reseller', 'Channel reseller (diskon 20%)'],
        grosir: ['Grosir', 'Channel grosir (diskon 25%)'],
      };
      await tx.table('channels').toCollection().modify((c: { id: string; name: string }) => {
        const r = rename[c.id];
        if (r && c.name === r[0]) c.name = r[1];
      });
    });
  }
}

export const db = new HargaDB();

export const ALL_TABLES = ['settings', 'productionTypes', 'materials', 'priceHistory', 'products', 'overheads', 'channels'] as const;

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Minta browser agar data tidak dihapus otomatis (penting di iOS). */
export async function requestPersistence(): Promise<'persisted' | 'not-persisted' | 'unsupported'> {
  try {
    if (!navigator.storage?.persist) return 'unsupported';
    if (await navigator.storage.persisted()) return 'persisted';
    return (await navigator.storage.persist()) ? 'persisted' : 'not-persisted';
  } catch {
    return 'unsupported';
  }
}
