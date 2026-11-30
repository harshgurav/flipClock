const BASE = '/api';
const LS_PREFIX = 'flipclock_crud_v1_';

// Detect static hosts (e.g. GitHub Pages *.github.io) so zero /api 404 requests are ever fired
const IS_LOCAL_ENV =
  typeof window !== 'undefined' &&
  (window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(window.location.hostname));

let backendStatus = IS_LOCAL_ENV ? null : false; // null = unknown, true = online, false = use localStorage
let healthCheckPromise = null;

async function isBackendAvailable() {
  if (backendStatus !== null) return backendStatus;
  if (!healthCheckPromise) {
    healthCheckPromise = fetch(`${BASE}/health`, { method: 'GET' })
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        backendStatus = res.ok && ct.includes('application/json');
        return backendStatus;
      })
      .catch(() => {
        backendStatus = false;
        return false;
      });
  }
  return healthCheckPromise;
}

function readLocal(key, fallback) {
  try {
    const raw = localStorage.getItem(LS_PREFIX + key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocal(key, val) {
  try {
    localStorage.setItem(LS_PREFIX + key, JSON.stringify(val));
  } catch {
    // ignore storage quota errors
  }
  return val;
}

function nextId(items) {
  return items.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
}

const DEFAULT_SETTINGS = {
  night_mode: 'false',
  use_24h: 'false',
  show_seconds: 'true',
  auto_advance_todos: 'true',
  active_mode: 'clock',
  timer_seconds: '900',
  long_timer_seconds: '14400',
  default_timezone: 'local'
};

const DEFAULT_PRESETS = [
  { id: 1, name: '10m Timer', mode: 'timer', duration_seconds: 600, short_break_seconds: 0, long_break_seconds: 0, cycles_before_long_break: 1 },
  { id: 2, name: '30m Timer', mode: 'timer', duration_seconds: 1800, short_break_seconds: 0, long_break_seconds: 0, cycles_before_long_break: 1 },
  { id: 3, name: 'Classic (25m)', mode: 'pomodoro', duration_seconds: 1500, short_break_seconds: 300, long_break_seconds: 900, cycles_before_long_break: 4 },
  { id: 4, name: 'Deep Flow (50m)', mode: 'pomodoro', duration_seconds: 3000, short_break_seconds: 600, long_break_seconds: 1200, cycles_before_long_break: 3 },
  { id: 5, name: '4-Hour Marathon', mode: 'long_timer', duration_seconds: 14400, short_break_seconds: 0, long_break_seconds: 0, cycles_before_long_break: 1 },
  { id: 6, name: '2-Hour Block', mode: 'long_timer', duration_seconds: 7200, short_break_seconds: 0, long_break_seconds: 0, cycles_before_long_break: 1 }
];

function sortTimezones(list) {
  return [...list].sort((a, b) => {
    if ((b.is_default || 0) !== (a.is_default || 0)) return (b.is_default || 0) - (a.is_default || 0);
    if ((b.is_pinned || 0) !== (a.is_pinned || 0)) return (b.is_pinned || 0) - (a.is_pinned || 0);
    if ((a.sort_order || 0) !== (b.sort_order || 0)) return (a.sort_order || 0) - (b.sort_order || 0);
    return (a.id || 0) - (b.id || 0);
  });
}

async function tryApi(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    backendStatus = false;
    throw new Error('API_UNAVAILABLE');
  }

  const data = await res.json();
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.isValidationError = res.status >= 400 && res.status < 500 && res.status !== 404;
    throw err;
  }
  return data;
}

async function withFallback(apiFn, localFn) {
  const online = await isBackendAvailable();
  if (!online) {
    return localFn();
  }
  try {
    return await apiFn();
  } catch (err) {
    if (err?.isValidationError) throw err;
    backendStatus = false;
    return localFn();
  }
}

export const api = {
  getSettings: () =>
    withFallback(
      () => tryApi('/settings'),
      () => ({ ...DEFAULT_SETTINGS, ...readLocal('settings', {}) })
    ),

  updateSettings: (patch) =>
    withFallback(
      () => tryApi('/settings', { method: 'PUT', body: JSON.stringify(patch) }),
      () => {
        const cur = { ...DEFAULT_SETTINGS, ...readLocal('settings', {}) };
        for (const [k, v] of Object.entries(patch || {})) {
          if (v !== undefined && v !== null) cur[k] = String(v);
        }
        if (patch?.default_timezone === 'local') {
          const tzs = readLocal('timezones', []).map((t) => ({ ...t, is_default: 0 }));
          writeLocal('timezones', tzs);
        }
        return writeLocal('settings', cur);
      }
    ),

  getTimezones: () =>
    withFallback(
      () => tryApi('/timezones'),
      () => sortTimezones(readLocal('timezones', []))
    ),

  createTimezone: (payload) =>
    withFallback(
      () => tryApi('/timezones', { method: 'POST', body: JSON.stringify(payload) }),
      () => {
        let list = readLocal('timezones', []);
        const id = nextId(list);
        const isDef = payload.is_default ? 1 : 0;
        if (isDef) {
          list = list.map((t) => ({ ...t, is_default: 0 }));
          const curSet = { ...DEFAULT_SETTINGS, ...readLocal('settings', {}) };
          writeLocal('settings', { ...curSet, default_timezone: String(id) });
        }
        const created = {
          id,
          label: String(payload.label || 'Zone').trim(),
          city: String(payload.city || payload.label || 'Zone').trim(),
          iana_zone: String(payload.iana_zone || 'UTC').trim(),
          notes: String(payload.notes || '').trim(),
          is_pinned: payload.is_pinned ? 1 : 0,
          is_default: isDef,
          sort_order: list.length + 1
        };
        list.push(created);
        writeLocal('timezones', list);
        return created;
      }
    ),

  updateTimezone: (id, payload) =>
    withFallback(
      () => tryApi(`/timezones/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
      () => {
        const numId = Number(id);
        let list = readLocal('timezones', []);
        if (payload.is_default) {
          list = list.map((t) => ({ ...t, is_default: t.id === numId ? 1 : 0 }));
          const curSet = { ...DEFAULT_SETTINGS, ...readLocal('settings', {}) };
          writeLocal('settings', { ...curSet, default_timezone: String(numId) });
        }
        let updatedItem = null;
        list = list.map((t) => {
          if (t.id !== numId) return t;
          updatedItem = {
            ...t,
            label: payload.label !== undefined ? String(payload.label).trim() : t.label,
            city: payload.city !== undefined ? String(payload.city).trim() : t.city,
            iana_zone: payload.iana_zone !== undefined ? String(payload.iana_zone).trim() : t.iana_zone,
            is_pinned: payload.is_pinned !== undefined ? (payload.is_pinned ? 1 : 0) : t.is_pinned,
            is_default: payload.is_default !== undefined ? (payload.is_default ? 1 : 0) : t.is_default
          };
          return updatedItem;
        });
        writeLocal('timezones', list);
        return updatedItem;
      }
    ),

  deleteTimezone: (id) =>
    withFallback(
      () => tryApi(`/timezones/${id}`, { method: 'DELETE' }),
      () => {
        const numId = Number(id);
        const list = readLocal('timezones', []);
        const target = list.find((t) => t.id === numId);
        const next = list.filter((t) => t.id !== numId);
        writeLocal('timezones', next);
        if (target?.is_default) {
          const curSet = { ...DEFAULT_SETTINGS, ...readLocal('settings', {}) };
          writeLocal('settings', { ...curSet, default_timezone: 'local' });
        }
        return { deleted: true, id: numId };
      }
    ),

  getPresets: (mode) =>
    withFallback(
      () => tryApi(mode ? `/presets?mode=${encodeURIComponent(mode)}` : '/presets'),
      () => {
        const all = readLocal('presets', DEFAULT_PRESETS);
        return mode ? all.filter((p) => p.mode === mode) : all;
      }
    ),

  createPreset: (payload) =>
    withFallback(
      () => tryApi('/presets', { method: 'POST', body: JSON.stringify(payload) }),
      () => {
        const list = readLocal('presets', DEFAULT_PRESETS);
        const created = { id: nextId(list), ...payload };
        list.push(created);
        writeLocal('presets', list);
        return created;
      }
    ),

  updatePreset: (id, payload) =>
    withFallback(
      () => tryApi(`/presets/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
      () => {
        const numId = Number(id);
        let updated = null;
        const list = readLocal('presets', DEFAULT_PRESETS).map((p) => {
          if (p.id !== numId) return p;
          updated = { ...p, ...payload };
          return updated;
        });
        writeLocal('presets', list);
        return updated;
      }
    ),

  deletePreset: (id) =>
    withFallback(
      () => tryApi(`/presets/${id}`, { method: 'DELETE' }),
      () => {
        const numId = Number(id);
        const list = readLocal('presets', DEFAULT_PRESETS).filter((p) => p.id !== numId);
        writeLocal('presets', list);
        return { deleted: true, id: numId };
      }
    ),

  getTodos: () =>
    withFallback(
      () => tryApi('/todos'),
      () => readLocal('todos', [])
    ),

  createTodo: (payload) =>
    withFallback(
      () => tryApi('/todos', { method: 'POST', body: JSON.stringify(payload) }),
      () => {
        const list = readLocal('todos', []);
        const alloc = Math.max(60, Number(payload.allocated_seconds) || 1800);
        const created = {
          id: nextId(list),
          title: String(payload.title || 'Task').trim(),
          notes: String(payload.notes || '').trim(),
          allocated_seconds: alloc,
          remaining_seconds: alloc,
          status: 'pending',
          priority: payload.priority || 'medium',
          sort_order: list.length + 1
        };
        list.push(created);
        writeLocal('todos', list);
        return created;
      }
    ),

  updateTodo: (id, payload) =>
    withFallback(
      () => tryApi(`/todos/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
      () => {
        const numId = Number(id);
        let updated = null;
        const list = readLocal('todos', []).map((t) => {
          if (payload.exclusiveActive && payload.status === 'active' && t.id !== numId && t.status === 'active') {
            return { ...t, status: 'paused' };
          }
          if (t.id !== numId) return t;
          updated = { ...t, ...payload };
          delete updated.exclusiveActive;
          return updated;
        });
        writeLocal('todos', list);
        return updated;
      }
    ),

  resetTodo: (id) =>
    withFallback(
      () => tryApi(`/todos/${id}/reset`, { method: 'POST' }),
      () => {
        const numId = Number(id);
        let resetItem = null;
        const list = readLocal('todos', []).map((t) => {
          if (t.id !== numId) return t;
          resetItem = { ...t, remaining_seconds: t.allocated_seconds, status: 'pending' };
          return resetItem;
        });
        writeLocal('todos', list);
        return resetItem;
      }
    ),

  resetAllTodos: () =>
    withFallback(
      () => tryApi('/todos/reset-all', { method: 'POST' }),
      () => {
        const list = readLocal('todos', []).map((t) => ({
          ...t,
          remaining_seconds: t.allocated_seconds,
          status: 'pending'
        }));
        return writeLocal('todos', list);
      }
    ),

  deleteTodo: (id) =>
    withFallback(
      () => tryApi(`/todos/${id}`, { method: 'DELETE' }),
      () => {
        const numId = Number(id);
        const list = readLocal('todos', []).filter((t) => t.id !== numId);
        writeLocal('todos', list);
        return { deleted: true, id: numId };
      }
    ),

  createSession: (payload) =>
    withFallback(
      () => tryApi('/sessions', { method: 'POST', body: JSON.stringify(payload) }),
      () => payload
    )
};
