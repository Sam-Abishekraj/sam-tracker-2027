import { db, DEFAULT_USER_ID } from '@/db/database';
import { base64ToBlob, blobToBase64 } from './images';
import { mergeCollections, mergeRecord } from './sync';
import { validateExportBundle } from './validation';
import type { AppExportBundle } from '@/types';

const SCHEMA_VERSION = 1;
const MAX_LOCAL_BACKUPS = 5;

export async function buildExportBundle(includeImages = true): Promise<AppExportBundle> {
  const [profile, habits, dailyLogs, supplements, supplementLogs, reminders, progressImages, weeklyReviews] =
    await Promise.all([
      db.profiles.get(DEFAULT_USER_ID),
      db.habits.toArray(),
      db.dailyLogs.toArray(),
      db.supplements.toArray(),
      db.supplementLogs.toArray(),
      db.reminders.toArray(),
      db.progressImages.toArray(),
      db.weeklyReviews.toArray(),
    ]);

  if (!profile) {
    throw new Error('No user profile found to export.');
  }

  let mediaBase64: Record<string, { mimeType: string; data: string }> | undefined;
  if (includeImages && progressImages.length > 0) {
    mediaBase64 = {};
    const activeImages = progressImages.filter((i) => !i.deletedAt);
    for (const img of activeImages) {
      const orig = await db.mediaBlobs.get(img.blobKey);
      if (orig) {
        mediaBase64[img.blobKey] = {
          mimeType: orig.mimeType,
          data: await blobToBase64(orig.blob),
        };
      }
      const thumb = await db.mediaBlobs.get(img.thumbnailKey);
      if (thumb) {
        mediaBase64[img.thumbnailKey] = {
          mimeType: thumb.mimeType,
          data: await blobToBase64(thumb.blob),
        };
      }
    }
  }

  return {
    app: 'SAM_TRACKER_2027',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    includesImages: includeImages,
    profile,
    habits,
    dailyLogs,
    supplements,
    supplementLogs,
    reminders,
    progressImages,
    weeklyReviews,
    mediaBase64,
  };
}

export async function downloadExportFile(includeImages = true): Promise<{ filename: string; bytes: number }> {
  const bundle = await buildExportBundle(includeImages);
  const json = JSON.stringify(bundle);
  const blob = new Blob([json], { type: 'application/json' });
  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `sam-tracker-2027-backup-${includeImages ? 'full' : 'data'}-${datePart}.json`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { filename, bytes: blob.size };
}

export interface ImportSummary {
  habits: number;
  dailyLogs: number;
  supplements: number;
  supplementLogs: number;
  reminders: number;
  images: number;
  weeklyReviews: number;
  mediaBlobsRestored: number;
}

export async function importExportBundle(
  jsonText: string,
  mode: 'merge' | 'replace' = 'merge',
): Promise<ImportSummary> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('The selected file is not valid JSON.');
  }

  const check = validateExportBundle(parsed);
  if (!check.valid || !check.bundle) {
    throw new Error(check.error || 'Invalid backup file.');
  }
  const bundle = check.bundle;

  if (mode === 'replace') {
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
        db.weeklyReviews,
        db.mediaBlobs,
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
          db.weeklyReviews.clear(),
          ...(bundle.includesImages && bundle.mediaBase64 ? [db.mediaBlobs.clear()] : []),
        ]);

        await db.profiles.put(bundle.profile);
        if (bundle.habits?.length) await db.habits.bulkPut(bundle.habits);
        if (bundle.dailyLogs?.length) await db.dailyLogs.bulkPut(bundle.dailyLogs);
        if (bundle.supplements?.length) await db.supplements.bulkPut(bundle.supplements);
        if (bundle.supplementLogs?.length) await db.supplementLogs.bulkPut(bundle.supplementLogs);
        if (bundle.reminders?.length) await db.reminders.bulkPut(bundle.reminders);
        if (bundle.progressImages?.length) await db.progressImages.bulkPut(bundle.progressImages);
        if (bundle.weeklyReviews?.length) await db.weeklyReviews.bulkPut(bundle.weeklyReviews);
      },
    );
  } else {
    const [
      localProfile,
      localHabits,
      localLogs,
      localSupps,
      localSuppLogs,
      localRems,
      localImgs,
      localReviews,
    ] = await Promise.all([
      db.profiles.get(DEFAULT_USER_ID),
      db.habits.toArray(),
      db.dailyLogs.toArray(),
      db.supplements.toArray(),
      db.supplementLogs.toArray(),
      db.reminders.toArray(),
      db.progressImages.toArray(),
      db.weeklyReviews.toArray(),
    ]);

    const mergedProfile = mergeRecord(localProfile, bundle.profile) ?? bundle.profile;
    const mergedHabits = mergeCollections(localHabits, bundle.habits ?? []).merged;
    const mergedLogs = mergeCollections(localLogs, bundle.dailyLogs ?? []).merged;
    const mergedSupps = mergeCollections(localSupps, bundle.supplements ?? []).merged;
    const mergedSuppLogs = mergeCollections(localSuppLogs, bundle.supplementLogs ?? []).merged;
    const mergedRems = mergeCollections(localRems, bundle.reminders ?? []).merged;
    const mergedImgs = mergeCollections(localImgs, bundle.progressImages ?? []).merged;
    const mergedReviews = mergeCollections(localReviews, bundle.weeklyReviews ?? []).merged;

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
        db.weeklyReviews,
      ],
      async () => {
        await db.profiles.put(mergedProfile);
        await db.habits.bulkPut(mergedHabits);
        await db.dailyLogs.bulkPut(mergedLogs);
        await db.supplements.bulkPut(mergedSupps);
        await db.supplementLogs.bulkPut(mergedSuppLogs);
        await db.reminders.bulkPut(mergedRems);
        await db.progressImages.bulkPut(mergedImgs);
        await db.weeklyReviews.bulkPut(mergedReviews);
      },
    );
  }

  let mediaBlobsRestored = 0;
  if (bundle.mediaBase64) {
    for (const [key, item] of Object.entries(bundle.mediaBase64)) {
      const existing = mode === 'merge' ? await db.mediaBlobs.get(key) : undefined;
      if (!existing) {
        const blob = base64ToBlob(item.data, item.mimeType);
        await db.mediaBlobs.put({
          key,
          blob,
          mimeType: item.mimeType,
          createdAt: new Date().toISOString(),
        });
        mediaBlobsRestored += 1;
      }
    }
  }

  return {
    habits: bundle.habits?.length ?? 0,
    dailyLogs: bundle.dailyLogs?.length ?? 0,
    supplements: bundle.supplements?.length ?? 0,
    supplementLogs: bundle.supplementLogs?.length ?? 0,
    reminders: bundle.reminders?.length ?? 0,
    images: bundle.progressImages?.length ?? 0,
    weeklyReviews: bundle.weeklyReviews?.length ?? 0,
    mediaBlobsRestored,
  };
}

/** Creates a lightweight automatic local JSON snapshot (metadata only) inside IndexedDB. */
export async function createLocalBackupSnapshot(): Promise<void> {
  const bundle = await buildExportBundle(false);
  const json = JSON.stringify(bundle);
  const id = `snap_${Date.now()}`;
  const recordCount =
    bundle.habits.length +
    bundle.dailyLogs.length +
    bundle.supplements.length +
    bundle.supplementLogs.length +
    bundle.reminders.length +
    bundle.progressImages.length +
    bundle.weeklyReviews.length;

  await db.localBackups.put({
    id,
    createdAt: bundle.exportedAt,
    sizeBytes: new Blob([json]).size,
    recordCount,
    payloadJson: json,
  });

  // Retain only newest MAX_LOCAL_BACKUPS snapshots
  const all = await db.localBackups.orderBy('createdAt').reverse().toArray();
  if (all.length > MAX_LOCAL_BACKUPS) {
    await db.localBackups.bulkDelete(all.slice(MAX_LOCAL_BACKUPS).map((b) => b.id));
  }

  const profile = await db.profiles.get(DEFAULT_USER_ID);
  if (profile) {
    await db.profiles.put({
      ...profile,
      preferences: { ...profile.preferences, lastLocalBackupAt: bundle.exportedAt },
      updatedAt: new Date().toISOString(),
    });
  }
}
