import { create } from 'zustand';
import { toLocalDateString } from '@/lib/dates';
import type { AppTab, AuthAccount, Reminder } from '@/types';

export interface ToastItem {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'warning' | 'error';
  actionLabel?: string;
  onAction?: () => void;
}

export interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

interface AppState {
  activeTab: AppTab;
  selectedDate: string;
  isOnline: boolean;
  installPrompt: InstallPromptEvent | null;
  account: AuthAccount | null;
  syncState: 'idle' | 'syncing' | 'synced' | 'pending' | 'error' | 'offline';
  syncError: string | null;
  lastSyncedAt: string | null;
  toasts: ToastItem[];
  activeLogModal: { habitId: string; localDate: string } | null;
  activeReminderBanner: Reminder | null;
  deepLinkFocus: { type: 'habit' | 'supplement'; id: string; date?: string } | null;

  setActiveTab: (tab: AppTab) => void;
  setSelectedDate: (date: string) => void;
  setIsOnline: (online: boolean) => void;
  setInstallPrompt: (event: InstallPromptEvent | null) => void;
  setAccount: (account: AuthAccount | null) => void;
  setSyncStatus: (state: AppState['syncState'], error?: string | null, lastSyncedAt?: string | null) => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  openLogModal: (habitId: string, localDate: string) => void;
  closeLogModal: () => void;
  setActiveReminderBanner: (reminder: Reminder | null) => void;
  setDeepLinkFocus: (focus: AppState['deepLinkFocus']) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'today',
  selectedDate: toLocalDateString(),
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  installPrompt: null,
  account: null,
  syncState: 'idle',
  syncError: null,
  lastSyncedAt: null,
  toasts: [],
  activeLogModal: null,
  activeReminderBanner: null,
  deepLinkFocus: null,

  setActiveTab: (activeTab) => set({ activeTab }),
  setSelectedDate: (selectedDate) => set({ selectedDate }),
  setIsOnline: (isOnline) => set({ isOnline }),
  setInstallPrompt: (installPrompt) => set({ installPrompt }),
  setAccount: (account) => set({ account }),
  setSyncStatus: (syncState, syncError = null, lastSyncedAt) =>
    set((prev) => ({
      syncState,
      syncError,
      lastSyncedAt: lastSyncedAt !== undefined ? lastSyncedAt : prev.lastSyncedAt,
    })),
  pushToast: (toast) => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((prev) => ({ toasts: [...prev.toasts.slice(-3), { ...toast, id }] }));
    setTimeout(() => {
      set((prev) => ({ toasts: prev.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },
  dismissToast: (id) => set((prev) => ({ toasts: prev.toasts.filter((t) => t.id !== id) })),
  openLogModal: (habitId, localDate) => set({ activeLogModal: { habitId, localDate } }),
  closeLogModal: () => set({ activeLogModal: null }),
  setActiveReminderBanner: (activeReminderBanner) => set({ activeReminderBanner }),
  setDeepLinkFocus: (deepLinkFocus) => set({ deepLinkFocus }),
}));
