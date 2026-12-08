const CACHE = 'quranlms-v19';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/adm.js', 'js/capaian.js', 'js/ui.js', 'js/firebase.js', 'js/upload.js', 'js/config.js', 'manifest.json', 'icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => { if (res.ok) { const c = res.clone(); caches.open(CACHE).then(x => x.put(r, c)); } return res; })
    .catch(() => caches.match(r).then(x => x || (r.mode === 'navigate' ? caches.match('index.html') : undefined))));
});
