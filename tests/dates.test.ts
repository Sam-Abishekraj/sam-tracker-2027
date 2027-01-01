import { describe, expect, it } from 'vitest';
import {
  addLocalDays,
  formatTime12h,
  getMonthGridDates,
  getWeekDates,
  getWeekday,
  getYearDates,
  isValidLocalDate,
  subtractMinutesFromTime,
} from '@/lib/dates';

describe('dates utilities', () => {
  it('validates YYYY-MM-DD local dates accurately', () => {
    expect(isValidLocalDate('2027-01-01')).toBe(true);
    expect(isValidLocalDate('2027-02-28')).toBe(true);
    expect(isValidLocalDate('2027-02-29')).toBe(false); // 2027 is not a leap year
    expect(isValidLocalDate('2027-13-01')).toBe(false);
    expect(isValidLocalDate('01-01-2027')).toBe(false);
  });

  it('builds Monday-start and Sunday-start week arrays', () => {
    // 2027-01-07 is a Thursday (weekday 4)
    expect(getWeekday('2027-01-07')).toBe(4);
    const monWeek = getWeekDates('2027-01-07', 1);
    expect(monWeek).toHaveLength(7);
    expect(monWeek[0]).toBe('2027-01-04'); // Monday
    expect(monWeek[6]).toBe('2027-01-10'); // Sunday

    const sunWeek = getWeekDates('2027-01-07', 0);
    expect(sunWeek[0]).toBe('2027-01-03'); // Sunday
    expect(sunWeek[6]).toBe('2027-01-09'); // Saturday
  });

  it('returns 365 days for 2027', () => {
    const yearDates = getYearDates(2027);
    expect(yearDates).toHaveLength(365);
    expect(yearDates[0]).toBe('2027-01-01');
    expect(yearDates[364]).toBe('2027-12-31');
  });

  it('generates full week-aligned month grid', () => {
    const grid = getMonthGridDates(2027, 0, 1); // Jan 2027
    expect(grid.length % 7).toBe(0);
    expect(grid).toContain('2027-01-01');
    expect(grid).toContain('2027-01-31');
  });

  it('shifts time backward safely across midnight', () => {
    expect(subtractMinutesFromTime('23:00', 15)).toBe('22:45');
    expect(subtractMinutesFromTime('00:10', 20)).toBe('23:50');
    expect(formatTime12h('14:00')).toBe('2:00 PM');
    expect(formatTime12h('21:30')).toBe('9:30 PM');
    expect(addLocalDays('2027-01-31', 1)).toBe('2027-02-01');
  });
});
