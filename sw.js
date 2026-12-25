// 인터넷이 되면 새 것을 받고(느리면 4초 뒤 저장해 둔 것), 안 되면 저장해 둔 것을 씀
const C = 'minitomas-v2', F = ['./', 'manifest.webmanifest', 'brand/icon-192.png', 'brand/icon-512.png', 'brand/icon-180.png'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(F))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('minitomas-') && x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; const page = e.request.mode === 'navigate', k = page ? './' : e.request;
  const net = fetch(e.request).then(r => { if (r.ok) { const x = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(k, x))); } return r; }), kept = () => caches.match(k);
  e.waitUntil(net.catch(() => {})); e.respondWith(Promise.race([net, new Promise(r => setTimeout(r, 4000)).then(kept).then(r => r || net)]).catch(async () => await kept() || Response.error()));
});
