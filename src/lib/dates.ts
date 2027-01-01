import {
  addDays,
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  isValid,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import type { WeekStartDay } from '@/types';

/** Formats a Date object as a local-timezone YYYY-MM-DD string. */
export function toLocalDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parses YYYY-MM-DD strictly into a local Date at noon (avoids DST midnight shifts). */
export function parseLocalDate(localDate: string): Date {
  const parts = localDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return parseISO(localDate);
  }
  const [y, m, d] = parts;
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function isValidLocalDate(localDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(localDate)) return false;
  const parsed = parseLocalDate(localDate);
  return isValid(parsed) && toLocalDateString(parsed) === localDate;
}

export function getDeviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/** Returns 0 (Sun) .. 6 (Sat) for a YYYY-MM-DD string. */
export function getWeekday(localDate: string): number {
  return parseLocalDate(localDate).getDay();
}

export function addLocalDays(localDate: string, days: number): string {
  return toLocalDateString(addDays(parseLocalDate(localDate), days));
}

export function diffLocalDays(laterDate: string, earlierDate: string): number {
  return differenceInCalendarDays(parseLocalDate(laterDate), parseLocalDate(earlierDate));
}

export function getWeekDates(anchorDate: string, weekStartsOn: WeekStartDay = 1): string[] {
  const start = startOfWeek(parseLocalDate(anchorDate), { weekStartsOn });
  return Array.from({ length: 7 }, (_, i) => toLocalDateString(addDays(start, i)));
}

export function getWeekStartDate(anchorDate: string, weekStartsOn: WeekStartDay = 1): string {
  return toLocalDateString(startOfWeek(parseLocalDate(anchorDate), { weekStartsOn }));
}

export function getWeekEndDate(anchorDate: string, weekStartsOn: WeekStartDay = 1): string {
  return toLocalDateString(endOfWeek(parseLocalDate(anchorDate), { weekStartsOn }));
}

/** Returns all dates to render a month calendar grid (full leading/trailing weeks). */
export function getMonthGridDates(year: number, monthIndex: number, weekStartsOn: WeekStartDay = 1): string[] {
  const first = new Date(year, monthIndex, 1, 12, 0, 0);
  const gridStart = startOfWeek(startOfMonth(first), { weekStartsOn });
  const gridEnd = endOfWeek(endOfMonth(first), { weekStartsOn });
  const days: string[] = [];
  let cursor = gridStart;
  while (cursor <= gridEnd) {
    days.push(toLocalDateString(cursor));
    cursor = addDays(cursor, 1);
  }
  return days;
}

/** Returns all 365 dates for a given calendar year (default 2027). */
export function getYearDates(year = 2027): string[] {
  const dates: string[] = [];
  const start = new Date(year, 0, 1, 12, 0, 0);
  const end = new Date(year, 11, 31, 12, 0, 0);
  let cursor = start;
  while (cursor <= end) {
    dates.push(toLocalDateString(cursor));
    cursor = addDays(cursor, 1);
  }
  return dates;
}

export function formatReadableDate(localDate: string, pattern = 'EEE, MMM d, yyyy'): string {
  return format(parseLocalDate(localDate), pattern);
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function formatWeekdayShort(dayIndex: number): string {
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return names[dayIndex] ?? '';
}

export function formatWeekdayList(days: number[]): string {
  const sorted = [...new Set(days)].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Daily';
  if (sorted.length === 0) return 'Never';
  const weekdaysKey = sorted.join(',');
  if (weekdaysKey === '1,2,3,4,5') return 'Weekdays';
  if (weekdaysKey === '0,6') return 'Weekends';
  return sorted.map(formatWeekdayShort).join(', ');
}

export function getGreeting(date: Date = new Date()): string {
  const hour = date.getHours();
  if (hour < 5) return 'Quiet hours';
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  if (hour < 21) return 'Good evening';
  return 'Wind-down time';
}

export function formatLiveClock(date: Date = new Date(), use24h = false): string {
  if (use24h) {
    return format(date, 'HH:mm:ss');
  }
  return format(date, 'h:mm:ss a');
}

export function getDateRange(endDate: string, numDays: number): string[] {
  return Array.from({ length: numDays }, (_, idx) => addLocalDays(endDate, idx - (numDays - 1)));
}

/** Shifts a HH:mm time backward by offsetMinutes (wrapping around midnight). */
export function subtractMinutesFromTime(hhmm: string, offsetMinutes: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const total = ((h * 60 + m - offsetMinutes) % 1440 + 1440) % 1440;
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

export function formatDurationMs(ms: number): string {
  if (ms <= 0) return 'Now';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}
