import { ChevronRight, Database, HelpCircle, Info, RefreshCw, Settings, ShieldCheck } from 'lucide-react';
import type { AppData } from '../hooks/data';
import { Screen, useToast } from '../ui/kit';
import { back, go } from '../hooks/route';
import { lastBackupLabel } from './backup/BackupScreen';

export function Menu({ data }: { data: AppData }) {
  const toast = useToast();
  const items = [
    { icon: ShieldCheck, label: 'Backup & pulihkan', sub: `Backup terakhir: ${lastBackupLabel(data.settings.lastBackupAt)}`, to: 'backup' },
    { icon: Settings, label: 'Pengaturan', sub: 'Overhead, channel, pajak, batas margin, jenis produksi', to: 'pengaturan' },
    { icon: Database, label: 'Tentang data kamu', sub: 'Data ada di HP ini. Baca sebelum hapus data browser', to: 'tentang-data' },
    { icon: HelpCircle, label: 'Cara pakai & install', sub: 'Panduan iPhone & Android', to: 'bantuan' },
  ];
  const checkUpdate = async () => {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (!reg) return toast('Service worker belum aktif');
    await reg.update().catch(() => {});
    toast(reg.waiting || reg.installing ? 'Versi baru ditemukan, ketuk Perbarui' : 'Kamu sudah pakai versi terbaru');
  };
  return (
    <Screen title="Menu" onBack={() => back('produk')}>
      <div className="stack-lg">
        <div className="menu-list">
          {items.map((it) => (
            <button key={it.to} className="list-item" onClick={() => go(it.to, { replace: true })}>
              <span className="type-icon" style={{ background: 'var(--primary-soft)', color: 'var(--primary)' }}><it.icon size={20} /></span>
              <span className="grow"><span className="bold" style={{ display: 'block' }}>{it.label}</span><span className="tiny muted">{it.sub}</span></span>
              <ChevronRight size={18} className="muted" />
            </button>
          ))}
        </div>
        <div className="card stack center">
          <div className="row" style={{ justifyContent: 'center' }}><Info size={16} /><b>HargaPas v{__APP_VERSION__}</b></div>
          <div className="tiny muted">build {__APP_BUILD__}</div>
          <button className="btn btn-ghost btn-sm" onClick={checkUpdate}><RefreshCw size={16} /> Cek pembaruan</button>
          <p className="tiny muted">Gratis, tanpa iklan, tanpa server. Data tidak pernah meninggalkan HP kamu.</p>
        </div>
      </div>
    </Screen>
  );
}
