import { db, DEFAULT_USER_ID } from '@/db/database';
import { api, type SyncPayload } from './api';
import { mergeCollections, mergeRecord } from '@/lib/sync';
import { useAppStore } from '@/stores/useAppStore';

export async function gatherLocalSyncPayload(): Promise<SyncPayload> {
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
  return {
    profile,
    habits,
    dailyLogs,
    supplements,
    supplementLogs,
    reminders,
    progressImages,
    weeklyReviews,
  };
}

/**
 * Conflict-aware bidirectional sync:
 * - Pushes local records to the optional backend
 * - Merges server response back into IndexedDB using revision/timestamp LWW + tombstones
 * - Never clears IndexedDB on error or logout
 */
export async function syncWithServer(mode: 'merge' | 'restore_remote' = 'merge'): Promise<{
  ok: boolean;
  localWins: number;
  remoteWins: number;
}> {
  const store = useAppStore.getState();
  if (!navigator.onLine) {
    store.setSyncStatus('offline', 'Offline — changes are saved safely on this device.');
    return { ok: false, localWins: 0, remoteWins: 0 };
  }

  store.setSyncStatus('syncing', null);
  try {
    let serverData: SyncPayload;
    let localWins = 0;
    let remoteWins = 0;

    if (mode === 'restore_remote') {
      const res = await api.pullSync();
      serverData = res.data;
    } else {
      const local = await gatherLocalSyncPayload();
      const res = await api.pushSync(local);
      serverData = res.data;
    }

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

    const mergedProfile =
      mode === 'restore_remote' && serverData.profile
        ? serverData.profile
        : mergeRecord(localProfile, serverData.profile) ?? localProfile;

    const mHabits =
      mode === 'restore_remote'
        ? { merged: serverData.habits, localWins: 0, remoteWins: serverData.habits.length }
        : mergeCollections(localHabits, serverData.habits);
    const mLogs =
      mode === 'restore_remote'
        ? { merged: serverData.dailyLogs, localWins: 0, remoteWins: serverData.dailyLogs.length }
        : mergeCollections(localLogs, serverData.dailyLogs);
    const mSupps =
      mode === 'restore_remote'
        ? { merged: serverData.supplements, localWins: 0, remoteWins: serverData.supplements.length }
        : mergeCollections(localSupps, serverData.supplements);
    const mSuppLogs =
      mode === 'restore_remote'
        ? { merged: serverData.supplementLogs, localWins: 0, remoteWins: serverData.supplementLogs.length }
        : mergeCollections(localSuppLogs, serverData.supplementLogs);
    const mRems =
      mode === 'restore_remote'
        ? { merged: serverData.reminders, localWins: 0, remoteWins: serverData.reminders.length }
        : mergeCollections(localRems, serverData.reminders);
    const mImgs =
      mode === 'restore_remote'
        ? { merged: serverData.progressImages, localWins: 0, remoteWins: serverData.progressImages.length }
        : mergeCollections(localImgs, serverData.progressImages);
    const mReviews =
      mode === 'restore_remote'
        ? { merged: serverData.weeklyReviews, localWins: 0, remoteWins: serverData.weeklyReviews.length }
        : mergeCollections(localReviews, serverData.weeklyReviews);

    localWins =
      mHabits.localWins +
      mLogs.localWins +
      mSupps.localWins +
      mSuppLogs.localWins +
      mRems.localWins +
      mImgs.localWins +
      mReviews.localWins;
    remoteWins =
      mHabits.remoteWins +
      mLogs.remoteWins +
      mSupps.remoteWins +
      mSuppLogs.remoteWins +
      mRems.remoteWins +
      mImgs.remoteWins +
      mReviews.remoteWins;

    const syncedAt = new Date().toISOString();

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
        db.syncMetadata,
      ],
      async () => {
        if (mergedProfile) {
          await db.profiles.put({
            ...mergedProfile,
            preferences: { ...mergedProfile.preferences, lastSyncedAt: syncedAt },
          });
        }
        if (mHabits.merged.length) await db.habits.bulkPut(mHabits.merged);
        if (mLogs.merged.length) await db.dailyLogs.bulkPut(mLogs.merged);
        if (mSupps.merged.length) await db.supplements.bulkPut(mSupps.merged);
        if (mSuppLogs.merged.length) await db.supplementLogs.bulkPut(mSuppLogs.merged);
        if (mRems.merged.length) await db.reminders.bulkPut(mRems.merged);
        if (mImgs.merged.length) await db.progressImages.bulkPut(mImgs.merged);
        if (mReviews.merged.length) await db.weeklyReviews.bulkPut(mReviews.merged);
        await db.syncMetadata.toCollection().modify({ syncStatus: 'synced' });
      },
    );

    // Upload photos only when explicitly enabled
    if (mergedProfile?.preferences.uploadPhotosOnSync) {
      const pendingPhotos = await db.progressImages
        .filter((img) => !img.deletedAt && !img.uploadedToServer)
        .toArray();
      for (const img of pendingPhotos) {
        const blobRec = await db.mediaBlobs.get(img.blobKey);
        if (!blobRec) continue;
        try {
          await api.uploadPhoto(img.id, img.blobKey, blobRec.blob, blobRec.mimeType);
          await db.progressImages.update(img.id, { uploadedToServer: true });
        } catch {
          // leave uploadedToServer false so it retries later
        }
      }
    }

    store.setSyncStatus('synced', null, syncedAt);
    return { ok: true, localWins, remoteWins };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sync failed';
    store.setSyncStatus('error', message);
    return { ok: false, localWins: 0, remoteWins: 0 };
  }
}
