# QuranLMS — ruang belajar Al-Qur'an

Alur peran: **Super Admin → Admin Sekolah → Guru → Ruang → Materi → tautan dibagikan ke siswa & orang tua** (tanpa akun).

## Rilis
1. Firebase Console → Realtime Database → Rules → tempel `database.rules.json` → uji di Rules Playground → Publish.
2. Authentication → Settings → Authorized domains → tambahkan domain Cloudflare Pages Anda.
3. Cloudflare Pages: hubungkan repo, build command kosong, output directory `/`. `_headers` dipakai otomatis.
4. Setiap rilis, naikkan `CACHE` di `sw.js`.

## Akun super admin
Data lama (`v2/users`, `v2/sekolah`) tetap dipakai. Sekolah lama yang belum ada di `v2/indeks` tidak tampil di daftar super admin:
tambahkan manual `v2/indeks/<idSekolah>` = `{ "nama": "...", "aktif": true }` di Firebase Console.

## Berkas materi
Guru mengunggah ke Google Drive (akses "siapa saja dengan link"), lalu menempel tautannya. Drive/Docs/Slides/Sheets & PDF bisa dipratinjau di dalam app.

## Struktur
`js/app.js` (tampilan & aksi), `js/firebase.js` (auth, database), `js/ui.js` (escape HTML, dialog, util), `css/app.css` (desain, mode gelap).

## Unggah berkas langsung (opsional, Cloudinary gratis)
1. Cloudinary → Settings → Upload → Add upload preset → Signing mode **Unsigned** → simpan namanya.
2. Settings → Security → aktifkan **PDF and ZIP files delivery** (jika tidak, PDF tidak bisa dibuka).
3. Isi `cloud` dan `preset` di `js/config.js`. Batas 10 MB per berkas. Kosongkan jika tidak dipakai.

## Administrasi guru
Menu `#/adm` (`js/adm.js`). Guru mengunggah dan mengelola dokumennya sendiri; admin sekolah hanya melihat. Data: `v2/sekolah/<id>/admguru/<uidGuru>`. Wajib publish ulang `database.rules.json`.
