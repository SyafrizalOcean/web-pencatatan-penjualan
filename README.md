# Web Pembukuan

Web sederhana untuk mengganti pembukuan Excel (format "TANGGAL · NAMA BARANG · UNIT · HRG SATUAN · DEBIT · KREDIT · SALDO · KET").

## Fitur
- **Buku per proyek/pelanggan** (mis. "Pembukuan WiFi Padang"), bisa diarsipkan jika selesai.
- **Untuk siapa saja**: halaman depan, daftar akun, masuk, dan lupa kata sandi. Pengguna baru disambut dengan pilihan buku (Proyek, Toko, Kas harian, …).
- **Input cepat**: tombol besar *Uang keluar* / *Uang masuk* (di HP menempel di bawah layar), cukup isi "untuk apa" dan jumlah. Jumlah bisa ditulis `150rb`, `1,5jt`, `2 juta`, atau ketik 150 lalu tekan *× ribu*. Unit × harga satuan dan keterangan opsional (disembunyikan).
- **Tampilan bisa diatur sendiri** (menu Pengaturan → Tampilan): 10 pilihan warna + warna bebas, mode terang/gelap/ikuti HP, dan ukuran huruf. Tersimpan di browser dan di akun; warna ikut ke file Excel dan PDF tagihan.
- **Semua alat langsung terlihat**: Unduh Excel, Cetak / PDF, Impor Excel, Ubah buku. Filter tanggal/jenis dibuka lewat tombol Filter.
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
Web ini untuk **siapa saja**: setiap orang mendaftar dengan email + kata sandi, lalu punya buku-bukunya sendiri. Data tiap akun terkunci oleh aturan keamanan database (RLS), jadi tidak bisa dilihat akun lain.

1. **Buat project Supabase** di https://supabase.com → New project (region Singapore).
2. Buka **SQL Editor** → New query → tempel isi `supabase/schema.sql` → **Run**.
3. Buka **Project Settings → API**, salin *Project URL* dan *anon public key* ke `assets/config.js`.
4. **Authentication → URL Configuration**: isi *Site URL* dengan alamat web (mis. `https://syafrizalocean.github.io/web-pencatatan-penjualan/`) dan tambahkan alamat yang sama di *Redirect URLs*.
5. **Email** — penting untuk pengguna umum. Server email bawaan Supabase hanya mengirim ke anggota tim project (maks. 2 email/jam), jadi orang lain tidak akan menerima email konfirmasi atau lupa sandi. Pilih salah satu:
   - **Paling mudah:** matikan **Authentication → Sign In / Providers → Email → Confirm email**. Pendaftaran langsung aktif tanpa email. Fitur *Lupa kata sandi* tetap butuh langkah berikutnya.
   - **Lengkap:** pasang SMTP sendiri (mis. Brevo atau Resend, ada paket gratis) di **Authentication → Emails → SMTP Settings**. Setelah itu email konfirmasi dan lupa sandi terkirim ke siapa saja.
6. Di GitHub: **Settings → Pages → Deploy from a branch → `main` / root**.

## Struktur
| File | Isi |
|---|---|
| `index.html` | Semua halaman: masuk, daftar buku, isi buku, pengaturan, dialog |
| `assets/app.js` | Logika: penyimpanan (Supabase / demo), tampilan, impor-ekspor Excel, cetak tagihan |
| `assets/style.css` | Tampilan (responsif HP, mode gelap lewat variabel warna) dan gaya cetak tagihan |
| `assets/theme.js` | Tema pengguna: warna utama, terang/gelap, ukuran huruf (dimuat di `<head>`) |
| `assets/config.js` | Alamat & anon key Supabase |
| `supabase/schema.sql` | Tabel `books`, `entries`, `profiles` (termasuk kolom `tema`) + aturan keamanan (RLS) |
