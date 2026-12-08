// Capaian hafalan: data diambil dari spreadsheet guru lewat Apps Script
import * as F from './firebase.js';
import { h, dialog, toast } from './ui.js';

const sah = u => /^https:\/\/script\.google\.com\/(a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec$/.test(u || '');

const batang = (label, surat, capaian, target) => {
  if (!target) return surat ? h`<div><b>${label}</b><br><small>Surat: ${surat}</small></div>` : '';
  const p = Math.round(capaian / target * 100);
  return h`<div><div class="sec"><b>${label}</b><span>${capaian} / ${target} halaman • <b>${p}%</b></span></div>${surat ? h`<small>Surat: ${surat}</small><br>` : ''}<progress max="100" value="${Math.min(p, 100)}"></progress></div>`;
};

export function capaianSiswa(S, ruang) {
  if (!sah(ruang.capaianUrl)) return '';
  const c = S.cap;
  return h`<section class="card"><div class="sec"><h2>Capaian Hafalan</h2></div>
<form data-form="capaian" class="tools cap"><input name="nisn" inputmode="numeric" placeholder="NISN" required aria-label="NISN"><input name="kode" placeholder="Kode siswa" required autocomplete="off" aria-label="Kode siswa"><button class="btn">Lihat</button></form>
${c ? h`<div class="list" style="margin-top:16px"><div><b>${c.nama}</b> <small>${c.kelas}</small></div><div>Capaian terakhir: <b>${c.suratCapaian || '-'}</b> <small>(${c.capaian} halaman)</small></div>${batang('Target PTS', c.suratPts, c.capaian, c.pts)}${batang('Target PAS', c.suratPas, c.capaian, c.pas)}</div>` : ''}</section>`;
}

export async function cekCapaian(S, ruang, f) {
  const tombol = f.querySelector('button'); tombol.disabled = true; tombol.textContent = 'Memuat…';
  try {
    const res = await fetch(ruang.capaianUrl, { method: 'POST', body: JSON.stringify({ nisn: f.nisn.value, kode: f.kode.value }) });
    const j = await res.json();
    if (!j.ok) throw new Error(j.pesan || 'NISN atau kode tidak cocok.');
    S.cap = j; return true;
  } catch (e) {
    S.cap = null; toast(e instanceof TypeError || e instanceof SyntaxError ? 'Data capaian tidak bisa diambil. Hubungi guru.' : e.message, true);
    tombol.disabled = false; tombol.textContent = 'Lihat'; return false;
  }
}

export const capaianGuru = r => h`<section class="card share"><div class="sec"><div><h2>Capaian Hafalan</h2><small>${r.capaianUrl ? 'Tersambung. Siswa melihatnya lewat tautan ruang memakai NISN dan kode.' : 'Belum tersambung ke spreadsheet.'}</small></div>
<button class="btn ghost" data-act="aturCapaian">${r.capaianUrl ? 'Ubah sambungan' : 'Sambungkan'}</button></div></section>`;

export function aturCapaian(S, rid) {
  dialog({ title: 'Sambungkan spreadsheet capaian',
    body: h`<label>URL Web App Apps Script (kosongkan untuk memutus)<input name="url" type="url" placeholder="https://script.google.com/macros/s/.../exec" value="${S.ruang[rid].capaianUrl || ''}"></label>`,
    async onSubmit(f) {
      const url = f.url.value.trim();
      if (url && !sah(url)) throw new Error('URL harus dari Apps Script dan berakhiran /exec.');
      await F.update(F.ref(F.db, `v2/sekolah/${S.sid}/ruang/${rid}`), { capaianUrl: url || null });
      toast('Tersimpan.');
    } });
}
