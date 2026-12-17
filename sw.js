/* Los Proverbios 4toA — service worker (v13)
   - Archivos de la app (HTML, CSS, JS, imágenes, plantillas): se sirven desde caché al instante
     y se actualizan en segundo plano (stale-while-revalidate).
   - Las clases y las librerías externas no se guardan aquí: la lista se respalda en el navegador
     y los PDFs se piden a la nube. */

const CACHE_NAME = 'proverbios-4toa-v15';
const PDF_CACHE_PREFIX = 'clases-pdf-offline-';
const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './iconos.js',
  './fonts/inter-400.woff2',
  './fonts/inter-600.woff2',
  './fonts/inter-700.woff2',
  './fonts/inter-800.woff2',
  './fondo.webp',
  './favicon.png',
  './manifest.json',
  './plantilla1.pdf',
  './plantilla2.pdf',
  './vendor/pdfjs/pdf.min.js',
  './vendor/pdfjs/pdf.worker.min.js'
];
const ESTATICOS = /\.(css|js|png|jpe?g|webp|pdf|json|woff2)$/i;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((k) => k !== CACHE_NAME && !k.startsWith(PDF_CACHE_PREFIX))
        .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase y CDNs: red normal, sin caché aquí

  const esApp = url.pathname === '/' || ESTATICOS.test(url.pathname) || url.pathname.endsWith('/index.html');
  if (!esApp) return;

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const guardado = await cache.match(req);
      const red = fetch(req)
        .then((res) => {
          if (res && res.status === 200) cache.put(req, res.clone());
          return res;
        })
        .catch(() => null);
      if (guardado) {
        event.waitUntil(red); // responde ya con lo guardado y actualiza para la próxima vez
        return guardado;
      }
      return (await red) || (await cache.match('./index.html'));
    })
  );
});

/* Notificación de nueva clase */
self.addEventListener('push', (event) => {
  let data = { title: 'Nueva clase publicada', body: '' };
  try { data = event.data.json(); } catch (_) {}
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: './favicon.png',
      badge: './favicon.png',
      tag: 'nueva-clase'
    })
  );
});

/* Al tocar la notificación, abre o enfoca la app */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) if ('focus' in client) return client.focus();
      if (clients.openWindow) return clients.openWindow('./');
    })
  );
});
