import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, DEFAULT_USER_ID } from '@/db/database';
import { ensureDatabaseSeeded } from '@/db/seed';
import { updateReminder } from '@/db/actions';
import { BottomNav, Sidebar } from '@/components/layout/Navigation';
import { ToastHost } from '@/components/shared/Feedback';
import { ErrorBoundary } from '@/components/shared/ErrorBoundary';
import { DailyLogModal } from '@/components/tracker/DailyLogModal';
import { HabitEditorModal } from '@/components/tracker/HabitEditorModal';
import { PhotoUploadModal } from '@/components/photos/PhotoUploadModal';
import { PhotoDetailModal } from '@/components/photos/PhotoDetailModal';
import { TodayView } from '@/features/today/TodayView';
import { TrackerView } from '@/features/tracker/TrackerView';
import { CalendarView } from '@/features/calendar/CalendarView';
import { InsightsView } from '@/features/insights/InsightsView';
import { SettingsView } from '@/features/settings/SettingsView';
import { getDueReminders } from '@/lib/reminders';
import { toLocalDateString } from '@/lib/dates';
import { createLocalBackupSnapshot } from '@/lib/exportImport';
import { api } from '@/services/api';
import { showLocalNotification } from '@/services/notifications';
import { useAppStore, type InstallPromptEvent } from '@/stores/useAppStore';
import type { AppTab, Habit, ProgressImage } from '@/types';

function AppInner() {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const activeLogModal = useAppStore((s) => s.activeLogModal);
  const closeLogModal = useAppStore((s) => s.closeLogModal);
  const setIsOnline = useAppStore((s) => s.setIsOnline);
  const setInstallPrompt = useAppStore((s) => s.setInstallPrompt);
  const setAccount = useAppStore((s) => s.setAccount);
  const setActiveReminderBanner = useAppStore((s) => s.setActiveReminderBanner);

  const [ready, setReady] = useState(false);
  const [habitEditorOpen, setHabitEditorOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [photoModal, setPhotoModal] = useState<{ open: boolean; habitId?: string; date?: string }>({ open: false });
  const [selectedPhoto, setSelectedPhoto] = useState<ProgressImage | null>(null);

  // Seed IndexedDB once and restore URL tab / account session
  useEffect(() => {
    let active = true;
    ensureDatabaseSeeded().then(() => {
      if (active) setReady(true);
    });

    // Check URL deep link (?tab=today&habit=...&supp=...)
    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') as AppTab | null;
    if (tabParam && ['today', 'tracker', 'calendar', 'insights', 'settings'].includes(tabParam)) {
      setActiveTab(tabParam);
    }

    // Listen for SW notification navigation messages
    const onSwMessage = (ev: MessageEvent) => {
      if (ev.data?.type === 'NOTIFICATION_NAVIGATE' && typeof ev.data.url === 'string') {
        try {
          const url = new URL(ev.data.url, window.location.origin);
          const t = url.searchParams.get('tab') as AppTab | null;
          if (t && ['today', 'tracker', 'calendar', 'insights', 'settings'].includes(t)) {
            setActiveTab(t);
          }
          const hId = url.searchParams.get('habit');
          if (hId) {
            useAppStore.getState().openLogModal(hId, toLocalDateString());
          }
        } catch {
          // ignore invalid URL
        }
      }
    };
    navigator.serviceWorker?.addEventListener('message', onSwMessage);

    // Online / offline status listeners
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    // PWA install prompt
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as InstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);

    // Check optional backend session silently (never blocks offline launch)
    api
      .me()
      .then((res) => {
        if (active && res.account) setAccount(res.account);
      })
      .catch(() => {
        // Offline or no sync backend configured — stay local-first silently
      });

    return () => {
      active = false;
      navigator.serviceWorker?.removeEventListener('message', onSwMessage);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
    };
  }, [setActiveTab, setIsOnline, setInstallPrompt, setAccount]);

  // Live reactive IndexedDB queries
  const profile = useLiveQuery(() => db.profiles.get(DEFAULT_USER_ID), [ready]);
  const habits = useLiveQuery(() => db.habits.toArray(), [ready]) ?? [];
  const dailyLogs = useLiveQuery(() => db.dailyLogs.toArray(), [ready]) ?? [];
  const supplements = useLiveQuery(() => db.supplements.toArray(), [ready]) ?? [];
  const supplementLogs = useLiveQuery(() => db.supplementLogs.toArray(), [ready]) ?? [];
  const reminders = useLiveQuery(() => db.reminders.toArray(), [ready]) ?? [];
  const photos = useLiveQuery(() => db.progressImages.toArray(), [ready]) ?? [];
  const weeklyReviews = useLiveQuery(() => db.weeklyReviews.toArray(), [ready]) ?? [];
  const pendingSyncCount =
    useLiveQuery(() => db.syncMetadata.where('syncStatus').equals('pending').count(), [ready]) ?? 0;
  const backupCount = useLiveQuery(() => db.localBackups.count(), [ready]) ?? 0;

  // Apply accent theme token
  useEffect(() => {
    if (profile?.preferences.accentTheme) {
      document.documentElement.setAttribute('data-accent', profile.preferences.accentTheme);
    }
  }, [profile?.preferences.accentTheme]);

  // Automatic daily local backup snapshot (if enabled)
  useEffect(() => {
    if (!ready || !profile?.preferences.autoLocalBackup) return;
    const last = profile.preferences.lastLocalBackupAt;
    const ageMs = last ? Date.now() - Date.parse(last) : Infinity;
    if (ageMs > 24 * 60 * 60 * 1000) {
      createLocalBackupSnapshot().catch(() => {
        // non-fatal
      });
    }
  }, [ready, profile?.preferences.autoLocalBackup, profile?.preferences.lastLocalBackupAt]);

  // Foreground in-app reminder scheduler (honest fallback while app is open)
  useEffect(() => {
    if (!ready || !profile?.preferences.inAppRemindersEnabled) return;
    const check = () => {
      const now = new Date();
      const due = getDueReminders(
        reminders,
        dailyLogs,
        supplementLogs,
        profile.preferences.quietHours,
        profile.preferences.dailyNotificationLimit,
        now,
      );
      if (due.length === 0) return;
      const first = due[0];
      const today = toLocalDateString(now);
      setActiveReminderBanner(first);
      updateReminder(first.id, {
        lastDeliveredDate: today,
        lastDeliveredAt: now.toISOString(),
        snoozedUntil: undefined,
      }).catch(() => {});
      showLocalNotification({
        title: first.title,
        body: first.message,
        tag: `sam-rem-${first.id}-${today}`,
        url: first.habitId ? `/?tab=today&habit=${first.habitId}` : '/?tab=today',
      }).catch(() => {});
    };
    const interval = setInterval(check, 25_000);
    return () => clearInterval(interval);
  }, [ready, profile, reminders, dailyLogs, supplementLogs, setActiveReminderBanner]);

  if (!ready || !profile) {
    return (
      <div className="min-h-screen bg-[#080B12] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <img src="/icons/icon.svg" alt="" className="w-12 h-12 rounded-2xl animate-pulse" />
          <div className="text-sm font-semibold text-[#E5E7EB]">Loading SAM TRACKER 2027…</div>
          <div className="text-xs text-[#94A3B8]">Opening local IndexedDB store</div>
        </div>
      </div>
    );
  }

  const activeModalHabit = activeLogModal ? habits.find((h) => h.id === activeLogModal.habitId) ?? null : null;
  const activeModalLog = activeLogModal
    ? dailyLogs.find(
        (l) => !l.deletedAt && l.habitId === activeLogModal.habitId && l.localDate === activeLogModal.localDate,
      )
    : undefined;

  const openAttachPhoto = (habitId?: string, date?: string) => {
    setPhotoModal({ open: true, habitId, date: date || toLocalDateString() });
  };

  return (
    <div className="min-h-screen flex bg-[#080B12] text-[#E5E7EB]">
      <Sidebar displayName={profile.displayName} />

      <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 pt-5 pb-nav max-w-5xl mx-auto w-full">
        {activeTab === 'today' && (
          <TodayView
            profile={profile}
            habits={habits}
            dailyLogs={dailyLogs}
            supplements={supplements}
            supplementLogs={supplementLogs}
            reminders={reminders}
            photos={photos}
            weeklyReviews={weeklyReviews}
            pendingSyncCount={pendingSyncCount}
            onAttachPhoto={openAttachPhoto}
            onOpenAddHabit={() => {
              setEditingHabit(null);
              setHabitEditorOpen(true);
            }}
          />
        )}

        {activeTab === 'tracker' && (
          <TrackerView
            profile={profile}
            habits={habits}
            dailyLogs={dailyLogs}
            supplements={supplements}
            supplementLogs={supplementLogs}
            weeklyReviews={weeklyReviews}
            onOpenHabitEditor={(h) => {
              setEditingHabit(h);
              setHabitEditorOpen(true);
            }}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            profile={profile}
            habits={habits}
            dailyLogs={dailyLogs}
            supplements={supplements}
            supplementLogs={supplementLogs}
            photos={photos}
            onAttachPhoto={openAttachPhoto}
            onSelectPhoto={setSelectedPhoto}
          />
        )}

        {activeTab === 'insights' && (
          <InsightsView
            profile={profile}
            habits={habits}
            dailyLogs={dailyLogs}
            supplements={supplements}
            supplementLogs={supplementLogs}
            photos={photos}
            weeklyReviews={weeklyReviews}
            onSelectPhoto={setSelectedPhoto}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            profile={profile}
            supplements={supplements}
            reminders={reminders}
            pendingSyncCount={pendingSyncCount}
            photoCount={photos.filter((p) => !p.deletedAt).length}
            backupCount={backupCount}
          />
        )}
      </main>

      <BottomNav />
      <ToastHost />

      {/* Modals */}
      <DailyLogModal
        habit={activeModalHabit}
        localDate={activeLogModal?.localDate ?? toLocalDateString()}
        existingLog={activeModalLog}
        onClose={closeLogModal}
        onAttachPhoto={(habitId, date) => openAttachPhoto(habitId, date)}
      />

      <HabitEditorModal
        open={habitEditorOpen}
        habit={editingHabit}
        onClose={() => {
          setHabitEditorOpen(false);
          setEditingHabit(null);
        }}
      />

      <PhotoUploadModal
        open={photoModal.open}
        defaultDate={photoModal.date}
        defaultHabitId={photoModal.habitId}
        habits={habits}
        onClose={() => setPhotoModal({ open: false })}
      />

      <PhotoDetailModal
        photo={selectedPhoto}
        allPhotos={photos.filter((p) => !p.deletedAt)}
        habits={habits}
        onClose={() => setSelectedPhoto(null)}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
