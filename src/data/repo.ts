import { db, newId } from './db';
import { BUILTIN_TYPES, DEFAULT_CHANNELS, DEFAULT_SETTINGS, SAMPLE_OVERHEADS, sampleMaterials, sampleProducts } from './seed';
import type { Material, Product, Settings } from './types';
import { computeProduct, makeCtx } from './compute';

/** Inisialisasi database saat pertama kali dibuka: setting, jenis produksi, channel, dan data contoh. */
export async function ensureSeeded(database = db): Promise<void> {
  await database.transaction('rw', database.tables, async () => {
    const s = await database.settings.get('app');
    if (s) return;
    const now = Date.now();
    await database.settings.put(DEFAULT_SETTINGS(now));
    await database.productionTypes.bulkPut(BUILTIN_TYPES);
    await database.channels.bulkPut(DEFAULT_CHANNELS);
    await database.overheads.bulkPut(SAMPLE_OVERHEADS);
    const mats = sampleMaterials(now);
    await database.materials.bulkPut(mats);
    await database.priceHistory.bulkAdd(mats.map((m) => ({ materialId: m.id, price: m.pricePerUnit, unit: m.unit, changedAt: now })));
    await database.products.bulkPut(sampleProducts(now));
  });
}

export async function getSettings(database = db): Promise<Settings> {
  return (await database.settings.get('app')) ?? DEFAULT_SETTINGS();
}

export async function updateSettings(patch: Partial<Settings>, database = db) {
  const s = await getSettings(database);
  await database.settings.put({ ...s, ...patch, id: 'app' });
}

/** Hapus semua data contoh sekaligus (produk, bahan, overhead contoh). */
export async function deleteSampleData(database = db): Promise<{ products: number; materials: number }> {
  return database.transaction('rw', database.products, database.materials, database.overheads, database.priceHistory, async () => {
    const products = await database.products.filter((p) => !!p.isSample).toArray();
    // Bahan contoh yang masih dipakai produk milik user tidak ikut dihapus.
    const userProducts = await database.products.filter((p) => !p.isSample).toArray();
    const usedByUser = new Set(userProducts.flatMap((p) => p.recipe.map((r) => r.materialId)));
    const mats = (await database.materials.filter((m) => !!m.isSample).toArray()).filter((m) => !usedByUser.has(m.id));
    await database.products.bulkDelete(products.map((p) => p.id));
    await database.materials.bulkDelete(mats.map((m) => m.id));
    await database.priceHistory.where('materialId').anyOf(mats.map((m) => m.id)).delete();
    await database.overheads.filter((o) => !!o.isSample).delete();
    return { products: products.length, materials: mats.length };
  });
}

export async function saveMaterial(input: Omit<Material, 'id' | 'updatedAt'> & { id?: string }, database = db): Promise<{ id: string; material: Material; affected: AffectedProduct[] }> {
  const now = Date.now();
  const id = input.id ?? newId();
  const material: Material = { ...input, id, updatedAt: now, isSample: undefined };
  let affected: AffectedProduct[] = [];
  await database.transaction('rw', database.tables, async () => {
    const prev = input.id ? await database.materials.get(input.id) : undefined;
    const before = prev ? await snapshotUsing(id, database) : null;
    // Data contoh yang sudah diedit user jadi milik user (tidak ikut terhapus saat "hapus data contoh").
    await database.materials.put(material);
    if (!prev || prev.pricePerUnit !== input.pricePerUnit || prev.unit !== input.unit) {
      await database.priceHistory.add({ materialId: id, price: input.pricePerUnit, unit: input.unit, changedAt: now });
    }
    if (before && prev && input.pricePerUnit > prev.pricePerUnit) {
      const after = await snapshotUsing(id, database);
      affected = after.filter((a) => {
        const b = before.find((x) => x.id === a.id);
        return b && a.belowMin && a.hpp > b.hpp;
      }).map((a) => ({ ...a, oldHpp: before.find((x) => x.id === a.id)!.hpp }));
    }
  });
  return { id, material, affected };
}

export interface AffectedProduct {
  id: string;
  name: string;
  hpp: number;
  oldHpp?: number;
  price: number | null;
  marginBp: number | null;
  suggested: number | null;
  belowMin: boolean;
}

async function snapshotUsing(materialId: string, database = db): Promise<AffectedProduct[]> {
  const [products, materials, overheads, settings] = await Promise.all([
    database.products.filter((p) => p.recipe.some((r) => r.materialId === materialId)).toArray(),
    database.materials.toArray(),
    database.overheads.toArray(),
    getSettings(database),
  ]);
  const ctx = makeCtx(materials, overheads, settings);
  return products.map((p) => {
    const c = computeProduct(p, ctx);
    return { id: p.id, name: p.name, hpp: c.hpp.hpp, price: c.price, marginBp: c.marginBp, suggested: c.suggested, belowMin: c.belowMin };
  });
}

export async function deleteMaterial(id: string, database = db): Promise<{ ok: boolean; usedBy: string[] }> {
  const usedBy = (await database.products.filter((p) => p.recipe.some((r) => r.materialId === id)).toArray()).map((p) => p.name);
  if (usedBy.length) return { ok: false, usedBy };
  await database.transaction('rw', database.materials, database.priceHistory, async () => {
    await database.materials.delete(id);
    await database.priceHistory.where('materialId').equals(id).delete();
  });
  return { ok: true, usedBy: [] };
}

export async function saveProduct(p: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: number }, database = db): Promise<string> {
  const now = Date.now();
  const id = p.id ?? newId();
  const prev = p.id ? await database.products.get(p.id) : undefined;
  // Produk contoh yang sudah diedit jadi milik user.
  await database.products.put({ ...p, id, createdAt: prev?.createdAt ?? p.createdAt ?? now, updatedAt: now, isSample: undefined } as Product);
  return id;
}

export async function duplicateProduct(id: string, database = db): Promise<string | null> {
  const p = await database.products.get(id);
  if (!p) return null;
  const nid = newId();
  const now = Date.now();
  await database.products.put({ ...p, id: nid, name: `${p.name} (salinan)`, isSample: undefined, createdAt: now, updatedAt: now });
  return nid;
}
