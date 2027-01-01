import { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  LayoutGrid,
  List,
  Minus,
  Moon,
  Plus,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import { HabitIcon } from '@/components/shared/HabitIcon';
import { EmptyState } from '@/components/shared/Feedback';
import { archiveOrDeleteHabit, reorderHabits } from '@/db/actions';
import {
  addLocalDays,
  formatReadableDate,
  getWeekDates,
  toLocalDateString,
} from '@/lib/dates';
import {
  buildLogIndex,
  calculateWeekSummary,
  resolveHabitDayState,
} from '@/lib/scoring';
import { useAppStore } from '@/stores/useAppStore';
import type {
  DailyLog,
  Habit,
  Supplement,
  SupplementLog,
  UserProfile,
  WeeklyReview,
} from '@/types';

interface TrackerViewProps {
  profile: UserProfile;
  habits: Habit[];
  dailyLogs: DailyLog[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
  weeklyReviews: WeeklyReview[];
  onOpenHabitEditor: (habit: Habit | null) => void;
}

export function TrackerView({
  profile,
  habits,
  dailyLogs,
  supplements,
  supplementLogs,
  weeklyReviews,
  onOpenHabitEditor,
}: TrackerViewProps) {
  const selectedDate = useAppStore((s) => s.selectedDate);
  const setSelectedDate = useAppStore((s) => s.setSelectedDate);
  const openLogModal = useAppStore((s) => s.openLogModal);
  const pushToast = useAppStore((s) => s.pushToast);

  const [viewMode, setViewMode] = useState<'grid' | 'cards'>('grid');
  const [manageMode, setManageMode] = useState(false);
  const [showArchived, setShowArchived] = useState(false);

  const today = toLocalDateString();
  const weekDates = useMemo(
    () => getWeekDates(selectedDate, profile.weekStartsOn),
    [selectedDate, profile.weekStartsOn],
  );
  const logIndex = useMemo(() => buildLogIndex(dailyLogs), [dailyLogs]);

  const activeHabits = useMemo(
    () => habits.filter((h) => !h.deletedAt && !h.isArchived).sort((a, b) => a.sortOrder - b.sortOrder),
    [habits],
  );
  const archivedHabits = useMemo(
    () => habits.filter((h) => !h.deletedAt && h.isArchived).sort((a, b) => a.sortOrder - b.sortOrder),
    [habits],
  );

  const weekSummary = useMemo(
    () =>
      calculateWeekSummary(
        selectedDate,
        profile.weekStartsOn,
        activeHabits,
        dailyLogs,
        supplements,
        supplementLogs,
        weeklyReviews,
      ),
    [selectedDate, profile.weekStartsOn, activeHabits, dailyLogs, supplements, supplementLogs, weeklyReviews],
  );

  const handleMove = async (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activeHabits.length) return;
    const ids = activeHabits.map((h) => h.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    await reorderHabits(ids);
  };

  const handleArchive = async (habit: Habit) => {
    await archiveOrDeleteHabit(habit.id, habit.isArchived ? 'restore' : 'archive');
    pushToast({
      message: habit.isArchived ? `${habit.name} restored.` : `${habit.name} archived.`,
      tone: 'info',
    });
  };

  const handleDelete = async (habit: Habit) => {
    if (!window.confirm(`Delete "${habit.name}"? Past history is preserved as a tombstone for sync safety.`)) {
      return;
    }
    await archiveOrDeleteHabit(habit.id, 'delete');
    pushToast({ message: `${habit.name} deleted.`, tone: 'info' });
  };

  const renderCellContent = (
    state: 'done' | 'missed' | 'skipped' | 'rest' | 'not_scheduled' | 'pending',
    numericValue?: number,
  ) => {
    if (state === 'done') {
      return (
        <span className="flex flex-col items-center justify-center leading-none">
          <Check className="w-4 h-4 text-[#4ADE80] stroke-[2.6]" />
          {numericValue !== undefined && (
            <span className="text-[9px] text-[#4ADE80] font-semibold mt-0.5 tabular-nums">
              {numericValue >= 1000 ? `${(numericValue / 1000).toFixed(1)}k` : numericValue}
            </span>
          )}
        </span>
      );
    }
    if (state === 'rest') return <Moon className="w-3.5 h-3.5 text-[#A78BFA]" />;
    if (state === 'skipped') return <SkipForward className="w-3.5 h-3.5 text-[#FBBF24]" />;
    if (state === 'missed') return <X className="w-3.5 h-3.5 text-[#FB7185]" />;
    if (state === 'not_scheduled') return <Minus className="w-3.5 h-3.5 text-slate-600" />;
    return <span className="w-2 h-2 rounded-full bg-slate-700/70" />;
  };

  const cellBg = (state: 'done' | 'missed' | 'skipped' | 'rest' | 'not_scheduled' | 'pending', isTodayCol: boolean) => {
    const ring = isTodayCol ? 'ring-1 ring-[#22D3EE]/50' : '';
    switch (state) {
      case 'done':
        return `bg-[#4ADE80]/15 border-[#4ADE80]/35 ${ring}`;
      case 'rest':
        return `bg-[#A78BFA]/15 border-[#A78BFA]/35 ${ring}`;
      case 'skipped':
        return `bg-[#FBBF24]/15 border-[#FBBF24]/35 ${ring}`;
      case 'missed':
        return `bg-[#FB7185]/15 border-[#FB7185]/35 ${ring}`;
      case 'not_scheduled':
        return 'bg-[#080B12]/40 border-transparent opacity-50';
      default:
        return `bg-[#172033]/70 border-[rgba(148,163,184,0.12)] hover:border-[#22D3EE]/40 ${ring}`;
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#E5E7EB]">Weekly Tracker</h1>
          <p className="text-xs text-[#94A3B8]">
            {formatReadableDate(weekDates[0], 'MMM d')} – {formatReadableDate(weekDates[6], 'MMM d, yyyy')}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setManageMode((m) => !m)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              manageMode
                ? 'bg-[#A78BFA]/20 text-[#A78BFA] border-[#A78BFA]/50'
                : 'bg-[#172033] text-[#CBD5E1] border-[rgba(148,163,184,0.18)]'
            }`}
          >
            {manageMode ? 'Done editing' : 'Manage'}
          </button>
          <button
            type="button"
            onClick={() => onOpenHabitEditor(null)}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" />
            Habit
          </button>
        </div>
      </div>

      {/* Week navigation + summary bar */}
      <div className="surface-card p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedDate(addLocalDays(selectedDate, -7))}
            aria-label="Previous week"
            className="touch-target w-10 h-10 rounded-xl bg-[#172033] flex items-center justify-center text-[#CBD5E1] hover:text-white"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(today)}
            className="touch-target px-3.5 rounded-xl bg-[#172033] border border-[rgba(148,163,184,0.2)] text-xs font-semibold text-[#22D3EE]"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(addLocalDays(selectedDate, 7))}
            aria-label="Next week"
            className="touch-target w-10 h-10 rounded-xl bg-[#172033] flex items-center justify-center text-[#CBD5E1] hover:text-white"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-[11px] text-[#94A3B8]">Completion</div>
            <div className="text-sm font-bold text-[#22D3EE] tabular-nums">
              {weekSummary.completionRate}%{' '}
              <span className="text-[11px] font-medium text-[#94A3B8]">
                ({weekSummary.completed}/{weekSummary.available})
              </span>
            </div>
          </div>
          <div className="flex items-center rounded-xl bg-[#080B12] p-0.5 border border-[rgba(148,163,184,0.16)]">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`p-2 rounded-lg transition-colors ${
                viewMode === 'grid' ? 'bg-[#172033] text-[#22D3EE]' : 'text-[#94A3B8]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              aria-label="Card view"
              className={`p-2 rounded-lg transition-colors ${
                viewMode === 'cards' ? 'bg-[#172033] text-[#22D3EE]' : 'text-[#94A3B8]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[#94A3B8] px-1">
        <span className="inline-flex items-center gap-1"><Check className="w-3.5 h-3.5 text-[#4ADE80]" /> Done</span>
        <span className="inline-flex items-center gap-1"><Moon className="w-3.5 h-3.5 text-[#A78BFA]" /> Rest</span>
        <span className="inline-flex items-center gap-1"><SkipForward className="w-3.5 h-3.5 text-[#FBBF24]" /> Skipped</span>
        <span className="inline-flex items-center gap-1"><X className="w-3.5 h-3.5 text-[#FB7185]" /> Missed</span>
        <span className="inline-flex items-center gap-1"><Minus className="w-3.5 h-3.5 text-slate-600" /> Off</span>
      </div>

      {activeHabits.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid className="w-5 h-5" />}
          title="No habits to display"
          description="Add a habit or restore an archived one to populate your weekly grid."
          action={
            <button
              type="button"
              onClick={() => onOpenHabitEditor(null)}
              className="px-4 py-2 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold"
            >
              Add habit
            </button>
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto thin-scrollbar">
            <table className="w-full border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-[rgba(148,163,184,0.14)] bg-[#0B101B]/80">
                  <th className="sticky left-0 z-10 bg-[#0B101B] text-left text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] py-3 pl-4 pr-3 w-[190px]">
                    Task / Habit
                  </th>
                  {weekDates.map((d) => {
                    const isTodayCol = d === today;
                    return (
                      <th
                        key={d}
                        className={`py-2.5 px-1.5 text-center text-[11px] font-semibold ${
                          isTodayCol ? 'text-[#22D3EE]' : 'text-[#94A3B8]'
                        }`}
                      >
                        <div>{formatReadableDate(d, 'EEE')}</div>
                        <div className={`text-xs font-bold tabular-nums mt-0.5 ${isTodayCol ? 'text-[#22D3EE]' : 'text-[#E5E7EB]'}`}>
                          {formatReadableDate(d, 'd')}
                        </div>
                      </th>
                    );
                  })}
                  <th className="py-3 px-3 text-right text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8] w-[62px]">
                    Week
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[rgba(148,163,184,0.08)]">
                {activeHabits.map((habit, idx) => {
                  let doneCount = 0;
                  let availCount = 0;
                  const cells = weekDates.map((d) => {
                    const log = logIndex.get(`${habit.id}|${d}`);
                    const state = resolveHabitDayState(habit, d, log, supplements, supplementLogs);
                    if (state !== 'not_scheduled' && state !== 'rest' && state !== 'skipped') {
                      availCount += 1;
                      if (state === 'done') doneCount += 1;
                    }
                    return { d, log, state };
                  });
                  const pct = availCount > 0 ? Math.round((doneCount / availCount) * 100) : 0;

                  return (
                    <tr key={habit.id} className="hover:bg-[#172033]/35 transition-colors">
                      <td className="sticky left-0 z-10 bg-[#111827] py-2.5 pl-3 pr-2 border-r border-[rgba(148,163,184,0.08)]">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className="w-7 h-7 rounded-lg bg-[#172033] text-[#22D3EE] flex items-center justify-center shrink-0">
                            <HabitIcon name={habit.icon} className="w-3.5 h-3.5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onOpenHabitEditor(habit)}
                              className="text-xs font-medium text-[#E5E7EB] hover:text-[#22D3EE] truncate block w-full text-left"
                            >
                              {habit.name}
                            </button>
                            <div className="text-[10px] text-[#94A3B8] truncate">{habit.category}</div>
                          </div>
                          {manageMode && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => handleMove(idx, -1)}
                                disabled={idx === 0}
                                aria-label="Move up"
                                className="p-1 text-[#94A3B8] hover:text-white disabled:opacity-30"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMove(idx, 1)}
                                disabled={idx === activeHabits.length - 1}
                                aria-label="Move down"
                                className="p-1 text-[#94A3B8] hover:text-white disabled:opacity-30"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleArchive(habit)}
                                aria-label="Archive"
                                className="p-1 text-[#94A3B8] hover:text-[#FBBF24]"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(habit)}
                                aria-label="Delete"
                                className="p-1 text-[#94A3B8] hover:text-[#FB7185]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                      {cells.map(({ d, log, state }) => (
                        <td key={d} className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => openLogModal(habit.id, d)}
                            aria-label={`${habit.name} on ${d}: ${state}`}
                            className={`w-11 h-11 mx-auto rounded-xl border flex items-center justify-center transition-all active:scale-95 ${cellBg(state, d === today)}`}
                          >
                            {renderCellContent(state, log?.numericValue)}
                          </button>
                        </td>
                      ))}
                      <td className="py-2 px-3 text-right">
                        <span className="text-xs font-semibold tabular-nums text-[#CBD5E1]">{pct}%</span>
                        <div className="text-[10px] text-[#94A3B8] tabular-nums">
                          {doneCount}/{availCount}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Task-first mobile card layout */
        <div className="space-y-2.5">
          {activeHabits.map((habit, idx) => (
            <div key={habit.id} className="surface-card p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#172033] text-[#22D3EE] flex items-center justify-center shrink-0">
                    <HabitIcon name={habit.icon} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#E5E7EB] truncate">{habit.name}</div>
                    <div className="text-[11px] text-[#94A3B8]">{habit.category}</div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {manageMode && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, -1)}
                        disabled={idx === 0}
                        className="p-1.5 rounded-lg bg-[#172033] text-[#94A3B8] disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMove(idx, 1)}
                        disabled={idx === activeHabits.length - 1}
                        className="p-1.5 rounded-lg bg-[#172033] text-[#94A3B8] disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenHabitEditor(habit)}
                    aria-label={`Edit ${habit.name}`}
                    className="p-1.5 rounded-lg bg-[#172033] text-[#94A3B8] hover:text-white"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {weekDates.map((d) => {
                  const log = logIndex.get(`${habit.id}|${d}`);
                  const state = resolveHabitDayState(habit, d, log, supplements, supplementLogs);
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => openLogModal(habit.id, d)}
                      className={`min-h-[48px] rounded-xl border flex flex-col items-center justify-center gap-0.5 ${cellBg(state, d === today)}`}
                    >
                      <span className="text-[9px] text-[#94A3B8] font-medium">
                        {formatReadableDate(d, 'EEEEE')}
                      </span>
                      {renderCellContent(state, log?.numericValue)}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Archived habits drawer */}
      {archivedHabits.length > 0 && (
        <div className="surface-card p-3.5">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="w-full flex items-center justify-between text-xs font-semibold text-[#94A3B8] hover:text-white"
          >
            <span>Archived habits ({archivedHabits.length})</span>
            <span>{showArchived ? 'Hide' : 'Show'}</span>
          </button>
          {showArchived && (
            <div className="mt-3 space-y-2">
              {archivedHabits.map((h) => (
                <div key={h.id} className="flex items-center justify-between p-2.5 rounded-xl bg-[#080B12]/70">
                  <span className="text-xs text-[#CBD5E1]">{h.name}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleArchive(h)}
                      className="text-xs font-medium text-[#22D3EE] hover:underline"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(h)}
                      className="text-xs font-medium text-[#FB7185] hover:underline"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
