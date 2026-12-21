# Audit HargaPas – Kalkulator Harga Jual

**Tanggal:** 20 Desember 2026
**Auditor:** subagent independen (Claude). Auditor **tidak menulis kode aplikasi**; tidak ada file di `src/`, `public/`, `index.html`, `vite.config.ts`, `package.json`, atau `.github/` yang diubah. Skrip audit ada di `audit/`, bukti di `audit-artifacts/`. Tidak ada commit/push.

## Lingkungan

| Item | Nilai |
|---|---|
| OS / Node | Linux (container cloud), Node v22.23.5 |
| Commit yang diaudit | `5352794` (HEAD; `dist/` di-build ulang dari source saat audit dengan `npm run build`) |
| Build lokal | `vite preview` di `http://localhost:4173/hargapas/` |
| Build live | `https://anungbowie.github.io/hargapas/` (GitHub Pages, commit `5352794`, diakses lewat proxy sesi) |
| Browser uji | Playwright Chromium 1243 (headless), emulasi mobile 390×844 kecuali disebut lain |
| Lighthouse | 13.9.1, emulasi mobile default, Chrome `/opt/pw-browsers/chromium-1243/chrome-linux64/chrome` |
| axe-core | 4.14.1 (dipasang di `/tmp/axe`, di luar repo, diinjeksi dengan `bypassCSP`) |

### Skrip & artefak
| Skrip | Isi | Output |
|---|---|---|
| `audit/recompute.mjs` | Implementasi ulang rumus dari spesifikasi (BigInt rasional, **tanpa** import `src/`) | `audit-artifacts/recompute.json` |
| `audit/compare.ts` | Bandingkan recompute vs fungsi asli app + edge case + sweep 20.000 kombinasi. Build: `npx rolldown audit/compare.ts -p node -f esm -o audit/.build/compare.mjs && node audit/.build/compare.mjs` | `audit-artifacts/compare.json` |
| `audit/ui-flows.cjs` | Alur UI lengkap (bahan, produk, harga, simulasi, WA, Excel, PDF, backup, restore, file rusak, offline, XSS, request eksternal) | `audit-artifacts/ui-flows/` |
| `audit/layout.cjs` | Screenshot 4 viewport × 7 layar, overflow, teks terpotong, inputmode, tap target, axe | `audit-artifacts/layout/` |
| `audit/pwa-check.cjs <url>` | Manifest, ikon, SW, precache, deep link, offline, 404, origin eksternal | `audit-artifacts/pwa/localhost/`, `audit-artifacts/pwa/anungbowie_github_io/` |
| `audit/update-flow.cjs` | Alur update PWA dengan dua salinan `dist` (v1 → v2) di server lokal :4181 | `audit-artifacts/update-flow/` |
| `audit/perf.cjs` | Seed 500 bahan + 200 produk ke IndexedDB, ukur render & interaksi (tanpa throttle dan CPU 4×) | `audit-artifacts/perf/perf.json` |
| Lighthouse | lokal & live | `audit-artifacts/lighthouse/{local,live}.report.{json,html}` |
| npm audit / lisensi | | `audit-artifacts/security/` |
| Output build | | `audit-artifacts/build-output.txt` |

---

## Hasil per area

| Area | Cek | Hasil | Bukti | Perbaikan |
|---|---|---|---|---|
| 1. Rumus | Unit test `npm test` | LULUS | 5 file, **111/111 test lulus** (vitest 5.1.2, 329 ms) | – |
| 1. Rumus | Typecheck `npx tsc -b` | LULUS | exit code 0 | – |
| 1. Rumus | e2e bawaan `node e2e/smoke.cjs` | LULUS | 18/18 PASS | – |
| 1. Rumus | S1 Kue (bahan 8.000 susut 5%, tenaga 2.000, kemasan 1.500, overhead 1.000, margin 40%) | LULUS | Independen = app: HPP **12.900**, harga **21.500**, Shopee 8%+2% **25.800** (margin bersih 40,000%). UI: sticky bar "Rp 12.900 / Rp 21.500", detail Shopee "Rp 25.800 · potongan Rp 2.580 · diterima Rp 23.220 · laba Rp 10.320 · 40%" (`audit-artifacts/ui-flows/S1-kue-form.png`, `S1-kue-detail.png`) | – |
| 1. Rumus | S2 Kaos (kain 1,2 m @45.000 susut 10%, jahit 15.000, setup 150.000/50, margin 40%) | LULUS | Independen = app: HPP **77.400**, harga **129.000**, reseller −20% **103.200** (laba 25.800, margin 25%, status Sehat). UI sticky bar & tabel tier sama (`S2-kaos-detail.png`) | – |
| 1. Rumus | S3 Rajut: yield 4/batch, 120 gr @120.000/kg susut 5%, 3 jam × 20.000, overhead per jam 1.750.000/200 jam, margin 35%, bulat 1.000 | LULUS | HPP eksak 26.342,5 → **26.343** (half-up), harga mentah 40.528 → **41.000**; app sama | – |
| 1. Rumus | S4 Marketplace: HPP 50.000, fee 6,5% + voucher 2% + Rp 1.000/order, PPh 0,5%, margin 30%, psikologis, PPN 11% | LULUS | Independen = app: 83.607 → **83.900**, +PPN **93.129**, margin bersih 30,21% ≥ 30%. UI detail sama (`S4-tas-detail.png`) | – |
| 1. Rumus | S5 Markup 60% (HPP 30.000 → 48.000; channel Shopee dengan margin setara 37,5%) | LULUS | Shopee 59.524 → r500 **60.000**, margin bersih 37,92% | – |
| 1. Rumus | S6 Target laba Rp, S7 penyebut = 0, S8 Rp 1 triliun | LULUS | S6 Shopee 18.056; S7 app mengembalikan error "Total potongan 30% + target margin 70% = 100% …"; S8 HPP 1.000.000.000.000 → 1.666.666.667.000, Shopee 2.000.000.003.000. `audit-artifacts/compare.json`: **SELISIH skenario: 0** | – |
| 1. Rumus | Konsistensi margin channel ≥ target | LULUS | Sweep 19.919 kombinasi acak (fee/voucher/diskon/PPh/biaya tetap/4 mode bulat): **0 kasus** margin < target; tanpa pembulatan mode kelebihan maks 0,293 bp (≈ target) | – |
| 1. Rumus | Pembulatan (none/r500/r1000/psikologis) | LULUS | 13 kasus spesifikasi (mis. 21.901→22.900, 1→900, 901→1.900) identik app vs independen | – |
| 1. Rumus | Edge: 0, negatif, kosong, NaN, Infinity, penyebut ≤ 0, margin 100% | LULUS | `parseRupiah('')`→"Wajib diisi", `'-1'`→"Tidak boleh negatif", `'NaN'`/`'1e5'`→"Hanya angka", >1 T ditolak; `calcHpp` yield 0/NaN → error; `priceFromMargin(…,10000)` → error; `channelPrice` NaN → error | – |
| 1. Rumus | **Input desimal pakai titik ("0.250")** | **GAGAL** | `parseDecimal('0.250')` = **250**, `'1.250'` = 1250. UI: Jumlah pakai kain "0.250" → "Biaya per batch: Rp 12.375.000", HPP **Rp 12.393.000**; setelah blur field menampilkan "250" (`audit-artifacts/ui-flows/input-0.250.png`) | Lihat Temuan T1 |
| 1. Rumus | Angka hasil di luar batas aman | CATATAN | Rp 1 T × qty 1e9 → HPP 1e21, `Number.isSafeInteger` = false; tidak ada peringatan | T15 |
| 2. Data | JSON export → wipe → import identik | LULUS | 3 produk, 4 bahan, channel/overhead/setting/riwayat: identik (abaikan urutan key) termasuk `lastBackupAt` (`ui-flows/backup1.json` vs `backup2.json`) | – |
| 2. Data | File rusak/salah format tidak merusak data | LULUS | 7 file ditolak dengan pesan (bukan JSON, app lain, skema rusak, versi 99, referensi bahan hilang, file kosong, `[]`); jumlah data sebelum/sesudah sama `{"products":3,"materials":4,"channels":5,"overheads":1}` | – |
| 2. Data | **Backup berisi susut > 100% bisa dipulihkan** | **GAGAL** | UI menerima susut 150% (maxPercent=500), tapi restore file backup sendiri ditolak: "Isi file backup rusak atau tidak lengkap (data.products.2.recipe.0.wasteBp: Too big: expected number to be <=10000)" (`ui-flows/backup-susut150.json`) | T2 |
| 2. Data | Data tetap ada setelah reload | LULUS | 3 kartu produk setelah `page.reload()` | – |
| 2. Data | Excel = layar | LULUS | `xlsx` di-parse (read-excel-file/node): Ringkasan 3 baris cocok dengan tabel layar (HPP, harga, reseller, grosir); Kue Shopee 25800 / laba 10320 / margin 0,4; tidak ada sel `<f>` (formula) (`ui-flows/xlsx-*.json`) | – |
| 2. Data | PDF = layar | LULUS | `pdftotext`: Kaos HPP Rp 78.400, Kue HPP Rp 12.900 / rekomendasi Rp 21.500 / Shopee Rp 25.800; 3 halaman, 5 channel per kartu (`ui-flows/export-pdf.txt`) | – |
| 2. Data | Arti "Reseller" konsisten | CATATAN | Kaos (HPP 78.400) di kartu PDF yang sama: tier **Reseller Rp 104.534** vs channel **Reseller Rp 196.000** | T5 |
| 3. PWA | Manifest (lokal & live) | LULUS | 200 `application/manifest+json`; `start_url`=`scope`=`id`=`/hargapas/`; standalone; theme `#6d28d9`; ikon 192 (192×192), 512 (512×512), maskable 512 (512×512) – ukuran file diverifikasi dari header PNG | – |
| 3. PWA | Service worker aktif (lokal & live) | LULUS | `activated`, controller=true, scope `…/hargapas/`, precache 23 entri unik | – |
| 3. PWA | Offline setelah load pertama (lokal & live) | LULUS | `context.setOffline(true)`: reload `#/harga`, tab baru `#/produk/smp-p-kaos`, `#/bahan`, export Excel & PDF offline tetap jalan (`pwa/*/offline-detail.png`) | – |
| 3. PWA | Base path, tanpa 404, tidak blank, deep link `/hargapas/#/harga` (lokal & live) | LULUS | 0 respons 4xx/5xx, 0 request ke origin lain, 0 error JS; deep link menampilkan "Ringkasan harga" (`pwa/*/deeplink-harga.png`); `scripts/check-dist.mjs` OK | – |
| 3. PWA | Alur update "Versi baru tersedia" → "Perbarui" | LULUS | v1 → v2 (salinan dist, index.html diberi `<meta name="audit-version" content="v2">` + revisi precache diubah): banner muncul, sebelum klik masih v1, klik **Perbarui** → reload, meta = v2, data tetap (6 produk), 0 404 (`update-flow/banner-versi-baru.png`, `setelah-update.png`) | – |
| 3. PWA | Lighthouse lokal | CATATAN | Performance **78**, Accessibility **100**, Best Practices **100**, SEO **100** (FCP 0,8 s, LCP 2,3 s, TBT 50 ms, **CLS 0,461**) | T4 |
| 3. PWA | Lighthouse live | CATATAN | Performance **79**, Accessibility **100**, Best Practices **100**, SEO **100** (FCP 0,9 s, LCP 2,0 s, TBT 10 ms, **CLS 0,462**) | T4 |
| 3. PWA | Kategori PWA Lighthouse | CATATAN | Lighthouse 12+ menghapus kategori PWA (laporan 13.9.1 hanya berisi performance, accessibility, best-practices, seo, agentic-browsing=60). Cek PWA dilakukan manual di baris di atas | – |
| 3. PWA | Isi precache | CATATAN | 29 entri di `sw.js`, 6 duplikat (ikon/manifest dari `includeAssets` + `globPatterns`); 23 unik = 2.019 KiB, termasuk ±390 KB dependensi opsional jsPDF (html2canvas, purify, index.es) yang tidak dipakai | T12 |
| 4. Tampilan | Overflow horizontal dokumen (4 viewport × 7 layar) | LULUS | `scrollWidth == innerWidth` di semua 28 kombinasi (`layout/overflow.json`) | – |
| 4. Tampilan | **Angka di kartu produk terpotong** | **GAGAL** | `.kv-value` ellipsis: 360 px "Rp 15.1…", "Rp 23.5…", "Rp 135.…"; 390 px semua harga 6 digit; juga 768 & 1366 px (7 elemen) (`layout/360x640-produk.png`, `1366x768-produk.png`) | T3 |
| 4. Tampilan | Elemen keluar viewport 360 px | CATATAN | Header: baris "Cara pakai" + tombol menu ⋮ sampai x=369 (> 360) di tab Produk/Bahan/Harga | T9 |
| 4. Tampilan | Judul produk panjang tanpa spasi | LULUS | `h1.screen-title` ellipsis (disengaja), kartu & detail membungkus teks (`layout/*-detail-panjang.png`) | – |
| 4. Tampilan | inputmode angka | LULUS | Semua field rupiah/int `inputmode="numeric"`, persen/desimal `inputmode="decimal"`; field teks tanpa inputmode (`layout/inputs.json`) | – |
| 4. Tampilan | Tap target ≥ 44 px tombol utama | CATATAN | `btn-sm` utama 42 px ("Lanjut: Bahan", "Simpan produk", "Salin WA", "Excel", "PDF HPP"); chip filter 38 px, tombol langkah 38 px, "Cara pakai"/⋮ 40 px, link "Pengaturan" 20 px (`layout/tap-targets.json`) | T7 |
| 4. Tampilan | Kontras & aksesibilitas (axe WCAG 2 A/AA) | CATATAN | 0 pelanggaran kontras. `scrollable-region-focusable` (serious) 2 node di Harga, Detail (tabel `.table-scroll`). Lighthouse a11y 100 (`layout/axe.json`) | T8 |
| 4. Tampilan | Alur utama: tambah bahan, tambah produk, lihat harga, simulasi slider, backup, restore | LULUS | Semua dijalankan di `ui-flows.cjs`; slider bahan +50% → HPP baru Kaos Rp 108.100 (cocok hitung manual 89.100 + 15.000 + 3.000 + 1.000) (`ui-flows/whatif.png`) | – |
| 5. Keamanan | `npm audit` | CATATAN | 4 moderate (glob, minimatch, workbox-build, vite-plugin-pwa) — semuanya dev/build-time | T13 |
| 5. Keamanan | `npm audit --omit=dev` | LULUS | 0 kerentanan | – |
| 5. Keamanan | Dependensi tak terpakai | CATATAN | `@testing-library/react`, `jsdom` tidak diimpor di mana pun (vitest `environment: 'node'`) | T14 |
| 5. Keamanan | Secret scan working tree + `git log -p --all` | LULUS | Tidak ada key/token/password/private key; satu-satunya email: author `anungbowie@users.noreply.github.com` (noreply, aman); `id-token: write` di workflow = izin OIDC Pages, bukan secret | – |
| 5. Keamanan | XSS (UI, WA, PDF, Excel) | LULUS | Nama/catatan/bahan berisi `<img src=x onerror=…>` & `<script>`: tidak dieksekusi (`window.__xss` undefined, tidak ada `img[src=x]`), tampil literal di UI, PDF, Excel (string, bukan formula), WA teks polos | – |
| 5. Keamanan | `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`new Function` | LULUS | `src/`: hanya `src/main.tsx:16` innerHTML string statis (pesan error). `dist/`: tidak ada `eval(`/`new Function`; `innerHTML` hanya di internal React/jsPDF/html2canvas/purify | – |
| 5. Keamanan | Request ke origin eksternal | LULUS | Listener request selama semua alur: hanya `http://localhost:4173` (lokal) / `https://anungbowie.github.io` (live). CSP `connect-src 'self'` | – |
| 5. Keamanan | Lisensi dependensi produksi (79 paket transitif) | LULUS | MIT 57, Apache-2.0 13, BlueOak-1.0.0 3, OFL-1.1 1 (font), MPL-2.0 OR Apache-2.0 1 (dompurify), BSD-3 1, ISC 1, MIT AND Zlib 1, "MIT OR SEE LICENSE IN FEEL-FREE.md" 1 (rgbcolor). **Tidak ada GPL/AGPL/unknown** (`security/licenses-prod.json`) | – |
| 6. Performa | 500 bahan + 200 produk (206 dengan contoh) | LULUS | Tanpa throttle / CPU 4×: render home 108–125 / 389–432 ms; tab Bahan 51/148 ms; tab Harga 70/327 ms; kembali ke Produk 44/193 ms; buka form 32/77 ms; input→sticky bar median 32/32 ms; slider bahan median 33/97 ms (maks 96/149); slider volume ≤ 33/91 ms (`perf/perf.json`). Catatan: headless rAF ±16 ms, jadi 32 ms ≈ 2 frame | – |
| 6. Performa | Ukuran bundle | CATATAN | Muat awal ±174 KiB gzip (index JS 472 KB / 145 KB gz, CSS 22 KB / 7 KB gz, font latin 27 KB). Semua aset 1.539 KiB / 501 KiB gzip; jsPDF 392 KB (lazy). Precache 2.019 KiB | T12 |
| 7. Dokumentasi | README untuk orang awam | CATATAN | Ada: install iPhone & Android, backup/restore, tambah jenis produksi, import, privasi, rumus. Kurang: pemisahan penyimpanan Safari vs ikon layar utama di iOS & risiko data terhapus, cara update ("Versi baru tersedia → Perbarui"), aturan koma desimal, beda tier vs channel Reseller | T16 |

---

## Temuan

### T1 — TINGGI — Angka desimal dengan titik dibaca sebagai ribuan ("0.250" → 250)
- **File:** `src/domain/validate.ts:45` (`/^\d{1,3}(\.\d{3})+$/` → titik dibuang). Dipakai semua field `kind="decimal"` (jumlah pakai, jam kerja, jam mesin, hasil per batch, jam/bulan) di `src/ui/kit.tsx` `NumberField`.
- **Dampak:** biaya diam-diam jadi 1.000×. Keyboard `inputmode="decimal"` di banyak Android menampilkan tombol ".", jadi "0.250 kg" atau "1.500 m" realistis. Setelah blur field menampilkan "250", yang mudah dikira benar.
- **Reproduksi:** buka produk → Edit → langkah Bahan → Jumlah pakai kain (meter) isi `0.250` → "Biaya per batch: Rp 12.375.000", HPP Rp 12.393.000 (harusnya Rp 12.375 per batch). Bukti: `audit-artifacts/ui-flows/input-0.250.png`, `compare.json` (`parseDecimal "0.250" → 250`).
- **Perbaikan:** (1) bagian bulat "0" tidak pernah berarti ribuan: `0.250` → 0,25. (2) Untuk field jumlah/jam, perlakukan satu titik sebagai desimal (`1.250` → 1,25) atau minta konfirmasi ("Maksudnya 1.250 atau 1,25?"). (3) Tampilkan hasil tafsiran di bawah field ("= 0,25 meter"). Tambah unit test untuk `0.250`, `0.5`, `1.250`, `1.000`.

### T2 — TINGGI — Backup tidak bisa dipulihkan kalau ada susut > 100%
- **File:** `src/data/backup.ts:10` (`bp` max 10000) dipakai untuk `recipe.wasteBp` di `src/data/backup.ts:53`; UI mengizinkan susut sampai 500% (`src/features/produk/ProductForm.tsx:254`, `maxPercent={500}`).
- **Dampak:** file backup yang dibuat app sendiri ditolak saat restore → saat pindah HP data hilang.
- **Reproduksi:** Edit produk → Bahan → Susut `150` → Simpan → Backup → Unduh → Pulihkan file itu → pesan "Isi file backup rusak … wasteBp: Too big: expected number to be <=10000". Bukti: `audit-artifacts/ui-flows/backup-susut150.json`, `ui-flows/results.json`.
- **Perbaikan:** skema `wasteBp` max 50000 (selaraskan dengan UI); buat 1 sumber batas (konstanta bersama UI & zod); tambah test "semua nilai maksimum yang diizinkan UI lolos round-trip backup". Periksa juga batas lain dengan cara yang sama.

### T3 — TINGGI — HPP & harga di kartu produk (beranda) terpotong "…"
- **File:** `src/styles/app.css:176` `.kv-value { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }`.
- **Dampak:** angka utama tidak terbaca di layar pertama: 360 px "Rp 15.1…", "Rp 135.…"; 390 px semua harga 6 digit; bahkan 1366 px (grid 3 kolom).
- **Reproduksi:** buka app → "Mulai dengan data contoh" → tab Produk di 360×640 atau 390×844. Bukti: `audit-artifacts/layout/360x640-produk.png`, `390x844-produk.png`, `1366x768-produk.png`, `layout/overflow.json` (`clipped`).
- **Perbaikan:** jangan ellipsis untuk angka; kecilkan font dengan `clamp()`, izinkan wrap, atau susun HPP/Harga/Margin jadi 2 baris (Harga lebar penuh). Tambah tes visual untuk harga 7 digit di 360 px.

### T4 — SEDANG — Lighthouse Performance 78/79 (< 90) karena CLS 0,46
- **Bukti:** `audit-artifacts/lighthouse/local.report.json` dan `live.report.json`: layout shift 0,461 pada `div.container.page-pad`, penyebab `plus-jakarta-sans-latin-wght-normal-*.woff2` (font swap).
- **Reproduksi:** `CHROME_PATH=… npx lighthouse@13 https://anungbowie.github.io/hargapas/ --chrome-flags="--headless=new --no-sandbox"`.
- **Perbaikan:** `<link rel="preload" as="font" type="font/woff2" crossorigin>` untuk font latin, atau `font-display: optional`, atau fallback dengan `size-adjust`/`ascent-override` agar metrik sama; pastikan placeholder loading punya tinggi yang sama dengan layout akhir.

### T5 — SEDANG — Dua arti "Reseller"/"Grosir" yang angkanya sangat berbeda
- **File:** tier `src/domain/tiers.ts` (harga eceran × (1 − diskon)) vs channel bawaan `src/data/seed.ts` (`reseller` diskon 20% masuk penyebut).
- **Bukti:** kartu PDF Kaos (`ui-flows/export-pdf.txt`): "Reseller Rp 104.534 | margin 25%" (tier) dan "Reseller Rp 196.000 | bersih Rp 156.800" (channel). WA mengirim angka tier.
- **Perbaikan:** ganti nama channel bawaan (mis. "Harga katalog reseller (diskon 20%)") atau jelaskan di UI/PDF; pertimbangkan satu sumber harga reseller.

### T6 — (digabung ke T1) — `"1.250"` ambigu
- `parseDecimal('1.250')` = 1250, `parseRupiah('1.2.3')` = 123 (toleran berlebihan). RENDAH. Perbaikan: tolak pola titik yang tidak berkelompok 3 digit untuk rupiah.

### T7 — RENDAH — Beberapa tombol di bawah 44 px
- **Bukti:** `audit-artifacts/layout/tap-targets.json`: `btn-sm` 42 px ("Lanjut: …", "Simpan produk", "Salin WA", "Excel", "PDF HPP", "Atur fee channel"); chip 38 px; tombol langkah 38 px; "Cara pakai"/⋮ 40 px; tautan "Pengaturan" di notice 20 px. (Masih lolos WCAG 2.2 AA 24 px, tidak lolos target 44 px.)
- **Perbaikan:** `min-height: 44px` untuk `.btn-sm` yang berperan sebagai aksi utama, chip, `.step`, `.pill-btn`; padding tautan inline.

### T8 — RENDAH — Tabel scroll horizontal tidak bisa difokus keyboard
- **Bukti:** axe `scrollable-region-focusable` (serious) 2 node di Harga & Detail (`layout/axe.json`).
- **Perbaikan:** `.table-scroll` diberi `tabIndex={0}`, `role="region"`, `aria-label` (mis. "Tabel tier harga").

### T9 — RENDAH — Header melebihi lebar 360 px
- **Bukti:** `layout/overflow.json` (360×640): `div.row` "Cara pakai" right=369, `button.pill-btn.icon` (⋮) right=369 > 360; terlihat terpotong di `layout/360x640-produk.png`.
- **Perbaikan:** `min-width: 0` / `flex-shrink` pada baris header, sembunyikan teks "Cara pakai" (ikon saja) di < 380 px.

### T10 — RENDAH — PDF bisa diam-diam memotong isi (dari kode, belum terjadi di uji)
- **File:** `src/export/pdf.ts:96` (seksi channel dilewati jika `y >= H − 40`), `:99` (channel dibuang jika `y > H − 16`), `:47` (judul maks 2 baris). Dengan 5 channel bawaan semua tercetak.
- **Perbaikan:** tambah halaman lanjutan (`doc.addPage()`) atau catatan "+N channel lain".

### T11 — RENDAH — Teks WA menghapus karakter `_ * ~ \``
- **File:** `src/export/whatsapp.ts:6`. Bukti: nama `…window.__xss…` jadi `window.xss` di `ui-flows/wa.txt`. Nama produk dengan garis bawah/bintang berubah.
- **Perbaikan:** cukup netralkan format (mis. sisipkan zero-width space setelah karakter itu) daripada menghapus.

### T12 — RENDAH — Precache berisi duplikat & kode tak terpakai
- **Bukti:** `dist/sw.js`: 29 entri, 6 duplikat (ikon, favicon, apple-touch-icon, manifest); `html2canvas` 199 KB, `purify` 32 KB, `index.es` 161 KB (dependensi opsional jsPDF `.html()`, tidak dipakai app) ikut di-precache. Total 2.019 KiB.
- **Perbaikan:** hapus `includeAssets` yang sudah tercakup `globPatterns` (atau sebaliknya); `workbox.globIgnores` untuk chunk opsional jsPDF setelah memastikan app tidak memanggilnya.

### T13 — RENDAH — npm audit: 4 moderate (dev saja)
- glob / minimatch lewat workbox-build ← vite-plugin-pwa 2.0.0. Hanya dipakai saat build; produksi 0 kerentanan. Fix yang ditawarkan npm adalah downgrade mayor ke vite-plugin-pwa 1.1.0 — tidak disarankan; tunggu rilis workbox-build yang memperbarui glob, atau pakai `overrides` untuk `glob`/`minimatch` versi aman setelah diuji.

### T14 — RENDAH — devDependencies tak terpakai
- `@testing-library/react`, `jsdom`: tidak ada import, vitest `environment: 'node'`. Hapus atau tambahkan test komponen yang memakainya.

### T15 — RENDAH — Hasil hitung bisa melewati batas angka aman
- `calcHpp` dengan harga Rp 1 T × jumlah 1e9 → HPP 1e21 (`Number.isSafeInteger` false). Input per field sudah dibatasi, tapi hasil perkalian tidak. Perbaikan: peringatan/error jika HPP atau harga > `MAX_RP`.

### T16 — RENDAH — README kurang beberapa hal penting untuk awam
- Tambahkan: (a) di iPhone data di Safari dan di ikon layar utama **terpisah**; pakai satu tempat saja, dan Safari bisa menghapus data situs yang lama tidak dibuka → rajin backup; (b) cara update: muncul "Versi baru tersedia" → ketuk **Perbarui**; (c) pakai koma untuk desimal (0,25) — terutama selama T1 belum diperbaiki; (d) beda "tier Reseller" vs "channel Reseller" (T5).

---

## Checklist tes manual di HP

- [ ] **iPhone Safari → Bagikan → Tambah ke Layar Utama**: ikon (apple-touch-icon 180×180) tampil benar, judul "HargaPas", buka standalone tanpa bar Safari, status bar `black-translucent` tidak menutupi header (notch/Dynamic Island, `viewport-fit=cover`).
- [ ] iPhone: data yang diisi di Safari **tidak** muncul di app layar utama (penyimpanan terpisah) — pastikan README/onboarding menjelaskannya.
- [ ] iPhone **Safari asli**: banner kuning "Untuk iPhone: ketuk Bagikan > …" muncul di paling atas; setelah dipasang dan dibuka dari ikon, banner **tidak** muncul (cek `navigator.standalone` di perangkat nyata).
- [ ] iPhone: onboarding di Safari punya langkah "Pasang ke Layar Utama dulu"; di app dari ikon langkah itu tidak ada dan ada tombol "Sudah isi data di Safari? Pindahkan ke sini".
- [ ] iPhone: alur pindah data nyata — Safari → Backup & bagikan → **Simpan ke File** → buka dari ikon → Pulihkan → pilih file dari app Files → data muncul.
- [ ] iPad (iPadOS mengaku Mac): banner tetap muncul di Safari.
- [ ] iPhone: tutup app 1–2 minggu, buka lagi → data masih ada? (eviction ITP), dan status "penyimpanan permanen" di layar Backup.
- [ ] **Android Chrome**: muncul prompt/menu "Install app", ikon maskable tidak terpotong di launcher (bentuk bulat/squircle), splash memakai `background_color #f6f3ff`.
- [ ] Keyboard nyata: field desimal (Jumlah pakai, Jam kerja) di Gboard/Samsung Keyboard/iOS — tombol desimal "." atau ","? Ketik `0,25` dan `0.25` dan `0.250` (lihat T1); field rupiah keyboard angka saja.
- [ ] **Web Share dengan file**: "Backup & bagikan" → WhatsApp/Drive menerima `.json`; PDF kartu HPP & Excel via share sheet (iOS 15+/Android); batal share tidak memunculkan toast salah.
- [ ] Restore di HP: pilih file `.json` dari WhatsApp/Files/Drive (iOS file picker & Android SAF).
- [ ] "Salin teks WA" lalu tempel di WhatsApp: format tebal/miring benar, emoji 🙏 tampil.
- [ ] Buka PDF di HP (viewer bawaan iOS/Android) dan Excel di Google Sheets/Excel mobile: angka & format Rp benar.
- [ ] Mode pesawat setelah install: semua tab, form, export jalan; buka ulang dari ikon saat offline.
- [ ] Update di perangkat nyata: setelah deploy baru, buka app → banner "Versi baru tersedia" → **Perbarui** (juga saat app di-resume dari background, iOS).
- [ ] Rotasi layar (manifest `orientation: portrait`), font sistem besar (Dynamic Type / Android font scale 130%) — cek kartu produk (T3) dan sticky bar.
- [ ] Gerakan back Android / swipe back iOS di form yang belum disimpan → dialog "Keluar tanpa simpan?".
- [ ] Slider simulasi dengan jari (touch) — nilai bergerak per langkah 5%, tidak ikut menggulir halaman.
- [ ] **Android: bahan baru berulang.** Form Tambah produk → Bahan → "Bahan baru" 5× (mis. Keju kg 57.000). Tiap bahan langsung muncul di resep. Lalu tab Bahan 5× dengan keyboard terbuka.
- [ ] Tombol Simpan: kosongkan nama → tombol pudar + alasan tertulis; isi → aktif; saat simpan → "Menyimpan…"; kalau gagal → kotak merah, isian tetap ada.
- [ ] Pindah ke app lain beberapa menit di tengah form, kembali, lalu Simpan → tersimpan atau kotak merah (tidak boleh diam).
- [ ] Pengaturan: tambah overhead 3× dan channel 3× sambil mengetik cepat → baris baru di bawah/langsung terbuka, nama tidak tercampur.
- [ ] HP low-end (RAM 2–3 GB) dengan ratusan produk: buka tab Harga & geser slider (uji di sini: 327 ms / ≤149 ms pada CPU 4×).

---

## Status akhir

Dicek ulang setelah perbaikan pada commit `039c505` (deploy live sukses, 20 Des 2026).

**Ringkas:** tidak ada temuan KRITIS. Ketiga temuan TINGGI (T1–T3) **sudah diperbaiki dan lulus cek ulang**. Temuan SEDANG/RENDAH juga diperbaiki, kecuali T11 yang sengaja tidak diubah (alasan di tabel).

| Temuan | Tingkat | Status | Perbaikan | Bukti cek ulang |
|---|---|---|---|---|
| T1 `0.250` dibaca 250 | TINGGI | DIPERBAIKI | `parseDecimal`: satu titik = desimal; `0.250` → 0,25; titik berkelompok ≥2 (`1.250.000`) = ribuan. Hint "Dibaca sebagai …" muncul saat mengetik titik/koma | unit test regresi (`validasi-format.test.ts`); `ui-flows`: "Input "0.250" meter dibaca 0,25" (biaya batch Rp 12.375) LULUS lokal & live |
| T2 Backup susut > 100% ditolak | TINGGI | DIPERBAIKI | skema `wasteBp` max 50000 (sama dengan UI 500%) | test "backup susut 500% round-trip"; `ui-flows`: "Backup dari produk dengan susut 150% bisa dipulihkan" LULUS |
| T3 Harga di kartu terpotong "…" | TINGGI | DIPERBAIKI | `.kv-value` boleh turun baris, tanpa ellipsis | `layout.cjs` 360/390/768/1366: 0 elemen angka terpotong (satu-satunya `clipped` = judul layar dengan nama 50 huruf tanpa spasi, disengaja; nama lengkap kini tampil di kartu harga) |
| T4 CLS 0,46 | SEDANG | DIPERBAIKI | penyebab sebenarnya: React memakai ulang `div` loader sebagai kontainer app (bukan hanya font) → loader & app diberi `key` berbeda; render menunggu font maks. 1,2 s | Lighthouse lokal **99/100/100/100** (CLS 0, LCP 2,3 s); live **99/100/100/100** (CLS 0, LCP 2,0 s, TBT 70 ms) — `audit-artifacts/lighthouse-after/` |
| T5 Dua arti Reseller/Grosir | SEDANG | DIPERBAIKI | channel bawaan diganti nama "Channel reseller (diskon 20%)" / "Channel grosir (diskon 25%)" + migrasi Dexie v2 untuk data lama; penjelasan tier vs channel di Detail, Harga, README | `ui-flows` PDF berisi nama channel baru LULUS |
| T6 `1.2.3` diterima | RENDAH | DIPERBAIKI | rupiah: titik harus berkelompok 3 digit, selain itu error jelas | unit test |
| T7 Tombol < 44 px | RENDAH | DIPERBAIKI | `.btn-sm`, chip, langkah, segmented min-height 44 px | `layout.cjs` tap targets |
| T8 Tabel tak bisa difokus | RENDAH | DIPERBAIKI | `.table-scroll` `tabIndex=0`, `role=region`, `aria-label`, gaya fokus | axe: 0 pelanggaran di 7 halaman |
| T9 Header > 360 px | RENDAH | DIPERBAIKI | ikon "Cara pakai" disembunyikan < 380 px, `min-width:0` | `layout.cjs`: tidak ada overflow dokumen di 360×640 |
| T10 PDF bisa memotong isi | RENDAH | DIPERBAIKI | `ensureSpace` → halaman "(lanjutan)"; judul maks 2 baris dengan "..." | `ui-flows` export PDF LULUS |
| T11 WA menghapus `_ * ~ \`` | RENDAH | DITERIMA (tidak diubah) | Karakter itu adalah penanda format WhatsApp; zero-width space bisa ikut tersalin ke tempat lain dan membingungkan. Nama produk jarang memakainya; dampaknya hanya kosmetik di teks WA (PDF/Excel tetap utuh) | – |
| T12 Precache duplikat | RENDAH | DIPERBAIKI | `includeAssets` dihapus, `includeManifestIcons:false`, `globIgnores` html2canvas/purify | `dist/sw.js` 21 entri, 1.796 KiB, tanpa duplikat; `pwa-check` 17/17 live |
| T13 npm audit 4 moderate | RENDAH | DIPERBAIKI | `overrides` glob ^15.0.9 & minimatch ^11.0.19 (build & test lulus) | `npm audit`: **0 kerentanan** |
| T14 devDeps tak terpakai | RENDAH | DIPERBAIKI | `@testing-library/react`, `jsdom` dihapus | build & test lulus |
| T15 Overflow angka | RENDAH | DIPERBAIKI | error jika HPP > Rp 1 T atau harga > `MAX_PRICE` | unit test overflow |
| T16 README kurang | RENDAH | DIPERBAIKI | bagian Safari vs layar utama, update versi, cara mengetik angka, tier vs channel | README |

**Hasil cek ulang lengkap**

| Cek | Lokal | Live (`https://anungbowie.github.io/hargapas/`) |
|---|---|---|
| Unit test (`npm test`, juga di GitHub Actions) | 125/125 LULUS | CI hijau |
| `tsc -b`, `check-dist` | LULUS | – |
| `e2e/smoke.cjs` | 18/18 | 18/18 |
| `audit/ui-flows.cjs` | 49/49 | semua LULUS |
| `audit/pwa-check.cjs` | 17/17 | 17/17 |
| `audit/layout.cjs` + axe | 0 overflow, 0 pelanggaran | – |
| Lighthouse (mobile) | 99 / 100 / 100 / 100 | 99 / 100 / 100 / 100 |
| `npm audit` | 0 kerentanan | – |

**Catatan perubahan skrip auditor:** `audit/ui-flows.cjs` hanya diubah locator-nya — seksi "Tier harga"/"Harga per channel" kini dicari lewat heading (teks penjelasan baru juga memuat kata "Tier harga", memicu strict-mode Playwright), dan regex PDF menerima nama channel baru. Logika cek tidak diubah. `e2e/smoke.cjs`: cek "Tombol simpan nonaktif" kini menunggu satu render (maks. 2 s) karena error didaftarkan lewat effect — sebelumnya kadang dibaca terlalu cepat.

**Belum bisa diuji dari sesi cloud:** perangkat iPhone/Android nyata (install, keyboard, Web Share file, eviction Safari) — lihat checklist tes manual di atas.


---

## Tambahan: penyimpanan iPhone (Safari vs layar utama) — 20 Des 2026

**Masalah:** di iOS, data situs di Safari dan data app yang dipasang ke layar utama tersimpan terpisah. Pengguna yang mengisi data di Safari lalu memasang app akan melihat app kosong, seolah datanya hilang. Ini melengkapi T16 (yang baru menambah penjelasan di README).

**Perbaikan** (commit `736fce8`):
- `src/pwa/platform.ts`: deteksi iOS (termasuk iPadOS yang mengaku Mac, lewat `maxTouchPoints`), mode layar utama (`navigator.standalone` atau `display-mode: standalone/fullscreen`), dan browser iOS non-Safari (Chrome/Firefox/Edge/Instagram/Facebook/LINE/TikTok). Semua fungsi murni.
- Banner di paling atas beranda kalau dibuka di Safari biasa, dengan teks persis: *"Untuk iPhone: ketuk Bagikan > Tambah ke Layar Utama DULU, baru isi data. Data di Safari dan di ikon layar utama tersimpan terpisah."* Banner bisa ditutup, tapi hanya untuk tab itu.
- Onboarding iOS/Safari: langkah "Pasang ke Layar Utama dulu" **sebelum** langkah data contoh, dan "Lewati" tidak melompatinya. Di app layar utama ada tombol "Sudah isi data di Safari? Pindahkan ke sini".
- Cara pakai: panduan 3 langkah "Pindahkan data dari Safari" (`#/bantuan/pindah-safari`), dengan penanda posisi pengguna (Safari / app layar utama). Layar Backup di Safari memberi pengingat.

### Cek ulang area PWA & Data (live `https://anungbowie.github.io/hargapas/`, commit `736fce8`)

| Area | Cek | Hasil | Bukti |
|---|---|---|---|
| Data / PWA | Unit test deteksi platform (UA nyata iPhone/iPad/Mac/Android/Windows, Chrome iOS, Instagram) | LULUS 15/15 (total 140/140) | `src/pwa/__tests__/platform.test.ts`, CI |
| PWA | `e2e/ios.cjs`: banner, posisi, onboarding, Cara pakai, sembunyikan per tab, Android tanpa banner | LULUS 28/28 lokal & live | `audit-artifacts/recheck-ios/ios-live.json` |
| Data | Pindah data Safari → layar utama (2 penyimpanan terpisah): produk dibuat di Safari, tidak ada di layar utama, muncul setelah Pulihkan | LULUS | sama (`e2e/ios.cjs`) |
| PWA | `audit/pwa-check.cjs` live | LULUS 17/17 | `recheck-ios/pwa-check-live.txt` |
| PWA | `audit/update-flow.cjs` (banner "Perbarui") | LULUS 9/9 | `recheck-ios/update-flow.txt` |
| PWA | Lighthouse live (mobile) | **100 / 100 / 100 / 100**, CLS 0, LCP 0,9 s | `recheck-ios/lighthouse-live.json` |
| Data | `e2e/smoke.cjs` live (backup, file rusak ditolak, round-trip) | LULUS 18/18 | `recheck-ios/smoke-live.txt` |
| Data | `audit/ui-flows.cjs` live (7 file rusak ditolak, round-trip identik, susut 150%) | LULUS 49/49 | `recheck-ios/ui-flows-live.txt` |
| PWA | Safari & layar utama iPhone **asli** | CATATAN | Belum bisa dari sesi cloud. Safari diemulasikan di Chromium (UA iPhone + layar sentuh); mode layar utama diemulasikan dengan `navigator.standalone = true`, properti yang sama yang dipasang iOS. Lihat checklist manual. |

### Perubahan pada skrip auditor (keterbukaan)

Skrip versi asli tidak ada di git, karena folder `audit/` baru di-commit setelah diedit. Versi asli direkonstruksi dengan membalik perintah `sed` yang tercatat di sesi kerja. Diff lengkap: `audit-artifacts/recheck-ios/diff-ui-flows.patch` dan `diff-smoke.patch`.

**`audit/ui-flows.cjs`**: hanya locator dan regex yang diubah; nilai yang dicek tidak diubah.

```diff
--- audit/ui-flows.cjs (asli auditor)
+++ audit/ui-flows.cjs (sekarang)
@@ -77,7 +77,7 @@
   await page.getByRole('button', { name: /Simpan produk/ }).click();
   await page.waitForTimeout(400);
   const kaosId = decodeURIComponent(page.url().split('#/produk/')[1] || '');
-  const tierTxt = norm(await page.locator('section', { hasText: 'Tier harga' }).innerText());
+  const tierTxt = norm(await page.locator('section', { has: page.getByRole('heading', { name: 'Tier harga', exact: true }) }).innerText());
   check('UI S2 Kaos detail: reseller (−20%) Rp 103.200 & status bukan Rugi', /Reseller \(−20%\) Rp 103\.200 Rp 25\.800 25%/.test(tierTxt), tierTxt.slice(0, 200));
   await page.screenshot({ path: path.join(OUT, 'S2-kaos-detail.png'), fullPage: true });
 
@@ -115,7 +115,7 @@
   await page.getByRole('button', { name: /Simpan produk/ }).click();
   await page.waitForTimeout(400);
   const tasId = decodeURIComponent(page.url().split('#/produk/')[1] || '');
-  const chTxt = norm(await page.locator('section', { hasText: 'Harga per channel' }).innerText());
+  const chTxt = norm(await page.locator('section', { has: page.getByRole('heading', { name: 'Harga per channel', exact: true }) }).innerText());
   check('UI S4 Tas: Tokopedia/TikTok = Rp 83.900, +PPN Rp 93.129', /Tokopedia \/ TikTok Shop Rp 83\.900 .* Rp 93\.129/.test(chTxt), chTxt.slice(0, 400));
   // margin bersih >= 30%
   const m = chTxt.match(/Tokopedia \/ TikTok Shop Rp 83\.900 Rp ([\d.]+) Rp ([\d.]+) Rp ([\d.]+) ([\d,]+)%/);
@@ -157,7 +157,7 @@
   await page.getByRole('button', { name: /Simpan produk/ }).click();
   await page.waitForTimeout(400);
   const kueId = decodeURIComponent(page.url().split('#/produk/')[1] || '');
-  const chK = norm(await page.locator('section', { hasText: 'Harga per channel' }).innerText());
+  const chK = norm(await page.locator('section', { has: page.getByRole('heading', { name: 'Harga per channel', exact: true }) }).innerText());
   check('UI S1 Kue detail: Shopee (fee 8% + voucher 2%) Rp 25.800 margin 40%', /Shopee Rp 25\.800 Rp 2\.580 Rp 23\.220 Rp 10\.320 40%/.test(chK), chK.slice(0, 300));
   check('XSS: nama/catatan ber-HTML tidak dieksekusi', await page.evaluate(() => window.__xss === undefined && window.__xss2 === undefined && !document.querySelector('img[src="x"]')), '');
   check('XSS: nama tampil sebagai teks literal', (await page.locator('.screen-title, h1').first().innerText()).includes('<img'), '');
@@ -347,7 +347,7 @@
     check('PDF: nama ber-HTML tercetak literal', txt.includes('<img'), '');
     const pages = (txt.match(/\f/g) || []).length;
     const chanCount = (txt.match(/Offline \/ langsung/g) || []).length;
-    check('PDF: semua 5 channel tercetak di tiap kartu', (txt.match(/Grosir\s+Rp/g) || []).length >= 0 && (txt.match(/^\s*Grosir\s+Rp [\d.]+\s+\|\s+bersih/gm) || []).length === 3, `halaman ${pages}, baris channel Grosir: ${(txt.match(/^\s*Grosir\s+Rp [\d.]+\s+\|\s+bersih/gm) || []).length}, Offline: ${chanCount}`);
+    check('PDF: semua 5 channel tercetak di tiap kartu', (txt.match(/Grosir\s+Rp/g) || []).length >= 0 && (txt.match(/^\s*(Grosir|Channel grosir \(diskon 25%\))\s+Rp [\d.]+\s+\|\s+bersih/gm) || []).length === 3, `halaman ${pages}, baris channel Grosir: ${(txt.match(/^\s*(Grosir|Channel grosir \(diskon 25%\))\s+Rp [\d.]+\s+\|\s+bersih/gm) || []).length}, Offline: ${chanCount}`);
   } catch (e) { check('Parse PDF', false, e.stack); }
 
   fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
```

- Locator `section` + `hasText: 'Tier harga'` diganti locator berdasarkan **heading**, karena teks penjelasan baru di section "Harga per channel" juga menyebut "Tier harga". **Bukti perlunya:** skrip asli dijalankan ke build yang benar (tanpa mutasi) berhenti dengan `strict mode violation: locator('section').filter({ hasText: 'Tier harga' }) resolved to 2 elements`.
- Regex PDF menerima nama channel baru "Channel grosir (diskon 25%)" (perbaikan T5). Pesan diagnostiknya ikut diperbarui hari ini; sebelumnya masih memakai regex lama, sehingga info "baris channel Grosir" selalu tertulis 0 walau cek LULUS.

**`e2e/smoke.cjs`**: jeda tunggu maksimal 2 detik (polling tiap 100 ms) sebelum menilai tombol Simpan.

```diff
diff --git a/e2e/smoke.cjs b/e2e/smoke.cjs
index 241ab00..b8cab91 100644
--- a/e2e/smoke.cjs
+++ b/e2e/smoke.cjs
@@ -57,7 +57,11 @@ const check = (name, ok, info = '') => { results.push({ name, ok, info }); conso
   // Input tidak valid tidak boleh lolos
   await page.getByLabel('Target margin').fill('-5');
   check('Input negatif ditolak', await page.getByText('Tidak boleh negatif').isVisible());
-  check('Tombol simpan nonaktif saat ada error', await page.getByRole('button', { name: /Simpan produk/ }).isDisabled());
+  // error didaftarkan lewat effect; beri waktu satu render
+  const simpanBtn = page.getByRole('button', { name: /Simpan produk/ });
+  let disabled = false;
+  for (let i = 0; i < 20 && !disabled; i++) { disabled = await simpanBtn.isDisabled(); if (!disabled) await page.waitForTimeout(100); }
+  check('Tombol simpan nonaktif saat ada error', disabled);
   await page.getByLabel('Target margin').fill('40');
   await page.getByRole('button', { name: /Simpan produk/ }).click();
   await page.waitForTimeout(400);
```

Jeda ini **tidak bisa** membuat cek lulus palsu: polling berhenti saat tombol **nonaktif**. Kalau tombol tetap aktif selama 2 detik, hasilnya FAIL.

### Uji mutasi: fitur sengaja dirusak, tes harus gagal

Setiap mutasi diterapkan ke satu file, di-build ke folder terpisah, dilayani di port lain (hash bundle yang dilayani dicocokkan dengan hasil build), lalu file dikembalikan dengan `git checkout`.

| # | Fitur yang dirusak (file) | Tes | Hasil |
|---|---|---|---|
| M1 | Tombol Simpan mengabaikan error (`ProductForm.tsx`: hapus `errors.count === 0`) | `e2e/smoke.cjs` | **FAIL** "Tombol simpan nonaktif saat ada error", walau sudah menunggu 2 s |
| M2 | Harga tier salah (`compute.ts`: harga + Rp 1.000) | `audit/ui-flows.cjs` (locator Tier harga) | **FAIL** "UI S2 Kaos detail: reseller (−20%) Rp 103.200…", terbaca Rp 104.… dari section yang benar |
| M3 | PPN salah 10% (`channel.ts`) | `audit/ui-flows.cjs` (locator Harga per channel) | **FAIL** "UI S4 Tas: Tokopedia/TikTok = Rp 83.900, +PPN Rp 93.129" |
| M4 | PDF hanya mencetak 4 channel (`pdf.ts`) | `audit/ui-flows.cjs` (regex PDF baru) | **FAIL** "PDF: semua 5 channel tercetak…" (baris Grosir: 0) |
| M5 | Deteksi iPhone dimatikan (`platform.ts`) | `e2e/ios.cjs` + unit test | **FAIL** e2e (langkah pasang hilang) + 5 unit test gagal |
| M6 | Langkah pasang dihapus dari onboarding | `e2e/ios.cjs` | **FAIL** "onboarding punya 4 titik", "Lewati berhenti di langkah pasang" |
| M7 | "Lewati" melompati langkah pasang | `e2e/ios.cjs` | **FAIL** "Lewati berhenti di langkah pasang…" |
| M8 | `navigator.standalone` diabaikan | `e2e/ios.cjs` + unit test | **FAIL** "Layar utama: onboarding 3 langkah", 2 unit test gagal |
| M9 | iPadOS tidak terdeteksi | unit test | **FAIL** 2 test (iPad) |
| M10 | Chrome iOS dianggap Safari | unit test | **FAIL** 1 test |

Catatan: percobaan pertama M2–M4 tidak menghasilkan output. Ternyata server preview M1 masih menempati port, sehingga M2–M4 sempat menguji build yang salah. Hasil itu dibuang; runner diperbaiki (proses vite dimatikan langsung, hash bundle dicek), lalu M2–M4 diulang dengan hasil di atas.

---

## Tambahan: bug "Simpan bahan tidak merespons" di Android — 21 Des 2026

**Laporan:** Android Chrome (app terpasang). Form Tambah produk → langkah Bahan → sheet "Bahan baru". Bahan pertama (kulit lumpia) berhasil. Bahan kedua (Keju, kg, Rp 57.000): Simpan tidak merespons, tidak ada pesan, tombol tampak terang dengan teks gelap.

### Reproduksi (emulasi Android 360×800, touch, UA Chrome Android, keyboard = viewport 360×440)

Diuji pada kode lama (commit `46c80fb`, sebelum perbaikan; skrip yang sama dengan `e2e/bahan-berulang.cjs` dan `e2e/form-berulang.cjs`).

| Yang dicoba di kode lama | Hasil |
|---|---|
| Tab Bahan, 4–5 bahan berturut-turut (keyboard terbuka, ketik per huruf, ketuk cepat, back Android) | Semua tersimpan, tidak terulang |
| Sheet "Bahan baru" di form produk, 5 bahan | Tiap simpan menutup sheet dan masuk IndexedDB, tapi **tidak pernah masuk ke baris resep** (5/5) |
| Mode gelap | Tombol primer aktif memang `#a78bfa` dengan teks `#140a2e` ("terang, teks gelap"). Artinya tombolnya **aktif**, bukan nonaktif |
| App di-background lalu dibuka (CDP freeze/resume), DB dibuka versi lain, mode gelap | Gejala "tidak merespons" tidak muncul |
| Penulisan IndexedDB dibuat gagal (`IDBObjectStore.put` melempar error) | **Gejala persis sama:** tombol tetap aktif, 3 ketukan tidak berbuat apa-apa, sheet tetap terbuka, tidak ada pesan. Hanya ada `unhandledrejection` di konsol |

### Penyebab: mana yang terbukti

| Dugaan | Putusan | Bukti |
|---|---|---|
| Error IndexedDB ditelan | **Terbukti sebagai mekanisme** | Tidak ada `try/catch` di `QuickMaterial.onSave`. Injeksi error mereproduksi gejala persis. Pemicu nyata di HP pengguna **belum terbukti**. Kandidat terkuat: koneksi IndexedDB ditutup Chrome Android setelah app lama di background, atau penyimpanan penuh |
| Bahan baru dicari di data lama (`useLiveQuery` belum ter-update) | **Terbukti** | `addLine` mencari `data.materials` yang belum berisi bahan baru lalu diam-diam keluar. IndexedDB berisi "Gula", dropdown juga, tapi baris resep 0. Pilih manual → 1 |
| Flag saving tidak di-reset | Tidak ada di kode lama | Kode lama memang tidak punya flag saving. Mutasi N1 membuktikan tes baru menangkapnya kalau muncul |
| State sheet dipakai ulang (key sama) | Tidak ada di kode lama | Sheet di-unmount saat ditutup. Mutasi N5 membuktikan tes baru menangkapnya |
| Validasi memakai nilai basi | Tidak terlihat langsung | Ada ras satu frame: status error kolom didaftarkan lewat `useEffect` sesudah layar digambar, jadi tombol bisa nonaktif sesaat setelah mengetik. Sekali terlihat di uji live (ketuk 0 ms). Diperbaiki dengan `useLayoutEffect` |
| Handler klik terikat ke instance lama | Tidak terlihat | – |

### Perbaikan

- **`useSaveAction` + `SaveButton` (`src/ui/kit.tsx`)** dipakai di sheet Bahan baru, editor bahan, editor jenis produksi, dan Simpan produk:
  - tiga status yang selalu jelas: **aktif**, **Menyimpan…** (ikon berputar, tombol terkunci), atau **nonaktif dengan alasan tertulis** di bawah tombol;
  - tiap kegagalan menampilkan kotak merah (`role="alert"`), isian tetap ada, dan tombol kembali aktif (`finally`);
  - kunci `busy` mencegah tersimpan dua kali saat diketuk ganda.
- **`withDbRetry` (`src/data/errors.ts`):** kalau koneksi IndexedDB terputus, DB dibuka ulang lalu dicoba sekali lagi. `friendlyError` menerjemahkan error (penyimpanan penuh, versi lain terbuka, koneksi terputus).
- **Pengaman global:** `unhandledrejection` kini memunculkan toast error, jadi tidak ada lagi kegagalan yang diam.
- **Sheet Bahan baru:** di-mount ulang dengan `key` baru tiap dibuka. `saveMaterial` mengembalikan bahan yang tersimpan, lalu bahan itu langsung ditambahkan ke resep tanpa menunggu `useLiveQuery`.
- **Validasi tanpa jeda:** `TextField` dan `NumberField` mendaftarkan error lewat `useLayoutEffect`.

### Pola serupa di form lain (tiap form 3× berturut-turut, ketik cepat 0 ms dan 150 ms)

| Form | Kode lama | Sesudah perbaikan |
|---|---|---|
| Tambah overhead | **Gagal.** Baris baru muncul di posisi acak (urutan UUID), sehingga ketikan masuk ke baris yang salah ("SewaS tempat 1ewa tempat 2"). Nominal sebenarnya tersimpan benar. Catatan: klaim sementara "nominal tersimpan 0" keliru; locator tesnya salah (`Per bulan` juga cocok dengan "Target produksi per bulan") dan sudah dibetulkan | Baris baru selalu di bawah (`createdAt`), langsung fokus, input memakai state lokal. 3/3 tepat |
| Tambah channel | **Gagal.** Channel baru tidak terbuka. Ketikan tercampur nama bawaan ("Channel baruToko uji 1") | Form channel baru langsung terbuka dan fokus di nama. 3/3 tepat |
| Tambah jenis produksi | Jalan, tapi tombol nonaktif tanpa alasan | Sheet bersih tiap dibuka, alasan tertulis. 3/3 |
| Tambah produk + tier | Jalan | 3/3 |
| Ubah tier | Jalan | 3/3 |
| Ubah bahan (harga) | Jalan | 3/3, riwayat harga 4 entri |

Skor kode lama: `form-berulang` 11/19, `bahan-berulang` berhenti setelah 18 cek (bahan pertama dari sheet tidak masuk resep).

### Tes regresi baru

- **`e2e/bahan-berulang.cjs` (64 cek):**
  - 5 bahan lewat sheet di form produk (2 dengan keyboard terbuka): sheet bersih, alasan nonaktif, status Menyimpan…, sheet tertutup, bahan otomatis masuk baris resep;
  - jalur gagal: error dari injeksi tampil, isian tetap ada, tombol aktif lagi, coba ulang berhasil;
  - ketuk ganda hanya menyimpan 1;
  - status tombol dibaca dalam tugas JS yang sama dengan ketikan;
  - 5 bahan lewat tab Bahan (3 dengan keyboard terbuka);
  - setelah reload: 12 bahan di daftar dan dropdown, dan resep 5 baris tetap utuh.
- **`e2e/form-berulang.cjs` (19 cek):** overhead, channel, jenis produksi, produk + tier, tier, ubah bahan, masing-masing 3×.
- **Unit test (`errors.test.ts`):** `friendlyError`, `isConnectionError`, `withDbRetry`, dan `saveMaterial` mengembalikan bahan. Total 150 unit test.

### Uji mutasi (di salinan repo sekali pakai; repo asli tidak disentuh)

| # | Mutasi | Hasil |
|---|---|---|
| N1 | `setSaving(false)` dihapus (bug yang diminta) | **FAIL** "tombol Simpan kembali aktif", lalu tes macet di bahan berikutnya |
| N2 | Bahan baru dicari di data lama | **FAIL** 5/5 "otomatis masuk baris resep" |
| N3 | Error ditelan | **FAIL** "pesan error terlihat" |
| N4 | Kunci `busy` dihapus | **FAIL** ketuk ganda |
| N5 | Sheet tetap ter-mount, tidak di-reset | **FAIL**: sheet #2 terbuka berisi "Kulit lumpia" |
| N6 | Overhead tanpa urutan | **FAIL** |
| N7 | Input overhead terikat ke nilai DB | **FAIL** |
| N8 | Channel baru tidak dibuka | **FAIL** 3 cek |
| N9 | `useLayoutEffect` dikembalikan ke `useEffect` | Awalnya **lolos** 4/4 (ras satu frame tidak muncul di emulasi). Ditambah cek yang membaca status tombol di tugas JS yang sama dengan ketikan, sekarang **FAIL 3/3** (`state=invalid`) |

### Hasil cek ulang live (`https://anungbowie.github.io/hargapas/`, commit `cc83363`, artefak `audit-artifacts/recheck-android/`)

| Area | Tes | Hasil |
|---|---|---|
| Kegunaan | `bahan-berulang` | 64/64 |
| Kegunaan | `form-berulang` 0 ms (3×) dan 150 ms | 19/19 tiap run |
| Kegunaan | `audit/ui-flows.cjs` | 49/49 |
| Kegunaan | `smoke` | 18/18 |
| Kegunaan | `ios` | 28/28 |
| Kegunaan | `audit/layout.cjs` | Tanpa overflow di 4 viewport. axe: tanpa pelanggaran. Satu-satunya teks terpotong: judul panjang tanpa spasi (ellipsis disengaja) |
| PWA | `pwa-check` | 17/17 |
| PWA | `update-flow` lokal | Semua PASS |
| PWA | Lighthouse mobile | Performance 99, Accessibility 100, Best Practices 100, SEO 100 |
| PWA | Banner update di profil berisi versi lama (v0.1.0 → v0.2.0, lalu build `BsVVf9_P` → `CGncNfIT`) | "Versi baru tersedia" muncul. Perbarui memuat build baru, banner hilang, 6 produk tetap ada |

**Belum terbukti:** pemicu nyata kegagalan di HP pengguna. Yang terbukti adalah mekanismenya (error tertelan) dan bahwa sekarang setiap kegagalan terlihat dan bisa dicoba ulang. Kalau muncul lagi di HP, isi kotak merah di bawah tombol Simpan akan menyebut penyebabnya.
