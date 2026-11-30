import React, { useState } from 'react';
import {
  Clock,
  RotateCcw,
  Plus,
  Pencil,
  Trash2,
  Check,
  X
} from 'lucide-react';
import { formatDurationHuman } from '../utils/timeUtils';

export default function TimerDropdown({
  isOpen,
  onToggle,
  mode,
  onChangeMode,
  use24h,
  showSeconds,
  onToggle24h,
  onToggleSeconds,
  // Standard Timer
  standardTimerTotal = 900,
  onSetStandardTimerDuration,
  // Pomodoro
  pomoPhase,
  onSwitchPomoPhase,
  // Long timer
  longTimerTotal,
  onSetLongTimerDuration,
  // Presets CRUD
  presets,
  activePresetId,
  onSelectPreset,
  onCreatePreset,
  onUpdatePreset,
  onDeletePreset,
  // Queue Adder (tasks themselves display in the Visible Queue below main timer)
  todosCount = 0,
  autoAdvance,
  onToggleAutoAdvance,
  onCreateTodo,
  onResetAllTodos
}) {
  const [timerH, setTimerH] = useState(0);
  const [timerM, setTimerM] = useState(15);
  const [timerS, setTimerS] = useState(0);

  const [customH, setCustomH] = useState(4);
  const [customM, setCustomM] = useState(0);

  // Preset CRUD form
  const [addingPreset, setAddingPreset] = useState(false);
  const [editingPresetId, setEditingPresetId] = useState(null);
  const [presetName, setPresetName] = useState('');
  const [presetH, setPresetH] = useState(0);
  const [presetM, setPresetM] = useState(25);

  // Add to Queue button & inline 1-row form
  const [showQueueAdder, setShowQueueAdder] = useState(false);
  const [todoTitle, setTodoTitle] = useState('');
  const [todoH, setTodoH] = useState(1);
  const [todoM, setTodoM] = useState(0);

  const modeLabel =
    mode === 'clock'
      ? 'Clock'
      : mode === 'timer'
      ? 'Timer'
      : mode === 'pomodoro'
      ? 'Pomodoro'
      : 'Long';
  const modePresets = presets.filter((p) => p.mode === mode);

  function handleStandardTimerSet(e) {
    e.preventDefault();
    const secs = Math.max(
      5,
      Number(timerH) * 3600 + Number(timerM) * 60 + Number(timerS)
    );
    onSetStandardTimerDuration(secs);
  }

  function handleCustomDuration(e) {
    e.preventDefault();
    const secs = Math.max(60, Number(customH) * 3600 + Number(customM) * 60);
    onSetLongTimerDuration(secs);
  }

  function startNewPreset() {
    setEditingPresetId(null);
    setPresetName('');
    if (mode === 'timer') {
      setPresetH(Math.floor(standardTimerTotal / 3600));
      setPresetM(Math.max(1, Math.floor((standardTimerTotal % 3600) / 60)));
    } else if (mode === 'pomodoro') {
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

  return (
    <div className="menu-anchor">
      <button
        type="button"
        className={`outline-btn ${isOpen || mode !== 'clock' ? 'is-engaged' : ''}`}
        onClick={onToggle}
        aria-expanded={isOpen}
      >
        <Clock size={14} />
        <span>{modeLabel}</span>
      </button>

      {isOpen && (
        <div className="dropdown-panel dropdown-panel--timer-compact">
          {/* Mode Selector: Clock | Timer | Pomodoro | Long */}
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
              className={`outline-chip ${mode === 'timer' ? 'selected' : ''}`}
              onClick={() => onChangeMode('timer')}
            >
              Timer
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

          {/* Clock Options */}
          {mode === 'clock' && (
            <div className="seg-row">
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
                Seconds
              </button>
            </div>
          )}

          {/* Standard Timer Duration Picker (Quick chips + Custom h:m:s) */}
          {mode === 'timer' && (
            <div className="compact-duration-bar">
              <div className="compact-duration-chips">
                {[300, 600, 900, 1800, 2700, 3600].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    className={`outline-chip ${standardTimerTotal === sec ? 'selected' : ''}`}
                    onClick={() => onSetStandardTimerDuration(sec)}
                  >
                    {formatDurationHuman(sec)}
                  </button>
                ))}
              </div>

              <form className="compact-hm-row" onSubmit={handleStandardTimerSet}>
                <input
                  type="number"
                  min="0"
                  max="24"
                  value={timerH}
                  onChange={(e) => setTimerH(e.target.value)}
                  className="minimal-input minimal-input--num"
                  aria-label="Hours"
                />
                <span className="mono-dim">h</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={timerM}
                  onChange={(e) => setTimerM(e.target.value)}
                  className="minimal-input minimal-input--num"
                  aria-label="Minutes"
                />
                <span className="mono-dim">m</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={timerS}
                  onChange={(e) => setTimerS(e.target.value)}
                  className="minimal-input minimal-input--num"
                  aria-label="Seconds"
                />
                <span className="mono-dim">s</span>
                <button type="submit" className="outline-chip">
                  Set
                </button>
              </form>
            </div>
          )}

          {/* Pomodoro Options */}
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

          {/* Long Session Duration Picker (Single Compact Row!) */}
          {mode === 'long_timer' && (
            <div className="compact-duration-bar">
              <div className="compact-duration-chips">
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
                  aria-label="Hours"
                />
                <span className="mono-dim">h</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={customM}
                  onChange={(e) => setCustomM(e.target.value)}
                  className="minimal-input minimal-input--num"
                  aria-label="Minutes"
                />
                <span className="mono-dim">m</span>
                <button type="submit" className="outline-chip">
                  Set
                </button>
              </form>
            </div>
          )}

          {/* Compact Presets Bar */}
          {(mode === 'timer' || mode === 'pomodoro' || mode === 'long_timer') && (
            <div className="compact-presets-section">
              <div className="compact-presets-chips">
                {modePresets.map((p) => (
                  <div
                    key={p.id}
                    className={`preset-inline-pill ${activePresetId === p.id ? 'selected' : ''}`}
                  >
                    <button
                      type="button"
                      className="preset-inline-pill__btn"
                      onClick={() => onSelectPreset(p)}
                    >
                      <span>{p.name}</span>
                      <span className="mono-dim">{formatDurationHuman(p.duration_seconds)}</span>
                    </button>
                    <button
                      type="button"
                      className="preset-inline-pill__icon"
                      onClick={() => startEditPreset(p)}
                      title="Edit preset"
                    >
                      <Pencil size={10} />
                    </button>
                    <button
                      type="button"
                      className="preset-inline-pill__icon"
                      onClick={() => onDeletePreset(p.id)}
                      title="Delete preset"
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                ))}

                {!addingPreset && (
                  <button
                    type="button"
                    className="outline-chip"
                    onClick={startNewPreset}
                    title="Save new preset"
                  >
                    <Plus size={12} style={{ marginRight: 3 }} />
                    <span>Preset</span>
                  </button>
                )}
              </div>

              {addingPreset && (
                <form className="compact-form__row" onSubmit={submitPreset}>
                  <input
                    type="text"
                    placeholder="Preset name..."
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    className="minimal-input"
                    autoFocus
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
                  <span className="mono-dim">h</span>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    value={presetM}
                    onChange={(e) => setPresetM(e.target.value)}
                    className="minimal-input minimal-input--num"
                  />
                  <span className="mono-dim">m</span>
                  <button type="submit" className="mini-icon-btn" title="Save">
                    <Check size={12} />
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    onClick={() => setAddingPreset(false)}
                    title="Cancel"
                  >
                    <X size={12} />
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Add to Queue Action (Never expands downward with a task list; tasks render in Visible Queue below timer!) */}
          {mode === 'long_timer' && (
            <>
              <div className="dropdown-divider" />
              {!showQueueAdder ? (
                <div className="queue-trigger-row">
                  <button
                    type="button"
                    className="outline-btn outline-btn--full"
                    onClick={() => setShowQueueAdder(true)}
                  >
                    <Plus size={13} />
                    <span>Add to Queue</span>
                  </button>

                  {todosCount > 0 && (
                    <>
                      <button
                        type="button"
                        className={`outline-chip ${autoAdvance ? 'selected' : ''}`}
                        onClick={onToggleAutoAdvance}
                        title="Auto-advance to next queue item when finished"
                      >
                        Auto
                      </button>
                      <button
                        type="button"
                        className="mini-icon-btn"
                        onClick={onResetAllTodos}
                        title="Reset all queue timers"
                      >
                        <RotateCcw size={12} />
                      </button>
                    </>
                  )}
                </div>
              ) : (
                <form className="compact-form__row" onSubmit={submitNewTodo}>
                  <input
                    type="text"
                    placeholder="Task for queue..."
                    value={todoTitle}
                    onChange={(e) => setTodoTitle(e.target.value)}
                    className="minimal-input"
                    autoFocus
                    required
                  />
                  <input
                    type="number"
                    min="0"
                    max="12"
                    value={todoH}
                    onChange={(e) => setTodoH(e.target.value)}
                    className="minimal-input minimal-input--num"
                    aria-label="Task hours"
                  />
                  <span className="mono-dim">h</span>
                  <input
                    type="number"
                    min="0"
                    max="59"
                    value={todoM}
                    onChange={(e) => setTodoM(e.target.value)}
                    className="minimal-input minimal-input--num"
                    aria-label="Task minutes"
                  />
                  <span className="mono-dim">m</span>
                  <button type="submit" className="outline-chip selected">
                    Add
                  </button>
                  <button
                    type="button"
                    className="mini-icon-btn"
                    onClick={() => setShowQueueAdder(false)}
                    title="Done"
                  >
                    <X size={12} />
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
