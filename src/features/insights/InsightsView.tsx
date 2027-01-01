import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Award, Flame, Info, Pill, Sparkles, TrendingUp } from 'lucide-react';
import { YearHeatmap } from '@/components/charts/YearHeatmap';
import { EmptyState } from '@/components/shared/Feedback';
import { ProgressRing } from '@/components/shared/ProgressRing';
import { MediaThumbnail } from '@/components/photos/MediaThumbnail';
import { saveWeeklyReview } from '@/db/actions';
import { addLocalDays, formatReadableDate, getDateRange, toLocalDateString } from '@/lib/dates';
import {
  buildLogIndex,
  calculateConsistencyStreaks,
  calculateDaySummary,
  calculateObsessionScore,
  calculateWeekSummary,
  getRewardTierColor,
  isSupplementScheduledOnDate,
  resolveHabitDayState,
} from '@/lib/scoring';
import { useAppStore } from '@/stores/useAppStore';
import type {
  DailyLog,
  Habit,
  ProgressImage,
  Supplement,
  SupplementLog,
  UserProfile,
  WeeklyReview,
} from '@/types';

interface InsightsViewProps {
  profile: UserProfile;
  habits: Habit[];
  dailyLogs: DailyLog[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
  photos: ProgressImage[];
  weeklyReviews: WeeklyReview[];
  onSelectPhoto: (photo: ProgressImage) => void;
}

const TOOLTIP_STYLE = {
  backgroundColor: '#172033',
  border: '1px solid rgba(148,163,184,0.28)',
  borderRadius: '12px',
  fontSize: '12px',
  color: '#E5E7EB',
};

export function InsightsView({
  profile,
  habits,
  dailyLogs,
  supplements,
  supplementLogs,
  photos,
  weeklyReviews,
  onSelectPhoto,
}: InsightsViewProps) {
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const setSelectedDate = useAppStore((s) => s.setSelectedDate);
  const pushToast = useAppStore((s) => s.pushToast);

  const [rangeDays, setRangeDays] = useState<14 | 28>(14);
  const today = toLocalDateString();
  const activeHabits = useMemo(
    () => habits.filter((h) => !h.deletedAt && !h.isArchived).sort((a, b) => a.sortOrder - b.sortOrder),
    [habits],
  );
  const logIndex = useMemo(() => buildLogIndex(dailyLogs), [dailyLogs]);

  const dateWindow = useMemo(() => getDateRange(today, rangeDays), [today, rangeDays]);

  const completionSeries = useMemo(
    () =>
      dateWindow.map((d) => {
        const s = calculateDaySummary(d, activeHabits, logIndex, supplements, supplementLogs);
        return {
          date: formatReadableDate(d, 'MMM d'),
          rate: s.hasAnyData ? s.completionRate : 0,
          completed: s.completed,
          available: s.available,
          hasData: s.hasAnyData,
        };
      }),
    [dateWindow, activeHabits, logIndex, supplements, supplementLogs],
  );

  const metricSeries = useMemo(() => {
    const getVal = (habitId: string, d: string) => {
      const log = logIndex.get(`${habitId}|${d}`);
      return log && !log.deletedAt && log.numericValue !== undefined ? log.numericValue : null;
    };
    return dateWindow.map((d) => ({
      date: formatReadableDate(d, 'MMM d'),
      sleep: getVal('habit_sleep', d),
      steps: getVal('habit_steps', d),
      water: getVal('habit_water', d),
      mood: getVal('habit_mood', d),
      hunger: getVal('habit_hunger', d),
      cardio: getVal('habit_cardio', d),
    }));
  }, [dateWindow, logIndex]);

  const hasAnyLogs = dailyLogs.some((l) => !l.deletedAt) || supplementLogs.some((l) => !l.deletedAt);
  const hasSleepData = metricSeries.some((m) => m.sleep !== null);
  const hasActivityData = metricSeries.some((m) => m.steps !== null || m.water !== null);
  const hasWellbeingData = metricSeries.some((m) => m.mood !== null || m.hunger !== null);

  const habitConsistency = useMemo(() => {
    const last28 = getDateRange(today, 28);
    return activeHabits.map((h) => {
      let done = 0;
      let avail = 0;
      for (const d of last28) {
        const state = resolveHabitDayState(h, d, logIndex.get(`${h.id}|${d}`), supplements, supplementLogs);
        if (state === 'not_scheduled' || state === 'rest' || state === 'skipped') continue;
        avail += 1;
        if (state === 'done') done += 1;
      }
      return {
        id: h.id,
        name: h.name,
        category: h.category,
        done,
        avail,
        rate: avail > 0 ? Math.round((done / avail) * 100) : 0,
      };
    });
  }, [activeHabits, logIndex, supplements, supplementLogs, today]);

  const trainingAndProtein = useMemo(() => {
    const last28 = getDateRange(today, 28);
    let workouts = 0;
    let restDays = 0;
    let cardioDays = 0;
    let proteinDone = 0;
    let proteinAvail = 0;
    for (const d of last28) {
      const wl = logIndex.get(`habit_workout|${d}`);
      if (wl?.status === 'done') workouts += 1;
      if (wl?.status === 'rest') restDays += 1;
      const cl = logIndex.get(`habit_cardio|${d}`);
      if (cl?.status === 'done') cardioDays += 1;
      const pl = logIndex.get(`habit_protein|${d}`);
      if (pl && pl.status !== 'skipped' && pl.status !== 'rest' && pl.status !== 'not_scheduled') {
        proteinAvail += 1;
        if (pl.status === 'done') proteinDone += 1;
      }
    }
    return {
      workouts,
      restDays,
      cardioDays,
      proteinRate: proteinAvail > 0 ? Math.round((proteinDone / proteinAvail) * 100) : null,
    };
  }, [logIndex, today]);

  const supplementAdherence = useMemo(() => {
    const last28 = getDateRange(today, 28);
    return supplements
      .filter((s) => !s.deletedAt)
      .map((s) => {
        let scheduled = 0;
        let taken = 0;
        let skipped = 0;
        for (const d of last28) {
          if (!isSupplementScheduledOnDate(s, d)) continue;
          scheduled += 1;
          const sl = supplementLogs.find(
            (l) => !l.deletedAt && l.supplementId === s.id && l.localDate === d,
          );
          if (sl?.status === 'taken') taken += 1;
          if (sl?.status === 'skipped') skipped += 1;
        }
        const denom = Math.max(0, scheduled - skipped);
        return {
          id: s.id,
          name: s.name,
          taken,
          skipped,
          scheduled,
          rate: denom > 0 ? Math.round((taken / denom) * 100) : 0,
        };
      });
  }, [supplements, supplementLogs, today]);

  const streaks = useMemo(
    () => calculateConsistencyStreaks(activeHabits, dailyLogs, supplements, supplementLogs, today),
    [activeHabits, dailyLogs, supplements, supplementLogs, today],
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

  const monthlyRate = useMemo(() => {
    const last28 = getDateRange(today, 28).map((d) =>
      calculateDaySummary(d, activeHabits, logIndex, supplements, supplementLogs),
    );
    const done = last28.reduce((s, d) => s + d.completed, 0);
    const avail = last28.reduce((s, d) => s + d.available, 0);
    return avail > 0 ? Math.round((done / avail) * 100) : 0;
  }, [today, activeHabits, logIndex, supplements, supplementLogs]);

  const momentum = useMemo(
    () => calculateObsessionScore(activeHabits, dailyLogs, supplements, supplementLogs, weeklyReviews, today),
    [activeHabits, dailyLogs, supplements, supplementLogs, weeklyReviews, today],
  );

  const existingReview = weeklyReviews.find(
    (r) => !r.deletedAt && r.weekStartDate === weekSummary.weekStartDate,
  );
  const [reflection, setReflection] = useState(existingReview?.reflection ?? '');
  const [savingReview, setSavingReview] = useState(false);

  const handleSaveReflection = async () => {
    setSavingReview(true);
    try {
      await saveWeeklyReview({
        weekStartDate: weekSummary.weekStartDate,
        completionRate: weekSummary.completionRate,
        completedCount: weekSummary.completed,
        availableCount: weekSummary.available,
        points: weekSummary.totalPoints,
        rewardTier: weekSummary.tier,
        strongestArea: weekSummary.strongestCategory ?? undefined,
        focusHabitId: weekSummary.focusHabit?.id,
        reflection: reflection.trim(),
      });
      pushToast({
        message: reflection.trim() ? 'Weekly reflection saved (+10 pts bonus).' : 'Weekly review updated.',
        tone: 'success',
      });
    } finally {
      setSavingReview(false);
    }
  };

  const recentPhotos = useMemo(
    () => photos.filter((p) => !p.deletedAt).sort((a, b) => b.localDate.localeCompare(a.localDate)).slice(0, 6),
    [photos],
  );

  const tierColor = getRewardTierColor(weekSummary.tier);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#E5E7EB]">Insights & Rewards</h1>
          <p className="text-xs text-[#94A3B8]">
            100% real calculations from your saved IndexedDB records.
          </p>
        </div>
        <div className="flex items-center gap-1 bg-[#080B12] p-1 rounded-xl border border-[rgba(148,163,184,0.16)]">
          {([14, 28] as const).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setRangeDays(days)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                rangeDays === days ? 'bg-[#172033] text-[#22D3EE]' : 'text-[#94A3B8]'
              }`}
            >
              {days}d
            </button>
          ))}
        </div>
      </header>

      {/* Top KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-card p-4">
          <div className="text-[11px] text-[#94A3B8]">This Week</div>
          <div className="text-2xl font-bold text-[#22D3EE] tabular-nums mt-1">{weekSummary.completionRate}%</div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5 tabular-nums">
            {weekSummary.completed}/{weekSummary.available} planned
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="text-[11px] text-[#94A3B8]">Last 28 Days</div>
          <div className="text-2xl font-bold text-[#E5E7EB] tabular-nums mt-1">{monthlyRate}%</div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">Rolling consistency</div>
        </div>
        <div className="surface-card p-4">
          <div className="text-[11px] text-[#94A3B8] inline-flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[#4ADE80]" />
            Current Streak
          </div>
          <div className="text-2xl font-bold text-[#4ADE80] tabular-nums mt-1">{streaks.currentStreak}d</div>
          <div className="text-[11px] text-[#94A3B8] mt-0.5">Best: {streaks.longestStreak}d (rest-fair)</div>
        </div>
        <div className="surface-card p-4">
          <div className="text-[11px] text-[#94A3B8] inline-flex items-center gap-1">
            <Award className="w-3.5 h-3.5 text-[#A78BFA]" />
            Week Points
          </div>
          <div className="text-2xl font-bold text-[#A78BFA] tabular-nums mt-1">{weekSummary.totalPoints}</div>
          <div className="text-[11px] font-medium mt-0.5" style={{ color: tierColor }}>
            {weekSummary.tier}
          </div>
        </div>
      </div>

      {/* Optional Obsession Score (Momentum) */}
      {profile.preferences.showObsessionScore && (
        <section className="surface-card glow-violet p-5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5">
            <ProgressRing
              value={momentum.score}
              size={104}
              strokeWidth={9}
              id="momentum-grad"
              label={String(momentum.score)}
              sublabel="/ 100"
            />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-[#E5E7EB]">Obsession Score · Momentum</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#A78BFA]/20 text-[#A78BFA]">
                  {momentum.label}
                </span>
              </div>
              <p className="text-xs text-[#94A3B8] mt-1 leading-relaxed">
                A playful measure of healthy engagement—never rewards overtraining, missed sleep, or skipped meals.
                Rest days never lower this score. You can hide this card in Settings.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
                <div className="rounded-xl bg-[#080B12]/70 p-2 border border-[rgba(148,163,184,0.1)]">
                  <div className="text-[10px] text-[#94A3B8]">7-day (50%)</div>
                  <div className="text-sm font-bold text-[#22D3EE] tabular-nums">{momentum.sevenDayRate}%</div>
                </div>
                <div className="rounded-xl bg-[#080B12]/70 p-2 border border-[rgba(148,163,184,0.1)]">
                  <div className="text-[10px] text-[#94A3B8]">28-day (25%)</div>
                  <div className="text-sm font-bold text-[#A78BFA] tabular-nums">{momentum.twentyEightDayRate}%</div>
                </div>
                <div className="rounded-xl bg-[#080B12]/70 p-2 border border-[rgba(148,163,184,0.1)]">
                  <div className="text-[10px] text-[#94A3B8]">Reflection (15%)</div>
                  <div className="text-sm font-bold text-[#4ADE80] tabular-nums">{momentum.reflectionScore}%</div>
                </div>
                <div className="rounded-xl bg-[#080B12]/70 p-2 border border-[rgba(148,163,184,0.1)]">
                  <div className="text-[10px] text-[#94A3B8]">Follow-through (10%)</div>
                  <div className="text-sm font-bold text-[#FBBF24] tabular-nums">{momentum.followThroughScore}%</div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* 2027 Year Heatmap */}
      <YearHeatmap
        year={new Date().getFullYear() >= 2027 ? new Date().getFullYear() : 2027}
        habits={activeHabits}
        logs={dailyLogs}
        supplements={supplements}
        supplementLogs={supplementLogs}
        onSelectDate={(d) => {
          setSelectedDate(d);
          setActiveTab('calendar');
        }}
      />

      {/* Weekly Review & Transparent Point Breakdown */}
      <section className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[#E5E7EB] flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#22D3EE]" />
              Weekly Review ({formatReadableDate(weekSummary.weekStartDate, 'MMM d')} –{' '}
              {formatReadableDate(weekSummary.weekEndDate, 'MMM d')})
            </h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">{weekSummary.positiveSummary}</p>
          </div>
          <span
            className="px-3 py-1 rounded-full text-xs font-semibold border"
            style={{ color: tierColor, borderColor: `${tierColor}55`, backgroundColor: `${tierColor}18` }}
          >
            {weekSummary.tier}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)]">
            <div className="text-[#94A3B8]">Points breakdown</div>
            <div className="text-[#E5E7EB] mt-1 tabular-nums">
              +{weekSummary.habitPoints} habits · +{weekSummary.fullDayBonusPoints} full-day · +
              {weekSummary.reflectionBonusPoints} reflection
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)]">
            <div className="text-[#94A3B8]">Strongest area</div>
            <div className="text-[#4ADE80] font-semibold mt-1">
              {weekSummary.strongestCategory || 'Not enough data yet'}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)]">
            <div className="text-[#94A3B8]">Focus opportunity</div>
            <div className="text-[#FBBF24] font-semibold mt-1 truncate">
              {weekSummary.focusHabit
                ? `${weekSummary.focusHabit.name} (${weekSummary.focusHabit.rate}%)`
                : 'Keep going steady'}
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="weekly-reflection" className="block text-xs font-medium text-[#94A3B8] mb-1.5">
            Reflection prompt: What worked well this week, and what single adjustment keeps next week sustainable?
          </label>
          <textarea
            id="weekly-reflection"
            rows={3}
            value={reflection}
            onChange={(e) => setReflection(e.target.value)}
            placeholder="Write a short reflection to earn +10 bonus consistency points…"
            className="w-full p-3 rounded-xl bg-[#080B12] border border-[rgba(148,163,184,0.22)] text-sm text-[#E5E7EB]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 mt-2.5">
            <span className="text-[11px] text-[#94A3B8] inline-flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              No negative points for missed days.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedDate(addLocalDays(weekSummary.weekEndDate, 1));
                  setActiveTab('tracker');
                }}
                className="px-3 py-2 rounded-xl bg-[#172033] text-xs font-medium text-[#CBD5E1]"
              >
                Begin next week
              </button>
              <button
                type="button"
                disabled={savingReview}
                onClick={handleSaveReflection}
                className="px-4 py-2 rounded-xl bg-[#22D3EE] text-[#080B12] text-xs font-semibold"
              >
                {savingReview ? 'Saving…' : 'Save review'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Real-data charts */}
      {!hasAnyLogs ? (
        <EmptyState
          icon={<TrendingUp className="w-5 h-5" />}
          title="No trend data yet"
          description="Charts stay honest and empty until you log check-ins on Today or Tracker. Never fabricated sample data."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Daily Completion Trend */}
          <div className="surface-card p-4">
            <h3 className="text-sm font-semibold text-[#E5E7EB]">Daily Completion Trend</h3>
            <p className="text-[11px] text-[#94A3B8] mb-3">Percentage of scheduled habits completed each day.</p>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={completionSeries}>
                  <defs>
                    <linearGradient id="compFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22D3EE" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#22D3EE" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                  <XAxis dataKey="date" tick={{ fill: '#94A3B8', fontSize: 10 }} interval="preserveStartEnd" />
                  <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 10 }} width={30} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Area type="monotone" dataKey="rate" name="Completion %" stroke="#22D3EE" strokeWidth={2} fill="url(#compFill)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Sleep trend */}
          <div className="surface-card p-4">
            <h3 className="text-sm font-semibold text-[#E5E7EB]">Sleep Duration Trend</h3>
            <p className="text-[11px] text-[#94A3B8] mb-3">Logged sleep hours per day.</p>
            {hasSleepData ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={metricSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="date" tick={{ fill: '#94A3B8', fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis domain={[0, 12]} tick={{ fill: '#94A3B8', fontSize: 10 }} width={28} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Line type="monotone" dataKey="sleep" name="Hours" stroke="#A78BFA" strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex items-center justify-center text-xs text-[#94A3B8]">
                Log Sleep (hours) to see your trend.
              </div>
            )}
          </div>

          {/* Steps & Water */}
          <div className="surface-card p-4">
            <h3 className="text-sm font-semibold text-[#E5E7EB]">Steps & Hydration</h3>
            <p className="text-[11px] text-[#94A3B8] mb-3">Daily steps count and water intake (litres).</p>
            {hasActivityData ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={metricSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="date" tick={{ fill: '#94A3B8', fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis yAxisId="left" tick={{ fill: '#94A3B8', fontSize: 10 }} width={36} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fill: '#94A3B8', fontSize: 10 }} width={26} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar yAxisId="left" dataKey="steps" name="Steps" fill="#22D3EE" radius={[4, 4, 0, 0]} />
                    <Line yAxisId="right" type="monotone" dataKey="water" name="Water (L)" stroke="#4ADE80" strokeWidth={2} connectNulls />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex items-center justify-center text-xs text-[#94A3B8]">
                Log Steps or Water intake to view trends.
              </div>
            )}
          </div>

          {/* Mood & Hunger */}
          <div className="surface-card p-4">
            <h3 className="text-sm font-semibold text-[#E5E7EB]">Energy / Mood & Hunger (1–10)</h3>
            <p className="text-[11px] text-[#94A3B8] mb-3">Check-in ratings recorded over the selected window.</p>
            {hasWellbeingData ? (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={metricSeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.1)" />
                    <XAxis dataKey="date" tick={{ fill: '#94A3B8', fontSize: 10 }} interval="preserveStartEnd" />
                    <YAxis domain={[1, 10]} tick={{ fill: '#94A3B8', fontSize: 10 }} width={24} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Line type="monotone" dataKey="mood" name="Energy/Mood" stroke="#4ADE80" strokeWidth={2} connectNulls />
                    <Line type="monotone" dataKey="hunger" name="Hunger" stroke="#FBBF24" strokeWidth={2} connectNulls />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-56 flex items-center justify-center text-xs text-[#94A3B8]">
                Log Energy/Mood or Hunger check-ins to display this chart.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Training / Protein summary + Supplements adherence */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="surface-card p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#E5E7EB]">Training & Nutrition (28 days)</h3>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)]">
              <div className="text-[11px] text-[#94A3B8]">Workouts</div>
              <div className="text-xl font-bold text-[#4ADE80] tabular-nums">{trainingAndProtein.workouts}</div>
              <div className="text-[10px] text-[#94A3B8]">{trainingAndProtein.restDays} planned rest</div>
            </div>
            <div className="p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)]">
              <div className="text-[11px] text-[#94A3B8]">Cardio sessions</div>
              <div className="text-xl font-bold text-[#22D3EE] tabular-nums">{trainingAndProtein.cardioDays}</div>
              <div className="text-[10px] text-[#94A3B8]">Logged days</div>
            </div>
            <div className="col-span-2 p-3 rounded-xl bg-[#080B12]/70 border border-[rgba(148,163,184,0.12)] flex items-center justify-between">
              <div>
                <div className="text-[11px] text-[#94A3B8]">Protein goal completion</div>
                <div className="text-xs text-[#94A3B8]/80">Excludes skipped / not tracked days</div>
              </div>
              <div className="text-xl font-bold text-[#A78BFA] tabular-nums">
                {trainingAndProtein.proteinRate !== null ? `${trainingAndProtein.proteinRate}%` : '—'}
              </div>
            </div>
          </div>
        </div>

        <div className="surface-card p-4 space-y-3">
          <h3 className="text-sm font-semibold text-[#E5E7EB] flex items-center gap-2">
            <Pill className="w-4 h-4 text-[#A78BFA]" />
            Supplement Adherence (28 days)
          </h3>
          {supplementAdherence.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">No supplements configured.</p>
          ) : (
            <div className="space-y-2.5">
              {supplementAdherence.map((s) => (
                <div key={s.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#E5E7EB] font-medium">{s.name}</span>
                    <span className="text-[#94A3B8] tabular-nums">
                      {s.taken} taken · {s.skipped} skipped · {s.rate}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[#172033] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#22D3EE] to-[#A78BFA]"
                      style={{ width: `${s.rate}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Habit-by-habit consistency */}
      <div className="surface-card p-4 space-y-3">
        <h3 className="text-sm font-semibold text-[#E5E7EB]">Habit-by-Habit Consistency (28 days)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {habitConsistency.map((h) => (
            <div key={h.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="text-[#E5E7EB] truncate">{h.name}</span>
                <span className="text-[#94A3B8] tabular-nums shrink-0">
                  {h.done}/{h.avail} ({h.rate}%)
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-[#172033] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${h.rate}%`,
                    backgroundColor: h.rate >= 80 ? '#4ADE80' : h.rate >= 50 ? '#22D3EE' : '#A78BFA',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Recent progress photo timeline */}
      {recentPhotos.length > 0 && (
        <div className="surface-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#E5E7EB]">Recent Progress Photos</h3>
            <button
              type="button"
              onClick={() => setActiveTab('calendar')}
              className="text-xs font-semibold text-[#22D3EE] hover:underline"
            >
              Open gallery
            </button>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {recentPhotos.map((p) => (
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
        </div>
      )}
    </div>
  );
}
