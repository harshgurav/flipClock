import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, '..', 'data');
const dbPath = process.env.DB_PATH || path.join(dataDir, 'flipclock.db');

if (dbPath !== ':memory:' && !fs.existsSync(path.dirname(dbPath))) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
}

const db = new DatabaseSync(dbPath);

// Enable WAL mode (for file DBs) and foreign keys
if (dbPath !== ':memory:') {
  db.exec('PRAGMA journal_mode = WAL;');
}
db.exec('PRAGMA foreign_keys = ON;');

// Initialize tables
db.exec(`
  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS timezones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    label TEXT NOT NULL,
    city TEXT NOT NULL,
    iana_zone TEXT NOT NULL,
    notes TEXT DEFAULT '',
    is_pinned INTEGER DEFAULT 0,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS timer_presets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    mode TEXT NOT NULL CHECK(mode IN ('pomodoro', 'long_timer')),
    duration_seconds INTEGER NOT NULL,
    short_break_seconds INTEGER DEFAULT 300,
    long_break_seconds INTEGER DEFAULT 900,
    cycles_before_long_break INTEGER DEFAULT 4,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS timed_todos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    notes TEXT DEFAULT '',
    allocated_seconds INTEGER NOT NULL,
    remaining_seconds INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'active', 'paused', 'completed')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low', 'medium', 'high')),
    sort_order INTEGER DEFAULT 0,
    completed_at TEXT DEFAULT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sound_mixes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT DEFAULT '',
    channels_json TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS focus_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mode TEXT NOT NULL,
    label TEXT NOT NULL,
    planned_seconds INTEGER NOT NULL,
    actual_seconds INTEGER NOT NULL,
    completed_todos_count INTEGER DEFAULT 0,
    notes TEXT DEFAULT '',
    created_at TEXT DEFAULT (datetime('now'))
  );
`);

function seedDefaults() {
  // Default settings
  const defaultSettings = {
    night_mode: 'false',
    use_24h: 'false',
    show_seconds: 'true',
    auto_advance_todos: 'true',
    active_mode: 'clock',
    long_timer_seconds: '14400'
  };

  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)
  `);
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  // Seed world timezones if empty
  const tzCount = db.prepare('SELECT COUNT(*) AS count FROM timezones').get().count;
  if (Number(tzCount) === 0) {
    const insertTz = db.prepare(`
      INSERT INTO timezones (label, city, iana_zone, notes, is_pinned, sort_order)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertTz.run('Tokyo', 'Tokyo, Japan', 'Asia/Tokyo', 'Design & Horology Hub', 1, 1);
    insertTz.run('London', 'London, UK', 'Europe/London', 'GMT / BST Reference', 1, 2);
    insertTz.run('New York', 'New York, USA', 'America/New_York', 'US East Coast', 1, 3);
    insertTz.run('Zurich', 'Zurich, Switzerland', 'Europe/Zurich', 'Swiss Watchmaking', 0, 4);
  }

  // Seed timer presets if empty
  const presetCount = db.prepare('SELECT COUNT(*) AS count FROM timer_presets').get().count;
  if (Number(presetCount) === 0) {
    const insertPreset = db.prepare(`
      INSERT INTO timer_presets (name, mode, duration_seconds, short_break_seconds, long_break_seconds, cycles_before_long_break)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertPreset.run('Classic Pomodoro (25/5)', 'pomodoro', 1500, 300, 900, 4);
    insertPreset.run('Deep Flow (50/10)', 'pomodoro', 3000, 600, 1200, 3);
    insertPreset.run('Quick Sprint (15/3)', 'pomodoro', 900, 180, 600, 4);
    insertPreset.run('4-Hour Deep Marathon', 'long_timer', 14400, 0, 0, 1);
    insertPreset.run('2-Hour Study Block', 'long_timer', 7200, 0, 0, 1);
    insertPreset.run('90-Min Ultradian Cycle', 'long_timer', 5400, 0, 0, 1);
  }

  // Seed sample timed todos for a 4-hour block if empty
  const todoCount = db.prepare('SELECT COUNT(*) AS count FROM timed_todos').get().count;
  if (Number(todoCount) === 0) {
    const insertTodo = db.prepare(`
      INSERT INTO timed_todos (title, notes, allocated_seconds, remaining_seconds, status, priority, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    insertTodo.run('Architecture & Spec Review', 'Outline database schema & edge cases', 2700, 2700, 'pending', 'high', 1);
    insertTodo.run('Core Feature Implementation', 'Deep uninterrupted coding block', 5400, 5400, 'pending', 'high', 2);
    insertTodo.run('Rest & Stretch Break', 'Step away from screen, hydrate', 900, 900, 'pending', 'low', 3);
    insertTodo.run('Testing, Polish & Documentation', 'Verify CRUD flows & UI states', 3600, 3600, 'pending', 'medium', 4);
  }

  // Seed curated ambient sound mixes if empty
  const mixCount = db.prepare('SELECT COUNT(*) AS count FROM sound_mixes').get().count;
  if (Number(mixCount) === 0) {
    const insertMix = db.prepare(`
      INSERT INTO sound_mixes (name, description, channels_json)
      VALUES (?, ?, ?)
    `);
    insertMix.run(
      'Midnight Rain & Study',
      'Steady rain against glass with warm brown noise',
      JSON.stringify({ white: 0, brown: 0.25, rain: 0.65, thunder: 0.18, wind: 0.1, fire: 0, tick: 0, drone: 0 })
    );
    insertMix.run(
      'Watchmaker’s Atelier',
      'Subtle mechanical escapement tick with cozy hearth',
      JSON.stringify({ white: 0, brown: 0.15, rain: 0.2, thunder: 0, wind: 0, fire: 0.45, tick: 0.35, drone: 0 })
    );
    insertMix.run(
      'Pure White & Brown Shield',
      'Noise masking for loud environments',
      JSON.stringify({ white: 0.28, brown: 0.55, rain: 0, thunder: 0, wind: 0, fire: 0, tick: 0, drone: 0.15 })
    );
    insertMix.run(
      'Stormy Mountain Cabin',
      'Rolling thunder, pine wind, and warm fireplace crackle',
      JSON.stringify({ white: 0, brown: 0.15, rain: 0.5, thunder: 0.4, wind: 0.35, fire: 0.45, tick: 0, drone: 0 })
    );
  }
}

seedDefaults();

export default db;
