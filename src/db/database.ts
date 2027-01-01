import Dexie, { type Table } from 'dexie';
import type {
  DailyLog,
  Habit,
  LocalBackupSnapshot,
  MediaBlob,
  ProgressImage,
  Reminder,
  Supplement,
  SupplementLog,
  SyncEntityType,
  SyncMetadata,
  UserProfile,
  WeeklyReview,
} from '@/types';

export class SamTrackerDB extends Dexie {
  profiles!: Table<UserProfile, string>;
  habits!: Table<Habit, string>;
  dailyLogs!: Table<DailyLog, string>;
  supplements!: Table<Supplement, string>;
  supplementLogs!: Table<SupplementLog, string>;
  reminders!: Table<Reminder, string>;
  progressImages!: Table<ProgressImage, string>;
  mediaBlobs!: Table<MediaBlob, string>;
  weeklyReviews!: Table<WeeklyReview, string>;
  syncMetadata!: Table<SyncMetadata, string>;
  localBackups!: Table<LocalBackupSnapshot, string>;

  constructor() {
    super('SamTracker2027DB');
    this.version(1).stores({
      profiles: 'id, updatedAt',
      habits: 'id, userId, category, sortOrder, isArchived, deletedAt, updatedAt',
      dailyLogs: 'id, userId, habitId, localDate, [habitId+localDate], status, deletedAt, updatedAt',
      supplements: 'id, userId, enabled, deletedAt, updatedAt',
      supplementLogs: 'id, userId, supplementId, localDate, [supplementId+localDate], status, deletedAt, updatedAt',
      reminders: 'id, userId, targetType, habitId, supplementId, enabled, deletedAt, updatedAt',
      progressImages: 'id, userId, localDate, habitId, category, tag, deletedAt, updatedAt',
      mediaBlobs: 'key, createdAt',
      weeklyReviews: 'id, userId, weekStartDate, deletedAt, updatedAt',
      syncMetadata: 'recordId, entityType, syncStatus, updatedAt',
      localBackups: 'id, createdAt',
    });
  }
}

export const db = new SamTrackerDB();

export const DEFAULT_USER_ID = 'local-user';

/** Records pending sync metadata for any local write (never deletes data on logout). */
export async function markRecordPending(
  recordId: string,
  entityType: SyncEntityType,
  localRevision: number,
  deletedAt?: string,
): Promise<void> {
  const existing = await db.syncMetadata.get(recordId);
  await db.syncMetadata.put({
    recordId,
    entityType,
    localRevision,
    serverRevision: existing?.serverRevision ?? 0,
    updatedAt: new Date().toISOString(),
    deletedAt,
    syncStatus: 'pending',
  });
}

export function createId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}
