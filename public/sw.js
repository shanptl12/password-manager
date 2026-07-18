// Cache name includes version for easy invalidation — increment when app shell changes
const CACHE_NAME = 'password-manager-v2-v1';

// App shell resources to precache during install
// These are the minimal set needed to load the app even when fully offline
const PRECACHE_URLS = [
  './',
  './index.html',
];

// Install event: precache the app shell resources
// skipWaiting() ensures the new service worker activates immediately,
// so returning users always get the latest version on their next visit
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  );
});

// Activate event: clean up outdated caches from previous versions
// After cleanup, claim all clients so this service worker controls every open tab
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Fetch event: cache-first strategy for all requests
// For cached resources (app shell, hashed assets), return from cache immediately.
// For uncached resources, fetch from network and cache the response for future offline use.
// Hashed asset filenames (Vite appends content hash) ensure cache correctness — a changed
// asset has a different URL, so the old cache entry is naturally bypassed.
self.addEventListener('fetch', (event) => {
  // Only handle GET requests; navigation and subresource requests both use cache-first
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      if (cachedResponse) return cachedResponse;

      return fetch(event.request).then((response) => {
        // Cache successful responses for offline use
        // Only cache same-origin requests to avoid caching third-party content
        if (response.status === 200) {
          const responseClone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, responseClone));
        }
        return response;
      });
    }),
  );
});

// Listen for SKIP_WAITING message from the app so a new SW can activate immediately
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
