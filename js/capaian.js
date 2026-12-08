// Capaian hafalan, diisi guru langsung di aplikasi.
// capaian/<ruang>/<nisn>      : data lengkap, hanya guru & admin
// lihat/<ruang>/<nisn_KODE>   : salinan untuk siswa, hanya terbaca bila NISN + kode tepat
import * as F from './firebase.js';
import { h, dialog, toast, pesan } from './ui.js';
const { db, ref, get, update, onValue } = F;

const bersihNisn = v => String(v || '').replace(/\D/g, '').replace(/^0+/, '');
const bersihKode = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const angka = v => Math.max(0, Number(String(v ?? '').replace(',', '.')) || 0);
const kodeBaru = () => [...crypto.getRandomValues(new Uint8Array(6))].map(n => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[n % 31]).join('');
const ANGKA = ['pts', 'pas', 'capaian'];
const KOLOM = ['nama', 'kelas', ...ANGKA, 'suratPts', 'suratPas', 'suratCapaian'];

let stop = null, kunci = '';
export function pantau(S, rid, render) {
  const k = rid ? `${S.sid}/${rid}` : '';
  if (k === kunci) return;
  stop?.(); stop = null; kunci = k; S.siswa = null;
  if (k) stop = onValue(ref(db, `v2/sekolah/${S.sid}/capaian/${rid}`), s => { S.siswa = s.val() || {}; render(); }, () => { S.siswa = false; render(); });
}

// Menyimpan data guru dan salinan siswa sekaligus
function tulis(S, rid, daftar) {
  const base = `v2/sekolah/${S.sid}`, u = {};
  daftar.forEach(d => {
    const nisn = bersihNisn(d.nisn), lama = S.siswa?.[nisn];
    const x = { nisn: String(d.nisn), kode: bersihKode(d.kode) || lama?.kode || kodeBaru(), diubah: Date.now() };
    KOLOM.forEach(k => x[k] = ANGKA.includes(k) ? angka(d[k] ?? lama?.[k]) : String(d[k] ?? lama?.[k] ?? '').trim().slice(0, 100));
    const { nisn: _, kode, ...publik } = x;
    u[`${base}/capaian/${rid}/${nisn}`] = x;
    if (lama && lama.kode !== kode) u[`${base}/lihat/${rid}/${nisn}_${lama.kode}`] = null;
    u[`${base}/lihat/${rid}/${nisn}_${kode}`] = publik;
  });
  u[`${base}/ruang/${rid}/adaCapaian`] = true;
  return update(ref(db), u);
}

const persen = (c, t) => t ? `${Math.round(c / t * 100)}%` : '-';

export function capaianGuru(S) {
  const list = Object.entries(S.siswa || {}).sort((a, b) => a[1].nama.localeCompare(b[1].nama));
  return h`<section class="card share"><div class="sec"><h2>Capaian Hafalan (${list.length})</h2><div class="acts"><button class="btn" data-act="capTambah">+ Siswa</button><button class="btn ghost" data-act="capTempel">Tempel dari Excel</button></div></div>
${S.siswa === false ? h`<p class="mu">Data belum bisa dibuka. Publish ulang rules Firebase.</p>` : !S.siswa ? h`<p class="mu">Memuat…</p>` : !list.length ? h`<p class="mu">Belum ada siswa.</p>` : h`<div class="list gulung">${list.map(([id, s]) => h`<div class="item"><div><b>${s.nama}</b> <small>${s.kelas}</small><br><small>${s.suratCapaian || '-'} • ${s.capaian} hal • PTS ${persen(s.capaian, s.pts)} • PAS ${persen(s.capaian, s.pas)}</small><br><small>NISN ${s.nisn} • Kode <b>${s.kode}</b></small></div>
<div class="acts"><button class="btn sm" data-act="capUbah" data-id="${id}">Isi capaian</button><button class="btn ghost sm" data-act="capSalin" data-id="${id}">Salin kode</button><button class="btn danger sm" data-act="capHapus" data-id="${id}">Hapus</button></div></div>`)}</div>`}</section>`;
}

const isian = (label, nama, v, tipe = 'text') => h`<label>${label}<input name="${nama}" type="${tipe}" ${tipe === 'number' ? h`min="0" step="any"` : h`maxlength="100"`} value="${v ?? ''}"></label>`;

function formSiswa(S, rid, id) {
  const s = id ? S.siswa[id] : {};
  const capaian = h`${isian('Surat capaian hari ini / terakhir', 'suratCapaian', s.suratCapaian)}${isian('Total capaian (halaman)', 'capaian', s.capaian, 'number')}`;
  const target = h`${isian('Surat target PTS', 'suratPts', s.suratPts)}${isian('Target PTS (halaman)', 'pts', s.pts, 'number')}${isian('Surat target PAS', 'suratPas', s.suratPas)}${isian('Target PAS (halaman)', 'pas', s.pas, 'number')}`;
  dialog({ title: id ? s.nama : 'Tambah siswa',
    body: id ? h`${capaian}${target}${isian('Nama', 'nama', s.nama)}${isian('Kelas', 'kelas', s.kelas)}`
      : h`<label>NISN<input name="nisn" inputmode="numeric" required></label>${isian('Nama', 'nama', '')}${isian('Kelas', 'kelas', S.ruang[rid].nama)}${target}${capaian}`,
    async onSubmit(f) {
      const d = Object.fromEntries(KOLOM.map(k => [k, f.elements[k].value]));
      d.nisn = id ? s.nisn : f.elements.nisn.value.replace(/\D/g, '');
      if (!bersihNisn(d.nisn)) throw new Error('NISN wajib berupa angka.');
      if (!id && S.siswa?.[bersihNisn(d.nisn)]) throw new Error('NISN ini sudah terdaftar.');
      if (!d.nama.trim()) throw new Error('Nama wajib diisi.');
      await tulis(S, rid, [d]); toast('Tersimpan.');
    } });
}

// Membaca salinan dari Excel / Spreadsheet (baris pertama = judul kolom)
function uraikan(teks) {
  const baris = teks.split(/\r?\n/).filter(x => x.trim()).map(x => x.split('\t').map(c => c.trim()));
  const judul = (baris.shift() || []).map(x => x.toLowerCase());
  const cari = (kata, surat) => judul.findIndex(j => !j.includes('%') && j.includes('surat') === surat && j.includes(kata));
  const peta = { nisn: cari('nisn', false), nama: cari('nama', false), kelas: cari('kelas', false), kode: cari('kode', false),
    pts: cari('pts', false), pas: cari('pas', false), capaian: cari('capaian', false),
    suratPts: cari('pts', true), suratPas: cari('pas', true), suratCapaian: cari('capaian', true) };
  if (peta.nisn < 0 || peta.nama < 0) throw new Error('Baris judul harus ikut disalin dan memuat NISN serta Nama.');
  return baris.map(r => Object.fromEntries(Object.entries(peta).filter(([, i]) => i > -1 && r[i]).map(([k, i]) => [k, r[i]])))
    .filter(d => bersihNisn(d.nisn) && d.nama);
}

function tempel(S, rid) {
  dialog({ wide: true, title: 'Tempel dari Excel', submit: 'Masukkan',
    body: h`<p class="mu">Di Excel, blok tabel <b>beserta judul kolomnya</b>, salin, lalu tempel di bawah. Judul yang dikenali: NISN, Nama, Kelas, Target PTS, Target PAS, Capaian, Surat Target PTS, Surat Target PAS, Surat Capaian.</p><textarea name="teks" required></textarea>`,
    async onSubmit(f) {
      const d = uraikan(f.elements.teks.value);
      if (!d.length) throw new Error('Tidak ada baris yang berisi NISN dan Nama.');
      await tulis(S, rid, d); toast(`${d.length} siswa dimasukkan.`);
    } });
}

export const capaianAksi = (S, rid) => ({
  capTambah() { if (S.siswa) formSiswa(S, rid()); },
  capTempel() { if (S.siswa) tempel(S, rid()); },
  capUbah(el) { formSiswa(S, rid(), el.dataset.id); },
  capSalin(el) { const s = S.siswa[el.dataset.id]; navigator.clipboard.writeText(`Capaian hafalan ${s.nama}\nNISN: ${s.nisn}\nKode: ${s.kode}`).then(() => toast('Disalin.')).catch(() => toast('Salin kode secara manual.', true)); },
  capHapus(el) {
    const id = el.dataset.id, s = S.siswa[id], base = `v2/sekolah/${S.sid}`;
    if (confirm(`Hapus data ${s.nama}?`)) update(ref(db), { [`${base}/capaian/${rid()}/${id}`]: null, [`${base}/lihat/${rid()}/${id}_${s.kode}`]: null }).catch(e => toast(pesan(e), true));
  }
});

const batang = (label, surat, capaian, target) => h`<div><div class="sec"><b>${label}</b><span>${capaian} / ${target || '-'} halaman • <b>${persen(capaian, target)}</b></span></div>${surat ? h`<small>Surat: ${surat}</small>` : ''}<progress max="100" value="${target ? Math.min(Math.round(capaian / target * 100), 100) : 0}"></progress></div>`;

export function capaianSiswa(S, ruang) {
  if (!ruang.adaCapaian) return '';
  const c = S.cap;
  return h`<section class="card"><div class="sec"><h2>Capaian Hafalan</h2></div>
<form data-form="capaian" class="tools cap"><input name="nisn" inputmode="numeric" placeholder="NISN" required aria-label="NISN"><input name="kode" placeholder="Kode siswa" required autocomplete="off" aria-label="Kode siswa"><button class="btn">Lihat</button></form>
${c ? h`<div class="list" style="margin-top:16px"><div><b>${c.nama}</b> <small>${c.kelas}</small></div><div>Capaian terakhir: <b>${c.suratCapaian || '-'}</b></div>${batang('Target PTS', c.suratPts, c.capaian, c.pts)}${batang('Target PAS', c.suratPas, c.capaian, c.pas)}</div>` : ''}</section>`;
}

export async function cekCapaian(S, f) {
  const k = `${bersihNisn(f.elements.nisn.value)}_${bersihKode(f.elements.kode.value)}`;
  try { S.cap = (await get(ref(db, `v2/sekolah/${S.pub.s}/lihat/${S.pub.id}/${k}`))).val(); }
  catch { S.cap = null; toast('Data tidak bisa dibuka. Hubungi guru.', true); return false; }
  if (!S.cap) toast('NISN atau kode tidak cocok.', true);
  return !!S.cap;
}
