import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Moon, Sun, Play, Pause, RotateCcw, Star, Flag, X } from 'lucide-react';
import { api } from './api/client';
import { soundEngine } from './audio/soundEngine';
import { formatCountdown, getWallTimeInZone, pad2, splitSeconds } from './utils/timeUtils';
import FlipClockFace from './components/faces/FlipClockFace';
import TimerDropdown from './components/TimerDropdown';
import ZonesDropdown from './components/ZonesDropdown';
import AudioDropdown from './components/AudioDropdown';
import MobileSettingsMenu from './components/MobileSettingsMenu';
import TaskQueueStrip from './components/TaskQueueStrip';

export default function App() {
  const [nowDate, setNowDate] = useState(() => new Date());

  // Persisted settings
  const [nightMode, setNightMode] = useState(false);
  const [use24h, setUse24h] = useState(false);
  const [showSeconds, setShowSeconds] = useState(true);
  const [autoAdvanceTodos, setAutoAdvanceTodos] = useState(true);
  const [mode, setMode] = useState('clock'); // 'clock' | 'pomodoro' | 'long_timer'

  // Cursor movement visibility, portrait/landscape orientation & active dropdown
  const [isPortrait, setIsPortrait] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(orientation: portrait)')?.matches ?? window.innerHeight > window.innerWidth;
  });
  const [cursorActive, setCursorActive] = useState(true);
  const [openMenu, setOpenMenu] = useState(null); // null | 'timer' | 'zones' | 'audio' | 'mobile'
  const navRef = useRef(null);
  const mobileNavRef = useRef(null);
  const idleTimerRef = useRef(null);

  useEffect(() => {
    function checkOrientation() {
      const mql = window.matchMedia?.('(orientation: portrait)');
      const nextPortrait = mql ? mql.matches : window.innerHeight > window.innerWidth;
      setIsPortrait((prev) => {
        if (prev !== nextPortrait) {
          setOpenMenu(null);
        }
        return nextPortrait;
      });
    }

    checkOrientation();
    const mql = window.matchMedia?.('(orientation: portrait)');
    if (mql?.addEventListener) {
      mql.addEventListener('change', checkOrientation);
    }
    window.addEventListener('resize', checkOrientation);
    window.addEventListener('orientationchange', checkOrientation);
    window.visualViewport?.addEventListener('resize', checkOrientation);

    return () => {
      if (mql?.removeEventListener) {
        mql.removeEventListener('change', checkOrientation);
      }
      window.removeEventListener('resize', checkOrientation);
      window.removeEventListener('orientationchange', checkOrientation);
      window.visualViewport?.removeEventListener('resize', checkOrientation);
    };
  }, []);

  // World clocks CRUD + Default + Split Screen state
  const [timezones, setTimezones] = useState([]);
  const [defaultTimezoneKey, setDefaultTimezoneKey] = useState('local'); // 'local' | string(id)
  const [activeZoneKey, setActiveZoneKey] = useState('local');           // 'local' | number/string(id)
  const [splitEnabled, setSplitEnabled] = useState(false);

  // Presets CRUD
  const [presets, setPresets] = useState([]);
  const [activePresetId, setActivePresetId] = useState(null);

  // Pomodoro, Long Timer & Stopwatch state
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

  // Stopwatch state
  const [stopwatchElapsed, setStopwatchElapsed] = useState(0);
  const [stopwatchRunning, setStopwatchRunning] = useState(false);
  const [stopwatchLaps, setStopwatchLaps] = useState([]);

  // Timed Todos CRUD
  const [todos, setTodos] = useState([]);

  // Simple single-stream audio state
  const [activeSound, setActiveSound] = useState('off');
  const [audioVolume, setAudioVolume] = useState(0.65);

  // Bootstrap persisted data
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

        if (
          settingsRes.active_mode &&
          ['clock', 'pomodoro', 'long_timer', 'stopwatch'].includes(settingsRes.active_mode)
        ) {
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

        // Determine Default Timezone
        const dbDefaultTz = tzRes.find((t) => Number(t.is_default) === 1);
        const savedDefKey = dbDefaultTz
          ? String(dbDefaultTz.id)
          : settingsRes.default_timezone &&
            settingsRes.default_timezone !== 'local' &&
            tzRes.some((t) => String(t.id) === String(settingsRes.default_timezone))
          ? String(settingsRes.default_timezone)
          : 'local';

        setDefaultTimezoneKey(savedDefKey);

        // Boot into Default Timezone (or if >1 timezones exist, show split screen!)
        if (tzRes.length > 1) {
          setSplitEnabled(true);
          const secondZone = tzRes.find((t) => String(t.id) !== savedDefKey) || tzRes[tzRes.length - 1];
          setActiveZoneKey(secondZone ? String(secondZone.id) : savedDefKey);
        } else if (savedDefKey !== 'local') {
          setActiveZoneKey(savedDefKey);
        } else if (tzRes.length === 1) {
          setActiveZoneKey(String(tzRes[0].id));
        } else {
          setActiveZoneKey('local');
        }
      } catch {
        // fallback handled inside api client
      }
    }
    bootstrap();
  }, []);

  // Wall-clock tick
  useEffect(() => {
    const id = setInterval(() => setNowDate(new Date()), 250);
    return () => clearInterval(id);
  }, []);

  // Cursor movement auto-show / auto-hide (never force-closes an open dropdown while interacting)
  const resetIdleTimer = useCallback(() => {
    setCursorActive(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);

    if (openMenu !== null) return;

    const timeoutMs = isPortrait ? 2800 : 2000;
    idleTimerRef.current = setTimeout(() => {
      setCursorActive(false);
    }, timeoutMs);
  }, [openMenu, isPortrait]);

  useEffect(() => {
    resetIdleTimer();
    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetIdleTimer, { passive: true }));
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [resetIdleTimer]);

  // Close open dropdown on outside click or Escape key
  useEffect(() => {
    function handleOutside(e) {
      if (!openMenu) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      const insideDesktop =
        navRef.current &&
        (path.length > 0 ? path.includes(navRef.current) : navRef.current.contains(e.target));
      const insideMobile =
        mobileNavRef.current &&
        (path.length > 0 ? path.includes(mobileNavRef.current) : mobileNavRef.current.contains(e.target));
      if (!insideDesktop && !insideMobile) {
        setOpenMenu(null);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape' && openMenu) {
        setOpenMenu(null);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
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
  const stopwatchRunningRef = useRef(stopwatchRunning);
  stopwatchRunningRef.current = stopwatchRunning;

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

  // Drift-free 1-second ticker for main timer, stopwatch & active timed todo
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

      if (stopwatchRunningRef.current && modeRef.current === 'stopwatch') {
        setStopwatchElapsed((prev) => prev + deltaSec);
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
    setStopwatchRunning(false);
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
    } else if (nextMode === 'stopwatch') {
      setOpenMenu(null);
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

  // Main Timer Start/Pause — completely independent from Queue Timers
  function handleToggleStartPause() {
    soundEngine.ensureContext();
    setTimerRunning((prev) => !prev);
  }

  function handleResetTimer() {
    setTimerRunning(false);
    setTimerRemaining(timerTotal);
  }

  // Stopwatch handlers
  function handleToggleStopwatch() {
    setStopwatchRunning((prev) => !prev);
  }

  function handleLapStopwatch() {
    setStopwatchLaps((prev) => [
      { id: Date.now(), number: prev.length + 1, elapsed: stopwatchElapsed },
      ...prev
    ]);
  }

  function handleResetStopwatch() {
    setStopwatchRunning(false);
    setStopwatchElapsed(0);
    setStopwatchLaps([]);
  }

  function handleRemoveLap(id) {
    setStopwatchLaps((prev) => prev.filter((lap) => lap.id !== id));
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
    const prevActive = makeActive
      ? todos.find((t) => t.id !== todo.id && t.status === 'active')
      : null;

    setTodos((prev) =>
      prev.map((t) => {
        if (t.id === todo.id) return { ...t, status: nextStatus };
        if (makeActive && t.status === 'active') return { ...t, status: 'paused' };
        return t;
      })
    );

    if (prevActive) {
      await api
        .updateTodo(prevActive.id, {
          status: 'paused',
          remaining_seconds: prevActive.remaining_seconds
        })
        .catch(() => {});
    }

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
    if (markingDone && todo.status === 'active' && autoAdvanceTodos) {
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

  // ==========================================
  // TIMEZONES CRUD, DEFAULT, & SPLIT SCREEN
  // ==========================================
  function handleSelectZone(tzOrNull, options = {}) {
    const nextKey = tzOrNull ? String(tzOrNull.id) : 'local';
    setActiveZoneKey(nextKey);
    if (mode !== 'clock') {
      setTimerRunning(false);
      setMode('clock');
      api.updateSettings({ active_mode: 'clock' }).catch(() => {});
    }
    if (!options.keepMenuOpen) {
      setOpenMenu(null);
    }
  }

  async function handleMakeDefaultTimezone(tzOrNull) {
    if (!tzOrNull) {
      setDefaultTimezoneKey('local');
      await api.updateSettings({ default_timezone: 'local' });
      const refreshed = await api.getTimezones();
      setTimezones(refreshed);
    } else {
      const targetId = String(tzOrNull.id);
      setDefaultTimezoneKey(targetId);
      await api.updateTimezone(tzOrNull.id, { is_default: 1 });
      const refreshed = await api.getTimezones();
      setTimezones(refreshed);
    }
  }

  async function handleCreateTimezone(payload) {
    const created = await api.createTimezone(payload);
    const refreshed = await api.getTimezones();
    setTimezones(refreshed);

    // Automatically divide screen into 2 timezones when >1 timezones are added!
    if (refreshed.length > 1) {
      setSplitEnabled(true);
    }
    if (mode !== 'clock') {
      setTimerRunning(false);
      setMode('clock');
      api.updateSettings({ active_mode: 'clock' }).catch(() => {});
    }
    return created;
  }

  async function handleUpdateTimezone(id, payload) {
    await api.updateTimezone(id, payload);
    const refreshed = await api.getTimezones();
    setTimezones(refreshed);
  }

  async function handleDeleteTimezone(id) {
    await api.deleteTimezone(id);
    const refreshed = await api.getTimezones();
    setTimezones(refreshed);

    if (String(defaultTimezoneKey) === String(id)) {
      setDefaultTimezoneKey('local');
    }
    if (String(activeZoneKey) === String(id)) {
      const fallback = refreshed[0] ? String(refreshed[0].id) : 'local';
      setActiveZoneKey(fallback);
    }
    // Return to single clock automatically when <=1 timezones remain
    if (refreshed.length <= 1) {
      setSplitEnabled(false);
    }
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

  // Helper to resolve a zone descriptor from key ('local' or tz.id)
  const resolveZone = useCallback(
    (key) => {
      if (!key || key === 'local') {
        return { key: 'local', id: null, label: 'Local', iana_zone: null };
      }
      const found = timezones.find((t) => String(t.id) === String(key));
      if (!found) {
        return { key: 'local', id: null, label: 'Local', iana_zone: null };
      }
      return { key: String(found.id), id: found.id, label: found.label, iana_zone: found.iana_zone };
    },
    [timezones]
  );

  // Helper to compute FlipClockFace props for any zone
  const buildClockDigits = useCallback(
    (ianaZone) => {
      const wt = getWallTimeInZone(nowDate, ianaZone);
      const h = use24h ? wt.hours24 : wt.hours12;
      return {
        hoursStr: pad2(h),
        minutesStr: pad2(wt.minutes),
        secondsStr: pad2(wt.seconds),
        ampm: use24h ? '' : wt.ampm
      };
    },
    [nowDate, use24h]
  );

  const isTimerMode = mode === 'pomodoro' || mode === 'long_timer';
  const isStopwatchMode = mode === 'stopwatch';
  const showSplitClocks =
    !isTimerMode && !isStopwatchMode && splitEnabled && timezones.length >= 1;

  // Determine Primary & Secondary Zones when Split Screen is active
  const [primarySplitZone, secondarySplitZone] = useMemo(() => {
    if (!showSplitClocks) return [null, null];

    // Primary pane: user's explicit Default if set to an added timezone, or first added timezone
    let primary =
      defaultTimezoneKey !== 'local'
        ? resolveZone(defaultTimezoneKey)
        : activeZoneKey === 'local'
        ? resolveZone('local')
        : timezones[0]
        ? resolveZone(String(timezones[0].id))
        : resolveZone('local');

    // Secondary pane: activeZoneKey if distinct from primary, else next distinct zone
    let secondary = resolveZone(activeZoneKey);
    if (secondary.key === primary.key) {
      const alt = timezones.find((t) => String(t.id) !== primary.key);
      secondary = alt ? resolveZone(String(alt.id)) : resolveZone('local');
    }

    return [primary, secondary];
  }, [showSplitClocks, defaultTimezoneKey, activeZoneKey, timezones, resolveZone]);

  // Single-clock active zone
  const singleActiveZone = useMemo(() => resolveZone(activeZoneKey), [resolveZone, activeZoneKey]);

  const uiVisible = cursorActive || openMenu !== null;

  // Check if currently selected zone can be offered "Make Default" quick button
  const canOfferMakeDefault =
    !isTimerMode && !isStopwatchMode && String(activeZoneKey) !== String(defaultTimezoneKey);

  // Timer & Stopwatch digits
  const timerParts = splitSeconds(timerRemaining);
  const timerShowHours = mode === 'long_timer' || timerTotal >= 3600 || timerParts.hours > 0;
  const stopwatchParts = splitSeconds(stopwatchElapsed);

  const hasRightQueue =
    (mode === 'long_timer' && todos.length > 0) ||
    (isStopwatchMode && stopwatchLaps.length > 0);

  return (
    <div
      className={`pure-screen ${nightMode ? 'night-mode' : ''} ${
        isPortrait ? 'is-portrait' : 'is-landscape'
      } ${hasRightQueue ? 'has-right-queue' : ''} ${
        openMenu === 'timer' && !isPortrait ? 'menu-open-timer' : ''
      } ${!uiVisible ? 'cursor-idle' : ''}`}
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
          todosCount={todos.length}
          autoAdvance={autoAdvanceTodos}
          onToggleAutoAdvance={handleToggleAutoAdvance}
          onCreateTodo={handleCreateTodo}
          onResetAllTodos={handleResetAllTodos}
        />

        <ZonesDropdown
          isOpen={openMenu === 'zones'}
          onToggle={() => setOpenMenu((m) => (m === 'zones' ? null : 'zones'))}
          timezones={timezones}
          nowDate={nowDate}
          use24h={use24h}
          activeZoneKey={activeZoneKey}
          defaultTimezoneKey={defaultTimezoneKey}
          splitActive={showSplitClocks}
          onToggleSplit={() => setSplitEnabled((v) => !v)}
          onSelectZone={handleSelectZone}
          onMakeDefault={handleMakeDefaultTimezone}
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

      {/* Mobile Top-Right 3-Dash Settings Menu */}
      <div ref={mobileNavRef} className={`mobile-topbar ${uiVisible ? 'visible' : ''}`}>
        <MobileSettingsMenu
          isOpen={openMenu === 'mobile'}
          onToggle={() => setOpenMenu((m) => (m === 'mobile' ? null : 'mobile'))}
          nightMode={nightMode}
          onToggleNightMode={toggleNightMode}
          use24h={use24h}
          onToggle24h={handleToggle24h}
          showSeconds={showSeconds}
          onToggleSeconds={handleToggleSeconds}
          mode={mode}
          onChangeMode={handleChangeMode}
          timerRunning={timerRunning}
          onToggleStartPause={handleToggleStartPause}
          onResetTimer={handleResetTimer}
          stopwatchRunning={stopwatchRunning}
          onToggleStopwatch={handleToggleStopwatch}
          onLapStopwatch={handleLapStopwatch}
          onResetStopwatch={handleResetStopwatch}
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
          timezones={timezones}
          nowDate={nowDate}
          activeZoneKey={activeZoneKey}
          defaultTimezoneKey={defaultTimezoneKey}
          splitActive={showSplitClocks}
          onToggleSplit={() => setSplitEnabled((v) => !v)}
          onSelectZone={handleSelectZone}
          onMakeDefault={handleMakeDefaultTimezone}
          onCreateTimezone={handleCreateTimezone}
          onUpdateTimezone={handleUpdateTimezone}
          onDeleteTimezone={handleDeleteTimezone}
          activeSound={activeSound}
          volume={audioVolume}
          onSelectSound={handleSelectSound}
          onChangeVolume={handleChangeAudioVolume}
        />
      </div>

      {/* Center Stage: Single Flip Clock OR Divided 2-Timezone Split Screen */}
      {showSplitClocks && primarySplitZone && secondarySplitZone ? (
        <main className="split-clock-canvas">
          <div className="split-pane">
            {(() => {
              const d = buildClockDigits(primarySplitZone.iana_zone);
              return (
                <FlipClockFace
                  hoursStr={d.hoursStr}
                  minutesStr={d.minutesStr}
                  secondsStr={d.secondsStr}
                  showHours={true}
                  showSeconds={showSeconds}
                  ampm={d.ampm}
                  zoneLabel={primarySplitZone.label}
                  vertical={isPortrait}
                />
              );
            })()}
          </div>

          <div className="split-divider" aria-hidden="true" />

          <div className="split-pane">
            {(() => {
              const d = buildClockDigits(secondarySplitZone.iana_zone);
              return (
                <FlipClockFace
                  hoursStr={d.hoursStr}
                  minutesStr={d.minutesStr}
                  secondsStr={d.secondsStr}
                  showHours={true}
                  showSeconds={showSeconds}
                  ampm={d.ampm}
                  zoneLabel={secondarySplitZone.label}
                  vertical={isPortrait}
                />
              );
            })()}
          </div>
        </main>
      ) : (
        <main className="center-clock-canvas">
          {isStopwatchMode ? (
            <FlipClockFace
              hoursStr={stopwatchParts.hoursStr}
              minutesStr={stopwatchParts.minutesStr}
              secondsStr={stopwatchParts.secondsStr}
              showHours={stopwatchParts.hours > 0}
              showSeconds={true}
              ampm=""
              vertical={isPortrait}
            />
          ) : isTimerMode ? (
            <FlipClockFace
              hoursStr={timerParts.hoursStr}
              minutesStr={timerParts.minutesStr}
              secondsStr={timerParts.secondsStr}
              showHours={timerShowHours}
              showSeconds={true}
              ampm=""
              vertical={isPortrait}
            />
          ) : (
            (() => {
              const d = buildClockDigits(singleActiveZone.iana_zone);
              return (
                <FlipClockFace
                  hoursStr={d.hoursStr}
                  minutesStr={d.minutesStr}
                  secondsStr={d.secondsStr}
                  showHours={true}
                  showSeconds={showSeconds}
                  ampm={d.ampm}
                  zoneLabel={singleActiveZone.key !== 'local' && uiVisible ? singleActiveZone.label : ''}
                  vertical={isPortrait}
                />
              );
            })()
          )}
        </main>
      )}

      {/* Right-Most Side Visible Queue (Long Timer) OR Stopwatch Laps */}
      {mode === 'long_timer' && todos.length > 0 && (
        <TaskQueueStrip
          todos={todos}
          uiVisible={uiVisible}
          onToggleQueueItem={handleToggleTodoPlay}
          onCompleteTodo={handleCompleteTodo}
          onResetTodo={handleResetTodo}
          onDeleteTodo={handleDeleteTodo}
        />
      )}

      {isStopwatchMode && stopwatchLaps.length > 0 && (
        <aside className="right-queue-rail" aria-label="Stopwatch Laps">
          <div className="right-queue-list">
            {stopwatchLaps.map((lap) => (
              <div key={lap.id} className="queue-card" style={{ cursor: 'default' }}>
                <div className="queue-card__left">
                  <span className="queue-card__title">Lap {lap.number}</span>
                </div>
                <div className="queue-card__right">
                  <span className="queue-card__time">
                    {formatCountdown(lap.elapsed, lap.elapsed >= 3600)}
                  </span>
                  {uiVisible && (
                    <div className="queue-card__actions">
                      <button
                        type="button"
                        className="queue-micro-btn"
                        onClick={() => handleRemoveLap(lap.id)}
                        title="Remove lap"
                      >
                        <X size={12} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </aside>
      )}

      {/* Subtle Bottom Action Bar — Separate Main Controls */}
      {(isTimerMode ||
        isStopwatchMode ||
        canOfferMakeDefault ||
        (isPortrait && timezones.length > 0)) && (
        <div className={`floating-bottombar ${uiVisible ? 'visible' : ''}`}>
          {isStopwatchMode ? (
            <>
              <button
                type="button"
                className="outline-btn"
                onClick={handleToggleStopwatch}
              >
                {stopwatchRunning ? <Pause size={14} /> : <Play size={14} />}
                <span>{stopwatchRunning ? 'Pause' : 'Start'}</span>
              </button>

              {stopwatchRunning && (
                <button
                  type="button"
                  className="outline-btn"
                  onClick={handleLapStopwatch}
                  title="Record Lap"
                >
                  <Flag size={13} />
                  <span>Lap</span>
                </button>
              )}

              <button
                type="button"
                className="outline-btn"
                onClick={handleResetStopwatch}
                title="Reset Stopwatch"
              >
                <RotateCcw size={14} />
              </button>
            </>
          ) : isTimerMode ? (
            <>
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
                title="Reset Main Timer"
              >
                <RotateCcw size={14} />
              </button>
            </>
          ) : isPortrait && timezones.length > 0 ? (
            <div className="mobile-bottom-zones">
              <button
                type="button"
                className={`outline-btn ${activeZoneKey === 'local' ? 'is-engaged' : ''}`}
                onClick={() => handleSelectZone(null)}
              >
                <span>Local</span>
              </button>
              {timezones.map((tz) => (
                <button
                  key={tz.id}
                  type="button"
                  className={`outline-btn ${String(activeZoneKey) === String(tz.id) ? 'is-engaged' : ''}`}
                  onClick={() => handleSelectZone(tz)}
                >
                  <span>{tz.label}</span>
                </button>
              ))}
            </div>
          ) : (
            canOfferMakeDefault && (
              <button
                type="button"
                className="outline-btn"
                onClick={() =>
                  handleMakeDefaultTimezone(
                    singleActiveZone.key === 'local'
                      ? null
                      : timezones.find((t) => String(t.id) === singleActiveZone.key)
                  )
                }
              >
                <Star size={13} />
                <span>Set {singleActiveZone.label} as Default</span>
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
