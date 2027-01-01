import { createId, db, DEFAULT_USER_ID, markRecordPending } from './database';
import { subtractMinutesFromTime, toLocalDateString } from '@/lib/dates';
import { nextRevision } from '@/lib/sync';
import type {
  DailyLog,
  Habit,
  HabitCategory,
  LogStatus,
  ProgressImage,
  ProgressTag,
  Reminder,
  Supplement,
  SupplementLog,
  SupplementStatus,
  UserPreferences,
  UserProfile,
  WeeklyReview,
} from '@/types';
import { DEFAULT_QUIET_HOURS } from './seed';

export async function upsertDailyLog(params: {
  habitId: string;
  localDate: string;
  status: LogStatus;
  numericValue?: number;
  textValue?: string;
  notes?: string;
}): Promise<DailyLog> {
  const existing = await db.dailyLogs
    .where('[habitId+localDate]')
    .equals([params.habitId, params.localDate])
    .first();

  const nowIso = new Date().toISOString();
  const rev = nextRevision(existing);
  const record: DailyLog = {
    id: existing?.id ?? createId('log'),
    userId: DEFAULT_USER_ID,
    habitId: params.habitId,
    localDate: params.localDate,
    status: params.status,
    numericValue: params.numericValue,
    textValue: params.textValue,
    notes: params.notes,
    completedAt: params.status === 'done' ? existing?.completedAt ?? nowIso : undefined,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    deletedAt: undefined,
    revision: rev,
  };

  await db.dailyLogs.put(record);
  await markRecordPending(record.id, 'dailyLog', rev);
  return record;
}

export async function clearDailyLog(habitId: string, localDate: string): Promise<void> {
  const existing = await db.dailyLogs
    .where('[habitId+localDate]')
    .equals([habitId, localDate])
    .first();
  if (!existing) return;
  const nowIso = new Date().toISOString();
  const rev = nextRevision(existing);
  await db.dailyLogs.put({
    ...existing,
    deletedAt: nowIso,
    updatedAt: nowIso,
    revision: rev,
  });
  await markRecordPending(existing.id, 'dailyLog', rev, nowIso);
}

export async function upsertSupplementLog(params: {
  supplementId: string;
  localDate: string;
  status: SupplementStatus;
  snoozedUntil?: string;
  notes?: string;
}): Promise<SupplementLog> {
  const existing = await db.supplementLogs
    .where('[supplementId+localDate]')
    .equals([params.supplementId, params.localDate])
    .first();
  const nowIso = new Date().toISOString();
  const rev = nextRevision(existing);
  const record: SupplementLog = {
    id: existing?.id ?? createId('slog'),
    userId: DEFAULT_USER_ID,
    supplementId: params.supplementId,
    localDate: params.localDate,
    status: params.status,
    takenAt: params.status === 'taken' ? existing?.takenAt ?? nowIso : undefined,
    snoozedUntil: params.status === 'snoozed' ? params.snoozedUntil : undefined,
    notes: params.notes ?? existing?.notes,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    deletedAt: undefined,
    revision: rev,
  };
  await db.supplementLogs.put(record);
  await markRecordPending(record.id, 'supplementLog', rev);
  return record;
}

export async function saveHabit(input: Partial<Habit> & Pick<Habit, 'name' | 'category' | 'inputType' | 'scheduleDays'>): Promise<Habit> {
  const existing = input.id ? await db.habits.get(input.id) : undefined;
  const nowIso = new Date().toISOString();
  const rev = nextRevision(existing);
  const maxOrder = existing?.sortOrder ?? ((await db.habits.count()) + 1);

  const habit: Habit = {
    id: existing?.id ?? createId('habit'),
    userId: DEFAULT_USER_ID,
    name: input.name.trim(),
    category: input.category,
    icon: input.icon ?? existing?.icon ?? 'CheckCircle2',
    description: input.description,
    inputType: input.inputType,
    unit: input.unit,
    target: input.target,
    targetUnit: input.targetUnit ?? input.unit,
    enumOptions: input.enumOptions ?? (input.inputType === 'enum' ? ['Good', 'Bad', 'Not recorded'] : undefined),
    scheduleDays: [...new Set(input.scheduleDays)].sort((a, b) => a - b),
    reminderConfig: input.reminderConfig,
    isMeasured:
      input.isMeasured ?? ['duration', 'integer', 'decimal', 'scale'].includes(input.inputType),
    allowPhoto: input.allowPhoto ?? existing?.allowPhoto ?? true,
    startDate: input.startDate ?? existing?.startDate ?? toLocalDateString(),
    endDate: input.endDate,
    sortOrder: input.sortOrder ?? maxOrder,
    isArchived: input.isArchived ?? existing?.isArchived ?? false,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    deletedAt: undefined,
    revision: rev,
  };

  await db.habits.put(habit);
  await markRecordPending(habit.id, 'habit', rev);

  // Sync linked reminder if reminderConfig provided (avoid duplicates!)
  if (input.reminderConfig !== undefined) {
    const existingRems = await db.reminders
      .filter((r) => !r.deletedAt && r.habitId === habit.id && r.targetType !== 'sleep')
      .toArray();
    const primary = existingRems[0];
    const profile = await db.profiles.get(DEFAULT_USER_ID);
    const tz = profile?.timezone ?? 'UTC';
    const qh = profile?.preferences.quietHours ?? DEFAULT_QUIET_HOURS;
    const remRev = nextRevision(primary);

    if (input.reminderConfig.enabled) {
      const rem: Reminder = {
        id: primary?.id ?? createId('rem'),
        userId: DEFAULT_USER_ID,
        targetType: 'habit',
        habitId: habit.id,
        title: habit.name,
        message: input.reminderConfig.message || `Time for ${habit.name}.`,
        localTime: input.reminderConfig.localTime,
        timezone: tz,
        weekdays: input.reminderConfig.weekdays.length ? input.reminderConfig.weekdays : habit.scheduleDays,
        enabled: true,
        snoozeMinutes: input.reminderConfig.snoozeMinutes || 10,
        secondaryReminderMinutes: input.reminderConfig.secondaryReminderMinutes,
        soundEnabled: primary?.soundEnabled ?? false,
        vibrateEnabled: primary?.vibrateEnabled ?? true,
        quietHours: qh,
        createdAt: primary?.createdAt ?? nowIso,
        updatedAt: nowIso,
        revision: remRev,
      };
      await db.reminders.put(rem);
      await markRecordPending(rem.id, 'reminder', remRev);
    } else if (primary) {
      await db.reminders.put({ ...primary, enabled: false, updatedAt: nowIso, revision: remRev });
      await markRecordPending(primary.id, 'reminder', remRev);
    }
  }

  return habit;
}

export async function archiveOrDeleteHabit(habitId: string, mode: 'archive' | 'restore' | 'delete'): Promise<void> {
  const habit = await db.habits.get(habitId);
  if (!habit) return;
  const nowIso = new Date().toISOString();
  const rev = nextRevision(habit);

  if (mode === 'delete') {
    await db.habits.put({ ...habit, deletedAt: nowIso, updatedAt: nowIso, revision: rev });
    await markRecordPending(habit.id, 'habit', rev, nowIso);
    // Disable linked reminders cleanly
    const rems = await db.reminders.filter((r) => !r.deletedAt && r.habitId === habitId).toArray();
    for (const r of rems) {
      const rr = nextRevision(r);
      await db.reminders.put({ ...r, enabled: false, deletedAt: nowIso, updatedAt: nowIso, revision: rr });
      await markRecordPending(r.id, 'reminder', rr, nowIso);
    }
  } else {
    const isArchived = mode === 'archive';
    await db.habits.put({ ...habit, isArchived, updatedAt: nowIso, revision: rev });
    await markRecordPending(habit.id, 'habit', rev);
  }
}

export async function reorderHabits(orderedIds: string[]): Promise<void> {
  const nowIso = new Date().toISOString();
  await db.transaction('rw', [db.habits, db.syncMetadata], async () => {
    for (let i = 0; i < orderedIds.length; i++) {
      const h = await db.habits.get(orderedIds[i]);
      if (!h || h.sortOrder === i + 1) continue;
      const rev = nextRevision(h);
      await db.habits.put({ ...h, sortOrder: i + 1, updatedAt: nowIso, revision: rev });
      await markRecordPending(h.id, 'habit', rev);
    }
  });
}

export async function saveSupplementWithReminder(
  input: Partial<Supplement> & Pick<Supplement, 'name' | 'scheduleDays' | 'reminderTime'>,
): Promise<Supplement> {
  const existing = input.id ? await db.supplements.get(input.id) : undefined;
  const nowIso = new Date().toISOString();
  const rev = nextRevision(existing);

  const supp: Supplement = {
    id: existing?.id ?? createId('supp'),
    userId: DEFAULT_USER_ID,
    name: input.name.trim(),
    label: input.label?.trim() || undefined,
    scheduleDays: [...new Set(input.scheduleDays)].sort((a, b) => a - b),
    reminderTime: input.reminderTime,
    enabled: input.enabled ?? existing?.enabled ?? true,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    deletedAt: undefined,
    revision: rev,
  };
  await db.supplements.put(supp);
  await markRecordPending(supp.id, 'supplement', rev);

  // Maintain exactly one linked reminder per supplement (no duplicates on edit!)
  const linked = await db.reminders
    .filter((r) => !r.deletedAt && r.supplementId === supp.id)
    .toArray();
  const primary = linked[0];
  if (linked.length > 1) {
    for (const dup of linked.slice(1)) {
      const dr = nextRevision(dup);
      await db.reminders.put({ ...dup, deletedAt: nowIso, updatedAt: nowIso, revision: dr });
      await markRecordPending(dup.id, 'reminder', dr, nowIso);
    }
  }
  const profile = await db.profiles.get(DEFAULT_USER_ID);
  const remRev = nextRevision(primary);
  const rem: Reminder = {
    id: primary?.id ?? createId('rem'),
    userId: DEFAULT_USER_ID,
    targetType: 'supplement',
    supplementId: supp.id,
    title: `Supplement check-in: ${supp.name}`,
    message: supp.label ? `${supp.label} reminder (user preference).` : `Scheduled reminder for ${supp.name}.`,
    localTime: supp.reminderTime,
    timezone: profile?.timezone ?? 'UTC',
    weekdays: supp.scheduleDays,
    enabled: supp.enabled,
    snoozeMinutes: primary?.snoozeMinutes ?? 15,
    soundEnabled: primary?.soundEnabled ?? false,
    vibrateEnabled: primary?.vibrateEnabled ?? true,
    quietHours: profile?.preferences.quietHours ?? DEFAULT_QUIET_HOURS,
    lastDeliveredDate: primary?.lastDeliveredDate,
    snoozedUntil: undefined,
    createdAt: primary?.createdAt ?? nowIso,
    updatedAt: nowIso,
    revision: remRev,
  };
  await db.reminders.put(rem);
  await markRecordPending(rem.id, 'reminder', remRev);
  return supp;
}

export async function deleteSupplement(supplementId: string): Promise<void> {
  const existing = await db.supplements.get(supplementId);
  if (!existing) return;
  const nowIso = new Date().toISOString();
  const rev = nextRevision(existing);
  await db.supplements.put({ ...existing, enabled: false, deletedAt: nowIso, updatedAt: nowIso, revision: rev });
  await markRecordPending(existing.id, 'supplement', rev, nowIso);

  const rems = await db.reminders.filter((r) => !r.deletedAt && r.supplementId === supplementId).toArray();
  for (const r of rems) {
    const rr = nextRevision(r);
    await db.reminders.put({ ...r, enabled: false, deletedAt: nowIso, updatedAt: nowIso, revision: rr });
    await markRecordPending(r.id, 'reminder', rr, nowIso);
  }
}

export async function updateProfilePreferences(
  patch: Partial<UserPreferences>,
  profilePatch?: Partial<Pick<UserProfile, 'displayName' | 'timezone' | 'weekStartsOn'>>,
): Promise<UserProfile> {
  const current = await db.profiles.get(DEFAULT_USER_ID);
  if (!current) throw new Error('Profile not found');
  const nowIso = new Date().toISOString();
  const rev = nextRevision(current);
  const updated: UserProfile = {
    ...current,
    ...profilePatch,
    preferences: { ...current.preferences, ...patch },
    updatedAt: nowIso,
    revision: rev,
  };
  await db.profiles.put(updated);
  await markRecordPending(updated.id, 'profile', rev);

  // Sync sleep reminder if sleep target or offset changed
  if (patch.sleepTargetTime !== undefined || patch.sleepReminderOffsetMinutes !== undefined) {
    const target = updated.preferences.sleepTargetTime;
    const offset = updated.preferences.sleepReminderOffsetMinutes;
    const reminderTime = subtractMinutesFromTime(target, offset);
    const sleepRem = await db.reminders.get('rem_sleep');
    if (sleepRem && !sleepRem.deletedAt) {
      const rr = nextRevision(sleepRem);
      const [hh, mm] = target.split(':').map(Number);
      const ampm = hh >= 12 ? 'PM' : 'AM';
      const h12 = hh % 12 === 0 ? 12 : hh % 12;
      const prettyTarget = `${h12}:${String(mm).padStart(2, '0')} ${ampm}`;
      await db.reminders.put({
        ...sleepRem,
        localTime: reminderTime,
        timezone: updated.timezone,
        message: `Wind down — your sleep target is ${prettyTarget}.`,
        quietHours: updated.preferences.quietHours,
        updatedAt: nowIso,
        revision: rr,
      });
      await markRecordPending(sleepRem.id, 'reminder', rr);
    }
  }

  // Sync quiet hours + timezone across active reminders
  if (patch.quietHours !== undefined || profilePatch?.timezone !== undefined) {
    const rems = await db.reminders.filter((r) => !r.deletedAt).toArray();
    for (const r of rems) {
      const rr = nextRevision(r);
      await db.reminders.put({
        ...r,
        timezone: updated.timezone,
        quietHours: updated.preferences.quietHours,
        updatedAt: nowIso,
        revision: rr,
      });
      await markRecordPending(r.id, 'reminder', rr);
    }
  }

  return updated;
}

export async function saveProgressPhoto(params: {
  localDate: string;
  habitId?: string;
  category?: HabitCategory;
  tag: ProgressTag;
  caption?: string;
  originalBlob: Blob;
  thumbnailBlob: Blob;
  mimeType: string;
  sizeBytes: number;
  width: number;
  height: number;
}): Promise<ProgressImage> {
  const nowIso = new Date().toISOString();
  const id = createId('img');
  const blobKey = `blob_${id}`;
  const thumbnailKey = `thumb_${id}`;

  const record: ProgressImage = {
    id,
    userId: DEFAULT_USER_ID,
    localDate: params.localDate,
    habitId: params.habitId,
    category: params.category,
    tag: params.tag,
    blobKey,
    thumbnailKey,
    caption: params.caption?.trim() || undefined,
    mimeType: params.mimeType,
    sizeBytes: params.sizeBytes,
    width: params.width,
    height: params.height,
    uploadedToServer: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    revision: 1,
  };

  await db.transaction('rw', [db.mediaBlobs, db.progressImages, db.syncMetadata], async () => {
    await db.mediaBlobs.bulkPut([
      { key: blobKey, blob: params.originalBlob, mimeType: params.mimeType, createdAt: nowIso },
      { key: thumbnailKey, blob: params.thumbnailBlob, mimeType: 'image/webp', createdAt: nowIso },
    ]);
    await db.progressImages.put(record);
    await markRecordPending(record.id, 'progressImage', 1);
  });

  return record;
}

export async function updateProgressPhotoMeta(
  id: string,
  patch: Partial<Pick<ProgressImage, 'localDate' | 'caption' | 'habitId' | 'category' | 'tag'>>,
): Promise<void> {
  const existing = await db.progressImages.get(id);
  if (!existing) return;
  const nowIso = new Date().toISOString();
  const rev = nextRevision(existing);
  await db.progressImages.put({ ...existing, ...patch, updatedAt: nowIso, revision: rev });
  await markRecordPending(id, 'progressImage', rev);
}

export async function deleteProgressPhoto(id: string): Promise<void> {
  const existing = await db.progressImages.get(id);
  if (!existing) return;
  const nowIso = new Date().toISOString();
  const rev = nextRevision(existing);
  await db.transaction('rw', [db.progressImages, db.mediaBlobs, db.syncMetadata], async () => {
    await db.progressImages.put({ ...existing, deletedAt: nowIso, updatedAt: nowIso, revision: rev });
    await db.mediaBlobs.bulkDelete([existing.blobKey, existing.thumbnailKey]);
    await markRecordPending(id, 'progressImage', rev, nowIso);
  });
}

export async function saveWeeklyReview(input: Omit<WeeklyReview, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'revision'>): Promise<WeeklyReview> {
  const existing = await db.weeklyReviews
    .filter((r) => !r.deletedAt && r.weekStartDate === input.weekStartDate)
    .first();
  const nowIso = new Date().toISOString();
  const rev = nextRevision(existing);
  const record: WeeklyReview = {
    id: existing?.id ?? createId('wrev'),
    userId: DEFAULT_USER_ID,
    ...input,
    createdAt: existing?.createdAt ?? nowIso,
    updatedAt: nowIso,
    revision: rev,
  };
  await db.weeklyReviews.put(record);
  await markRecordPending(record.id, 'weeklyReview', rev);
  return record;
}

export async function updateReminder(id: string, patch: Partial<Reminder>): Promise<void> {
  const existing = await db.reminders.get(id);
  if (!existing) return;
  const nowIso = new Date().toISOString();
  const rev = nextRevision(existing);
  await db.reminders.put({ ...existing, ...patch, updatedAt: nowIso, revision: rev });
  await markRecordPending(id, 'reminder', rev);
}

/** Explicitly removes all local data from this device (only triggered by user confirmation). */
export async function wipeLocalDatabase(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.profiles,
      db.habits,
      db.dailyLogs,
      db.supplements,
      db.supplementLogs,
      db.reminders,
      db.progressImages,
      db.mediaBlobs,
      db.weeklyReviews,
      db.syncMetadata,
      db.localBackups,
    ],
    async () => {
      await Promise.all([
        db.profiles.clear(),
        db.habits.clear(),
        db.dailyLogs.clear(),
        db.supplements.clear(),
        db.supplementLogs.clear(),
        db.reminders.clear(),
        db.progressImages.clear(),
        db.mediaBlobs.clear(),
        db.weeklyReviews.clear(),
        db.syncMetadata.clear(),
        db.localBackups.clear(),
      ]);
    },
  );
}
