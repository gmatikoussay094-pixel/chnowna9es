const CACHE_NAME = 'chnowan9os-shell-v33';
const CACHE_PREFIX = 'chnowan9os-shell-';
const APP_SHELL = [
  './', './index.html', './manifest.webmanifest', './styles.css', './redesign.css', './reference-design.css', './app.js', './lang.js', './features.js',
  './google-login.js', './security.js', './extras.js', './home-tools.js', './community-features.js', './interactive-tour.js', './vendor/qrcode-generator.js', './home-tools.css', './fonts.css', './icon.svg', './icon-192.png', './icon-512.png',
  './assets/reference/login-heritage.jpg', './assets/reference/medina-skyline.jpg',
  './vendor/appwrite.min.js', './fonts/cairo-arabic.woff2', './fonts/cairo-latin.woff2'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return; // Appwrite يبقى على الشبكة فقط

  const isNavigation = request.mode === 'navigate';
  // روابط الاسترجاع والتأكيد فيها أسرار: ما تتخزنش
  const hasQuery = url.search !== '';
  const cachePromise = caches.open(CACHE_NAME);
  const networkPromise = cachePromise.then(cache => fetch(request).then(async response => {
    if (response && response.ok && !hasQuery) await cache.put(request, response.clone()).catch(() => {});
    return response;
  }));
  event.waitUntil(networkPromise.then(() => {}).catch(() => {}));

  event.respondWith((async () => {
    const cache = await cachePromise;
    const cached = await cache.match(request);
    if (isNavigation) {
      try { return await networkPromise; }
      catch (_) { return cached || await cache.match('./index.html') || Response.error(); }
    }
    if (cached) return cached;
    try { return await networkPromise; }
    catch (_) { return Response.error(); }
  })());
});
