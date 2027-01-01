import { addLocalDays, getWeekday, toLocalDateString } from './dates';
import type { DailyLog, QuietHours, Reminder, SupplementLog } from '@/types';

/** Converts "HH:mm" to minutes since midnight (0..1439). */
export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

/** Checks whether a given local Date falls inside configured quiet hours (handles overnight wrap). */
export function isWithinQuietHours(date: Date, quietHours: QuietHours): boolean {
  if (!quietHours.enabled) return false;
  const current = date.getHours() * 60 + date.getMinutes();
  const start = timeToMinutes(quietHours.start);
  const end = timeToMinutes(quietHours.end);
  if (start === end) return false;
  if (start < end) {
    return current >= start && current < end;
  }
  // Overnight quiet hours e.g. 23:00 -> 07:00
  return current >= start || current < end;
}

export interface NextReminderOccurrence {
  reminder: Reminder;
  fireAt: Date;
  localDate: string;
  isSnoozed: boolean;
}

/** Computes the next scheduled Date for a single reminder relative to `now`. */
export function getNextOccurrence(reminder: Reminder, now: Date = new Date()): NextReminderOccurrence | null {
  if (!reminder.enabled || reminder.deletedAt) return null;

  // If snoozed into the future, honor the snooze timestamp
  if (reminder.snoozedUntil) {
    const snoozeDate = new Date(reminder.snoozedUntil);
    if (!Number.isNaN(snoozeDate.getTime()) && snoozeDate.getTime() > now.getTime()) {
      return {
        reminder,
        fireAt: snoozeDate,
        localDate: toLocalDateString(snoozeDate),
        isSnoozed: true,
      };
    }
  }

  if (!reminder.weekdays || reminder.weekdays.length === 0) return null;
  const [hh, mm] = reminder.localTime.split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null;

  const todayStr = toLocalDateString(now);
  for (let offset = 0; offset <= 7; offset++) {
    const candidateDateStr = addLocalDays(todayStr, offset);
    const weekday = getWeekday(candidateDateStr);
    if (!reminder.weekdays.includes(weekday)) continue;

    const [y, m, d] = candidateDateStr.split('-').map(Number);
    const fireAt = new Date(y, m - 1, d, hh, mm, 0, 0);
    if (fireAt.getTime() > now.getTime() - 1000) {
      // Skip today if already delivered today
      if (offset === 0 && reminder.lastDeliveredDate === todayStr) continue;
      return {
        reminder,
        fireAt,
        localDate: candidateDateStr,
        isSnoozed: false,
      };
    }
  }
  return null;
}

/** Checks whether the reminder's linked task is already completed or skipped today. */
export function isReminderTaskResolved(
  reminder: Reminder,
  localDate: string,
  dailyLogs: DailyLog[],
  supplementLogs: SupplementLog[],
): boolean {
  if (reminder.targetType === 'supplement' && reminder.supplementId) {
    return supplementLogs.some(
      (l) =>
        !l.deletedAt &&
        l.supplementId === reminder.supplementId &&
        l.localDate === localDate &&
        (l.status === 'taken' || l.status === 'skipped'),
    );
  }
  if (reminder.habitId) {
    return dailyLogs.some(
      (l) =>
        !l.deletedAt &&
        l.habitId === reminder.habitId &&
        l.localDate === localDate &&
        (l.status === 'done' || l.status === 'skipped' || l.status === 'rest'),
    );
  }
  return false;
}

/** Returns the soonest unresolved reminder occurrence. */
export function findNextUpcomingReminder(
  reminders: Reminder[],
  dailyLogs: DailyLog[],
  supplementLogs: SupplementLog[],
  now: Date = new Date(),
): NextReminderOccurrence | null {
  const candidates: NextReminderOccurrence[] = [];
  for (const r of reminders) {
    const occ = getNextOccurrence(r, now);
    if (!occ) continue;
    if (isReminderTaskResolved(r, occ.localDate, dailyLogs, supplementLogs)) {
      // Still allow looking ahead to tomorrow if today is done
      const tomorrow = new Date(occ.fireAt.getTime() + 60_000);
      const next = getNextOccurrence(
        { ...r, lastDeliveredDate: occ.localDate, snoozedUntil: undefined },
        tomorrow,
      );
      if (next && next.localDate !== occ.localDate) {
        candidates.push(next);
      }
      continue;
    }
    candidates.push(occ);
  }
  candidates.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
  return candidates[0] ?? null;
}

/**
 * Finds reminders that are due right now (within a configurable window),
 * respecting quiet hours, duplicate prevention, task completion, and daily cap.
 */
export function getDueReminders(
  reminders: Reminder[],
  dailyLogs: DailyLog[],
  supplementLogs: SupplementLog[],
  globalQuietHours: QuietHours,
  dailyLimit: number,
  now: Date = new Date(),
  windowMs = 90_000,
): Reminder[] {
  const todayStr = toLocalDateString(now);
  const deliveredTodayCount = reminders.filter(
    (r) => !r.deletedAt && r.lastDeliveredDate === todayStr,
  ).length;
  if (deliveredTodayCount >= dailyLimit) return [];
  if (isWithinQuietHours(now, globalQuietHours)) return [];

  const due: Reminder[] = [];
  const weekday = now.getDay();

  for (const r of reminders) {
    if (!r.enabled || r.deletedAt) continue;
    if (deliveredTodayCount + due.length >= dailyLimit) break;
    if (r.lastDeliveredDate === todayStr && !r.snoozedUntil) continue;
    if (isWithinQuietHours(now, r.quietHours)) continue;
    if (isReminderTaskResolved(r, todayStr, dailyLogs, supplementLogs)) continue;

    // Snoozed check
    if (r.snoozedUntil) {
      const snoozeAt = new Date(r.snoozedUntil).getTime();
      if (!Number.isNaN(snoozeAt) && now.getTime() >= snoozeAt && now.getTime() - snoozeAt <= windowMs * 4) {
        due.push(r);
      }
      continue;
    }

    if (!r.weekdays.includes(weekday)) continue;
    const [hh, mm] = r.localTime.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) continue;

    const scheduledAt = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0).getTime();
    const diff = now.getTime() - scheduledAt;
    if (diff >= 0 && diff <= windowMs) {
      due.push(r);
    }
  }
  return due;
}
