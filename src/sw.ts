/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, precacheAndRoute, createHandlerBoundToURL } from 'workbox-precaching';
import { registerRoute, NavigationRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope & {
  __WB_MANIFEST: Array<{ url: string; revision: string | null }>;
};

self.skipWaiting();
clientsClaim();
cleanupOutdatedCaches();
precacheAndRoute(self.__WB_MANIFEST);

// SPA offline navigation fallback (exclude API calls)
const navigationRoute = new NavigationRoute(createHandlerBoundToURL('/index.html'), {
  denylist: [/^\/api\//],
});
registerRoute(navigationRoute);

interface PushDataPayload {
  title?: string;
  body?: string;
  tag?: string;
  url?: string;
  reminderId?: string;
  targetType?: 'habit' | 'supplement' | 'sleep';
  targetId?: string;
}

self.addEventListener('push', (event: PushEvent) => {
  let payload: PushDataPayload = {
    title: 'SAM TRACKER 2027',
    body: 'Time for a quick check-in.',
    url: '/?tab=today',
  };

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() };
    } catch {
      payload.body = event.data.text();
    }
  }

  const options: NotificationOptions & { vibrate?: number[]; actions?: Array<{ action: string; title: string }> } = {
    body: payload.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: payload.tag || payload.reminderId || 'sam-tracker-reminder',
    data: {
      url: payload.url || '/?tab=today',
      reminderId: payload.reminderId,
      targetType: payload.targetType,
      targetId: payload.targetId,
    },
    vibrate: [120, 60, 120],
    actions: [
      { action: 'open', title: 'Open' },
      { action: 'dismiss', title: 'Dismiss' },
    ],
  };

  event.waitUntil(self.registration.showNotification(payload.title || 'SAM TRACKER 2027', options));
});

self.addEventListener('notificationclick', (event: NotificationEvent) => {
  event.notification.close();
  if (event.action === 'dismiss') return;

  const targetUrl = (event.notification.data as { url?: string } | undefined)?.url || '/?tab=today';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if ('focus' in client) {
          client.postMessage({ type: 'NOTIFICATION_NAVIGATE', url: targetUrl });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    }),
  );
});
