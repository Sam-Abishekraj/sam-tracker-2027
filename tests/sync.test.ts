import { describe, expect, it } from 'vitest';
import { mergeCollections, mergeRecord } from '@/lib/sync';

describe('conflict-aware sync merge', () => {
  it('prefers higher revision over older revision', () => {
    const local = { id: 'a', updatedAt: '2027-01-01T10:00:00.000Z', revision: 3, val: 'newer' };
    const remote = { id: 'a', updatedAt: '2027-01-01T12:00:00.000Z', revision: 2, val: 'older' };
    expect(mergeRecord(local, remote)?.val).toBe('newer');
  });

  it('breaks equal-revision ties by latest updatedAt timestamp', () => {
    const local = { id: 'a', updatedAt: '2027-01-01T10:00:00.000Z', revision: 2, val: 'older' };
    const remote = { id: 'a', updatedAt: '2027-01-01T11:00:00.000Z', revision: 2, val: 'newer' };
    expect(mergeRecord(local, remote)?.val).toBe('newer');
  });

  it('preserves tombstones so deleted records do not reappear', () => {
    const local: { id: string; updatedAt: string; revision: number; deletedAt?: string } = {
      id: 'a',
      updatedAt: '2027-01-01T10:00:00.000Z',
      revision: 2,
    };
    const remote = {
      id: 'a',
      updatedAt: '2027-01-01T10:00:00.000Z',
      revision: 2,
      deletedAt: '2027-01-01T10:00:00.000Z',
    };
    expect(mergeRecord(local, remote)?.deletedAt).toBeDefined();
  });

  it('merges collections cleanly without dropping unique local items', () => {
    const local = [
      { id: '1', updatedAt: '2027-01-01T10:00:00.000Z', revision: 2 },
      { id: '2', updatedAt: '2027-01-01T10:00:00.000Z', revision: 1 },
    ];
    const remote = [
      { id: '1', updatedAt: '2027-01-01T09:00:00.000Z', revision: 1 },
      { id: '3', updatedAt: '2027-01-01T10:00:00.000Z', revision: 1 },
    ];
    const result = mergeCollections(local, remote);
    expect(result.merged).toHaveLength(3);
    expect(result.localWins).toBe(1);
    expect(result.remoteWins).toBe(1);
  });
});
