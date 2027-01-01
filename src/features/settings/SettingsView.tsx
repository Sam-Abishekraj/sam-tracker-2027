import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Cloud,
  Database,
  Download,
  LogOut,
  Moon,
  Palette,
  Pill,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
} from 'lucide-react';
import { Modal } from '@/components/shared/Modal';
import {
  deleteSupplement,
  saveSupplementWithReminder,
  updateProfilePreferences,
  updateReminder,
  wipeLocalDatabase,
} from '@/db/actions';
import { ensureDatabaseSeeded } from '@/db/seed';
import { createLocalBackupSnapshot, downloadExportFile, importExportBundle } from '@/lib/exportImport';
import { formatTime12h, formatWeekdayList, formatWeekdayShort, getDeviceTimezone, subtractMinutesFromTime } from '@/lib/dates';
import { validateSupplementInput } from '@/lib/validation';
import { api } from '@/services/api';
import {
  getNotificationCapabilities,
  requestNotificationPermission,
  showLocalNotification,
  subscribeToWebPush,
  unsubscribeFromWebPush,
  type NotificationCapabilities,
} from '@/services/notifications';
import { syncWithServer } from '@/services/syncService';
import { useAppStore } from '@/stores/useAppStore';
import type { AccentTheme, Reminder, Supplement, UserProfile, WeekStartDay } from '@/types';

interface SettingsViewProps {
  profile: UserProfile;
  supplements: Supplement[];
  reminders: Reminder[];
  pendingSyncCount: number;
  photoCount: number;
  backupCount: number;
}

export function SettingsView({
  profile,
  supplements,
  reminders,
  pendingSyncCount,
  photoCount,
  backupCount,
}: SettingsViewProps) {
  const account = useAppStore((s) => s.account);
  const setAccount = useAppStore((s) => s.setAccount);
  const lastSyncedAt = useAppStore((s) => s.lastSyncedAt);
  const syncState = useAppStore((s) => s.syncState);
  const pushToast = useAppStore((s) => s.pushToast);

  const importRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [caps, setCaps] = useState<NotificationCapabilities | null>(null);
  const [checkingCaps, setCheckingCaps] = useState(false);

  // Supplement editor modal
  const [suppModalOpen, setSuppModalOpen] = useState(false);
  const [editingSupp, setEditingSupp] = useState<Supplement | null>(null);
  const [suppName, setSuppName] = useState('');
  const [suppLabel, setSuppLabel] = useState('');
  const [suppTime, setSuppTime] = useState('14:00');
  const [suppDays, setSuppDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [suppError, setSuppError] = useState<string | null>(null);

  // Auth form
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [logoutModalOpen, setLogoutModalOpen] = useState(false);

  useEffect(() => {
    setDisplayName(profile.displayName);
  }, [profile.displayName]);

  const refreshCaps = async () => {
    setCheckingCaps(true);
    try {
      setCaps(await getNotificationCapabilities());
    } finally {
      setCheckingCaps(false);
    }
  };

  useEffect(() => {
    refreshCaps();
  }, []);

  const openSuppEditor = (supp: Supplement | null) => {
    setEditingSupp(supp);
    setSuppError(null);
    if (supp) {
      setSuppName(supp.name);
      setSuppLabel(supp.label ?? '');
      setSuppTime(supp.reminderTime);
      setSuppDays(supp.scheduleDays);
    } else {
      setSuppName('');
      setSuppLabel('');
      setSuppTime('13:00');
      setSuppDays([0, 1, 2, 3, 4, 5, 6]);
    }
    setSuppModalOpen(true);
  };

  const handleSaveSupp = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateSupplementInput({ name: suppName, reminderTime: suppTime, scheduleDays: suppDays });
    if (!check.valid) {
      setSuppError(check.error || 'Invalid supplement details.');
      return;
    }
    await saveSupplementWithReminder({
      id: editingSupp?.id,
      name: suppName,
      label: suppLabel,
      reminderTime: suppTime,
      scheduleDays: suppDays,
      enabled: editingSupp?.enabled ?? true,
    });
    pushToast({ message: editingSupp ? 'Supplement updated.' : 'Supplement added.', tone: 'success' });
    setSuppModalOpen(false);
  };

  const handleEnableNotifications = async () => {
    const perm = await requestNotificationPermission();
    if (perm !== 'granted') {
      pushToast({ message: 'Notification permission not granted. In-app reminders still work.', tone: 'warning' });
    } else if (caps?.backendPushConfigured && caps.vapidPublicKey && account) {
      try {
        await subscribeToWebPush(caps.vapidPublicKey, profile.timezone);
        await updateProfilePreferences({ webPushEnabled: true });
        pushToast({ message: 'Background Web Push enabled.', tone: 'success' });
      } catch (err) {
        pushToast({ message: err instanceof Error ? err.message : 'Push setup failed.', tone: 'warning' });
      }
    } else {
      pushToast({ message: 'Browser notifications enabled while app is open.', tone: 'success' });
    }
    await refreshCaps();
  };

  const handleTestNotification = async () => {
    const ok = await showLocalNotification({
      title: 'SAM TRACKER 2027 — Test',
      body: 'Notifications are working on this device.',
      tag: 'sam-test-notification',
      url: '/?tab=today',
    });
    if (ok) {
      pushToast({ message: 'Test notification sent.', tone: 'success' });
    } else if (account && caps?.hasActivePushSubscription) {
      try {
        await api.sendTestPush();
        pushToast({ message: 'Test Web Push sent from server.', tone: 'success' });
      } catch (err) {
        pushToast({ message: err instanceof Error ? err.message : 'Could not send test push.', tone: 'error' });
      }
    } else {
      pushToast({ message: 'Enable notification permission first to receive alerts.', tone: 'warning' });
    }
  };

  const handleExport = async (includeImages: boolean) => {
    try {
      const res = await downloadExportFile(includeImages);
      pushToast({
        message: `Exported ${res.filename} (${Math.round(res.bytes / 1024)} KB).`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({ message: err instanceof Error ? err.message : 'Export failed.', tone: 'error' });
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const summary = await importExportBundle(text, 'merge');
      pushToast({
        message: `Merged ${summary.habits} habits, ${summary.dailyLogs} logs, ${summary.images} photos.`,
        tone: 'success',
      });
    } catch (err) {
      pushToast({ message: err instanceof Error ? err.message : 'Import failed.', tone: 'error' });
    }
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthBusy(true);
    try {
      const res =
        authMode === 'register'
          ? await api.register(email.trim(), password, displayName.trim() || 'Sam')
          : await api.login(email.trim(), password);
      setAccount(res.account);
      setPassword('');
      pushToast({
        message: `Signed in as ${res.account.email}. Tap Sync Now to merge local data.`,
        tone: 'success',
        actionLabel: 'Sync now',
        onAction: () => syncWithServer('merge'),
      });
    } catch (err) {
      pushToast({
        message:
          err instanceof Error
            ? err.message
            : 'Backend not reachable. Local-first tracking continues offline.',
        tone: 'error',
      });
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOutKeepLocal = async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session state even if offline
    }
    setAccount(null);
    setLogoutModalOpen(false);
    pushToast({ message: 'Signed out. All local data and photos remain on this device.', tone: 'success' });
  };

  const handleSignOutAndWipe = async () => {
    if (!window.confirm('Remove ALL local habits, logs, and photos from this device? Export a backup first!')) {
      return;
    }
    try {
      await api.logout();
    } catch {
      // ignore
    }
    await unsubscribeFromWebPush();
    await wipeLocalDatabase();
    await ensureDatabaseSeeded();
    setAccount(null);
    setLogoutModalOpen(false);
    pushToast({ message: 'Signed out and cleared this device’s local copy.', tone: 'info' });
  };

  const sleepReminderTime = subtractMinutesFromTime(
    profile.preferences.sleepTargetTime,
    profile.preferences.sleepReminderOffsetMinutes,
  );

  const activeSupplements = supplements.filter((s) => !s.deletedAt);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-xl sm:text-2xl font-bold text-[#E5E7EB]">Settings</h1>
        <p className="text-xs text-[#94A3B8]">
          Preferences, supplement schedule, notifications, backups, and optional sync.
        </p>
      </header>

      {/* Profile & Preferences */}
      <section className="surface-card p-4 space-y-4">
        <h2 className="text-sm font-semibold text-[#E5E7EB] flex items-center gap-2">
          <Palette className="w-4 h-4 text-[#22D3EE]" />
          Profile & Appearance
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Display name</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
              />
              <button
                type="button"
                onClick={() => {
                  updateProfilePreferences({}, { displayName: displayName.trim() || 'Sam' });
                  pushToast({ message: 'Display name saved.', tone: 'success' });
                }}
                className="px-3.5 rounded-xl bg-[#172033] text-xs font-semibold text-[#22D3EE]"
              >
                Save
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Week starts on</label>
            <select
              value={profile.weekStartsOn}
              onChange={(e) =>
                updateProfilePreferences({}, { weekStartsOn: Number(e.target.value) as WeekStartDay })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            >
              <option value={1}>Monday (default)</option>
              <option value={0}>Sunday</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div>
            <div className="text-xs font-medium text-[#E5E7EB]">Accent theme</div>
            <div className="text-[11px] text-[#94A3B8]">Restrained neon highlight palette.</div>
          </div>
          <div className="flex items-center gap-2">
            {([
              { id: 'cyan', label: 'Cyan', color: '#22D3EE' },
              { id: 'violet', label: 'Violet', color: '#A78BFA' },
              { id: 'emerald', label: 'Emerald', color: '#4ADE80' },
            ] as Array<{ id: AccentTheme; label: string; color: string }>).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => updateProfilePreferences({ accentTheme: t.id })}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 ${
                  profile.preferences.accentTheme === t.id
                    ? 'border-white/40 bg-[#172033] text-white'
                    : 'border-[rgba(148,163,184,0.16)] bg-[#080B12] text-[#94A3B8]'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: t.color }} />
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)] cursor-pointer">
          <div>
            <div className="text-xs font-medium text-[#E5E7EB]">Show Obsession Score (Momentum)</div>
            <div className="text-[11px] text-[#94A3B8]">Hide anytime if you prefer pure checklist counts.</div>
          </div>
          <input
            type="checkbox"
            checked={profile.preferences.showObsessionScore}
            onChange={(e) => updateProfilePreferences({ showObsessionScore: e.target.checked })}
            className="w-5 h-5 accent-[#22D3EE]"
          />
        </label>

        <div className="flex items-center justify-between text-xs text-[#94A3B8]">
          <span>Timezone: <strong className="text-[#E5E7EB]">{profile.timezone}</strong></span>
          <button
            type="button"
            onClick={() => {
              const tz = getDeviceTimezone();
              updateProfilePreferences({}, { timezone: tz });
              pushToast({ message: `Timezone synced to ${tz}.`, tone: 'success' });
            }}
            className="text-[#22D3EE] hover:underline font-medium"
          >
            Use device timezone
          </button>
        </div>
      </section>

      {/* Sleep target & quiet hours */}
      <section className="surface-card p-4 space-y-4">
        <h2 className="text-sm font-semibold text-[#E5E7EB] flex items-center gap-2">
          <Moon className="w-4 h-4 text-[#A78BFA]" />
          Sleep Target & Quiet Hours
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Sleep target time</label>
            <input
              type="time"
              value={profile.preferences.sleepTargetTime}
              onChange={(e) => updateProfilePreferences({ sleepTargetTime: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Remind before target (min)</label>
            <input
              type="number"
              min="5"
              max="120"
              value={profile.preferences.sleepReminderOffsetMinutes}
              onChange={(e) =>
                updateProfilePreferences({ sleepReminderOffsetMinutes: Math.max(0, Number(e.target.value) || 0) })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            />
          </div>
        </div>
        <p className="text-[11px] text-[#22D3EE]">
          Wind-down reminder fires at <strong>{formatTime12h(sleepReminderTime)}</strong> before your{' '}
          <strong>{formatTime12h(profile.preferences.sleepTargetTime)}</strong> sleep target.
        </p>

        <div className="pt-2 border-t border-[rgba(148,163,184,0.12)] space-y-3">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div>
              <div className="text-xs font-medium text-[#E5E7EB]">Quiet hours</div>
              <div className="text-[11px] text-[#94A3B8]">Suppress reminders during rest hours.</div>
            </div>
            <input
              type="checkbox"
              checked={profile.preferences.quietHours.enabled}
              onChange={(e) =>
                updateProfilePreferences({
                  quietHours: { ...profile.preferences.quietHours, enabled: e.target.checked },
                })
              }
              className="w-5 h-5 accent-[#22D3EE]"
            />
          </label>
          {profile.preferences.quietHours.enabled && (
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10px] text-[#94A3B8] mb-1">From</label>
                <input
                  type="time"
                  value={profile.preferences.quietHours.start}
                  onChange={(e) =>
                    updateProfilePreferences({
                      quietHours: { ...profile.preferences.quietHours, start: e.target.value },
                    })
                  }
                  className="w-full min-h-[40px] px-2 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.2)] text-xs text-[#E5E7EB]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#94A3B8] mb-1">Until</label>
                <input
                  type="time"
                  value={profile.preferences.quietHours.end}
                  onChange={(e) =>
                    updateProfilePreferences({
                      quietHours: { ...profile.preferences.quietHours, end: e.target.value },
                    })
                  }
                  className="w-full min-h-[40px] px-2 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.2)] text-xs text-[#E5E7EB]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#94A3B8] mb-1">Daily cap</label>
                <input
                  type="number"
                  min="1"
                  max="40"
                  value={profile.preferences.dailyNotificationLimit}
                  onChange={(e) =>
                    updateProfilePreferences({
                      dailyNotificationLimit: Math.max(1, Number(e.target.value) || 12),
                    })
                  }
                  className="w-full min-h-[40px] px-2 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.2)] text-xs text-[#E5E7EB]"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Supplement Schedule Manager */}
      <section className="surface-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#E5E7EB] flex items-center gap-2">
              <Pill className="w-4 h-4 text-[#A78BFA]" />
              Supplement Reminders
            </h2>
            <p className="text-[11px] text-[#94A3B8]">
              Editable personal tracking reminders (not medical advice or dosage instructions).
            </p>
          </div>
          <button
            type="button"
            onClick={() => openSuppEditor(null)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#22D3EE]/15 text-[#22D3EE] text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>

        <div className="space-y-2">
          {activeSupplements.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)]"
            >
              <div>
                <div className="text-sm font-medium text-[#E5E7EB]">
                  {s.name}{' '}
                  {!s.enabled && <span className="text-[10px] text-[#94A3B8]">(paused)</span>}
                </div>
                <div className="text-[11px] text-[#94A3B8] tabular-nums">
                  {formatWeekdayList(s.scheduleDays)} · {formatTime12h(s.reminderTime)}
                  {s.label ? ` · ${s.label}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    saveSupplementWithReminder({
                      ...s,
                      enabled: !s.enabled,
                    })
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                    s.enabled
                      ? 'bg-[#4ADE80]/15 text-[#4ADE80] border-[#4ADE80]/30'
                      : 'bg-[#172033] text-[#94A3B8] border-transparent'
                  }`}
                >
                  {s.enabled ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() => openSuppEditor(s)}
                  className="px-2.5 py-1 rounded-lg text-[11px] bg-[#172033] text-[#CBD5E1]"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Delete ${s.name}?`)) deleteSupplement(s.id);
                  }}
                  aria-label={`Delete ${s.name}`}
                  className="p-1.5 rounded-lg text-[#94A3B8] hover:text-[#FB7185]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Notification diagnostics */}
      <section className="surface-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#E5E7EB] flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#22D3EE]" />
            Notifications & Diagnostics
          </h2>
          <button
            type="button"
            onClick={refreshCaps}
            className="text-xs text-[#22D3EE] inline-flex items-center gap-1"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingCaps ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        <p className="text-xs text-[#94A3B8] leading-relaxed p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)]">
          {caps?.guidance || 'Checking notification capabilities…'}
        </p>

        {caps && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <div className="p-2.5 rounded-xl bg-[#080B12]/60 border border-[rgba(148,163,184,0.1)]">
              <div className="text-[#94A3B8]">Permission</div>
              <div className="font-semibold text-[#E5E7EB] capitalize mt-0.5">{caps.permission}</div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#080B12]/60 border border-[rgba(148,163,184,0.1)]">
              <div className="text-[#94A3B8]">Service Worker</div>
              <div className="font-semibold text-[#E5E7EB] mt-0.5">
                {caps.serviceWorkerSupported ? 'Supported' : 'No'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#080B12]/60 border border-[rgba(148,163,184,0.1)]">
              <div className="text-[#94A3B8]">Web Push</div>
              <div className="font-semibold text-[#E5E7EB] mt-0.5">
                {caps.hasActivePushSubscription ? 'Active' : caps.backendPushConfigured ? 'Ready' : 'Fallback'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-[#080B12]/60 border border-[rgba(148,163,184,0.1)]">
              <div className="text-[#94A3B8]">App Mode</div>
              <div className="font-semibold text-[#E5E7EB] mt-0.5">
                {caps.isStandalone ? 'Installed PWA' : 'Browser tab'}
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleEnableNotifications}
            className="px-3.5 py-2 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold"
          >
            Enable notifications
          </button>
          <button
            type="button"
            onClick={handleTestNotification}
            className="px-3.5 py-2 rounded-xl bg-[#172033] border border-[rgba(148,163,184,0.2)] text-xs font-semibold text-[#E5E7EB]"
          >
            Send test notification
          </button>
        </div>

        {/* Toggle individual reminders */}
        <div className="pt-2 border-t border-[rgba(148,163,184,0.12)] space-y-1.5">
          <div className="text-[11px] font-medium text-[#94A3B8]">Active reminder rules ({reminders.filter((r) => !r.deletedAt).length})</div>
          {reminders
            .filter((r) => !r.deletedAt)
            .map((r) => (
              <div key={r.id} className="flex items-center justify-between text-xs py-1">
                <span className="text-[#CBD5E1] truncate pr-2">
                  {r.title} · <span className="text-[#94A3B8] tabular-nums">{formatTime12h(r.localTime)} ({formatWeekdayList(r.weekdays)})</span>
                </span>
                <button
                  type="button"
                  onClick={() => updateReminder(r.id, { enabled: !r.enabled })}
                  className={`text-[11px] font-semibold shrink-0 ${r.enabled ? 'text-[#4ADE80]' : 'text-[#94A3B8]'}`}
                >
                  {r.enabled ? 'Enabled' : 'Paused'}
                </button>
              </div>
            ))}
        </div>
      </section>

      {/* Data, Export, Import & Local Backups */}
      <section className="surface-card p-4 space-y-3">
        <h2 className="text-sm font-semibold text-[#E5E7EB] flex items-center gap-2">
          <Database className="w-4 h-4 text-[#4ADE80]" />
          Data & Backups
        </h2>
        <p className="text-xs text-[#94A3B8] leading-relaxed p-3 rounded-xl bg-[#080B12]/70 border border-[#FBBF24]/25">
          <strong className="text-[#FBBF24]">Important:</strong> IndexedDB keeps your records on this device even offline
          or after sign-out, but browser data can still be cleared by OS cleanup or clearing site storage. Export periodic
          JSON backups or enable optional server sync below.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleExport(true)}
            className="touch-target inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#172033] border border-[#22D3EE]/35 text-xs font-semibold text-[#22D3EE]"
          >
            <Download className="w-4 h-4" />
            Export full backup (+{photoCount} photos)
          </button>
          <button
            type="button"
            onClick={() => handleExport(false)}
            className="touch-target inline-flex items-center justify-center gap-2 px-4 rounded-xl bg-[#172033] border border-[rgba(148,163,184,0.2)] text-xs font-semibold text-[#E5E7EB]"
          >
            <Download className="w-4 h-4" />
            Export records only (JSON)
          </button>
        </div>

        <input
          ref={importRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleImportFile}
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#172033] border border-[rgba(148,163,184,0.2)] text-xs font-semibold text-[#E5E7EB]"
          >
            <Upload className="w-4 h-4" />
            Import & merge JSON
          </button>
          <button
            type="button"
            onClick={async () => {
              await createLocalBackupSnapshot();
              pushToast({ message: 'Local backup snapshot saved.', tone: 'success' });
            }}
            className="px-3.5 py-2 rounded-xl bg-[#172033] text-xs font-medium text-[#CBD5E1]"
          >
            Snapshot now ({backupCount} stored)
          </button>
        </div>
      </section>

      {/* Optional Account & Sync */}
      <section className="surface-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#E5E7EB] flex items-center gap-2">
            <Cloud className="w-4 h-4 text-[#A78BFA]" />
            Optional Account & Sync
          </h2>
          {lastSyncedAt && (
            <span className="text-[11px] text-[#94A3B8]">
              Last sync: {new Date(lastSyncedAt).toLocaleString()}
            </span>
          )}
        </div>

        {account ? (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-[#080B12]/70 border border-[#4ADE80]/30 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-sm font-semibold text-[#E5E7EB]">{account.displayName}</div>
                <div className="text-xs text-[#94A3B8]">{account.email} · {pendingSyncCount} pending changes</div>
              </div>
              <button
                type="button"
                disabled={syncState === 'syncing'}
                onClick={async () => {
                  const res = await syncWithServer('merge');
                  pushToast({
                    message: res.ok
                      ? `Synced cleanly (${res.remoteWins} pulled, ${res.localWins} local kept).`
                      : 'Sync failed — local records remain safe.',
                    tone: res.ok ? 'success' : 'warning',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncState === 'syncing' ? 'animate-spin' : ''}`} />
                Sync now
              </button>
            </div>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)] cursor-pointer">
              <div>
                <div className="text-xs font-medium text-[#E5E7EB]">Upload progress photos on sync</div>
                <div className="text-[11px] text-[#94A3B8]">Off by default for maximum privacy.</div>
              </div>
              <input
                type="checkbox"
                checked={profile.preferences.uploadPhotosOnSync}
                onChange={(e) => updateProfilePreferences({ uploadPhotosOnSync: e.target.checked })}
                className="w-5 h-5 accent-[#22D3EE]"
              />
            </label>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setLogoutModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#172033] text-xs font-semibold text-[#E5E7EB]"
              >
                <LogOut className="w-4 h-4" />
                Sign out…
              </button>
              <button
                type="button"
                onClick={async () => {
                  const res = await syncWithServer('restore_remote');
                  pushToast({
                    message: res.ok ? 'Restored from account backup.' : 'Could not restore from server.',
                    tone: res.ok ? 'success' : 'error',
                  });
                }}
                className="px-3.5 py-2 rounded-xl bg-[#172033] text-xs font-medium text-[#CBD5E1]"
              >
                Restore cloud backup
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!window.confirm('Delete your cloud account and all server-side backups? Local device data stays unless removed.')) return;
                  await api.deleteAccount();
                  setAccount(null);
                  pushToast({ message: 'Cloud account deleted. Local data remains on this device.', tone: 'info' });
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium text-[#FB7185] hover:bg-[#FB7185]/10"
              >
                <ShieldAlert className="w-4 h-4" />
                Delete cloud account
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleAuthSubmit} className="space-y-3">
            <p className="text-xs text-[#94A3B8]">
              Signing in is optional. Use the self-hosted Node.js sync server (`npm run server` or Docker Compose) for
              encrypted session-cookie backups and cross-device conflict-aware sync.
            </p>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setAuthMode('login')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  authMode === 'login' ? 'bg-[#172033] text-[#22D3EE]' : 'text-[#94A3B8]'
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => setAuthMode('register')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold ${
                  authMode === 'register' ? 'bg-[#172033] text-[#22D3EE]' : 'text-[#94A3B8]'
                }`}
              >
                Create account
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
              />
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 8 chars)"
                className="min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
              />
            </div>
            <button
              type="submit"
              disabled={authBusy}
              className="px-4 py-2 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold disabled:opacity-60"
            >
              {authBusy ? 'Connecting…' : authMode === 'register' ? 'Create sync account' : 'Sign in to sync'}
            </button>
          </form>
        )}
      </section>

      {/* Danger zone: wipe local data explicitly */}
      <section className="surface-card p-4 border-[#FB7185]/25 space-y-2">
        <h2 className="text-sm font-semibold text-[#FB7185]">Remove Local Device Copy</h2>
        <p className="text-xs text-[#94A3B8]">
          Explicitly erase all local records and photos on this browser. Sign-out never does this automatically.
        </p>
        <button
          type="button"
          onClick={async () => {
            if (!window.confirm('Erase all local data and photos on this device? This cannot be undone unless you have a backup.')) return;
            await wipeLocalDatabase();
            await ensureDatabaseSeeded();
            pushToast({ message: 'Local data erased and starter habits restored.', tone: 'info' });
          }}
          className="px-3.5 py-2 rounded-xl border border-[#FB7185]/40 text-xs font-semibold text-[#FB7185] hover:bg-[#FB7185]/10"
        >
          Remove this device’s local copy
        </button>
      </section>

      {/* Logout explicit choices modal */}
      <Modal
        open={logoutModalOpen}
        onClose={() => setLogoutModalOpen(false)}
        title="Sign out options"
        subtitle="Signing out never silently deletes your local IndexedDB records."
      >
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleSignOutKeepLocal}
            className="w-full text-left p-3.5 rounded-xl bg-[#172033] border border-[#4ADE80]/35 hover:border-[#4ADE80]"
          >
            <div className="text-sm font-semibold text-[#4ADE80]">Keep data on this device & Sign out</div>
            <div className="text-xs text-[#94A3B8] mt-0.5">
              Recommended. Your logs and photos stay available offline and will merge next time you sign in.
            </div>
          </button>
          <button
            type="button"
            onClick={handleSignOutAndWipe}
            className="w-full text-left p-3.5 rounded-xl bg-[#172033] border border-[#FB7185]/35 hover:border-[#FB7185]"
          >
            <div className="text-sm font-semibold text-[#FB7185]">Remove this device’s local copy & Sign out</div>
            <div className="text-xs text-[#94A3B8] mt-0.5">
              Use on a shared device. Clears IndexedDB records and photos locally.
            </div>
          </button>
          <button
            type="button"
            onClick={() => setLogoutModalOpen(false)}
            className="w-full py-2.5 rounded-xl text-xs font-medium text-[#94A3B8] hover:text-white"
          >
            Cancel
          </button>
        </div>
      </Modal>

      {/* Supplement editor modal */}
      <Modal
        open={suppModalOpen}
        onClose={() => setSuppModalOpen(false)}
        title={editingSupp ? `Edit ${editingSupp.name}` : 'Add supplement reminder'}
        subtitle="Personal tracking reminder — edit days and time freely."
      >
        <form onSubmit={handleSaveSupp} className="space-y-4">
          {suppError && (
            <div className="p-2.5 rounded-xl bg-[#FB7185]/15 text-[#FB7185] text-xs">{suppError}</div>
          )}
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1">Name</label>
            <input
              type="text"
              value={suppName}
              onChange={(e) => setSuppName(e.target.value)}
              placeholder="e.g., Fish oil"
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">Reminder time</label>
              <input
                type="time"
                value={suppTime}
                onChange={(e) => setSuppTime(e.target.value)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1">Label (optional)</label>
              <input
                type="text"
                value={suppLabel}
                onChange={(e) => setSuppLabel(e.target.value)}
                placeholder="Afternoon / Night"
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Weekdays</label>
            <div className="grid grid-cols-7 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const active = suppDays.includes(d);
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() =>
                      setSuppDays((prev) =>
                        prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b),
                      )
                    }
                    className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                      active
                        ? 'bg-[#A78BFA]/20 text-[#A78BFA] border-[#A78BFA]/50'
                        : 'bg-[#172033] text-[#94A3B8] border-[rgba(148,163,184,0.16)]'
                    }`}
                  >
                    {formatWeekdayShort(d).slice(0, 2)}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setSuppModalOpen(false)}
              className="px-4 py-2 rounded-xl bg-[#172033] text-xs font-semibold text-[#94A3B8]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold"
            >
              Save supplement
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
