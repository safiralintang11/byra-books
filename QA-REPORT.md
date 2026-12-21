# Laporan QA — Byra Books (branch `redesign-simple-admin`)

Tanggal: 19 Des 2026 · Lingkungan: lokal, mode demo (tanpa Supabase), Next.js dev + production build.

## Ringkasan
| Metode | Cakupan | Hasil |
|---|---|---|
| Unit test otomatis (`npm test`) | hitungan uang/OOS/refund, stok, alur pesanan, keamanan RPC, tema, banner, menu, layout beranda, import Excel, kalkulator | **46/46 lulus** |
| E2E otomatis di browser | katalog → keranjang → checkout → lacak → upload bukti → login admin → Lunas → OOS → refund → batal | lulus, 2 bug ditemukan (sudah diperbaiki) |
| Smoke test | 25 halaman pelanggan + admin, termasuk 404 & buku tidak ada | **25/25 tampil, 0 error console** |
| Monkey test | 21 halaman awal, 945 aksi acak (klik, pilih, isi teks aneh: emoji, 5000 karakter, angka minus, SQL, HTML/script) | **0 crash, 0 error** |
| Uji data rusak | JSON pengaturan rusak, injeksi CSS di tema, `<script>` di footer, nomor WA ngawur | toko & admin tetap tampil, tidak ada script yang jalan |
| Keamanan | XSS di nama/catatan pesanan, link bukti bayar, link menu admin | 1 celah ditemukan (sudah diperbaiki) |
| Terjemahan | 273 kunci teks dipakai, dicek di ID & EN | lengkap |
| Production build | `next build` | sukses (22 halaman) |

## Temuan yang SUDAH diperbaiki
1. **[Tinggi · sudah ada sebelumnya] Checkout menerima nomor WA asal-asalan** (mis. "abc"). Pesanan tetap dibuat dan stok terpotong, tapi pelanggan langsung "Pesanan tidak ditemukan" dan tidak pernah bisa melacak. → Sekarang wajib 9–15 angka.
2. **[Tinggi · fitur baru] Pesanan yang sudah dibayar lalu dibatalkan, refund-nya salah.** Dibayar Rp435.000 tapi refund hanya Rp225.000. → Sekarang pesanan batal = refund penuh, di admin maupun Lacak Pesanan (dengan teks khusus "pesanan dibatalkan").
3. **[Sedang-tinggi · sudah ada sebelumnya] Celah XSS lewat link bukti transfer.** Seseorang bisa mengirim link `javascript:` sebagai "bukti bayar" lewat API, yang berjalan saat admin mengklik "Lihat bukti pembayaran". → Link selain http(s) tidak ditampilkan dan admin melihat peringatan.
4. **[Tinggi, kemungkinan besar · sudah ada sebelumnya] Trigger kembalikan stok saat pesanan dibatalkan** memakai nama `i` untuk variabel sekaligus alias tabel. Di PostgreSQL ini biasanya error "column reference is ambiguous", jadi **membatalkan pesanan di produksi kemungkinan gagal**. → Diperbaiki di migrasi 005. Tidak bisa dibuktikan di sini karena tidak ada PostgreSQL lokal.
5. **[Rendah · fitur baru]** Menandai OOS pada pesanan yang sudah dibatalkan mengurangi angka "terjual" dua kali. → Diperbaiki (DB & demo).
6. **[Rendah]** Nomor WA admin yang tidak valid membuat tombol "Chat admin" mengarah ke `wa.me/` kosong. → Tombol WA disembunyikan sampai nomornya benar.
7. **[Kosmetik]** Ringkasan keranjang tertulis "item · 3 item". → Labelnya sekarang "Item".

## Temuan yang BELUM diubah (saran, perlu keputusan)
- **Bucket `proofs` di Supabase:** siapa saja bisa mengunggah file apa saja tanpa batas ukuran, dan bukti transfer bisa dibuka publik lewat link. Saran: batasi tipe/ukuran file dan jadikan bucket privat.
- **Google Analytics** di `app/layout.js` masih memakai ID contoh `G-XXXXXXX`.
- **Jumlah PO tanpa batas:** pelanggan bisa memesan 1.000.000 pcs buku PO.
- **Tombol "Lunas" tidak otomatis mengubah status** ke "Pembayaran Diterima"; admin harus mengubahnya terpisah.
- **Harga di keranjang adalah harga saat buku ditambahkan.** Kalau admin mengubah harga, total akhir mengikuti harga database (aman, hanya bisa beda dari yang terlihat).
- **Pelanggan bisa mengganti bukti transfer kapan saja**, termasuk setelah diverifikasi admin.
- **Validasi nomor WA baru di sisi website.** Sebaiknya ditambahkan juga di fungsi `create_order` database.
- **Proyek belum punya ESLint.**

## Penting sebelum deploy
- Jalankan `byra-books/supabase/migrations/005_oos_refund.sql` di Supabase → SQL Editor (berisi fitur OOS/refund dan perbaikan trigger nomor 4).
- Semua uji di atas memakai mode demo lokal. Supabase asli belum diuji. Setelah migrasi, coba sekali alur: buat pesanan → batalkan → aktifkan lagi.

---

## Update — feedback klien (21 Des 2026)

| # | Feedback | Solusi |
|---|----------|--------|
| 1 | Kode customer dobel (BYR-AU8989-1130) | Satu kode per pelanggan (`BYR-XX0000`), dikenali dari 9 digit terakhir no. WA. Order berikutnya memakai kode yang sama. Lacak pakai kode customer → tampil **semua** pesanan. No. pesanan (BYRA-xxxx) tetap ada sebagai nomor internal. |
| 2 | Tidak ada input DP & sisa bayar otomatis | Checkout: pilihan **DP 50% / Lunas 100%** (DP hanya bila ada buku PO). Admin: kolom "DP / pembayaran masuk", tombol DP 50% & Lunas, tagihan DP, sisa pembayaran dihitung otomatis. |
| 3 | Tidak bisa cancel per judul | Status per buku: **Aktif / Out of stock (refund) / Dibatalkan**. Total & refund dihitung ulang; stok ready dikembalikan bila dibatalkan. |
| 4 | Harga manual per customer (reseller) | Harga satuan tiap buku di pesanan bisa diubah admin (`set_item_price`), total dihitung ulang. |
| 5 | Status order baru | Order Received → Ordered from Publisher/Distributor → In Transit → Arrived at Warehouse → Packed → Shipped, + Cancelled. Data lama dimigrasi otomatis. |
| 6 | Beranda hanya batch SOON & OPEN + riwayat PO | Bagian "Open Batch" di beranda hanya OPEN/SOON. Halaman baru **/batch (Riwayat PO)**: semua batch dengan OPEN/SOON/CLOSED, Pengiriman/ETA, filter jenis PO. Admin Event & PO punya kolom Batch, Status PO (otomatis/manual), Status pengiriman, ETA. |

**Hasil uji:** unit test 55/55 lulus · build produksi OK (23 halaman) · E2E: checkout ulang pelanggan lama → kode tetap BYR-NU8989, DP 50% terhitung, lacak menampilkan 3 pesanan + filter batch; admin ubah harga reseller, batalkan 1 judul, catat DP → total/sisa benar · smoke 16 halaman tanpa error konsol.

**Wajib sebelum deploy:** jalankan `supabase/migrations/005_oos_refund.sql` lalu `006_customer_code_status_batch.sql` di Supabase SQL Editor.

### QA ulang sebelum commit (21 Des 2026)

| Metode | Hasil |
|---|---|
| Uji migrasi di Postgres sungguhan (PGlite): schema → 002…006, data lama status lama, 006 dijalankan 2× | **37/37 cek lulus** — status lama termigrasi, stok tidak berubah, kode customer digabung per nomor WA, create_order/track_order/set_item_status/set_item_price/trigger import benar, hak akses admin ditolak untuk anon |
| Unit test (`npm test`) | **56/56 lulus** |
| E2E customer | lacak pakai no. pesanan lama → otomatis ke kode customer; filter tab/batch/cari; upload bukti per pesanan; nomor salah ditolak; pesan lagi; checkout ready-only tanpa DP; WA tidak valid ditolak; Riwayat PO + filter |
| E2E admin | cari kode customer, filter pembayaran/status, batal seluruh pesanan (stok kembali + refund penuh), refund ditransfer, aktifkan lagi, ongkir, buat batch baru (muncul di beranda), dashboard & laporan & CSV, import Excel (status lama, kode customer) |
| Mobile 375px & bahasa Inggris | tidak ada scroll samping, tidak ada teks Indonesia tersisa |
| Monkey test | 490 aksi acak di 8 halaman: 0 crash, 0 error, 0 NaN; data tetap valid |
| Build produksi | OK (23 halaman) |

**Temuan & perbaikan di QA ini**
1. Nomor WA kosong/pendek (mis. "-" dari import) bisa menggabungkan pelanggan berbeda ke satu kode → sekarang nomor < 6 digit selalu dapat kode sendiri (SQL + demo).
2. Pesan "Bukti pembayaran terkirim" langsung hilang → diperbaiki.
3. Pesanan yang sudah direfund lalu diaktifkan lagi menampilkan sisa bayar Rp0 → hitungan uang sekarang memakai uang bersih (dibayar − refund).
4. Angka "Pesanan belum bayar" di dashboard beda rumus dengan filter di Pesanan → disamakan.
5. Halaman Lacak melebar ke samping di HP → diperbaiki.
6. Teks "- •" saat status pengiriman kosong di Riwayat PO/admin → hanya tampil yang terisi.

**Catatan (tidak diubah):** total nomor kode per 2 huruf awal = 10.000 (cukup untuk toko ini); harga di keranjang tetap disimpan saat ditambahkan, tapi server selalu memakai harga terbaru saat checkout.
