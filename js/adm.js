// Administrasi guru: guru mengunggah perangkat ajar, admin sekolah melihat & memantau
import * as F from './firebase.js';
import { bisaUnggah, unggah } from './upload.js';
import { h, toast, dialog, safeUrl, tgl, previewUrl, tipeBerkas, pesan } from './ui.js';
const { db, ref, set, push } = F;

const JENIS = ['Silabus / CP', 'ATP', 'RPP / Modul Ajar', 'Prota', 'Prosem', 'KKTP', 'Jurnal Mengajar', 'Penilaian', 'Lainnya'];
const WAJIB = JENIS.slice(0, 5); // dipakai untuk rekap kelengkapan
const SEMESTER = ['Ganjil', 'Genap', 'Satu tahun'];
const tahunKini = () => { const d = new Date(), y = d.getFullYear() - (d.getMonth() < 6 ? 1 : 0); return `${y}/${y + 1}`; };

const semua = S => Object.entries(S.adm || {})
  .flatMap(([uid, docs]) => Object.entries(docs || {}).map(([id, d]) => ({ ...d, id, uid })))
  .sort((a, b) => b.dibuat - a.dibuat);

const opsi = (list, pilih) => list.map(([v, t]) => h`<option value="${v}" ${v === pilih ? 'selected' : ''}>${t}</option>`);
const sama = list => list.map(x => [x, x]);

function kartu(S, d) {
  const u = safeUrl(d.url), t = tipeBerkas({ nama: d.berkas, url: u }), pv = u && previewUrl(u), milik = d.uid === S.user.uid;
  return h`<div class="file"><span class="ficon" aria-hidden="true">${t.ic}</span><div><b>${d.judul}</b>
<small>${d.jenis} • ${d.tahun} • ${d.semester}${d.kelas ? ' • ' + d.kelas : ''}</small><small>${milik ? '' : d.guruNama + ' • '}${tgl(d.diubah || d.dibuat)}</small></div>
<div class="acts">${pv ? h`<button class="btn ghost sm" data-act="preview" data-url="${pv}" data-nama="${d.judul}">Pratinjau</button>` : ''}
${u ? h`<a class="btn sm" href="${u}" target="_blank" rel="noopener noreferrer">Buka</a>` : ''}
${milik && S.p.role === 'guru' ? h`<button class="btn ghost sm" data-act="admUbah" data-id="${d.id}">Ubah</button><button class="btn danger sm" data-act="admHapus" data-id="${d.id}">Hapus</button>` : ''}</div></div>`;
}

function rekap(S, docs) {
  const gurus = Object.entries(S.users).filter(([, u]) => u.role === 'guru');
  if (!gurus.length) return '';
  return h`<section class="card"><div class="sec"><h2>Kelengkapan guru</h2></div><div class="list" style="margin-top:12px">${gurus.map(([id, u]) => {
    const ada = new Set(docs.filter(d => d.uid === id).map(d => d.jenis));
    return h`<div class="item"><div><b>${u.nama}</b><br><small>${WAJIB.filter(j => ada.has(j)).length} dari ${WAJIB.length} dokumen pokok</small></div>
<div class="acts">${WAJIB.map(j => h`<span class="chip ${ada.has(j) ? '' : 'off'}">${ada.has(j) ? '✓ ' : ''}${j}</span>`)}</div></div>`;
  })}</div></section>`;
}

export function admView(S) {
  const admin = S.p.role === 'admin', f = S.f, all = semua(S);
  const tahun = [...new Set([tahunKini(), ...all.map(d => d.tahun)])].sort().reverse();
  const setahun = all.filter(d => !f.tahun || d.tahun === f.tahun);
  const list = setahun.filter(d => (!f.jenis || d.jenis === f.jenis) && (!f.guru || d.uid === f.guru));
  const guru = [...new Map(all.map(d => [d.uid, d.guruNama]))];
  const kosong = (t, k) => h`<div class="card empty"><b>${t}</b>${k}</div>`;
  return h`<a href="#/" class="mu" style="text-decoration:none">← Kembali</a>
<section class="card hero"><small>${admin ? 'Pantauan Admin Sekolah' : 'Ruang guru'}</small><h1>Administrasi Guru</h1><p class="mu">Silabus, ATP, RPP/Modul Ajar, Prota, Prosem, dan perangkat lainnya.</p></section>
${admin && S.adm ? rekap(S, setahun) : ''}
<section class="sec"><h2>Dokumen (${list.length})</h2>${admin ? '' : h`<button class="btn" data-act="admTambah">+ Dokumen</button>`}</section>
<div class="acts">
<select data-f="tahun" aria-label="Tahun ajaran" style="width:auto"><option value="">Semua tahun</option>${opsi(sama(tahun), f.tahun)}</select>
<select data-f="jenis" aria-label="Jenis dokumen" style="width:auto"><option value="">Semua jenis</option>${opsi(sama(JENIS), f.jenis)}</select>
${admin ? h`<select data-f="guru" aria-label="Guru" style="width:auto"><option value="">Semua guru</option>${opsi(guru, f.guru)}</select>` : ''}</div>
${!S.adm ? kosong('Memuat dokumen…', '') : list.length ? h`<div class="card files">${list.map(d => kartu(S, d))}</div>` : kosong('Belum ada dokumen', admin ? 'Belum ada unggahan yang sesuai pilihan.' : 'Klik "+ Dokumen" untuk mengunggah.')}`;
}

function admDialog(S, id) {
  const m = id ? S.adm[S.user.uid][id] : {}, th = Number(tahunKini().slice(0, 4));
  const tahun = [...new Set([m.tahun, `${th + 1}/${th + 2}`, `${th}/${th + 1}`, `${th - 1}/${th}`].filter(Boolean))];
  let namaBerkas = m.berkas || '', sibuk = false;
  dialog({ title: id ? 'Ubah dokumen' : 'Unggah administrasi',
    body: h`<label>Jenis<select name="jenis">${opsi(sama(JENIS), m.jenis || JENIS[0])}</select></label>
<label>Judul<input name="judul" required maxlength="200" placeholder="Contoh: Modul Ajar Tahsin Kelas 7" value="${m.judul || ''}"></label>
<label>Tahun ajaran<select name="tahun">${opsi(sama(tahun), m.tahun || tahunKini())}</select></label>
<label>Semester<select name="semester">${opsi(sama(SEMESTER), m.semester || (new Date().getMonth() < 6 ? 'Genap' : 'Ganjil'))}</select></label>
<label>Kelas (opsional)<input name="kelas" maxlength="40" value="${m.kelas || ''}"></label>
${bisaUnggah() ? h`<label>Unggah berkas (maks. 10 MB)<input type="file" data-up accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx"></label><small data-st></small>` : ''}
<label>Tautan berkas<input name="url" type="url" required placeholder="Terisi otomatis, atau tempel tautan Google Drive" value="${m.url || ''}"></label>`,
    onOpen(d) {
      d.querySelector('[data-up]')?.addEventListener('change', async e => {
        const file = e.target.files[0], st = d.querySelector('[data-st]'), url = d.querySelector('[name=url]'); if (!file) return;
        sibuk = true;
        try { url.value = await unggah(file, p => st.textContent = `Mengunggah… ${p}%`); namaBerkas = file.name; st.textContent = 'Terunggah ✓'; }
        catch (err) { st.textContent = ''; toast(pesan(err), true); }
        sibuk = false;
      });
      d.querySelector('[name=url]').addEventListener('input', () => namaBerkas = '');
    },
    async onSubmit(f) {
      if (sibuk) throw new Error('Tunggu sampai unggahan selesai.');
      const url = safeUrl(f.url.value); if (!url) throw new Error('Tautan berkas tidak valid.');
      const judul = f.judul.value.trim(); if (!judul) throw new Error('Judul wajib diisi.');
      const base = `v2/sekolah/${S.sid}/admguru/${S.user.uid}`;
      await set(ref(db, `${base}/${id || push(ref(db, base)).key}`), { jenis: f.jenis.value, judul, tahun: f.tahun.value, semester: f.semester.value,
        kelas: f.kelas.value.trim(), url, berkas: namaBerkas, guruNama: S.p.nama, dibuat: m.dibuat || Date.now(), diubah: Date.now() });
      toast('Dokumen tersimpan.');
    } });
}

export const admAksi = S => ({
  admTambah() { admDialog(S); },
  admUbah(el) { admDialog(S, el.dataset.id); },
  admHapus(el) { if (confirm('Hapus dokumen ini?')) set(ref(db, `v2/sekolah/${S.sid}/admguru/${S.user.uid}/${el.dataset.id}`), null).then(() => toast('Dokumen dihapus.')).catch(e => toast(pesan(e), true)); }
});
