// Pengaturan web. Isi dua nilai Supabase di bawah agar data tersimpan online
// (bisa dibuka dari HP dan laptop dengan akun yang sama).
//
// Jika SUPABASE_URL dikosongkan, web berjalan dalam MODE DEMO:
// tanpa login, data hanya tersimpan di browser perangkat itu saja.
window.CONFIG = {
  SUPABASE_URL: '',        // contoh: 'https://abcdefgh.supabase.co'
  SUPABASE_ANON_KEY: '',   // "anon public" key (aman ditaruh di sini)
  APP_NAME: 'Pembukuan',
};
