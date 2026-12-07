// Penerima cadangan. Hanya admin yang sudah login yang diterima. Tidak ada doGet.
const API_KEY = 'AIzaSyA5HbhGA4plalihQDHpkqs3bdU7zjZN30o';
const DB_URL = 'https://quranlms-e2147-default-rtdb.asia-southeast1.firebasedatabase.app';

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const sid = sekolah_(body.token, body.sekolahId);
    if (!/^[\w-]+$/.test(sid)) return reply_(false);
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    Object.keys(body.data).forEach(key => {
      if (['anggota', 'materi', 'ujian', 'nilai'].indexOf(key) > -1) write_('Backup_' + sid + '_' + key, body.data[key]);
    });
    lock.releaseLock();
    return reply_(true);
  } catch (err) {
    console.error(err);
    return reply_(false);
  }
}

// Mengembalikan ID sekolah yang boleh dicadangkan, atau string kosong
function sekolah_(token, diminta) {
  const res = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + API_KEY, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify({ idToken: token }), muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) return '';
  const uid = JSON.parse(res.getContentText()).users[0].localId;
  const r = UrlFetchApp.fetch(DB_URL + '/v2/users/' + uid + '.json?auth=' + encodeURIComponent(token), { muteHttpExceptions: true });
  const user = r.getResponseCode() === 200 ? JSON.parse(r.getContentText()) : null;
  if (!user) return '';
  if (user.role === 'superadmin') return String(diminta || '');
  return user.role === 'admin' ? String(user.sekolahId || '') : '';
}

function write_(name, rows) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  sheet.clearContents();
  if (!rows.length) return;
  const heads = Object.keys(rows[0]).filter(h => h !== 'password' && h !== 'pinOrtu');
  const safe = v => {
    const t = typeof v === 'object' ? JSON.stringify(v) : String(v === undefined ? '' : v);
    return /^[=+\-@]/.test(t) ? "'" + t : t; // cegah rumus berbahaya
  };
  const values = [heads].concat(rows.map(r => heads.map(h => safe(r[h]))));
  sheet.getRange(1, 1, values.length, heads.length).setValues(values);
}

function reply_(ok) {
  return ContentService.createTextOutput(JSON.stringify({ ok: ok })).setMimeType(ContentService.MimeType.JSON);
}
