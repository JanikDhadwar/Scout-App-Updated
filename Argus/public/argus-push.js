self.addEventListener('push', event => {
  event.waitUntil((async () => {
    let payload = {}; try { payload = event.data?.json() || {}; } catch { /* Invalid push remains generic. */ }
    const text = (value, limit, fallback) => typeof value === 'string' && value.trim() ? value.slice(0, limit) : fallback;
    const route = typeof payload.route === 'string' && /^\/(assignments|news|reminders|matches\/[-\w]+)$/.test(payload.route) ? payload.route : '/assignments';
    await self.registration.showNotification(text(payload.title, 80, 'Argus scouting update'), { body: text(payload.body, 200, 'Open Argus to review your assignments or handoffs.'), tag: text(payload.tag, 100, 'argus'), data: { route }, icon: '/app-icon-192.png' });
  })());
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const route = event.notification.data?.route || '/assignments';
    const url = new URL(`/#${route}`, self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find(client => new URL(client.url).origin === self.location.origin);
    if (existing) { await existing.navigate(url); await existing.focus(); } else await self.clients.openWindow(url);
  })());
});
