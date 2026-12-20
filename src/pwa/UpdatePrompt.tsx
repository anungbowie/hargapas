import { useEffect } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { RefreshCw } from 'lucide-react';

/** Banner "Versi baru tersedia" + tombol Perbarui. Cek update tiap 30 menit & saat app dibuka lagi. */
export function UpdatePrompt() {
  const { needRefresh: [needRefresh, setNeedRefresh], offlineReady: [offlineReady, setOfflineReady], updateServiceWorker } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      if (!reg) return;
      const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
      setInterval(check, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
    },
  });
  useEffect(() => {
    if (offlineReady) { const t = setTimeout(() => setOfflineReady(false), 4000); return () => clearTimeout(t); }
  }, [offlineReady, setOfflineReady]);

  if (!needRefresh && !offlineReady) return null;
  return (
    <div className="toasts" style={needRefresh ? { top: 'auto', bottom: 'calc(90px + var(--safe-bottom))', zIndex: 95 } : { zIndex: 95 }}>
      <div className="toast" role="status" style={{ justifyContent: 'space-between' }}>
        {needRefresh ? (
          <>
            <span>✨ Versi baru tersedia</span>
            <span className="row">
              <button className="btn btn-sm" style={{ background: 'transparent', color: 'inherit', minHeight: 38 }} onClick={() => setNeedRefresh(false)}>Nanti</button>
              <button className="btn btn-lime btn-sm" style={{ minHeight: 38 }} onClick={() => updateServiceWorker(true)}><RefreshCw size={16} /> Perbarui</button>
            </span>
          </>
        ) : <span>✅ App siap dipakai offline</span>}
      </div>
    </div>
  );
}
