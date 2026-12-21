# HargaPas – Kalkulator Harga Jual

**Harga pas, cuan jelas.** Aplikasi gratis untuk UMKM: hitung **HPP per unit** dan **harga jual** produk.
Bisa dipakai di iPhone, Android, dan laptop. Tanpa login, tanpa server, bisa **offline**.

👉 Buka app: **https://anungbowie.github.io/hargapas/**

Cocok untuk 6 jenis produksi (bisa ditambah sendiri):
makanan & minuman · garmen & jahit · kerajinan handmade · percetakan & sablon · manufaktur & assembly · jasa.

---

## 1. Install ke layar utama

Cukup sekali buka link di atas, lalu:

**iPhone / iPad (Safari)**
1. Buka link di **Safari**. Kalau link terbuka di dalam WhatsApp/Instagram, ketuk ⋯ lalu "Buka di Safari".
2. Ketuk tombol **Bagikan** (kotak dengan panah ke atas).
3. Pilih **Tambah ke Layar Utama**, lalu **Tambah**.

**Android (Chrome)**
1. Buka link di **Chrome**.
2. Ketuk menu **⋮** di kanan atas.
3. Pilih **Install app** atau **Tambahkan ke layar utama**.

Setelah itu buka HargaPas dari ikon di layar utama. App tetap jalan tanpa internet.

> **Penting untuk iPhone:** data di Safari dan data di app layar utama itu **terpisah**. Produk yang kamu isi di Safari tidak muncul otomatis di ikon layar utama. Jadi **pasang dulu ke layar utama, baru isi data**, dan pakai selalu dari ikon.
>
> HargaPas membantu ini secara otomatis:
> - Kalau dibuka di Safari biasa (bukan dari ikon), muncul **banner kuning di paling atas**: *"Untuk iPhone: ketuk Bagikan > Tambah ke Layar Utama DULU, baru isi data. Data di Safari dan di ikon layar utama tersimpan terpisah."* Banner bisa ditutup (✕), tapi muncul lagi saat app dibuka ulang di Safari.
> - Perkenalan awal di iPhone/Safari punya langkah **"Pasang ke Layar Utama dulu"** sebelum langkah isi data contoh. Tombol "Lewati" tidak melompati langkah ini.
> - Kalau dibuka dari Chrome/Instagram/WhatsApp di iPhone, banner juga mengingatkan untuk membuka link di Safari.

### Terlanjur isi data di Safari? Pindahkan dalam 3 langkah

1. **Di Safari:** buka HargaPas → menu ⋮ → **Backup & pulihkan** → **Backup & bagikan** → pilih **Simpan ke File** (atau kirim ke WhatsApp/chat diri sendiri).
2. **Pasang & buka app:** ketuk **Bagikan** → **Tambah ke Layar Utama** (kalau belum), lalu buka **HargaPas dari ikon**.
3. **Di app layar utama:** menu ⋮ → **Backup & pulihkan** → **Pilih file backup** → pilih file dari langkah 1 → **Ya, timpa**.

Panduan yang sama ada di app: **Cara pakai → Pindahkan data dari Safari**, atau tombol **"Sudah isi data di Safari? Pindahkan"** di banner. Di app layar utama yang baru dipasang, perkenalan awal punya tombol **"Sudah isi data di Safari? Pindahkan ke sini"**.

### Update ke versi terbaru
App memeriksa versi baru otomatis saat dibuka (perlu internet). Kalau ada, muncul tulisan **"Versi baru tersedia"** → ketuk **Perbarui**. Bisa juga cek manual: menu ⋮ → **Cek pembaruan**. Data kamu tidak hilang saat update.

## 2. Cara pakai singkat

1. **Pengaturan** (menu ⋮): isi overhead bulanan (sewa, listrik, internet, penyusutan alat) dan target produksi per bulan. Cek fee channel jualan (Shopee, Tokopedia/TikTok Shop, dll.).
2. **Bahan**: masukkan bahan baku dan harga per satuan (kg, gram, liter, ml, pcs, meter). Gram↔kg dan ml↔liter dikonversi otomatis. Bisa juga import dari Excel/CSV.
3. **Tambah produk**: ikuti langkahnya. HPP dan harga jual langsung muncul di bar bawah.
4. **Harga**: lihat ringkasan, simulasi what-if, perbandingan channel, break-even. Lalu **Salin teks WhatsApp**, **Excel**, atau **PDF kartu HPP**.

Data contoh (1 produk per jenis produksi) bisa dihapus sekali klik di **Pengaturan → Data contoh**.

### Tombol Simpan: arti tampilannya

- **Aktif** (warna penuh): ketuk untuk menyimpan.
- **Menyimpan…** dengan ikon berputar: sedang menyimpan; tunggu sebentar, ketukan kedua diabaikan supaya data tidak dobel.
- **Pudar**: belum bisa disimpan, dan **alasannya selalu tertulis tepat di bawah tombol** (mis. "Isi nama bahan dulu.").
- **Kotak merah di bawah tombol**: penyimpanan gagal (mis. memori HP penuh, atau koneksi penyimpanan terputus setelah app lama di latar belakang). Isian tidak hilang dan tombol aktif lagi, jadi tinggal ketuk **Simpan** sekali lagi. App otomatis mencoba menyambung ulang satu kali.

Menambah bahan dari dalam form produk (tombol **Bahan baru**) langsung memasukkan bahan itu ke resep; tinggal isi jumlah pakainya.

### Cara mengetik angka
- Rupiah: `12500` atau `12.500` (titik = pemisah ribuan).
- Desimal (jumlah pakai, jam, persen): pakai **koma**, mis. `1,25` meter atau `0,5` jam. Satu titik juga dibaca desimal (`0.25` = 0,25) karena keyboard iPhone kadang hanya punya titik.
- Saat mengetik, di bawah kolom muncul **"Dibaca sebagai …"**. Cek di situ kalau ragu.

### Tier harga vs harga per channel
- **Tier harga** (eceran / reseller / grosir) = harga eceran dikurangi diskon. Ini harga yang kamu kasih ke reseller atau pembeli grosir. App mengecek apakah masih untung.
- **Harga per channel** = harga yang harus dipasang di channel itu (mis. Shopee) supaya **margin bersihmu tetap sesuai target** setelah fee, voucher, diskon, dan biaya per order. Makanya angkanya lebih tinggi dari harga eceran.

### Markup vs margin
- **Markup** dihitung dari HPP. HPP Rp 10.000, markup 50% → harga **Rp 15.000**.
- **Margin** dihitung dari harga jual. HPP Rp 10.000, margin 50% → harga **Rp 20.000**.

### Rumus yang dipakai
| Hitungan | Rumus |
|---|---|
| HPP / unit | bahan × (1 + susut%) + tenaga kerja + kemasan + biaya lain + setup ÷ jumlah order + jam mesin + alokasi overhead |
| Markup | harga = HPP × (1 + markup%) |
| Target margin | harga = HPP ÷ (1 − margin%) |
| Target laba | harga = HPP + laba |
| Harga per channel | (HPP + biaya tetap per order) ÷ (1 − fee% − voucher% − diskon% − pajak% − margin%). Kalau penyebut ≤ 0 muncul peringatan, bukan angka. |
| PPN 11% (kalau PKP) | ditambahkan di atas harga (dibayar pembeli) |
| Break-even | biaya tetap bulanan ÷ (harga − biaya variabel per unit) |
| Pembulatan | selalu ke atas: kelipatan 500, 1.000, atau psikologis xx.900 |

Uang dihitung dalam rupiah bulat dan persen dalam basis point, bukan angka pecahan komputer (float). Jadi tidak ada selisih "Rp 0,0000001".

## 3. Backup & pindah HP (PENTING)

Data **hanya tersimpan di HP ini** (di memori browser). Kalau data Safari/Chrome dihapus, HP di-reset, atau ganti HP, data hilang **kecuali kamu punya backup**.

- **Backup**: menu ⋮ → **Backup & pulihkan** → **Backup & bagikan**. Kirim file `.json` ke WhatsApp (chat ke diri sendiri), Google Drive, atau email. Di laptop: **Unduh file backup**.
- **Pulihkan / pindah HP**: buka app di HP baru → menu ⋮ → **Backup & pulihkan** → **Pulihkan dari file** → pilih file `.json`. App menampilkan isi file dan minta konfirmasi sebelum menimpa data.
- App mengingatkan kalau sudah **lebih dari 7 hari** belum backup.
- File yang rusak atau bukan backup HargaPas ditolak. Data lama tetap aman.

## 4. Menambah jenis produksi baru

Menu ⋮ → **Pengaturan** → **Jenis produksi** → **Tambah jenis produksi**.
Isi nama (mis. "Kosmetik"), pilih ikon & warna, centang komponen biaya yang perlu muncul di form (bahan, tenaga kerja, jam mesin, kemasan, biaya lain, biaya setup), pilih cara hitung tenaga kerja default, dan nama satuan hasil (pcs / porsi / job). Selesai, jenis baru langsung bisa dipilih saat tambah produk.

## 5. Import bahan dari Excel/CSV

File `.xlsx` atau `.csv` dengan 3 kolom: **nama, satuan, harga**.

| nama | satuan | harga |
|---|---|---|
| Tepung terigu | kg | 12000 |
| Kain katun | meter | 45000 |

Bahan yang namanya sudah ada akan diperbarui harganya (tercatat di riwayat harga). Baris yang salah ditandai dan dilewati.

## 6. Privasi

- Tidak ada akun, tidak ada server, tidak ada iklan, tidak ada pelacakan.
- App tidak mengirim data ke mana pun. Satu-satunya koneksi internet adalah memuat file app ini dari GitHub Pages.
- Kamu bisa cek: setelah dibuka sekali, matikan internet, app tetap jalan normal.

---

## Untuk pengembang

Stack: Vite + React + TypeScript, vite-plugin-pwa (Workbox), Dexie (IndexedDB, database `hargajual_app`), zod, decimal.js-light, write-excel-file / read-excel-file, jsPDF.

```bash
npm ci
npm test          # unit test rumus, data, backup
npm run build     # hasil di dist/
npm run preview   # http://localhost:4173/hargapas/
# uji di browser (butuh Playwright + Chromium, server preview menyala):
node e2e/smoke.cjs   # alur utama
node e2e/ios.cjs     # banner Safari iPhone, onboarding, pindah data Safari → layar utama
node e2e/bahan-berulang.cjs  # Android: 5+5 bahan berturut-turut (sheet & tab Bahan), keyboard terbuka, gagal simpan, reload
node e2e/form-berulang.cjs   # Android: overhead, channel, jenis produksi, produk/tier, edit bahan 3x berturut-turut
```

- Deteksi iPhone/iPad dan mode layar utama ada di `src/pwa/platform.ts` (fungsi murni, diuji dengan user agent nyata di `src/pwa/__tests__/platform.test.ts`). iPadOS terdeteksi walau mengaku Mac (lewat layar sentuh); mode layar utama dari `navigator.standalone` atau `display-mode: standalone`.
- Rumus murni ada di `src/domain/` dengan unit test di `src/domain/__tests__/`, termasuk kasus wajib Kue, Kaos, dan error potongan ≥ 100%.
- Setiap push ke `main`, GitHub Actions menjalankan typecheck → unit test → build → cek dist → deploy ke GitHub Pages. Kalau test gagal, deploy tidak jalan.
- Kalau nama repo berubah, ganti konstanta `REPO` di `vite.config.ts` dan `BASE` di `scripts/check-dist.mjs`.
- Hasil audit: lihat [AUDIT.md](AUDIT.md).

Lisensi: MIT.
