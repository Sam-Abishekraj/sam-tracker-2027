import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const PHOTOS_DIR = path.join(DATA_DIR, 'photos');
fs.mkdirSync(PHOTOS_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'sam-tracker.sqlite');
export const db = new DatabaseSync(DB_PATH);
export { PHOTOS_DIR };

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sync_records (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    entity_type TEXT NOT NULL,
    record_id TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    updated_at TEXT NOT NULL,
    deleted_at TEXT,
    payload_json TEXT NOT NULL,
    PRIMARY KEY (user_id, entity_type, record_id)
  );

  CREATE TABLE IF NOT EXISTS push_subscriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint TEXT UNIQUE NOT NULL,
    subscription_json TEXT NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS private_photos (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blob_key TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    file_path TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
`);

export function mergeAndUpsertSyncRecord(userId, entityType, record) {
  if (!record || typeof record.id !== 'string') return null;
  const existing = db
    .prepare('SELECT revision, updated_at, deleted_at, payload_json FROM sync_records WHERE user_id = ? AND entity_type = ? AND record_id = ?')
    .get(userId, entityType, record.id);

  const incomingRev = Number(record.revision ?? 1);
  const incomingTime = Date.parse(record.updatedAt || '') || 0;

  if (existing) {
    const existingRev = Number(existing.revision ?? 0);
    const existingTime = Date.parse(existing.updated_at || '') || 0;
    if (existingRev > incomingRev || (existingRev === incomingRev && existingTime > incomingTime)) {
      return JSON.parse(existing.payload_json);
    }
    if (existingRev === incomingRev && existingTime === incomingTime && existing.deleted_at && !record.deletedAt) {
      return JSON.parse(existing.payload_json);
    }
  }

  db.prepare(`
    INSERT INTO sync_records (user_id, entity_type, record_id, revision, updated_at, deleted_at, payload_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, entity_type, record_id) DO UPDATE SET
      revision = excluded.revision,
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at,
      payload_json = excluded.payload_json
  `).run(
    userId,
    entityType,
    record.id,
    incomingRev,
    record.updatedAt || new Date().toISOString(),
    record.deletedAt || null,
    JSON.stringify(record),
  );
  return record;
}

export function getAllUserSyncData(userId) {
  const rows = db
    .prepare('SELECT entity_type, payload_json FROM sync_records WHERE user_id = ?')
    .all(userId);

  const data = {
    profile: undefined,
    habits: [],
    dailyLogs: [],
    supplements: [],
    supplementLogs: [],
    reminders: [],
    progressImages: [],
    weeklyReviews: [],
  };

  for (const row of rows) {
    const parsed = JSON.parse(row.payload_json);
    if (row.entity_type === 'profile') data.profile = parsed;
    else if (row.entity_type === 'habit') data.habits.push(parsed);
    else if (row.entity_type === 'dailyLog') data.dailyLogs.push(parsed);
    else if (row.entity_type === 'supplement') data.supplements.push(parsed);
    else if (row.entity_type === 'supplementLog') data.supplementLogs.push(parsed);
    else if (row.entity_type === 'reminder') data.reminders.push(parsed);
    else if (row.entity_type === 'progressImage') data.progressImages.push(parsed);
    else if (row.entity_type === 'weeklyReview') data.weeklyReviews.push(parsed);
  }
  return data;
}
