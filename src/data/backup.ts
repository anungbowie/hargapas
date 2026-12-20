import { z } from 'zod';
import { db, ALL_TABLES, type HargaDB } from './db';
import { UNITS } from '../domain/units';
import { MAX_RP } from '../domain/money';

export const BACKUP_APP = 'hargapas';
export const BACKUP_SCHEMA_VERSION = 1;

const rp = z.number().int().min(0).max(MAX_RP);
const bp = z.number().int().min(0).max(10000);
const qty = z.number().finite().min(0).max(1e9);
const unit = z.enum(UNITS);
const str = (max = 200) => z.string().max(max);
const ts = z.number().int().min(0);
const id = z.string().min(1).max(100);
const rounding = z.enum(['none', 'r500', 'r1000', 'psych']);

const labor = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('perUnit'), perUnitRp: rp }),
  z.object({ mode: z.literal('hourly'), hoursPerBatch: qty, ratePerHour: rp }),
]);

export const settingsSchema = z.object({
  id: z.literal('app'),
  businessName: str(120),
  thinBelowBp: bp,
  minMarginBp: bp,
  defaultMarginBp: bp,
  overheadMethod: z.enum(['perUnit', 'perHour']),
  monthlyUnits: qty,
  monthlyHours: qty,
  pphEnabled: z.boolean(),
  pphBp: bp,
  ppnEnabled: z.boolean(),
  ppnBp: bp,
  defaultRounding: rounding,
  lastBackupAt: ts.nullable(),
  onboardingDone: z.boolean(),
  createdAt: ts,
});

const typeSchema = z.object({
  id, name: str(80), icon: str(30), color: z.string().regex(/^#[0-9a-fA-F]{6}$/), description: str(300),
  sections: z.array(z.enum(['bahan', 'tenaga', 'mesin', 'kemasan', 'biayaLain', 'setup'])).max(6),
  defaultLaborMode: z.enum(['perUnit', 'hourly']), unitLabel: str(30), builtin: z.boolean(), order: z.number().int(),
});

const materialSchema = z.object({ id, name: str(120), unit, pricePerUnit: rp, updatedAt: ts, isSample: z.boolean().optional() });
const historySchema = z.object({ id: z.number().int().optional(), materialId: id, price: rp, unit, changedAt: ts });

const productSchema = z.object({
  id, name: str(120), typeId: id, batchYield: qty,
  recipe: z.array(z.object({ materialId: id, qty, qtyUnit: unit, wasteBp: bp })).max(200),
  labor,
  packagingPerUnit: rp,
  otherCosts: z.array(z.object({ label: str(80), amount: rp, per: z.enum(['unit', 'batch']) })).max(50),
  setup: z.object({ cost: rp, orderQty: qty }).optional(),
  machine: z.object({ hoursPerBatch: qty, ratePerHour: rp }).optional(),
  pricing: z.object({ method: z.enum(['markup', 'margin', 'profit']), value: z.number().int().min(0).max(MAX_RP) }),
  rounding,
  currentPrice: rp.optional(),
  competitorPrice: rp.optional(),
  tiers: z.object({ resellerDiscountBp: bp, grosirDiscountBp: bp, grosirMinQty: qty }),
  notes: str(1000),
  isSample: z.boolean().optional(),
  createdAt: ts, updatedAt: ts,
});

const overheadSchema = z.object({ id, name: str(80), monthlyRp: rp, isSample: z.boolean().optional() });
const channelSchema = z.object({
  id, name: str(60), feeBp: bp, voucherBp: bp, discountBp: bp, serviceFeeRp: rp, shippingSubsidyRp: rp, enabled: z.boolean(), order: z.number().int(),
});

export const backupSchema = z.object({
  app: z.literal(BACKUP_APP),
  schemaVersion: z.number().int().min(1).max(BACKUP_SCHEMA_VERSION),
  exportedAt: z.string(),
  data: z.object({
    settings: z.array(settingsSchema).length(1),
    productionTypes: z.array(typeSchema).max(100),
    materials: z.array(materialSchema).max(20000),
    priceHistory: z.array(historySchema).max(200000),
    products: z.array(productSchema).max(10000),
    overheads: z.array(overheadSchema).max(500),
    channels: z.array(channelSchema).max(100),
  }),
});

export type BackupFile = z.infer<typeof backupSchema>;

export async function exportBackup(database: HargaDB = db): Promise<BackupFile> {
  const data = await database.transaction('r', database.tables, async () => ({
    settings: await database.settings.toArray(),
    productionTypes: await database.productionTypes.toArray(),
    materials: await database.materials.toArray(),
    priceHistory: await database.priceHistory.toArray(),
    products: await database.products.toArray(),
    overheads: await database.overheads.toArray(),
    channels: await database.channels.toArray(),
  }));
  return { app: BACKUP_APP, schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt: new Date().toISOString(), data } as BackupFile;
}

export function backupFileName(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `hargapas-backup-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
}

export type ValidateResult =
  | { ok: true; backup: BackupFile; summary: { products: number; materials: number; exportedAt: string } }
  | { ok: false; error: string };

/** Validasi teks file backup. Tidak menyentuh database. */
export function validateBackupText(text: string): ValidateResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: 'File bukan JSON yang valid. Pastikan memilih file backup HargaPas (.json).' };
  }
  if (!json || typeof json !== 'object' || (json as { app?: unknown }).app !== BACKUP_APP)
    return { ok: false, error: 'Ini bukan file backup HargaPas.' };
  const v = (json as { schemaVersion?: unknown }).schemaVersion;
  if (typeof v === 'number' && v > BACKUP_SCHEMA_VERSION)
    return { ok: false, error: 'File backup ini dari versi app yang lebih baru. Perbarui app dulu, lalu coba lagi.' };
  const r = backupSchema.safeParse(json);
  if (!r.success) {
    const issue = r.error.issues[0];
    return { ok: false, error: `Isi file backup rusak atau tidak lengkap (${issue.path.join('.') || 'root'}: ${issue.message}). Data kamu tidak diubah.` };
  }
  // Cek referensi: resep harus menunjuk bahan yang ada.
  const matIds = new Set(r.data.data.materials.map((m) => m.id));
  const broken = r.data.data.products.find((p) => p.recipe.some((x) => !matIds.has(x.materialId)));
  if (broken) return { ok: false, error: `Produk "${broken.name}" memakai bahan yang tidak ada di file. Data kamu tidak diubah.` };
  return {
    ok: true,
    backup: r.data,
    summary: { products: r.data.data.products.length, materials: r.data.data.materials.length, exportedAt: r.data.exportedAt },
  };
}

/** Timpa seluruh data dengan isi backup, dalam satu transaksi (gagal = tidak ada yang berubah). */
export async function importBackup(backup: BackupFile, database: HargaDB = db): Promise<void> {
  await database.transaction('rw', database.tables, async () => {
    for (const t of ALL_TABLES) await database.table(t).clear();
    const d = backup.data;
    await database.settings.bulkPut(d.settings.map((s) => ({ ...s, onboardingDone: true })));
    await database.productionTypes.bulkPut(d.productionTypes);
    await database.materials.bulkPut(d.materials);
    await database.priceHistory.bulkPut(d.priceHistory);
    await database.products.bulkPut(d.products);
    await database.overheads.bulkPut(d.overheads);
    await database.channels.bulkPut(d.channels);
  });
}

export async function markBackupDone(database: HargaDB = db) {
  const s = await database.settings.get('app');
  if (s) await database.settings.put({ ...s, lastBackupAt: Date.now() });
}

export const BACKUP_REMINDER_DAYS = 7;

export function needsBackupReminder(lastBackupAt: number | null, createdAt: number, now = Date.now()): boolean {
  const ref = lastBackupAt ?? createdAt;
  return now - ref > BACKUP_REMINDER_DAYS * 86_400_000;
}
