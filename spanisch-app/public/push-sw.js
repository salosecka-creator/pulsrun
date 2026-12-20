/*
 * Tägliche Erinnerung: wird vom Service Worker der App geladen (importScripts).
 * iOS verlangt, dass jede Push-Nachricht sichtbar angezeigt wird. Der Server schickt deshalb
 * nur, wenn an dem Tag noch nicht geübt wurde.
 */
self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  const title = data.title || 'Charla';
  const options = {
    body: data.body || 'Zeit für ein paar Minuten Sprechen.',
    icon: 'icon-192.png',
    badge: 'icon-192.png',
    tag: data.tag || 'erinnerung',
    data: { url: data.url || './' },
  };
  const badge = self.navigator && self.navigator.setAppBadge ? self.navigator.setAppBadge(1).catch(() => {}) : Promise.resolve();
  event.waitUntil(Promise.all([self.registration.showNotification(title, options), badge]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || './', self.registration.scope).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope) && 'focus' in w) return w.focus();
    }
    return self.clients.openWindow(target);
  })());
});
