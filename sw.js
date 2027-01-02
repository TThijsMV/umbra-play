// Service worker of the installable web version (PWA) on the public site. build.py fills in the two
// placeholders: the cache name carries a hash of all files, so every new build replaces the old cache.
// The page is fetched from the network first (so an update shows at once when online) and from the cache
// when offline; everything else comes from the cache first. Intro films answer range requests from the
// cache, which Safari needs to play a video.
const CACHE = "umbra-1.0.4-f315248292bb";
const FILES = ["./", "OFL.txt", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "intro/section-0.mp4", "intro/section-1.mp4", "intro/section-2.mp4", "intro/section-3.mp4", "manifest.webmanifest", "preview.png"];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('umbra-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function ranged(req, res) {
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
  if (!m) return res;
  const buf = await res.arrayBuffer();
  const start = m[1] ? +m[1] : Math.max(0, buf.byteLength - +m[2]);
  const end = m[1] && m[2] ? Math.min(+m[2], buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), { status: 206, headers: {
    'Content-Type': res.headers.get('Content-Type') || 'video/mp4',
    'Content-Range': `bytes ${start}-${end}/${buf.byteLength}`,
    'Content-Length': String(end - start + 1), 'Accept-Ranges': 'bytes' } });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./', copy)); }
      return res;
    }).catch(() => caches.match('./', { cacheName: CACHE })));
    return;
  }
  e.respondWith(caches.match(req.url, { cacheName: CACHE, ignoreSearch: true }).then(hit => {
    if (hit) return req.headers.has('range') ? ranged(req, hit) : hit;
    return fetch(req);
  }));
});
