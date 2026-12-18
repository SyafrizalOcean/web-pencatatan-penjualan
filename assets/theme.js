/* Tema tampilan: warna utama, mode terang/gelap, ukuran huruf.
 * Dimuat di <head> sebelum CSS agar warna langsung benar (tanpa kedip).
 * Tersimpan di browser (localStorage) dan, jika login, di akun (profiles.tema). */
(function () {
  var KEY = 'pembukuanTema';
  var DEFAULT = { color: '#15803d', mode: 'light', size: 'm' };
  var PRESETS = [
    ['Hijau', '#15803d'], ['Teal', '#0f766e'], ['Biru', '#1d4ed8'], ['Navy', '#1e3a8a'],
    ['Ungu', '#6d28d9'], ['Pink', '#be185d'], ['Marun', '#9f1239'], ['Oranye', '#c2410c'],
    ['Cokelat', '#8a4b14'], ['Abu', '#334155'],
  ];
  var mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  var cur = DEFAULT;

  function valid(c) { return /^#[0-9a-f]{6}$/i.test(c || ''); }
  function lum(hex) { // luminans relatif (0 gelap – 1 terang)
    var v = [1, 3, 5].map(function (i) {
      var c = parseInt(hex.substr(i, 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  function norm(t) {
    t = t || {};
    return {
      color: valid(t.color) ? t.color.toLowerCase() : DEFAULT.color,
      mode: ['light', 'dark', 'auto'].indexOf(t.mode) >= 0 ? t.mode : DEFAULT.mode,
      size: ['m', 'l', 'xl'].indexOf(t.size) >= 0 ? t.size : DEFAULT.size,
    };
  }
  function apply(t) {
    cur = norm(t);
    var d = document.documentElement;
    var dark = cur.mode === 'dark' || (cur.mode === 'auto' && mq && mq.matches);
    d.style.setProperty('--accent', cur.color);
    d.style.setProperty('--on-accent', lum(cur.color) > 0.42 ? '#111111' : '#ffffff');
    // warna terang (mis. kuning) terlalu pucat untuk teks di latar putih: pakai versi lebih gelap
    var L = lum(cur.color);
    d.style.setProperty('--accent-text', L > 0.25 ? 'color-mix(in srgb, ' + cur.color + ' ' + (L > 0.5 ? 45 : 65) + '%, #000)' : cur.color);
    d.dataset.mode = dark ? 'dark' : 'light';
    d.dataset.size = cur.size;
    var m = document.querySelector('meta[name=theme-color]');
    if (m) m.content = dark ? '#16191c' : '#ffffff';
    return cur;
  }
  function load() {
    try { return norm(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return norm(); }
  }
  function save(t) {
    apply(t);
    try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch (e) {}
    return cur;
  }
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (cur.mode === 'auto') apply(cur); });

  window.THEME = {
    PRESETS: PRESETS, DEFAULT: DEFAULT,
    get: function () { return cur; },
    apply: apply, load: load, save: save, norm: norm, lum: lum,
  };
  apply(load());
})();
