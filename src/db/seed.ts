import { db, DEFAULT_USER_ID } from './database';
import { getDeviceTimezone, subtractMinutesFromTime, toLocalDateString } from '@/lib/dates';
import type { Habit, QuietHours, Reminder, Supplement, UserProfile } from '@/types';

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export const DEFAULT_QUIET_HOURS: QuietHours = {
  enabled: true,
  start: '23:15',
  end: '06:30',
};

export function createDefaultProfile(nowIso: string): UserProfile {
  return {
    id: DEFAULT_USER_ID,
    displayName: 'Sam',
    timezone: getDeviceTimezone(),
    weekStartsOn: 1, // Monday
    preferences: {
      accentTheme: 'cyan',
      showObsessionScore: true,
      compactWeeklyGrid: false,
      sleepTargetTime: '23:00',
      sleepReminderOffsetMinutes: 15,
      quietHours: DEFAULT_QUIET_HOURS,
      dailyNotificationLimit: 12,
      inAppRemindersEnabled: true,
      webPushEnabled: false,
      autoLocalBackup: true,
      syncEnabled: false,
      uploadPhotosOnSync: false,
      installBannerDismissed: false,
    },
    createdAt: nowIso,
    updatedAt: nowIso,
    revision: 1,
  };
}

export function createStarterHabits(nowIso: string, startDate: string): Habit[] {
  const base = {
    userId: DEFAULT_USER_ID,
    isArchived: false,
    startDate,
    createdAt: nowIso,
    updatedAt: nowIso,
    revision: 1,
  };

  return [
    {
      ...base,
      id: 'habit_sleep',
      name: 'Sleep (hours)',
      category: 'Recovery',
      icon: 'Moon',
      description: 'Log duration slept. Editable reminder nudges wind-down before your target bedtime.',
      inputType: 'duration',
      unit: 'hrs',
      target: 8,
      targetUnit: 'hrs',
      scheduleDays: ALL_DAYS,
      isMeasured: true,
      allowPhoto: false,
      sortOrder: 1,
      reminderConfig: {
        enabled: true,
        localTime: subtractMinutesFromTime('23:00', 15),
        weekdays: ALL_DAYS,
        snoozeMinutes: 10,
        message: 'Wind down — your sleep target is 11:00 PM.',
      },
    },
    {
      ...base,
      id: 'habit_breakfast',
      name: 'Breakfast',
      category: 'Nutrition',
      icon: 'Coffee',
      description: 'Morning meal check-in with optional note or photo.',
      inputType: 'binary',
      scheduleDays: ALL_DAYS,
      isMeasured: false,
      allowPhoto: true,
      sortOrder: 2,
    },
    {
      ...base,
      id: 'habit_lunch',
      name: 'Lunch',
      category: 'Nutrition',
      icon: 'Utensils',
      description: 'Midday meal check-in with optional note or photo.',
      inputType: 'binary',
      scheduleDays: ALL_DAYS,
      isMeasured: false,
      allowPhoto: true,
      sortOrder: 3,
    },
    {
      ...base,
      id: 'habit_snack',
      name: 'Snack / pre-workout',
      category: 'Nutrition',
      icon: 'Apple',
      description: 'Optional snack or pre-workout fuel.',
      inputType: 'binary',
      scheduleDays: ALL_DAYS,
      isMeasured: false,
      allowPhoto: true,
      sortOrder: 4,
    },
    {
      ...base,
      id: 'habit_workout',
      name: 'Workout',
      category: 'Training',
      icon: 'Dumbbell',
      description: 'Strength or main training session. Use Rest on recovery days.',
      inputType: 'yes_no_rest',
      scheduleDays: ALL_DAYS,
      isMeasured: false,
      allowPhoto: true,
      sortOrder: 5,
    },
    {
      ...base,
      id: 'habit_dinner',
      name: 'Dinner',
      category: 'Nutrition',
      icon: 'ChefHat',
      description: 'Evening meal check-in with optional note or photo.',
      inputType: 'binary',
      scheduleDays: ALL_DAYS,
      isMeasured: false,
      allowPhoto: true,
      sortOrder: 6,
    },
    {
      ...base,
      id: 'habit_steps',
      name: 'Steps',
      category: 'Activity',
      icon: 'Footprints',
      description: 'Daily step count (editable target).',
      inputType: 'integer',
      unit: 'steps',
      target: 8000,
      targetUnit: 'steps',
      scheduleDays: ALL_DAYS,
      isMeasured: true,
      allowPhoto: false,
      sortOrder: 7,
    },
    {
      ...base,
      id: 'habit_water',
      name: 'Water intake (litres)',
      category: 'Hydration',
      icon: 'Droplets',
      description: 'Track daily hydration in litres.',
      inputType: 'decimal',
      unit: 'L',
      target: 2.5,
      targetUnit: 'L',
      scheduleDays: ALL_DAYS,
      isMeasured: true,
      allowPhoto: false,
      sortOrder: 8,
    },
    {
      ...base,
      id: 'habit_protein',
      name: 'Protein goal met',
      category: 'Nutrition',
      icon: 'Beef',
      description: 'Yes / No / Not tracked.',
      inputType: 'yes_no_na',
      scheduleDays: ALL_DAYS,
      isMeasured: false,
      allowPhoto: false,
      sortOrder: 9,
    },
    {
      ...base,
      id: 'habit_supplements',
      name: 'Supplements',
      category: 'Supplements',
      icon: 'Pill',
      description: 'Tracks your scheduled supplement checklist items individually.',
      inputType: 'supplements_group',
      scheduleDays: ALL_DAYS,
      isMeasured: false,
      allowPhoto: false,
      sortOrder: 10,
    },
    {
      ...base,
      id: 'habit_cardio',
      name: 'Cardio',
      category: 'Training',
      icon: 'HeartPulse',
      description: 'Cardio duration in minutes or yes/no.',
      inputType: 'duration',
      unit: 'min',
      target: 20,
      targetUnit: 'min',
      scheduleDays: ALL_DAYS,
      isMeasured: true,
      allowPhoto: false,
      sortOrder: 11,
    },
    {
      ...base,
      id: 'habit_mood',
      name: 'Energy / mood (1–10)',
      category: 'Wellbeing',
      icon: 'Zap',
      description: 'Quick 1–10 check-in for energy and mood.',
      inputType: 'scale',
      unit: '/10',
      scheduleDays: ALL_DAYS,
      isMeasured: true,
      allowPhoto: false,
      sortOrder: 12,
    },
    {
      ...base,
      id: 'habit_hunger',
      name: 'Hunger level (1–10)',
      category: 'Wellbeing',
      icon: 'Gauge',
      description: 'Notice hunger cues without judgment (1 low – 10 high).',
      inputType: 'scale',
      unit: '/10',
      scheduleDays: ALL_DAYS,
      isMeasured: true,
      allowPhoto: false,
      sortOrder: 13,
    },
    {
      ...base,
      id: 'habit_digestion',
      name: 'Digestion',
      category: 'Wellbeing',
      icon: 'Activity',
      description: 'Good / Bad / Not recorded.',
      inputType: 'enum',
      enumOptions: ['Good', 'Bad', 'Not recorded'],
      scheduleDays: ALL_DAYS,
      isMeasured: false,
      allowPhoto: false,
      sortOrder: 14,
    },
    {
      ...base,
      id: 'habit_notes',
      name: 'Notes',
      category: 'Journal',
      icon: 'NotebookPen',
      description: 'Daily journal reflection or quick wins.',
      inputType: 'text',
      scheduleDays: ALL_DAYS,
      isMeasured: false,
      allowPhoto: true,
      sortOrder: 15,
    },
    {
      ...base,
      id: 'habit_photos',
      name: 'Daily photos',
      category: 'Progress',
      icon: 'Camera',
      description: 'Attach private progress photos saved locally in IndexedDB.',
      inputType: 'photo',
      scheduleDays: ALL_DAYS,
      isMeasured: false,
      allowPhoto: true,
      sortOrder: 16,
    },
  ];
}

export function createStarterSupplements(nowIso: string): Supplement[] {
  const base = {
    userId: DEFAULT_USER_ID,
    enabled: true,
    createdAt: nowIso,
    updatedAt: nowIso,
    revision: 1,
  };
  return [
    {
      ...base,
      id: 'supp_fish_oil',
      name: 'Fish oil',
      label: 'Afternoon',
      scheduleDays: ALL_DAYS,
      reminderTime: '14:00',
    },
    {
      ...base,
      id: 'supp_magnesium',
      name: 'Magnesium',
      label: 'Night',
      scheduleDays: ALL_DAYS,
      reminderTime: '21:30',
    },
    {
      ...base,
      id: 'supp_vitamin_d',
      name: 'Vitamin D',
      label: 'Weekly (Thursday)',
      scheduleDays: [4], // Thursday only
      reminderTime: '13:00',
    },
  ];
}

export function createStarterReminders(nowIso: string, timezone: string): Reminder[] {
  const base = {
    userId: DEFAULT_USER_ID,
    timezone,
    enabled: true,
    snoozeMinutes: 15,
    soundEnabled: false,
    vibrateEnabled: true,
    quietHours: DEFAULT_QUIET_HOURS,
    createdAt: nowIso,
    updatedAt: nowIso,
    revision: 1,
  };
  return [
    {
      ...base,
      id: 'rem_fish_oil',
      targetType: 'supplement',
      supplementId: 'supp_fish_oil',
      title: 'Supplement check-in: Fish oil',
      message: 'Scheduled afternoon reminder (user preference).',
      localTime: '14:00',
      weekdays: ALL_DAYS,
    },
    {
      ...base,
      id: 'rem_magnesium',
      targetType: 'supplement',
      supplementId: 'supp_magnesium',
      title: 'Supplement check-in: Magnesium',
      message: 'Scheduled evening reminder (user preference).',
      localTime: '21:30',
      weekdays: ALL_DAYS,
    },
    {
      ...base,
      id: 'rem_vitamin_d',
      targetType: 'supplement',
      supplementId: 'supp_vitamin_d',
      title: 'Supplement check-in: Vitamin D',
      message: 'Weekly Thursday reminder (user preference).',
      localTime: '13:00',
      weekdays: [4], // Thursday
    },
    {
      ...base,
      id: 'rem_sleep',
      targetType: 'sleep',
      habitId: 'habit_sleep',
      title: 'Wind down for sleep',
      message: 'Wind down — your sleep target is 11:00 PM.',
      localTime: '22:45',
      weekdays: ALL_DAYS,
      snoozeMinutes: 10,
    },
  ];
}

/**
 * Seeds the local database once on first launch.
 * Never overwrites existing user data or fabricates logs/analytics.
 */
export async function ensureDatabaseSeeded(): Promise<void> {
  const existingProfile = await db.profiles.get(DEFAULT_USER_ID);
  const nowIso = new Date().toISOString();
  const tz = getDeviceTimezone();
  // Seed start date as Jan 1 of current year or 2027 so year heatmap works cleanly
  const today = toLocalDateString();
  const startDate = today < '2027-01-01' ? today : '2027-01-01';

  if (!existingProfile) {
    await db.profiles.put(createDefaultProfile(nowIso));
  }

  const habitCount = await db.habits.count();
  if (habitCount === 0) {
    await db.habits.bulkPut(createStarterHabits(nowIso, startDate));
  }

  const supplementCount = await db.supplements.count();
  if (supplementCount === 0) {
    await db.supplements.bulkPut(createStarterSupplements(nowIso));
  }

  const reminderCount = await db.reminders.count();
  if (reminderCount === 0) {
    await db.reminders.bulkPut(createStarterReminders(nowIso, tz));
  }
}
