import { api } from './api';

export interface NotificationCapabilities {
  notificationApiSupported: boolean;
  permission: NotificationPermission | 'unsupported';
  serviceWorkerSupported: boolean;
  pushManagerSupported: boolean;
  isStandalone: boolean;
  isIos: boolean;
  iosNeedsInstall: boolean;
  hasActivePushSubscription: boolean;
  backendPushConfigured: boolean;
  vapidPublicKey?: string;
  guidance: string;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getNotificationCapabilities(): Promise<NotificationCapabilities> {
  const notificationApiSupported = typeof window !== 'undefined' && 'Notification' in window;
  const permission: NotificationPermission | 'unsupported' = notificationApiSupported
    ? Notification.permission
    : 'unsupported';
  const serviceWorkerSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const pushManagerSupported = typeof window !== 'undefined' && 'PushManager' in window;

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  const iosNeedsInstall = isIos && !isStandalone;

  let hasActivePushSubscription = false;
  if (serviceWorkerSupported && pushManagerSupported) {
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      hasActivePushSubscription = Boolean(sub);
    } catch {
      hasActivePushSubscription = false;
    }
  }

  let backendPushConfigured = false;
  let vapidPublicKey: string | undefined;
  try {
    const health = await api.health();
    backendPushConfigured = health.pushConfigured;
    vapidPublicKey = health.vapidPublicKey;
  } catch {
    backendPushConfigured = false;
  }

  let guidance =
    'In-app reminders work while SAM TRACKER is open. Exact alarm-clock delivery is not guaranteed by browsers.';
  if (!notificationApiSupported) {
    guidance =
      'This browser does not support Web Notifications. In-app reminders will show when the app is open; consider device-level alarms for critical items.';
  } else if (iosNeedsInstall) {
    guidance =
      'On iPhone/iPad, Web Push requires adding SAM TRACKER to your Home Screen (Share -> Add to Home Screen) on a supported iOS version.';
  } else if (permission === 'denied') {
    guidance =
      'Notifications are blocked in browser settings. Re-enable them for this site to receive alerts, or use in-app reminders.';
  } else if (backendPushConfigured && hasActivePushSubscription) {
    guidance =
      'Background Web Push is active. Delivery still depends on OS battery settings, network, and notification permissions.';
  } else if (!backendPushConfigured) {
    guidance =
      'No push backend is connected. Reminders fire in-app (and via browser notifications when open). Connect the optional server in Settings for background Web Push.';
  }

  return {
    notificationApiSupported,
    permission,
    serviceWorkerSupported,
    pushManagerSupported,
    isStandalone,
    isIos,
    iosNeedsInstall,
    hasActivePushSubscription,
    backendPushConfigured,
    vapidPublicKey,
    guidance,
  };
}

export async function requestNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.requestPermission();
}

export async function subscribeToWebPush(vapidPublicKey: string, timezone: string): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Web Push is not supported in this browser.');
  }
  const perm = await requestNotificationPermission();
  if (perm !== 'granted') {
    throw new Error('Notification permission was not granted.');
  }
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
    });
  }
  await api.subscribePush(sub.toJSON(), timezone);
  return true;
}

export async function unsubscribeFromWebPush(): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    try {
      await api.unsubscribePush(sub.endpoint);
    } catch {
      // ignore server error during local unsubscribe
    }
    await sub.unsubscribe();
  }
}

export async function showLocalNotification(options: {
  title: string;
  body: string;
  tag: string;
  url?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(options.title, {
          body: options.body,
          tag: options.tag,
          icon: '/icons/icon-192.png',
          badge: '/icons/icon-192.png',
          data: { url: options.url ?? '/?tab=today' },
        });
        return true;
      }
    }
    new Notification(options.title, {
      body: options.body,
      tag: options.tag,
      icon: '/icons/icon-192.png',
    });
    return true;
  } catch {
    return false;
  }
}
