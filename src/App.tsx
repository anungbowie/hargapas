import { useEffect } from 'react';
import { Package, Tag, Wheat } from 'lucide-react';
import { useAppData } from './hooks/data';
import { go, useRoute } from './hooks/route';
import { Header } from './features/Header';
import { ProductList } from './features/produk/ProductList';
import { ProductForm } from './features/produk/ProductForm';
import { ProductDetail } from './features/produk/ProductDetail';
import { MaterialList } from './features/bahan/MaterialList';
import { MaterialEditor } from './features/bahan/MaterialEditor';
import { ImportMaterials } from './features/bahan/ImportMaterials';
import { HargaTab } from './features/harga/HargaTab';
import { SettingsScreen } from './features/pengaturan/Settings';
import { BackupReminder, BackupScreen } from './features/backup/BackupScreen';
import { AboutData } from './features/backup/AboutData';
import { Help } from './features/bantuan/Help';
import { Onboarding } from './features/bantuan/Onboarding';
import { Menu } from './features/Menu';
import { Notice } from './ui/kit';
import { IosInstallBanner } from './pwa/IosInstallBanner';

const TABS = [
  { key: 'produk', label: 'Produk', icon: Package },
  { key: 'bahan', label: 'Bahan', icon: Wheat },
  { key: 'harga', label: 'Harga', icon: Tag },
] as const;

export default function App() {
  const data = useAppData();
  const [r0, r1, r2] = useRoute();
  const tab = r0 === 'bahan' || r0 === 'harga' ? r0 : 'produk';

  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  // key berbeda: layar memuat diganti utuh (bukan dipakai ulang), supaya tidak dihitung sebagai layout shift.
  if (!data) return <div key="loading" className="app" style={{ display: 'grid', placeItems: 'center' }} aria-busy="true"><span className="brand-logo" style={{ width: 64, height: 64, fontSize: 22 }}>Rp</span></div>;

  let overlay: React.ReactNode = null;
  if (r0 === 'produk' && r1 === 'baru') overlay = <ProductForm data={data} />;
  else if (r0 === 'produk' && r1) {
    const p = data.products.find((x) => x.id === r1);
    overlay = p ? (r2 === 'edit' ? <ProductForm key={`e-${p.id}`} data={data} product={p} /> : <ProductDetail data={data} product={p} />) : <NotFound />;
  } else if (r0 === 'bahan' && r1 === 'import') overlay = <ImportMaterials data={data} />;
  else if (r0 === 'bahan' && r1 === 'baru') overlay = <MaterialEditor data={data} />;
  else if (r0 === 'bahan' && r1) {
    const m = data.materials.find((x) => x.id === r1);
    overlay = m ? <MaterialEditor key={m.id} data={data} material={m} /> : <NotFound />;
  } else if (r0 === 'pengaturan') overlay = <SettingsScreen data={data} />;
  else if (r0 === 'backup') overlay = <BackupScreen data={data} />;
  else if (r0 === 'tentang-data') overlay = <AboutData />;
  else if (r0 === 'bantuan') overlay = <Help />;
  else if (r0 === 'menu') overlay = <Menu data={data} />;

  return (
    <div key="app" className="app">
      <div className="container page-pad" aria-hidden={overlay ? true : undefined}>
        <IosInstallBanner />
        <Header data={data} />
        <div className="tabs-wrap">
          <div className="tabs" role="tablist" aria-label="Menu utama">
            {TABS.map((t) => (
              <button key={t.key} role="tab" className="tab" aria-selected={tab === t.key} onClick={() => go(t.key, { replace: true })}>
                <t.icon size={18} /> {t.label}
              </button>
            ))}
          </div>
        </div>
        <main className="stack">
          <BackupReminder data={data} />
          {tab === 'produk' && <ProductList data={data} />}
          {tab === 'bahan' && <MaterialList data={data} />}
          {tab === 'harga' && <HargaTab data={data} />}
        </main>
        <footer className="footer-version">HargaPas v{__APP_VERSION__} · data tersimpan di perangkat ini</footer>
      </div>
      {overlay}
      {!data.settings.onboardingDone && <Onboarding />}
    </div>
  );
}

function NotFound() {
  useEffect(() => { const t = setTimeout(() => go('produk', { replace: true }), 1500); return () => clearTimeout(t); }, []);
  return <div className="screen"><div className="screen-body"><Notice kind="warn">Data tidak ditemukan (mungkin sudah dihapus). Kembali ke beranda…</Notice></div></div>;
}
