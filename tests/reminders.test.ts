import { describe, expect, it } from 'vitest';
import { getDueReminders, getNextOccurrence, isWithinQuietHours } from '@/lib/reminders';
import type { DailyLog, QuietHours, Reminder, SupplementLog } from '@/types';

const nowIso = '2027-01-07T10:00:00.000Z';
const offQuiet: QuietHours = { enabled: false, start: '23:15', end: '06:30' };

function makeReminder(partial: Partial<Reminder>): Reminder {
  return {
    id: 'r1',
    userId: 'u',
    targetType: 'supplement',
    supplementId: 'supp_vit_d',
    title: 'Vitamin D',
    message: 'Weekly reminder',
    localTime: '13:00',
    timezone: 'UTC',
    weekdays: [4], // Thursday only
    enabled: true,
    snoozeMinutes: 15,
    soundEnabled: false,
    vibrateEnabled: true,
    quietHours: offQuiet,
    createdAt: nowIso,
    updatedAt: nowIso,
    revision: 1,
    ...partial,
  };
}

describe('reminders scheduling', () => {
  it('detects overnight quiet hours accurately', () => {
    const qh: QuietHours = { enabled: true, start: '23:15', end: '06:30' };
    expect(isWithinQuietHours(new Date(2027, 0, 7, 23, 30), qh)).toBe(true);
    expect(isWithinQuietHours(new Date(2027, 0, 8, 5, 0), qh)).toBe(true);
    expect(isWithinQuietHours(new Date(2027, 0, 8, 12, 0), qh)).toBe(false);
  });

  it('schedules Thursday-only Vitamin D only on Thursdays', () => {
    const vitD = makeReminder({ localTime: '13:00', weekdays: [4] });
    // Wednesday Jan 6, 2027 at 10:00 local
    const wed = new Date(2027, 0, 6, 10, 0, 0);
    const next = getNextOccurrence(vitD, wed);
    expect(next).not.toBeNull();
    expect(next!.localDate).toBe('2027-01-07'); // Thursday!
  });

  it('skips firing reminder if task is already completed or skipped today', () => {
    const rem = makeReminder({ weekdays: [0, 1, 2, 3, 4, 5, 6], localTime: '14:00' });
    const fireTime = new Date(2027, 0, 7, 14, 0, 15);
    const takenLog: SupplementLog = {
      id: 'sl1',
      userId: 'u',
      supplementId: 'supp_vit_d',
      localDate: '2027-01-07',
      status: 'taken',
      createdAt: nowIso,
      updatedAt: nowIso,
      revision: 1,
    };
    const due = getDueReminders([rem], [] as DailyLog[], [takenLog], offQuiet, 10, fireTime);
    expect(due).toHaveLength(0);
  });

  it('prevents duplicate delivery on the same day', () => {
    const rem = makeReminder({
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      localTime: '14:00',
      lastDeliveredDate: '2027-01-07',
    });
    const fireTime = new Date(2027, 0, 7, 14, 0, 15);
    expect(getDueReminders([rem], [], [], offQuiet, 10, fireTime)).toHaveLength(0);
  });

  it('honors sleep reminder target offset cleanly', () => {
    const sleepRem = makeReminder({
      targetType: 'sleep',
      habitId: 'habit_sleep',
      supplementId: undefined,
      title: 'Wind down for sleep',
      localTime: '22:45',
      weekdays: [0, 1, 2, 3, 4, 5, 6],
    });
    const now = new Date(2027, 0, 7, 22, 45, 10);
    expect(getDueReminders([sleepRem], [], [], offQuiet, 10, now)).toHaveLength(1);
  });
});
