import { db, type HargaDB } from './db';

/** Helper backup ringan (tanpa zod) supaya tidak membesarkan bundle awal. */
export function backupFileName(d = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `hargapas-backup-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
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
