import { addLocalDays, getDateRange, getWeekday, getWeekDates, toLocalDateString } from './dates';
import type {
  DailyLog,
  Habit,
  RewardTier,
  Supplement,
  SupplementLog,
  WeeklyReview,
  WeekStartDay,
} from '@/types';

/** Transparent scoring constants (no negative points for missed days). */
export const POINTS_PER_COMPLETED_HABIT = 10;
export const BONUS_FULL_PLANNED_DAY = 5;
export const BONUS_WEEKLY_REFLECTION = 10;
export const DAILY_BONUS_CAP = 10;

export function getRewardTier(completionRate: number): RewardTier {
  if (completionRate >= 95) return 'Exceptional Consistency';
  if (completionRate >= 80) return 'Strong Week';
  if (completionRate >= 60) return 'Consistent';
  if (completionRate >= 40) return 'Building Momentum';
  return 'Getting Started';
}

export function getRewardTierColor(tier: RewardTier): string {
  switch (tier) {
    case 'Exceptional Consistency':
      return '#4ADE80';
    case 'Strong Week':
      return '#22D3EE';
    case 'Consistent':
      return '#A78BFA';
    case 'Building Momentum':
      return '#FBBF24';
    default:
      return '#94A3B8';
  }
}

export function isHabitScheduledOnDate(habit: Habit, localDate: string): boolean {
  if (habit.deletedAt || habit.isArchived) return false;
  if (habit.startDate && localDate < habit.startDate) return false;
  if (habit.endDate && localDate > habit.endDate) return false;
  return habit.scheduleDays.includes(getWeekday(localDate));
}

export function isSupplementScheduledOnDate(supplement: Supplement, localDate: string): boolean {
  if (supplement.deletedAt || !supplement.enabled) return false;
  return supplement.scheduleDays.includes(getWeekday(localDate));
}

/**
 * Resolves the effective log status for a habit on a given date.
 * Rest and skipped states are preserved distinctly from missed/no-data.
 */
export function resolveHabitDayState(
  habit: Habit,
  localDate: string,
  log?: DailyLog,
  supplements: Supplement[] = [],
  supplementLogs: SupplementLog[] = [],
): 'done' | 'missed' | 'skipped' | 'rest' | 'not_scheduled' | 'pending' {
  if (log && !log.deletedAt) {
    if (log.status === 'done' || log.status === 'rest' || log.status === 'skipped' || log.status === 'missed') {
      return log.status;
    }
    if (log.status === 'not_scheduled') return 'not_scheduled';
  }

  if (habit.inputType === 'supplements_group') {
    const due = supplements.filter((s) => isSupplementScheduledOnDate(s, localDate));
    if (due.length === 0) return 'not_scheduled';
    const dayLogs = supplementLogs.filter((sl) => !sl.deletedAt && sl.localDate === localDate);
    const takenCount = due.filter((s) => dayLogs.some((l) => l.supplementId === s.id && l.status === 'taken')).length;
    const skippedCount = due.filter((s) => dayLogs.some((l) => l.supplementId === s.id && l.status === 'skipped')).length;
    if (takenCount + skippedCount === due.length) {
      return takenCount > 0 ? 'done' : 'skipped';
    }
    const missedCount = due.filter((s) => dayLogs.some((l) => l.supplementId === s.id && l.status === 'missed')).length;
    if (missedCount > 0 && takenCount === 0) return 'missed';
    return 'pending';
  }

  if (!isHabitScheduledOnDate(habit, localDate)) return 'not_scheduled';
  return 'pending';
}

export interface DaySummary {
  localDate: string;
  completed: number;
  available: number; // excludes not_scheduled, rest, and skipped
  rest: number;
  skipped: number;
  missed: number;
  pending: number;
  completionRate: number; // 0..100
  points: number;
  fullDayBonus: number;
  hasAnyData: boolean;
  isRestDay: boolean;
}

export function buildLogIndex(logs: DailyLog[]): Map<string, DailyLog> {
  const map = new Map<string, DailyLog>();
  for (const log of logs) {
    if (log.deletedAt) continue;
    map.set(`${log.habitId}|${log.localDate}`, log);
  }
  return map;
}

export function calculateDaySummary(
  localDate: string,
  habits: Habit[],
  logIndex: Map<string, DailyLog>,
  supplements: Supplement[] = [],
  supplementLogs: SupplementLog[] = [],
): DaySummary {
  const activeHabits = habits.filter((h) => !h.deletedAt && !h.isArchived);
  let completed = 0;
  let available = 0;
  let rest = 0;
  let skipped = 0;
  let missed = 0;
  let pending = 0;
  let hasAnyData = false;

  for (const habit of activeHabits) {
    const log = logIndex.get(`${habit.id}|${localDate}`);
    if (log && !log.deletedAt) hasAnyData = true;
    const state = resolveHabitDayState(habit, localDate, log, supplements, supplementLogs);
    if (state === 'not_scheduled') continue;
    if (state === 'rest') {
      rest += 1;
      continue;
    }
    if (state === 'skipped') {
      skipped += 1;
      continue;
    }
    available += 1;
    if (state === 'done') completed += 1;
    else if (state === 'missed') missed += 1;
    else pending += 1;
  }

  const daySuppLogs = supplementLogs.filter((sl) => !sl.deletedAt && sl.localDate === localDate);
  if (daySuppLogs.length > 0) hasAnyData = true;

  const completionRate = available > 0 ? Math.round((completed / available) * 100) : 0;
  const basePoints = completed * POINTS_PER_COMPLETED_HABIT;
  const rawBonus = available > 0 && completed === available ? BONUS_FULL_PLANNED_DAY : 0;
  const fullDayBonus = Math.min(rawBonus, DAILY_BONUS_CAP);
  const isRestDay = rest > 0 && completed === 0 && missed === 0 && available === 0;

  return {
    localDate,
    completed,
    available,
    rest,
    skipped,
    missed,
    pending,
    completionRate,
    points: basePoints + fullDayBonus,
    fullDayBonus,
    hasAnyData,
    isRestDay,
  };
}

export interface WeekScoreSummary {
  weekStartDate: string;
  weekEndDate: string;
  days: DaySummary[];
  completed: number;
  available: number;
  completionRate: number;
  habitPoints: number;
  fullDayBonusPoints: number;
  reflectionBonusPoints: number;
  totalPoints: number;
  tier: RewardTier;
  strongestCategory: string | null;
  focusHabit: { id: string; name: string; rate: number } | null;
  positiveSummary: string;
}

export function calculateWeekSummary(
  anchorDate: string,
  weekStartsOn: WeekStartDay,
  habits: Habit[],
  logs: DailyLog[],
  supplements: Supplement[] = [],
  supplementLogs: SupplementLog[] = [],
  weeklyReviews: WeeklyReview[] = [],
): WeekScoreSummary {
  const weekDates = getWeekDates(anchorDate, weekStartsOn);
  const logIndex = buildLogIndex(logs);
  const days = weekDates.map((d) => calculateDaySummary(d, habits, logIndex, supplements, supplementLogs));

  const completed = days.reduce((sum, d) => sum + d.completed, 0);
  const available = days.reduce((sum, d) => sum + d.available, 0);
  const habitPoints = days.reduce((sum, d) => sum + d.completed * POINTS_PER_COMPLETED_HABIT, 0);
  const fullDayBonusPoints = days.reduce((sum, d) => sum + d.fullDayBonus, 0);
  const weekStartDate = weekDates[0];
  const weekEndDate = weekDates[6];
  const review = weeklyReviews.find(
    (r) => !r.deletedAt && r.weekStartDate === weekStartDate && r.reflection.trim().length > 0,
  );
  const reflectionBonusPoints = review ? BONUS_WEEKLY_REFLECTION : 0;
  const totalPoints = habitPoints + fullDayBonusPoints + reflectionBonusPoints;
  const completionRate = available > 0 ? Math.round((completed / available) * 100) : 0;
  const tier = getRewardTier(completionRate);

  // Category consistency
  const categoryStats = new Map<string, { done: number; avail: number }>();
  const habitStats: Array<{ id: string; name: string; rate: number; avail: number }> = [];
  const activeHabits = habits.filter((h) => !h.deletedAt && !h.isArchived);

  for (const h of activeHabits) {
    let done = 0;
    let avail = 0;
    for (const d of weekDates) {
      const state = resolveHabitDayState(h, d, logIndex.get(`${h.id}|${d}`), supplements, supplementLogs);
      if (state === 'not_scheduled' || state === 'rest' || state === 'skipped') continue;
      avail += 1;
      if (state === 'done') done += 1;
    }
    if (avail > 0) {
      const rate = Math.round((done / avail) * 100);
      habitStats.push({ id: h.id, name: h.name, rate, avail });
      const prev = categoryStats.get(h.category) ?? { done: 0, avail: 0 };
      categoryStats.set(h.category, { done: prev.done + done, avail: prev.avail + avail });
    }
  }

  let strongestCategory: string | null = null;
  let bestCatRate = -1;
  for (const [cat, st] of categoryStats.entries()) {
    const r = st.avail > 0 ? st.done / st.avail : 0;
    if (st.done > 0 && r > bestCatRate) {
      bestCatRate = r;
      strongestCategory = cat;
    }
  }

  const focusCandidate = [...habitStats]
    .filter((h) => h.rate < 100)
    .sort((a, b) => a.rate - b.rate)[0];
  const focusHabit = focusCandidate ? { id: focusCandidate.id, name: focusCandidate.name, rate: focusCandidate.rate } : null;

  let positiveSummary = 'Log a few check-ins to unlock your weekly rhythm summary.';
  if (completed > 0) {
    if (completionRate >= 95) {
      positiveSummary = `Remarkable follow-through: ${completed} of ${available} planned check-ins completed while keeping rest intentional.`;
    } else if (completionRate >= 80) {
      positiveSummary = `Strong week with steady rhythm — ${completed} check-ins logged across your planned routine.`;
    } else if (completionRate >= 60) {
      positiveSummary = `Consistent progress. Every completed day built momentum — ${completed} wins recorded.`;
    } else if (completionRate >= 40) {
      positiveSummary = `Momentum is building with ${completed} check-ins done. Keep the baseline simple and repeatable.`;
    } else {
      positiveSummary = `You showed up for ${completed} check-ins. Small steady wins beat perfection every time.`;
    }
  }

  return {
    weekStartDate,
    weekEndDate,
    days,
    completed,
    available,
    completionRate,
    habitPoints,
    fullDayBonusPoints,
    reflectionBonusPoints,
    totalPoints,
    tier,
    strongestCategory,
    focusHabit,
    positiveSummary,
  };
}

export interface StreakResult {
  currentStreak: number;
  longestStreak: number;
}

/**
 * Calculates fair streaks where rest days and non-scheduled days do not break momentum.
 * A day counts as "maintained" if >= 50% of scheduled habits are done (or it's a planned rest day).
 */
export function calculateConsistencyStreaks(
  habits: Habit[],
  logs: DailyLog[],
  supplements: Supplement[] = [],
  supplementLogs: SupplementLog[] = [],
  today: string = toLocalDateString(),
  thresholdRate = 50,
): StreakResult {
  const activeHabits = habits.filter((h) => !h.deletedAt && !h.isArchived);
  if (activeHabits.length === 0) return { currentStreak: 0, longestStreak: 0 };

  const logIndex = buildLogIndex(logs);
  // Look back up to 400 days or earliest log date
  let earliest = addLocalDays(today, -365);
  for (const log of logs) {
    if (!log.deletedAt && log.localDate < earliest) earliest = log.localDate;
  }

  const dates: string[] = [];
  let cursor = earliest;
  while (cursor <= today) {
    dates.push(cursor);
    cursor = addLocalDays(cursor, 1);
  }

  let longest = 0;
  let running = 0;
  const maintainedFlags: Array<{ date: string; state: 'hit' | 'rest' | 'miss' | 'empty' }> = [];

  for (const d of dates) {
    const summary = calculateDaySummary(d, activeHabits, logIndex, supplements, supplementLogs);
    if (!summary.hasAnyData) {
      maintainedFlags.push({ date: d, state: summary.isRestDay ? 'rest' : 'empty' });
      running = 0;
      continue;
    }
    if (summary.isRestDay || summary.available === 0) {
      maintainedFlags.push({ date: d, state: 'rest' });
      // Rest days pause rather than break or inflate
      continue;
    }
    if (summary.completionRate >= thresholdRate) {
      maintainedFlags.push({ date: d, state: 'hit' });
      running += 1;
      if (running > longest) longest = running;
    } else {
      maintainedFlags.push({ date: d, state: 'miss' });
      running = 0;
    }
  }

  // Current streak counting backwards from today (allow today to be still in progress if no miss logged)
  let current = 0;
  for (let i = maintainedFlags.length - 1; i >= 0; i--) {
    const item = maintainedFlags[i];
    if (item.state === 'hit') {
      current += 1;
    } else if (item.state === 'rest') {
      continue;
    } else if (i === maintainedFlags.length - 1 && item.state === 'empty') {
      // Today hasn't started yet; don't break yesterday's streak
      continue;
    } else {
      break;
    }
  }

  return { currentStreak: current, longestStreak: longest };
}

export interface ObsessionScoreResult {
  score: number; // 0..100
  label: string;
  sevenDayRate: number;
  twentyEightDayRate: number;
  reflectionScore: number;
  followThroughScore: number;
}

/**
 * Computes the playful "Obsession Score" framed as healthy Momentum:
 * - 50% scheduled-habit consistency over last 7 days
 * - 25% consistency over last 28 days
 * - 15% weekly reflection/journal participation
 * - 10% planned routine follow-through (days with at least one logged check-in)
 * Rest days and unscheduled days never penalize the score.
 */
export function calculateObsessionScore(
  habits: Habit[],
  logs: DailyLog[],
  supplements: Supplement[] = [],
  supplementLogs: SupplementLog[] = [],
  weeklyReviews: WeeklyReview[] = [],
  today: string = toLocalDateString(),
): ObsessionScoreResult {
  const logIndex = buildLogIndex(logs);
  const last7 = getDateRange(today, 7).map((d) =>
    calculateDaySummary(d, habits, logIndex, supplements, supplementLogs),
  );
  const last28 = getDateRange(today, 28).map((d) =>
    calculateDaySummary(d, habits, logIndex, supplements, supplementLogs),
  );

  const avail7 = last7.reduce((s, d) => s + d.available, 0);
  const done7 = last7.reduce((s, d) => s + d.completed, 0);
  const sevenDayRate = avail7 > 0 ? Math.round((done7 / avail7) * 100) : 0;

  const avail28 = last28.reduce((s, d) => s + d.available, 0);
  const done28 = last28.reduce((s, d) => s + d.completed, 0);
  const twentyEightDayRate = avail28 > 0 ? Math.round((done28 / avail28) * 100) : 0;

  const journalHabitIds = new Set(
    habits.filter((h) => !h.deletedAt && h.category === 'Journal').map((h) => h.id),
  );
  const journalDaysLast28 = new Set(
    logs
      .filter(
        (l) =>
          !l.deletedAt &&
          journalHabitIds.has(l.habitId) &&
          l.localDate >= addLocalDays(today, -27) &&
          l.localDate <= today &&
          (l.status === 'done' || (l.notes && l.notes.trim().length > 0) || (l.textValue && l.textValue.trim().length > 0)),
      )
      .map((l) => l.localDate),
  ).size;

  const recentReviews = weeklyReviews.filter(
    (r) => !r.deletedAt && r.reflection.trim().length > 0 && r.weekStartDate >= addLocalDays(today, -28),
  ).length;
  const reflectionScore = Math.min(100, Math.round(recentReviews * 25 + journalDaysLast28 * 15));

  const plannedDays7 = last7.filter((d) => d.available > 0);
  const activeDays7 = plannedDays7.filter((d) => d.completed > 0 || d.isRestDay).length;
  const followThroughScore = plannedDays7.length > 0 ? Math.round((activeDays7 / plannedDays7.length) * 100) : 0;

  const score = Math.round(
    sevenDayRate * 0.5 + twentyEightDayRate * 0.25 + reflectionScore * 0.15 + followThroughScore * 0.1,
  );

  let label = 'Warming Up';
  if (score >= 85) label = 'Locked-In Rhythm';
  else if (score >= 70) label = 'Strong Momentum';
  else if (score >= 50) label = 'Steady Groove';
  else if (score >= 25) label = 'Building Momentum';

  return {
    score: Math.max(0, Math.min(100, score)),
    label,
    sevenDayRate,
    twentyEightDayRate,
    reflectionScore,
    followThroughScore,
  };
}
