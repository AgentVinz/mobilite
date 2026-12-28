importScripts('exercices.js');
const CACHE = 'mobilite-v2-1';
const PAGES = ['./', 'index.html', 'style.css', 'exercices.js', 'programme.js', 'app.js', 'manifest.webmanifest', 'icon.png'];
const FILES = [...PAGES, ...new Set(EXERCICES.map(e => `img/${e.img || e.id}.jpg`))];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('mobilite-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const local = () => caches.match(e.request, { ignoreSearch: true });
  const reseau = () => fetch(e.request.url, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copie = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copie))); }
    return r;
  });
  if (url.pathname.includes('/img/')) e.respondWith(local().then(r => r || reseau()));
  else {
    // Réseau trop lent (plus de 3 s) : on ouvre la version enregistrée.
    const r = reseau();
    const attente = new Promise((_, non) => setTimeout(non, 3000));
    e.respondWith(Promise.race([r, attente]).catch(async () => (await local()) || r.catch(() => Response.error())));
  }
});
