const CACHE_NAME = 'katateeb-pwa-v23';
const ASSETS = [
  './',
  './index.html',
  './mobile-app.js?v=23',
  './mobile-app.js',
  './manifest.json',
  './icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
     .then(() => self.clients.matchAll({ type: 'window', includeUncontrolled: true }))
     .then((clients) => {
       clients.forEach((client) => {
         try { client.postMessage({ type: 'SW_UPDATED', cache: CACHE_NAME }); } catch (e) {}
       });
     })
  );
});

// استراتيجية Network-First مع cache: 'no-cache' لضمان وصول آخر تحديث فوراً دون الحاجة لإغلاق التطبيق وإعادة فتحه
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  if (req.url.includes('/rest/v1/') || req.url.includes('supabase.co')) return;

  event.respondWith(
    fetch(req, { cache: 'no-cache' }).then((res) => {
      if (res && res.status === 200 && res.type === 'basic') {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
      }
      return res;
    }).catch(() => caches.match(req))
  );
});
