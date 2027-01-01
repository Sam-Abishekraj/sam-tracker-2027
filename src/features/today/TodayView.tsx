import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Edit3,
  Flame,
  Moon,
  Pill,
  Plus,
  SkipForward,
  Sparkles,
} from 'lucide-react';
import { ProgressRing } from '@/components/shared/ProgressRing';
import { HabitIcon } from '@/components/shared/HabitIcon';
import { EmptyState, StatusPill } from '@/components/shared/Feedback';
import { InAppReminderBanner } from '@/components/reminders/ReminderComponents';
import { SyncStatusBadge, InstallAppBanner } from '@/components/layout/StatusWidgets';
import {
  upsertDailyLog,
  upsertSupplementLog,
  updateProfilePreferences,
  updateReminder,
} from '@/db/actions';
import {
  formatDurationMs,
  formatLiveClock,
  formatReadableDate,
  formatTime12h,
  getGreeting,
  toLocalDateString,
} from '@/lib/dates';
import { findNextUpcomingReminder } from '@/lib/reminders';
import {
  buildLogIndex,
  calculateConsistencyStreaks,
  calculateDaySummary,
  calculateObsessionScore,
  calculateWeekSummary,
  isSupplementScheduledOnDate,
  resolveHabitDayState,
} from '@/lib/scoring';
import { useAppStore } from '@/stores/useAppStore';
import type {
  DailyLog,
  Habit,
  HabitCategory,
  ProgressImage,
  Reminder,
  Supplement,
  SupplementLog,
  UserProfile,
  WeeklyReview,
} from '@/types';

interface TodayViewProps {
  profile: UserProfile;
  habits: Habit[];
  dailyLogs: DailyLog[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
  reminders: Reminder[];
  photos: ProgressImage[];
  weeklyReviews: WeeklyReview[];
  pendingSyncCount: number;
  onAttachPhoto: (habitId?: string, localDate?: string) => void;
  onOpenAddHabit: () => void;
}

const CATEGORY_ORDER: HabitCategory[] = [
  'Recovery',
  'Nutrition',
  'Training',
  'Activity',
  'Hydration',
  'Supplements',
  'Wellbeing',
  'Journal',
  'Progress',
];

export function TodayView({
  profile,
  habits,
  dailyLogs,
  supplements,
  supplementLogs,
  reminders,
  photos,
  weeklyReviews,
  pendingSyncCount,
  onAttachPhoto,
  onOpenAddHabit,
}: TodayViewProps) {
  const openLogModal = useAppStore((s) => s.openLogModal);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const setSelectedDate = useAppStore((s) => s.setSelectedDate);
  const pushToast = useAppStore((s) => s.pushToast);

  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const today = toLocalDateString(now);
  const logIndex = useMemo(() => buildLogIndex(dailyLogs), [dailyLogs]);
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.deletedAt && !h.isArchived).sort((a, b) => a.sortOrder - b.sortOrder),
    [habits],
  );

  const daySummary = useMemo(
    () => calculateDaySummary(today, activeHabits, logIndex, supplements, supplementLogs),
    [today, activeHabits, logIndex, supplements, supplementLogs],
  );

  const weekSummary = useMemo(
    () =>
      calculateWeekSummary(
        today,
        profile.weekStartsOn,
        activeHabits,
        dailyLogs,
        supplements,
        supplementLogs,
        weeklyReviews,
      ),
    [today, profile.weekStartsOn, activeHabits, dailyLogs, supplements, supplementLogs, weeklyReviews],
  );

  const streaks = useMemo(
    () => calculateConsistencyStreaks(activeHabits, dailyLogs, supplements, supplementLogs, today),
    [activeHabits, dailyLogs, supplements, supplementLogs, today],
  );

  const momentum = useMemo(
    () =>
      calculateObsessionScore(activeHabits, dailyLogs, supplements, supplementLogs, weeklyReviews, today),
    [activeHabits, dailyLogs, supplements, supplementLogs, weeklyReviews, today],
  );

  const nextReminder = useMemo(
    () => findNextUpcomingReminder(reminders, dailyLogs, supplementLogs, now),
    [reminders, dailyLogs, supplementLogs, now],
  );

  const dueSupplementsToday = useMemo(
    () =>
      supplements
        .filter((s) => isSupplementScheduledOnDate(s, today))
        .sort((a, b) => a.reminderTime.localeCompare(b.reminderTime)),
    [supplements, today],
  );

  const todayPhotosCount = useMemo(
    () => photos.filter((p) => !p.deletedAt && p.localDate === today).length,
    [photos, today],
  );

  const groupedHabits = useMemo(() => {
    const groups = new Map<HabitCategory, Habit[]>();
    for (const h of activeHabits) {
      const list = groups.get(h.category) ?? [];
      list.push(h);
      groups.set(h.category, list);
    }
    return CATEGORY_ORDER.filter((c) => groups.has(c)).map((c) => ({
      category: c,
      items: groups.get(c) ?? [],
    }));
  }, [activeHabits]);

  const handleQuickToggle = async (habit: Habit) => {
    if (habit.inputType === 'supplements_group') {
      // Scroll or open first pending supplement
      const pending = dueSupplementsToday.find(
        (s) => !supplementLogs.some((l) => !l.deletedAt && l.supplementId === s.id && l.localDate === today && l.status === 'taken'),
      );
      if (pending) {
        await upsertSupplementLog({ supplementId: pending.id, localDate: today, status: 'taken' });
        pushToast({ message: `${pending.name} marked taken.`, tone: 'success' });
      }
      return;
    }
    if (habit.inputType === 'photo') {
      onAttachPhoto(habit.id, today);
      return;
    }
    const existing = logIndex.get(`${habit.id}|${today}`);
    const isDone = existing?.status === 'done';
    if (isDone) {
      openLogModal(habit.id, today);
      return;
    }
    await upsertDailyLog({
      habitId: habit.id,
      localDate: today,
      status: 'done',
      numericValue: existing?.numericValue ?? (habit.isMeasured ? habit.target : undefined),
      textValue: existing?.textValue,
      notes: existing?.notes,
    });
    pushToast({
      message: `${habit.name} done (+10 pts)`,
      tone: 'success',
      actionLabel: 'Details',
      onAction: () => openLogModal(habit.id, today),
    });
  };

  const handleQuickSkip = async (habit: Habit) => {
    await upsertDailyLog({ habitId: habit.id, localDate: today, status: 'skipped' });
    pushToast({ message: `${habit.name} skipped today.`, tone: 'info' });
  };

  const handleSupplementAction = async (supp: Supplement, status: 'taken' | 'skipped' | 'snoozed') => {
    if (status === 'snoozed') {
      const until = new Date(Date.now() + 15 * 60_000).toISOString();
      await upsertSupplementLog({ supplementId: supp.id, localDate: today, status: 'snoozed', snoozedUntil: until });
      const rem = reminders.find((r) => !r.deletedAt && r.supplementId === supp.id);
      if (rem) await updateReminder(rem.id, { snoozedUntil: until });
      pushToast({ message: `${supp.name} snoozed 15 min.`, tone: 'info' });
      return;
    }
    await upsertSupplementLog({ supplementId: supp.id, localDate: today, status });
    const rem = reminders.find((r) => !r.deletedAt && r.supplementId === supp.id);
    if (rem) await updateReminder(rem.id, { lastDeliveredDate: today, snoozedUntil: undefined });
    pushToast({
      message: status === 'taken' ? `${supp.name} marked taken.` : `${supp.name} skipped today.`,
      tone: status === 'taken' ? 'success' : 'info',
    });
  };

  const nextCountdown = nextReminder ? formatDurationMs(nextReminder.fireAt.getTime() - now.getTime()) : null;

  return (
    <div className="space-y-5">
      {!profile.preferences.installBannerDismissed && (
        <InstallAppBanner
          onDismiss={() => updateProfilePreferences({ installBannerDismissed: true })}
        />
      )}

      <InAppReminderBanner />

      {/* Top greeting + live clock header */}
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
            <span>{formatReadableDate(today, 'EEEE, MMMM d, yyyy')}</span>
            <span className="text-[#22D3EE]">·</span>
            <span className="tabular-nums text-[#E5E7EB] font-medium inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#22D3EE]" />
              {formatLiveClock(now)}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#E5E7EB] mt-1">
            {getGreeting(now)}, <span className="text-[#22D3EE]">{profile.displayName}</span>
          </h1>
          <p className="text-xs text-[#94A3B8] mt-0.5">{profile.timezone}</p>
        </div>
        <div className="flex items-center gap-2">
          <SyncStatusBadge pendingCount={pendingSyncCount} />
        </div>
      </header>

      {/* Hero summary card */}
      <section className="surface-card glow-accent p-5">
        <div className="flex items-center gap-5">
          <ProgressRing
            value={daySummary.completionRate}
            size={108}
            strokeWidth={9}
            label={`${daySummary.completionRate}%`}
            sublabel={`${daySummary.completed}/${daySummary.available}`}
          />
          <div className="flex-1 min-w-0 space-y-2.5">
            <div>
              <div className="text-xs uppercase tracking-wider text-[#94A3B8] font-medium">Today's Command</div>
              <div className="text-base font-semibold text-[#E5E7EB] mt-0.5">
                {daySummary.completed === 0
                  ? 'Ready for your first check-in'
                  : daySummary.completed === daySummary.available && daySummary.available > 0
                    ? 'Full planned day complete!'
                    : `${daySummary.available - daySummary.completed} remaining today`}
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-[#080B12]/70 px-2.5 py-2 border border-[rgba(148,163,184,0.12)]">
                <div className="text-[10px] text-[#94A3B8]">Week</div>
                <div className="text-sm font-bold text-[#22D3EE] tabular-nums">{weekSummary.completionRate}%</div>
              </div>
              <div className="rounded-xl bg-[#080B12]/70 px-2.5 py-2 border border-[rgba(148,163,184,0.12)]">
                <div className="text-[10px] text-[#94A3B8]">Streak</div>
                <div className="text-sm font-bold text-[#4ADE80] tabular-nums inline-flex items-center gap-0.5">
                  <Flame className="w-3.5 h-3.5" />
                  {streaks.currentStreak}d
                </div>
              </div>
              <div className="rounded-xl bg-[#080B12]/70 px-2.5 py-2 border border-[rgba(148,163,184,0.12)]">
                <div className="text-[10px] text-[#94A3B8]">
                  {profile.preferences.showObsessionScore ? 'Momentum' : 'Points'}
                </div>
                <div className="text-sm font-bold text-[#A78BFA] tabular-nums">
                  {profile.preferences.showObsessionScore ? momentum.score : `+${daySummary.points}`}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quick row: Next reminder + quick actions */}
        <div className="mt-4 pt-3.5 border-t border-[rgba(148,163,184,0.12)] flex flex-wrap items-center justify-between gap-2.5">
          {nextReminder ? (
            <button
              type="button"
              onClick={() => {
                if (nextReminder.reminder.habitId) {
                  openLogModal(nextReminder.reminder.habitId, nextReminder.localDate);
                } else {
                  setActiveTab('settings');
                }
              }}
              className="flex items-center gap-2 text-left min-w-0 flex-1 group"
            >
              <div className="w-8 h-8 rounded-lg bg-[#22D3EE]/12 text-[#22D3EE] flex items-center justify-center shrink-0">
                <BellRing className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#E5E7EB] truncate group-hover:text-[#22D3EE] transition-colors">
                  {nextReminder.reminder.title}
                  {nextReminder.isSnoozed ? ' (snoozed)' : ''}
                </div>
                <div className="text-[11px] text-[#94A3B8] tabular-nums">
                  {nextReminder.localDate === today ? 'Today' : formatReadableDate(nextReminder.localDate, 'EEE')} at{' '}
                  {formatTime12h(nextReminder.reminder.localTime)} · in <span className="text-[#22D3EE] font-medium">{nextCountdown}</span>
                </div>
              </div>
            </button>
          ) : (
            <span className="text-xs text-[#94A3B8]">No upcoming reminders scheduled.</span>
          )}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onAttachPhoto(undefined, today)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#172033] border border-[rgba(148,163,184,0.18)] text-xs font-medium text-[#E5E7EB] hover:border-[#22D3EE]/40"
            >
              <Camera className="w-3.5 h-3.5 text-[#22D3EE]" />
              Photo{todayPhotosCount > 0 ? ` (${todayPhotosCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDate(today);
                setActiveTab('tracker');
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#22D3EE]/12 border border-[#22D3EE]/35 text-xs font-semibold text-[#22D3EE]"
            >
              Grid
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Scheduled supplements quick card */}
      {dueSupplementsToday.length > 0 && (
        <section className="surface-card p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Pill className="w-4 h-4 text-[#A78BFA]" />
              <h2 className="text-sm font-semibold text-[#E5E7EB]">Today's Supplements</h2>
            </div>
            <span className="text-[11px] text-[#94A3B8]">Personal reminder schedule</span>
          </div>
          <div className="space-y-2">
            {dueSupplementsToday.map((supp) => {
              const sLog = supplementLogs.find(
                (l) => !l.deletedAt && l.supplementId === supp.id && l.localDate === today,
              );
              const taken = sLog?.status === 'taken';
              const skipped = sLog?.status === 'skipped';
              return (
                <div
                  key={supp.id}
                  className={`flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-xl border transition-colors ${
                    taken
                      ? 'bg-[#4ADE80]/8 border-[#4ADE80]/30'
                      : skipped
                        ? 'bg-[#FBBF24]/8 border-[#FBBF24]/30'
                        : 'bg-[#080B12]/70 border-[rgba(148,163,184,0.12)]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#E5E7EB] flex items-center gap-2">
                      <span>{supp.name}</span>
                      {taken && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#4ADE80]/20 text-[#4ADE80]">
                          Taken
                        </span>
                      )}
                      {skipped && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#FBBF24]/20 text-[#FBBF24]">
                          Skipped
                        </span>
                      )}
                      {sLog?.status === 'snoozed' && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#22D3EE]/20 text-[#22D3EE]">
                          Snoozed
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#94A3B8] tabular-nums">
                      Reminder at {formatTime12h(supp.reminderTime)} {supp.label ? `· ${supp.label}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSupplementAction(supp, 'taken')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        taken
                          ? 'bg-[#4ADE80] text-[#080B12]'
                          : 'bg-[#4ADE80]/15 text-[#4ADE80] hover:bg-[#4ADE80]/25'
                      }`}
                    >
                      Taken
                    </button>
                    {!taken && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSupplementAction(supp, 'snoozed')}
                          className="px-2.5 py-1.5 rounded-lg text-xs bg-[#172033] text-[#CBD5E1] hover:text-white"
                        >
                          Snooze
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSupplementAction(supp, 'skipped')}
                          className="px-2.5 py-1.5 rounded-lg text-xs text-[#94A3B8] hover:text-[#FBBF24]"
                        >
                          Skip
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Checklist grouped by category */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#E5E7EB] flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#22D3EE]" />
            Today's Checklist
          </h2>
          <button
            type="button"
            onClick={onOpenAddHabit}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#22D3EE] hover:underline"
          >
            <Plus className="w-3.5 h-3.5" />
            Add habit
          </button>
        </div>

        {groupedHabits.length === 0 ? (
          <EmptyState
            icon={<Plus className="w-5 h-5" />}
            title="No active habits"
            description="Create your first habit to start tracking your 2027 consistency."
            action={
              <button
                type="button"
                onClick={onOpenAddHabit}
                className="px-4 py-2 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold"
              >
                Add habit
              </button>
            }
          />
        ) : (
          groupedHabits.map(({ category, items }) => (
            <div key={category} className="space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] px-1">
                {category}
              </div>
              <div className="space-y-2">
                {items.map((habit) => {
                  const log = logIndex.get(`${habit.id}|${today}`);
                  const state = resolveHabitDayState(habit, today, log, supplements, supplementLogs);
                  const isDone = state === 'done';
                  const isRest = state === 'rest';
                  const isSkipped = state === 'skipped';
                  const isOff = state === 'not_scheduled';

                  return (
                    <div
                      key={habit.id}
                      className={`surface-card p-3 flex items-center gap-3 transition-all ${
                        isDone
                          ? 'border-[#4ADE80]/30 bg-[#111827]'
                          : isOff
                            ? 'opacity-55'
                            : 'hover:border-[rgba(148,163,184,0.28)]'
                      }`}
                    >
                      {/* One-tap check button */}
                      <button
                        type="button"
                        onClick={() => handleQuickToggle(habit)}
                        aria-label={`Mark ${habit.name} done`}
                        className={`touch-target w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border transition-all ${
                          isDone
                            ? 'bg-[#4ADE80] border-[#4ADE80] text-[#080B12] animate-pop-check'
                            : isRest
                              ? 'bg-[#A78BFA]/20 border-[#A78BFA]/50 text-[#A78BFA]'
                              : isSkipped
                                ? 'bg-[#FBBF24]/20 border-[#FBBF24]/50 text-[#FBBF24]'
                                : 'bg-[#172033] border-[rgba(148,163,184,0.22)] text-[#94A3B8] hover:border-[#22D3EE]/50 hover:text-[#22D3EE]'
                        }`}
                      >
                        {isDone ? (
                          <Check className="w-5 h-5 stroke-[2.6]" />
                        ) : isRest ? (
                          <Moon className="w-5 h-5" />
                        ) : isSkipped ? (
                          <SkipForward className="w-4 h-4" />
                        ) : (
                          <HabitIcon name={habit.icon} className="w-5 h-5" />
                        )}
                      </button>

                      {/* Label & logged meta */}
                      <button
                        type="button"
                        onClick={() =>
                          habit.inputType === 'photo'
                            ? onAttachPhoto(habit.id, today)
                            : openLogModal(habit.id, today)
                        }
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-sm font-medium truncate ${
                              isDone ? 'text-[#E5E7EB]' : 'text-[#E5E7EB]'
                            }`}
                          >
                            {habit.name}
                          </span>
                          {state !== 'pending' && state !== 'done' && <StatusPill status={state} compact />}
                        </div>
                        <div className="text-[11px] text-[#94A3B8] truncate mt-0.5 tabular-nums">
                          {log?.numericValue !== undefined
                            ? `${log.numericValue} ${habit.unit || ''}${habit.target ? ` / ${habit.target} ${habit.targetUnit || habit.unit || ''}` : ''}`
                            : log?.textValue
                              ? log.textValue
                              : habit.inputType === 'photo'
                                ? `${todayPhotosCount} photo${todayPhotosCount === 1 ? '' : 's'} attached today`
                                : habit.target !== undefined
                                  ? `Target: ${habit.target} ${habit.targetUnit || habit.unit || ''}`
                                  : habit.description || 'Tap to log or add note'}
                        </div>
                      </button>

                      {/* Secondary quick actions */}
                      <div className="flex items-center gap-0.5 shrink-0">
                        {!isDone && !isSkipped && !isOff && habit.inputType !== 'photo' && (
                          <button
                            type="button"
                            onClick={() => handleQuickSkip(habit)}
                            aria-label={`Skip ${habit.name} today`}
                            title="Skip today"
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-[#FBBF24] hover:bg-[#172033]"
                          >
                            <SkipForward className="w-4 h-4" />
                          </button>
                        )}
                        {habit.allowPhoto && (
                          <button
                            type="button"
                            onClick={() => onAttachPhoto(habit.id, today)}
                            aria-label={`Add photo for ${habit.name}`}
                            title="Add photo"
                            className="w-9 h-9 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-[#22D3EE] hover:bg-[#172033]"
                          >
                            <Camera className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openLogModal(habit.id, today)}
                          aria-label={`Edit ${habit.name}`}
                          title="Edit / note"
                          className="w-9 h-9 rounded-lg flex items-center justify-center text-[#94A3B8] hover:text-white hover:bg-[#172033]"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
