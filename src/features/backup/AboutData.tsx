import { Screen } from '../../ui/kit';
import { OnboardIllus } from '../../ui/illustrations';
import { back, go } from '../../hooks/route';

export function AboutData() {
  return (
    <Screen title="Tentang data kamu" onBack={() => back('produk')}>
      <div className="stack-lg">
        <div className="card center" style={{ background: 'linear-gradient(160deg,#4c1d95,#7c3aed)', color: '#fff' }}><div style={{ maxWidth: 220, margin: '0 auto' }}><OnboardIllus step={2} /></div></div>
        <section className="card stack">
          <h2 className="section-title">📱 Data ada di HP ini saja</h2>
          <p>HargaPas tidak punya server dan tidak perlu login. Semua produk, bahan, dan harga tersimpan di <b>memori browser HP ini</b>. Tidak ada yang dikirim ke internet.</p>
        </section>
        <section className="card stack">
          <h2 className="section-title">⚠️ Hati-hati, data bisa hilang kalau…</h2>
          <ul style={{ margin: 0, paddingLeft: '1.2em', display: 'flex', flexDirection: 'column', gap: 6 }}>
            <li>Kamu <b>hapus data/riwayat Safari atau Chrome</b> ("Clear browsing data", "Hapus Riwayat dan Data Situs").</li>
            <li>HP di-reset, hilang, atau ganti HP.</li>
            <li>Di iPhone: app dibuka lewat Safari biasa dan lama tidak dipakai. <b>Install ke layar utama</b> supaya lebih aman.</li>
            <li>Uninstall app dari layar utama (di sebagian HP ikut menghapus data).</li>
          </ul>
        </section>
        <section className="card stack">
          <h2 className="section-title">✅ Biar aman</h2>
          <ol className="howto">
            <li>Install app ke layar utama (lihat <button onClick={() => go('bantuan')} style={{ background: 'none', border: 0, padding: 0, color: 'var(--primary)', fontWeight: 800, textDecoration: 'underline' }}>Cara pakai</button>).</li>
            <li>Backup minimal seminggu sekali. App akan mengingatkan.</li>
            <li>Simpan file backup di WhatsApp/Drive/email. Untuk pindah HP: buka app di HP baru → Backup → Pulihkan dari file.</li>
          </ol>
          <button className="btn btn-primary" onClick={() => go('backup')}>Backup sekarang</button>
        </section>
      </div>
    </Screen>
  );
}
