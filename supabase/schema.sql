-- =====================================================================
-- Skema database Web Pembukuan
-- Jalankan sekali di Supabase: SQL Editor -> New query -> tempel -> Run
-- Aman dijalankan ulang (memakai "if not exists" / "or replace").
-- =====================================================================

-- 1. Buku / proyek (contoh: "Pembukuan WiFi Padang")
create table if not exists public.books (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name        text not null,
  client      text,               -- nama pelanggan / pihak yang ditagih
  note        text,
  archived    boolean not null default false,
  created_at  timestamptz not null default now()
);

-- 2. Baris catatan (sama seperti baris di Excel)
create table if not exists public.entries (
  id          uuid primary key default gen_random_uuid(),
  book_id     uuid not null references public.books(id) on delete cascade,
  owner       uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tgl         date,
  uraian      text not null,      -- NAMA BARANG / keterangan transaksi
  unit        numeric,            -- UNIT (boleh kosong)
  harga       numeric,            -- HRG SATUAN (boleh kosong)
  debit       numeric not null default 0,  -- pengeluaran / biaya
  kredit      numeric not null default 0,  -- uang masuk / pembayaran
  ket         text,               -- KET
  urut        bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  created_at  timestamptz not null default now()
);
create index if not exists entries_book_idx on public.entries(book_id, tgl, urut);

-- 3. Profil usaha (dipakai di kop surat tagihan)
create table if not exists public.profiles (
  owner       uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  usaha       text,
  alamat      text,
  telp        text,
  rekening    text,
  tema        jsonb,              -- pilihan tampilan: warna, mode gelap, ukuran huruf
  updated_at  timestamptz not null default now()
);

alter table public.profiles add column if not exists tema jsonb;

-- 4. Keamanan: setiap akun hanya bisa melihat & mengubah datanya sendiri
alter table public.books    enable row level security;
alter table public.entries  enable row level security;
alter table public.profiles enable row level security;

drop policy if exists books_own on public.books;
create policy books_own on public.books
  for all using (owner = auth.uid()) with check (owner = auth.uid());

drop policy if exists entries_own on public.entries;
create policy entries_own on public.entries
  for all using (owner = auth.uid())
  with check (
    owner = auth.uid()
    and exists (select 1 from public.books b where b.id = book_id and b.owner = auth.uid())
  );

drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles
  for all using (owner = auth.uid()) with check (owner = auth.uid());
