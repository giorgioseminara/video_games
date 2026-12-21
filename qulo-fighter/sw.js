// Service worker minimo: serve solo a rendere il gioco installabile come app (Chrome su Android).
// Non mette niente in cache: ogni file arriva sempre dalla rete, quindi gli aggiornamenti si vedono subito.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith(fetch(e.request));
});
