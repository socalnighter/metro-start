'use strict';
/* Alarms for notes with a time. Chrome rings them even when no new tab is open (while Chrome is running):
   chrome.alarms wakes this script at the right moment and chrome.notifications shows the alarm, with Snooze and Done.
   Both permissions are optional: Chrome asks the first time someone sets an alarm. Everything stays on this computer. */
importScripts('i18n.js', 'notes.js');

const PREFIX = 'note:';
const SNOOZE = 10 * 60e3;

// Every note, at any depth
function* allNotes(list) {
  for (const t of list || []) {
    if (t.type === 'note') yield t;
    if (t.children) yield* allNotes(t.children);
  }
}
// When a note's alarm rings: its own time minus the alarm's lead (all-day notes count from 9 AM), or a snooze
function alarmAt(n) {
  if (!n.when || n.done || n.alarm == null || n.alarm < 0) return null;
  if (n.alarmSnooze) return n.alarmSnooze;
  const base = n.when.allDay ? n.when.at + 9 * 3600e3 : n.when.at;
  return base - n.alarm * 60e3;
}
async function state() {
  const r = await chrome.storage.local.get(['tiles', 'settings']);
  const settings = r.settings || {};
  I18N.use(I18N.resolve(settings.lang));
  return { tiles: Array.isArray(r.tiles) ? r.tiles : [], settings };
}
const can = () => !!(chrome.alarms && chrome.notifications);

// Make Chrome's alarms match the notes: one per note that has an alarm still to ring
let busy = Promise.resolve();
function reschedule() {
  busy = busy.then(async () => {
    if (!can()) return;
    const { tiles } = await state();
    let moved = false;
    for (const n of allNotes(tiles)) if (n.repeat && Notes.roll(n)) moved = true; // repeats move on to their next time
    if (moved) await chrome.storage.local.set({ tiles });
    const now = Date.now();
    const want = new Map();
    for (const n of allNotes(tiles)) {
      const at = alarmAt(n);
      // ring alarms missed in the last hour (Chrome was closed or asleep), but not ones that already rang
      if (at != null && at > now - 60 * 60e3 && n.alarmFired !== at) want.set(PREFIX + n.id, Math.max(at, now + 1000));
    }
    const have = await chrome.alarms.getAll();
    for (const a of have) {
      if (!a.name.startsWith(PREFIX)) continue;
      const w = want.get(a.name);
      if (w == null || Math.abs(a.scheduledTime - w) > 1500) await chrome.alarms.clear(a.name);
      else want.delete(a.name);
    }
    for (const [name, when] of want) await chrome.alarms.create(name, { when });
  }).catch(e => console.warn('Metro Start alarms:', e));
  return busy;
}

async function update(id, change) {
  const { tiles } = await state();
  for (const n of allNotes(tiles)) if (n.id === id) { change(n); break; }
  await chrome.storage.local.set({ tiles });
}

async function ring(alarm) {
  const id = alarm.name.slice(PREFIX.length);
  const { tiles, settings } = await state();
  const n = [...allNotes(tiles)].find(x => x.id === id);
  const at = n && alarmAt(n);
  if (at == null) return;
  n.alarmFired = at;
  await chrome.storage.local.set({ tiles });
  const loc = I18N.locale();
  const day = Notes.dayLabel(n.when.at, loc, I18N.t);
  const when = n.when.allDay ? day : `${day} · ${Notes.timeLabel(n.when.at, loc, settings.clock24)}`;
  const rel = Notes.relative(n.when.at, n.when.allDay);
  const place = Notes.places(n.text || '')[0];
  const text = [place ? `📍 ${place}` : '', ...Notes.plain(String(n.text || '')).split('\n').filter(l => l.trim()).slice(1, 3)].filter(Boolean).join('\n');
  chrome.notifications.create(PREFIX + id, {
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title: Notes.firstLine(n),
    message: `${when} · ${I18N.t(rel)}${text ? `\n${text}` : ''}`,
    contextMessage: 'Metro Start',
    buttons: [{ title: I18N.t('Snooze 10 min') }, { title: I18N.t('Done') }],
    requireInteraction: true,
    silent: settings.alarmSound === false,
    priority: 2,
  });
}

// The notification's buttons: 0 is Snooze 10 min, 1 is Done (a repeating note moves on to its next time)
async function onButton(nid, i) {
  if (!nid.startsWith(PREFIX)) return;
  const id = nid.slice(PREFIX.length);
  chrome.notifications.clear(nid);
  if (i === 0) await update(id, n => { n.alarmSnooze = Date.now() + SNOOZE; });
  else await update(id, n => { n.done = true; delete n.alarmSnooze; Notes.roll(n); });
}

let hooked = false;
function hook() {
  if (hooked || !can()) return;
  hooked = true;
  chrome.alarms.onAlarm.addListener(a => { if (a.name.startsWith(PREFIX)) ring(a); });
  chrome.notifications.onButtonClicked.addListener(onButton);
  // selecting the notification opens Start at that note
  chrome.notifications.onClicked.addListener(nid => {
    if (!nid.startsWith(PREFIX)) return;
    chrome.notifications.clear(nid);
    chrome.tabs.create({ url: chrome.runtime.getURL(`newtab.html#note=${encodeURIComponent(nid.slice(PREFIX.length))}`) });
  });
}
hook();
chrome.permissions.onAdded.addListener(() => { hook(); reschedule(); });
chrome.runtime.onStartup.addListener(reschedule);
chrome.runtime.onInstalled.addListener(reschedule);
let timer = 0;
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !(changes.tiles || changes.settings)) return;
  clearTimeout(timer);
  timer = setTimeout(reschedule, 400);
});

// ---- Music shortcuts (set them at chrome://extensions/shortcuts): they reach the player wherever you are
const music = new BroadcastChannel('metro-music');
async function musicPlayer() {
  if (!chrome.offscreen) return false;
  const has = (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0;
  if (has) return true;
  const ready = new Promise(resolve => {
    const t = setTimeout(resolve, 4000);
    music.addEventListener('message', function on(e) { if (e.data && e.data.type === 'ready') { clearTimeout(t); music.removeEventListener('message', on); resolve(); } });
  });
  try {
    await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['AUDIO_PLAYBACK'], justification: 'Plays the music and radio you choose in Metro Start, so it keeps playing after you leave the new tab page.' });
  } catch (e) { if (!/single offscreen|already/i.test(String(e && e.message))) return false; }
  await ready;
  return true;
}
if (chrome.commands) chrome.commands.onCommand.addListener(async command => {
  const cmd = { 'music-play-pause': 'toggle', 'music-next': 'next', 'music-previous': 'prev' }[command];
  if (!cmd || !(await musicPlayer())) return;
  music.postMessage({ type: 'cmd', cmd });
});
