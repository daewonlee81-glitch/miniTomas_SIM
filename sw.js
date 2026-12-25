// 인터넷이 되면 늘 새 것을 받고, 안 되면 저장해 둔 것을 씀
const C = 'minitomas-v1', F = ['./', 'manifest.webmanifest', 'brand/icon-192.png', 'brand/icon-512.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; const k = e.request.mode === 'navigate' ? './' : e.request; e.respondWith(fetch(e.request).then(r => { if (r.ok) { const x = r.clone(); caches.open(C).then(c => c.put(k, x)); } return r; }).catch(() => caches.match(k))); });
