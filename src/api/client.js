const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });

  if (!res.ok) {
    let errMessage = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error) errMessage = errBody.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(errMessage);
  }

  return res.json();
}

export const api = {
  // Settings
  getSettings: () => request('/settings'),
  updateSettings: (patch) =>
    request('/settings', { method: 'PUT', body: JSON.stringify(patch) }),

  // World Clocks / Timezones CRUD
  getTimezones: () => request('/timezones'),
  createTimezone: (payload) =>
    request('/timezones', { method: 'POST', body: JSON.stringify(payload) }),
  updateTimezone: (id, payload) =>
    request(`/timezones/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteTimezone: (id) =>
    request(`/timezones/${id}`, { method: 'DELETE' }),

  // Timer Presets CRUD
  getPresets: (mode) =>
    request(mode ? `/presets?mode=${encodeURIComponent(mode)}` : '/presets'),
  createPreset: (payload) =>
    request('/presets', { method: 'POST', body: JSON.stringify(payload) }),
  updatePreset: (id, payload) =>
    request(`/presets/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deletePreset: (id) =>
    request(`/presets/${id}`, { method: 'DELETE' }),

  // Timed Todos CRUD
  getTodos: () => request('/todos'),
  createTodo: (payload) =>
    request('/todos', { method: 'POST', body: JSON.stringify(payload) }),
  updateTodo: (id, payload) =>
    request(`/todos/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  resetTodo: (id) =>
    request(`/todos/${id}/reset`, { method: 'POST' }),
  resetAllTodos: () =>
    request('/todos/reset-all', { method: 'POST' }),
  reorderTodos: (orderedIds) =>
    request('/todos/reorder', { method: 'PATCH', body: JSON.stringify({ orderedIds }) }),
  deleteTodo: (id) =>
    request(`/todos/${id}`, { method: 'DELETE' }),
  clearCompletedTodos: () =>
    request('/todos?completedOnly=true', { method: 'DELETE' }),

  // Ambient Sound Mixes CRUD
  getSoundMixes: () => request('/sound-mixes'),
  createSoundMix: (payload) =>
    request('/sound-mixes', { method: 'POST', body: JSON.stringify(payload) }),
  updateSoundMix: (id, payload) =>
    request(`/sound-mixes/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSoundMix: (id) =>
    request(`/sound-mixes/${id}`, { method: 'DELETE' }),

  // Focus Sessions Log CRUD
  getSessions: () => request('/sessions'),
  createSession: (payload) =>
    request('/sessions', { method: 'POST', body: JSON.stringify(payload) }),
  updateSession: (id, payload) =>
    request(`/sessions/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSession: (id) =>
    request(`/sessions/${id}`, { method: 'DELETE' })
};
