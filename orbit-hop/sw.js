// Caches the game so it opens offline once it has been loaded.
// Bump VERSION whenever a file changes so players get the update (scripts/bump.sh does it).
const VERSION = 'orbit-v1.2.0';
const FILES = [
  './', 'index.html', 'manifest.webmanifest',
  'fonts/inter.woff2', 'fonts/londrina-400.woff2', 'fonts/londrina-900.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'game/arcade.js', 'game/sfx.js', 'game/arcade.css', 'game/onetap.css', 'game/ads.js', 'game/notes.js', 'game/orbit.js', 'game/paper.js', 'game/theme.mp3',
];
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Network first, so updates show up right away; fall back to the cache offline.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(fetch(event.request)
    .then((response) => { const copy = response.clone(); caches.open(VERSION).then((cache) => cache.put(event.request, copy)); return response; })
    .catch(() => caches.match(event.request, { ignoreSearch: true })));
});
