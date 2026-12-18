/* Web Pembukuan — vanilla JS, tanpa build.
 * Data: Supabase (online) atau localStorage (mode demo, jika SUPABASE_URL kosong).
 */
(() => {
'use strict';

const CFG = window.CONFIG || {};
const DEMO = !CFG.SUPABASE_URL;
const XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

/* ---------- Format ---------- */
const BULAN = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const num = n => (n < 0 ? '-' : '') + Math.abs(Math.round(n || 0)).toLocaleString('id-ID');
const rp = n => (n < 0 ? '-Rp ' : 'Rp ') + Math.abs(Math.round(n || 0)).toLocaleString('id-ID');
const fdate = s => {
  if (!s) return '';
  const [y, m, d] = s.split('-').map(Number);
  return `${String(d).padStart(2, '0')} ${BULAN[m - 1]} ${y}`;
};
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const digits = s => Number(String(s ?? '').replace(/[^\d]/g, '')) || 0;
const parseUnit = s => {
  const t = String(s ?? '').trim().replace(/\./g, '').replace(',', '.');
  return t === '' || isNaN(+t) ? null : +t;
};
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
const sortEntries = arr => arr.sort((a, b) =>
  (a.tgl || '').localeCompare(b.tgl || '') || (a.urut || 0) - (b.urut || 0));

function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => (t.hidden = true), ms);
}
function confirmBox(text, yes = 'Hapus') {
  const d = $('#dConfirm');
  $('#confirmText').textContent = text;
  $('#confirmYes').textContent = yes;
  d.returnValue = '';
  d.showModal();
  return new Promise(res => d.addEventListener('close', () => res(d.returnValue === 'yes'), { once: true }));
}

/* ---------- Penyimpanan ---------- */
const LSKEY = 'pembukuanDemo_v1';
const Demo = {
  _d: null,
  get d() {
    if (!this._d) {
      try { this._d = JSON.parse(localStorage.getItem(LSKEY)); } catch { this._d = null; }
      this._d ||= { books: [], entries: [], profile: {} };
    }
    return this._d;
  },
  save() { localStorage.setItem(LSKEY, JSON.stringify(this._d)); },
  async session() { return { user: { email: 'demo' } }; },
  async books() { return this.d.books.slice(); },
  async allTotals() { return this.d.entries.map(({ book_id, debit, kredit, tgl }) => ({ book_id, debit, kredit, tgl })); },
  async entries(bookId) { return this.d.entries.filter(e => e.book_id === bookId).map(e => ({ ...e })); },
  async saveBook(b) {
    if (b.id) Object.assign(this.d.books.find(x => x.id === b.id), b);
    else this.d.books.push({ ...b, id: uid(), created_at: new Date().toISOString() });
    this.save();
  },
  async delBook(id) {
    this.d.books = this.d.books.filter(b => b.id !== id);
    this.d.entries = this.d.entries.filter(e => e.book_id !== id);
    this.save();
  },
  async saveEntry(e) {
    if (e.id) Object.assign(this.d.entries.find(x => x.id === e.id), e);
    else this.d.entries.push({ ...e, id: uid() });
    this.save();
  },
  async insertEntries(rows) { rows.forEach(r => this.d.entries.push({ ...r, id: uid() })); this.save(); },
  async delEntry(id) { this.d.entries = this.d.entries.filter(e => e.id !== id); this.save(); },
  async profile() { return { ...this.d.profile }; },
  async saveProfile(p) { this.d.profile = p; this.save(); },
};

let sb = null;
const Cloud = {
  async session() { return (await sb.auth.getSession()).data.session; },
  async q(p) { const { data, error } = await p; if (error) throw error; return data; },
  async all(build) { // ambil semua baris (batas Supabase 1.000 per permintaan)
    const out = [];
    for (let i = 0; ; i += 1000) {
      const part = await this.q(build().range(i, i + 999));
      out.push(...part);
      if (part.length < 1000) return out;
    }
  },
  books() { return this.q(sb.from('books').select('*').order('created_at')); },
  allTotals() { return this.all(() => sb.from('entries').select('book_id,debit,kredit,tgl').order('id')); },
  entries(bookId) { return this.all(() => sb.from('entries').select('*').eq('book_id', bookId).order('tgl').order('urut')); },
  async saveBook(b) {
    const row = { name: b.name, client: b.client, note: b.note, archived: !!b.archived };
    if (b.id) await this.q(sb.from('books').update(row).eq('id', b.id));
    else await this.q(sb.from('books').insert(row));
  },
  delBook(id) { return this.q(sb.from('books').delete().eq('id', id)); },
  async saveEntry(e) {
    const { id, ...row } = e;
    if (id) await this.q(sb.from('entries').update(row).eq('id', id));
    else await this.q(sb.from('entries').insert(row));
  },
  async insertEntries(rows) {
    for (let i = 0; i < rows.length; i += 500) await this.q(sb.from('entries').insert(rows.slice(i, i + 500)));
  },
  delEntry(id) { return this.q(sb.from('entries').delete().eq('id', id)); },
  async profile() { return (await this.q(sb.from('profiles').select('*').maybeSingle())) || {}; },
  async saveProfile(p) {
    const { owner, updated_at, ...row } = p;
    await this.q(sb.from('profiles').upsert({ ...row, updated_at: new Date().toISOString() }));
  },
};
const DB = DEMO ? Demo : Cloud;

/* ---------- State ---------- */
const S = { book: null, entries: [], books: [], profile: {}, editing: null, editingBook: null };

/* ---------- Router ---------- */
const VIEWS = ['vLogin', 'vBooks', 'vBook', 'vSettings'];
function show(id) {
  VIEWS.forEach(v => ($('#' + v).hidden = v !== id));
  $('#topNav').hidden = id === 'vLogin';
  $('#btnLogout').hidden = DEMO;
  $$('#topNav a').forEach(a => a.classList.toggle('on',
    (a.dataset.nav === 'buku' && (id === 'vBooks' || id === 'vBook')) || (a.dataset.nav === 'pengaturan' && id === 'vSettings')));
  window.scrollTo(0, 0);
}
async function route() {
  if (!DEMO && !(await DB.session())) { show('vLogin'); return; }
  if (!S.themeSynced) { // ambil tema dari akun (sekali per sesi)
    S.themeSynced = true;
    DB.profile().then(p => { S.profile = { ...p, ...S.profile }; if (p && p.tema) { THEME.save(p.tema); if (!$('#vSettings').hidden) paintThemeUI(); } }).catch(() => {});
  }
  const h = location.hash.replace(/^#/, '');
  try {
    if (h.startsWith('buku/')) await openBook(h.slice(5));
    else if (h === 'pengaturan') await openSettings();
    else await openBooks();
  } catch (err) { console.error(err); toast('Gagal memuat data: ' + (err.message || err)); }
}

/* ---------- Ringkasan ---------- */
function totals(rows) {
  let debit = 0, kredit = 0;
  rows.forEach(r => { debit += +r.debit || 0; kredit += +r.kredit || 0; });
  return { debit, kredit, saldo: kredit - debit };
}
function summaryHTML(t, label, sub) {
  const cls = t.saldo < 0 ? 'neg' : t.saldo > 0 ? 'pos' : '';
  return `<div class="sum-main"><span class="k">${label}</span><span class="v ${cls}">${rp(t.saldo)}</span><span class="s">${sub}</span></div>
    <div class="sum-side">
      <div><span class="k"><i class="dotc out"></i>Uang keluar</span><span class="v">${rp(t.debit)}</span></div>
      <div><span class="k"><i class="dotc in"></i>Uang masuk</span><span class="v">${rp(t.kredit)}</span></div>
    </div>`;
}
function saldoLabel(s) {
  if (s < 0) return 'Saldo minus (belum tertutup)';
  if (s > 0) return 'Saldo';
  return 'Saldo';
}

/* ---------- Daftar buku ---------- */
async function openBooks() {
  const [books, tot] = await Promise.all([DB.books(), DB.allTotals()]);
  S.books = books;
  const by = {};
  tot.forEach(r => {
    const t = (by[r.book_id] ||= { debit: 0, kredit: 0, n: 0, last: '' });
    t.debit += +r.debit || 0; t.kredit += +r.kredit || 0; t.n++;
    if ((r.tgl || '') > t.last) t.last = r.tgl;
  });
  const card = b => {
    const t = by[b.id] || { debit: 0, kredit: 0, n: 0, last: '' };
    const s = t.kredit - t.debit;
    return `<a class="book" href="#buku/${b.id}">
      <h3>${esc(b.name)}</h3>
      <div class="cl">${b.client ? esc(b.client) : '&nbsp;'}</div>
      <div class="bal"><span class="lbl">${saldoLabel(s)}</span><span class="amt ${s < 0 ? 'neg' : s > 0 ? 'pos' : ''}">${rp(s)}</span></div>
      <div class="meta">${t.n} catatan${t.last ? ' · terakhir ' + fdate(t.last) : ''}</div>
    </a>`;
  };
  const active = books.filter(b => !b.archived), arch = books.filter(b => b.archived);
  $('#bookList').innerHTML = active.length ? active.map(card).join('')
    : `<div class="card welcome" style="grid-column:1/-1">
        <h2>Selamat datang! 👋</h2>
        <p class="muted">Mulai dalam 3 langkah: <b>1.</b> buat buku &nbsp; <b>2.</b> catat uang keluar &amp; masuk &nbsp; <b>3.</b> unduh Excel atau cetak tagihan.</p>
        <p class="muted" style="margin-top:.9rem">Buku untuk apa? Pilih salah satu atau tulis sendiri:</p>
        <div class="presets">
          ${['Proyek', 'Toko / dagangan', 'Kas harian', 'Utang-piutang', 'Arisan / kas kelompok'].map(n => `<button type="button" class="chip big" data-preset="${n}">${n}</button>`).join('')}
          <button type="button" class="chip big solid" data-preset="">+ Nama sendiri</button>
        </div>
      </div>`;
  $$('[data-preset]').forEach(c => c.addEventListener('click', () => openBookForm(null, c.dataset.preset)));
  $('#archWrap').hidden = !arch.length;
  $('#bookArch').innerHTML = arch.map(card).join('');

  let spent = 0, paid = 0;
  active.forEach(b => { const t = by[b.id]; if (t) { spent += t.debit; paid += t.kredit; } });
  const all = paid - spent;
  $('#sumAll').innerHTML = active.length
    ? summaryHTML({ saldo: all, debit: spent, kredit: paid }, 'Saldo semua buku', `${active.length} buku aktif`) : '';
  $('#sumAll').hidden = !active.length;
  show('vBooks');
}

/* ---------- Isi buku ---------- */
async function openBook(id) {
  if (!S.books.length) S.books = await DB.books();
  S.book = S.books.find(b => b.id === id);
  if (!S.book) { location.hash = '#buku'; return; }
  S.entries = sortEntries(await DB.entries(id));
  $('#bkTitle').textContent = S.book.name;
  $('#bkSub').textContent = [S.book.client && 'Pelanggan: ' + S.book.client, S.book.note].filter(Boolean).join(' · ');
  renderBook();
  show('vBook');
}

function filtered() {
  const q = $('#fq').value.trim().toLowerCase();
  const from = $('#fFrom').value, to = $('#fTo').value, type = $('#fType').value;
  return S.withSaldo.filter(e =>
    (!q || (e.uraian + ' ' + (e.ket || '')).toLowerCase().includes(q)) &&
    (!from || (e.tgl && e.tgl >= from)) &&
    (!to || (e.tgl && e.tgl <= to)) &&
    (!type || (type === 'd' ? +e.debit > 0 : +e.kredit > 0)));
}

function renderBook() {
  let saldo = 0;
  S.withSaldo = S.entries.map((e, i) => { saldo += (+e.kredit || 0) - (+e.debit || 0); return { ...e, no: i + 1, saldo }; });
  const t = totals(S.entries);
  $('#bkStats').innerHTML = summaryHTML(t, saldoLabel(t.saldo),
    `${t.saldo < 0 ? 'Uang keluar lebih besar dari uang masuk' : t.saldo > 0 ? 'Uang masuk lebih besar dari uang keluar' : 'Uang masuk sama dengan uang keluar'} · ${S.entries.length} catatan`);

  const rows = filtered();
  const isFiltered = rows.length !== S.withSaldo.length;
  $('#ledger tbody').innerHTML = rows.map(e => {
    const d = +e.debit || 0, k = +e.kredit || 0;
    const calc = e.unit != null && e.harga != null && e.unit !== '' && e.harga !== '' ? `${num(e.unit)} × ${num(e.harga)}` : '';
    return `<tr data-id="${e.id}" class="${k > 0 && !d ? 'kredit' : ''}${e.id === S.flash ? ' flash' : ''}">
      <td class="n">${e.no}</td>
      <td class="date">${fdate(e.tgl)}</td>
      <td class="uraian">${esc(e.uraian)}</td>
      <td class="num unit-col">${e.unit != null && e.unit !== '' ? num(e.unit) : ''}</td>
      <td class="num harga-col">${e.harga != null && e.harga !== '' ? num(e.harga) : ''}</td>
      <td class="num ${d ? 'd amt' : 'empty-amt'}">${d ? (innerWidth <= 760 ? '-' : '') + num(d) : ''}</td>
      <td class="num ${k ? 'k amt' : 'empty-amt'}">${k ? (innerWidth <= 760 ? '+' : '') + num(k) : ''}</td>
      <td class="num saldo ${e.saldo < 0 ? 'neg' : ''}">${num(e.saldo)}</td>
      <td class="ket"${calc ? ` data-calc="${calc}"` : ''}>${esc(e.ket)}</td>
      <td class="edit"><button type="button" class="btn-edit" aria-label="Ubah catatan ${esc(e.uraian)}">&#9998; Ubah</button></td>
    </tr>`;
  }).join('');
  const ft = totals(rows);
  $('#ledger tfoot').innerHTML = rows.length ? `<tr>
      <td></td><td colspan="4">${isFiltered ? `Jumlah (${rows.length} baris tersaring)` : 'Jumlah'}</td>
      <td class="num d">${num(ft.debit)}</td><td class="num k">${num(ft.kredit)}</td>
      <td class="num ${ft.saldo < 0 ? 'neg' : ''}">${isFiltered ? '' : num(ft.saldo)}</td><td colspan="2"></td></tr>` : '';
  $('#emptyBook').hidden = rows.length > 0;
  $('#emptyBook').innerHTML = S.entries.length
    ? 'Tidak ada catatan yang cocok dengan filter.'
    : `<b>Buku masih kosong.</b><br>Tekan <b class="neg">&minus; Uang keluar</b> untuk mencatat belanja/biaya, atau <b class="pos">+ Uang masuk</b> untuk pembayaran yang diterima.<br><br>
       Punya catatan lama di Excel? <button type="button" class="link-btn" id="emptyImport">Impor dari Excel</button>`;
  $('#emptyImport')?.addEventListener('click', () => $('#btnImport').click());
  $('#uraianList').innerHTML = [...new Set(S.entries.map(e => e.uraian))].slice(-200).map(u => `<option value="${esc(u)}">`).join('');
}

function filterDot() {
  const n = [$('#fFrom').value, $('#fTo').value, $('#fType').value].filter(Boolean).length;
  $('#filterDot').hidden = !n;
}
['#fq', '#fFrom', '#fTo', '#fType'].forEach(s => $(s).addEventListener('input', () => { filterDot(); S.book && renderBook(); }));
$('#btnFilter').addEventListener('click', () => {
  const box = $('#filterBox'); box.hidden = !box.hidden;
  $('#btnFilter').setAttribute('aria-expanded', String(!box.hidden));
  $('#btnFilter').classList.toggle('on', !box.hidden);
});
$('#btnClearFilter').addEventListener('click', () => {
  $('#fFrom').value = $('#fTo').value = $('#fType').value = '';
  filterDot(); renderBook();
});
addEventListener('resize', () => { clearTimeout(renderBook._t); renderBook._t = setTimeout(() => !$('#vBook').hidden && renderBook(), 200); });
$('#ledger tbody').addEventListener('click', e => {
  const tr = e.target.closest('tr[data-id]');
  if (tr) openEntry(S.entries.find(x => x.id === tr.dataset.id));
});

/* ---------- Form catatan ---------- */
const fE = $('#fEntry');

// Angka desimal ala Indonesia: "1,5" -> 1.5 ; "1.500" -> 1500 ; "1.5" -> 1.5
function looseNum(t) {
  t = String(t).replace(/\s/g, '');
  if (!t) return NaN;
  if (t.includes(',')) return parseFloat(t.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}(\.\d{3})+$/.test(t)) return parseFloat(t.replace(/\./g, ''));
  return parseFloat(t);
}
// Jumlah rupiah: "1.500.000", "1500000", "150rb", "150 ribu", "1,5jt", "2 juta", "Rp 25.000"
function parseAmount(v) {
  const t = String(v ?? '').toLowerCase().replace(/rp\.?/g, '').replace(/\s+/g, '');
  if (!t) return 0;
  const m = t.match(/^([\d.,]*\d)(rb|ribu|k|jt|juta)?$/);
  if (!m) return digits(t);
  if (m[2]) {
    const mult = /^(jt|juta)$/.test(m[2]) ? 1e6 : 1e3;
    const n = looseNum(m[1]);
    return isNaN(n) ? 0 : Math.round(n * mult);
  }
  return digits(m[1].replace(/,\d{1,2}$/, ''));
}
const idr = n => n ? n.toLocaleString('id-ID') : '';
function liveMoney(inp) { // beri titik ribuan saat mengetik angka biasa
  if (/^[\d.]*$/.test(inp.value)) {
    const n = digits(inp.value);
    inp.value = idr(n);
  }
}
function showPrev() {
  const raw = fE.jumlah.value.trim(), n = parseAmount(raw);
  const plain = /^[\d.]*$/.test(raw);
  $('#amtPrev').textContent = n && !plain ? '= ' + rp(n) : '';
}
fE.jumlah.addEventListener('input', () => { liveMoney(fE.jumlah); showPrev(); $('#autoHint').hidden = true; });
fE.jumlah.addEventListener('blur', () => {
  if (!/[a-z]/i.test(fE.jumlah.value)) return; // "1,5" dibiarkan agar bisa ditekan × juta
  const n = parseAmount(fE.jumlah.value); if (n) fE.jumlah.value = idr(n); showPrev();
});
fE.harga.addEventListener('input', () => { liveMoney(fE.harga); autoJumlah(); });
fE.harga.addEventListener('blur', () => { const n = parseAmount(fE.harga.value); if (n) fE.harga.value = idr(n); });
$$('.amt-tools .chip').forEach(c => c.addEventListener('pointerdown', e => e.preventDefault())); // jangan ambil fokus
$$('.amt-tools .chip').forEach(c => c.addEventListener('click', () => {
  const raw = fE.jumlah.value.trim();
  const base = /[a-z]/i.test(raw) ? parseAmount(raw) : looseNum(raw);
  if (!base || isNaN(base)) { fE.jumlah.focus(); return; }
  fE.jumlah.value = idr(Math.round(base * +c.dataset.mult));
  showPrev(); fE.jumlah.focus();
}));
function autoJumlah() {
  const u = parseUnit(fE.unit.value), h = parseAmount(fE.harga.value);
  const auto = u != null && h > 0;
  $('#autoHint').hidden = !auto;
  if (auto) { fE.jumlah.value = idr(Math.round(u * h)); showPrev(); }
}
fE.unit.addEventListener('input', autoJumlah);
function setJenisUI() {
  const k = fE.jenis.value === 'k';
  $('#uraianLbl').textContent = k ? 'Dari siapa / untuk apa?' : 'Untuk apa?';
  fE.uraian.placeholder = k ? 'Contoh: Pembayaran dari Pak Budi, Deposit' : 'Contoh: Beli kabel, Ongkir, Fee teknisi';
  $('#btnSaveEntry').className = 'btn ' + (k ? 'in-btn' : 'out-btn');
  if (!S.editing) $('#entryTitle').textContent = k ? 'Catat uang masuk' : 'Catat uang keluar';
}
$$('#fEntry [name=jenis]').forEach(r => r.addEventListener('change', setJenisUI));

function openEntry(e, jenis) {
  S.editing = e || null;
  fE.reset();
  $('#entryTitle').textContent = 'Ubah catatan';
  $('#btnDelEntry').hidden = !e;
  $('#keepWrap').hidden = !!e;
  $('#autoHint').hidden = true;
  $('#amtPrev').textContent = '';
  if (e) {
    const k = +e.kredit > 0 && !(+e.debit > 0);
    fE.jenis.value = k ? 'k' : 'd';
    fE.tgl.value = e.tgl || '';
    fE.uraian.value = e.uraian;
    fE.unit.value = e.unit != null ? String(e.unit).replace('.', ',') : '';
    fE.harga.value = e.harga ? idr(+e.harga) : '';
    fE.jumlah.value = idr(k ? +e.kredit : +e.debit);
    fE.ket.value = e.ket || '';
    $('#moreFields').open = !!(fE.unit.value || fE.harga.value || fE.ket.value);
  } else {
    fE.jenis.value = jenis || 'd';
    const last = S.entries[S.entries.length - 1];
    fE.tgl.value = today() >= (last?.tgl || '') ? today() : last.tgl;
    $('#keepOpen').checked = !!openEntry._keep;
    $('#moreFields').open = false;
  }
  setJenisUI();
  $('#dEntry').showModal();
  if (!e) fE.uraian.focus();
}
// Enter di kolom "untuk apa" pindah ke jumlah
fE.uraian.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); fE.jumlah.focus(); } });

fE.addEventListener('submit', async ev => {
  if (ev.submitter && ev.submitter.value === 'cancel') return;
  ev.preventDefault();
  const jumlah = parseAmount(fE.jumlah.value);
  if (!fE.uraian.value.trim()) { fE.uraian.focus(); return; }
  if (!jumlah) { toast('Jumlah belum diisi'); fE.jumlah.focus(); return; }
  const k = fE.jenis.value === 'k';
  const row = {
    book_id: S.book.id,
    tgl: fE.tgl.value || null,
    uraian: fE.uraian.value.trim(),
    unit: parseUnit(fE.unit.value),
    harga: parseAmount(fE.harga.value) || null,
    debit: k ? 0 : jumlah,
    kredit: k ? jumlah : 0,
    ket: fE.ket.value.trim() || null,
  };
  if (S.editing) row.id = S.editing.id;
  else row.urut = Date.now();
  const btn = $('#btnSaveEntry'); btn.disabled = true;
  try {
    await DB.saveEntry(row);
    S.entries = sortEntries(await DB.entries(S.book.id));
    const flashId = row.id || S.entries.find(x => x.urut === row.urut && x.uraian === row.uraian)?.id;
    S.flash = flashId;
    renderBook();
    S.flash = null;
    toast(S.editing ? 'Catatan diubah' : `Tersimpan: ${row.uraian} ${rp(k ? jumlah : -jumlah)}`);
    openEntry._keep = !S.editing && $('#keepOpen').checked;
    if (openEntry._keep) {
      const tgl = fE.tgl.value, jenis = fE.jenis.value;
      fE.reset(); fE.tgl.value = tgl; fE.jenis.value = jenis; $('#keepOpen').checked = true;
      $('#autoHint').hidden = true; $('#amtPrev').textContent = ''; setJenisUI(); fE.uraian.focus();
    } else {
      $('#dEntry').close();
      const tr = flashId && $(`#ledger tr[data-id="${flashId}"]`);
      if (tr) tr.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  } catch (err) { toast('Gagal menyimpan: ' + err.message); }
  finally { btn.disabled = false; }
});
$('#btnDelEntry').addEventListener('click', async () => {
  const e = S.editing; if (!e) return;
  $('#dEntry').close();
  if (!(await confirmBox(`Hapus catatan "${e.uraian}" (${rp(+e.debit || +e.kredit)})?`))) return;
  await DB.delEntry(e.id);
  S.entries = S.entries.filter(x => x.id !== e.id);
  renderBook(); toast('Catatan dihapus');
});
$$('[data-add]').forEach(b => b.addEventListener('click', () => openEntry(null, b.dataset.add)));

/* ---------- Form buku ---------- */
const fB = $('#fBook');
function openBookForm(b, preset) {
  S.editingBook = b || null;
  fB.reset();
  if (!b && preset) fB.name.value = preset + ' ';
  $('#bookDlgTitle').textContent = b ? 'Ubah buku' : 'Buku baru';
  $('#btnDelBook').hidden = !b;
  $('#archLbl').hidden = !b;
  if (b) { fB.name.value = b.name; fB.client.value = b.client || ''; fB.note.value = b.note || ''; fB.archived.checked = !!b.archived; }
  $('#dBook').showModal();
  fB.name.focus(); fB.name.setSelectionRange(fB.name.value.length, fB.name.value.length);
}
fB.addEventListener('submit', async ev => {
  if (ev.submitter && ev.submitter.value === 'cancel') return;
  ev.preventDefault();
  const b = { name: fB.name.value.trim(), client: fB.client.value.trim() || null, note: fB.note.value.trim() || null, archived: fB.archived.checked };
  if (!b.name) return;
  if (S.editingBook) b.id = S.editingBook.id;
  try {
    await DB.saveBook(b);
    $('#dBook').close();
    S.books = await DB.books();
    if (b.id) { toast('Buku diubah'); route(); }
    else {
      const nb = S.books.filter(x => x.name === b.name).pop();
      location.hash = nb ? '#buku/' + nb.id : '#buku';
    }
  } catch (err) { toast('Gagal menyimpan: ' + err.message); }
});
$('#btnDelBook').addEventListener('click', async () => {
  const b = S.editingBook; if (!b) return;
  $('#dBook').close();
  const n = S.book && S.book.id === b.id ? S.entries.length : 0;
  if (!(await confirmBox(`Hapus buku "${b.name}" beserta ${n} catatannya? Tindakan ini tidak bisa dibatalkan.`, 'Hapus buku'))) return;
  await DB.delBook(b.id);
  S.books = await DB.books();
  toast('Buku dihapus'); location.hash = '#buku';
});
$('#btnNewBook').addEventListener('click', () => openBookForm());
$('#btnEditBook').addEventListener('click', () => openBookForm(S.book));

/* ---------- Menu Lainnya ---------- */


/* ---------- Excel ---------- */
function loadXLSX() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return loadXLSX._p ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = XLSX_URL; s.onload = () => res(window.XLSX);
    s.onerror = () => { loadXLSX._p = null; rej(new Error('Pustaka Excel gagal dimuat. Periksa koneksi internet.')); };
    document.head.appendChild(s);
  });
}

const BLN = { jan: 1, feb: 2, peb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 };
const ymd = (y, m, d) => (y > 1900 && m >= 1 && m <= 12 && d >= 1 && d <= 31)
  ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null;
function cellDate(v) {
  if (v === '' || v == null) return null;
  if (typeof v === 'number' && v > 20000 && v < 80000) { // serial tanggal Excel
    const d = new Date(Math.round((v - 25569) * 86400000));
    return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
  }
  const s = String(v).trim().toLowerCase();
  let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return ymd(+m[1], +m[2], +m[3]);
  if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/))) return ymd(+m[3] < 100 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  if ((m = s.match(/^(\d{1,2})[\s\-]+([a-z]+)[\s\-]+(\d{2,4})$/)) && BLN[m[2].slice(0, 3)])
    return ymd(+m[3] < 100 ? 2000 + +m[3] : +m[3], BLN[m[2].slice(0, 3)], +m[1]);
  return null;
}
function cellMoney(v) {
  if (typeof v === 'number') return Math.round(v);
  const s = String(v ?? '').trim();
  if (!s || /^(rp\.?)?\s*-?\s*$/i.test(s)) return 0;
  const neg = /^-|\(-?/.test(s.replace(/rp\.?\s*/i, ''));
  const n = Number(s.replace(/,\d{1,2}$/, '').replace(/[^\d]/g, '')) || 0;
  return neg ? -n : n;
}
function cellNum(v) {
  if (typeof v === 'number') return v;
  const s = String(v ?? '').trim();
  if (!s) return null;
  const n = parseUnit(s.replace(/[^\d.,-]/g, ''));
  return n;
}

function parseSheet(XLSX, ws) {
  const aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
  const norm = v => String(v).toLowerCase().replace(/\s+/g, ' ').trim();
  let hr = -1, col = {};
  for (let r = 0; r < Math.min(aoa.length, 40); r++) {
    const cells = aoa[r].map(norm);
    if (cells.some(c => c.includes('tanggal') || c === 'tgl') && cells.some(c => c.includes('debit') || c.includes('kredit'))) {
      hr = r;
      cells.forEach((c, i) => {
        if (col.tgl == null && (c.includes('tanggal') || c === 'tgl')) col.tgl = i;
        else if (col.uraian == null && /(nama|barang|uraian|keterangan transaksi|deskripsi)/.test(c)) col.uraian = i;
        else if (col.unit == null && /^(unit|qty|jumlah unit|jml|vol)/.test(c)) col.unit = i;
        else if (col.harga == null && /(harga|hrg)/.test(c)) col.harga = i;
        else if (col.debit == null && c.includes('debit')) col.debit = i;
        else if (col.kredit == null && c.includes('kredit')) col.kredit = i;
        else if (col.saldo == null && c.includes('saldo')) col.saldo = i;
        else if (col.ket == null && /^(ket|keterangan|catatan)/.test(c)) col.ket = i;
      });
      break;
    }
  }
  if (hr < 0 || col.uraian == null) throw new Error('Baris judul (TANGGAL, NAMA BARANG, DEBIT, KREDIT) tidak ditemukan di sheet ini.');
  const rows = []; let lastDate = null, prev = 0;
  rows.flipped = 0;
  for (let r = hr + 1; r < aoa.length; r++) {
    const a = aoa[r];
    const uraian = String(a[col.uraian] ?? '').trim();
    let debit = col.debit != null ? cellMoney(a[col.debit]) : 0;
    let kredit = col.kredit != null ? cellMoney(a[col.kredit]) : 0;
    if (debit < 0) { kredit += -debit; debit = 0; }
    if (kredit < 0) { debit += -kredit; kredit = 0; }
    if (!uraian && !debit && !kredit) continue;
    // Ikuti kolom SALDO di Excel: jika saldo di Excel justru BERTAMBAH oleh angka di kolom
    // debit (mis. DEPOSIT), baris itu sebenarnya uang masuk -> pindahkan ke kredit.
    const sv = col.saldo != null && a[col.saldo] !== '' ? cellMoney(a[col.saldo]) : null;
    if (sv != null) {
      const asIs = prev - debit + kredit, swapped = prev + debit - kredit;
      if (Math.abs(sv - asIs) > 1 && Math.abs(sv - swapped) <= 1) { [debit, kredit] = [kredit, debit]; rows.flipped++; }
      prev = sv;
    } else prev = prev - debit + kredit;
    const tgl = col.tgl != null ? cellDate(a[col.tgl]) : null;
    if (tgl) lastDate = tgl;
    rows.push({
      tgl: tgl || lastDate,
      uraian: uraian || (kredit ? 'Pembayaran' : 'Pengeluaran'),
      unit: col.unit != null ? cellNum(a[col.unit]) : null,
      harga: col.harga != null ? (cellMoney(a[col.harga]) || null) : null,
      debit, kredit,
      ket: col.ket != null ? (String(a[col.ket] ?? '').trim() || null) : null,
    });
  }
  return rows;
}

let IMP = { wb: null, rows: [] };
function previewImport() {
  const XLSX = window.XLSX;
  const box = $('#impPreview');
  try {
    IMP.rows = parseSheet(XLSX, IMP.wb.Sheets[$('#impSheet').value]);
  } catch (err) { IMP.rows = []; box.innerHTML = `<p class="msg err">${esc(err.message)}</p>`; $('#btnDoImport').disabled = true; return; }
  const t = totals(IMP.rows);
  let s = 0;
  box.innerHTML = `<div class="imp-sum"><b>${IMP.rows.length} baris</b> ditemukan · Debit ${rp(t.debit)} · Kredit ${rp(t.kredit)} · Saldo akhir <b class="${t.saldo < 0 ? 'neg' : ''}">${rp(t.saldo)}</b>
    ${IMP.rows.flipped ? `<br>${IMP.rows.flipped} baris (mis. deposit) tertulis di kolom DEBIT tetapi menambah saldo di Excel, jadi dicatat sebagai <b>uang masuk (kredit)</b> agar saldo sama dengan Excel.` : ''}
    ${S.entries.length ? `<br>Baris ini akan <b>ditambahkan</b> ke ${S.entries.length} catatan yang sudah ada.` : ''}</div>
    <table><thead><tr><th>Tanggal</th><th>Uraian</th><th>Unit</th><th>Harga</th><th>Debit</th><th>Kredit</th><th>Saldo</th><th>Ket</th></tr></thead><tbody>
    ${IMP.rows.map(r => { s += r.kredit - r.debit; return `<tr><td>${fdate(r.tgl)}</td><td>${esc(r.uraian)}</td><td class="num">${r.unit ?? ''}</td><td class="num">${r.harga ? num(r.harga) : ''}</td><td class="num">${r.debit ? num(r.debit) : ''}</td><td class="num">${r.kredit ? num(r.kredit) : ''}</td><td class="num">${num(s)}</td><td>${esc(r.ket)}</td></tr>`; }).join('')}
    </tbody></table>`;
  $('#btnDoImport').disabled = !IMP.rows.length;
}
$('#btnImport').addEventListener('click', () => {
  $('#fImport').reset(); $('#impPreview').innerHTML = ''; $('#impSheetWrap').hidden = true; $('#btnDoImport').disabled = true;
  $('#dImport').showModal();
  loadXLSX().catch(err => toast(err.message));
});
$('#impFile').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const XLSX = await loadXLSX();
    IMP.wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const names = IMP.wb.SheetNames;
    $('#impSheet').innerHTML = names.map(n => `<option>${esc(n)}</option>`).join('');
    // pilih sheet pertama yang berisi baris judul
    const ok = names.find(n => { try { return parseSheet(XLSX, IMP.wb.Sheets[n]).length; } catch { return false; } });
    if (ok) $('#impSheet').value = ok;
    $('#impSheetWrap').hidden = names.length < 2;
    previewImport();
  } catch (err) { $('#impPreview').innerHTML = `<p class="msg err">${esc(err.message)}</p>`; }
});
$('#impSheet').addEventListener('change', previewImport);
$('#btnDoImport').addEventListener('click', async () => {
  const base = Date.now();
  const rows = IMP.rows.map((r, i) => ({ ...r, book_id: S.book.id, urut: base + i }));
  $('#btnDoImport').disabled = true;
  try {
    await DB.insertEntries(rows);
    $('#dImport').close();
    S.entries = sortEntries(await DB.entries(S.book.id));
    renderBook(); toast(`${rows.length} baris berhasil diimpor`);
  } catch (err) { toast('Gagal impor: ' + err.message); $('#btnDoImport').disabled = false; }
});

const EXCELJS_URL = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
function loadExcelJS() {
  if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
  return loadExcelJS._p ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = EXCELJS_URL; s.onload = () => res(window.ExcelJS);
    s.onerror = () => { loadExcelJS._p = null; rej(new Error('Pustaka Excel gagal dimuat. Periksa koneksi internet.')); };
    document.head.appendChild(s);
  });
}

async function exportExcel() {
  const ExcelJS = await loadExcelJS();
  const p = await DB.profile().catch(() => ({}));
  const wb = new ExcelJS.Workbook();
  wb.creator = p.usaha || CFG.APP_NAME || 'Pembukuan';
  wb.created = new Date();
  const ws = wb.addWorksheet('Pembukuan', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
      margins: { left: .4, right: .4, top: .5, bottom: .5, header: .3, footer: .3 } },
  });
  ws.pageSetup.printTitlesRow = '5:5';
  ws.headerFooter.oddFooter = '&LDicetak &D&RHalaman &P dari &N';

  const accent = THEME.get().color.replace('#', '').toUpperCase();
  const GREEN = 'FF' + accent, LINE = 'FFBFC8C1', SOFT_IN = 'FFEAF5EE', SOFT_HEAD = 'FFF2F4F3';
  const HEAD_TXT = THEME.lum(THEME.get().color) > 0.42 ? 'FF111111' : 'FFFFFFFF';
  const RP = '"Rp "#,##0;[Red]-"Rp "#,##0;"-"';
  const NUM = '#,##0;[Red]-#,##0;""';
  const thin = { style: 'thin', color: { argb: LINE } };
  const box = { top: thin, left: thin, bottom: thin, right: thin };
  ws.columns = [
    { key: 'no', width: 5 }, { key: 'tgl', width: 13 }, { key: 'uraian', width: 40 }, { key: 'unit', width: 7 },
    { key: 'harga', width: 15 }, { key: 'debit', width: 17 }, { key: 'kredit', width: 17 }, { key: 'saldo', width: 18 },
    { key: 'ket', width: 24 },
  ];

  // Judul
  ws.mergeCells('A1:I1');
  ws.getCell('A1').value = S.book.name.toUpperCase();
  ws.getCell('A1').font = { bold: true, size: 15, color: { argb: GREEN } };
  ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' };
  ws.getRow(1).height = 26;
  ws.mergeCells('A2:I2');
  ws.getCell('A2').value = [p.usaha, S.book.client && 'Pelanggan: ' + S.book.client].filter(Boolean).join('   ·   ');
  ws.mergeCells('A3:I3');
  ws.getCell('A3').value = 'Diunduh ' + fdate(today());
  ['A2', 'A3'].forEach(a => { ws.getCell(a).alignment = { horizontal: 'center' }; ws.getCell(a).font = { size: 10, color: { argb: 'FF555555' } }; });

  // Kop tabel
  const HR = 5;
  const head = ws.getRow(HR);
  head.values = ['NO', 'TANGGAL', 'NAMA BARANG', 'UNIT', 'HRG SATUAN', 'DEBIT', 'KREDIT', 'SALDO', 'KET'];
  head.height = 22;
  head.eachCell(c => {
    c.font = { bold: true, color: { argb: HEAD_TXT } };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: GREEN } };
    c.alignment = { horizontal: 'center', vertical: 'middle' };
    c.border = box;
  });

  // Isi (SALDO memakai rumus agar tetap benar jika diubah di Excel)
  const toDate = s => { if (!s) return null; const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  S.withSaldo.forEach((e, i) => {
    const r = HR + 1 + i;
    const row = ws.getRow(r);
    const d = +e.debit || null, k = +e.kredit || null;
    row.values = [e.no, toDate(e.tgl), e.uraian, e.unit ?? null, e.harga ? +e.harga : null, d, k,
      { formula: i === 0 ? `G${r}-F${r}` : `H${r - 1}+G${r}-F${r}`, result: e.saldo }, e.ket || null];
    row.eachCell({ includeEmpty: true }, (c, col) => {
      if (col > 9) return;
      c.border = box;
      c.alignment = { vertical: 'top', wrapText: col === 3 || col === 9 };
      if (k && !d) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT_IN } };
    });
    row.getCell(1).alignment = { horizontal: 'center', vertical: 'top' };
    row.getCell(2).numFmt = 'dd mmm yyyy';
    row.getCell(2).alignment = { horizontal: 'center', vertical: 'top' };
    row.getCell(4).numFmt = '#,##0.##';
    row.getCell(4).alignment = { horizontal: 'center', vertical: 'top' };
    [5, 6, 7, 8].forEach(c => (row.getCell(c).numFmt = NUM));
    row.getCell(6).font = { color: { argb: 'FFB42318' } };
    row.getCell(7).font = { color: { argb: 'FF157347' } };
  });

  // Jumlah
  const first = HR + 1, last = HR + S.withSaldo.length;
  const tr = last + 1;
  const t = totals(S.entries);
  const sum = (col, v) => (S.withSaldo.length ? { formula: `SUM(${col}${first}:${col}${last})`, result: v } : 0);
  ws.getRow(tr).values = [null, null, 'JUMLAH', null, null, sum('F', t.debit), sum('G', t.kredit),
    { formula: `G${tr}-F${tr}`, result: t.saldo }, null];
  ws.getRow(tr).eachCell({ includeEmpty: true }, (c, col) => {
    if (col > 9) return;
    c.font = { bold: true };
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: SOFT_HEAD } };
    c.border = { top: { style: 'medium', color: { argb: GREEN } }, bottom: { style: 'medium', color: { argb: GREEN } }, left: thin, right: thin };
    if (col >= 6 && col <= 8) c.numFmt = NUM;
  });

  // Ringkasan
  const R = tr + 2;
  const sumRows = [
    ['Total uang keluar (debit)', { formula: `F${tr}`, result: t.debit }],
    ['Total uang masuk (kredit)', { formula: `G${tr}`, result: t.kredit }],
    [t.saldo < 0 ? 'SISA TAGIHAN' : t.saldo > 0 ? 'SALDO LEBIH' : 'LUNAS', { formula: `ABS(H${tr})`, result: Math.abs(t.saldo) }],
  ];
  sumRows.forEach(([label, val], i) => {
    const r = R + i;
    ws.mergeCells(`F${r}:G${r}`);
    const a = ws.getCell(`F${r}`), b = ws.getCell(`H${r}`);
    a.value = label; b.value = val; b.numFmt = RP;
    a.alignment = { horizontal: 'right' };
    const big = i === sumRows.length - 1;
    a.font = b.font = { bold: big, size: big ? 12 : 11, color: big && t.saldo < 0 ? { argb: 'FFB42318' } : undefined };
    if (big) [a, b].forEach(c => (c.border = { top: { style: 'medium', color: { argb: GREEN } } }));
  });
  if (p.rekening) {
    const r = R + sumRows.length + 1;
    ws.getCell(`A${r}`).value = 'Pembayaran ke: ' + p.rekening.replace(/\n/g, ' · ');
    ws.getCell(`A${r}`).font = { italic: true, size: 10 };
  }

  if (S.withSaldo.length) ws.autoFilter = { from: { row: HR, column: 1 }, to: { row: last, column: 9 } };

  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${S.book.name.replace(/[^\w\s-]/g, '').trim() || 'Pembukuan'} ${today()}.xlsx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
$('#btnExport').addEventListener('click', async () => {
  try { toast('Menyiapkan file Excel…'); await exportExcel(); toast('File Excel diunduh'); }
  catch (err) { console.error(err); toast('Gagal membuat Excel: ' + err.message); }
});

/* ---------- Cetak tagihan ---------- */
$('#btnPrint').addEventListener('click', async () => {
  const p = await DB.profile().catch(() => ({}));
  const from = $('#fFrom').value, to = $('#fTo').value;
  const all = S.withSaldo;
  const rows = all.filter(e => (!from || (e.tgl && e.tgl >= from)) && (!to || (e.tgl && e.tgl <= to)));
  const before = from ? all.filter(e => e.tgl && e.tgl < from) : [];
  const opening = before.length ? before[before.length - 1].saldo : 0;
  const t = totals(rows);
  const end = opening + t.saldo;
  const period = from || to ? `${from ? fdate(from) : 'awal'} s.d. ${to ? fdate(to) : fdate(today())}` : 'Semua transaksi';
  $('#printArea').innerHTML = `
    <div class="inv-head">
      <div><h1>${esc(p.usaha || CFG.APP_NAME || 'Pembukuan')}</h1>
        <div class="who">${[p.alamat, p.telp].filter(Boolean).map(esc).join(' · ')}</div></div>
      <div class="doc"><b>${end < 0 ? 'TAGIHAN' : 'REKAP PEMBUKUAN'}</b><br>Tanggal: ${fdate(today())}</div>
    </div>
    <div class="inv-meta">
      <div>${S.book.client ? `Kepada: <b>${esc(S.book.client)}</b><br>` : ''}Perihal: <b>${esc(S.book.name)}</b></div>
      <div style="text-align:right">Periode: ${period}</div>
    </div>
    <table class="inv-table">
      <thead><tr><th>No</th><th>Tanggal</th><th>Nama barang / uraian</th><th class="r">Unit</th><th class="r">Harga satuan</th><th class="r">Debit</th><th class="r">Kredit</th><th class="r">Saldo</th></tr></thead>
      <tbody>
        ${before.length ? `<tr><td></td><td></td><td><i>Saldo sebelum ${fdate(from)}</i></td><td></td><td></td><td></td><td></td><td class="r">${num(opening)}</td></tr>` : ''}
        ${rows.map((e, i) => `<tr><td>${i + 1}</td><td>${fdate(e.tgl)}</td><td>${esc(e.uraian)}${e.ket ? ` <small>(${esc(e.ket)})</small>` : ''}</td>
          <td class="r">${e.unit ?? ''}</td><td class="r">${e.harga ? num(e.harga) : ''}</td>
          <td class="r">${+e.debit ? num(e.debit) : ''}</td><td class="r">${+e.kredit ? num(e.kredit) : ''}</td><td class="r">${num(e.saldo)}</td></tr>`).join('')}
      </tbody>
      <tfoot><tr><td></td><td></td><td>Jumlah</td><td></td><td></td><td class="r">${num(t.debit)}</td><td class="r">${num(t.kredit)}</td><td class="r">${num(end)}</td></tr></tfoot>
    </table>
    <table class="inv-total">
      ${before.length ? `<tr><td>Saldo sebelumnya</td><td class="r">${rp(opening)}</td></tr>` : ''}
      <tr><td>Total pengeluaran</td><td class="r">${rp(t.debit)}</td></tr>
      <tr><td>Total sudah dibayar / diterima</td><td class="r">${rp(t.kredit)}</td></tr>
      <tr class="big"><td>${end < 0 ? 'SISA TAGIHAN' : end > 0 ? 'SALDO LEBIH' : 'LUNAS'}</td><td class="r">${rp(Math.abs(end))}</td></tr>
    </table>
    ${p.rekening && end < 0 ? `<div class="inv-pay">Pembayaran dapat ditransfer ke:<br><b>${esc(p.rekening).replace(/\n/g, '<br>')}</b></div>` : ''}
    <div class="inv-sign"><div>Hormat kami,<div class="sp"></div><b>${esc(p.usaha || '')}</b></div></div>`;
  const old = document.title;
  document.title = `${end < 0 ? 'Tagihan' : 'Rekap'} ${S.book.name} ${today()}`;
  window.print();
  setTimeout(() => (document.title = old), 500);
});

/* ---------- Tampilan (tema) ---------- */
function paintThemeUI() {
  const t = THEME.get();
  const sw = $('#swatches');
  if (!sw.children.length) {
    sw.innerHTML = THEME.PRESETS.map(([n, c]) =>
      `<button type="button" class="sw" role="radio" data-c="${c}" style="--c:${c}" title="${n}" aria-label="${n}"><span>${n}</span></button>`).join('');
    $$('.sw', sw).forEach(b => b.addEventListener('click', () => setTheme({ color: b.dataset.c })));
  }
  const preset = THEME.PRESETS.some(([, c]) => c === t.color);
  $$('.sw', sw).forEach(b => { const on = b.dataset.c === t.color; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  $('#customColor').value = t.color;
  $('.custom-color').classList.toggle('on', !preset);
  $$('.seg3').forEach(g => $$('button', g).forEach(b => b.classList.toggle('on', t[g.dataset.key] === b.dataset.v)));
}
let themeT;
function setTheme(patch) {
  THEME.save({ ...THEME.get(), ...patch });
  paintThemeUI();
  clearTimeout(themeT);
  themeT = setTimeout(async () => { // simpan juga ke akun agar sama di HP & laptop
    try { S.profile = { ...S.profile, tema: THEME.get() }; await DB.saveProfile(S.profile); }
    catch (err) { console.warn('Tema belum tersimpan ke akun:', err.message); }
  }, 600);
}
$('#customColor').addEventListener('input', e => setTheme({ color: e.target.value }));
$$('.seg3').forEach(g => $$('button', g).forEach(b => b.addEventListener('click', () => setTheme({ [g.dataset.key]: b.dataset.v }))));
$('#btnThemeReset').addEventListener('click', () => setTheme({ ...THEME.DEFAULT }));

/* ---------- Pengaturan ---------- */
async function openSettings() {
  S.profile = await DB.profile();
  const f = $('#fProfile');
  ['usaha', 'alamat', 'telp', 'rekening'].forEach(k => (f[k].value = S.profile[k] || ''));
  $('#profMsg').textContent = '';
  paintThemeUI();
  $('#demoTools').hidden = !DEMO;
  $('#acctBox').hidden = DEMO;
  if (!DEMO) $('#acctEmail').textContent = (await DB.session())?.user?.email || '';
  show('vSettings');
}
$('#fProfile').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target;
  const p = { ...S.profile };
  ['usaha', 'alamat', 'telp', 'rekening'].forEach(k => (p[k] = f[k].value.trim() || null));
  try { await DB.saveProfile(p); S.profile = p; $('#profMsg').className = 'msg ok'; $('#profMsg').textContent = 'Tersimpan.'; }
  catch (err) { $('#profMsg').className = 'msg err'; $('#profMsg').textContent = err.message; }
});
$('#btnWipe').addEventListener('click', async () => {
  if (!(await confirmBox('Hapus semua buku dan catatan demo di browser ini?', 'Hapus semua'))) return;
  localStorage.removeItem(LSKEY); Demo._d = null; S.books = [];
  toast('Data demo dihapus'); location.hash = '#buku';
});

/* ---------- Masuk / daftar / lupa sandi ---------- */
const lmsg = (t, ok) => { const m = $('#loginMsg'); m.textContent = t; m.className = 'msg ' + (ok ? 'ok' : 'err'); };
const AUTH_ERR = {
  'Invalid login credentials': 'Email atau kata sandi salah.',
  'Email not confirmed': 'Email belum dikonfirmasi. Buka email Anda dan klik tautan konfirmasi.',
  'User already registered': 'Email ini sudah terdaftar. Silakan pilih tab Masuk.',
  'Password should be at least 6 characters.': 'Kata sandi minimal 6 karakter.',
  'Email address not authorized': 'Pengiriman email dari web ini belum diaktifkan. Hubungi pengelola web.',
  'Signups not allowed for this instance': 'Pendaftaran akun baru sedang ditutup.',
};
const authErr = e => AUTH_ERR[e.message] || (/rate limit/i.test(e.message) ? 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.' : e.message);
let authTab = 'masuk';
$$('.tabs [data-tab]').forEach(t => t.addEventListener('click', () => {
  authTab = t.dataset.tab;
  $$('.tabs [data-tab]').forEach(x => x.classList.toggle('on', x === t));
  $('#btnAuth').textContent = authTab === 'masuk' ? 'Masuk' : 'Daftar sekarang';
  $('#fLogin').pass.autocomplete = authTab === 'masuk' ? 'current-password' : 'new-password';
  $('#btnForgot').hidden = authTab !== 'masuk';
  lmsg('');
}));
$('.pw .eye').addEventListener('click', e => {
  const i = $('#fLogin').pass, show = i.type === 'password';
  i.type = show ? 'text' : 'password'; e.target.textContent = show ? 'Tutup' : 'Lihat';
});
const redirectTo = () => location.origin + location.pathname;
$('#fLogin').addEventListener('submit', async e => {
  e.preventDefault();
  if (DEMO) return;
  const f = e.target, email = f.email.value.trim(), password = f.pass.value;
  const btn = $('#btnAuth'); btn.disabled = true;
  try {
    if (authTab === 'masuk') {
      lmsg('Memproses…', true);
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) return lmsg(authErr(error));
      lmsg(''); route();
    } else {
      lmsg('Mendaftarkan…', true);
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
      if (error) return lmsg(authErr(error));
      if (data.session) { lmsg(''); route(); }
      else if (data.user && !data.user.identities?.length) lmsg('Email ini sudah terdaftar. Silakan pilih tab Masuk.');
      else lmsg('Pendaftaran berhasil! Buka email Anda (cek juga folder Spam), klik tautan konfirmasi, lalu masuk.', true);
    }
  } finally { btn.disabled = false; }
});
$('#btnForgot').addEventListener('click', async () => {
  const f = $('#fLogin'), email = f.email.value.trim();
  if (!email || !f.email.checkValidity()) { lmsg('Tulis email Anda dulu, lalu tekan "Lupa kata sandi?" lagi.'); f.email.focus(); return; }
  lmsg('Mengirim…', true);
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: redirectTo() });
  lmsg(error ? authErr(error) : 'Tautan untuk membuat kata sandi baru sudah dikirim ke ' + email + '.', !error);
});
$('#fNewPass').addEventListener('submit', async e => {
  e.preventDefault();
  const { error } = await sb.auth.updateUser({ password: e.target.pass.value });
  const m = $('#npMsg');
  if (error) { m.className = 'msg err'; m.textContent = authErr(error); return; }
  $('#dNewPass').close(); toast('Kata sandi baru tersimpan'); route();
});
$('#btnLogout2').addEventListener('click', () => $('#btnLogout').click());
$('#btnLogout').addEventListener('click', async () => {
  await sb.auth.signOut(); S.books = []; S.themeSynced = false; S.profile = {}; history.replaceState(null, '', location.pathname); show('vLogin');
});

/* Tombol Batal di semua dialog */
$$('dialog [data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));

/* ---------- Mulai ---------- */
$('#appName').textContent = CFG.APP_NAME || 'Pembukuan';
document.title = CFG.APP_NAME || 'Pembukuan';
$('#demoBar').hidden = !DEMO;
if (!DEMO) {
  if (!window.supabase) { document.body.innerHTML = '<p style="padding:2rem">Gagal memuat Supabase. Periksa koneksi internet lalu muat ulang.</p>'; return; }
  sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
  sb.auth.onAuthStateChange(ev => {
    if (ev === 'PASSWORD_RECOVERY') { $('#dNewPass').showModal(); return; }
    if (ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') setTimeout(route, 0);
  });
}
addEventListener('hashchange', route);
route();
})();
