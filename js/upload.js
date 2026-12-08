import { CLOUDINARY as C } from './config.js';
export const bisaUnggah = () => !!(C.cloud && C.preset);
export const unggah = (file, onProgress) => new Promise((ok, no) => {
  if (file.size > 10 * 1024 * 1024) return no(new Error('Ukuran berkas maksimal 10 MB.'));
  const fd = new FormData(); fd.append('file', file); fd.append('upload_preset', C.preset);
  const x = new XMLHttpRequest();
  x.open('POST', `https://api.cloudinary.com/v1_1/${C.cloud}/auto/upload`);
  x.upload.onprogress = e => e.lengthComputable && onProgress(Math.round(e.loaded / e.total * 100));
  x.onload = () => { try { const j = JSON.parse(x.responseText); x.status === 200 && j.secure_url ? ok(j.secure_url) : no(new Error(j.error?.message || 'Unggah gagal.')); } catch { no(new Error('Unggah gagal.')); } };
  x.onerror = () => no(new Error('Koneksi bermasalah saat unggah.'));
  x.send(fd);
});
