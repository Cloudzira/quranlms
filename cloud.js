// Login & penyimpanan data (Firebase Authentication + Realtime Database)
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getAuth, createUserWithEmailAndPassword, inMemoryPersistence, initializeAuth, signInWithEmailAndPassword, sendPasswordResetEmail, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { getDatabase, query, orderByChild, equalTo, push, ref, get, update, onValue } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-database.js";

const config = {
  apiKey: "AIzaSyA5HbhGA4plalihQDHpkqs3bdU7zjZN30o",
  authDomain: "quranlms-e2147.firebaseapp.com",
  databaseURL: "https://quranlms-e2147-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "quranlms-e2147",
  appId: "1:68320511925:web:d186882c0e708e6065fbfc"
};
const app = initializeApp(config);
// Tempel URL Apps Script baru di sini untuk mengaktifkan cadangan ke Sheets
const BACKUP_URL = "";
const auth = getAuth(app), db = getDatabase(app);
const $ = id => document.getElementById(id);
const staff = () => ['guru', 'admin'].includes(window.state.session?.role);
let known = {}, stops = [], raw = {};
let sid = '', base = '', isSuper = false; // sekolah aktif

// Ubah state aplikasi menjadi daftar { alamat: data }
function flatten() {
  const st = window.state, out = {};
  st.anggota.forEach(({ password, pinOrtu, ...a }) => out[`anggota/${a.id}`] = a);
  st.materi.forEach(({ tanyaJawab = [], ...m }) => {
    out[`materi/${m.id}`] = m;
    tanyaJawab.forEach(q => out[`tanya/${m.id}/${q.id}`] = q);
  });
  st.ujian.forEach(u => out[`ujian/${u.id}`] = u);
  st.riwayatNilai.forEach(n => out[`nilai/${n.anggotaId}/${n.id}`] = n);
  return out;
}

// Hanya kirim data yang berubah dan boleh ditulis oleh peran ini
window.cloudSave = async () => {
  if (!base) throw new Error('Pilih sekolah dulu');
  const { role, anggotaId } = window.state.session || {};
  const changes = {};
  for (const [path, val] of Object.entries(flatten())) {
    if (known[path] === JSON.stringify(val)) continue;
    const bolehSiswa = role === 'siswa' && !known[path] && (path.startsWith('tanya/') || path.startsWith(`nilai/${anggotaId}/`));
    if (staff() || bolehSiswa) changes[path] = JSON.parse(JSON.stringify(val));
  }
  if (Object.keys(changes).length) await update(ref(db, base), changes);
};

function rebuild() {
  const st = window.state, list = o => Object.values(o || {});
  const mine = !staff();
  st.anggota = mine ? list({ x: raw.anggota }).filter(Boolean) : list(raw.anggota);
  st.materi = list(raw.materi).map(m => ({ ...m, tanyaJawab: list(raw.tanya?.[m.id]) }));
  st.ujian = list(raw.ujian);
  st.riwayatNilai = mine ? list(raw.nilai) : list(raw.nilai).flatMap(list);
  known = Object.fromEntries(Object.entries(flatten()).map(([k, v]) => [k, JSON.stringify(v)]));
  window.bootApp();
}

onAuthStateChanged(auth, async user => {
  stops.forEach(stop => stop()); stops = []; raw = {}; known = {};
  if (!user) return;
  try {
    const p = (await get(ref(db, `v2/users/${user.uid}`))).val();
    if (!p) throw new Error('profil');
    isSuper = p.role === 'superadmin';
    sid = isSuper ? sessionStorage.getItem('sekolah') || '' : p.sekolahId;
    if (!isSuper && !sid) throw new Error('sekolah');
    base = sid ? `v2/sekolah/${sid}` : '';
    if (isSuper) p.role = 'admin'; // tampilan admin, hak akses tetap diatur rules
    window.state.session = { role: p.role, username: user.email, label: p.nama, isSuper, sekolah: '', anggotaId: p.anggotaId || '' };
    window.state.selectedAnakId = p.anggotaId || '';
    window.bootApp();
    adminPanel(p.role === 'admin');
    if (isSuper) superPanel();
    if (!base) return;
    get(ref(db, `${base}/info/nama`)).then(s => { window.state.session.sekolah = s.val() || ''; window.bootApp(); }).catch(() => {});
    const own = staff() ? '' : `/${p.anggotaId}`;
    const paths = { materi: 'materi', tanya: 'tanya', ujian: 'ujian', anggota: 'anggota' + own, nilai: 'nilai' + own };
    for (const [key, path] of Object.entries(paths)) {
      stops.push(onValue(ref(db, `${base}/${path}`), snap => { raw[key] = snap.val(); rebuild(); },
        () => window.showToast('Akses data ditolak. Hubungi admin.', true)));
    }
  } catch {
    window.showToast('Akun belum terdaftar atau server tidak terjangkau.', true);
    signOut(auth);
  }
});

window.cloudLogout = () => { signOut(auth).then(() => location.reload()); };

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  try { await signInWithEmailAndPassword(auth, $('loginEmail').value.trim(), $('loginPass').value); }
  catch { window.showToast('Email atau kata sandi salah, atau koneksi bermasalah.', true); }
});

$('btnReset').addEventListener('click', async () => {
  const email = $('loginEmail').value.trim();
  if (!email) return window.showToast('Isi email dulu.', true);
  try { await sendPasswordResetEmail(auth, email); window.showToast('Jika email terdaftar, tautan reset akan dikirim.'); }
  catch { window.showToast('Gagal mengirim tautan reset.', true); }
});

// ===== Panel admin: kelola akun & cadangan =====
// Instance kedua agar admin tidak ikut keluar saat membuat akun baru
const maker = initializeAuth(initializeApp(config, 'maker'), { persistence: inMemoryPersistence });
const box = 'w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2';
const btn = 'rounded-xl bg-emerald-700 text-white font-bold px-4 py-2';

function adminPanel(isAdmin) {
  if (!isAdmin || $('akunPanel')) return;
  setTimeout(importPanel);
  $('view-admin').insertAdjacentHTML('afterbegin', `
  <div id="akunPanel" class="glass rounded-2xl p-4 space-y-3 text-sm">
    <h3 class="font-bold text-base">Akun pengguna</h3>
    <form id="akunForm" class="grid sm:grid-cols-2 gap-2">
      <input id="akNama" class="${box}" placeholder="Nama pengguna" required>
      <input id="akEmail" type="email" class="${box}" placeholder="Email" required>
      <input id="akPass" type="password" minlength="8" autocomplete="new-password" class="${box}" placeholder="Kata sandi awal (min. 8)" required>
      <select id="akRole" class="${box}"><option value="guru">Guru</option><option value="siswa">Anggota</option><option value="ortu">Orang tua</option><option value="admin">Admin Sekolah</option></select>
      <select id="akAnak" class="${box}" aria-label="Anggota terkait"></select>
      <button class="${btn}">Buat akun</button>
    </form>
    <ul id="akunList" class="divide-y divide-slate-200 dark:divide-slate-800"></ul>
    <button type="button" id="btnBackup" class="${btn}" ${BACKUP_URL ? '' : 'hidden'}>Cadangkan ke Google Sheets</button>
  </div>`);

  $('akAnak').addEventListener('focus', () => {
    const old = $('akAnak').value;
    $('akAnak').replaceChildren(new Option('Pilih anggota (untuk anggota/orang tua)', ''), ...window.state.anggota.map(a => new Option(a.nama, a.id)));
    $('akAnak').value = old;
  });
  $('akAnak').dispatchEvent(new Event('focus'));

  $('akunForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (!sid) return window.showToast('Pilih sekolah dulu.', true);
    const role = $('akRole').value, perluAnak = ['siswa', 'ortu'].includes(role);
    if (perluAnak && !$('akAnak').value) return window.showToast('Pilih anggota terkait.', true);
    try {
      const { user } = await createUserWithEmailAndPassword(maker, $('akEmail').value.trim(), $('akPass').value);
      await update(ref(db, `v2/users/${user.uid}`), { role, nama: $('akNama').value.trim(), email: user.email, anggotaId: perluAnak ? $('akAnak').value : '', sekolahId: sid });
      await signOut(maker);
      e.target.reset();
      window.showToast('Akun dibuat.');
    } catch (err) {
      window.showToast(err.code === 'auth/email-already-in-use' ? 'Email sudah dipakai.' : 'Akun gagal dibuat.', true);
    }
  });

  if (sid) stops.push(onValue(query(ref(db, 'v2/users'), orderByChild('sekolahId'), equalTo(sid)), snap => {
    $('akunList').replaceChildren(...Object.entries(snap.val() || {}).map(([uid, u]) => {
      const li = document.createElement('li');
      li.className = 'flex justify-between gap-2 py-2';
      li.textContent = `${u.nama} (${{ admin: 'Admin Sekolah', guru: 'Guru', siswa: 'Anggota', ortu: 'Orang tua' }[u.role] || u.role})`;
      if (uid !== auth.currentUser.uid) {
        const b = document.createElement('button');
        b.className = 'underline text-red-600';
        b.textContent = 'Cabut akses';
        let yakin = false;
        b.onclick = () => {
          if (!yakin) { yakin = true; b.textContent = 'Klik lagi untuk mencabut'; return; }
          update(ref(db, 'v2/users'), { [uid]: null });
        };
        li.append(b);
      }
      return li;
    }));
  }));

  $('btnBackup').addEventListener('click', async () => {
    try {
      const { anggota, materi, ujian, riwayatNilai } = window.state;
      const res = await fetch(BACKUP_URL, { method: 'POST', body: JSON.stringify({ sekolahId: sid, token: await auth.currentUser.getIdToken(), data: { anggota, materi, ujian, nilai: riwayatNilai } }) });
      const out = await res.json();
      window.showToast(out.ok ? 'Cadangan tersimpan.' : 'Cadangan ditolak.', !out.ok);
    } catch { window.showToast('Cadangan gagal dikirim.', true); }
  });
}

// ===== Panel Super Admin: kelola sekolah =====
function superPanel() {
  if ($('superPanel')) return;
  $('view-admin').insertAdjacentHTML('afterbegin', `
  <div id="superPanel" class="glass rounded-2xl p-4 space-y-3 text-sm">
    <h3 class="font-bold text-base">Sekolah</h3>
    <form id="sekolahForm" class="flex gap-2">
      <input id="skNama" class="${box}" placeholder="Nama sekolah baru" required>
      <button class="${btn}">Tambah</button>
    </form>
    <select id="skPilih" class="${box}" aria-label="Sekolah yang dikelola"></select>
    <button type="button" id="skStatus" class="underline" hidden></button>
  </div>`);
  let semua = {};
  stops.push(onValue(ref(db, 'v2/sekolah'), snap => {
    semua = snap.val() || {};
    $('skPilih').replaceChildren(new Option('Pilih sekolah yang dikelola', ''),
      ...Object.entries(semua).map(([id, s]) => new Option(s.info?.nama + (s.info?.aktif ? '' : ' (nonaktif)'), id)));
    $('skPilih').value = sid;
    $('skStatus').hidden = !semua[sid];
    $('skStatus').textContent = semua[sid]?.info?.aktif ? 'Nonaktifkan sekolah ini' : 'Aktifkan sekolah ini';
  }));
  const pindah = id => { sessionStorage.setItem('sekolah', id); location.reload(); };
  $('skPilih').onchange = e => pindah(e.target.value);
  $('skStatus').onclick = () => update(ref(db, `v2/sekolah/${sid}/info`), { aktif: !semua[sid].info.aktif });
  $('sekolahForm').onsubmit = async e => {
    e.preventDefault();
    const id = push(ref(db, 'v2/sekolah')).key;
    try {
      await update(ref(db, `v2/sekolah/${id}/info`), { nama: $('skNama').value.trim(), aktif: true });
      pindah(id);
    } catch { window.showToast('Gagal menambah sekolah. Periksa rules.', true); }
  };
}

// ===== Impor guru & anggota dari spreadsheet =====
const KOLOM = ['peran', 'nama', 'email', 'sandi', 'nis', 'kelas', 'target', 'nama_ortu', 'email_ortu', 'sandi_ortu'];

async function buatAkun(email, sandi, profil) {
  if (!email.includes('@') || sandi.length < 8) throw new Error('email tidak valid atau sandi kurang dari 8 karakter');
  const { user } = await createUserWithEmailAndPassword(maker, email, sandi);
  await update(ref(db, `v2/users/${user.uid}`), { ...profil, email: user.email, sekolahId: sid });
  await signOut(maker);
}

async function imporBaris(r) {
  const peran = r.peran.toLowerCase();
  if (!r.nama) throw new Error('nama kosong');
  if (peran === 'guru') return buatAkun(r.email, r.sandi, { role: 'guru', nama: r.nama, anggotaId: '' });
  if (peran !== 'siswa') throw new Error('peran harus guru atau siswa');
  if (!r.nis || !r.kelas) throw new Error('nis dan kelas wajib diisi');

  // NIS yang sudah ada dipakai lagi, sehingga nilai lama tidak tertimpa
  const semua = (await get(ref(db, `${base}/anggota`))).val() || {};
  let id = Object.values(semua).find(a => String(a.nis) === r.nis)?.id;
  if (!id) {
    id = push(ref(db, `${base}/anggota`)).key;
    await update(ref(db, `${base}/anggota/${id}`), { id, nis: r.nis, nama: r.nama, kelas: r.kelas, targetHafalan: r.target, progressHafalan: 0, ortu: r.nama_ortu, nilaiTahsin: 0, nilaiTahfizh: 0, catatan: '' });
  }
  const gagal = [];
  if (r.email) await buatAkun(r.email, r.sandi, { role: 'siswa', nama: r.nama, anggotaId: id }).catch(e => gagal.push('akun siswa: ' + pesan(e)));
  if (r.email_ortu) await buatAkun(r.email_ortu, r.sandi_ortu, { role: 'ortu', nama: r.nama_ortu || 'Wali ' + r.nama, anggotaId: id }).catch(e => gagal.push('akun orang tua: ' + pesan(e)));
  if (gagal.length) throw new Error(gagal.join('; '));
}

function pesan(e) {
  return { 'auth/email-already-in-use': 'email sudah terdaftar', 'auth/too-many-requests': 'terlalu banyak permintaan, coba lagi nanti', 'auth/invalid-email': 'format email salah' }[e.code] || e.message;
}

function importPanel() {
  if (!sid || $('imporPanel')) return;
  $('akunPanel').insertAdjacentHTML('afterend', `
  <div id="imporPanel" class="glass rounded-2xl p-4 space-y-3 text-sm">
    <h3 class="font-bold text-base">Impor guru dan siswa dari spreadsheet</h3>
    <button type="button" id="btnTemplat" class="underline">Unduh templat Excel</button>
    <input id="fileImpor" type="file" accept=".xlsx,.xls,.csv" class="${box}">
    <button type="button" id="btnImpor" class="${btn}">Impor data</button>
    <p id="imporStatus" role="status"></p>
    <ul id="imporGagal" class="text-red-600"></ul>
  </div>`);

  $('btnTemplat').onclick = () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([KOLOM]), 'Data');
    XLSX.writeFile(wb, 'templat-impor-quranlms.xlsx');
  };

  $('btnImpor').onclick = async () => {
    const file = $('fileImpor').files[0];
    if (!file) return window.showToast('Pilih file dulu.', true);
    $('btnImpor').disabled = true;
    $('imporGagal').replaceChildren();
    try {
      const wb = XLSX.read(await file.arrayBuffer());
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
      if (!rows.length) throw new Error('File kosong');
      let sukses = 0;
      for (const [i, row] of rows.entries()) {
        const r = Object.fromEntries(KOLOM.map(k => [k, String(row[k] ?? '').trim()]));
        $('imporStatus').textContent = `Memproses ${i + 1} dari ${rows.length}. Jangan tutup halaman ini.`;
        try { await imporBaris(r); sukses++; }
        catch (e) {
          const li = document.createElement('li');
          li.textContent = `Baris ${i + 2} (${r.nama}): ${pesan(e)}`;
          $('imporGagal').append(li);
        }
      }
      $('imporStatus').textContent = `Selesai: ${sukses} baris berhasil, ${rows.length - sukses} bermasalah.`;
    } catch {
      $('imporStatus').textContent = 'File tidak terbaca. Gunakan templat yang disediakan.';
    }
    $('btnImpor').disabled = false;
  };
}
