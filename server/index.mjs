import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { db, getAllUserSyncData, mergeAndUpsertSyncRecord, PHOTOS_DIR } from './db.mjs';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  createSession,
  deleteSession,
  getAuthenticatedUser,
  hashPassword,
  verifyPassword,
} from './auth.mjs';

const PORT = Number(process.env.PORT || 8787);
const DIST_DIR = path.resolve(process.cwd(), 'dist');
const MAX_JSON_BYTES = 10 * 1024 * 1024;
const MAX_PHOTO_BYTES = 12 * 1024 * 1024;
const VAPID_PUBLIC_KEY = process.env.VAPID_PUBLIC_KEY || '';
const VAPID_PRIVATE_KEY = process.env.VAPID_PRIVATE_KEY || '';

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, data, headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(JSON.stringify(data));
}

function readBodyBuffer(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJson(req) {
  const buf = await readBodyBuffer(req, MAX_JSON_BYTES);
  if (!buf.length) return {};
  return JSON.parse(buf.toString('utf8'));
}

function detectImageMime(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) return 'image/png';
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) return 'image/webp';
  return null;
}

function parseMultipart(buffer, contentType) {
  const match = /boundary=([^;]+)/i.exec(contentType || '');
  if (!match) return null;
  const boundary = `--${match[1].replace(/^"|"$/g, '')}`;
  const sep = Buffer.from(boundary);
  const parts = [];
  let start = buffer.indexOf(sep);
  while (start !== -1) {
    start += sep.length;
    if (buffer.subarray(start, start + 2).toString() === '--') break;
    if (buffer.subarray(start, start + 2).toString() === '\r\n') start += 2;
    const next = buffer.indexOf(sep, start);
    if (next === -1) break;
    let part = buffer.subarray(start, next);
    if (part.subarray(part.length - 2).toString() === '\r\n') part = part.subarray(0, part.length - 2);
    const headerEnd = part.indexOf('\r\n\r\n');
    if (headerEnd !== -1) {
      const headers = part.subarray(0, headerEnd).toString('utf8');
      const body = part.subarray(headerEnd + 4);
      const nameMatch = /name="([^"]+)"/i.exec(headers);
      if (nameMatch) {
        parts.push({ name: nameMatch[1], headers, body });
      }
    }
    start = next;
  }
  return parts;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  try {
    // Health
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        pushConfigured: Boolean(VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY),
        vapidPublicKey: VAPID_PUBLIC_KEY || undefined,
        serverTime: new Date().toISOString(),
      });
    }

    // Auth: me
    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const user = getAuthenticatedUser(req);
      if (!user) return sendJson(res, 200, { account: null });
      return sendJson(res, 200, {
        account: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          createdAt: user.createdAt,
        },
      });
    }

    // Auth: register
    if (pathname === '/api/auth/register' && req.method === 'POST') {
      const body = await readJson(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const displayName = String(body.displayName || 'Sam').trim().slice(0, 60) || 'Sam';
      if (!email.includes('@') || email.length > 180) {
        return sendJson(res, 400, { error: 'Please provide a valid email address.' });
      }
      if (password.length < 8 || password.length > 200) {
        return sendJson(res, 400, { error: 'Password must be at least 8 characters.' });
      }
      const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
      if (existing) {
        return sendJson(res, 409, { error: 'An account with this email already exists.' });
      }
      const id = `usr_${crypto.randomUUID()}`;
      const createdAt = new Date().toISOString();
      db.prepare('INSERT INTO users (id, email, display_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)').run(
        id,
        email,
        displayName,
        hashPassword(password),
        createdAt,
      );
      const { token } = createSession(id);
      return sendJson(
        res,
        201,
        { account: { id, email, displayName, createdAt } },
        { 'Set-Cookie': buildSessionCookie(token) },
      );
    }

    // Auth: login
    if (pathname === '/api/auth/login' && req.method === 'POST') {
      const body = await readJson(req);
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');
      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      if (!user || !verifyPassword(password, user.password_hash)) {
        return sendJson(res, 401, { error: 'Invalid email or password.' });
      }
      const { token } = createSession(user.id);
      return sendJson(
        res,
        200,
        {
          account: {
            id: user.id,
            email: user.email,
            displayName: user.display_name,
            createdAt: user.created_at,
          },
        },
        { 'Set-Cookie': buildSessionCookie(token) },
      );
    }

    // Auth: logout
    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      const user = getAuthenticatedUser(req);
      if (user) deleteSession(user.tokenHash);
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildClearSessionCookie() });
    }

    // Auth: delete account and cloud data
    if (pathname === '/api/auth/account' && req.method === 'DELETE') {
      const user = getAuthenticatedUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const userPhotos = db.prepare('SELECT file_path FROM private_photos WHERE user_id = ?').all(user.id);
      for (const p of userPhotos) {
        try {
          if (fs.existsSync(p.file_path)) fs.unlinkSync(p.file_path);
        } catch {
          // ignore missing file
        }
      }
      db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
      return sendJson(res, 200, { ok: true }, { 'Set-Cookie': buildClearSessionCookie() });
    }

    // Sync: pull
    if (pathname === '/api/sync/pull' && req.method === 'GET') {
      const user = getAuthenticatedUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      return sendJson(res, 200, {
        serverTime: new Date().toISOString(),
        data: getAllUserSyncData(user.id),
      });
    }

    // Sync: push (conflict-aware revision merge)
    if (pathname === '/api/sync/push' && req.method === 'POST') {
      const user = getAuthenticatedUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const payload = await readJson(req);

      if (payload.profile) mergeAndUpsertSyncRecord(user.id, 'profile', payload.profile);
      const map = [
        ['habits', 'habit'],
        ['dailyLogs', 'dailyLog'],
        ['supplements', 'supplement'],
        ['supplementLogs', 'supplementLog'],
        ['reminders', 'reminder'],
        ['progressImages', 'progressImage'],
        ['weeklyReviews', 'weeklyReview'],
      ];
      for (const [key, entityType] of map) {
        if (Array.isArray(payload[key])) {
          for (const rec of payload[key]) {
            mergeAndUpsertSyncRecord(user.id, entityType, rec);
          }
        }
      }
      return sendJson(res, 200, {
        serverTime: new Date().toISOString(),
        data: getAllUserSyncData(user.id),
      });
    }

    // Private photo upload (magic-byte validated, authenticated owner only)
    if (pathname === '/api/photos/upload' && req.method === 'POST') {
      const user = getAuthenticatedUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const buf = await readBodyBuffer(req, MAX_PHOTO_BYTES + 64 * 1024);
      const parts = parseMultipart(buf, req.headers['content-type']);
      if (!parts) return sendJson(res, 400, { error: 'Expected multipart form upload.' });

      const imageId = parts.find((p) => p.name === 'imageId')?.body.toString('utf8').trim();
      const blobKey = parts.find((p) => p.name === 'blobKey')?.body.toString('utf8').trim();
      const filePart = parts.find((p) => p.name === 'file');
      if (!imageId || !blobKey || !filePart || filePart.body.length === 0) {
        return sendJson(res, 400, { error: 'Missing image metadata or file.' });
      }
      if (filePart.body.length > MAX_PHOTO_BYTES) {
        return sendJson(res, 413, { error: 'Image exceeds 12 MB limit.' });
      }
      const detectedMime = detectImageMime(filePart.body);
      if (!detectedMime) {
        return sendJson(res, 400, { error: 'Invalid image content (JPEG, PNG, or WebP required).' });
      }

      const safeKey = blobKey.replace(/[^a-zA-Z0-9_-]/g, '');
      const userDir = path.join(PHOTOS_DIR, user.id);
      fs.mkdirSync(userDir, { recursive: true });
      const ext = detectedMime === 'image/png' ? 'png' : detectedMime === 'image/webp' ? 'webp' : 'jpg';
      const filePath = path.join(userDir, `${safeKey}.${ext}`);
      fs.writeFileSync(filePath, filePart.body);

      db.prepare(`
        INSERT INTO private_photos (id, user_id, blob_key, mime_type, size_bytes, file_path, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET file_path = excluded.file_path, size_bytes = excluded.size_bytes
      `).run(imageId, user.id, safeKey, detectedMime, filePart.body.length, filePath, new Date().toISOString());

      return sendJson(res, 200, { ok: true, blobKey: safeKey });
    }

    // Private photo download (owner-enforced, never public!)
    if (pathname.startsWith('/api/photos/') && req.method === 'GET') {
      const user = getAuthenticatedUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const blobKey = pathname.slice('/api/photos/'.length).replace(/[^a-zA-Z0-9_-]/g, '');
      const row = db
        .prepare('SELECT file_path, mime_type FROM private_photos WHERE user_id = ? AND blob_key = ?')
        .get(user.id, blobKey);
      if (!row || !fs.existsSync(row.file_path)) {
        return sendJson(res, 404, { error: 'Photo not found.' });
      }
      res.writeHead(200, {
        'Content-Type': row.mime_type,
        'Cache-Control': 'private, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      });
      return fs.createReadStream(row.file_path).pipe(res);
    }

    // Push subscription storage
    if (pathname === '/api/push/subscribe' && req.method === 'POST') {
      const user = getAuthenticatedUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const body = await readJson(req);
      const endpoint = body?.subscription?.endpoint;
      if (!endpoint) return sendJson(res, 400, { error: 'Invalid push subscription.' });
      db.prepare(`
        INSERT INTO push_subscriptions (id, user_id, endpoint, subscription_json, timezone, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(endpoint) DO UPDATE SET
          user_id = excluded.user_id,
          subscription_json = excluded.subscription_json,
          timezone = excluded.timezone
      `).run(
        `psub_${crypto.randomUUID()}`,
        user.id,
        endpoint,
        JSON.stringify(body.subscription),
        String(body.timezone || 'UTC'),
        new Date().toISOString(),
      );
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/push/unsubscribe' && req.method === 'POST') {
      const user = getAuthenticatedUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      const body = await readJson(req);
      if (body?.endpoint) {
        db.prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?').run(user.id, body.endpoint);
      }
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/push/test' && req.method === 'POST') {
      const user = getAuthenticatedUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      if (!VAPID_PUBLIC_KEY || !VAPID_PRIVATE_KEY) {
        return sendJson(res, 503, { error: 'VAPID keys are not configured on this server.' });
      }
      // Actual Web Push dispatch requires the optional `web-push` package installed on the server
      return sendJson(res, 200, { ok: true, sent: 0, note: 'Install web-push and set VAPID keys to dispatch background pushes.' });
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'API route not found.' });
    }

    // Serve built SPA static assets in production / Docker
    if (fs.existsSync(DIST_DIR)) {
      const reqPath = pathname === '/' ? '/index.html' : pathname;
      const safeRel = path.normalize(reqPath).replace(/^(\.\.(\/|\\|$))+/, '');
      let target = path.join(DIST_DIR, safeRel);
      if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
        target = path.join(DIST_DIR, 'index.html');
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_MAP[ext] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': target.endsWith('index.html') || target.endsWith('sw.js') ? 'no-cache' : 'public, max-age=31536000, immutable',
      });
      return fs.createReadStream(target).pipe(res);
    }

    return sendJson(res, 200, { app: 'SAM TRACKER 2027 API', status: 'running' });
  } catch (err) {
    console.error('Server error:', err);
    return sendJson(res, 500, { error: 'Internal server error.' });
  }
});

server.listen(PORT, () => {
  console.log(`SAM TRACKER 2027 server listening on http://localhost:${PORT}`);
});
