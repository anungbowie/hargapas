import { useEffect, useState } from 'react';
import { Download, Share2, Upload, ShieldCheck } from 'lucide-react';
import type { AppData } from '../../hooks/data';
import { backupFileName, markBackupDone, needsBackupReminder } from '../../data/backupMeta';
import type { BackupFile } from '../../data/backup';

const loadBackup = () => import('../../data/backup');
import { requestPersistence } from '../../data/db';
import { canShareFiles, download, shareOrDownload } from '../../export/share';
import { Dialog, Notice, Screen, useToast } from '../../ui/kit';
import { back, go } from '../../hooks/route';
import { iosMode, platform } from '../../pwa/platform';

export function lastBackupLabel(ts: number | null): string {
  if (!ts) return 'Belum pernah';
  const days = Math.floor((Date.now() - ts) / 86_400_000);
  const d = new Date(ts).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  return days === 0 ? `Hari ini (${d})` : `${days} hari lalu (${d})`;
}

export function BackupScreen({ data }: { data: AppData }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<{ backup: BackupFile; summary: { products: number; materials: number; exportedAt: string } } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [persist, setPersist] = useState<string>('…');
  const shareable = canShareFiles();
  useEffect(() => { requestPersistence().then(setPersist); }, []);

  const makeFile = async () => {
    const { exportBackup } = await loadBackup();
    const b = await exportBackup();
    return new File([JSON.stringify(b, null, 1)], backupFileName(), { type: 'application/json' });
  };
  const onShare = async () => {
    setBusy(true);
    try {
      const res = await shareOrDownload(await makeFile(), 'Backup HargaPas');
      if (res !== 'cancelled') { await markBackupDone(); toast(res === 'shared' ? 'Backup dibagikan ✅' : 'File backup diunduh ✅'); }
    } finally { setBusy(false); }
  };
  const onDownload = async () => {
    setBusy(true);
    try { download(await makeFile()); await markBackupDone(); toast('File backup diunduh ✅'); } finally { setBusy(false); }
  };
  const onPick = async (f?: File) => {
    setError(null);
    if (!f) return;
    if (f.size > 50 * 1024 * 1024) return setError('File terlalu besar untuk backup HargaPas.');
    const { validateBackupText } = await loadBackup();
    const v = validateBackupText(await f.text());
    if (!v.ok) return setError(v.error);
    setPending({ backup: v.backup, summary: v.summary });
  };
  const onRestore = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      const { importBackup } = await loadBackup();
      await importBackup(pending.backup);
      setPending(null);
      toast('Data berhasil dipulihkan ✅');
      go('produk', { replace: true });
    } catch {
      setError('Gagal memulihkan. Data lama tetap utuh.');
    } finally { setBusy(false); }
  };
  const remind = needsBackupReminder(data.settings.lastBackupAt, data.settings.createdAt);

  return (
    <Screen title="Backup & pulihkan" onBack={() => back('produk')}>
      <div className="stack-lg">
        {iosMode(platform()) === 'ios-browser' && (
          <Notice kind="warn">
            Kamu membuka HargaPas di <b>Safari</b>. Untuk memindahkan data ke app layar utama: backup di sini → buka HargaPas dari ikon → <b>Pulihkan dari file</b>.{' '}
            <button className="link-btn" onClick={() => go('bantuan/pindah-safari')}>Lihat 3 langkahnya</button>
          </Notice>
        )}
        <section className="card stack">
          <div className="row"><ShieldCheck color="var(--primary)" /><h2 className="section-title">Backup terakhir</h2></div>
          <p className="bold" style={{ color: remind ? 'var(--rugi)' : 'var(--sehat)' }}>{lastBackupLabel(data.settings.lastBackupAt)}</p>
          <p className="small muted">Data hanya ada di HP ini. Simpan file backup ke WhatsApp (chat ke diri sendiri), Google Drive, atau email minimal seminggu sekali.</p>
          {shareable && <button className="btn btn-lime btn-block" onClick={onShare} disabled={busy}><Share2 size={20} /> Backup & bagikan</button>}
          <button className={`btn ${shareable ? 'btn-soft' : 'btn-lime'} btn-block`} onClick={onDownload} disabled={busy}><Download size={20} /> Unduh file backup (.json)</button>
        </section>

        <section className="card stack">
          <h2 className="section-title">Pulihkan dari file</h2>
          <p className="small muted">Untuk pindah HP atau mengembalikan data. Semua data di HP ini akan <b>diganti</b> isi file backup.</p>
          <label className="btn btn-ghost btn-block" style={{ position: 'relative' }}>
            <Upload size={20} /> Pilih file backup
            <input type="file" accept=".json,application/json" onChange={(e) => { onPick(e.target.files?.[0]); e.currentTarget.value = ''; }} style={{ position: 'absolute', inset: 0, opacity: 0 }} aria-label="Pilih file backup" />
          </label>
          {error && <Notice kind="error">{error}</Notice>}
        </section>

        <section className="card stack">
          <h2 className="section-title">Status penyimpanan</h2>
          <p className="small">{persist === 'persisted' ? '✅ Browser sudah diminta TIDAK menghapus data app ini.' : persist === 'not-persisted' ? '⚠️ Browser belum mengizinkan penyimpanan permanen. Install app ke layar utama supaya lebih aman, dan rajin backup.' : persist === 'unsupported' ? 'ℹ️ Browser ini tidak mendukung penyimpanan permanen. Rajin backup ya.' : 'Memeriksa…'}</p>
          <button className="btn btn-ghost btn-sm" onClick={() => go('tentang-data')}>Baca: tentang data kamu</button>
        </section>
      </div>
      {pending && (
        <Dialog title="Timpa data dengan backup?" onClose={() => setPending(null)}>
          <div className="stack">
            <p className="small muted">File dibuat {new Date(pending.summary.exportedAt).toLocaleString('id-ID')} berisi <b>{pending.summary.products} produk</b> dan <b>{pending.summary.materials} bahan</b>.</p>
            <Notice kind="warn">Data di HP ini sekarang ({data.products.length} produk, {data.materials.length} bahan) akan diganti. Tidak bisa dibatalkan.</Notice>
            <div className="grid-2 mt">
              <button className="btn btn-ghost" onClick={() => setPending(null)}>Batal</button>
              <button className="btn btn-danger" onClick={onRestore} disabled={busy}>Ya, timpa</button>
            </div>
          </div>
        </Dialog>
      )}
    </Screen>
  );
}

export function BackupReminder({ data }: { data: AppData }) {
  if (!needsBackupReminder(data.settings.lastBackupAt, data.settings.createdAt)) return null;
  return (
    <div className="banner" role="status">
      <span style={{ fontSize: 26 }} aria-hidden>💾</span>
      <div className="grow small"><b>Sudah lebih dari 7 hari belum backup.</b><div className="muted">Data cuma ada di HP ini. Backup dulu, cuma 2 detik.</div></div>
      <button className="btn btn-primary btn-sm" onClick={() => go('backup')}>Backup</button>
    </div>
  );
}
