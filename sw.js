/* Tokin · service worker: funciona sin conexión y muestra los avisos */
const CACHE = 'tokin-app-gh-v6';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  /* Primero la red (siempre la última versión); sin conexión, lo guardado */
  e.respondWith(
    fetch(e.request).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }).then(hit => hit || caches.match('./index.html')))
  );
});

/* La app le pide al service worker que muestre un aviso (con demora opcional) */
const wait = ms => new Promise(r => setTimeout(r, ms));
self.addEventListener('message', e => {
  const d = e.data || {};
  if (d.type !== 'notify') return;
  e.waitUntil(wait(d.delay || 0).then(() => self.registration.showNotification(d.title, {
    body: d.body,
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: d.tag || ('tokin-' + Date.now()),
    data: { url: d.url || '', art: d.art || '' }
  })));
});

/* Avisos push que llegan del servidor (aunque la app esté cerrada) */
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: 'Tokin', body: e.data ? e.data.text() : '' }; }
  const opt = {
    body: d.body || '',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: d.tag || ('tokin-' + Date.now()),
    data: { url: d.url || '', art: d.art || '' }
  };
  if (d.image) opt.image = d.image;
  e.waitUntil(self.registration.showNotification(d.title || 'Tokin', opt));
});

/* Al tocar un aviso: abre el contenido en la app o la tienda Tokin */
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const { url, art } = e.notification.data || {};
  const target = art ? new URL('./index.html#art-' + art, self.location).href : (url || new URL('./index.html', self.location).href);
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (art) {
      for (const c of all) { if ('focus' in c) { c.postMessage({ type: 'open-art', art }); return c.focus(); } }
    }
    return self.clients.openWindow(target);
  })());
});
