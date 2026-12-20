import { useState } from 'react';
import { Screen, Segmented } from '../../ui/kit';
import { back, go } from '../../hooks/route';

function detectOS(): 'ios' | 'android' {
  return /iphone|ipad|ipod|macintosh/i.test(navigator.userAgent) && 'ontouchend' in document ? 'ios' : 'android';
}

export function Help() {
  const [os, setOs] = useState<'ios' | 'android'>(detectOS);
  return (
    <Screen title="Cara pakai" onBack={() => back('produk')}>
      <div className="stack-lg">
        <section className="card stack">
          <h2 className="section-title">📲 Install ke layar utama</h2>
          <Segmented label="Pilih HP" value={os} onChange={setOs} options={[{ value: 'ios', label: ' iPhone / iPad' }, { value: 'android', label: '🤖 Android' }]} />
          {os === 'ios' ? (
            <ol className="howto">
              <li>Buka link app ini di <b>Safari</b> (bukan dari dalam WhatsApp/Instagram. Kalau terbuka di sana, ketuk ⋯ lalu "Buka di Safari").</li>
              <li>Ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas) di bawah layar.</li>
              <li>Geser ke bawah, pilih <b>Tambah ke Layar Utama</b> (Add to Home Screen).</li>
              <li>Ketuk <b>Tambah</b>. Ikon HargaPas muncul di layar utama, buka dari situ.</li>
            </ol>
          ) : (
            <ol className="howto">
              <li>Buka link app ini di <b>Chrome</b>.</li>
              <li>Ketuk menu <b>⋮</b> di kanan atas.</li>
              <li>Pilih <b>Install app</b> atau <b>Tambahkan ke layar utama</b>.</li>
              <li>Ketuk <b>Install</b>. Buka HargaPas dari ikon di layar utama.</li>
            </ol>
          )}
          <p className="small muted">Setelah dibuka sekali, app bisa dipakai tanpa internet.</p>
        </section>

        <section className="card stack">
          <h2 className="section-title">🚀 Mulai dalam 4 langkah</h2>
          <ol className="howto">
            <li><b>Pengaturan</b>: isi overhead bulanan (sewa, listrik, dll.) dan target produksi per bulan.</li>
            <li><b>Bahan</b>: masukkan bahan baku dan harga per satuan, atau import dari Excel.</li>
            <li><b>Tambah produk</b>: ikuti langkah-langkahnya. HPP dan harga muncul langsung di bar bawah.</li>
            <li><b>Harga</b>: lihat ringkasan, harga per channel, simulasi, lalu salin teks WhatsApp.</li>
          </ol>
        </section>

        <section className="card stack">
          <h2 className="section-title">📚 Istilah penting</h2>
          <p><b>HPP</b> (harga pokok produksi) = total biaya untuk membuat 1 unit: bahan + tenaga kerja + kemasan + biaya lain + bagian overhead.</p>
          <p><b>Markup</b> dihitung dari HPP. HPP Rp 10.000 markup 50% → harga Rp 15.000.</p>
          <p><b>Margin</b> dihitung dari harga jual. HPP Rp 10.000 margin 50% → harga Rp 20.000 (laba Rp 10.000 = 50% dari harga).</p>
          <p><b>Susut / waste</b>: bahan yang terbuang, mis. sisa potongan kain 10%.</p>
          <p><b>Break-even</b>: jumlah unit yang harus terjual per bulan supaya semua biaya tetap tertutup.</p>
          <p className="small muted">Status: 🟢 Sehat (margin ≥ batas tipis) · 🟡 Tipis · 🔴 Rugi (harga di bawah HPP). Batasnya bisa diubah di Pengaturan.</p>
        </section>

        <section className="card stack">
          <h2 className="section-title">💾 Backup & pindah HP</h2>
          <p>Menu ⋮ → <b>Backup & pulihkan</b> → "Backup & bagikan" → kirim ke WhatsApp/Drive. Di HP baru: buka app → Backup → <b>Pulihkan dari file</b>.</p>
          <div className="grid-2">
            <button className="btn btn-primary btn-sm" onClick={() => go('backup')}>Backup</button>
            <button className="btn btn-ghost btn-sm" onClick={() => go('tentang-data')}>Tentang data</button>
          </div>
        </section>
      </div>
    </Screen>
  );
}
