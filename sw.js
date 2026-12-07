/* The old address is closed (Daftr lives at https://daftr-app.github.io/).
   This replaces the old offline worker on phones that still have it: it deletes the saved pages and removes itself. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url);
})()));
