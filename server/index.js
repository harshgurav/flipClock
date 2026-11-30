import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

function normalizeRow(row) {
  if (!row) return null;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = typeof v === 'bigint' ? Number(v) : v;
  }
  return out;
}

function normalizeRows(rows) {
  return rows.map(normalizeRow);
}

function isValidTimeZone(tz) {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ==========================================
// SETTINGS CRUD
// ==========================================
app.get('/api/settings', (_req, res) => {
  const rows = normalizeRows(db.prepare('SELECT key, value FROM settings').all());
  const settings = {};
  for (const r of rows) {
    settings[r.key] = r.value;
  }
  res.json(settings);
});

app.put('/api/settings', (req, res) => {
  const updates = req.body || {};
  const upsert = db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `);
  for (const [key, val] of Object.entries(updates)) {
    if (typeof key === 'string' && val !== undefined && val !== null) {
      upsert.run(key, String(val));
      if (key === 'default_timezone' && String(val) === 'local') {
        db.prepare('UPDATE timezones SET is_default = 0').run();
      }
    }
  }
  const rows = normalizeRows(db.prepare('SELECT key, value FROM settings').all());
  const settings = {};
  for (const r of rows) {
    settings[r.key] = r.value;
  }
  res.json(settings);
});

// ==========================================
// WORLD CLOCKS / TIMEZONES CRUD
// ==========================================
app.get('/api/timezones', (_req, res) => {
  const rows = normalizeRows(
    db.prepare('SELECT * FROM timezones ORDER BY is_default DESC, is_pinned DESC, sort_order ASC, id ASC').all()
  );
  res.json(rows);
});

app.post('/api/timezones', (req, res) => {
  const { label, city, iana_zone, notes = '', is_pinned = 0, is_default = 0 } = req.body || {};
  if (!label || !iana_zone) {
    return res.status(400).json({ error: 'Label and IANA timezone are required.' });
  }
  if (!isValidTimeZone(iana_zone)) {
    return res.status(400).json({ error: `Invalid IANA timezone: ${iana_zone}` });
  }
  const maxOrderRow = normalizeRow(
    db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM timezones').get()
  );
  const nextOrder = (maxOrderRow?.max_order || 0) + 1;

  if (is_default) {
    db.prepare('UPDATE timezones SET is_default = 0').run();
  }

  const info = db
    .prepare(
      `INSERT INTO timezones (label, city, iana_zone, notes, is_pinned, is_default, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      label.trim(),
      (city || label).trim(),
      iana_zone.trim(),
      notes.trim(),
      is_pinned ? 1 : 0,
      is_default ? 1 : 0,
      nextOrder
    );

  const newId = Number(info.lastInsertRowid);
  if (is_default) {
    db.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES ('default_timezone', ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    ).run(String(newId));
  }

  const created = normalizeRow(
    db.prepare('SELECT * FROM timezones WHERE id = ?').get(newId)
  );
  res.status(201).json(created);
});

app.put('/api/timezones/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = normalizeRow(db.prepare('SELECT * FROM timezones WHERE id = ?').get(id));
  if (!existing) {
    return res.status(404).json({ error: 'Timezone not found.' });
  }

  const label = req.body.label !== undefined ? String(req.body.label).trim() : existing.label;
  const city = req.body.city !== undefined ? String(req.body.city).trim() : existing.city;
  const iana_zone = req.body.iana_zone !== undefined ? String(req.body.iana_zone).trim() : existing.iana_zone;
  const notes = req.body.notes !== undefined ? String(req.body.notes).trim() : existing.notes;
  const is_pinned = req.body.is_pinned !== undefined ? (req.body.is_pinned ? 1 : 0) : existing.is_pinned;
  const is_default = req.body.is_default !== undefined ? (req.body.is_default ? 1 : 0) : existing.is_default;
  const sort_order = req.body.sort_order !== undefined ? Number(req.body.sort_order) : existing.sort_order;

  if (!label || !isValidTimeZone(iana_zone)) {
    return res.status(400).json({ error: 'Valid label and IANA timezone are required.' });
  }

  if (req.body.is_default) {
    db.prepare('UPDATE timezones SET is_default = 0 WHERE id != ?').run(id);
    db.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES ('default_timezone', ?, datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
    ).run(String(id));
  } else if (req.body.is_default === 0 && existing.is_default) {
    db.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES ('default_timezone', 'local', datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = 'local', updated_at = datetime('now')`
    ).run();
  }

  db.prepare(
    `UPDATE timezones
     SET label = ?, city = ?, iana_zone = ?, notes = ?, is_pinned = ?, is_default = ?, sort_order = ?
     WHERE id = ?`
  ).run(label, city, iana_zone, notes, is_pinned, is_default, sort_order, id);

  const updated = normalizeRow(db.prepare('SELECT * FROM timezones WHERE id = ?').get(id));
  res.json(updated);
});

app.delete('/api/timezones/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = normalizeRow(db.prepare('SELECT * FROM timezones WHERE id = ?').get(id));
  if (!existing) {
    return res.status(404).json({ error: 'Timezone not found.' });
  }
  db.prepare('DELETE FROM timezones WHERE id = ?').run(id);
  if (existing.is_default) {
    db.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES ('default_timezone', 'local', datetime('now'))
       ON CONFLICT(key) DO UPDATE SET value = 'local', updated_at = datetime('now')`
    ).run();
  }
  res.json({ deleted: true, id });
});

// ==========================================
// TIMER PRESETS CRUD (POMODORO & LONG TIMER)
// ==========================================
app.get('/api/presets', (req, res) => {
  const { mode } = req.query;
  if (mode) {
    const rows = normalizeRows(
      db.prepare('SELECT * FROM timer_presets WHERE mode = ? ORDER BY id ASC').all(String(mode))
    );
    return res.json(rows);
  }
  const rows = normalizeRows(db.prepare('SELECT * FROM timer_presets ORDER BY mode ASC, id ASC').all());
  res.json(rows);
});

app.post('/api/presets', (req, res) => {
  const {
    name,
    mode,
    duration_seconds,
    short_break_seconds = 300,
    long_break_seconds = 900,
    cycles_before_long_break = 4
  } = req.body || {};

  if (!name || !['timer', 'pomodoro', 'long_timer'].includes(mode) || !Number(duration_seconds) || Number(duration_seconds) < 5) {
    return res.status(400).json({ error: 'Valid preset name, mode, and duration (>=5s) are required.' });
  }

  const info = db
    .prepare(
      `INSERT INTO timer_presets (name, mode, duration_seconds, short_break_seconds, long_break_seconds, cycles_before_long_break)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(name).trim(),
      mode,
      Math.round(Number(duration_seconds)),
      Math.max(0, Math.round(Number(short_break_seconds))),
      Math.max(0, Math.round(Number(long_break_seconds))),
      Math.max(1, Math.round(Number(cycles_before_long_break)))
    );

  const created = normalizeRow(
    db.prepare('SELECT * FROM timer_presets WHERE id = ?').get(Number(info.lastInsertRowid))
  );
  res.status(201).json(created);
});

app.put('/api/presets/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = normalizeRow(db.prepare('SELECT * FROM timer_presets WHERE id = ?').get(id));
  if (!existing) {
    return res.status(404).json({ error: 'Preset not found.' });
  }

  const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
  const duration_seconds =
    req.body.duration_seconds !== undefined ? Math.round(Number(req.body.duration_seconds)) : existing.duration_seconds;
  const short_break_seconds =
    req.body.short_break_seconds !== undefined
      ? Math.max(0, Math.round(Number(req.body.short_break_seconds)))
      : existing.short_break_seconds;
  const long_break_seconds =
    req.body.long_break_seconds !== undefined
      ? Math.max(0, Math.round(Number(req.body.long_break_seconds)))
      : existing.long_break_seconds;
  const cycles_before_long_break =
    req.body.cycles_before_long_break !== undefined
      ? Math.max(1, Math.round(Number(req.body.cycles_before_long_break)))
      : existing.cycles_before_long_break;

  if (!name || duration_seconds < 5) {
    return res.status(400).json({ error: 'Valid name and duration (>=5s) are required.' });
  }

  db.prepare(
    `UPDATE timer_presets
     SET name = ?, duration_seconds = ?, short_break_seconds = ?, long_break_seconds = ?, cycles_before_long_break = ?
     WHERE id = ?`
  ).run(name, duration_seconds, short_break_seconds, long_break_seconds, cycles_before_long_break, id);

  const updated = normalizeRow(db.prepare('SELECT * FROM timer_presets WHERE id = ?').get(id));
  res.json(updated);
});

app.delete('/api/presets/:id', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM timer_presets WHERE id = ?').run(id);
  if (Number(info.changes) === 0) {
    return res.status(404).json({ error: 'Preset not found.' });
  }
  res.json({ deleted: true, id });
});

// ==========================================
// TIMED TODOS CRUD (FOR LONG TIMERS & TASKS)
// ==========================================
app.get('/api/todos', (_req, res) => {
  const rows = normalizeRows(
    db.prepare('SELECT * FROM timed_todos ORDER BY sort_order ASC, id ASC').all()
  );
  res.json(rows);
});

app.post('/api/todos', (req, res) => {
  const { title, notes = '', allocated_seconds = 1800, priority = 'medium' } = req.body || {};
  if (!title || !String(title).trim()) {
    return res.status(400).json({ error: 'Task title is required.' });
  }
  const alloc = Math.max(60, Math.round(Number(allocated_seconds) || 1800));
  const validPriority = ['low', 'medium', 'high'].includes(priority) ? priority : 'medium';

  const maxOrderRow = normalizeRow(
    db.prepare('SELECT COALESCE(MAX(sort_order), 0) AS max_order FROM timed_todos').get()
  );
  const nextOrder = (maxOrderRow?.max_order || 0) + 1;

  const info = db
    .prepare(
      `INSERT INTO timed_todos (title, notes, allocated_seconds, remaining_seconds, status, priority, sort_order)
       VALUES (?, ?, ?, ?, 'pending', ?, ?)`
    )
    .run(String(title).trim(), String(notes).trim(), alloc, alloc, validPriority, nextOrder);

  const created = normalizeRow(
    db.prepare('SELECT * FROM timed_todos WHERE id = ?').get(Number(info.lastInsertRowid))
  );
  res.status(201).json(created);
});

app.patch('/api/todos/reorder', (req, res) => {
  const { orderedIds } = req.body || {};
  if (!Array.isArray(orderedIds)) {
    return res.status(400).json({ error: 'orderedIds array is required.' });
  }
  const stmt = db.prepare('UPDATE timed_todos SET sort_order = ? WHERE id = ?');
  orderedIds.forEach((id, index) => {
    stmt.run(index + 1, Number(id));
  });
  const rows = normalizeRows(
    db.prepare('SELECT * FROM timed_todos ORDER BY sort_order ASC, id ASC').all()
  );
  res.json(rows);
});

app.post('/api/todos/reset-all', (_req, res) => {
  db.prepare(
    `UPDATE timed_todos
     SET remaining_seconds = allocated_seconds, status = 'pending', completed_at = NULL`
  ).run();
  const rows = normalizeRows(
    db.prepare('SELECT * FROM timed_todos ORDER BY sort_order ASC, id ASC').all()
  );
  res.json(rows);
});

app.post('/api/todos/:id/reset', (req, res) => {
  const id = Number(req.params.id);
  const existing = normalizeRow(db.prepare('SELECT * FROM timed_todos WHERE id = ?').get(id));
  if (!existing) {
    return res.status(404).json({ error: 'Todo not found.' });
  }
  db.prepare(
    `UPDATE timed_todos
     SET remaining_seconds = allocated_seconds, status = 'pending', completed_at = NULL
     WHERE id = ?`
  ).run(id);
  const updated = normalizeRow(db.prepare('SELECT * FROM timed_todos WHERE id = ?').get(id));
  res.json(updated);
});

app.put('/api/todos/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = normalizeRow(db.prepare('SELECT * FROM timed_todos WHERE id = ?').get(id));
  if (!existing) {
    return res.status(404).json({ error: 'Todo not found.' });
  }

  const title = req.body.title !== undefined ? String(req.body.title).trim() : existing.title;
  const notes = req.body.notes !== undefined ? String(req.body.notes).trim() : existing.notes;
  const allocated_seconds =
    req.body.allocated_seconds !== undefined
      ? Math.max(10, Math.round(Number(req.body.allocated_seconds)))
      : existing.allocated_seconds;

  let remaining_seconds =
    req.body.remaining_seconds !== undefined
      ? Math.max(0, Math.round(Number(req.body.remaining_seconds)))
      : existing.remaining_seconds;

  // If allocated_seconds changed and remaining_seconds wasn't explicitly sent while pending, sync remaining
  if (
    req.body.allocated_seconds !== undefined &&
    req.body.remaining_seconds === undefined &&
    existing.status === 'pending' &&
    existing.remaining_seconds === existing.allocated_seconds
  ) {
    remaining_seconds = allocated_seconds;
  }

  const status =
    req.body.status && ['pending', 'active', 'paused', 'completed'].includes(req.body.status)
      ? req.body.status
      : existing.status;

  const priority =
    req.body.priority && ['low', 'medium', 'high'].includes(req.body.priority)
      ? req.body.priority
      : existing.priority;

  const sort_order =
    req.body.sort_order !== undefined ? Number(req.body.sort_order) : existing.sort_order;

  const completed_at =
    status === 'completed'
      ? existing.completed_at || new Date().toISOString()
      : null;

  if (!title) {
    return res.status(400).json({ error: 'Task title cannot be empty.' });
  }

  // Ensure only one todo is 'active' at a time if requested, or allow caller to manage;
  // if setting this one to 'active' and singleActive flag is passed, pause other active ones
  if (status === 'active' && req.body.exclusiveActive) {
    db.prepare(`UPDATE timed_todos SET status = 'paused' WHERE status = 'active' AND id != ?`).run(id);
  }

  db.prepare(
    `UPDATE timed_todos
     SET title = ?, notes = ?, allocated_seconds = ?, remaining_seconds = ?, status = ?, priority = ?, sort_order = ?, completed_at = ?
     WHERE id = ?`
  ).run(title, notes, allocated_seconds, remaining_seconds, status, priority, sort_order, completed_at, id);

  const updated = normalizeRow(db.prepare('SELECT * FROM timed_todos WHERE id = ?').get(id));
  res.json(updated);
});

app.delete('/api/todos/:id', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM timed_todos WHERE id = ?').run(id);
  if (Number(info.changes) === 0) {
    return res.status(404).json({ error: 'Todo not found.' });
  }
  res.json({ deleted: true, id });
});

app.delete('/api/todos', (req, res) => {
  if (req.query.completedOnly === 'true') {
    db.prepare(`DELETE FROM timed_todos WHERE status = 'completed'`).run();
  }
  const rows = normalizeRows(
    db.prepare('SELECT * FROM timed_todos ORDER BY sort_order ASC, id ASC').all()
  );
  res.json(rows);
});

// ==========================================
// AMBIENT SOUND MIXES CRUD
// ==========================================
app.get('/api/sound-mixes', (_req, res) => {
  const rows = normalizeRows(db.prepare('SELECT * FROM sound_mixes ORDER BY id ASC').all()).map((r) => ({
    ...r,
    channels: JSON.parse(r.channels_json || '{}')
  }));
  res.json(rows);
});

app.post('/api/sound-mixes', (req, res) => {
  const { name, description = '', channels = {} } = req.body || {};
  if (!name || !String(name).trim()) {
    return res.status(400).json({ error: 'Mix name is required.' });
  }
  const channelsJson = JSON.stringify(channels);
  const info = db
    .prepare('INSERT INTO sound_mixes (name, description, channels_json) VALUES (?, ?, ?)')
    .run(String(name).trim(), String(description).trim(), channelsJson);

  const row = normalizeRow(
    db.prepare('SELECT * FROM sound_mixes WHERE id = ?').get(Number(info.lastInsertRowid))
  );
  res.status(201).json({ ...row, channels: JSON.parse(row.channels_json) });
});

app.put('/api/sound-mixes/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = normalizeRow(db.prepare('SELECT * FROM sound_mixes WHERE id = ?').get(id));
  if (!existing) {
    return res.status(404).json({ error: 'Sound mix not found.' });
  }
  const name = req.body.name !== undefined ? String(req.body.name).trim() : existing.name;
  const description =
    req.body.description !== undefined ? String(req.body.description).trim() : existing.description;
  const channelsJson =
    req.body.channels !== undefined ? JSON.stringify(req.body.channels) : existing.channels_json;

  if (!name) {
    return res.status(400).json({ error: 'Mix name cannot be empty.' });
  }

  db.prepare('UPDATE sound_mixes SET name = ?, description = ?, channels_json = ? WHERE id = ?').run(
    name,
    description,
    channelsJson,
    id
  );
  const updated = normalizeRow(db.prepare('SELECT * FROM sound_mixes WHERE id = ?').get(id));
  res.json({ ...updated, channels: JSON.parse(updated.channels_json) });
});

app.delete('/api/sound-mixes/:id', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM sound_mixes WHERE id = ?').run(id);
  if (Number(info.changes) === 0) {
    return res.status(404).json({ error: 'Sound mix not found.' });
  }
  res.json({ deleted: true, id });
});

// ==========================================
// FOCUS SESSIONS LOG CRUD
// ==========================================
app.get('/api/sessions', (_req, res) => {
  const sessions = normalizeRows(
    db.prepare('SELECT * FROM focus_sessions ORDER BY id DESC LIMIT 100').all()
  );
  const stats = normalizeRow(
    db
      .prepare(
        `SELECT
          COUNT(*) AS total_sessions,
          COALESCE(SUM(actual_seconds), 0) AS total_focus_seconds,
          COALESCE(SUM(CASE WHEN date(created_at) = date('now') THEN actual_seconds ELSE 0 END), 0) AS today_focus_seconds,
          COALESCE(SUM(completed_todos_count), 0) AS total_completed_todos
         FROM focus_sessions`
      )
      .get()
  );
  res.json({ sessions, stats });
});

app.post('/api/sessions', (req, res) => {
  const {
    mode = 'pomodoro',
    label = 'Focus Session',
    planned_seconds = 1500,
    actual_seconds = 1500,
    completed_todos_count = 0,
    notes = ''
  } = req.body || {};

  const info = db
    .prepare(
      `INSERT INTO focus_sessions (mode, label, planned_seconds, actual_seconds, completed_todos_count, notes)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(mode),
      String(label).trim() || 'Focus Session',
      Math.max(0, Math.round(Number(planned_seconds))),
      Math.max(0, Math.round(Number(actual_seconds))),
      Math.max(0, Math.round(Number(completed_todos_count))),
      String(notes).trim()
    );

  const created = normalizeRow(
    db.prepare('SELECT * FROM focus_sessions WHERE id = ?').get(Number(info.lastInsertRowid))
  );
  res.status(201).json(created);
});

app.put('/api/sessions/:id', (req, res) => {
  const id = Number(req.params.id);
  const existing = normalizeRow(db.prepare('SELECT * FROM focus_sessions WHERE id = ?').get(id));
  if (!existing) {
    return res.status(404).json({ error: 'Session not found.' });
  }
  const label = req.body.label !== undefined ? String(req.body.label).trim() : existing.label;
  const notes = req.body.notes !== undefined ? String(req.body.notes).trim() : existing.notes;

  db.prepare('UPDATE focus_sessions SET label = ?, notes = ? WHERE id = ?').run(
    label || existing.label,
    notes,
    id
  );
  const updated = normalizeRow(db.prepare('SELECT * FROM focus_sessions WHERE id = ?').get(id));
  res.json(updated);
});

app.delete('/api/sessions/:id', (req, res) => {
  const id = Number(req.params.id);
  const info = db.prepare('DELETE FROM focus_sessions WHERE id = ?').run(id);
  if (Number(info.changes) === 0) {
    return res.status(404).json({ error: 'Session not found.' });
  }
  res.json({ deleted: true, id });
});

// Serve built frontend in production
const distPath = path.join(__dirname, '..', 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Horologe CRUD API server listening on http://localhost:${PORT}`);
});
