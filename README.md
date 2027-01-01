# SAM TRACKER — 2027

A private, mobile-first, offline-first personal progress tracker PWA for 2027. Inspired by open-source self-hosted minimalism (architecturally referenced from openGym, implemented independently under MIT).

## Features

- **Local-First & Offline-First:** Powered by IndexedDB (Dexie.js). Works offline after first load. Refreshing, closing the browser, or signing out never silently deletes your local data.
- **Today Command Centre:** Live local clock, greeting, progress ring, next upcoming reminder with countdown, supplement quick actions, and category-grouped checklist with one-tap complete, skip, note, and photo.
- **Weekly Tracker:** Mobile-friendly weekly habit grid (horizontally scrollable with sticky task column **plus** a task-first card toggle), Monday/Sunday start toggle, distinct `Done` / `Rest` / `Skipped` / `Missed` / `Off` states, and full habit editing/reordering/archiving.
- **Calendar & Private Progress Photos:** Month, week, and day views with completion indicators and rest markers. Camera/gallery uploads validated by MIME type and magic bytes, stored as original blobs + thumbnails in IndexedDB, with day/week/month/year timeline filters and opt-in before/after comparison.
- **Supplements & Sleep Reminders:** Pre-seeded editable schedule:
  - Fish oil — Daily, 2:00 PM
  - Magnesium — Daily, 9:30 PM
  - Vitamin D — Every Thursday, 1:00 PM
  - Sleep wind-down — 10:45 PM before an 11:00 PM target (configurable)
- **Insights, Rewards & Healthy Gamification:** Real-data Recharts analytics (zero fabricated data), 2027 consistency heatmap, fair streaks (rest days pause without breaking), transparent weekly points, reward tiers, weekly reflection review, and an optional **Obsession Score (Momentum)** card you can hide in Settings.
- **Backup, Export/Import & Optional Sync:** One-click JSON export/import (records-only or full with embedded photos), automatic local snapshots, and an optional self-hosted Node.js + SQLite (`node:sqlite`) backend with scrypt password hashing, HttpOnly session cookies, conflict-aware revision merging, tombstones, and private owner-enforced photo storage.

## Quick Start

```bash
cd sam-tracker
npm install
npm run dev
```

Open `http://localhost:5173`.

### Run tests & production build

```bash
npm test
npm run build
```

### Run optional sync backend locally

```bash
npm run server
```

By default the backend listens on `http://localhost:8787` and stores SQLite data + private photos under `./data/`.

### Self-host with Docker Compose

```bash
docker compose up -d --build
```

Then visit `http://localhost:8787` (place behind an HTTPS reverse proxy like Caddy or Nginx for installability and Web Push on mobile).

## Important Notes on Browser Notifications & Storage

- **Storage vs Backup:** IndexedDB persists data on your device across refreshes, restarts, and sign-outs. However, clearing browser site data or OS cleanup tools can still remove local storage. Export periodic JSON backups or enable optional server sync.
- **Logout safety:** Signing out offers explicit choices: **Keep data on this device** (default) or **Remove this device's local copy**.
- **Notification limits:** Browsers cannot guarantee alarm-clock-level delivery on every OS. Background Web Push requires HTTPS, notification permission, OS battery allowance, and (on iPhone/iPad) installing SAM TRACKER to the Home Screen first. While no push backend is connected, reminders honestly fall back to in-app alerts when the app is open.
- **Health disclaimer:** Default habits and supplement schedules are editable user-requested tracking defaults—not medical advice or dosage recommendations.

## License

MIT
