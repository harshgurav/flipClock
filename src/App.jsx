import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun, Play, Pause, RotateCcw } from 'lucide-react';
import { api } from './api/client';
import { soundEngine } from './audio/soundEngine';
import { formatCountdown, getWallTimeInZone, pad2, splitSeconds } from './utils/timeUtils';
import FlipClockFace from './components/faces/FlipClockFace';
import TimerDropdown from './components/TimerDropdown';
import ZonesDropdown from './components/ZonesDropdown';
import AudioDropdown from './components/AudioDropdown';

export default function App() {
  const [nowDate, setNowDate] = useState(() => new Date());

  // Persisted settings
  const [nightMode, setNightMode] = useState(false);
  const [use24h, setUse24h] = useState(false);
  const [showSeconds, setShowSeconds] = useState(true);
  const [autoAdvanceTodos, setAutoAdvanceTodos] = useState(true);
  const [mode, setMode] = useState('clock'); // 'clock' | 'pomodoro' | 'long_timer'

  // Cursor movement visibility & active dropdown
  const [cursorActive, setCursorActive] = useState(true);
  const [openMenu, setOpenMenu] = useState(null); // null | 'timer' | 'zones' | 'audio'
  const navRef = useRef(null);
  const idleTimerRef = useRef(null);

  // World clocks CRUD
  const [timezones, setTimezones] = useState([]);
  const [selectedZone, setSelectedZone] = useState(null);

  // Presets CRUD
  const [presets, setPresets] = useState([]);
  const [activePresetId, setActivePresetId] = useState(null);

  // Pomodoro & Long Timer state
  const [pomoConfig, setPomoConfig] = useState({
    work: 1500,
    short_break: 300,
    long_break: 900,
    cycles: 4
  });
  const [pomoPhase, setPomoPhase] = useState('work');
  const [pomoCycle, setPomoCycle] = useState(1);
  const [longTimerTotal, setLongTimerTotal] = useState(14400);

  const [timerRemaining, setTimerRemaining] = useState(1500);
  const [timerTotal, setTimerTotal] = useState(1500);
  const [timerRunning, setTimerRunning] = useState(false);

  // Timed Todos CRUD
  const [todos, setTodos] = useState([]);

  // Simple single-stream audio state
  const [activeSound, setActiveSound] = useState('off');
  const [audioVolume, setAudioVolume] = useState(0.65);

  // Bootstrap persisted data from SQLite
  useEffect(() => {
    async function bootstrap() {
      try {
        const [settingsRes, tzRes, presetsRes, todosRes] = await Promise.all([
          api.getSettings(),
          api.getTimezones(),
          api.getPresets(),
          api.getTodos()
        ]);

        if (settingsRes.night_mode) setNightMode(settingsRes.night_mode === 'true');
        if (settingsRes.use_24h) setUse24h(settingsRes.use_24h === 'true');
        if (settingsRes.show_seconds) setShowSeconds(settingsRes.show_seconds !== 'false');
        if (settingsRes.auto_advance_todos) {
          setAutoAdvanceTodos(settingsRes.auto_advance_todos !== 'false');
        }

        const savedLong = Number(settingsRes.long_timer_seconds) || 14400;
        setLongTimerTotal(savedLong);

        if (settingsRes.active_mode && ['clock', 'pomodoro', 'long_timer'].includes(settingsRes.active_mode)) {
          const initialMode = settingsRes.active_mode;
          setMode(initialMode);
          if (initialMode === 'long_timer') {
            setTimerTotal(savedLong);
            setTimerRemaining(savedLong);
          }
        }

        setTimezones(tzRes);
        setPresets(presetsRes);
        setTodos(todosRes);
      } catch {
        // silent fallback if offline
      }
    }
    bootstrap();
  }, []);

  // Wall-clock tick
  useEffect(() => {
    const id = setInterval(() => setNowDate(new Date()), 250);
    return () => clearInterval(id);
  }, []);

  // Cursor movement auto-show / auto-hide
  const resetIdleTimer = useCallback(() => {
    setCursorActive(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);

    idleTimerRef.current = setTimeout(() => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT') return; // keep visible while actively typing
      setOpenMenu(null);
      setCursorActive(false);
    }, openMenu ? 5500 : 2000);
  }, [openMenu]);

  useEffect(() => {
    resetIdleTimer();
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetIdleTimer, { passive: true }));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [resetIdleTimer]);

  // Close open dropdown when clicking outside top menu
  useEffect(() => {
    function handleOutside(e) {
      if (openMenu && navRef.current && !navRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [openMenu]);

  // Refs for drift-free countdown loop
  const todosRef = useRef(todos);
  todosRef.current = todos;
  const autoAdvanceRef = useRef(autoAdvanceTodos);
  autoAdvanceRef.current = autoAdvanceTodos;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const pomoPhaseRef = useRef(pomoPhase);
  pomoPhaseRef.current = pomoPhase;
  const pomoCycleRef = useRef(pomoCycle);
  pomoCycleRef.current = pomoCycle;
  const pomoConfigRef = useRef(pomoConfig);
  pomoConfigRef.current = pomoConfig;
  const timerTotalRef = useRef(timerTotal);
  timerTotalRef.current = timerTotal;
  const timerRunningRef = useRef(timerRunning);
  timerRunningRef.current = timerRunning;

  const handleMainTimerFinished = useCallback(async () => {
    soundEngine.playChime('complete');
    const curMode = modeRef.current;

    if (curMode === 'pomodoro') {
      const curPhase = pomoPhaseRef.current;
      const cfg = pomoConfigRef.current;
      const curCycle = pomoCycleRef.current;

      if (curPhase === 'work') {
        api
          .createSession({
            mode: 'pomodoro',
            label: `Pomodoro #${curCycle}`,
            planned_seconds: cfg.work,
            actual_seconds: cfg.work,
            completed_todos_count: 0
          })
          .catch(() => {});

        if (curCycle >= cfg.cycles) {
          setPomoPhase('long_break');
          setTimerTotal(cfg.long_break);
          setTimerRemaining(cfg.long_break);
          setPomoCycle(1);
        } else {
          setPomoPhase('short_break');
          setTimerTotal(cfg.short_break);
          setTimerRemaining(cfg.short_break);
          setPomoCycle(curCycle + 1);
        }
        setTimerRunning(false);
      } else {
        setPomoPhase('work');
        setTimerTotal(cfg.work);
        setTimerRemaining(cfg.work);
        setTimerRunning(false);
      }
    } else if (curMode === 'long_timer') {
      setTimerRunning(false);
      api
        .createSession({
          mode: 'long_timer',
          label: 'Long Session',
          planned_seconds: timerTotalRef.current,
          actual_seconds: timerTotalRef.current,
          completed_todos_count: todosRef.current.filter((t) => t.status === 'completed').length
        })
        .catch(() => {});
    }
  }, []);

  // Drift-free 1-second countdown for main timer + active timed todo
  const syncCounterRef = useRef(0);

  useEffect(() => {
    let lastTick = Date.now();

    const interval = setInterval(() => {
      const now = Date.now();
      const deltaSec = Math.floor((now - lastTick) / 1000);
      if (deltaSec < 1) return;
      lastTick += deltaSec * 1000;

      if (timerRunningRef.current && (modeRef.current === 'pomodoro' || modeRef.current === 'long_timer')) {
        setTimerRemaining((prev) => {
          if (prev <= deltaSec) {
            setTimeout(() => handleMainTimerFinished(), 0);
            return 0;
          }
          return prev - deltaSec;
        });
      }

      const currentTodos = todosRef.current;
      const activeTask = currentTodos.find((t) => t.status === 'active');

      if (activeTask) {
        const nextRem = Math.max(0, activeTask.remaining_seconds - deltaSec);
        if (nextRem === 0) {
          soundEngine.playChime('task');
          const nextTask = autoAdvanceRef.current
            ? currentTodos.find(
                (t) => t.id !== activeTask.id && (t.status === 'pending' || t.status === 'paused')
              )
            : null;

          setTodos((prev) =>
            prev.map((t) => {
              if (t.id === activeTask.id) return { ...t, remaining_seconds: 0, status: 'completed' };
              if (nextTask && t.id === nextTask.id) return { ...t, status: 'active' };
              return t;
            })
          );

          api.updateTodo(activeTask.id, { remaining_seconds: 0, status: 'completed' }).catch(() => {});
          if (nextTask) {
            api.updateTodo(nextTask.id, { status: 'active', exclusiveActive: true }).catch(() => {});
          }
        } else {
          setTodos((prev) =>
            prev.map((t) => (t.id === activeTask.id ? { ...t, remaining_seconds: nextRem } : t))
          );

          syncCounterRef.current += deltaSec;
          if (syncCounterRef.current >= 10) {
            syncCounterRef.current = 0;
            api.updateTodo(activeTask.id, { remaining_seconds: nextRem }).catch(() => {});
          }
        }
      }
    }, 250);

    return () => clearInterval(interval);
  }, [handleMainTimerFinished]);

  // Settings & Toggles
  function toggleNightMode() {
    setNightMode((prev) => {
      const next = !prev;
      api.updateSettings({ night_mode: String(next) }).catch(() => {});
      return next;
    });
  }

  function handleToggle24h() {
    setUse24h((prev) => {
      const next = !prev;
      api.updateSettings({ use_24h: String(next) }).catch(() => {});
      return next;
    });
  }

  function handleToggleSeconds() {
    setShowSeconds((prev) => {
      const next = !prev;
      api.updateSettings({ show_seconds: String(next) }).catch(() => {});
      return next;
    });
  }

  function handleToggleAutoAdvance() {
    setAutoAdvanceTodos((prev) => {
      const next = !prev;
      api.updateSettings({ auto_advance_todos: String(next) }).catch(() => {});
      return next;
    });
  }

  // Mode & Timer handlers
  function handleChangeMode(nextMode) {
    setTimerRunning(false);
    setMode(nextMode);
    setActivePresetId(null);
    api.updateSettings({ active_mode: nextMode }).catch(() => {});

    if (nextMode === 'pomodoro') {
      const dur = pomoConfig[pomoPhase] || 1500;
      setTimerTotal(dur);
      setTimerRemaining(dur);
    } else if (nextMode === 'long_timer') {
      setTimerTotal(longTimerTotal);
      setTimerRemaining(longTimerTotal);
    }
  }

  function handleSwitchPomoPhase(phase) {
    setTimerRunning(false);
    setPomoPhase(phase);
    const dur = pomoConfig[phase] || 1500;
    setTimerTotal(dur);
    setTimerRemaining(dur);
  }

  function handleSetLongTimerDuration(seconds) {
    setTimerRunning(false);
    setLongTimerTotal(seconds);
    setTimerTotal(seconds);
    setTimerRemaining(seconds);
    setActivePresetId(null);
    api.updateSettings({ long_timer_seconds: String(seconds) }).catch(() => {});
  }

  function handleToggleStartPause() {
    soundEngine.ensureContext();
    const nextRunning = !timerRunning;
    setTimerRunning(nextRunning);

    if (mode === 'long_timer' && autoAdvanceTodos) {
      if (nextRunning) {
        const alreadyActive = todos.find((t) => t.status === 'active');
        if (!alreadyActive) {
          const candidate =
            todos.find((t) => t.status === 'paused') ||
            todos.find((t) => t.status === 'pending');
          if (candidate) {
            setTodos((prev) =>
              prev.map((t) => (t.id === candidate.id ? { ...t, status: 'active' } : t))
            );
            api.updateTodo(candidate.id, { status: 'active', exclusiveActive: true }).catch(() => {});
          }
        }
      } else {
        const currentlyActive = todos.find((t) => t.status === 'active');
        if (currentlyActive) {
          setTodos((prev) =>
            prev.map((t) => (t.id === currentlyActive.id ? { ...t, status: 'paused' } : t))
          );
          api
            .updateTodo(currentlyActive.id, {
              status: 'paused',
              remaining_seconds: currentlyActive.remaining_seconds
            })
            .catch(() => {});
        }
      }
    }
  }

  function handleResetTimer() {
    setTimerRunning(false);
    setTimerRemaining(timerTotal);
  }

  // Presets CRUD
  function handleSelectPreset(preset) {
    setTimerRunning(false);
    setActivePresetId(preset.id);
    if (preset.mode === 'pomodoro') {
      setPomoConfig({
        work: preset.duration_seconds,
        short_break: preset.short_break_seconds || 300,
        long_break: preset.long_break_seconds || 900,
        cycles: preset.cycles_before_long_break || 4
      });
      setPomoPhase('work');
      setPomoCycle(1);
      setTimerTotal(preset.duration_seconds);
      setTimerRemaining(preset.duration_seconds);
    } else {
      setLongTimerTotal(preset.duration_seconds);
      setTimerTotal(preset.duration_seconds);
      setTimerRemaining(preset.duration_seconds);
      api.updateSettings({ long_timer_seconds: String(preset.duration_seconds) }).catch(() => {});
    }
  }

  async function handleCreatePreset(payload) {
    const created = await api.createPreset(payload);
    setPresets((prev) => [...prev, created]);
    handleSelectPreset(created);
  }

  async function handleUpdatePreset(id, payload) {
    const updated = await api.updatePreset(id, payload);
    setPresets((prev) => prev.map((p) => (p.id === id ? updated : p)));
    if (activePresetId === id) handleSelectPreset(updated);
  }

  async function handleDeletePreset(id) {
    await api.deletePreset(id);
    setPresets((prev) => prev.filter((p) => p.id !== id));
    if (activePresetId === id) setActivePresetId(null);
  }

  // Timed Todos CRUD
  async function handleCreateTodo(payload) {
    const created = await api.createTodo(payload);
    setTodos((prev) => [...prev, created]);
  }

  async function handleUpdateTodo(id, payload) {
    const updated = await api.updateTodo(id, payload);
    setTodos((prev) => prev.map((t) => (t.id === id ? updated : t)));
  }

  async function handleDeleteTodo(id) {
    await api.deleteTodo(id);
    setTodos((prev) => prev.filter((t) => t.id !== id));
  }

  async function handleToggleTodoPlay(todo) {
    soundEngine.ensureContext();
    const makeActive = todo.status !== 'active';
    const nextStatus = makeActive ? 'active' : 'paused';

    setTodos((prev) =>
      prev.map((t) => {
        if (t.id === todo.id) return { ...t, status: nextStatus };
        if (makeActive && t.status === 'active') return { ...t, status: 'paused' };
        return t;
      })
    );

    await api.updateTodo(todo.id, {
      status: nextStatus,
      remaining_seconds: todo.remaining_seconds,
      exclusiveActive: makeActive
    });
  }

  async function handleCompleteTodo(todo) {
    const markingDone = todo.status !== 'completed';
    const nextStatus = markingDone ? 'completed' : 'pending';
    const nextRem = markingDone ? 0 : todo.allocated_seconds;

    if (markingDone) soundEngine.playChime('task');

    let nextCandidate = null;
    if (markingDone && todo.status === 'active' && autoAdvanceTodos && timerRunning) {
      nextCandidate = todos.find(
        (t) => t.id !== todo.id && (t.status === 'pending' || t.status === 'paused')
      );
    }

    setTodos((prev) =>
      prev.map((t) => {
        if (t.id === todo.id) return { ...t, status: nextStatus, remaining_seconds: nextRem };
        if (nextCandidate && t.id === nextCandidate.id) return { ...t, status: 'active' };
        return t;
      })
    );

    await api.updateTodo(todo.id, { status: nextStatus, remaining_seconds: nextRem });
    if (nextCandidate) {
      await api.updateTodo(nextCandidate.id, { status: 'active', exclusiveActive: true });
    }
  }

  async function handleResetTodo(id) {
    const reset = await api.resetTodo(id);
    setTodos((prev) => prev.map((t) => (t.id === id ? reset : t)));
  }

  async function handleResetAllTodos() {
    const rows = await api.resetAllTodos();
    setTodos(rows);
  }

  // Timezones CRUD
  async function handleCreateTimezone(payload) {
    await api.createTimezone(payload);
    const refreshed = await api.getTimezones();
    setTimezones(refreshed);
  }

  async function handleUpdateTimezone(id, payload) {
    const updated = await api.updateTimezone(id, payload);
    const refreshed = await api.getTimezones();
    setTimezones(refreshed);
    if (selectedZone?.id === id) setSelectedZone(updated);
  }

  async function handleDeleteTimezone(id) {
    await api.deleteTimezone(id);
    setTimezones((prev) => prev.filter((tz) => tz.id !== id));
    if (selectedZone?.id === id) setSelectedZone(null);
  }

  // Simple Single Audio Selector
  function handleSelectSound(soundId) {
    setActiveSound(soundId);
    soundEngine.selectSingleSound(soundId, audioVolume);
  }

  function handleChangeAudioVolume(val) {
    setAudioVolume(val);
    if (activeSound !== 'off') {
      soundEngine.selectSingleSound(activeSound, val);
    }
  }

  // Compute Flip Clock Digits
  const wallTimeParts = useMemo(
    () => getWallTimeInZone(nowDate, selectedZone?.iana_zone),
    [nowDate, selectedZone]
  );

  const isTimerMode = mode === 'pomodoro' || mode === 'long_timer';

  let hoursStr = '00';
  let minutesStr = '00';
  let secondsStr = '00';
  let flipShowHours = true;
  let flipShowSeconds = showSeconds;
  let ampm = '';

  if (!isTimerMode) {
    const h = use24h ? wallTimeParts.hours24 : wallTimeParts.hours12;
    hoursStr = pad2(h);
    minutesStr = pad2(wallTimeParts.minutes);
    secondsStr = pad2(wallTimeParts.seconds);
    ampm = use24h ? '' : wallTimeParts.ampm;
  } else {
    const parts = splitSeconds(timerRemaining);
    hoursStr = parts.hoursStr;
    minutesStr = parts.minutesStr;
    secondsStr = parts.secondsStr;
    flipShowHours = mode === 'long_timer' || timerTotal >= 3600 || parts.hours > 0;
    flipShowSeconds = true;
  }

  const activeTodo = useMemo(
    () => todos.find((t) => t.status === 'active') || todos.find((t) => t.status === 'paused') || null,
    [todos]
  );

  const uiVisible = cursorActive || openMenu !== null;

  return (
    <div
      className={`pure-screen ${nightMode ? 'night-mode' : ''} ${!uiVisible ? 'cursor-idle' : ''}`}
    >
      {/* Top Subtle Outline Controls — Only visible when cursor moves */}
      <nav ref={navRef} className={`floating-topbar ${uiVisible ? 'visible' : ''}`}>
        <TimerDropdown
          isOpen={openMenu === 'timer'}
          onToggle={() => setOpenMenu((m) => (m === 'timer' ? null : 'timer'))}
          mode={mode}
          onChangeMode={handleChangeMode}
          use24h={use24h}
          showSeconds={showSeconds}
          onToggle24h={handleToggle24h}
          onToggleSeconds={handleToggleSeconds}
          pomoPhase={pomoPhase}
          onSwitchPomoPhase={handleSwitchPomoPhase}
          longTimerTotal={longTimerTotal}
          onSetLongTimerDuration={handleSetLongTimerDuration}
          presets={presets}
          activePresetId={activePresetId}
          onSelectPreset={handleSelectPreset}
          onCreatePreset={handleCreatePreset}
          onUpdatePreset={handleUpdatePreset}
          onDeletePreset={handleDeletePreset}
          todos={todos}
          autoAdvance={autoAdvanceTodos}
          onToggleAutoAdvance={handleToggleAutoAdvance}
          onCreateTodo={handleCreateTodo}
          onUpdateTodo={handleUpdateTodo}
          onDeleteTodo={handleDeleteTodo}
          onToggleTodoPlay={handleToggleTodoPlay}
          onCompleteTodo={handleCompleteTodo}
          onResetTodo={handleResetTodo}
          onResetAllTodos={handleResetAllTodos}
        />

        <ZonesDropdown
          isOpen={openMenu === 'zones'}
          onToggle={() => setOpenMenu((m) => (m === 'zones' ? null : 'zones'))}
          timezones={timezones}
          nowDate={nowDate}
          use24h={use24h}
          selectedZone={selectedZone}
          onSelectZone={(tz) => {
            setSelectedZone(tz);
            if (mode !== 'clock') setMode('clock');
            setOpenMenu(null);
          }}
          onCreateTimezone={handleCreateTimezone}
          onUpdateTimezone={handleUpdateTimezone}
          onDeleteTimezone={handleDeleteTimezone}
        />

        <AudioDropdown
          isOpen={openMenu === 'audio'}
          onToggle={() => setOpenMenu((m) => (m === 'audio' ? null : 'audio'))}
          activeSound={activeSound}
          volume={audioVolume}
          onSelectSound={handleSelectSound}
          onChangeVolume={handleChangeAudioVolume}
        />

        <button
          type="button"
          className={`outline-btn ${nightMode ? 'is-engaged' : ''}`}
          onClick={toggleNightMode}
          title="Night Mode"
        >
          {nightMode ? <Sun size={14} /> : <Moon size={14} />}
          <span>Night</span>
        </button>
      </nav>

      {/* Center Stage: ONLY the Flip Clock */}
      <main className="center-clock-canvas">
        <FlipClockFace
          hoursStr={hoursStr}
          minutesStr={minutesStr}
          secondsStr={secondsStr}
          showHours={flipShowHours}
          showSeconds={flipShowSeconds}
          ampm={ampm}
        />
      </main>

      {/* Subtle Bottom Timer Controls — Only in timer mode & ONLY when cursor moves */}
      {isTimerMode && (
        <div className={`floating-bottombar ${uiVisible ? 'visible' : ''}`}>
          <button
            type="button"
            className="outline-btn"
            onClick={handleToggleStartPause}
          >
            {timerRunning ? <Pause size={14} /> : <Play size={14} />}
            <span>{timerRunning ? 'Pause' : 'Start'}</span>
          </button>

          <button
            type="button"
            className="outline-btn"
            onClick={handleResetTimer}
            title="Reset"
          >
            <RotateCcw size={14} />
          </button>

          {mode === 'long_timer' && activeTodo && (
            <button
              type="button"
              className="outline-btn"
              onClick={() => setOpenMenu('timer')}
            >
              <span>
                {activeTodo.title} ·{' '}
                {formatCountdown(activeTodo.remaining_seconds, activeTodo.allocated_seconds >= 3600)}
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
