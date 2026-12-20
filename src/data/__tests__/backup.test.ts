import 'fake-indexeddb/auto';
import { describe, expect, it, beforeEach } from 'vitest';
import { HargaDB } from '../db';
import { ensureSeeded, deleteSampleData, saveMaterial, saveProduct, deleteMaterial } from '../repo';
import { exportBackup, importBackup, validateBackupText, needsBackupReminder } from '../backup';
import { computeProduct, makeCtx, computeChannels } from '../compute';

let database: HargaDB;
let n = 0;
beforeEach(async () => {
  database = new HargaDB(`hargajual_test_${n++}`);
  await ensureSeeded(database);
});

const strip = (b: Awaited<ReturnType<typeof exportBackup>>) => ({ ...b, exportedAt: '' });

describe('Seed', () => {
  it('ada 6 jenis produksi, 5 channel, dan minimal 1 produk contoh per jenis', async () => {
    expect(await database.productionTypes.count()).toBe(6);
    expect(await database.channels.count()).toBe(5);
    const products = await database.products.toArray();
    const types = await database.productionTypes.toArray();
    for (const t of types) expect(products.some((p) => p.typeId === t.id)).toBe(true);
  });
  it('semua produk contoh terhitung tanpa error dan harga > HPP', async () => {
    const [products, materials, overheads, settings] = await Promise.all([
      database.products.toArray(), database.materials.toArray(), database.overheads.toArray(), database.settings.get('app'),
    ]);
    const ctx = makeCtx(materials, overheads, settings!);
    for (const p of products) {
      const c = computeProduct(p, ctx);
      expect(c.errors, p.name).toEqual([]);
      expect(c.price! > c.hpp.hpp, p.name).toBe(true);
      expect(computeChannels(p, c, await database.channels.toArray(), settings!).every((r) => r.ok)).toBe(true);
    }
  });
  it('seed hanya sekali (idempoten)', async () => {
    await ensureSeeded(database);
    expect(await database.productionTypes.count()).toBe(6);
  });
});

describe('Backup round-trip', () => {
  it('export -> hapus -> import menghasilkan data identik', async () => {
    await saveMaterial({ name: 'Bahan <b>milik user</b>', unit: 'kg', pricePerUnit: 15000 }, database);
    const before = await exportBackup(database);
    await Promise.all(database.tables.map((t) => t.clear()));
    expect(await database.products.count()).toBe(0);
    const v = validateBackupText(JSON.stringify(before));
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    await importBackup(v.backup, database);
    const after = await exportBackup(database);
    // onboardingDone dipaksa true setelah restore; selain itu identik
    before.data.settings[0].onboardingDone = true;
    expect(strip(after)).toEqual(strip(before));
  });

  it.each([
    ['bukan JSON', 'halo ini bukan json'],
    ['JSON app lain', JSON.stringify({ app: 'lain', data: {} })],
    ['versi lebih baru', JSON.stringify({ app: 'hargapas', schemaVersion: 99 })],
    ['struktur rusak', JSON.stringify({ app: 'hargapas', schemaVersion: 1, exportedAt: 'x', data: { settings: [] } })],
  ])('file %s ditolak dan data lama tetap utuh', async (_label, text) => {
    const countBefore = await database.products.count();
    const v = validateBackupText(text);
    expect(v.ok).toBe(false);
    if (!v.ok) expect(v.error.length).toBeGreaterThan(10);
    expect(await database.products.count()).toBe(countBefore);
  });

  it('angka negatif / harga tidak valid di file ditolak', async () => {
    const b = await exportBackup(database);
    b.data.materials[0].pricePerUnit = -5;
    expect(validateBackupText(JSON.stringify(b)).ok).toBe(false);
  });

  it('produk dengan susut 500% (batas form) tetap bisa di-backup & dipulihkan', async () => {
    const kaos = (await database.products.get('smp-p-kaos'))!;
    await database.products.put({ ...kaos, recipe: kaos.recipe.map((r) => ({ ...r, wasteBp: 50000 })) });
    const v = validateBackupText(JSON.stringify(await exportBackup(database)));
    expect(v.ok).toBe(true);
  });

  it('resep yang menunjuk bahan tidak ada ditolak', async () => {
    const b = await exportBackup(database);
    b.data.materials = b.data.materials.filter((m) => m.id !== 'smp-kain');
    const v = validateBackupText(JSON.stringify(b));
    expect(v.ok).toBe(false);
  });
});

describe('Data contoh & bahan', () => {
  it('hapus data contoh sekali klik, bahan yang dipakai produk user tidak ikut terhapus', async () => {
    await saveProduct({
      name: 'Kue user', typeId: 'makanan', batchYield: 1, recipe: [{ materialId: 'smp-tepung', qty: 100, qtyUnit: 'gr', wasteBp: 0 }],
      labor: { mode: 'perUnit', perUnitRp: 0 }, packagingPerUnit: 0, otherCosts: [], pricing: { method: 'margin', value: 4000 },
      rounding: 'none', tiers: { resellerDiscountBp: 2000, grosirDiscountBp: 2500, grosirMinQty: 12 }, notes: '',
    }, database);
    const r = await deleteSampleData(database);
    expect(r.products).toBe(6);
    expect(await database.products.count()).toBe(1);
    expect(await database.materials.get('smp-tepung')).toBeTruthy();
    expect(await database.materials.get('smp-kain')).toBeUndefined();
    expect(await database.overheads.count()).toBe(0);
  });

  it('update harga bahan tercatat di riwayat & memicu alert produk terdampak', async () => {
    const res = await saveMaterial({ id: 'smp-kain', name: 'Kain cotton combed 30s', unit: 'meter', pricePerUnit: 90000 }, database);
    const hist = await database.priceHistory.where('materialId').equals('smp-kain').toArray();
    expect(hist.map((h) => h.price)).toEqual([45000, 90000]);
    // Harga kain dobel: kaos tetap di harga rekomendasi (ikut HPP) -> tidak terdampak karena tidak ada currentPrice.
    expect(res.affected).toEqual([]);
    // Set harga jual tetap lalu naikkan lagi -> terdampak
    const kaos = (await database.products.get('smp-p-kaos'))!;
    await database.products.put({ ...kaos, currentPrice: 140000 });
    const res2 = await saveMaterial({ id: 'smp-kain', name: 'Kain cotton combed 30s', unit: 'meter', pricePerUnit: 95000 }, database);
    expect(res2.affected.map((a) => a.id)).toEqual(['smp-p-kaos']);
    expect(res2.affected[0].suggested).toBeGreaterThan(140000);
  });

  it('bahan yang dipakai produk tidak bisa dihapus', async () => {
    const r = await deleteMaterial('smp-kain', database);
    expect(r.ok).toBe(false);
    expect(r.usedBy).toContain('Kaos sablon (contoh)');
  });
});

describe('Pengingat backup', () => {
  const day = 86_400_000;
  it('lebih dari 7 hari sejak backup terakhir -> ingatkan', () => expect(needsBackupReminder(0, 0, 8 * day)).toBe(true));
  it('baru 3 hari -> tidak', () => expect(needsBackupReminder(0, 0, 3 * day)).toBe(false));
  it('belum pernah backup, data dibuat 10 hari lalu -> ingatkan', () => expect(needsBackupReminder(null, 0, 10 * day)).toBe(true));
});
