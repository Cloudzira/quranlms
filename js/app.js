import * as F from './firebase.js';
import { bisaUnggah, unggah } from './upload.js';
import { h, raw, str, esc, toast, dialog, safeUrl, ytId, tgl, previewUrl, tipeBerkas, pesan } from './ui.js';
import { admView, admAksi } from './adm.js';
import { capaianSiswa, capaianGuru, cekCapaian, capaianAksi, pantau } from './capaian.js';
const { db, auth, ref, get, set, update, onValue, push, query, orderByChild, equalTo } = F;

const $app = document.getElementById('app');
const NAMA = { superadmin: 'Super Admin', admin: 'Admin Sekolah', guru: 'Guru' };
const S = { ready: false, user: null, p: null, sid: '', sNama: '', pilih: '', ruang: {}, ruangOk: false, users: {}, indeks: {},
  bahan: null, bahanKey: '', q: '', urut: 'lama', cap: null, siswa: null, aktif: '', tk: '', tj: null, edit: false, pub: null, pubKey: '', subs: [], uUn: null, bahanUn: null, adm: null, f: { tahun: '', jenis: '', guru: '' } };

document.documentElement.dataset.theme = localStorage.getItem('qlms_theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

const meta = () => document.querySelector('meta[name=theme-color]')?.setAttribute('content', document.documentElement.dataset.theme === 'dark' ? '#0a1222' : '#1e3a8a');
meta();

// ===== Routing & data =====
const route = () => { const p = location.hash.replace(/^#\/?/, '').split('/'); return p[0] === 'k' ? { v: 'pub', k: p.slice(1).join('_') } : p[0] === 'r' ? { v: 'pub', s: p[1], r: p[2] } : p[0] === 'ruang' ? { v: 'ruang', r: p[1] } : p[0] === 'adm' ? { v: 'adm' } : { v: 'home' }; };
const shareLink = (s, r) => { const k = S.ruang[r]?.slug; return `${location.origin}${location.pathname}#/${k ? 'k/' + k.split('_').join('/') : `r/${s}/${r}`}`; };
const slug = t => String(t || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f']/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 60).replace(/^-|-$/g, '') || 'kelas';
// Alamat: nama-sekolah/nama-guru/nama-ruang (diberi -2, -3 bila sudah dipakai)
async function buatTautan(rid) {
  const r = S.ruang[rid], dasar = [r.sekolahNama || S.sNama, r.guruNama, r.nama].map(slug).join('_');
  for (let n = 1; n <= 20; n++) {
    const k = n > 1 ? `${dasar}-${n}` : dasar, ada = (await get(ref(db, `v2/tautan/${k}`))).val();
    if (ada && (ada.s !== S.sid || ada.r !== rid)) continue;
    return update(ref(db), { [`v2/tautan/${k}`]: { s: S.sid, r: rid }, [`v2/sekolah/${S.sid}/ruang/${rid}/slug`]: k });
  }
  throw new Error('Nama tautan sudah penuh. Ubah nama ruang.');
}
const fail = e => toast(pesan(e), true);

function watch(q, fn) { S.subs.push(onValue(q, s => { fn(s.val()); render(); }, () => toast('Akses data ditolak. Pastikan sekolah masih aktif.', true))); }
function watchUsers(sid) {
  S.uUn?.(); S.users = {};
  S.uUn = onValue(query(ref(db, 'v2/users'), orderByChild('sekolahId'), equalTo(sid)), s => { S.users = s.val() || {}; render(); }, () => {});
}
function watchBahan(sid, rid) {
  const k = sid + '/' + rid; if (S.bahanKey === k) return;
  S.bahanUn?.(); S.bahanKey = k; S.bahan = null;
  S.bahanUn = onValue(ref(db, `v2/sekolah/${sid}/bahan/${rid}`), s => { S.bahan = s.val() || {}; render(); }, () => { S.bahan = {}; render(); });
}
function ensure() {
  let r = route();
  if (r.v === 'pub' && r.k) {
    if (S.tk !== r.k) {
      const k = S.tk = r.k; S.tj = null; S.pub = null; S.pubKey = '';
      const selesai = v => { if (S.tk !== k) return; S.tj = v || {}; if (!v) S.pub = { err: 1 }; render(); };
      get(ref(db, `v2/tautan/${k}`)).then(s => selesai(s.val())).catch(() => selesai(null));
    }
    r = { v: 'pub', s: S.tj?.s, r: S.tj?.r };
  } else S.tk = '';
  pantau(S, r.v === 'ruang' && S.sid ? r.r : '', render);
  if (r.v === 'ruang' && S.sid) watchBahan(S.sid, r.r);
  else if (r.v === 'pub' && r.s && r.r) {
    watchBahan(r.s, r.r);
    const k = r.s + r.r;
    if (S.pubKey !== k) {
      S.pubKey = k; S.pub = null;
      get(ref(db, `v2/sekolah/${r.s}/ruang/${r.r}`)).then(s => { S.pub = s.val() ? { r: s.val(), s: r.s, id: r.r } : { err: 1 }; render(); }).catch(() => { S.pub = { err: 1 }; render(); });
    }
  } else if (S.bahanKey) { S.bahanUn?.(); S.bahanKey = ''; S.bahan = null; }
}

// Jangan diam di logo bila server tidak menjawab
setTimeout(() => { if (!S.ready) $app.innerHTML = '<div class="splash"><p>Belum tersambung ke server. Periksa internet, lalu muat ulang halaman.</p></div>'; }, 15000);

F.onAuthStateChanged(auth, async u => {
  S.subs.forEach(f => f()); S.subs = []; S.uUn?.(); S.uUn = null;
  Object.assign(S, { user: u, p: null, sid: '', sNama: '', pilih: '', ruang: {}, ruangOk: false, users: {}, indeks: {}, adm: null, f: { tahun: '', jenis: '', guru: '' } });
  if (u) {
    try {
      const p = (await get(ref(db, `v2/users/${u.uid}`))).val();
      if (!p || !NAMA[p.role]) throw 0;
      S.p = p;
      if (p.role === 'superadmin') watch(ref(db, 'v2/indeks'), v => S.indeks = v || {});
      else {
        S.sid = p.sekolahId;
        get(ref(db, `v2/sekolah/${S.sid}/info/nama`)).then(s => { S.sNama = s.val() || ''; render(); }).catch(() => {});
        watch(ref(db, `v2/sekolah/${S.sid}/ruang`), v => { S.ruang = v || {}; S.ruangOk = true; });
        if (p.role === 'admin') watchUsers(S.sid);
        // Admin membaca semua dokumen sekolah, guru hanya miliknya sendiri
        const admin = p.role === 'admin';
        S.subs.push(onValue(ref(db, `v2/sekolah/${S.sid}/admguru${admin ? '' : '/' + u.uid}`),
          s => { S.adm = admin ? s.val() || {} : { [u.uid]: s.val() || {} }; render(); },
          () => { S.adm = {}; toast('Administrasi guru belum bisa dibuka. Publish ulang database.rules.json.', true); render(); }));
      }
    } catch { toast('Akun ini belum terdaftar sebagai pengelola. Hubungi admin sekolah.', true); F.signOut(auth); }
  }
  S.ready = true; render();
});

// ===== Views =====
const shell = (inner, sub) => h`<header class="top"><a class="brand" href="#/"><span class="logo">ق</span><span>QuranLMS<small>${sub || S.sNama || 'Ruang belajar Al-Qur\'an'}</small></span></a>
<div class="right">${S.p ? h`<span class="chip nm">${NAMA[S.p.role]}</span>` : ''}<button class="btn ghost sm" data-act="tema" aria-label="Ganti tema terang/gelap">◐</button>${S.user ? h`<button class="btn ghost sm" data-act="keluar">Keluar</button>` : ''}</div></header>
<main>${inner}</main><footer class="foot">Dibuat dengan ♥ oleh <a href="https://kurniapedia.my.id" target="_blank" rel="noopener">Kurniapedia</a> 2026</footer>`;

const loginView = () => shell(h`<section class="card login"><div style="text-align:center;display:grid;gap:10px;justify-items:center"><span class="logo">ق</span><h1>Masuk QuranLMS</h1>
<p class="mu">Untuk super admin, admin sekolah, dan guru.<br>Siswa &amp; orang tua cukup membuka tautan ruang dari guru.</p></div>
<form data-form="login"><label>Email<input name="email" type="email" required autocomplete="username"></label><label>Kata sandi<input name="pass" type="password" required autocomplete="current-password"></label>
<button class="btn" style="width:100%;margin-top:16px;justify-content:center">Masuk</button></form><button class="btn ghost sm" data-act="reset">Lupa kata sandi?</button></section>`);

const empty = (t, d) => h`<div class="card empty"><b>${t}</b>${d}</div>`;
const sorted = o => Object.entries(o || {}).sort((a, b) => (b[1].dibuat || 0) - (a[1].dibuat || 0));

const userItem = ([id, u]) => h`<div class="item"><div><b>${u.nama}</b><br><small>${u.email}</small></div><div class="acts"><span class="chip">${NAMA[u.role] || u.role}</span>${id !== S.user.uid ? h`<button class="btn danger sm" data-act="cabut" data-uid="${id}">Cabut akses</button>` : ''}</div></div>`;

function superView() {
  const ids = Object.entries(S.indeks), sek = S.indeks[S.pilih];
  const us = Object.entries(S.users).filter(([, u]) => ['admin', 'guru'].includes(u.role));
  return h`<section class="card hero"><small>Super Admin</small><h1>Kelola sekolah &amp; admin</h1><p class="mu">Buat sekolah, lalu tambahkan akun admin sekolahnya.</p></section>
<section class="sec"><h2>Sekolah (${ids.length})</h2><button class="btn" data-act="tambahSekolah">+ Sekolah</button></section>
<div class="grid">${ids.length ? ids.map(([id, s]) => h`<div class="card room" style="${id === S.pilih ? 'border-color:var(--pr)' : ''}"><h3>${s.nama}</h3><span class="chip ${s.aktif ? '' : 'off'}">${s.aktif ? 'Aktif' : 'Nonaktif'}</span>
<div class="acts"><button class="btn sm" data-act="pilihSekolah" data-id="${id}">Kelola akun</button><button class="btn ghost sm" data-act="toggleSekolah" data-id="${id}">${s.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button></div></div>`) : empty('Belum ada sekolah', 'Tambahkan sekolah pertama.')}</div>
${sek ? h`<section class="card"><div class="sec"><h2>Akun di ${sek.nama}</h2><button class="btn" data-act="tambahAkun" data-role="admin">+ Admin Sekolah</button></div><div class="list" style="margin-top:12px">${us.length ? us.map(userItem) : h`<p class="mu">Belum ada akun.</p>`}</div></section>` : ''}`;
}

const admMenu = ket => h`<a class="card room" href="#/adm"><h3>📂 Administrasi Guru</h3><p class="mu" style="margin:0">${ket}</p></a>`;

const roomCard = ([id, r]) => h`<a class="card room" href="#/ruang/${id}"><div class="sec"><h3>${r.nama}</h3><span class="chip ${r.dibagikan ? '' : 'off'}">${r.dibagikan ? 'Dibagikan' : 'Privat'}</span></div><p class="mu" style="margin:0">${r.deskripsi || 'Tanpa deskripsi'}</p><small>👤 ${r.guruNama}</small></a>`;
const ruangSection = (rooms, judul) => h`<section class="sec"><h2>${judul} (${rooms.length})</h2><button class="btn" data-act="buatRuang">+ Ruang</button></section>
<div class="grid">${rooms.length ? rooms.map(roomCard) : empty('Belum ada ruang', 'Buat ruang untuk setiap kelas atau halaqah, lalu posting materi di dalamnya.')}</div>`;

function adminView() {
  const gurus = Object.entries(S.users).filter(([, u]) => u.role === 'guru'), rooms = sorted(S.ruang);
  return h`<section class="card hero"><small>Admin Sekolah</small><h1>${S.sNama || 'Sekolah Anda'}</h1><p class="mu">${gurus.length} guru • ${rooms.length} ruang</p></section>
<section class="card"><div class="sec"><h2>Guru Al-Qur'an</h2><button class="btn" data-act="tambahAkun" data-role="guru">+ Guru</button></div>
<div class="list" style="margin-top:12px">${gurus.length ? gurus.map(userItem) : h`<p class="mu">Belum ada guru. Tambahkan guru agar bisa membuat ruang dan memposting materi.</p>`}</div></section>
${admMenu('Lihat silabus, ATP, RPP, prosem, dan kelengkapan tiap guru.')}
${ruangSection(rooms, 'Semua ruang')}`;
}
function guruView() {
  const rooms = sorted(S.ruang).filter(([, r]) => r.guruUid === S.user.uid);
  return h`<section class="card hero"><small>Assalamu'alaikum</small><h1>${S.p.nama}</h1><p class="mu">Buat ruang untuk kelas Anda, posting materi, lalu bagikan tautannya kepada siswa dan orang tua.</p></section>${admMenu('Unggah silabus, ATP, RPP, prota, prosem, dan lainnya.')}${ruangSection(rooms, 'Ruang saya')}`;
}

function materiCard(id, m, edit) {
  const y = ytId(m.youtube), lam = Object.values(m.lampiran || {});
  return h`<article class="card materi">${y ? h`<div class="video"><iframe loading="lazy" src="https://www.youtube-nocookie.com/embed/${y}" title="${m.judul}" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowfullscreen></iframe></div>` : ''}<div class="mh"><div><h3>${m.judul}</h3><small>${tgl(m.dibuat)}</small></div>
${edit ? h`<div class="acts"><button class="btn ghost sm" data-act="editMateri" data-id="${id}">Ubah</button><button class="btn danger sm" data-act="hapusMateri" data-id="${id}">Hapus</button></div>` : ''}</div>
${m.arab ? h`<div class="arab" lang="ar" dir="rtl">${m.arab}</div>` : ''}
${m.teks ? h`<div class="teks">${m.teks}</div>` : ''}
${lam.length ? h`<div class="files">${lam.map(l => {
    const u = safeUrl(l.url); if (!u) return ''; const t = tipeBerkas(l), pv = previewUrl(u);
    return h`<div class="file"><span class="ficon" aria-hidden="true">${t.ic}</span><div><b>${l.nama || t.label}</b><small>${t.label}</small></div><div class="acts">${pv ? h`<button class="btn ghost sm" data-act="preview" data-url="${pv}" data-nama="${l.nama || t.label}">Pratinjau</button>` : ''}<a class="btn sm" href="${u}" target="_blank" rel="noopener noreferrer">Buka</a></div></div>`;
  })}</div>` : ''}</article>`;
}
const materiItems = () => {
  if (S.bahan === null) return h`<div class="card empty">Memuat materi…</div>`;
  const q = S.q.trim().toLowerCase(); let es = sorted(S.bahan); if (S.urut === 'lama') es.reverse();
  if (q) es = es.filter(([, m]) => `${m.judul} ${m.teks} ${m.arab}`.toLowerCase().includes(q));
  if (es.length) {
    const urutan = sorted(S.bahan).reverse().map(([id]) => id);
    let n = es.findIndex(([id]) => id === S.aktif); if (n < 0) n = 0;
    const [aid, am] = es[n], geser = (i, t) => es[i] ? h`<button class="btn ghost" data-act="pilihMateri" data-id="${es[i][0]}">${t}</button>` : h`<span></span>`;
    return h`<div class="lms"><div style="display:grid;gap:12px;min-width:0">${materiCard(aid, am, S.edit)}<div class="nav">${geser(n - 1, '← Sebelumnya')}${geser(n + 1, 'Berikutnya →')}</div></div>
<aside class="side"><header>Daftar materi (${es.length})</header><ol>${es.map(([id, m]) => h`<li><button data-act="pilihMateri" data-id="${id}" aria-current="${id === aid}"><span class="no">${urutan.indexOf(id) + 1}</span><span><b>${m.judul}</b><small>${ytId(m.youtube) ? '▶ Video' : 'Bacaan'}</small></span></button></li>`)}</ol></aside></div>`;
  }
  return Object.keys(S.bahan).length ? empty('Tidak ada hasil', 'Coba kata kunci lain.') : empty('Belum ada materi', S.edit ? 'Klik "+ Materi" untuk memposting materi pertama.' : 'Guru belum memposting materi.');
};
const materiList = edit => { S.edit = edit; return h`${Object.keys(S.bahan || {}).length > 1 ? h`<div class="tools"><input type="search" data-q placeholder="Cari materi…" value="${S.q}" aria-label="Cari materi"><select data-urut aria-label="Urutan materi"><option value="baru" ${S.urut === 'baru' ? 'selected' : ''}>Terbaru</option><option value="lama" ${S.urut === 'lama' ? 'selected' : ''}>Terlama</option></select></div>` : ''}<div id="mlist">${materiItems()}</div>`; };

function ruangView(rid) {
  if (!S.ruangOk) return shell(h`<div class="card empty">Memuat ruang…</div>`);
  const r = S.ruang[rid];
  if (!r) return shell(empty('Ruang tidak ditemukan', h`<a href="#/">Kembali ke beranda</a>`));
  const can = S.p.role === 'admin' || r.guruUid === S.user.uid, link = shareLink(S.sid, rid);
  return shell(h`<a href="#/" class="mu" style="text-decoration:none">← Kembali</a>
<section class="card hero"><small>Guru: ${r.guruNama}</small><h1>${r.nama}</h1><p class="mu">${r.deskripsi}</p>
${can ? h`<div class="acts" style="margin-top:12px"><button class="btn ghost sm" style="color:inherit;border-color:#fff6" data-act="editRuang">Ubah ruang</button><button class="btn ghost sm" style="color:inherit;border-color:#fff6" data-act="hapusRuang">Hapus ruang</button></div>` : ''}</section>
${can ? h`<section class="card share"><div class="sec"><div><h2>Bagikan ke siswa &amp; orang tua</h2><small>Pemegang tautan dapat melihat materi tanpa akun. Tutup akses kapan saja.</small></div>
<button class="btn ${r.dibagikan ? 'ghost' : ''}" data-act="toggleBagi">${r.dibagikan ? 'Tutup akses' : 'Aktifkan tautan'}</button></div>
${r.dibagikan ? h`<div class="link"><input readonly value="${link}" aria-label="Tautan ruang">${r.slug ? '' : h`<button class="btn" data-act="namaiTautan">Pakai tautan bernama</button>`}<button class="btn bl" data-act="salin" data-link="${link}">Salin</button>
<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Assalamu'alaikum, berikut ruang belajar "${r.nama}" (${r.guruNama}): ${link}`)}">WhatsApp</a>
${navigator.share ? h`<button class="btn ghost" data-act="bagikan" data-link="${link}" data-nama="${r.nama}">Bagikan…</button>` : ''}</div>` : ''}</section>` : ''}
${can ? capaianGuru(S) : ''}
<section class="sec"><h2>Materi</h2>${can ? h`<button class="btn" data-act="tambahMateri">+ Materi</button>` : ''}</section>${materiList(can)}`);
}

function pubView() {
  if (S.pub === null) return shell(h`<div class="card empty">Memuat ruang…</div>`);
  const ru = S.pub.r;
  if (S.pub.err || !ru.dibagikan) return shell(empty('Ruang tidak tersedia', 'Tautan salah atau akses sudah ditutup oleh guru. Hubungi guru Anda untuk tautan terbaru.'), 'Ruang belajar Al-Qur\'an');
  document.title = `${ru.nama} — QuranLMS`;
  return shell(h`<section class="card hero"><small>${ru.sekolahNama} • Guru: ${ru.guruNama}</small><h1>${ru.nama}</h1><p class="mu">${ru.deskripsi}</p></section>${capaianSiswa(S, ru)}${materiList(false)}`, ru.sekolahNama);
}

function render() {
  ensure();
  if (!S.ready) return;
  const r = route();
  let v;
  if (r.v === 'pub') v = pubView();
  else if (!S.user) v = loginView();
  else if (!S.p) return;
  else if (r.v === 'adm' && S.p.role !== 'superadmin') v = shell(admView(S));
  else if (r.v === 'ruang' && S.p.role !== 'superadmin') v = ruangView(r.r);
  else v = shell(S.p.role === 'superadmin' ? superView() : S.p.role === 'admin' ? adminView() : guruView());
  if (r.v !== 'pub') document.title = 'QuranLMS — Ruang Belajar Al-Qur\'an';
  $app.innerHTML = str(v);
}

// ===== Dialog =====
function roomDialog(editId) {
  const e = editId ? S.ruang[editId] : null, admin = S.p.role === 'admin';
  const gurus = Object.entries(S.users).filter(([, u]) => u.role === 'guru');
  dialog({ title: e ? 'Ubah ruang' : 'Buat ruang',
    body: h`<label>Nama ruang<input name="nama" required maxlength="80" placeholder="Contoh: Tahsin Kelas 3A" value="${e?.nama || ''}"></label>
<label>Deskripsi (opsional)<textarea name="deskripsi" maxlength="500" style="min-height:80px">${e?.deskripsi || ''}</textarea></label>
${admin && !e ? h`<label>Guru pengampu<select name="guru"><option value="${S.user.uid}">${S.p.nama} (saya)</option>${gurus.map(([id, u]) => h`<option value="${id}">${u.nama}</option>`)}</select></label>` : ''}`,
    async onSubmit(f) {
      const nama = f.nama.value.trim(), deskripsi = f.deskripsi.value.trim(), base = `v2/sekolah/${S.sid}/ruang`;
      if (e) return update(ref(db, `${base}/${editId}`), { nama, deskripsi });
      const uid = admin ? f.guru.value : S.user.uid;
      const guruNama = uid === S.user.uid ? S.p.nama : S.users[uid].nama, id = push(ref(db, base)).key;
      await set(ref(db, `${base}/${id}`), { nama, deskripsi, guruUid: uid, guruNama, sekolahNama: S.sNama, dibagikan: false, dibuat: Date.now() });
      location.hash = `#/ruang/${id}`; toast('Ruang dibuat. Sekarang posting materi pertama.');
    } });
}

function materiDialog(id) {
  const rid = route().r, m = id ? S.bahan[id] : {}, lam = Object.values(m.lampiran || {});
  const row = (l = {}) => `<div class="row2"><input name="ln" placeholder="Nama berkas" value="${esc(l.nama || '')}"><input name="lu" type="url" placeholder="Tautan Google Drive / PDF / lainnya" value="${esc(l.url || '')}"><button type="button" class="btn ghost sm" data-delrow aria-label="Hapus baris">✕</button></div>`;
  dialog({ wide: true, title: id ? 'Ubah materi' : 'Tambah materi',
    body: h`<label>Judul materi<input name="judul" required maxlength="200" value="${m.judul || ''}"></label>
<label>Tautan video YouTube (opsional)<input name="yt" type="url" placeholder="https://youtu.be/..." value="${m.youtube || ''}"></label>
<label>Ayat / lafaz Arab (opsional)<input name="arab" dir="rtl" lang="ar" style="font:24px Amiri,serif" value="${m.arab || ''}"></label>
<label>Penjelasan / materi teks<textarea name="teks" maxlength="20000">${m.teks || ''}</textarea></label>
<label>Berkas pendukung (Word, PowerPoint, PDF, Excel, dll)</label>
<p class="mu" style="margin:2px 0 4px;font-size:12px">Unggah berkas ke Google Drive, atur akses "Siapa saja yang memiliki link dapat melihat", lalu tempel tautannya di sini.</p>
${bisaUnggah() ? h`<div class="acts" style="align-items:center"><label class="btn ghost sm" style="cursor:pointer;margin:0">⬆ Unggah berkas<input type="file" data-up hidden accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.csv,.mp3,.m4a,.png,.jpg,.jpeg"></label><small id="upst">Maks. 10 MB</small></div>` : ''}<div id="rows">${raw((lam.length ? lam : [{}]).map(row).join(''))}</div><button type="button" class="btn ghost sm" data-addrow style="margin-top:8px">+ Tambah berkas</button>`,
    onOpen(d) { const rows = d.querySelector('#rows');
      d.querySelector('[data-up]')?.addEventListener('change', async e => {
        const file = e.target.files[0], st = d.querySelector('#upst'); if (!file) return;
        try { const url = await unggah(file, p => st.textContent = `Mengunggah… ${p}%`);
          [...rows.children].forEach(r => { if (![...r.querySelectorAll('input')].some(i => i.value.trim())) r.remove(); });
          rows.insertAdjacentHTML('beforeend', row({ nama: file.name, url })); st.textContent = 'Terunggah ✓';
        } catch (err) { st.textContent = 'Maks. 10 MB'; toast(pesan(err), true); }
        e.target.value = '';
      });
      d.addEventListener('click', e => { if (e.target.closest('[data-addrow]')) rows.insertAdjacentHTML('beforeend', row()); e.target.closest('[data-delrow]')?.closest('.row2').remove(); }); },
    async onSubmit(f) {
      const yt = f.yt.value.trim(); if (yt && !ytId(yt)) throw new Error('Tautan YouTube tidak valid.');
      const lampiran = [...f.querySelectorAll('.row2')].map(r => {
        const u = r.querySelector('[name=lu]').value.trim(); if (!u) return null;
        const s = safeUrl(u); if (!s) throw new Error('Tautan berkas harus diawali http:// atau https://');
        return { nama: r.querySelector('[name=ln]').value.trim() || new URL(s).hostname, url: s };
      }).filter(Boolean);
      const d = { judul: f.judul.value.trim(), youtube: yt, arab: f.arab.value.trim(), teks: f.teks.value.trim(), lampiran, dibuat: m.dibuat || Date.now(), diubah: Date.now() };
      if (!d.teks && !yt && !d.arab && !lampiran.length) throw new Error('Isi minimal satu: teks, video, ayat, atau berkas.');
      const base = `v2/sekolah/${S.sid}/bahan/${rid}`;
      const kunci = id || push(ref(db, base)).key; S.aktif = kunci;
      await set(ref(db, `${base}/${kunci}`), d); toast('Materi tersimpan.');
    } });
}

// ===== Aksi =====
const A = {
  ...capaianAksi(S, () => route().r),
  ...admAksi(S),
  tema() { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; localStorage.setItem('qlms_theme', t); meta(); },
  keluar() { F.signOut(auth).then(() => { location.hash = '#/'; }); },
  reset() { const e = prompt('Masukkan email akun Anda:'); if (e) F.sendPasswordResetEmail(auth, e.trim()).then(() => toast('Jika email terdaftar, tautan reset dikirim.')).catch(fail); },
  tambahSekolah() {
    dialog({ title: 'Tambah sekolah', body: h`<label>Nama sekolah<input name="nama" required maxlength="80"></label>`,
      async onSubmit(f) { const nama = f.nama.value.trim(), id = push(ref(db, 'v2/indeks')).key;
        await update(ref(db), { [`v2/sekolah/${id}/info`]: { nama, aktif: true }, [`v2/indeks/${id}`]: { nama, aktif: true } });
        S.pilih = id; watchUsers(id); toast('Sekolah dibuat. Tambahkan admin sekolahnya.'); } });
  },
  pilihSekolah(el) { S.pilih = el.dataset.id; watchUsers(S.pilih); render(); },
  toggleSekolah(el) { const id = el.dataset.id, a = !S.indeks[id].aktif; update(ref(db), { [`v2/sekolah/${id}/info/aktif`]: a, [`v2/indeks/${id}/aktif`]: a }).catch(fail); },
  tambahAkun(el) {
    const role = el.dataset.role, sid = S.p.role === 'superadmin' ? S.pilih : S.sid;
    dialog({ title: role === 'admin' ? 'Tambah admin sekolah' : 'Tambah guru Al-Qur\'an',
      body: h`<label>Nama lengkap<input name="nama" required maxlength="80"></label><label>Email<input name="email" type="email" required autocomplete="off"></label><label>Kata sandi awal (min. 8 karakter)<input name="sandi" type="text" minlength="8" required autocomplete="new-password"></label>`,
      async onSubmit(f) { await F.buatAkun(f.email.value.trim(), f.sandi.value, { role, nama: f.nama.value.trim(), sekolahId: sid });
        toast('Akun dibuat. Berikan email dan kata sandi awal kepada yang bersangkutan.'); } });
  },
  cabut(el) { if (confirm('Cabut akses akun ini?')) set(ref(db, `v2/users/${el.dataset.uid}`), null).then(() => toast('Akses dicabut.')).catch(fail); },
  buatRuang() { roomDialog(); },
  editRuang() { roomDialog(route().r); },
  hapusRuang() {
    if (!confirm('Hapus ruang beserta seluruh materinya?')) return; const rid = route().r;
    update(ref(db), { [`v2/sekolah/${S.sid}/ruang/${rid}`]: null, [`v2/sekolah/${S.sid}/bahan/${rid}`]: null, [`v2/sekolah/${S.sid}/capaian/${rid}`]: null, [`v2/sekolah/${S.sid}/lihat/${rid}`]: null, ...(S.ruang[rid].slug && { [`v2/tautan/${S.ruang[rid].slug}`]: null }) }).then(() => { location.hash = '#/'; toast('Ruang dihapus.'); }).catch(fail);
  },
  toggleBagi() { const rid = route().r, buka = !S.ruang[rid].dibagikan; update(ref(db, `v2/sekolah/${S.sid}/ruang/${rid}`), { dibagikan: buka }).then(() => buka && !S.ruang[rid].slug && buatTautan(rid)).catch(fail); },
  namaiTautan() { buatTautan(route().r).then(() => toast('Tautan bernama siap dibagikan.')).catch(fail); },
  pilihMateri(el) { S.aktif = el.dataset.id; segarkan(); document.getElementById('mlist')?.scrollIntoView(); },
  salin(el) { navigator.clipboard.writeText(el.dataset.link).then(() => toast('Tautan disalin.')).catch(() => { $app.querySelector('.link input')?.select(); toast('Tekan Ctrl+C untuk menyalin.'); }); },
  bagikan(el) { navigator.share({ title: el.dataset.nama, text: `Ruang belajar ${el.dataset.nama}`, url: el.dataset.link }).catch(() => {}); },
  tambahMateri() { materiDialog(); },
  editMateri(el) { materiDialog(el.dataset.id); },
  hapusMateri(el) { if (confirm('Hapus materi ini?')) set(ref(db, `v2/sekolah/${S.sid}/bahan/${route().r}/${el.dataset.id}`), null).then(() => toast('Materi dihapus.')).catch(fail); },
  preview(el) { dialog({ wide: true, title: el.dataset.nama, body: h`<iframe class="pv" src="${el.dataset.url}" title="Pratinjau ${el.dataset.nama}" sandbox="allow-scripts allow-same-origin allow-popups"></iframe>` }); }
};
$app.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el) A[el.dataset.act]?.(el, e); });
$app.addEventListener('submit', async e => {
  const c = e.target.closest('[data-form=capaian]');
  if (c) { e.preventDefault(); if (await cekCapaian(S, c)) render(); return; }
  const f = e.target.closest('[data-form=login]'); if (!f) return; e.preventDefault();
  const b = f.querySelector('button'); b.disabled = true;
  try { await F.signInWithEmailAndPassword(auth, f.email.value.trim(), f.pass.value); }
  catch { toast('Email atau kata sandi salah, atau koneksi bermasalah.', true); b.disabled = false; }
});
const segarkan = () => { const l = document.getElementById('mlist'); if (l) l.innerHTML = str(materiItems()); };
$app.addEventListener('input', e => { if (e.target.matches('[data-q]')) { S.q = e.target.value; segarkan(); } });
$app.addEventListener('change', e => { if (e.target.matches('[data-f]')) { S.f[e.target.dataset.f] = e.target.value; render(); } });
$app.addEventListener('change', e => { if (e.target.matches('[data-urut]')) { S.urut = e.target.value; segarkan(); } });
addEventListener('hashchange', () => { S.q = ''; S.aktif = ''; S.cap = null; scrollTo(0, 0); render(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
