export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const raw = s => ({ __raw: s });
const val = x => Array.isArray(x) ? x.map(val).join('') : (x && x.__raw !== undefined) ? x.__raw : esc(x);
export const h = (s, ...v) => raw(s.reduce((o, t, i) => o + t + (i < v.length ? val(v[i]) : ''), ''));
export const str = x => val(x);

export const safeUrl = u => { try { const x = new URL(String(u).trim()); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
export const ytId = u => (String(u || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/) || [])[1] || '';
export const tgl = t => t ? new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

export function previewUrl(u) {
  let m = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/); if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
  m = u.match(/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([\w-]+)/); if (m) return `https://docs.google.com/${m[1]}/d/${m[2]}/preview`;
  if (/\.(docx?|pptx?|xlsx?)([?#]|$)/i.test(u)) return 'https://docs.google.com/viewer?embedded=true&url=' + encodeURIComponent(u);
  return /\.pdf([?#]|$)/i.test(u) ? u : '';
}
export function tipeBerkas(l) {
  const s = `${l.nama || ''} ${l.url || ''}`.toLowerCase();
  if (/\.pdf|\bpdf\b/.test(s)) return { ic: '📕', label: 'PDF' };
  if (/\.docx?\b|document\/d|\bdoc\b|word/.test(s)) return { ic: '📘', label: 'Dokumen Word' };
  if (/\.pptx?\b|presentation\/d|\bppt/.test(s)) return { ic: '📙', label: 'Presentasi' };
  if (/\.xlsx?\b|\.csv|spreadsheets\/d|\bexcel|\bxls/.test(s)) return { ic: '📗', label: 'Spreadsheet' };
  if (/\.(mp3|m4a|wav|ogg)\b|audio/.test(s)) return { ic: '🎧', label: 'Audio' };
  if (/\.(png|jpe?g|gif|webp)\b/.test(s)) return { ic: '🖼️', label: 'Gambar' };
  if (/drive\.google/.test(s)) return { ic: '📁', label: 'Google Drive' };
  return { ic: '🔗', label: 'Tautan' };
}
export function pesan(e) {
  return ({ 'auth/email-already-in-use': 'Email sudah terdaftar.', 'auth/invalid-email': 'Format email salah.', 'auth/weak-password': 'Kata sandi minimal 8 karakter.',
    'auth/too-many-requests': 'Terlalu banyak percobaan. Coba lagi nanti.', 'auth/network-request-failed': 'Koneksi bermasalah.', PERMISSION_DENIED: 'Akses ditolak.' }[e?.code]
    || (e?.message?.includes('PERMISSION_DENIED') ? 'Akses ditolak.' : e?.message) || 'Terjadi kesalahan.');
}
let tt;
export function toast(m, err = false) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = m; t.className = 'on' + (err ? ' err' : '');
  clearTimeout(tt); tt = setTimeout(() => t.className = '', 3200);
}
export function dialog({ title, body, submit = 'Simpan', onSubmit, onOpen, wide }) {
  const d = document.createElement('dialog'); d.className = 'dlg' + (wide ? ' wide' : '');
  d.innerHTML = `<form method="dialog" class="dlgform"><header><h2>${esc(title)}</h2><button type="button" class="x" aria-label="Tutup" data-close>✕</button></header><div class="dbody">${str(body)}</div>${onSubmit ? `<footer><button type="button" class="btn ghost" data-close>Batal</button><button class="btn" type="submit">${esc(submit)}</button></footer>` : ''}</form>`;
  document.body.append(d);
  d.addEventListener('click', e => { if (e.target.closest('[data-close]') || e.target === d) d.close(); });
  d.addEventListener('close', () => d.remove());
  const f = d.querySelector('form');
  f.addEventListener('submit', async e => {
    e.preventDefault(); if (!onSubmit) return;
    const b = f.querySelector('[type=submit]'); b.disabled = true;
    try { await onSubmit(f); d.close(); } catch (err) { toast(pesan(err), true); b.disabled = false; }
  });
  d.showModal(); onOpen?.(d); return d;
}
