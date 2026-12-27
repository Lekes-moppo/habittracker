// Service Worker: macht die App installierbar und offline nutzbar.
// Immer zuerst aus dem Netz laden (damit Updates sofort ankommen),
// nur ohne Netz auf die gespeicherte Kopie zurückfallen.
// Bei jeder Änderung die Nummer in CACHE erhöhen (neue Dateien auch in ASSETS eintragen).
const CACHE = 'habit2027-v15';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-maskable.png',
  './css/app.css','./css/training.css','./fonts/nunito.woff2','./js/app.js','./js/cloud.js','./js/dayview.js','./js/editor.js','./js/goals.js','./js/goallog.js','./js/timer.js','./js/recap.js','./js/plan.js','./js/views/calendar.js','./js/habits.js','./js/migrate.js','./js/scene.js','./js/store.js','./js/training/tp-bridge.js','./js/training/tp-edit.js','./js/training/tp-figures.js','./js/training/tp-player.js','./js/training/tp-store.js','./js/training/tp-ui.js','./js/training/tp-util.js','./js/training/tp-views.js','./js/training/tp-voice.js','./js/ui.js','./js/util.js','./js/views/goals.js','./js/views/habits.js','./js/views/journal.js','./js/views/settings.js','./js/views/stats.js','./js/views/today.js','./js/views/training.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    e.respondWith(
      fetch(req)
        .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
        .catch(() => caches.match(req).then(r => r || caches.match('./index.html')))
    );
  } else if (url.hostname === 'cdn.jsdelivr.net') {
    // Supabase-Bibliothek: aus dem Cache, damit die App auch offline startet
    e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })));
  }
});
