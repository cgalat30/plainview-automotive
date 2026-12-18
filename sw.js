const CACHE_NAME = 'plainview-auto-v12';
const APP_SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png', './icon.svg'];
const API_HOSTS = ['router.project-osrm.org', 'api.open-meteo.com', 'vpic.nhtsa.dot.gov', 'supabase.co', 'geocode.arcgis.com', 'nominatim.openstreetmap.org'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Never cache external APIs (Supabase, OSRM, geocoders, weather, VIN)
  if (API_HOSTS.some((h) => url.hostname.includes(h))) {
    event.respondWith(fetch(req));
    return;
  }

  // Network-first for HTML navigation & index.html so updates go live immediately
  const accept = req.headers.get('accept') || '';
  const isHtmlNav = req.mode === 'navigate' || accept.includes('text/html') || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (isHtmlNav) {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.status === 200) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return res;
      }).catch(() => caches.match(req).then((c) => c || caches.match('./index.html')))
    );
    return;
  }

  // Stale-while-revalidate for static icons/manifest
  event.respondWith(
    caches.match(req).then((cached) => {
      const fetchPromise = fetch(req).then((res) => {
        if (res && res.status === 200 && res.type === 'basic') {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return res;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
