import { Bell, BellOff, Clock, Check, SkipForward, AlarmClock } from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { upsertSupplementLog, updateReminder } from '@/db/actions';
import { formatTime12h, toLocalDateString } from '@/lib/dates';
import type { Reminder } from '@/types';

/** Banner rendered inside the app when a reminder fires in-app. */
export function InAppReminderBanner() {
  const banner = useAppStore((s) => s.activeReminderBanner);
  const setBanner = useAppStore((s) => s.setActiveReminderBanner);
  const openLogModal = useAppStore((s) => s.openLogModal);
  const pushToast = useAppStore((s) => s.pushToast);

  if (!banner) return null;

  const today = toLocalDateString();

  const handleDone = async () => {
    if (banner.targetType === 'supplement' && banner.supplementId) {
      await upsertSupplementLog({ supplementId: banner.supplementId, localDate: today, status: 'taken' });
      await updateReminder(banner.id, { lastDeliveredDate: today, snoozedUntil: undefined });
      pushToast({ message: `${banner.title} marked taken.`, tone: 'success' });
    } else if (banner.habitId) {
      openLogModal(banner.habitId, today);
      await updateReminder(banner.id, { lastDeliveredDate: today, snoozedUntil: undefined });
    }
    setBanner(null);
  };

  const handleSnooze = async () => {
    const snoozeUntil = new Date(Date.now() + (banner.snoozeMinutes || 10) * 60_000).toISOString();
    await updateReminder(banner.id, { snoozedUntil: snoozeUntil });
    if (banner.supplementId) {
      await upsertSupplementLog({
        supplementId: banner.supplementId,
        localDate: today,
        status: 'snoozed',
        snoozedUntil: snoozeUntil,
      });
    }
    pushToast({ message: `Snoozed for ${banner.snoozeMinutes || 10} minutes.`, tone: 'info' });
    setBanner(null);
  };

  const handleSkip = async () => {
    if (banner.targetType === 'supplement' && banner.supplementId) {
      await upsertSupplementLog({ supplementId: banner.supplementId, localDate: today, status: 'skipped' });
    }
    await updateReminder(banner.id, { lastDeliveredDate: today, snoozedUntil: undefined });
    pushToast({ message: 'Skipped for today.', tone: 'info' });
    setBanner(null);
  };

  return (
    <div className="mb-4 p-4 rounded-2xl bg-[#172033] border border-[#22D3EE]/50 glow-accent animate-fade-slide-in">
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[#22D3EE]/15 text-[#22D3EE] flex items-center justify-center shrink-0">
          <AlarmClock className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold text-[#E5E7EB]">{banner.title}</div>
          <p className="text-xs text-[#94A3B8] mt-0.5">{banner.message}</p>
          <div className="flex items-center gap-2 mt-3 flex-wrap">
            <button
              type="button"
              onClick={handleDone}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4ADE80] text-[#080B12] text-xs font-semibold"
            >
              <Check className="w-3.5 h-3.5" />
              {banner.targetType === 'supplement' ? 'Taken' : banner.targetType === 'sleep' ? 'Getting ready / Log' : 'Done'}
            </button>
            <button
              type="button"
              onClick={handleSnooze}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#111827] border border-[rgba(148,163,184,0.22)] text-xs font-medium text-[#E5E7EB]"
            >
              <Clock className="w-3.5 h-3.5" />
              Snooze {banner.snoozeMinutes}m
            </button>
            <button
              type="button"
              onClick={handleSkip}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[#94A3B8] hover:text-white"
            >
              <SkipForward className="w-3.5 h-3.5" />
              Skip today
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ReminderRow({
  reminder,
  onToggle,
}: {
  reminder: Reminder;
  onToggle: (r: Reminder) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)]">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
            reminder.enabled ? 'bg-[#22D3EE]/15 text-[#22D3EE]' : 'bg-[#172033] text-[#94A3B8]'
          }`}
        >
          {reminder.enabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#E5E7EB] truncate">{reminder.title}</div>
          <div className="text-[11px] text-[#94A3B8] tabular-nums">{formatTime12h(reminder.localTime)}</div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => onToggle(reminder)}
        className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
          reminder.enabled
            ? 'bg-[#22D3EE]/15 text-[#22D3EE] border-[#22D3EE]/40'
            : 'bg-[#172033] text-[#94A3B8] border-[rgba(148,163,184,0.2)]'
        }`}
      >
        {reminder.enabled ? 'On' : 'Off'}
      </button>
    </div>
  );
}
