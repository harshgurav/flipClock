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

const POPULAR_ZONES = [
  { iana: 'UTC', label: 'UTC', keywords: 'utc gmt universal' },
  { iana: 'Asia/Kolkata', label: 'India (IST)', keywords: 'india ist mumbai delhi bengaluru bangalore kolkata chennai hyderabad pune' },
  { iana: 'America/New_York', label: 'New York', keywords: 'usa us est edt eastern nyc boston miami washington' },
  { iana: 'America/Los_Angeles', label: 'Los Angeles', keywords: 'usa us pst pdt pacific california san francisco sf seattle' },
  { iana: 'America/Chicago', label: 'Chicago', keywords: 'usa us cst cdt central texas dallas austin' },
  { iana: 'America/Denver', label: 'Denver', keywords: 'usa us mst mdt mountain phoenix' },
  { iana: 'Europe/London', label: 'London', keywords: 'uk britain england gmt bst' },
  { iana: 'Europe/Paris', label: 'Paris', keywords: 'france cet cest europe' },
  { iana: 'Europe/Berlin', label: 'Berlin', keywords: 'germany cet cest frankfurt munich' },
  { iana: 'Europe/Zurich', label: 'Zurich', keywords: 'switzerland geneva cet' },
  { iana: 'Asia/Dubai', label: 'Dubai', keywords: 'uae abu dhabi gst gulf' },
  { iana: 'Asia/Singapore', label: 'Singapore', keywords: 'sg sgt' },
  { iana: 'Asia/Tokyo', label: 'Tokyo', keywords: 'japan jst osaka' },
  { iana: 'Asia/Seoul', label: 'Seoul', keywords: 'korea kst' },
  { iana: 'Asia/Shanghai', label: 'Shanghai', keywords: 'china beijing cst hong kong' },
  { iana: 'Australia/Sydney', label: 'Sydney', keywords: 'australia aest aedt melbourne' },
  { iana: 'America/Toronto', label: 'Toronto', keywords: 'canada est ontario' },
  { iana: 'America/Sao_Paulo', label: 'Sao Paulo', keywords: 'brazil brt' },
  { iana: 'Pacific/Auckland', label: 'Auckland', keywords: 'new zealand nzst' }
];

export function getSearchableTimezones() {
  const seen = new Set();
  const list = [];

  for (const p of POPULAR_ZONES) {
    seen.add(p.iana);
    list.push({
      iana: p.iana,
      label: p.label,
      searchText: `${p.label} ${p.iana} ${p.keywords}`.toLowerCase()
    });
  }

  let allIana = [];
  try {
    if (typeof Intl.supportedValuesOf === 'function') {
      allIana = Intl.supportedValuesOf('timeZone');
    }
  } catch {
    allIana = [];
  }

  // Always include 'UTC' even if Intl.supportedValuesOf omits it in some engines
  if (!seen.has('UTC')) {
    seen.add('UTC');
    list.unshift({ iana: 'UTC', label: 'UTC', searchText: 'utc gmt' });
  }

  for (const z of allIana) {
    if (seen.has(z)) continue;
    seen.add(z);
    const city = z.split('/').pop().replace(/_/g, ' ');
    list.push({
      iana: z,
      label: city,
      searchText: `${city} ${z.replace(/_/g, ' ')}`.toLowerCase()
    });
  }

  return list;
}

export function getAllSupportedTimezones() {
  return getSearchableTimezones().map((item) => item.iana);
}
