// Tempel di spreadsheet guru: Ekstensi > Apps Script. Spreadsheet tetap PRIVAT.
const TAB = 'Capaian';
const KEPALA = ['No', 'NISN', 'Nama', 'Kelas', 'Target PTS (halaman)', 'Target PAS (halaman)', 'Capaian Terakhir (halaman)', '% PTS', '% PAS', 'Kode Siswa'];

function onOpen() {
  SpreadsheetApp.getUi().createMenu('QuranLMS').addItem('1. Siapkan tabel', 'siapkan').addItem('2. Buat kode siswa', 'buatKode').addToUi();
}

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
  const s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB);
  const baris = s.getLastRow() - 1;
  if (baris < 1) return;
  const huruf = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  s.getRange(2, 1, baris, KEPALA.length).getValues().forEach(function (r, i) {
    if (!r[1] || r[9]) return;
    const hex = Utilities.getUuid().replace(/-/g, '');
    let kode = '';
    for (let n = 0; n < 6; n++) kode += huruf[parseInt(hex.substr(n * 2, 2), 16) % huruf.length];
    s.getRange(i + 2, 10).setValue(kode);
  });
}

// Hanya mengirim SATU baris, bila NISN dan kode sama-sama cocok
function doPost(e) {
  try {
    const q = JSON.parse(e.postData.contents);
    const nisn = String(q.nisn || '').replace(/\D/g, '').replace(/^0+/, '');
    const kode = String(q.kode || '').trim().toUpperCase();
    if (!nisn || !kode) return balas({ ok: false });
    const cache = CacheService.getScriptCache(), kunci = 'gagal_' + nisn;
    const gagal = Number(cache.get(kunci) || 0);
    if (gagal >= 10) return balas({ ok: false, pesan: 'Terlalu banyak percobaan. Coba 10 menit lagi.' });
    const data = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(TAB).getDataRange().getDisplayValues();
    const r = data.slice(1).filter(function (x) {
      return x[1].replace(/\D/g, '').replace(/^0+/, '') === nisn && x[9].trim().toUpperCase() === kode;
    })[0];
    if (!r) { cache.put(kunci, String(gagal + 1), 600); return balas({ ok: false }); }
    const angka = function (v) { return Number(String(v).replace(',', '.')) || 0; };
    return balas({ ok: true, nama: r[2], kelas: r[3], pts: angka(r[4]), pas: angka(r[5]), capaian: angka(r[6]) });
  } catch (err) {
    console.error(err);
    return balas({ ok: false, pesan: 'Data belum siap. Hubungi guru.' });
  }
}

function balas(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
