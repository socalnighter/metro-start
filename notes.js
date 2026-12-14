'use strict';
/* Notes: clickable links, and an optional time ("Dentist Friday 3pm") that turns a note into a small calendar event:
   finding a date and time in what you type, showing it, reminding you, and adding it to your calendar.
   Times are stored as { at: milliseconds, allDay: true/false } in your own time zone. */
const Notes = (() => {
  // ---- links: web addresses and email addresses in the text
  const LINK = /\b((?:https?:\/\/|www\.)[^\s<>"]+|[a-z0-9][a-z0-9-]*(?:\.[a-z0-9-]+)*\.(?:com|org|net|edu|gov|io|dev|app|ai|co|us|uk|ca|de|fr|ir|info|me|tv|ly|gg)(?:\/[^\s<>"]*)?|[\w.+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi;
  // Split text into strings and { text, href } links
  function links(text) {
    const out = [];
    let last = 0;
    for (const m of text.matchAll(LINK)) {
      let raw = m[0];
      // a sentence's last punctuation isn't part of the address
      while (/[.,;:!?)\]'"’”]$/.test(raw) && !(raw.endsWith(')') && raw.includes('('))) raw = raw.slice(0, -1);
      if (!raw) continue;
      const start = m.index;
      const before = text[start - 1];
      if (before === '@' || (before && /[\w.]/.test(before))) continue; // middle of something else
      if (start > last) out.push(text.slice(last, start));
      const href = raw.includes('@') && !/^https?:/i.test(raw) && !raw.includes('/') ? `mailto:${raw}` : /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      // shown without "https://" and a lone trailing "/", which only take up room
      out.push({ text: raw.replace(/^https?:\/\//i, '').replace(/^([^/]+)\/$/, '$1'), href });
      last = start + raw.length;
    }
    if (last < text.length) out.push(text.slice(last));
    return out;
  }

  // ---- finding a date and time in what you type (English): "tomorrow 3pm", "Fri at 10:30", "Dec 12", "12/24 9am", "at noon"
  const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  const DAY_RE = '(today|tonight|tomorrow|tmrw|tmr|(?:this\\s+|next\\s+)?(?:sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|sday|urday|rsday)?|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?)';
  const TIME_RE = '(?:at\\s+|@\\s*)?(noon|midnight|\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a\\.m\\.|p\\.m\\.|a|p)\\b|\\d{1,2}:\\d{2}|(?<=at\\s)\\d{1,2}\\b)';
  const BOTH = new RegExp(`\\b${DAY_RE}\\b(?:\\s*,?\\s*)${TIME_RE}|\\b${TIME_RE}(?:\\s*,?\\s*(?:on\\s+)?)${DAY_RE}\\b|\\b${DAY_RE}\\b|(?:\\bat\\s+|@\\s*)(noon|midnight|\\d{1,2}(?::\\d{2})?\\s*(?:am|pm|a|p)?)\\b|\\b(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm))\\b`, 'i');

  function dayFrom(word, now) {
    const w = word.toLowerCase().replace(/\s+/g, ' ').trim();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (w === 'today' || w === 'tonight') return { d, tonight: w === 'tonight' };
    if (/^(tomorrow|tmrw|tmr)$/.test(w)) { d.setDate(d.getDate() + 1); return { d }; }
    let m = /^(this |next )?(sun|mon|tue|wed|thu|fri|sat)/.exec(w);
    if (m) {
      const target = DAYS.findIndex(x => x.startsWith(m[2]));
      let add = (target - d.getDay() + 7) % 7; // "Friday" on a Friday means today
      if (m[1] === 'next ' && add === 0) add = 7; // "next Friday" is never today
      d.setDate(d.getDate() + add);
      return { d };
    }
    m = /^([a-z]+)\.?\s+(\d{1,2})/.exec(w);
    if (m) {
      const mi = MONTHS.findIndex(x => x.startsWith(m[1].slice(0, 3)));
      if (mi < 0) return null;
      const day = +m[2];
      if (day < 1 || day > 31) return null;
      const out = new Date(now.getFullYear(), mi, day);
      if (out < d) out.setFullYear(out.getFullYear() + 1); // "Jan 5" in December means next January
      return { d: out };
    }
    m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec(w);
    if (m) {
      const mo = +m[1] - 1;
      const day = +m[2];
      if (mo < 0 || mo > 11 || day < 1 || day > 31) return null;
      let y = m[3] ? +m[3] : now.getFullYear();
      if (y < 100) y += 2000;
      const out = new Date(y, mo, day);
      if (!m[3] && out < d) out.setFullYear(out.getFullYear() + 1);
      return { d: out };
    }
    return null;
  }
  function timeFrom(word, tonight) {
    const w = word.toLowerCase().replace(/\s+/g, '').replace(/\./g, '');
    if (w === 'noon') return [12, 0];
    if (w === 'midnight') return [0, 0];
    const m = /^(\d{1,2})(?::(\d{2}))?(am|pm|a|p)?$/.exec(w);
    if (!m) return null;
    let hr = +m[1];
    const min = m[2] ? +m[2] : 0;
    if (hr > 23 || min > 59) return null;
    const ap = m[3] ? m[3][0] : '';
    if (ap === 'p' && hr < 12) hr += 12;
    if (ap === 'a' && hr === 12) hr = 0;
    // "at 3" with no am/pm: an afternoon time is more likely for 1–7 (and always for "tonight")
    if (!ap && !m[2] && hr >= 1 && hr <= 7) hr += 12;
    if (!ap && tonight && hr < 12) hr += 12;
    return [hr, min];
  }
  // The first date and/or time in the text: { at, allDay, text } or null
  function find(text, now = new Date()) {
    for (const line of String(text).split('\n')) {
      const m = BOTH.exec(line);
      if (!m) continue;
      const [all, d1, t1, t2, d2, d3, t3, t4] = m;
      const dayWord = d1 || d2 || d3;
      const timeWord = t1 || t2 || t3 || t4;
      const day = dayWord ? dayFrom(dayWord, now) : { d: new Date(now.getFullYear(), now.getMonth(), now.getDate()) };
      if (!day) continue;
      if (!timeWord) {
        if (day.tonight) { day.d.setHours(20, 0, 0, 0); return { at: day.d.getTime(), allDay: false, text: all.trim() }; }
        return { at: day.d.getTime(), allDay: true, text: all.trim() };
      }
      const tm = timeFrom(timeWord, day.tonight);
      if (!tm) continue;
      day.d.setHours(tm[0], tm[1], 0, 0);
      const past = day.d.getTime() < now.getTime() - 60e3;
      // a bare time that has already passed today means tomorrow; "Friday 3pm" said on Friday at 4 means next Friday
      if (past && !dayWord) day.d.setDate(day.d.getDate() + 1);
      else if (past && /^(this\s+)?(sun|mon|tue|wed|thu|fri|sat)/i.test(dayWord) && !/^this/i.test(dayWord)) day.d.setDate(day.d.getDate() + 7);
      return { at: day.d.getTime(), allDay: false, text: all.trim() };
    }
    return null;
  }

  // ---- showing a time
  const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  function dayLabel(at, locale, t) {
    const diff = Math.round((startOfDay(at) - startOfDay(Date.now())) / 864e5);
    if (diff === 0) return t('Today');
    if (diff === 1) return t('Tomorrow');
    if (diff === -1) return t('Yesterday');
    const sameYear = new Date(at).getFullYear() === new Date().getFullYear();
    return new Date(at).toLocaleDateString(locale, diff > 1 && diff < 7 ? { weekday: 'short' } : { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
  }
  function timeLabel(at, locale, clock24) {
    return new Date(at).toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', hourCycle: clock24 ? 'h23' : 'h12' });
  }
  // "in 25 min", "in 3 h", "now", "2 h ago"…  (English; the page translates it)
  function relative(at, allDay) {
    const now = Date.now();
    if (allDay) {
      const diff = Math.round((startOfDay(at) - startOfDay(now)) / 864e5);
      if (Math.abs(diff) <= 1) return 'all day'; // "Today", "Tomorrow" already say which day
      return diff > 0 ? `in ${diff} day${diff === 1 ? '' : 's'}` : `${-diff} day${diff === -1 ? '' : 's'} ago`;
    }
    const min = Math.round((at - now) / 60e3);
    if (Math.abs(min) < 1) return 'now';
    const abs = Math.abs(min);
    const span = abs < 60 ? `${abs} min` : abs < 48 * 60 ? `${Math.round(abs / 60)} h` : `${Math.round(abs / 1440)} days`;
    return min > 0 ? `in ${span}` : `${span} ago`;
  }
  // 'done', 'now' (around the time), 'soon' (within the hour), 'overdue', 'today', or 'later'
  function state(n) {
    if (!n.when) return '';
    if (n.done) return 'done';
    const now = Date.now();
    const { at, allDay } = n.when;
    if (allDay) {
      const day = startOfDay(at);
      if (day === startOfDay(now)) return 'today';
      return day < startOfDay(now) ? 'overdue' : 'later';
    }
    if (now >= at - 60e3 && now < at + 15 * 60e3) return 'now';
    if (now >= at + 15 * 60e3) return 'overdue';
    if (at - now <= 60 * 60e3) return 'soon';
    return startOfDay(at) === startOfDay(now) ? 'today' : 'later';
  }

  // ---- adding to a calendar
  const firstLine = n => (plain(String(n.text || '')).split('\n').find(l => l.trim()) || n.title || 'Note').trim().slice(0, 120);

  // ---- Markdown in notes, and [date: …] / [place: …] tags
  // A tag: [date: Friday 3pm] or [place: Costco, Tustin] (Persian: تاریخ / مکان)
  const TAG = /\[(date|place|تاریخ|مکان)\s*:\s*([^\]\n]{1,200})\]/gi;
  const isDateTag = k => /^(date|تاریخ)$/i.test(k);
  // A frozen date: 2026-12-18 or 2026-12-18 15:00
  const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2}))?$/;
  function tagDate(value, now = new Date()) {
    const m = ISO.exec(String(value).trim());
    if (m) {
      const at = new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 0, m[5] ? +m[5] : 0).getTime();
      return Number.isFinite(at) ? { at, allDay: !m[4] } : null;
    }
    const f = find(value, now);
    return f ? { at: f.at, allDay: f.allDay } : null;
  }
  // "Dec 18, 2026, 3:00 PM" for text sent to calendars
  const niceDate = ({ at, allDay }) => new Date(at).toLocaleString(undefined, allDay ? { dateStyle: 'medium' } : { dateStyle: 'medium', timeStyle: 'short' });
  function isoOf({ at, allDay }) {
    const d = new Date(at);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}${allDay ? '' : ` ${pad(d.getHours())}:${pad(d.getMinutes())}`}`;
  }
  // "Friday" means this Friday when it's written: save date tags as the actual date, so they don't move on
  function freezeTags(text, now = new Date()) {
    return String(text).replace(TAG, (all, k, v) => {
      if (!isDateTag(k) || ISO.test(v.trim())) return all;
      const d = tagDate(v, now);
      return d ? `[${k}: ${isoOf(d)}]` : all;
    });
  }
  // The places in a note, in order
  function places(text) {
    return [...String(text).matchAll(TAG)].filter(m => !isDateTag(m[1])).map(m => m[2].trim());
  }
  // A note's text without the Markdown, for calendars and notifications
  function plain(text, fmtDate) {
    return String(text).split('\n').map(line => {
      let l = line
        .replace(/^\s*#{1,6}\s+/, '')
        .replace(/^(\s*)[-*+]\s+\[( |x|X)\]\s+/, (m, sp, x) => `${sp}${x === ' ' ? '☐' : '☑'} `)
        .replace(/^(\s*)[-*+]\s+/, '$1• ')
        .replace(/^\s*>\s?/, '')
        .replace(/^\s*(-{3,}|\*{3,}|_{3,})\s*$/, '');
      l = l.replace(TAG, (all, k, v) => {
        if (!isDateTag(k)) return v.trim();
        const d = fmtDate && tagDate(v);
        return d ? fmtDate(d) : v.trim();
      });
      return l
        .replace(/\[([^\]]+)\]\(((?:https?:|mailto:)[^\s)]+)\)/g, '$1 ($2)')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\*\*(.+?)\*\*|__(.+?)__/g, (m, a, b) => a || b)
        .replace(/~~(.+?)~~/g, '$1')
        .replace(/(^|[^\w*])\*([^*\s][^*]*?)\*(?!\w)/g, '$1$2')
        .replace(/(^|[^\w])_([^_\s][^_]*?)_(?![\w])/g, '$1$2');
    }).join('\n');
  }
  // Tick or untick the checklist item on line i
  function toggleCheck(text, i) {
    const lines = String(text).split('\n');
    const m = /^(\s*[-*+]\s+\[)( |x|X)(\]\s)/.exec(lines[i] || '');
    if (!m) return text;
    lines[i] = m[1] + (m[2] === ' ' ? 'x' : ' ') + lines[i].slice(m[1].length + 1);
    return lines.join('\n');
  }
  function checklist(text) {
    let done = 0, total = 0;
    for (const l of String(text).split('\n')) { const m = /^\s*[-*+]\s+\[( |x|X)\]\s/.exec(l); if (m) { total++; if (m[1] !== ' ') done++; } }
    return { done, total };
  }
  const pad = x => String(x).padStart(2, '0');
  const utc = t => { const d = new Date(t); return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`; };
  const ymd = t => { const d = new Date(t); return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`; };
  const isoLocal = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`; };
  function span(n) {
    const { at, allDay } = n.when;
    if (allDay) { const end = new Date(at); end.setDate(end.getDate() + 1); return { start: at, end: end.getTime() }; }
    return { start: at, end: at + 60 * 60e3 }; // an hour, like a calendar's default
  }
  function googleUrl(n) {
    const { start, end } = span(n);
    const dates = n.when.allDay ? `${ymd(start)}/${ymd(end)}` : `${utc(start)}/${utc(end)}`;
    const loc = places(n.text || '')[0];
    return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: firstLine(n), dates, details: plain(n.text || '', niceDate), ...(loc ? { location: loc } : {}) })}`;
  }
  function outlookUrl(n) {
    const { start, end } = span(n);
    const loc = places(n.text || '')[0];
    const q = { path: '/calendar/action/compose', rru: 'addevent', subject: firstLine(n), body: plain(n.text || '', niceDate), ...(loc ? { location: loc } : {}) };
    if (n.when.allDay) Object.assign(q, { startdt: isoLocal(start).slice(0, 10), enddt: isoLocal(end).slice(0, 10), allday: 'true' });
    else Object.assign(q, { startdt: new Date(start).toISOString(), enddt: new Date(end).toISOString() });
    return `https://outlook.live.com/calendar/0/deeplink/compose?${new URLSearchParams(q)}`;
  }
  // A calendar file (.ics) for Apple Calendar, Outlook and others
  function ics(n) {
    const { start, end } = span(n);
    const esc = s => String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, m => `\\${m}`);
    const when = n.when.allDay ? [`DTSTART;VALUE=DATE:${ymd(start)}`, `DTEND;VALUE=DATE:${ymd(end)}`] : [`DTSTART:${utc(start)}`, `DTEND:${utc(end)}`];
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Metro Start//Notes//EN', 'BEGIN:VEVENT',
      `UID:${n.id}@metro-start`, `DTSTAMP:${utc(Date.now())}`, ...when,
      `SUMMARY:${esc(firstLine(n))}`, ...(n.text ? [`DESCRIPTION:${esc(plain(n.text, niceDate))}`] : []),
      ...(places(n.text || '')[0] ? [`LOCATION:${esc(places(n.text)[0])}`] : []),
      ...(n.when.allDay ? [] : ['BEGIN:VALARM', `TRIGGER:-PT${n.alarm != null ? n.alarm : 10}M`, 'ACTION:DISPLAY', `DESCRIPTION:${esc(firstLine(n))}`, 'END:VALARM']),
      'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  }

  // ---- repeating times: { freq: 'daily'|'weekly'|'monthly'|'yearly', interval, byday: ['MO', '2TU', '-1FR'…], until, skip: [ms…] }
  const DAY_CODES = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const REPEAT_WORDS = { daily: 'Repeats daily', weekly: 'Repeats weekly', monthly: 'Repeats monthly', yearly: 'Repeats yearly' };
  // The n-th (or last, n < 0) given weekday of a month, at the time of `base`
  function nthWeekday(year, month, wd, n, base) {
    const d = new Date(year, month, 1, base.getHours(), base.getMinutes());
    if (n > 0) {
      d.setDate(1 + ((wd - d.getDay() + 7) % 7) + (n - 1) * 7);
    } else {
      d.setMonth(month + 1, 0); // last day of the month
      d.setDate(d.getDate() - ((d.getDay() - wd + 7) % 7) + (n + 1) * 7);
    }
    return d.getMonth() === month ? d : null;
  }
  // Every time a repeat happens, in order, starting at `start` (a generator; stops at `until` or after a few thousand)
  function* occurrences(start, r) {
    const base = new Date(start);
    const step = Math.max(1, r.interval || 1);
    const days = (r.byday || []).map(c => ({ n: parseInt(c, 10) || 0, wd: DAY_CODES.indexOf(c.slice(-2)) })).filter(x => x.wd >= 0);
    const skip = new Set(r.skip || []);
    let made = 0;
    for (let k = 0; k < 3000 && made < 3000; k++) {
      let batch = [];
      if (r.freq === 'daily') { const d = new Date(base); d.setDate(base.getDate() + k * step); batch = [d]; }
      else if (r.freq === 'weekly') {
        if (!days.length) { const d = new Date(base); d.setDate(base.getDate() + k * step * 7); batch = [d]; }
        else {
          const week = new Date(base); week.setDate(base.getDate() - base.getDay() + k * step * 7);
          batch = days.map(x => { const d = new Date(week); d.setDate(week.getDate() + x.wd); return d; }).sort((a, b) => a - b);
        }
      } else if (r.freq === 'monthly') {
        const y = base.getFullYear();
        const m = base.getMonth() + k * step;
        if (days.length) batch = days.map(x => nthWeekday(y + Math.floor(m / 12), ((m % 12) + 12) % 12, x.wd, x.n || 1, base)).filter(Boolean).sort((a, b) => a - b);
        else { const d = new Date(y, m, base.getDate(), base.getHours(), base.getMinutes()); if (d.getDate() === base.getDate()) batch = [d]; }
      } else if (r.freq === 'yearly') {
        const d = new Date(base.getFullYear() + k * step, base.getMonth(), base.getDate(), base.getHours(), base.getMinutes());
        if (d.getMonth() === base.getMonth()) batch = [d];
      } else return;
      for (const d of batch) {
        const t = d.getTime();
        if (t < start) continue;
        if (r.until && t > r.until) return;
        made++;
        if (!skip.has(t)) yield t;
      }
    }
  }
  // The first time at or after `after`, or null when the repeat has ended
  function nextAfter(start, r, after) {
    for (const t of occurrences(start, r)) if (t >= after) return t;
    return null;
  }
  // A repeating note whose time has passed moves on to its next time (returns true when it moved)
  function roll(n, now = Date.now()) {
    if (!n.when || !n.repeat) return false;
    const { at, allDay } = n.when;
    const over = allDay ? startOfDay(now) > startOfDay(at) : now > at + 60 * 60e3;
    if (!over && !n.done) return false;
    const next = nextAfter(n.repeat.from || at, n.repeat, allDay ? startOfDay(now) + (n.done && startOfDay(now) === startOfDay(at) ? 864e5 : 0) : Math.max(now - 60 * 60e3, at + 60e3));
    if (next == null || next === at) return false;
    n.when = { at: next, allDay };
    delete n.done; delete n.reminded; delete n.remindAt; delete n.alarmSnooze; delete n.alarmFired;
    return true;
  }

  // ---- reading calendar files (.ics): events, to-dos and journal entries
  // Windows time zone names some calendars use (Outlook), for the most common ones
  const WIN_TZ = {
    'Pacific Standard Time': 'America/Los_Angeles', 'Mountain Standard Time': 'America/Denver', 'US Mountain Standard Time': 'America/Phoenix',
    'Central Standard Time': 'America/Chicago', 'Eastern Standard Time': 'America/New_York', 'Alaskan Standard Time': 'America/Anchorage',
    'Hawaiian Standard Time': 'Pacific/Honolulu', 'Atlantic Standard Time': 'America/Halifax', 'GMT Standard Time': 'Europe/London',
    'Greenwich Standard Time': 'Atlantic/Reykjavik', 'W. Europe Standard Time': 'Europe/Berlin', 'Romance Standard Time': 'Europe/Paris',
    'Central Europe Standard Time': 'Europe/Budapest', 'Central European Standard Time': 'Europe/Warsaw', 'E. Europe Standard Time': 'Europe/Chisinau',
    'FLE Standard Time': 'Europe/Kiev', 'GTB Standard Time': 'Europe/Bucharest', 'Russian Standard Time': 'Europe/Moscow', 'Turkey Standard Time': 'Europe/Istanbul',
    'Iran Standard Time': 'Asia/Tehran', 'Arabian Standard Time': 'Asia/Dubai', 'India Standard Time': 'Asia/Kolkata', 'China Standard Time': 'Asia/Shanghai',
    'Tokyo Standard Time': 'Asia/Tokyo', 'Korea Standard Time': 'Asia/Seoul', 'Singapore Standard Time': 'Asia/Singapore', 'AUS Eastern Standard Time': 'Australia/Sydney',
    'New Zealand Standard Time': 'Pacific/Auckland', 'UTC': 'UTC', 'Coordinated Universal Time': 'UTC',
  };
  function zoneOffset(tz, t) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' })
      .formatToParts(new Date(t)).filter(x => x.type !== 'literal').map(x => [x.type, +x.value]));
    return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(t / 1000) * 1000;
  }
  // A wall-clock time in a time zone → milliseconds
  function zoned(y, mo, d, hh, mi, ss, tz) {
    const guess = Date.UTC(y, mo, d, hh, mi, ss);
    try {
      const off1 = zoneOffset(tz, guess);
      const off2 = zoneOffset(tz, guess - off1);
      return guess - off2;
    } catch { return new Date(y, mo, d, hh, mi, ss).getTime(); } // unknown zone: treat it as your own
  }
  // "20261204T150000Z" / "20261204T150000" (+TZID) / "20261204" (all day) → { at, allDay }
  function icsTime(value, params) {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(String(value).trim());
    if (!m) return null;
    const [, y, mo, d, hh, mi, ss, z] = m;
    if (hh == null || /VALUE=DATE(?!-)/i.test(params || '')) return { at: new Date(+y, +mo - 1, +d).getTime(), allDay: true };
    if (z) return { at: Date.UTC(+y, +mo - 1, +d, +hh, +mi, +(ss || 0)), allDay: false };
    const tzid = /TZID=("?)([^;:"]+)\1/i.exec(params || '');
    if (tzid) {
      const name = tzid[2].trim();
      return { at: zoned(+y, +mo - 1, +d, +hh, +mi, +(ss || 0), WIN_TZ[name] || name), allDay: false };
    }
    return { at: new Date(+y, +mo - 1, +d, +hh, +mi, +(ss || 0)).getTime(), allDay: false };
  }
  const unescape = v => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  // Parse an .ics file: { name, items: [{ uid, kind, title, location, description, when, repeat, done }] }
  function parseIcs(text) {
    const lines = String(text).replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n'); // unfold long lines
    const items = [];
    let name = '';
    let cur = null;
    for (const line of lines) {
      const colon = line.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/);
      if (colon < 0) continue;
      const head = line.slice(0, colon);
      const value = line.slice(colon + 1);
      const [key, ...rest] = head.split(';');
      const params = rest.join(';');
      const K = key.toUpperCase();
      if (K === 'BEGIN' && /^(VEVENT|VTODO|VJOURNAL)$/i.test(value)) { cur = { kind: value.toUpperCase(), skip: [] }; continue; }
      if (K === 'END' && cur && value.toUpperCase() === cur.kind) { items.push(cur); cur = null; continue; }
      if (!cur) { if (K === 'X-WR-CALNAME') name = unescape(value).trim(); continue; }
      // an event's alarm: keep how long before it rings, and don't mix its lines up with the event's own
      if (K === 'BEGIN' && value.toUpperCase() === 'VALARM') { cur.inAlarm = { }; continue; }
      if (cur.inAlarm) {
        if (K === 'TRIGGER') cur.inAlarm.trigger = { value: value.trim(), params };
        else if (K === 'ACTION') cur.inAlarm.action = value.trim().toUpperCase();
        else if (K === 'END' && value.toUpperCase() === 'VALARM') { (cur.alarms = cur.alarms || []).push(cur.inAlarm); cur.inAlarm = null; }
        continue;
      }
      if (K === 'UID') cur.uid = value.trim();
      else if (K === 'SUMMARY') cur.title = unescape(value).trim();
      else if (K === 'DESCRIPTION') cur.description = unescape(value).trim();
      else if (K === 'LOCATION') cur.location = unescape(value).trim();
      else if (K === 'URL') cur.url = value.trim();
      else if (K === 'STATUS') cur.status = value.trim().toUpperCase();
      else if (K === 'DTSTART' || (K === 'DUE' && !cur.when)) cur.when = icsTime(value, params);
      else if (K === 'RRULE') cur.rrule = Object.fromEntries(value.split(';').map(x => x.split('=')).map(([a, b]) => [a.toUpperCase(), b]));
      else if (K === 'EXDATE') value.split(',').forEach(v => { const t = icsTime(v, params); if (t) cur.skip.push(t.at); });
      else if (K === 'RECURRENCE-ID') cur.recurrenceId = true;
      else if (K === 'COMPLETED' || (K === 'PERCENT-COMPLETE' && value === '100')) cur.completed = true;
    }
    const out = [];
    for (const it of items) {
      if (it.recurrenceId || it.status === 'CANCELLED') continue; // changes to one time of a repeat, and cancelled events
      if (it.kind !== 'VJOURNAL' && !it.when) continue;
      let repeat = null;
      const r = it.rrule;
      if (r && /^(DAILY|WEEKLY|MONTHLY|YEARLY)$/.test(r.FREQ || '') && it.when) {
        repeat = { freq: r.FREQ.toLowerCase(), interval: Math.max(1, parseInt(r.INTERVAL, 10) || 1), from: it.when.at };
        if (r.BYDAY) repeat.byday = r.BYDAY.split(',').map(x => x.trim().toUpperCase()).filter(x => /^[+-]?\d{0,2}(SU|MO|TU|WE|TH|FR|SA)$/.test(x));
        if (r.UNTIL) { const u = icsTime(r.UNTIL, ''); if (u) repeat.until = u.allDay ? u.at + 864e5 - 1 : u.at; }
        if (it.skip.length) repeat.skip = it.skip;
        if (r.COUNT) {
          // the last of COUNT times is when it ends
          let n = 0;
          let last = null;
          for (const t of occurrences(it.when.at, { ...repeat, skip: [] })) { last = t; if (++n >= +r.COUNT) break; }
          if (last != null) repeat.until = Math.min(repeat.until || Infinity, last);
        }
      }
      const text = [it.title || '', it.location ? `[place: ${it.location.replace(/[\[\]]/g, '')}]` : '', it.url || '', it.description && it.description !== it.title ? it.description : '']
        .filter(Boolean).join('\n').slice(0, 2000);
      out.push({ uid: it.uid || '', kind: it.kind, title: it.title || (it.kind === 'VJOURNAL' ? 'Journal entry' : 'Event'), text, when: it.when || null, repeat, done: !!it.completed,
        alarm: it.when ? alarmLead(it.alarms, it.when) : null });
    }
    return { name, items: out };
  }
  // How many minutes before the event its first alarm rings, rounded to the nearest choice Metro Start offers (or null)
  const LEADS = [0, 5, 10, 15, 30, 60, 1440];
  function alarmLead(alarms, when) {
    let best = null;
    for (const a of alarms || []) {
      if (!a.trigger || a.action === 'EMAIL') continue;
      let min = null;
      const v = a.trigger.value;
      if (/VALUE=DATE-TIME/i.test(a.trigger.params) || /^\d{8}T/.test(v)) {
        const t = icsTime(v, '');
        if (t) min = (when.at - t.at) / 60e3;
      } else {
        const m = /^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i.exec(v);
        if (m) {
          const total = (+(m[2] || 0)) * 10080 + (+(m[3] || 0)) * 1440 + (+(m[4] || 0)) * 60 + (+(m[5] || 0)) + (+(m[6] || 0)) / 60;
          min = m[1] === '-' ? total : -total;
        }
      }
      if (min == null || !Number.isFinite(min)) continue;
      if (when.allDay) min += 9 * 60; // all-day alarms count from 9 AM here: a calendar's "the day before at 9 AM" (-PT15H) is 1 day before
      min = Math.max(0, min);
      if (best == null || min < best) best = min;
    }
    if (best == null) return null;
    return LEADS.reduce((a, b) => (Math.abs(b - best) < Math.abs(a - best) ? b : a));
  }
  // When an imported item happens next (repeats move on to their next time; past one-off times stay as they are)
  function upcomingTime(item, now = Date.now()) {
    if (!item.when) return null;
    if (!item.repeat) return item.when.at;
    const from = item.when.allDay ? startOfDay(now) : now - 60 * 60e3;
    return nextAfter(item.when.at, item.repeat, Math.max(from, item.when.at));
  }

  return { TAG, isDateTag, tagDate, freezeTags, places, plain, toggleCheck, checklist, links, find, dayLabel, timeLabel, relative, state, firstLine, googleUrl, outlookUrl, ics, startOfDay,
    REPEAT_WORDS, nextAfter, roll, parseIcs, upcomingTime };
})();
