export function pad2(n) {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

export function splitSeconds(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return {
    hours,
    minutes,
    seconds,
    hoursStr: pad2(hours),
    minutesStr: pad2(minutes),
    secondsStr: pad2(seconds)
  };
}

export function formatCountdown(totalSeconds, forceHours = false) {
  const { hours, hoursStr, minutesStr, secondsStr } = splitSeconds(totalSeconds);
  if (forceHours || hours > 0) {
    return `${hoursStr}:${minutesStr}:${secondsStr}`;
  }
  return `${minutesStr}:${secondsStr}`;
}

export function formatDurationHuman(totalSeconds) {
  const safe = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  if (m > 0 && s > 0 && h === 0 && m < 5) return `${m}m ${s}s`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
}

export function getWallTimeInZone(nowDate, ianaZone) {
  const targetZone = ianaZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: targetZone,
      hour12: false,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).formatToParts(nowDate);

    const map = {};
    for (const p of parts) {
      map[p.type] = p.value;
    }

    let hours24 = Number(map.hour);
    if (hours24 === 24) hours24 = 0;
    const minutes = Number(map.minute);
    const seconds = Number(map.second);
    const dayOfMonth = Number(map.day);
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    const ampm = hours24 >= 12 ? 'PM' : 'AM';
    const isDaytime = hours24 >= 6 && hours24 < 18;

    // Offset string e.g. GMT+5:30 or GMT-4
    const offsetParts = new Intl.DateTimeFormat('en-US', {
      timeZone: targetZone,
      timeZoneName: 'shortOffset'
    }).formatToParts(nowDate);
    const tzNamePart = offsetParts.find((p) => p.type === 'timeZoneName')?.value || targetZone;

    const dateLabel = `${map.weekday}, ${map.month} ${map.day}, ${map.year}`;

    return {
      hours24,
      hours12,
      minutes,
      seconds,
      ms: nowDate.getMilliseconds(),
      dayOfMonth,
      ampm,
      isDaytime,
      dateLabel,
      offsetLabel: tzNamePart,
      weekday: map.weekday
    };
  } catch {
    const hours24 = nowDate.getHours();
    const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
    return {
      hours24,
      hours12,
      minutes: nowDate.getMinutes(),
      seconds: nowDate.getSeconds(),
      ms: nowDate.getMilliseconds(),
      dayOfMonth: nowDate.getDate(),
      ampm: hours24 >= 12 ? 'PM' : 'AM',
      isDaytime: hours24 >= 6 && hours24 < 18,
      dateLabel: nowDate.toDateString(),
      offsetLabel: 'Local',
      weekday: ''
    };
  }
}

export function getAllSupportedTimezones() {
  try {
    if (typeof Intl.supportedValuesOf === 'function') {
      return Intl.supportedValuesOf('timeZone');
    }
  } catch {
    // fallback below
  }
  return [
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'America/Toronto',
    'America/Sao_Paulo',
    'Europe/London',
    'Europe/Paris',
    'Europe/Berlin',
    'Europe/Zurich',
    'Asia/Dubai',
    'Asia/Kolkata',
    'Asia/Singapore',
    'Asia/Tokyo',
    'Asia/Seoul',
    'Asia/Shanghai',
    'Australia/Sydney',
    'Pacific/Auckland'
  ];
}
