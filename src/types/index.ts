export type AppTab = 'today' | 'tracker' | 'calendar' | 'insights' | 'settings';

export type HabitCategory =
  | 'Recovery'
  | 'Nutrition'
  | 'Training'
  | 'Activity'
  | 'Hydration'
  | 'Supplements'
  | 'Wellbeing'
  | 'Journal'
  | 'Progress';

export type HabitInputType =
  | 'binary' // Done / skipped
  | 'yes_no_rest' // Yes / no / rest
  | 'yes_no_na' // Yes / no / not tracked
  | 'duration' // Hours or minutes (decimal)
  | 'integer' // Steps, reps, etc.
  | 'decimal' // Litres, kg, etc.
  | 'scale' // 1-10 scale
  | 'enum' // Good / Bad / Not recorded
  | 'text' // Multiline notes
  | 'photo' // Image attachment
  | 'supplements_group'; // Aggregates scheduled supplements

export type LogStatus = 'done' | 'missed' | 'skipped' | 'rest' | 'not_scheduled';

export type SupplementStatus = 'taken' | 'skipped' | 'missed' | 'snoozed';

export type DigestionValue = 'good' | 'bad' | 'not_recorded';

export type AccentTheme = 'cyan' | 'violet' | 'emerald';

export type WeekStartDay = 0 | 1; // 0 = Sunday, 1 = Monday

export type SyncEntityType =
  | 'profile'
  | 'habit'
  | 'dailyLog'
  | 'supplement'
  | 'supplementLog'
  | 'reminder'
  | 'progressImage'
  | 'weeklyReview';

export type SyncStatus = 'synced' | 'pending' | 'conflict' | 'error';

export type RewardTier =
  | 'Getting Started'
  | 'Building Momentum'
  | 'Consistent'
  | 'Strong Week'
  | 'Exceptional Consistency';

export interface QuietHours {
  enabled: boolean;
  start: string; // HH:mm (24h)
  end: string; // HH:mm (24h)
}

export interface UserPreferences {
  accentTheme: AccentTheme;
  showObsessionScore: boolean;
  compactWeeklyGrid: boolean;
  sleepTargetTime: string; // HH:mm, default "23:00"
  sleepReminderOffsetMinutes: number; // default 15 => "22:45"
  quietHours: QuietHours;
  dailyNotificationLimit: number;
  inAppRemindersEnabled: boolean;
  webPushEnabled: boolean;
  autoLocalBackup: boolean;
  lastLocalBackupAt?: string;
  lastSyncedAt?: string;
  syncEnabled: boolean;
  uploadPhotosOnSync: boolean;
  installBannerDismissed: boolean;
}

export interface UserProfile {
  id: string;
  displayName: string;
  timezone: string;
  weekStartsOn: WeekStartDay;
  preferences: UserPreferences;
  createdAt: string;
  updatedAt: string;
  revision: number;
}

export interface HabitReminderConfig {
  enabled: boolean;
  localTime: string; // HH:mm
  weekdays: number[]; // 0=Sun..6=Sat
  snoozeMinutes: number;
  secondaryReminderMinutes?: number; // optional escalation
  message?: string;
}

export interface Habit {
  id: string;
  userId: string;
  name: string;
  category: HabitCategory;
  icon: string;
  description?: string;
  inputType: HabitInputType;
  unit?: string;
  target?: number;
  targetUnit?: string;
  enumOptions?: string[];
  scheduleDays: number[]; // 0=Sun..6=Sat
  reminderConfig?: HabitReminderConfig;
  isMeasured: boolean;
  allowPhoto: boolean;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  sortOrder: number;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  revision: number;
}

export interface DailyLog {
  id: string;
  userId: string;
  habitId: string;
  localDate: string; // YYYY-MM-DD
  status: LogStatus;
  numericValue?: number;
  textValue?: string;
  notes?: string;
  completedAt?: string; // UTC ISO
  createdAt: string; // UTC ISO
  updatedAt: string; // UTC ISO
  deletedAt?: string;
  revision: number;
}

export interface Supplement {
  id: string;
  userId: string;
  name: string;
  label?: string; // e.g., "Afternoon", "Night"
  scheduleDays: number[]; // 0=Sun..6=Sat
  reminderTime: string; // HH:mm
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  revision: number;
}

export interface SupplementLog {
  id: string;
  userId: string;
  supplementId: string;
  localDate: string; // YYYY-MM-DD
  status: SupplementStatus;
  takenAt?: string; // UTC ISO
  snoozedUntil?: string; // UTC ISO
  notes?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  revision: number;
}

export interface Reminder {
  id: string;
  userId: string;
  targetType: 'habit' | 'supplement' | 'sleep';
  habitId?: string;
  supplementId?: string;
  title: string;
  message: string;
  localTime: string; // HH:mm
  timezone: string;
  weekdays: number[]; // 0=Sun..6=Sat
  enabled: boolean;
  snoozeMinutes: number;
  secondaryReminderMinutes?: number;
  soundEnabled: boolean;
  vibrateEnabled: boolean;
  quietHours: QuietHours;
  lastScheduledAt?: string;
  lastDeliveredAt?: string;
  lastDeliveredDate?: string; // YYYY-MM-DD for duplicate prevention
  snoozedUntil?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  revision: number;
}

export type ProgressTag = 'general' | 'physique' | 'meal' | 'workout' | 'journal';

export interface ProgressImage {
  id: string;
  userId: string;
  localDate: string; // YYYY-MM-DD (actual progress date, editable)
  habitId?: string;
  category?: HabitCategory;
  tag: ProgressTag;
  blobKey: string;
  thumbnailKey: string;
  caption?: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  uploadedToServer?: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  revision: number;
}

export interface MediaBlob {
  key: string;
  blob: Blob;
  mimeType: string;
  createdAt: string;
}

export interface WeeklyReview {
  id: string;
  userId: string;
  weekStartDate: string; // YYYY-MM-DD
  completionRate: number;
  completedCount: number;
  availableCount: number;
  points: number;
  rewardTier: RewardTier;
  strongestArea?: string;
  focusHabitId?: string;
  reflection: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string;
  revision: number;
}

export interface SyncMetadata {
  recordId: string;
  entityType: SyncEntityType;
  localRevision: number;
  serverRevision: number;
  updatedAt: string;
  deletedAt?: string;
  syncStatus: SyncStatus;
}

export interface LocalBackupSnapshot {
  id: string;
  createdAt: string;
  sizeBytes: number;
  recordCount: number;
  payloadJson: string;
}

export interface AppExportBundle {
  app: 'SAM_TRACKER_2027';
  schemaVersion: number;
  exportedAt: string;
  includesImages: boolean;
  profile: UserProfile;
  habits: Habit[];
  dailyLogs: DailyLog[];
  supplements: Supplement[];
  supplementLogs: SupplementLog[];
  reminders: Reminder[];
  progressImages: ProgressImage[];
  weeklyReviews: WeeklyReview[];
  mediaBase64?: Record<string, { mimeType: string; data: string }>;
}

export interface AuthAccount {
  id: string;
  email: string;
  displayName: string;
  createdAt: string;
}
