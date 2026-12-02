// Service worker: guarda la app para que abra rápido y funcione sin señal.
// Primero intenta internet (así siempre ves la última versión) y si no hay, usa la copia guardada.
// Las llamadas a Supabase y a otros sitios no se guardan.
const CACHE = 'se-v3';
const ARCHIVOS = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'js/app.js', 'js/api.js', 'js/datos.js', 'js/logic.js', 'js/importar.js', 'js/ui.js',
  'js/vistas/hoy.js', 'js/vistas/rutina.js', 'js/vistas/habitos.js', 'js/vistas/ajustes.js',
  'js/vistas/lecturas.js', 'js/vistas/semana.js', 'js/vistas/inversion.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(r => { const copia = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))),
  );
});
