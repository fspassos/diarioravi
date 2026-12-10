// Guarda o app no celular para abrir mesmo sem internet.
// Sempre tenta a versão nova primeiro; sem internet, usa a guardada.
const CACHE = 'diario-ravi-v1';
const SHELL = [
  './', 'index.html', 'css/app.css?v=1', 'js/app.js?v=1', 'js/store.js', 'js/ocr.js', 'js/util.js',
  'js/firebase-bundle.js', 'firebase-config.js?v=1', 'manifest.webmanifest',
  'icons/icon-180.png', 'icons/icon-192.png',
  'fonts/fredoka-latin-500-normal.woff2', 'fonts/fredoka-latin-600-normal.woff2',
  'fonts/nunito-latin-400-normal.woff2', 'fonts/nunito-latin-600-normal.woff2',
  'fonts/nunito-latin-700-normal.woff2', 'fonts/nunito-latin-800-normal.woff2'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // Firebase cuida da própria conexão
  const big = url.pathname.includes('/vendor/');
  if (big) {
    // arquivos grandes do leitor de prints: usa o guardado se já tiver
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req).then((hit) => hit || caches.match('index.html'))));
});
