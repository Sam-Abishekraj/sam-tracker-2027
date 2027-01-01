export interface SyncableRecord {
  id: string;
  updatedAt: string;
  revision: number;
  deletedAt?: string;
}

/**
 * Pure conflict-aware merge (Last-Write-Wins by revision, breaking ties by updatedAt timestamp).
 * Preserves tombstones (deletedAt) so deleted records do not silently reappear after sync.
 */
export function mergeRecord<T extends SyncableRecord>(local: T | undefined, remote: T | undefined): T | undefined {
  if (!local) return remote;
  if (!remote) return local;

  const localRev = local.revision ?? 0;
  const remoteRev = remote.revision ?? 0;

  if (localRev > remoteRev) return local;
  if (remoteRev > localRev) return remote;

  const localTime = Date.parse(local.updatedAt) || 0;
  const remoteTime = Date.parse(remote.updatedAt) || 0;

  if (localTime > remoteTime) return local;
  if (remoteTime > localTime) return remote;

  // Deterministic tie-breaker: prefer tombstone if timestamps and revisions match
  if (local.deletedAt && !remote.deletedAt) return local;
  if (remote.deletedAt && !local.deletedAt) return remote;

  return local;
}

/** Merges two arrays of syncable records by ID using mergeRecord. */
export function mergeCollections<T extends SyncableRecord>(
  localItems: T[],
  remoteItems: T[],
): { merged: T[]; localWins: number; remoteWins: number } {
  const map = new Map<string, T>();
  let localWins = 0;
  let remoteWins = 0;

  for (const item of localItems) {
    map.set(item.id, item);
  }

  for (const remote of remoteItems) {
    const local = map.get(remote.id);
    if (!local) {
      map.set(remote.id, remote);
      remoteWins += 1;
      continue;
    }
    const winner = mergeRecord(local, remote);
    if (winner === remote && winner !== local) {
      map.set(remote.id, remote);
      remoteWins += 1;
    } else if (winner === local && (local.revision !== remote.revision || local.updatedAt !== remote.updatedAt)) {
      localWins += 1;
    }
  }

  return { merged: Array.from(map.values()), localWins, remoteWins };
}

export function nextRevision(current?: { revision?: number }): number {
  return (current?.revision ?? 0) + 1;
}
