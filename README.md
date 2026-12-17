# Web Pembukuan

Web sederhana untuk mengganti pembukuan Excel (format "TANGGAL · NAMA BARANG · UNIT · HRG SATUAN · DEBIT · KREDIT · SALDO · KET").

## Fitur
- **Buku per proyek/pelanggan** (mis. "Pembukuan WiFi Padang"), bisa diarsipkan jika selesai.
- **Catat transaksi** dari HP atau laptop: uang keluar (debit) / uang masuk (kredit), unit × harga satuan dihitung otomatis.
- **Semua catatan bisa diubah atau dihapus**: ketuk baris atau tombol *Ubah*.
- **Saldo berjalan** seperti di Excel, plus ringkasan: total keluar, total masuk, sisa tagihan.
- **Cari & saring** per kata, rentang tanggal, atau jenis transaksi.
- **Impor dari Excel lama** (.xlsx/.xls/.csv) — baris judul dicari otomatis, tanggal kosong mengikuti baris sebelumnya, dan saldo dicocokkan dengan kolom SALDO di Excel.
- **Unduh ke Excel yang rapi**: judul, kop berwarna, garis tabel, format angka, baris uang masuk diberi warna, baris jumlah, ringkasan sisa tagihan, siap cetak A4. Kolom SALDO dan JUMLAH berupa rumus, jadi tetap benar kalau angkanya diubah di Excel.
- **Cetak / simpan PDF tagihan** dengan kop usaha, rincian, sisa tagihan, dan nomor rekening (bisa per periode tanggal).
- **Akun login** — setiap akun hanya melihat datanya sendiri.

Teknologi: HTML + CSS + JavaScript biasa (tanpa build), database & login memakai [Supabase](https://supabase.com) (gratis), hosting di GitHub Pages (gratis).

## Mode demo
Jika `SUPABASE_URL` di `assets/config.js` dikosongkan, web berjalan tanpa login dan data disimpan di browser itu saja. Cocok untuk mencoba.

Uji di komputer:
```bash
python3 -m http.server 8000
# buka http://localhost:8000
```

## Memasang versi online (sekali saja)
1. **Buat project Supabase** di https://supabase.com → New project (region Singapore).
2. Buka **SQL Editor** → New query → tempel isi `supabase/schema.sql` → **Run**.
3. Buka **Project Settings → API**, salin *Project URL* dan *anon public key* ke `assets/config.js`.
4. **Authentication → URL Configuration**: isi *Site URL* dengan alamat web (mis. `https://syafrizalocean.github.io/web-pencatatan-penjualan/`).
   Jika tidak ingin konfirmasi email, matikan **Authentication → Providers → Email → Confirm email**.
5. Di GitHub: **Settings → Pages → Deploy from a branch → `main` / root**.
6. Buka web, daftar akun, lalu (opsional) matikan pendaftaran baru di **Authentication → Providers → Email → Enable sign ups** agar orang lain tidak bisa mendaftar.

## Struktur
| File | Isi |
|---|---|
| `index.html` | Semua halaman: masuk, daftar buku, isi buku, pengaturan, dialog |
| `assets/app.js` | Logika: penyimpanan (Supabase / demo), tampilan, impor-ekspor Excel, cetak tagihan |
| `assets/style.css` | Tampilan (responsif HP) dan gaya cetak tagihan |
| `assets/config.js` | Alamat & anon key Supabase |
| `supabase/schema.sql` | Tabel `books`, `entries`, `profiles` + aturan keamanan (RLS) |
