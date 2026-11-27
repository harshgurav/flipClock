import React, { useMemo, useState } from 'react';
import {
  Menu,
  X,
  Moon,
  Sun,
  Play,
  Pause,
  RotateCcw,
  Plus,
  Pencil,
  Trash2,
  Check,
  Star,
  Columns2,
  Volume2
} from 'lucide-react';
import { SOUND_CHANNELS } from '../audio/soundEngine';
import {
  formatCountdown,
  formatDurationHuman,
  getSearchableTimezones,
  getWallTimeInZone,
  pad2
} from '../utils/timeUtils';

export default function MobileSettingsMenu({
  isOpen,
  onToggle,
  // Global settings
  nightMode,
  onToggleNightMode,
  use24h,
  onToggle24h,
  showSeconds,
  onToggleSeconds,
  // Mode & Timer
  mode,
  onChangeMode,
  timerRunning,
  onToggleStartPause,
  onResetTimer,
  pomoPhase,
  onSwitchPomoPhase,
  longTimerTotal,
  onSetLongTimerDuration,
  // Presets CRUD
  presets,
  activePresetId,
  onSelectPreset,
  onCreatePreset,
  onUpdatePreset,
  onDeletePreset,
  // Timed Todos CRUD
  todos,
  autoAdvance,
  onToggleAutoAdvance,
  onCreateTodo,
  onUpdateTodo,
  onDeleteTodo,
  onToggleTodoPlay,
  onCompleteTodo,
  onResetTodo,
  onResetAllTodos,
  // Timezones CRUD & Split
  timezones,
  nowDate,
  activeZoneKey,
  defaultTimezoneKey,
  splitActive,
  onToggleSplit,
  onSelectZone,
  onMakeDefault,
  onCreateTimezone,
  onUpdateTimezone,
  onDeleteTimezone,
  // Audio
  activeSound,
  volume,
  onSelectSound,
  onChangeVolume
}) {
  const [section, setSection] = useState('timer'); // 'timer' | 'zones' | 'audio'

  // Custom Long Timer duration
  const [customH, setCustomH] = useState(4);
  const [customM, setCustomM] = useState(0);

  // Preset CRUD state
  const [addingPreset, setAddingPreset] = useState(false);
  const [editingPresetId, setEditingPresetId] = useState(null);
  const [presetName, setPresetName] = useState('');
  const [presetH, setPresetH] = useState(0);
  const [presetM, setPresetM] = useState(25);

  // Timed Todo CRUD state
  const [todoTitle, setTodoTitle] = useState('');
  const [todoH, setTodoH] = useState(0);
  const [todoM, setTodoM] = useState(45);
  const [editingTodoId, setEditingTodoId] = useState(null);
  const [editTodoTitle, setEditTodoTitle] = useState('');
  const [editTodoH, setEditTodoH] = useState(0);
  const [editTodoM, setEditTodoM] = useState(30);

  // Timezone search & rename state
  const catalog = useMemo(() => getSearchableTimezones(), []);
  const [addingZone, setAddingZone] = useState(false);
  const [zoneQuery, setZoneQuery] = useState('');
  const [editingZoneId, setEditingZoneId] = useState(null);
  const [editZoneLabel, setEditZoneLabel] = useState('');

  const modePresets = presets.filter((p) => p.mode === mode);
  const isLocalDefault = !defaultTimezoneKey || defaultTimezoneKey === 'local';
  const showZoneSearch = addingZone || timezones.length === 0;

  const zoneMatches = useMemo(() => {
    const q = zoneQuery.trim().toLowerCase();
    const existingIanas = new Set(timezones.map((t) => t.iana_zone));
    const pool = catalog.filter((item) => !existingIanas.has(item.iana));
    if (!q) return pool.slice(0, 12);
    return pool.filter((item) => item.searchText.includes(q)).slice(0, 18);
  }, [catalog, zoneQuery, timezones]);

  function handleCustomDuration(e) {
    e.preventDefault();
    const secs = Math.max(60, Number(customH) * 3600 + Number(customM) * 60);
    onSetLongTimerDuration(secs);
  }

  function startNewPreset() {
    setEditingPresetId(null);
    setPresetName('');
    if (mode === 'pomodoro') {
      setPresetH(0);
      setPresetM(25);
    } else {
      setPresetH(Math.floor(longTimerTotal / 3600));
      setPresetM(Math.floor((longTimerTotal % 3600) / 60));
    }
    setAddingPreset(true);
  }

  function startEditPreset(p) {
    setEditingPresetId(p.id);
    setPresetName(p.name);
    setPresetH(Math.floor(p.duration_seconds / 3600));
    setPresetM(Math.floor((p.duration_seconds % 3600) / 60));
    setAddingPreset(true);
  }

  async function submitPreset(e) {
    e.preventDefault();
    if (!presetName.trim()) return;
    const secs = Math.max(60, Number(presetH) * 3600 + Number(presetM) * 60);
    const payload = {
      name: presetName.trim(),
      mode,
      duration_seconds: secs,
      short_break_seconds: mode === 'pomodoro' ? 300 : 0,
      long_break_seconds: mode === 'pomodoro' ? 900 : 0,
      cycles_before_long_break: 4
    };
    if (editingPresetId) {
      await onUpdatePreset(editingPresetId, payload);
    } else {
      await onCreatePreset(payload);
    }
    setAddingPreset(false);
    setEditingPresetId(null);
  }

  async function submitNewTodo(e) {
    e.preventDefault();
    if (!todoTitle.trim()) return;
    const alloc = Math.max(60, Number(todoH) * 3600 + Number(todoM) * 60);
    await onCreateTodo({
      title: todoTitle.trim(),
      notes: '',
      allocated_seconds: alloc,
      priority: 'medium'
    });
    setTodoTitle('');
  }

  function startEditTodo(t) {
    setEditingTodoId(t.id);
    setEditTodoTitle(t.title);
    setEditTodoH(Math.floor(t.allocated_seconds / 3600));
    setEditTodoM(Math.floor((t.allocated_seconds % 3600) / 60));
  }

  async function submitEditTodo(e, todo) {
    e.preventDefault();
    if (!editTodoTitle.trim()) return;
    const newAlloc = Math.max(60, Number(editTodoH) * 3600 + Number(editTodoM) * 60);
    const delta = newAlloc - todo.allocated_seconds;
    const nextRem =
      todo.status === 'pending'
        ? newAlloc
        : Math.max(0, Math.min(newAlloc, todo.remaining_seconds + delta));

    await onUpdateTodo(todo.id, {
      title: editTodoTitle.trim(),
      allocated_seconds: newAlloc,
      remaining_seconds: nextRem
    });
    setEditingTodoId(null);
  }

  async function handleQuickAddZone(item) {
    if (!item) return;
    const existing = timezones.find((t) => t.iana_zone === item.iana);
    if (existing) {
      onSelectZone(existing);
      setZoneQuery('');
      setAddingZone(false);
      return;
    }
    const created = await onCreateTimezone({
      label: item.label,
      city: item.label,
      iana_zone: item.iana,
      notes: '',
      is_pinned: 0
    });
    setZoneQuery('');
    setAddingZone(false);
    if (created) {
      onSelectZone(created);
    }
  }

  async function submitZoneRename(e, tz) {
    e.preventDefault();
    if (!editZoneLabel.trim()) return;
    await onUpdateTimezone(tz.id, {
      label: editZoneLabel.trim(),
      city: editZoneLabel.trim()
    });
    setEditingZoneId(null);
  }

  return (
    <div className="mobile-menu-anchor">
      <button
        type="button"
        className={`outline-btn mobile-burger-btn ${isOpen ? 'is-engaged' : ''}`}
        onClick={onToggle}
        aria-label="Settings"
        aria-expanded={isOpen}
      >
        {isOpen ? <X size={18} /> : <Menu size={18} />}
      </button>

      {isOpen && (
        <div className="mobile-drawer">
          {/* Quick Display & Night Switches */}
          <div className="seg-row">
            <button
              type="button"
              className={`outline-chip ${nightMode ? 'selected' : ''}`}
              onClick={onToggleNightMode}
            >
              {nightMode ? <Sun size={12} style={{ marginRight: 5 }} /> : <Moon size={12} style={{ marginRight: 5 }} />}
              <span>Night</span>
            </button>
            <button
              type="button"
              className={`outline-chip ${use24h ? 'selected' : ''}`}
              onClick={onToggle24h}
            >
              24H
            </button>
            <button
              type="button"
              className={`outline-chip ${showSeconds ? 'selected' : ''}`}
              onClick={onToggleSeconds}
            >
              Sec
            </button>
          </div>

          <div className="dropdown-divider" />

          {/* Section Switcher: Timer | Zones | Audio */}
          <div className="seg-row">
            <button
              type="button"
              className={`outline-chip ${section === 'timer' ? 'selected' : ''}`}
              onClick={() => setSection('timer')}
            >
              Timer
            </button>
            <button
              type="button"
              className={`outline-chip ${section === 'zones' ? 'selected' : ''}`}
              onClick={() => setSection('zones')}
            >
              Zones {timezones.length > 0 ? `(${timezones.length})` : ''}
            </button>
            <button
              type="button"
              className={`outline-chip ${section === 'audio' ? 'selected' : ''}`}
              onClick={() => setSection('audio')}
            >
              Audio {activeSound !== 'off' ? '•' : ''}
            </button>
          </div>

          <div className="dropdown-divider" />

          {/* =====================================
              1. TIMER, POMODORO & TIMED TODOS
             ===================================== */}
          {section === 'timer' && (
            <div className="mobile-section-body">
              <div className="seg-row">
                <button
                  type="button"
                  className={`outline-chip ${mode === 'clock' ? 'selected' : ''}`}
                  onClick={() => onChangeMode('clock')}
                >
                  Clock
                </button>
                <button
                  type="button"
                  className={`outline-chip ${mode === 'pomodoro' ? 'selected' : ''}`}
                  onClick={() => onChangeMode('pomodoro')}
                >
                  Pomodoro
                </button>
                <button
                  type="button"
                  className={`outline-chip ${mode === 'long_timer' ? 'selected' : ''}`}
                  onClick={() => onChangeMode('long_timer')}
                >
                  Long
                </button>
              </div>

              {(mode === 'pomodoro' || mode === 'long_timer') && (
                <>
                  <div className="seg-row">
                    <button
                      type="button"
                      className="outline-chip selected"
                      onClick={onToggleStartPause}
                    >
                      {timerRunning ? <Pause size={12} style={{ marginRight: 5 }} /> : <Play size={12} style={{ marginRight: 5 }} />}
                      <span>{timerRunning ? 'Pause' : 'Start'}</span>
                    </button>
                    <button
                      type="button"
                      className="outline-chip"
                      onClick={onResetTimer}
                    >
                      <RotateCcw size={12} style={{ marginRight: 5 }} />
                      <span>Reset</span>
                    </button>
                  </div>

                  {mode === 'pomodoro' && (
                    <div className="seg-row">
                      <button
                        type="button"
                        className={`outline-chip ${pomoPhase === 'work' ? 'selected' : ''}`}
                        onClick={() => onSwitchPomoPhase('work')}
                      >
                        Focus
                      </button>
                      <button
                        type="button"
                        className={`outline-chip ${pomoPhase === 'short_break' ? 'selected' : ''}`}
                        onClick={() => onSwitchPomoPhase('short_break')}
                      >
                        Short
                      </button>
                      <button
                        type="button"
                        className={`outline-chip ${pomoPhase === 'long_break' ? 'selected' : ''}`}
                        onClick={() => onSwitchPomoPhase('long_break')}
                      >
                        Long
                      </button>
                    </div>
                  )}

                  {mode === 'long_timer' && (
                    <div className="long-duration-box">
                      <div className="seg-row">
                        {[3600, 7200, 10800, 14400, 21600].map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            className={`outline-chip ${longTimerTotal === sec ? 'selected' : ''}`}
                            onClick={() => onSetLongTimerDuration(sec)}
                          >
                            {formatDurationHuman(sec)}
                          </button>
                        ))}
                      </div>

                      <form className="compact-hm-row" onSubmit={handleCustomDuration}>
                        <input
                          type="number"
                          min="0"
                          max="24"
                          value={customH}
                          onChange={(e) => setCustomH(e.target.value)}
                          className="minimal-input minimal-input--num"
                        />
                        <span className="mono-dim">h</span>
                        <input
                          type="number"
                          min="0"
                          max="59"
                          value={customM}
                          onChange={(e) => setCustomM(e.target.value)}
                          className="minimal-input minimal-input--num"
                        />
                        <span className="mono-dim">m</span>
                        <button type="submit" className="outline-chip">
                          Set
                        </button>
                      </form>
                    </div>
                  )}

                  {/* Presets CRUD */}
                  <div className="dropdown-divider" />
                  <div className="subsection-bar">
                    <span className="micro-label">Presets</span>
                    {!addingPreset && (
                      <button type="button" className="mini-icon-btn" onClick={startNewPreset}>
                        <Plus size={12} />
                      </button>
                    )}
                  </div>

                  {addingPreset && (
                    <form className="compact-form__row" onSubmit={submitPreset}>
                      <input
                        type="text"
                        placeholder="Name"
                        value={presetName}
                        onChange={(e) => setPresetName(e.target.value)}
                        className="minimal-input"
                        required
                      />
                      <input
                        type="number"
                        min="0"
                        max="24"
                        value={presetH}
                        onChange={(e) => setPresetH(e.target.value)}
                        className="minimal-input minimal-input--num"
                      />
                      <input
                        type="number"
                        min="0"
                        max="59"
                        value={presetM}
                        onChange={(e) => setPresetM(e.target.value)}
                        className="minimal-input minimal-input--num"
                      />
                      <button type="submit" className="mini-icon-btn">
                        <Check size={12} />
                      </button>
                      <button
                        type="button"
                        className="mini-icon-btn"
                        onClick={() => setAddingPreset(false)}
                      >
                        <X size={12} />
                      </button>
                    </form>
                  )}

                  <div className="dropdown-list dropdown-list--compact">
                    {modePresets.map((p) => (
                      <div
                        key={p.id}
                        className={`dropdown-row ${activePresetId === p.id ? 'selected' : ''}`}
                      >
                        <button
                          type="button"
                          className="dropdown-row__main"
                          onClick={() => onSelectPreset(p)}
                        >
                          <span>{p.name}</span>
                          <span className="mono-dim">{formatDurationHuman(p.duration_seconds)}</span>
                        </button>
                        <div className="dropdown-row__actions">
                          <button
                            type="button"
                            className="mini-icon-btn"
                            onClick={() => startEditPreset(p)}
                          >
                            <Pencil size={11} />
                          </button>
                          <button
                            type="button"
                            className="mini-icon-btn"
                            onClick={() => onDeletePreset(p.id)}
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {/* Timed Todos when Long Timer is active */}
              {mode === 'long_timer' && (
                <>
                  <div className="dropdown-divider" />
                  <div className="subsection-bar">
                    <span className="micro-label">Timed Todos</span>
                    <div className="subsection-bar__right">
                      <button
                        type="button"
                        className={`outline-chip outline-chip--xs ${autoAdvance ? 'selected' : ''}`}
                        onClick={onToggleAutoAdvance}
                      >
                        Auto
                      </button>
                      {todos.length > 0 && (
                        <button
                          type="button"
                          className="mini-icon-btn"
                          onClick={onResetAllTodos}
                        >
                          <RotateCcw size={11} />
                        </button>
                      )}
                    </div>
                  </div>

                  <form className="compact-form__row" onSubmit={submitNewTodo}>
                    <input
                      type="text"
                      placeholder="Add task..."
                      value={todoTitle}
                      onChange={(e) => setTodoTitle(e.target.value)}
                      className="minimal-input"
                      required
                    />
                    <input
                      type="number"
                      min="0"
                      max="12"
                      value={todoH}
                      onChange={(e) => setTodoH(e.target.value)}
                      className="minimal-input minimal-input--num"
                    />
                    <span className="mono-dim">h</span>
                    <input
                      type="number"
                      min="0"
                      max="59"
                      value={todoM}
                      onChange={(e) => setTodoM(e.target.value)}
                      className="minimal-input minimal-input--num"
                    />
                    <span className="mono-dim">m</span>
                    <button type="submit" className="mini-icon-btn">
                      <Plus size={13} />
                    </button>
                  </form>

                  <div className="dropdown-list dropdown-list--todos">
                    {todos.map((todo) => {
                      const isDone = todo.status === 'completed';
                      const isActive = todo.status === 'active';

                      if (editingTodoId === todo.id) {
                        return (
                          <form
                            key={todo.id}
                            className="compact-form__row"
                            onSubmit={(e) => submitEditTodo(e, todo)}
                          >
                            <input
                              type="text"
                              value={editTodoTitle}
                              onChange={(e) => setEditTodoTitle(e.target.value)}
                              className="minimal-input"
                              required
                            />
                            <input
                              type="number"
                              min="0"
                              max="12"
                              value={editTodoH}
                              onChange={(e) => setEditTodoH(e.target.value)}
                              className="minimal-input minimal-input--num"
                            />
                            <input
                              type="number"
                              min="0"
                              max="59"
                              value={editTodoM}
                              onChange={(e) => setEditTodoM(e.target.value)}
                              className="minimal-input minimal-input--num"
                            />
                            <button type="submit" className="mini-icon-btn">
                              <Check size={11} />
                            </button>
                            <button
                              type="button"
                              className="mini-icon-btn"
                              onClick={() => setEditingTodoId(null)}
                            >
                              <X size={11} />
                            </button>
                          </form>
                        );
                      }

                      return (
                        <div
                          key={todo.id}
                          className={`todo-dropdown-row ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}
                        >
                          <button
                            type="button"
                            className={`mini-check ${isDone ? 'checked' : ''}`}
                            onClick={() => onCompleteTodo(todo)}
                          >
                            {isDone && <Check size={10} />}
                          </button>

                          <span className="todo-dropdown-title">{todo.title}</span>

                          <span className="mono-dim todo-dropdown-time">
                            {formatCountdown(todo.remaining_seconds, todo.allocated_seconds >= 3600)}
                          </span>

                          <div className="dropdown-row__actions">
                            {!isDone && (
                              <button
                                type="button"
                                className={`mini-icon-btn ${isActive ? 'active' : ''}`}
                                onClick={() => onToggleTodoPlay(todo)}
                              >
                                {isActive ? <Pause size={11} /> : <Play size={11} />}
                              </button>
                            )}
                            <button
                              type="button"
                              className="mini-icon-btn"
                              onClick={() => onResetTodo(todo.id)}
                            >
                              <RotateCcw size={11} />
                            </button>
                            <button
                              type="button"
                              className="mini-icon-btn"
                              onClick={() => startEditTodo(todo)}
                            >
                              <Pencil size={11} />
                            </button>
                            <button
                              type="button"
                              className="mini-icon-btn"
                              onClick={() => onDeleteTodo(todo.id)}
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {/* =====================================
              2. TIMEZONES & SPLIT SCREEN
             ===================================== */}
          {section === 'zones' && (
            <div className="mobile-section-body">
              {timezones.length >= 1 && (
                <div className="subsection-bar">
                  <span className="micro-label">Zones</span>
                  <button
                    type="button"
                    className={`outline-chip outline-chip--xs ${splitActive ? 'selected' : ''}`}
                    onClick={onToggleSplit}
                  >
                    <Columns2 size={11} style={{ marginRight: 4 }} />
                    <span>{splitActive ? 'Split ON' : 'Split'}</span>
                  </button>
                </div>
              )}

              <div className="dropdown-list">
                <div className={`dropdown-row ${activeZoneKey === 'local' ? 'selected' : ''}`}>
                  <button
                    type="button"
                    className="dropdown-row__main"
                    onClick={() => onSelectZone(null)}
                  >
                    <span>Local {isLocalDefault ? '★' : ''}</span>
                    <span className="mono-dim">
                      {(() => {
                        const wt = getWallTimeInZone(nowDate, null);
                        const h = use24h ? pad2(wt.hours24) : pad2(wt.hours12);
                        return `${h}:${pad2(wt.minutes)}`;
                      })()}
                    </span>
                  </button>
                  <div className="dropdown-row__actions">
                    <button
                      type="button"
                      className={`mini-icon-btn ${isLocalDefault ? 'active' : ''}`}
                      onClick={() => onMakeDefault(null)}
                    >
                      <Star size={11} fill={isLocalDefault ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>

                {timezones.map((tz) => {
                  const wt = getWallTimeInZone(nowDate, tz.iana_zone);
                  const h = use24h ? pad2(wt.hours24) : pad2(wt.hours12);
                  const isSel = String(activeZoneKey) === String(tz.id);
                  const isDef = Boolean(tz.is_default) || String(defaultTimezoneKey) === String(tz.id);

                  if (editingZoneId === tz.id) {
                    return (
                      <form
                        key={tz.id}
                        className="inline-edit-row"
                        onSubmit={(e) => submitZoneRename(e, tz)}
                      >
                        <input
                          type="text"
                          value={editZoneLabel}
                          onChange={(e) => setEditZoneLabel(e.target.value)}
                          className="minimal-input"
                          required
                        />
                        <button type="submit" className="mini-icon-btn">
                          <Check size={12} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-btn"
                          onClick={() => setEditingZoneId(null)}
                        >
                          <X size={12} />
                        </button>
                      </form>
                    );
                  }

                  return (
                    <div key={tz.id} className={`dropdown-row ${isSel ? 'selected' : ''}`}>
                      <button
                        type="button"
                        className="dropdown-row__main"
                        onClick={() => onSelectZone(tz)}
                      >
                        <span>
                          {tz.label} {isDef ? '★' : ''}
                        </span>
                        <span className="mono-dim">{h}:{pad2(wt.minutes)}</span>
                      </button>

                      <div className="dropdown-row__actions">
                        <button
                          type="button"
                          className={`mini-icon-btn ${isDef ? 'active' : ''}`}
                          onClick={() => onMakeDefault(tz)}
                        >
                          <Star size={11} fill={isDef ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-btn"
                          onClick={() => {
                            setEditingZoneId(tz.id);
                            setEditZoneLabel(tz.label);
                          }}
                        >
                          <Pencil size={11} />
                        </button>
                        <button
                          type="button"
                          className="mini-icon-btn"
                          onClick={() => onDeleteTimezone(tz.id)}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="dropdown-divider" />

              {!showZoneSearch ? (
                <button
                  type="button"
                  className="outline-btn outline-btn--full"
                  onClick={() => setAddingZone(true)}
                >
                  <Plus size={13} />
                  <span>Add Timezone</span>
                </button>
              ) : (
                <div className="compact-form">
                  <div className="compact-form__row">
                    <input
                      type="text"
                      placeholder="Search city or zone..."
                      value={zoneQuery}
                      onChange={(e) => setZoneQuery(e.target.value)}
                      className="minimal-input"
                    />
                    {timezones.length > 0 && (
                      <button
                        type="button"
                        className="mini-icon-btn"
                        onClick={() => {
                          setAddingZone(false);
                          setZoneQuery('');
                        }}
                      >
                        <X size={12} />
                      </button>
                    )}
                  </div>

                  <div className="dropdown-list dropdown-list--compact">
                    {zoneMatches.map((item) => {
                      const wt = getWallTimeInZone(nowDate, item.iana);
                      const h = use24h ? pad2(wt.hours24) : pad2(wt.hours12);
                      return (
                        <button
                          key={item.iana}
                          type="button"
                          className="dropdown-item"
                          onClick={() => handleQuickAddZone(item)}
                        >
                          <span>{item.label}</span>
                          <span className="mono-dim">{h}:{pad2(wt.minutes)} +</span>
                        </button>
                      );
                    })}
                    {zoneMatches.length === 0 && (
                      <div className="empty-mini">No matching timezone</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* =====================================
              3. AUDIO
             ===================================== */}
          {section === 'audio' && (
            <div className="mobile-section-body">
              <div className="dropdown-list">
                <button
                  type="button"
                  className={`dropdown-item ${activeSound === 'off' ? 'selected' : ''}`}
                  onClick={() => onSelectSound('off')}
                >
                  <span>Off</span>
                </button>
                {SOUND_CHANNELS.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    className={`dropdown-item ${activeSound === ch.id ? 'selected' : ''}`}
                    onClick={() => onSelectSound(ch.id)}
                  >
                    <span>{ch.name}</span>
                  </button>
                ))}
              </div>

              {activeSound !== 'off' && (
                <div className="dropdown-volume-row">
                  <Volume2 size={14} />
                  <input
                    type="range"
                    min="0.05"
                    max="1"
                    step="0.01"
                    value={volume}
                    onChange={(e) => onChangeVolume(Number(e.target.value))}
                    className="minimal-range"
                    aria-label="Volume"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
