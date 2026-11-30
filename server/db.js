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

if (dbPath !== ':memory:') {
  db.exec('PRAGMA journal_mode = WAL;');
}
db.exec('PRAGMA foreign_keys = ON;');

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
    is_default INTEGER DEFAULT 0,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS timer_presets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    mode TEXT NOT NULL CHECK(mode IN ('timer', 'pomodoro', 'long_timer')),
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

// Safe migration for existing databases created before is_default or 'timer' mode existed
try {
  db.exec('ALTER TABLE timezones ADD COLUMN is_default INTEGER DEFAULT 0;');
} catch {
  // Column already exists
}

try {
  const tableInfo = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'timer_presets'")
    .get();
  if (tableInfo?.sql && !tableInfo.sql.includes("'timer'")) {
    db.exec(`
      BEGIN TRANSACTION;
      CREATE TABLE timer_presets_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        mode TEXT NOT NULL CHECK(mode IN ('timer', 'pomodoro', 'long_timer')),
        duration_seconds INTEGER NOT NULL,
        short_break_seconds INTEGER DEFAULT 300,
        long_break_seconds INTEGER DEFAULT 900,
        cycles_before_long_break INTEGER DEFAULT 4,
        created_at TEXT DEFAULT (datetime('now'))
      );
      INSERT INTO timer_presets_new (id, name, mode, duration_seconds, short_break_seconds, long_break_seconds, cycles_before_long_break, created_at)
      SELECT id, name, mode, duration_seconds, short_break_seconds, long_break_seconds, cycles_before_long_break, created_at FROM timer_presets;
      DROP TABLE timer_presets;
      ALTER TABLE timer_presets_new RENAME TO timer_presets;
      COMMIT;
    `);
  }
} catch {
  // Ignore migration error if already migrated
}

function seedDefaults() {
  const defaultSettings = {
    night_mode: 'false',
    use_24h: 'false',
    show_seconds: 'true',
    auto_advance_todos: 'true',
    active_mode: 'clock',
    timer_seconds: '900',
    long_timer_seconds: '14400',
    default_timezone: 'local'
  };

  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)
  `);
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  // Seed timer presets if empty
  const presetCount = db.prepare('SELECT COUNT(*) AS count FROM timer_presets').get().count;
  if (Number(presetCount) === 0) {
    const insertPreset = db.prepare(`
      INSERT INTO timer_presets (name, mode, duration_seconds, short_break_seconds, long_break_seconds, cycles_before_long_break)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    insertPreset.run('10m Timer', 'timer', 600, 0, 0, 1);
    insertPreset.run('30m Timer', 'timer', 1800, 0, 0, 1);
    insertPreset.run('Classic (25m)', 'pomodoro', 1500, 300, 900, 4);
    insertPreset.run('Deep Flow (50m)', 'pomodoro', 3000, 600, 1200, 3);
    insertPreset.run('4-Hour Marathon', 'long_timer', 14400, 0, 0, 1);
    insertPreset.run('2-Hour Block', 'long_timer', 7200, 0, 0, 1);
  }
}

seedDefaults();

export default db;
