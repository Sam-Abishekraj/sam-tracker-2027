import type {
  AuthAccount,
  DailyLog,
  Habit,
  ProgressImage,
  Reminder,
  Supplement,
  SupplementLog,
  UserProfile,
  WeeklyReview,
} from '@/types';

export interface SyncPayload {
  profile?: UserProfile;
  habits: Habit[];
  dailyLogs: DailyLog[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
  reminders: Reminder[];
  progressImages: ProgressImage[];
  weeklyReviews: WeeklyReview[];
}

export interface ServerSyncResponse {
  serverTime: string;
  data: SyncPayload;
}

const API_BASE = '/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
    ...init,
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore JSON parse error
    }
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<{ ok: boolean; pushConfigured: boolean; vapidPublicKey?: string }>('/health'),

  me: () => request<{ account: AuthAccount | null }>('/auth/me'),

  register: (email: string, password: string, displayName: string) =>
    request<{ account: AuthAccount }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, displayName }),
    }),

  login: (email: string, password: string) =>
    request<{ account: AuthAccount }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),

  deleteAccount: () => request<{ ok: boolean }>('/auth/account', { method: 'DELETE' }),

  pullSync: () => request<ServerSyncResponse>('/sync/pull'),

  pushSync: (payload: SyncPayload) =>
    request<ServerSyncResponse>('/sync/push', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  subscribePush: (subscription: PushSubscriptionJSON, timezone: string) =>
    request<{ ok: boolean }>('/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({ subscription, timezone }),
    }),

  unsubscribePush: (endpoint: string) =>
    request<{ ok: boolean }>('/push/unsubscribe', {
      method: 'POST',
      body: JSON.stringify({ endpoint }),
    }),

  sendTestPush: () => request<{ ok: boolean; sent: number }>('/push/test', { method: 'POST' }),

  uploadPhoto: async (imageId: string, blobKey: string, blob: Blob, mimeType: string) => {
    const form = new FormData();
    form.append('imageId', imageId);
    form.append('blobKey', blobKey);
    form.append('file', blob, `${blobKey}.${mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg'}`);
    return request<{ ok: boolean; blobKey: string }>('/photos/upload', {
      method: 'POST',
      body: form,
    });
  },
};
