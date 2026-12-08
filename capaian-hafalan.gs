// Tempel di spreadsheet guru: Ekstensi > Apps Script. Spreadsheet tetap PRIVAT.
const TAB = 'Capaian';
const KEPALA = ['No', 'NISN', 'Nama', 'Kelas', 'Target PTS (halaman)', 'Target PAS (halaman)', 'Capaian Terakhir (halaman)', '% PTS', '% PAS', 'Kode Siswa', 'Surat Target PTS', 'Surat Target PAS', 'Surat Capaian'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('QuranLMS').addItem('1. Siapkan tabel', 'siapkan').addItem('2. Buat kode siswa', 'buatKode')
    .addItem('3. Cek data siswa', 'cekData').addToUi();
}

// Membaca tab Capaian dan mencari kolom berdasarkan judulnya
function baca() {
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB);
  if (!s) throw new Error('Tab "' + TAB + '" tidak ditemukan.');
  const data = s.getDataRange().getDisplayValues();
  const judul = data[0].map(function (x) { return x.toLowerCase(); });
  const cari = function (kata) {
    for (let i = 0; i < judul.length; i++) if (judul[i].indexOf('%') < 0 && judul[i].indexOf('surat') < 0 && judul[i].indexOf(kata) > -1) return i;
    throw new Error('Judul kolom "' + kata + '" tidak ditemukan di baris 1.');
  };
  const k = {};
  ['nisn', 'nama', 'kelas', 'pts', 'pas', 'capaian', 'kode'].forEach(function (n) { k[n] = cari(n); });
  // Kolom nama surat (boleh kosong)
  ['pts', 'pas', 'capaian'].forEach(function (n) {
    k['surat_' + n] = -1;
    judul.forEach(function (j, i) { if (j.indexOf('surat') > -1 && j.indexOf(n) > -1) k['surat_' + n] = i; });
  });
  return { sheet: s, baris: data.slice(1), k: k };
}

function bersihNisn(v) { return String(v || '').replace(/\D/g, '').replace(/^0+/, ''); }
function bersihKode(v) { return String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }

function cekData() {
  const ui = SpreadsheetApp.getUi();
  const jawab = ui.prompt('Cek data siswa', 'Ketik NISN:', ui.ButtonSet.OK_CANCEL);
  if (jawab.getSelectedButton() !== ui.Button.OK) return;
  try {
    const d = baca(), nisn = bersihNisn(jawab.getResponseText());
    const r = d.baris.filter(function (x) { return bersihNisn(x[d.k.nisn]) === nisn; });
    if (!r.length) return ui.alert('NISN tidak ada di kolom NISN pada tab ' + TAB + '.');
    CacheService.getScriptCache().remove('gagal_' + nisn); // buka blokir percobaan
    ui.alert(r.map(function (x) { return x[d.k.nama] + ' | kode: ' + (x[d.k.kode] || '(KOSONG, jalankan Buat kode siswa)'); }).join('\n'));
  } catch (err) { ui.alert(err.message); }
}

// Untuk memastikan versi yang ter-deploy: buka URL /exec di browser
function doGet() { return balas({ versi: 3 }); }

function siapkan() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const s = ss.getSheetByName(TAB) || ss.insertSheet(TAB);
  s.getRange(1, 1, 1, KEPALA.length).setValues([KEPALA]).setFontWeight('bold').setBackground('#1e3a8a').setFontColor('#ffffff');
  s.setFrozenRows(1);
  s.getRange('B2:B500').setNumberFormat('@'); // agar angka 0 di depan NISN tidak hilang
  for (let b = 2; b <= 500; b++) {
    s.getRange(b, 8, 1, 2).setFormulas([[
      '=IF(N(E' + b + ')>0, N(G' + b + ')/E' + b + ', "")',
      '=IF(N(F' + b + ')>0, N(G' + b + ')/F' + b + ', "")']]);
  }
  s.getRange('H2:I500').setNumberFormat('0%');
}

// Mengisi kode hanya untuk siswa yang belum punya
function buatKode() {
  const d = baca(), huruf = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  d.baris.forEach(function (r, i) {
    if (!bersihNisn(r[d.k.nisn]) || r[d.k.kode]) return;
    const hex = Utilities.getUuid().replace(/-/g, '');
    let kode = '';
    for (let n = 0; n < 6; n++) kode += huruf[parseInt(hex.substr(n * 2, 2), 16) % huruf.length];
    d.sheet.getRange(i + 2, d.k.kode + 1).setValue(kode);
  });
}

// Hanya mengirim SATU baris, bila NISN dan kode sama-sama cocok
function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    const nisn = bersihNisn(q.nisn), kode = bersihKode(q.kode);
    if (!nisn || !kode) return balas({ ok: false });
    const cache = CacheService.getScriptCache(), kunci = 'gagal_' + nisn;
    const gagal = Number(cache.get(kunci) || 0);
    if (gagal >= 10) return balas({ ok: false, pesan: 'Terlalu banyak percobaan. Coba 10 menit lagi.' });
    const d = baca(), k = d.k;
    const r = d.baris.filter(function (x) { return bersihNisn(x[k.nisn]) === nisn && bersihKode(x[k.kode]) === kode; })[0];
    if (!r) { cache.put(kunci, String(gagal + 1), 600); return balas({ ok: false }); }
    const angka = function (v) { return Number(String(v).replace(',', '.')) || 0; };
    return balas({ ok: true, nama: r[k.nama], kelas: r[k.kelas], pts: angka(r[k.pts]), pas: angka(r[k.pas]), capaian: angka(r[k.capaian]),
      suratPts: r[k.surat_pts] || '', suratPas: r[k.surat_pas] || '', suratCapaian: r[k.surat_capaian] || '' });
  } catch (err) {
    console.error(err);
    return balas({ ok: false, pesan: 'Data belum siap. Hubungi guru.' });
  }
}

function balas(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
