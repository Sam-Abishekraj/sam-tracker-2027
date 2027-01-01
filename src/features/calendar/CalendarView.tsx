import { useMemo, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Moon,
  Plus,
} from 'lucide-react';
import { MediaThumbnail } from '@/components/photos/MediaThumbnail';
import { EmptyState, StatusPill } from '@/components/shared/Feedback';
import { HabitIcon } from '@/components/shared/HabitIcon';
import {
  addLocalDays,
  formatReadableDate,
  getMonthGridDates,
  getWeekDates,
  parseLocalDate,
  toLocalDateString,
} from '@/lib/dates';
import {
  buildLogIndex,
  calculateDaySummary,
  resolveHabitDayState,
} from '@/lib/scoring';
import { useAppStore } from '@/stores/useAppStore';
import type {
  DailyLog,
  Habit,
  HabitCategory,
  ProgressImage,
  ProgressTag,
  Supplement,
  SupplementLog,
  UserProfile,
} from '@/types';

interface CalendarViewProps {
  profile: UserProfile;
  habits: Habit[];
  dailyLogs: DailyLog[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
  photos: ProgressImage[];
  onAttachPhoto: (habitId?: string, localDate?: string) => void;
  onSelectPhoto: (photo: ProgressImage) => void;
}

type CalMode = 'month' | 'week' | 'day' | 'photos';
type PhotoScope = 'day' | 'week' | 'month' | 'year';

export function CalendarView({
  profile,
  habits,
  dailyLogs,
  supplements,
  supplementLogs,
  photos,
  onAttachPhoto,
  onSelectPhoto,
}: CalendarViewProps) {
  const selectedDate = useAppStore((s) => s.selectedDate);
  const setSelectedDate = useAppStore((s) => s.setSelectedDate);
  const openLogModal = useAppStore((s) => s.openLogModal);

  const [mode, setMode] = useState<CalMode>('month');
  const [photoScope, setPhotoScope] = useState<PhotoScope>('year');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterTag, setFilterTag] = useState<string>('all');
  const [filterHabitId, setFilterHabitId] = useState<string>('all');

  const today = toLocalDateString();
  const anchor = parseLocalDate(selectedDate);
  const year = anchor.getFullYear();
  const monthIndex = anchor.getMonth();

  const logIndex = useMemo(() => buildLogIndex(dailyLogs), [dailyLogs]);
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.deletedAt && !h.isArchived).sort((a, b) => a.sortOrder - b.sortOrder),
    [habits],
  );
  const activePhotos = useMemo(() => photos.filter((p) => !p.deletedAt), [photos]);

  const photosByDate = useMemo(() => {
    const map = new Map<string, ProgressImage[]>();
    for (const p of activePhotos) {
      const list = map.get(p.localDate) ?? [];
      list.push(p);
      map.set(p.localDate, list);
    }
    return map;
  }, [activePhotos]);

  const monthGrid = useMemo(
    () => getMonthGridDates(year, monthIndex, profile.weekStartsOn),
    [year, monthIndex, profile.weekStartsOn],
  );
  const weekDates = useMemo(
    () => getWeekDates(selectedDate, profile.weekStartsOn),
    [selectedDate, profile.weekStartsOn],
  );

  const stepPeriod = (delta: -1 | 1) => {
    if (mode === 'month') {
      const next = new Date(year, monthIndex + delta, 1, 12, 0, 0);
      setSelectedDate(toLocalDateString(next));
    } else if (mode === 'week') {
      setSelectedDate(addLocalDays(selectedDate, delta * 7));
    } else {
      setSelectedDate(addLocalDays(selectedDate, delta));
    }
  };

  const dayHeaders = profile.weekStartsOn === 1
    ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const selectedDaySummary = useMemo(
    () => calculateDaySummary(selectedDate, activeHabits, logIndex, supplements, supplementLogs),
    [selectedDate, activeHabits, logIndex, supplements, supplementLogs],
  );

  const filteredPhotos = useMemo(() => {
    const monthPrefix = `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
    const yearPrefix = `${year}-`;
    return activePhotos
      .filter((p) => {
        if (filterCategory !== 'all' && p.category !== (filterCategory as HabitCategory)) return false;
        if (filterTag !== 'all' && p.tag !== (filterTag as ProgressTag)) return false;
        if (filterHabitId !== 'all' && p.habitId !== filterHabitId) return false;
        if (photoScope === 'day') return p.localDate === selectedDate;
        if (photoScope === 'week') return weekDates.includes(p.localDate);
        if (photoScope === 'month') return p.localDate.startsWith(monthPrefix);
        return p.localDate.startsWith(yearPrefix) || year === new Date().getFullYear();
      })
      .sort((a, b) => b.localDate.localeCompare(a.localDate) || b.createdAt.localeCompare(a.createdAt));
  }, [activePhotos, filterCategory, filterTag, filterHabitId, photoScope, selectedDate, weekDates, year, monthIndex]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#E5E7EB]">Calendar & Photos</h1>
          <p className="text-xs text-[#94A3B8]">
            {mode === 'month'
              ? formatReadableDate(selectedDate, 'MMMM yyyy')
              : mode === 'week'
                ? `${formatReadableDate(weekDates[0], 'MMM d')} – ${formatReadableDate(weekDates[6], 'MMM d, yyyy')}`
                : formatReadableDate(selectedDate, 'EEEE, MMM d, yyyy')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onAttachPhoto(undefined, selectedDate)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold"
        >
          <Camera className="w-4 h-4" />
          Add photo
        </button>
      </div>

      {/* Mode tabs + period nav */}
      <div className="surface-card p-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-[#080B12] p-1 rounded-xl border border-[rgba(148,163,184,0.14)]">
          {(['month', 'week', 'day', 'photos'] as CalMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors ${
                mode === m ? 'bg-[#172033] text-[#22D3EE]' : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {m === 'photos' ? 'Gallery' : m}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => stepPeriod(-1)}
            aria-label="Previous period"
            className="w-9 h-9 rounded-xl bg-[#172033] flex items-center justify-center text-[#CBD5E1]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(today)}
            className="px-3 py-2 rounded-xl bg-[#172033] text-xs font-semibold text-[#22D3EE]"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => stepPeriod(1)}
            aria-label="Next period"
            className="w-9 h-9 rounded-xl bg-[#172033] flex items-center justify-center text-[#CBD5E1]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* MONTH VIEW */}
      {mode === 'month' && (
        <div className="surface-card p-3 sm:p-4">
          <div className="grid grid-cols-7 gap-1 mb-2">
            {dayHeaders.map((h) => (
              <div key={h} className="text-center text-[11px] font-semibold text-[#94A3B8] py-1">
                {h}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {monthGrid.map((d) => {
              const inMonth = Number(d.slice(5, 7)) - 1 === monthIndex;
              const isToday = d === today;
              const isSelected = d === selectedDate;
              const summary = calculateDaySummary(d, activeHabits, logIndex, supplements, supplementLogs);
              const dayPhotoCount = photosByDate.get(d)?.length ?? 0;

              let barColor = 'bg-transparent';
              if (summary.isRestDay) barColor = 'bg-[#A78BFA]';
              else if (summary.hasAnyData) {
                barColor =
                  summary.completionRate >= 85
                    ? 'bg-[#4ADE80]'
                    : summary.completionRate >= 50
                      ? 'bg-[#22D3EE]'
                      : 'bg-[#FBBF24]';
              }

              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setSelectedDate(d);
                    setMode('day');
                  }}
                  className={`min-h-[56px] sm:min-h-[70px] rounded-xl p-1.5 flex flex-col justify-between border text-left transition-all ${
                    isSelected
                      ? 'bg-[#22D3EE]/12 border-[#22D3EE]/60'
                      : inMonth
                        ? 'bg-[#080B12]/60 border-[rgba(148,163,184,0.1)] hover:border-[rgba(148,163,184,0.3)]'
                        : 'bg-transparent border-transparent opacity-35'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        isToday
                          ? 'text-[#080B12] bg-[#22D3EE] w-5 h-5 rounded-full flex items-center justify-center'
                          : 'text-[#E5E7EB]'
                      }`}
                    >
                      {Number(d.slice(8, 10))}
                    </span>
                    {dayPhotoCount > 0 && (
                      <span className="inline-flex items-center gap-0.5 text-[9px] text-[#A78BFA] font-semibold">
                        <ImageIcon className="w-2.5 h-2.5" />
                        {dayPhotoCount}
                      </span>
                    )}
                  </div>
                  <div className="w-full space-y-1">
                    {summary.isRestDay ? (
                      <span className="inline-flex items-center gap-0.5 text-[9px] text-[#A78BFA] font-medium">
                        <Moon className="w-2.5 h-2.5" />
                        Rest
                      </span>
                    ) : summary.hasAnyData ? (
                      <span className="text-[10px] text-[#94A3B8] tabular-nums hidden sm:inline">
                        {summary.completionRate}%
                      </span>
                    ) : null}
                    <div className="h-1 w-full rounded-full bg-[#172033] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor}`}
                        style={{
                          width: summary.isRestDay
                            ? '100%'
                            : summary.hasAnyData
                              ? `${Math.max(12, summary.completionRate)}%`
                              : '0%',
                        }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#94A3B8] mt-3 pt-3 border-t border-[rgba(148,163,184,0.1)]">
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-1 rounded bg-[#4ADE80]" /> 85%+</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-1 rounded bg-[#22D3EE]" /> 50–84%</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-1 rounded bg-[#FBBF24]" /> Partial</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-1 rounded bg-[#A78BFA]" /> Rest day</span>
            <span className="inline-flex items-center gap-1"><span className="w-2.5 h-1 rounded bg-[#172033]" /> No data</span>
          </div>
        </div>
      )}

      {/* WEEK VIEW */}
      {mode === 'week' && (
        <div className="space-y-2.5">
          {weekDates.map((d) => {
            const s = calculateDaySummary(d, activeHabits, logIndex, supplements, supplementLogs);
            const dayPics = photosByDate.get(d) ?? [];
            return (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setSelectedDate(d);
                  setMode('day');
                }}
                className={`w-full surface-card p-3.5 text-left transition-all hover:border-[#22D3EE]/40 ${
                  d === today ? 'border-[#22D3EE]/50' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#E5E7EB]">
                      {formatReadableDate(d, 'EEEE, MMM d')}
                      {d === today && (
                        <span className="ml-2 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-[#22D3EE]/20 text-[#22D3EE]">
                          Today
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#94A3B8] mt-0.5 tabular-nums">
                      {s.isRestDay
                        ? 'Rest day logged'
                        : s.hasAnyData
                          ? `${s.completed}/${s.available} completed · +${s.points} pts`
                          : 'No records yet'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-[#22D3EE] tabular-nums">
                      {s.isRestDay ? 'Rest' : s.hasAnyData ? `${s.completionRate}%` : '—'}
                    </div>
                    {dayPics.length > 0 && (
                      <div className="text-[10px] text-[#A78BFA]">{dayPics.length} photo{dayPics.length > 1 ? 's' : ''}</div>
                    )}
                  </div>
                </div>
                {dayPics.length > 0 && (
                  <div className="flex gap-2 mt-2.5 overflow-x-auto">
                    {dayPics.slice(0, 5).map((p) => (
                      <div key={p.id} className="w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-[rgba(148,163,184,0.2)]">
                        <MediaThumbnail thumbnailKey={p.thumbnailKey} alt={p.caption || p.localDate} />
                      </div>
                    ))}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* DAY VIEW */}
      {mode === 'day' && (
        <div className="space-y-4">
          <div className="surface-card p-4 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs text-[#94A3B8]">Daily summary</div>
              <div className="text-lg font-bold text-[#E5E7EB] tabular-nums mt-0.5">
                {selectedDaySummary.isRestDay
                  ? 'Rest Day'
                  : selectedDaySummary.hasAnyData
                    ? `${selectedDaySummary.completed}/${selectedDaySummary.available} (${selectedDaySummary.completionRate}%)`
                    : 'No records yet'}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#94A3B8]">Consistency points</div>
              <div className="text-base font-bold text-[#4ADE80] tabular-nums">+{selectedDaySummary.points}</div>
            </div>
          </div>

          {/* Attached photos for this day */}
          <div className="surface-card p-4">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-[#E5E7EB]">
                Photos ({photosByDate.get(selectedDate)?.length ?? 0})
              </h2>
              <button
                type="button"
                onClick={() => onAttachPhoto(undefined, selectedDate)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#22D3EE]"
              >
                <Plus className="w-3.5 h-3.5" />
                Attach
              </button>
            </div>
            {(photosByDate.get(selectedDate)?.length ?? 0) === 0 ? (
              <p className="text-xs text-[#94A3B8]">No photos attached to this date.</p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {photosByDate.get(selectedDate)!.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSelectPhoto(p)}
                    className="aspect-square rounded-xl overflow-hidden border border-[rgba(148,163,184,0.2)] hover:border-[#22D3EE]"
                  >
                    <MediaThumbnail thumbnailKey={p.thumbnailKey} alt={p.caption || p.localDate} />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Timeline of habits */}
          <div className="space-y-2">
            {activeHabits.map((h) => {
              const log = logIndex.get(`${h.id}|${selectedDate}`);
              const state = resolveHabitDayState(h, selectedDate, log, supplements, supplementLogs);
              return (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => openLogModal(h.id, selectedDate)}
                  className="w-full surface-card p-3 flex items-center gap-3 text-left hover:border-[#22D3EE]/40"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#172033] text-[#22D3EE] flex items-center justify-center shrink-0">
                    <HabitIcon name={h.icon} className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-[#E5E7EB] truncate">{h.name}</div>
                    <div className="text-[11px] text-[#94A3B8] truncate">
                      {log?.numericValue !== undefined ? `${log.numericValue} ${h.unit || ''}` : ''}
                      {log?.textValue ? ` ${log.textValue}` : ''}
                      {log?.notes ? ` — ${log.notes}` : !log ? 'Tap to log entry' : ''}
                    </div>
                  </div>
                  <StatusPill status={state} compact />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* PHOTO TIMELINE GALLERY */}
      {mode === 'photos' && (
        <div className="space-y-4">
          <div className="surface-card p-3.5 space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['day', 'week', 'month', 'year'] as PhotoScope[]).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setPhotoScope(sc)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border ${
                    photoScope === sc
                      ? 'bg-[#A78BFA]/20 text-[#A78BFA] border-[#A78BFA]/50'
                      : 'bg-[#172033] text-[#94A3B8] border-transparent'
                  }`}
                >
                  {sc === 'year' ? `${year} Gallery` : sc}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                aria-label="Filter by category"
                className="min-h-[40px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.2)] text-xs text-[#E5E7EB]"
              >
                <option value="all">All categories</option>
                {['Progress', 'Nutrition', 'Training', 'Journal', 'Wellbeing'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={filterTag}
                onChange={(e) => setFilterTag(e.target.value)}
                aria-label="Filter by tag"
                className="min-h-[40px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.2)] text-xs text-[#E5E7EB]"
              >
                <option value="all">All tags</option>
                <option value="general">General</option>
                <option value="physique">Physique</option>
                <option value="meal">Meal</option>
                <option value="workout">Workout</option>
                <option value="journal">Journal</option>
              </select>
              <select
                value={filterHabitId}
                onChange={(e) => setFilterHabitId(e.target.value)}
                aria-label="Filter by habit"
                className="min-h-[40px] px-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.2)] text-xs text-[#E5E7EB]"
              >
                <option value="all">All habits</option>
                {habits.filter((h) => !h.deletedAt).map((h) => (
                  <option key={h.id} value={h.id}>{h.name}</option>
                ))}
              </select>
            </div>
          </div>

          {filteredPhotos.length === 0 ? (
            <EmptyState
              icon={<Camera className="w-5 h-5" />}
              title="No progress photos yet"
              description="Upload photos from your camera or gallery. Images stay private in IndexedDB and are organized by progress date."
              action={
                <button
                  type="button"
                  onClick={() => onAttachPhoto(undefined, selectedDate)}
                  className="px-4 py-2 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold"
                >
                  Add first photo
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {filteredPhotos.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPhoto(p)}
                  className="surface-card overflow-hidden text-left hover:border-[#22D3EE]/50 transition-all group"
                >
                  <div className="aspect-square bg-[#080B12] overflow-hidden">
                    <MediaThumbnail
                      thumbnailKey={p.thumbnailKey}
                      alt={p.caption || p.localDate}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-2.5">
                    <div className="text-xs font-semibold text-[#E5E7EB] tabular-nums">
                      {formatReadableDate(p.localDate, 'MMM d, yyyy')}
                    </div>
                    <div className="text-[11px] text-[#94A3B8] truncate mt-0.5">
                      {p.caption || p.tag}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
