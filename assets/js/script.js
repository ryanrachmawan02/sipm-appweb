/* =====================================================
   SIPM - script.js (dipakai semua halaman)
   Backend: Google Apps Script (lihat Code.gs)
   ===================================================== */

/* >>> WAJIB DIISI: URL Web App hasil Deploy Apps Script (berakhiran /exec) <<< */
const API_URL = 'https://script.google.com/macros/s/AKfycbxrDMYtE3ZDQPS-P_htE0Cp1SKtE1ztDbN1ZmDxdCcvrVa9SC-bSbfvoFIN0Wd-Sau5/exec';

const KATEGORI = ['Akademik', 'Fasilitas', 'Administrasi', 'Keuangan', 'Dosen', 'Organisasi', 'Lainnya'];
const STATUS = ['Menunggu', 'Diproses', 'Selesai', 'Ditolak'];

/* Halaman di dalam subfolder (admin/, mahasiswa/) memakai data-base="../" pada <body> */
const BASE = (document.body && document.body.dataset.base) || '';

/* ---------- Session (localStorage) ---------- */
const Session = {
  get token() { try { return localStorage.getItem('sipm_token'); } catch (e) { return null; } },
  get user() { try { return JSON.parse(localStorage.getItem('sipm_user') || 'null'); } catch (e) { return null; } },
  save(token, user) {
    localStorage.setItem('sipm_token', token);
    localStorage.setItem('sipm_user', JSON.stringify(user));
  },
  setUser(user) { localStorage.setItem('sipm_user', JSON.stringify(user)); },
  clear() {
    try { localStorage.removeItem('sipm_token'); localStorage.removeItem('sipm_user'); } catch (e) { /* abaikan */ }
  }
};

/* ---------- Panggilan API ---------- */
async function api(action, data = {}, opts = {}) {
  if (!API_URL || API_URL.indexOf('GANTI_') === 0) {
    throw new Error('API_URL belum diisi. Buka assets/js/script.js lalu isi dengan URL Web App Apps Script.');
  }
  const body = Object.assign({ action: action }, data);
  if (opts.auth !== false) body.token = Session.token;

  let res;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // text/plain agar tidak kena preflight CORS
      body: JSON.stringify(body),
      redirect: 'follow'
    });
  } catch (e) {
    throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet dan URL Web App.');
  }

  let json;
  try { json = await res.json(); } catch (e) {
    throw new Error('Respon server tidak valid. Pastikan Web App di-deploy dengan akses "Anyone" dan sudah memakai versi terbaru.');
  }

  if (!json.success) {
    if (json.code === 'AUTH') {
      Session.clear();
      if (!opts.noRedirect) location.href = BASE + 'login.html';
    }
    throw new Error(json.message || 'Terjadi kesalahan.');
  }
  return json.data;
}

/* ---------- Helper DOM & format ---------- */
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function fmtDate(s) {
  if (!s) return '-';
  const parts = String(s).split(' ');
  const d = parts[0].split('-');
  if (d.length !== 3) return esc(s);
  const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return (+d[2]) + ' ' + bln[+d[1] - 1] + ' ' + d[0] + (parts[1] ? ', ' + parts[1].slice(0, 5) : '');
}

function todayStr() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function badge(status) {
  const cls = { Menunggu: 'warning', Diproses: 'info', Selesai: 'success', Ditolak: 'danger' }[status] || 'secondary';
  return '<span class="badge badge-' + cls + '">' + esc(status) + '</span>';
}

function getParam(name) { return new URLSearchParams(location.search).get(name); }

function fillSelect(sel, items, placeholder) {
  const el = typeof sel === 'string' ? $(sel) : sel;
  el.innerHTML = (placeholder ? '<option value="">' + esc(placeholder) + '</option>' : '') +
    items.map(i => '<option value="' + esc(i) + '">' + esc(i) + '</option>').join('');
}

function showAlert(sel, msg, type) {
  const el = $(sel);
  el.className = 'alert alert-' + (type || 'danger');
  el.textContent = msg;
  el.hidden = false;
}

function hideAlert(sel) { $(sel).hidden = true; }

function toast(msg, type) {
  const t = document.createElement('div');
  t.className = 'toast toast-' + (type || 'success');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

function setLoading(btn, on, text) {
  if (on) {
    btn.dataset.label = btn.textContent;
    btn.textContent = text || 'Memproses...';
    btn.disabled = true;
  } else {
    btn.textContent = btn.dataset.label || btn.textContent;
    btn.disabled = false;
  }
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(new Error('Gagal membaca file.'));
    r.readAsDataURL(file);
  });
}

/* ---------- Modal ---------- */
function openModal(title, html) {
  closeModal();
  const m = document.createElement('div');
  m.className = 'modal-overlay';
  m.id = 'modal';
  m.innerHTML = '<div class="modal"><div class="modal-head"><h3>' + esc(title) +
    '</h3><button class="modal-close" type="button" aria-label="Tutup">&times;</button></div><div class="modal-body">' + html + '</div></div>';
  m.addEventListener('click', e => { if (e.target === m || e.target.classList.contains('modal-close')) closeModal(); });
  document.body.appendChild(m);
}

function closeModal() { const m = $('#modal'); if (m) m.remove(); }

/* ---------- Detail pengaduan (dipakai mahasiswa & admin) ---------- */
function renderDetail(p, t) {
  const lampiran = p.lampiran && /^https:\/\//.test(p.lampiran)
    ? '<p class="mt"><a href="' + esc(p.lampiran) + '" target="_blank" rel="noopener">📎 Lihat lampiran</a></p>' : '';
  const replies = t.length
    ? t.map(x => '<div class="reply"><div class="reply-head"><b>' + esc(x.admin_nama) + '</b><span>' + fmtDate(x.created_at) +
      '</span></div><p class="pre">' + esc(x.isi) + '</p></div>').join('')
    : '<p class="muted" style="margin-top:8px">Belum ada tanggapan.</p>';
  return '<div class="detail-grid">' +
    '<div><span class="lbl">ID Pengaduan</span><b>' + esc(p.id) + '</b></div>' +
    '<div><span class="lbl">Status</span>' + badge(p.status) + '</div>' +
    '<div><span class="lbl">Pelapor</span>' + esc(p.nama) + ' (' + esc(p.nim) + ')</div>' +
    '<div><span class="lbl">Kategori</span>' + esc(p.kategori) + '</div>' +
    '<div><span class="lbl">Tanggal Dibuat</span>' + fmtDate(p.created_at) + '</div>' +
    '<div><span class="lbl">Update Terakhir</span>' + fmtDate(p.updated_at) + '</div></div>' +
    '<h4 class="mt">' + esc(p.judul) + '</h4><p class="pre">' + esc(p.isi) + '</p>' + lampiran +
    '<h4 class="mt">Tanggapan</h4>' + replies;
}

/* ---------- Auth guard & layout ---------- */
const NAV = {
  mahasiswa: [
    { key: 'dashboard', href: 'mahasiswa/dashboard.html', icon: '🏠', label: 'Dashboard' },
    { key: 'buat', href: 'mahasiswa/buat_pengaduan.html', icon: '✍️', label: 'Buat Pengaduan' },
    { key: 'riwayat', href: 'mahasiswa/riwayat.html', icon: '📋', label: 'Riwayat' },
    { key: 'profil', href: 'mahasiswa/profil.html', icon: '👤', label: 'Profil' }
  ],
  admin: [
    { key: 'dashboard', href: 'admin/dashboard.html', icon: '🏠', label: 'Dashboard' },
    { key: 'pengaduan', href: 'admin/pengaduan.html', icon: '📨', label: 'Pengaduan' },
    { key: 'mahasiswa', href: 'admin/mahasiswa.html', icon: '🎓', label: 'Mahasiswa' },
    { key: 'laporan', href: 'admin/laporan.html', icon: '📊', label: 'Laporan' }
  ]
};

function homeOf(role) { return BASE + (role === 'admin' ? 'admin' : 'mahasiswa') + '/dashboard.html'; }

function redirectIfLoggedIn() {
  const u = Session.user;
  if (Session.token && u) location.replace(homeOf(u.role));
}

function initApp(opt) {
  const user = Session.user;
  if (!Session.token || !user) { location.replace(BASE + 'login.html'); return false; }
  if (user.role !== opt.role) { location.replace(homeOf(user.role)); return false; }

  document.title = opt.title + ' | SIPM';
  const nav = NAV[opt.role].map(n =>
    '<a href="' + BASE + n.href + '" class="' + (n.key === opt.page ? 'active' : '') + '"><span>' + n.icon + '</span>' + n.label + '</a>').join('');

  const shell = document.createElement('div');
  shell.className = 'app';
  shell.innerHTML =
    '<aside class="sidebar" id="sidebar">' +
      '<div class="brand"><span>🎓</span><div>SIPM<small>Pengaduan Mahasiswa</small></div></div>' +
      '<nav>' + nav + '</nav>' +
      '<div class="side-foot">© ' + new Date().getFullYear() + ' SIPM</div>' +
    '</aside>' +
    '<div class="main">' +
      '<header class="topbar">' +
        '<div class="topbar-left"><button class="menu-btn" id="menuBtn" type="button" aria-label="Menu">☰</button><h2>' + esc(opt.title) + '</h2></div>' +
        '<div class="user-box">' +
          '<div class="user-info"><b id="uName">' + esc(user.nama) + '</b><span>' + esc(user.role) + '</span></div>' +
          '<div class="avatar">' + esc((user.nama || '?').charAt(0).toUpperCase()) + '</div>' +
          '<button class="btn btn-light btn-sm" id="btnLogout" type="button">Keluar</button>' +
        '</div>' +
      '</header>' +
      '<main class="content" id="main-content"></main>' +
    '</div>';

  const content = $('#app-content');
  document.body.insertBefore(shell, document.body.firstChild);
  $('#main-content').appendChild(content);

  $('#menuBtn').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  $('#main-content').addEventListener('click', () => $('#sidebar').classList.remove('open'));
  $('#btnLogout').addEventListener('click', logout);
  return true;
}

async function logout() {
  try { await api('logout', {}, { noRedirect: true }); } catch (e) { /* abaikan */ }
  Session.clear();
  location.href = BASE + 'login.html';
}

/* ---------- Peringatan bila dibuka lewat file:// ---------- */
(function () {
  if (location.protocol === 'file:') {
    const b = document.createElement('div');
    b.className = 'file-warning';
    b.innerHTML = '⚠️ Halaman dibuka langsung dari file. Jalankan Apache di XAMPP lalu buka <b>http://localhost/pengaduan_mahasiswa01/login.html</b> agar sesi login berfungsi di semua browser.';
    document.body.appendChild(b);
  }
})();
