import { describe, expect, it } from 'vitest';
import {
  buildLogIndex,
  calculateConsistencyStreaks,
  calculateDaySummary,
  calculateObsessionScore,
  calculateWeekSummary,
  getRewardTier,
  resolveHabitDayState,
} from '@/lib/scoring';
import type { DailyLog, Habit, Supplement, SupplementLog, WeeklyReview } from '@/types';

const nowIso = '2027-01-04T12:00:00.000Z';

function makeHabit(id: string, name: string, category: Habit['category'] = 'Wellbeing', scheduleDays = [0, 1, 2, 3, 4, 5, 6]): Habit {
  return {
    id,
    userId: 'u',
    name,
    category,
    icon: 'CheckCircle2',
    inputType: 'binary',
    scheduleDays,
    isMeasured: false,
    allowPhoto: false,
    startDate: '2027-01-01',
    sortOrder: 1,
    isArchived: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    revision: 1,
  };
}

function makeLog(habitId: string, localDate: string, status: DailyLog['status']): DailyLog {
  return {
    id: `l_${habitId}_${localDate}`,
    userId: 'u',
    habitId,
    localDate,
    status,
    createdAt: nowIso,
    updatedAt: nowIso,
    revision: 1,
  };
}

describe('scoring & reward calculations', () => {
  it('assigns exact reward tiers', () => {
    expect(getRewardTier(0)).toBe('Getting Started');
    expect(getRewardTier(39)).toBe('Getting Started');
    expect(getRewardTier(40)).toBe('Building Momentum');
    expect(getRewardTier(60)).toBe('Consistent');
    expect(getRewardTier(80)).toBe('Strong Week');
    expect(getRewardTier(95)).toBe('Exceptional Consistency');
    expect(getRewardTier(100)).toBe('Exceptional Consistency');
  });

  it('keeps rest, skipped, missed, and not_scheduled states distinct and fair', () => {
    const workout = makeHabit('workout', 'Workout', 'Training', [1, 2, 3, 4, 5]);
    const sleep = makeHabit('sleep', 'Sleep', 'Recovery');

    expect(resolveHabitDayState(workout, '2027-01-03')).toBe('not_scheduled'); // Sunday
    expect(resolveHabitDayState(workout, '2027-01-04', makeLog('workout', '2027-01-04', 'rest'))).toBe('rest');
    expect(resolveHabitDayState(workout, '2027-01-04', makeLog('workout', '2027-01-04', 'skipped'))).toBe('skipped');
    expect(resolveHabitDayState(workout, '2027-01-04', makeLog('workout', '2027-01-04', 'missed'))).toBe('missed');

    const logs = [
      makeLog('workout', '2027-01-04', 'rest'),
      makeLog('sleep', '2027-01-04', 'done'),
    ];
    const summary = calculateDaySummary('2027-01-04', [workout, sleep], buildLogIndex(logs));
    // Rest day excludes workout from denominator => 1/1 = 100% + full-day bonus 5 = 15 pts
    expect(summary.completed).toBe(1);
    expect(summary.available).toBe(1);
    expect(summary.rest).toBe(1);
    expect(summary.completionRate).toBe(100);
    expect(summary.points).toBe(15);
  });

  it('calculates weekly summary and reflection bonus transparently', () => {
    const h = makeHabit('h1', 'Walk', 'Activity');
    const logs = [
      makeLog('h1', '2027-01-04', 'done'),
      makeLog('h1', '2027-01-05', 'done'),
      makeLog('h1', '2027-01-06', 'done'),
      makeLog('h1', '2027-01-07', 'done'),
    ];
    const review: WeeklyReview = {
      id: 'wr1',
      userId: 'u',
      weekStartDate: '2027-01-04',
      completionRate: 57,
      completedCount: 4,
      availableCount: 7,
      points: 70,
      rewardTier: 'Building Momentum',
      reflection: 'Kept walks steady all midweek.',
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
    };

    const week = calculateWeekSummary('2027-01-04', 1, [h], logs, [], [], [review]);
    expect(week.completed).toBe(4);
    expect(week.available).toBe(7);
    expect(week.habitPoints).toBe(40);
    expect(week.fullDayBonusPoints).toBe(20); // 4 full planned days * 5
    expect(week.reflectionBonusPoints).toBe(10);
    expect(week.totalPoints).toBe(70);
  });

  it('does not break streaks on planned rest days', () => {
    const h = makeHabit('h1', 'Workout', 'Training');
    const logs = [
      makeLog('h1', '2027-01-01', 'done'),
      makeLog('h1', '2027-01-02', 'rest'),
      makeLog('h1', '2027-01-03', 'done'),
    ];
    const streaks = calculateConsistencyStreaks([h], logs, [], [], '2027-01-03');
    expect(streaks.currentStreak).toBe(2);
    expect(streaks.longestStreak).toBe(2);
  });

  it('computes bounded 0-100 Obsession Score without negative penalties', () => {
    const h = makeHabit('h1', 'Sleep', 'Recovery');
    const journal = makeHabit('j1', 'Notes', 'Journal');
    const supps: Supplement[] = [];
    const suppLogs: SupplementLog[] = [];
    const emptyScore = calculateObsessionScore([h, journal], [], supps, suppLogs, [], '2027-01-10');
    expect(emptyScore.score).toBe(0);

    const doneLogs = [
      makeLog('h1', '2027-01-10', 'done'),
      makeLog('j1', '2027-01-10', 'done'),
    ];
    const partial = calculateObsessionScore([h, journal], doneLogs, supps, suppLogs, [], '2027-01-10');
    expect(partial.score).toBeGreaterThan(0);
    expect(partial.score).toBeLessThanOrEqual(100);
  });
});
