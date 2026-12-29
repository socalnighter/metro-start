'use strict';
/* Metro Start — a Windows 8–style tile Start screen for Chrome's new tab page. */

// ---------------------------------------------------------------- constants
const PALETTE = ['#2d89ef', '#2b5797', '#00aba9', '#1e7145', '#00a300', '#99b433', '#e3a21a', '#ffc40d',
  '#da532c', '#ee1111', '#b91d47', '#ff0097', '#9f00a7', '#7e3878', '#603cba', '#1d1d1d'];
const BACKGROUNDS = ['#1f0068', '#2b0d4f', '#001e4e', '#004050', '#00451f', '#4e0038', '#5a1e00', '#2d2d2d', '#000000'];
const SIZES = { small: [1, 1], medium: [2, 2], wide: [4, 2], large: [4, 4] };
const SIZE_NAMES = { small: 'Small', medium: 'Medium', wide: 'Wide', large: 'Large' };
const UNIT_PX = { compact: 60, normal: 70, large: 86 };
const MAX_ROWS = 12; // Start uses as many rows as fit on the screen, up to this
const SIZE_GLYPHS = {
  small: '<rect x="7" y="7" width="6" height="6"/>',
  medium: '<rect x="4" y="4" width="12" height="12"/>',
  wide: '<rect x="1.5" y="6" width="17" height="8.5"/>',
  large: '<rect x="2" y="2" width="16" height="16"/>',
};
const DEFAULT_SETTINGS = {
  userName: '',
  showTitle: true,
  bg: { color: '#1f0068', image: '', dim: 25, credit: null },
  tileScale: 'normal',
  font: 'rounded',
  animations: true,
  flipOpen: false,
  parallax: true,
  flipDefaultOff: false,
  gamesAdded: false,
  gamesAdded2: false,
  gamesAdded3: false,
  widgetPos: 'left',
  clock24: false,
  showWeather: true,
  showNews: true,
  newsTopic: 'top',
  newsFeed: '',
  showStocks: true,
  pastEvents: 'move', // what happens to one-time events once they're over: 'keep', 'move' (to a Past events folder) or 'delete'
  alarmSound: true,
  showClosed: false, // "Recently closed": tabs you closed, one click to bring back (needs Chrome's sessions permission)
  showUpcoming: true, // "Coming up": the next notes with a time, in the bottom bar
  upcomingCount: 3,
  stocks: ['^GSPC', '^DJI', '^IXIC'],
  units: 'f',
  location: { mode: 'auto' },
  // extra clocks and weather places; scroll over the clock or weather to switch between them
  clocks: [
    { tz: 'America/Los_Angeles', name: 'Los Angeles' },
    { tz: 'America/New_York', name: 'New York' },
    { tz: 'UTC', name: 'UTC' },
    { tz: 'Asia/Kolkata', name: 'New Delhi' },
  ],
  places: [],
  groupNames: {}, // { group number: name }
  lang: 'auto',   // 'auto' follows Chrome's language; or 'en', 'fa'
};

// ---------------------------------------------------------------- helpers
const $ = sel => document.querySelector(sel);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const hasChrome = typeof chrome !== 'undefined' && !!(chrome.runtime && chrome.runtime.id);

function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'html') el.innerHTML = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid);
  return el;
}

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

const SPECIAL_SCHEME = /^(chrome|chrome-extension|edge|about|file):/i;
function normalizeUrl(u) {
  u = String(u || '').trim();
  if (!u) return '';
  if (/^(https?|ftp|mailto):/i.test(u) || SPECIAL_SCHEME.test(u)) return u;
  return 'https://' + u.replace(/^\/+/, '');
}
function hostOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
}
function prettyName(url) {
  const host = hostOf(url);
  if (!host) return url;
  const parts = host.split('.');
  const main = parts.length > 2 && parts[parts.length - 2].length <= 3 ? parts[parts.length - 3] : parts[parts.length - 2] || parts[0];
  return main.charAt(0).toUpperCase() + main.slice(1);
}
function faviconSrc(url) {
  const host = hostOf(url);
  return host ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host)}&sz=128` : '';
}
function localFavicon(url) {
  if (!hasChrome) return '';
  const u = new URL(chrome.runtime.getURL('/_favicon/'));
  u.searchParams.set('pageUrl', url);
  u.searchParams.set('size', '64');
  return u.toString();
}

function openUrl(url, newTab = false) {
  if (SPECIAL_SCHEME.test(url) && hasChrome && chrome.tabs) {
    if (newTab) chrome.tabs.create({ url, active: false });
    else chrome.tabs.update({ url });
    return;
  }
  if (newTab) window.open(url, '_blank', 'noopener');
  else location.href = url;
}

// ---- open every site in a folder (subfolders included) as tabs, here or in a new window
function linksIn(folder) {
  const out = [];
  const seen = new Set();
  const walk = list => { for (const t of list || []) {
    if (t.type === 'link' && t.url && !seen.has(urlKey(t.url))) { seen.add(urlKey(t.url)); out.push(t.url); }
    if (t.type === 'folder') walk(t.children);
  } };
  walk(folder.children);
  return out;
}
function openAllItems(folder) {
  if (!folder || folder.type !== 'folder') return [];
  const n = linksIn(folder).length;
  if (!n) return [];
  return [
    { label: I18N.t('Open all ({n})', { n }), action: () => openAll(folder, false) },
    { label: I18N.t('Open all in a new window'), action: () => openAll(folder, true) },
  ];
}
function openAll(folder, newWindow, sure = false) {
  const urls = linksIn(folder);
  if (!urls.length) return;
  if (urls.length > 20 && !sure) { // a lot of tabs: check first
    toast(I18N.t('Open {n} tabs?', { n: urls.length }), { label: I18N.t('Open them'), run: () => openAll(folder, newWindow, true) }, 8000);
    return;
  }
  if (hasChrome && newWindow && chrome.windows) chrome.windows.create({ url: urls, focused: true });
  else if (hasChrome && chrome.tabs) urls.forEach((url, i) => chrome.tabs.create({ url, active: i === 0 }));
  else urls.forEach(url => window.open(url, '_blank', 'noopener'));
}

function webSearch(q) {
  if (hasChrome && chrome.search && chrome.search.query) chrome.search.query({ text: q, disposition: 'CURRENT_TAB' });
  else location.href = 'https://www.google.com/search?q=' + encodeURIComponent(q);
}

function readImage(file, maxDim, type = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * scale));
      c.height = Math.max(1, Math.round(img.naturalHeight * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL(type, quality));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file isn’t a picture Chrome can read.')); };
    img.src = url;
  });
}

function pickFile(input) {
  return new Promise(resolve => {
    input.value = '';
    input.onchange = () => resolve(input.files[0] || null);
    input.click();
  });
}

// ---------------------------------------------------------------- state
let tiles = [];
let settings = structuredClone(DEFAULT_SETTINGS);
let openFolderId = null;
let searchQuery = '';
let drag = null;

function link(title, url, color, size = 'medium') {
  return { id: uid(), type: 'link', title, url, color, size, icon: { mode: 'favicon' } };
}
function defaultTiles() {
  return [
    {
      id: uid(), type: 'folder', title: 'Google', color: '#2d89ef', size: 'wide', children: [
        link('Google', 'https://www.google.com', '#2d89ef', 'wide'),
        link('Gmail', 'https://mail.google.com', '#b91d47'),
        link('Maps', 'https://maps.google.com', '#1e7145', 'small'),
        link('Drive', 'https://drive.google.com', '#e3a21a', 'small'),
        link('Calendar', 'https://calendar.google.com', '#2b5797', 'small'),
        link('Photos', 'https://photos.google.com', '#da532c', 'small'),
        link('News', 'https://news.google.com', '#00aba9'),
      ],
    },
    {
      id: uid(), type: 'folder', title: 'Social', color: '#603cba', size: 'medium', children: [
        link('Reddit', 'https://www.reddit.com', '#da532c'),
        link('LinkedIn', 'https://www.linkedin.com', '#2b5797'),
        link('Facebook', 'https://www.facebook.com', '#2d89ef'),
        link('X', 'https://x.com', '#1d1d1d'),
      ],
    },
    link('Wikipedia', 'https://www.wikipedia.org', '#1d1d1d'),
    link('Amazon', 'https://www.amazon.com', '#e3a21a', 'wide'),
    {
      id: uid(), type: 'folder', title: 'Entertainment', color: '#b91d47', size: 'wide', children: [
        link('Netflix', 'https://www.netflix.com', '#b91d47', 'wide'),
        link('YouTube', 'https://www.youtube.com', '#ee1111'),
        link('Hulu', 'https://www.hulu.com', '#00a300'),
        link('Max', 'https://www.max.com', '#603cba'),
        link('Disney+', 'https://www.disneyplus.com', '#2b5797'),
        link('Prime Video', 'https://www.primevideo.com', '#00aba9'),
        link('Apple TV+', 'https://tv.apple.com', '#1d1d1d'),
        link('Spotify', 'https://open.spotify.com', '#1e7145'),
        link('Twitch', 'https://www.twitch.tv', '#9f00a7'),
      ],
    },
    gamesFolder(),
  ];
}
const GAME_ORDER = ['solitaire', 'minesweeper', 'sudoku', 'catnap', '2048', 'words', 'pairs', 'snake', 'blocks', 'bricks'];
const NEW_IN_1_9 = ['words', 'snake', 'blocks', 'bricks'];
const NEW_IN_1_12 = ['catnap', 'pairs'];
const gameTile = (game, size = 'medium') => ({ id: uid(), type: 'game', game, title: Games.LIST[game].title, color: Games.LIST[game].color, size });
// Just the games from a list of tiles, with any folders that hold games (other tiles in them are dropped)
function gamesOnly(list) {
  const out = [];
  for (const t of list) {
    if (t.type === 'game') out.push(t);
    else if (t.type === 'folder') {
      const kids = gamesOnly(t.children);
      if (kids.length) out.push({ ...t, children: kids });
    }
  }
  return out;
}
// Brings the Games folder back, or fills in any games missing from it
function restoreGames() {
  const have = new Set(everyTile().filter(x => x.tile.type === 'game').map(x => x.tile.game));
  const missing = GAME_ORDER.filter(g => !have.has(g));
  const folder = everyTile().map(x => x.tile).find(t => t.type === 'folder' && t.children.some(c => c.type === 'game'));
  if (!folder) {
    tiles.push(gamesFolder());
    commit();
    toast('Added the Games folder');
  } else if (missing.length) {
    missing.forEach(g => folder.children.push(gameTile(g)));
    commit();
    toast(`Added ${missing.length} game${missing.length === 1 ? '' : 's'} to “${folder.title}”`);
  } else {
    toast(`All the games are already in “${folder.title}”`);
  }
}
function gamesFolder() {
  return { id: uid(), type: 'folder', title: 'Games', color: '#00a300', size: 'medium', children: GAME_ORDER.map(g => gameTile(g)) };
}

const validPos = p => !!p && [p.g, p.c, p.r].every(n => Number.isInteger(n) && n >= 0) && p.c < 64 && p.g < 500 && p.r < 1000;
const MAX_DEPTH = 12; // nesting limit, only to protect against broken backups
function sanitizeTile(t, depth = 0) {
  if (!t || typeof t !== 'object') return null;
  const base = {
    id: typeof t.id === 'string' && t.id ? t.id : uid(),
    ...(validPos(t.pos) ? { pos: { g: t.pos.g, c: t.pos.c, r: t.pos.r } } : {}),
    title: String(t.title || '').slice(0, 80),
    color: /^#[0-9a-f]{3,8}$/i.test(t.color) ? t.color : PALETTE[0],
    size: SIZES[t.size] ? t.size : 'medium',
  };
  if (t.type === 'folder') {
    if (depth >= MAX_DEPTH) return null;
    const children = (Array.isArray(t.children) ? t.children : []).map(c => sanitizeTile(c, depth + 1)).filter(Boolean);
    return { ...base, type: 'folder', title: base.title || 'Folder', children, ...(t.pastEvents ? { pastEvents: true } : {}) };
  }
  if (t.type === 'music') return { ...base, type: 'music', title: base.title || 'Music' };
  if (t.type === 'game') {
    const g = Games.LIST[t.game];
    return g ? { ...base, type: 'game', game: t.game, title: base.title || g.title } : null;
  }
  if (t.type === 'note') {
    const n = { ...base, type: 'note', title: base.title || 'Note', text: String(t.text || '').slice(0, NOTE_MAX) };
    // an optional time: { at: ms, allDay }, plus whether it's done and when it last reminded you
    if (t.when && Number.isFinite(t.when.at)) n.when = { at: t.when.at, allDay: !!t.when.allDay };
    if (n.when && t.done) n.done = true;
    if (n.when && Number.isFinite(t.reminded)) n.reminded = t.reminded;
    if (n.when && Number.isFinite(t.remindAt)) n.remindAt = t.remindAt;
    const r = t.repeat;
    if (n.when && r && ['daily', 'weekly', 'monthly', 'yearly'].includes(r.freq)) {
      n.repeat = { freq: r.freq, interval: Math.min(99, Math.max(1, parseInt(r.interval, 10) || 1)) };
      if (Array.isArray(r.byday)) n.repeat.byday = r.byday.filter(x => /^[+-]?\d{0,2}(SU|MO|TU|WE|TH|FR|SA)$/.test(x)).slice(0, 7);
      if (Number.isFinite(r.until)) n.repeat.until = r.until;
      if (Number.isFinite(r.from)) n.repeat.from = r.from;
      if (Array.isArray(r.skip)) n.repeat.skip = r.skip.filter(Number.isFinite).slice(0, 200);
    }
    if (typeof t.icsUid === 'string' && t.icsUid) n.icsUid = t.icsUid.slice(0, 300); // from a calendar file, so importing it again updates this note
    // the alarm: minutes before the time (0 = at the time), a snooze, and the time it last rang
    if (n.when && [0, 5, 10, 15, 30, 60, 1440].includes(t.alarm)) n.alarm = t.alarm;
    if (n.when && Number.isFinite(t.alarmSnooze)) n.alarmSnooze = t.alarmSnooze;
    if (n.when && Number.isFinite(t.alarmFired)) n.alarmFired = t.alarmFired;
    if (t.locked) n.locked = true; // locked: clicks tick checklist items and open links, but don't start typing
    if (t.pastMoved) n.pastMoved = true; // moved to Past events once (so it stays wherever you put it after that)
    if (t.keepPast) n.keepPast = true;
    return n;
  }
  if (t.type === 'feed') {
    const url = normalizeUrl(t.url);
    if (!hostOf(url)) return null;
    const site = hostOf(normalizeUrl(t.site)) ? normalizeUrl(t.site) : '';
    // style: 'list' = a few headlines with small pictures (Windows 8.1 News), 'top' = the newest story's big photo
    return { ...base, type: 'feed', url, site, style: t.style === 'list' ? 'list' : 'top', title: base.title || hostOf(site || url) };
  }
  const url = normalizeUrl(t.url);
  if (!url) return null;
  const mode = ['favicon', 'letter', 'image'].includes(t.icon && t.icon.mode) ? t.icon.mode : 'favicon';
  const icon = { mode };
  if (mode === 'image') {
    icon.src = String(t.icon.src || '');
    icon.fill = !!t.icon.fill;
    if (!icon.src) icon.mode = 'favicon';
  }
  if (t.icon && typeof t.icon.siteIcon === 'string' && /^(https?:|data:image\/)/.test(t.icon.siteIcon)) icon.siteIcon = t.icon.siteIcon;
  if (t.icon && t.icon.localPic) { icon.localPic = true; icon.fill = !!t.icon.fill; } // a synced tile whose picture is on another computer
  return { ...base, type: 'link', url, title: base.title || hostOf(url) || url, icon };
}
const sanitizeTiles = list => (Array.isArray(list) ? list : []).map(t => sanitizeTile(t, 0)).filter(Boolean);

function mergeSettings(s) {
  s = s && typeof s === 'object' ? s : {};
  return {
    ...structuredClone(DEFAULT_SETTINGS),
    ...s,
    bg: { ...DEFAULT_SETTINGS.bg, ...(s.bg || {}) },
    location: { ...DEFAULT_SETTINGS.location, ...(s.location || {}) },
    clocks: Array.isArray(s.clocks) ? s.clocks.filter(c => c && validTz(c.tz)).slice(0, MAX_CLOCKS).map(c => ({ tz: c.tz, name: String(c.name || c.tz).slice(0, 60) })) : structuredClone(DEFAULT_SETTINGS.clocks),
    lang: ['auto', ...Object.keys(I18N.LANGS)].includes(s.lang) ? s.lang : 'auto',
    upcomingCount: s.upcomingCount === 5 ? 5 : 3,
    groupNames: Object.fromEntries(Object.entries(s.groupNames && typeof s.groupNames === 'object' ? s.groupNames : {})
      .filter(([k, v]) => /^\d{1,3}$/.test(k) && typeof v === 'string' && v.trim()).map(([k, v]) => [k, v.trim().slice(0, 40)])),
    places: Array.isArray(s.places) ? s.places.filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)).slice(0, MAX_PLACES).map(p => ({ name: String(p.name || '').slice(0, 60), lat: p.lat, lon: p.lon })) : [],
  };
}
const MAX_CLOCKS = 8;
const MAX_PLACES = 6;
function validTz(tz) {
  if (typeof tz !== 'string' || !tz) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return true; } catch { return false; }
}

let freshInstall = false; // nothing saved yet: a new install (gets a welcome instead of What's new)
async function load() {
  const stored = await Store.get('tiles', null);
  freshInstall = stored == null;
  tiles = Array.isArray(stored) ? sanitizeTiles(stored) : defaultTiles();
  settings = mergeSettings(await Store.get('settings', null));
}

// Chrome hands stored objects back with their keys sorted, so saved data is compared in a key-order-free form
function stable(v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).filter(k => v[k] !== undefined).sort().map(k => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v ?? null);
}
// What this page saved recently: when Chrome reports those changes back, they're ours and need no redraw
const recentSaves = [];
const recentSettings = [];
async function saveTiles() {
  recentSaves.push(stable(tiles));
  if (recentSaves.length > 20) recentSaves.shift();
  try { await Store.set('tiles', tiles); } catch (e) { toast('Couldn’t save your tiles: ' + e.message); }
  if (typeof Sync !== 'undefined') Sync.changed();
}
const saveTilesSoon = debounce(saveTiles, 300);
async function saveSettings() {
  recentSettings.push(stable(settings));
  if (recentSettings.length > 20) recentSettings.shift();
  try { await Store.set('settings', settings); } catch (e) { toast('Couldn’t save settings: ' + e.message); }
  if (typeof Sync !== 'undefined') Sync.changed();
}
const saveSettingsSoon = debounce(saveSettings, 400);

// ---- sync across computers: what goes into Chrome sync, and how a copy from another computer is used
// Pictures you uploaded (tile images, your own wallpaper) are too big for Chrome sync; they stay on the
// computer they were added on, and other computers keep their own.
const isData = v => typeof v === 'string' && v.startsWith('data:');
function syncTiles(list) {
  return list.map(t => {
    const c = { ...t };
    if (c.icon) {
      c.icon = { ...c.icon };
      if (isData(c.icon.src)) { delete c.icon.src; c.icon.mode = 'favicon'; c.icon.localPic = true; }
      if (isData(c.icon.siteIcon)) delete c.icon.siteIcon;
    }
    if (c.children) c.children = syncTiles(c.children);
    return c;
  });
}
function syncPayload() {
  const s = JSON.parse(JSON.stringify(settings));
  if (isData(s.bg.image)) s.bg = { ...s.bg, image: '', uploaded: true };
  return { v: 1, tiles: syncTiles(tiles), settings: s };
}
async function useSyncedCopy(data) {
  if (!data || !Array.isArray(data.tiles)) return;
  const mine = new Map(everyTile().map(x => [x.tile.id, x.tile]));
  const restore = list => list.forEach(t => {
    const local = mine.get(t.id);
    if (t.icon && t.icon.localPic) {
      // the picture lives on the computer it was added on; keep this computer's if it has one
      if (local && local.icon && isData(local.icon.src)) t.icon = { ...local.icon };
      else delete t.icon.localPic;
    }
    if (t.icon && !t.icon.siteIcon && local && local.icon && isData(local.icon.siteIcon)) t.icon.siteIcon = local.icon.siteIcon;
    if (t.children) restore(t.children);
  });
  const next = sanitizeTiles(data.tiles);
  restore(next);
  const incoming = data.settings || {};
  const bg = incoming.bg && incoming.bg.uploaded ? settings.bg : incoming.bg;
  tiles = next;
  settings = mergeSettings({ ...incoming, bg });
  recentSaves.push(stable(tiles));
  recentSettings.push(stable(settings));
  await Store.set('tiles', tiles);
  await Store.set('settings', settings);
  applySettings();
  renderGrid();
  if (openFolderId) renderFolder();
  syncSettingsUI();
  toast('Updated from your other computer');
}

// Finds a tile at any depth: { tile, list it sits in, parent folder (null on Start) }
function findTile(id, list = tiles, parent = null) {
  for (const t of list) {
    if (t.id === id) return { tile: t, list, parent };
    if (t.type === 'folder') {
      const found = findTile(id, t.children, t);
      if (found) return found;
    }
  }
  return null;
}
function findFolder(id) {
  const f = id && findTile(id);
  return f && f.tile.type === 'folder' ? f.tile : null;
}
// Folders from Start down to (not including) the tile
function pathTo(id) {
  const path = [];
  let f = findTile(id);
  while (f && f.parent) { path.unshift(f.parent); f = findTile(f.parent.id); }
  return path;
}
// Is `id` the folder itself or somewhere inside it?
function isInside(folder, id) {
  return folder.id === id || folder.children.some(c => c.type === 'folder' && isInside(c, id));
}
// Every tile at any depth, with its folder path
function everyTile(list = tiles, path = [], out = []) {
  for (const t of list) {
    out.push({ tile: t, path });
    if (t.type === 'folder') everyTile(t.children, [...path, t], out);
  }
  return out;
}
const allLinksDeep = () => everyTile().map(x => x.tile).filter(t => t.type === 'link');

function commit() {
  saveTiles();
  renderGrid();
  if (openFolderId) renderFolder();
}

function moveTile(id, toFolderId, refId = null, after = false) {
  const src = findTile(id);
  if (!src) return;
  const destFolder = toFolderId ? findFolder(toFolderId) : null;
  const dest = toFolderId ? destFolder && destFolder.children : tiles;
  if (!dest) return;
  // a folder can't go inside itself or one of its own subfolders
  if (src.tile.type === 'folder' && destFolder && isInside(src.tile, destFolder.id)) {
    toast('A folder can’t go inside itself.');
    return;
  }
  src.list.splice(src.list.indexOf(src.tile), 1);
  if (src.list !== dest) delete src.tile.pos;
  let idx = refId ? dest.findIndex(x => x.id === refId) : -1;
  if (idx < 0) idx = dest.length;
  else if (after) idx++;
  dest.splice(idx, 0, src.tile);
  commit();
}

function placeTileAt(id, spot) {
  if (tiles.some(x => x.id === id)) { placeIn(tiles, id, spot, GROUP_COLS, startRows, lastSpots); return; }
  const f = findFolder(openFolderId);
  if (f && f.children.some(x => x.id === id)) placeIn(f.children, id, { ...spot, g: 0 }, folderCols, FOLDER_ROWS, folderSpots);
}
function placeIn(list, id, spot, groupCols, rows, spotsNow) {
  const GROUP_COLS_ = groupCols;
  const t = list.find(x => x.id === id);
  if (!t) return;
  const [w, hh] = tileDims(t, rows, GROUP_COLS_);
  const target = { g: spot.g, c: Math.max(0, Math.min(spot.c, GROUP_COLS_ - w)), r: Math.max(0, Math.min(spot.r, rows - hh)) };
  // freeze everything where it's shown now, so nothing else shifts
  for (const x of list) {
    const sp = spotsNow.get(x.id);
    if (sp && x.id !== id) x.pos = { g: sp.group, c: sp.col, r: sp.row };
  }
  t.pos = target;
  const used = new Set();
  const cells = (g, c, r, ww, h2) => { const out = []; for (let a = c; a < c + ww; a++) for (let b = r; b < r + h2; b++) out.push(`${g},${a},${b}`); return out; };
  cells(target.g, target.c, target.r, w, hh).forEach(k => used.add(k));
  const moving = [];
  for (const x of list) {
    if (x === t || !x.pos) continue;
    const [xw, xh] = tileDims(x, rows, GROUP_COLS_);
    const mine = cells(x.pos.g, x.pos.c, x.pos.r, xw, xh);
    if (mine.some(k => used.has(k))) moving.push(x);
    else mine.forEach(k => used.add(k));
  }
  // each tile that was in the way goes to the closest free spot (same group first)
  const lastRow = Math.max(0, ...list.map(y => (y.pos ? y.pos.r + 4 : 0)));
  const searchRows = Math.min(rows, lastRow + 4);
  for (const x of moving) {
    const [xw, xh] = tileDims(x, rows, GROUP_COLS_);
    const from = x.pos.g * GROUP_COLS_ + x.pos.c;
    let best = null;
    const maxG = rows < FOLDER_ROWS ? Math.max(...list.map(y => (y.pos ? y.pos.g : 0))) + 1 : 0;
    for (let g = 0; g <= maxG; g++) {
      for (let r = 0; r + xh <= searchRows + xh; r++) {
        if (r + xh > rows) break;
        for (let c = 0; c + xw <= GROUP_COLS_; c++) {
          const ks = cells(g, c, r, xw, xh);
          if (ks.some(k => used.has(k))) continue;
          const d = Math.abs(g * GROUP_COLS_ + c - from) + Math.abs(r - x.pos.r) + (g !== x.pos.g ? 2 : 0);
          if (!best || d < best.d) best = { d, g, c, r };
        }
      }
    }
    x.pos = { g: best.g, c: best.c, r: best.r };
    cells(best.g, best.c, best.r, xw, xh).forEach(k => used.add(k));
  }
  // keep the list in the order you see it (search and new tiles follow this order)
  const at = x => (x.pos ? (x.pos.g * 1000 + x.pos.r) * 100 + x.pos.c : Infinity);
  list.sort((a, b) => at(a) - at(b));
  commit();
}

function deleteTile(id) {
  const f = findTile(id);
  if (!f) return;
  const snapshot = JSON.stringify(tiles);
  f.list.splice(f.list.indexOf(f.tile), 1);
  if (openFolderId && f.tile.type === 'folder' && isInside(f.tile, openFolderId)) closeFolder();
  commit();
  toast(`Deleted “${f.tile.title}”`, { label: 'Undo', run: () => { tiles = JSON.parse(snapshot); commit(); } });
}

// ---------------------------------------------------------------- DOM refs
const grid = $('#grid');
const scroller = $('#grid-scroller');
const searchInput = $('#search');
const infoBar = $('#info-bar');
const weatherWidget = $('#weather-widget');
const folderOverlay = $('#folder-overlay');
const folderGrid = $('#folder-grid');
const folderTitle = $('#folder-title');
const ctx = $('#ctx');
const settingsPanel = $('#settings');
const settingsScrim = $('#settings-scrim');

function openOverlay(el) {
  el.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('open')));
}
function closeOverlay(el) {
  el.classList.remove('open');
  el.hidden = true;
}

// ---------------------------------------------------------------- tiles
function tileIcon(t) {
  const icon = t.icon || { mode: 'favicon' };
  const letter = () => h('span', { class: 'tile-letter' }, (t.title || hostOf(t.url) || '?').trim().charAt(0).toUpperCase());
  if (icon.mode === 'letter') return letter();
  // site icons: the one saved at import, then Google's icon service, then Chrome's own cache, then a letter
  const sources = (icon.mode === 'image' ? [icon.src] : [icon.siteIcon, faviconSrc(t.url), localFavicon(t.url)]).filter(Boolean);
  if (!sources.length) return letter();
  const img = h('img', {
    class: 'tile-icon' + (icon.mode === 'image' && icon.fill ? ' fill' : ''),
    src: sources[0], alt: '', draggable: 'false', loading: 'lazy', referrerpolicy: 'no-referrer',
  });
  let next = 1;
  img.addEventListener('error', () => {
    if (next < sources.length) img.src = sources[next++];
    else img.replaceWith(letter());
  });
  return img;
}

const FOLDER_GLYPH = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 6h7l2 2h9v11H3z"/></svg>';
function folderPreview(f) {
  const max = { small: 4, medium: 4, wide: 8, large: 9 }[f.size] || 4;
  const wrap = h('div', { class: 'folder-preview' });
  const kids = f.children.slice(0, max);
  for (const c of kids) {
    wrap.append(h('div', { class: 'mini' + (c.type === 'folder' ? ' mini-folder' : ''), style: { background: c.color } },
      c.type === 'folder' ? h('span', { class: 'mini-glyph', html: FOLDER_GLYPH })
        : c.type === 'music' ? h('span', { class: 'mini-glyph mini-music', html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>' })
        : c.type === 'game' ? (c.game === '2048' ? h('span', { class: 'mini-2048' }, '2048') : h('span', { class: 'mini-glyph', html: Games.GLYPHS[c.game] || '' }))
          : c.type === 'note' ? (c.when ? calPage(c.when.at) : h('span', { class: 'mini-glyph' + (lightColor(c.color) ? ' on-light' : ''), html: NOTE_ICON }))
            : tileIcon(c)));
  }
  if (!kids.length) wrap.append(h('div', { class: 'folder-empty' }, f.size === 'small' ? '' : 'Empty'));
  return wrap;
}

function gameFace(t) {
  if (t.game === '2048') return h('div', { class: 'tile-face' }, h('span', { class: 'tile-2048' }, '2048'));
  return h('div', { class: 'tile-face' }, h('span', { class: 'game-glyph', html: Games.GLYPHS[t.game] || '' }));
}
// The address shown under a site's name: no "https://", no "www.", no trailing slash
function displayUrl(url) {
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return url;
    const path = (u.pathname + u.search).replace(/\/+$/, '');
    return u.hostname.replace(/^www\./, '') + (path === '/' ? '' : path);
  } catch { return url; }
}
// ---- news feed tiles: the newest story's photo and headline (still; they update quietly when the feed refreshes)
const feedHome = t => t.site || (() => { try { return new URL(t.url).origin; } catch { return t.url; } })();
function feedTop(t) {
  const c = Feeds.cached(t.url);
  return c && c.items && c.items[0] ? c.items[0] : null;
}
function feedTileEl(t, { draggable = true, preview = false } = {}) {
  const [cols, rows] = SIZES[t.size] || SIZES.medium;
  const c = Feeds.cached(t.url);
  const items = (c && c.items) || [];
  const top = items[0] || (preview ? { title: 'The newest story from this feed shows here', image: '', date: 0 } : null);
  const photo = top && top.image && t.size !== 'small' ? top.image : '';
  const el = h(preview ? 'div' : 'a', {
    class: `tile size-${t.size} feed` + (photo ? ' has-photo' : ''),
    style: { background: t.color, ...(preview ? {} : { gridColumn: `span ${cols}`, gridRow: `span ${rows}` }) },
    dataset: preview ? {} : { id: t.id },
    draggable: draggable && !preview ? 'true' : 'false',
    href: preview ? null : (top && top.link) || feedHome(t),
    title: preview ? null : top ? `${t.title}\n${top.title}` : t.title,
  });
  const icon = h('span', { class: 'feed-icon' }, tileIcon({ title: t.title, url: feedHome(t), icon: { mode: 'favicon' } }));
  if (t.size === 'small') {
    const fresh = c && c.seen ? items.filter(i => i.date > c.seen).length : 0;
    el.append(h('div', { class: 'tile-face' }, tileIcon({ title: t.title, url: feedHome(t), icon: { mode: 'favicon' } })));
    if (fresh) el.append(h('span', { class: 'feed-badge' }, fresh > 9 ? '9+' : String(fresh)));
    return el;
  }
  if (t.style === 'list') return feedListFace(el, t, items, c, preview);
  if (photo) {
    el.append(h('div', { class: 'feed-photo' }, h('img', {
      src: photo, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', draggable: 'false',
      onerror: e => { e.target.closest('.feed-photo').remove(); el.classList.remove('has-photo'); },
    })));
  }
  const meta = [t.title, top && Feeds.ago(top.date)].filter(Boolean).join(' · ');
  el.append(h('div', { class: 'feed-text' },
    top
      ? h('span', { class: 'feed-headline' }, top.title)
      : h('span', { class: 'feed-note' }, c && c.error ? c.error : c && c.needsAccess ? 'Select to let Metro Start read this feed' : 'Loading stories…'),
    h('span', { class: 'feed-meta' }, icon, h('span', { class: 'feed-meta-text' }, meta))));
  return el;
}

// Headlines style: the newest few stories, each with a small picture, and the site's icon in the corner.
// Each row opens its own story.
const FEED_ROWS = { large: 3, wide: 2, medium: 2 };
function feedListFace(el, t, items, c, preview) {
  el.classList.add('feed-list-style');
  el.classList.remove('has-photo');
  const sample = { title: 'Headlines from this feed show here', image: '', link: '' };
  const rows = (items.length ? items : preview ? [sample, sample, sample] : []).slice(0, FEED_ROWS[t.size] || 2);
  const icon = () => tileIcon({ title: t.title, url: feedHome(t), icon: { mode: 'favicon' } });
  // no picture boxes on medium tiles, or when none of the shown stories has a picture
  const withThumbs = t.size !== 'medium' && (rows.some(i => i.image) || (preview && !items.length));
  const list = h('div', { class: 'feed-rows' }, rows.map(i => h('div', {
    class: 'feed-row', dataset: i.link ? { link: i.link } : {}, title: preview ? null : i.title,
  },
  withThumbs ? h('span', { class: 'feed-row-thumb' + (i.image ? '' : ' no-pic') },
    i.image
      ? h('img', { src: i.image, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', draggable: 'false',
        onerror: e => { const box = e.target.parentNode; e.target.remove(); box.classList.add('no-pic'); box.append(icon()); } })
      : icon()) : null,
  h('span', { class: 'feed-row-title' }, i.title))));
  if (!rows.length) list.append(h('span', { class: 'feed-note' }, c && c.error ? c.error : c && c.needsAccess ? 'Select to let Metro Start read this feed' : 'Loading stories…'));
  el.append(list, h('span', { class: 'feed-corner', title: preview ? null : t.title }, icon()));
  if (!preview) el.title = t.title;
  return el;
}

// Built-in tiles that still have their original English name are shown in the chosen language
function shownTitle(t) {
  const builtIn = (t.type === 'game' && Games.LIST[t.game] && t.title === Games.LIST[t.game].title)
    || (t.type === 'folder' && t.title === 'Games') || (t.type === 'note' && t.title === 'Note');
  return builtIn ? I18N.t(t.title) : t.title;
}

// ---- note tiles: a sticky note you type into right on Start
const NOTE_MAX = 8000;
const NOTE_COLOR = '#ffc40d';
// dark text on light tile colors (like the classic yellow sticky note), white on the rest
function lightColor(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})/i.exec(hex || '');
  if (!m) return false;
  const v = m[1].length === 3 ? m[1].split('').map(c => c + c).join('') : m[1];
  const [r, g, b] = [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45;
}
const CLOCK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>';
const NOTE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M4 4h16v11l-5 5H4z"/><path d="M15 20v-5h5M8 9h8M8 13h5"/></svg>';
function noteTileEl(t, { draggable = true, preview = false } = {}) {
  const [cols, rows] = SIZES[t.size] || SIZES.medium;
  const el = h('div', {
    class: `tile size-${t.size} note` + (lightColor(t.color) ? ' on-light' : '') + (t.locked ? ' locked' : ''),
    style: { background: t.color, ...(preview ? {} : { gridColumn: `span ${cols}`, gridRow: `span ${rows}` }) },
    dataset: preview ? {} : { id: t.id },
    draggable: draggable && !preview ? 'true' : 'false',
    tabindex: preview ? null : '0',
    role: preview ? null : 'button',
    'aria-label': preview ? null : `${t.title}. ${t.text ? t.text.slice(0, 80) : 'Empty note'}. Select to edit`,
    title: preview ? null : t.title,
    onkeydown: preview ? null : e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === el) { e.preventDefault(); if (t.locked) expandNote(t.id); else editNote(t.id); } },
  });
  const st = Notes.state(t);
  if (st) el.classList.add('has-when', `when-${st}`);
  if (t.size === 'small') {
    el.append(h('div', { class: 'tile-face' }, t.when ? calPage(t.when.at) : h('span', { class: 'note-icon', html: NOTE_ICON })));
    return el;
  }
  if (t.when) el.append(noteWhen(t, st));
  const list = t.text ? Notes.checklist(t.text) : { total: 0 };
  el.append(
    h('div', { class: 'note-text md' + (t.text ? '' : ' empty') }, t.text ? noteMarkdown(t.text) : I18N.t('Click to write a note')),
    h('span', { class: 'note-label' }, h('span', { class: 'note-icon', html: t.locked ? LOCK_ICON : NOTE_ICON, title: t.locked ? I18N.t('Locked') : null }), shownTitle(t)),
    list.total ? h('span', { class: 'note-progress' + (list.done === list.total ? ' all' : '') }, I18N.t('{a} of {b} done', { a: list.done, b: list.total })) : '',
    // mousedown keeps the typing box from closing first (that redrew the tile and lost the click)
    preview ? '' : h('button', { type: 'button', class: 'note-expand', title: I18N.t('Expand'), 'aria-label': I18N.t('Expand'), html: EXPAND_ICON, onmousedown: e => e.preventDefault() }));
  return el;
}

// ---- Markdown in notes. Built as elements, never as HTML, so nothing typed or pasted into a note can run.
const LOCK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="1"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const EXPAND_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/></svg>';
const PIN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>';
const DATE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="15" rx="1"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>';
const INLINE = /`([^`\n]+)`|\[(date|place|تاریخ|مکان)\s*:\s*([^\]\n]{1,200})\]|\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s)]+)\)|\*\*(.+?)\*\*|__(.+?)__|~~(.+?)~~|(?<![\w*])\*([^*\s](?:[^*\n]*[^*\s])?)\*(?![\w*])|(?<![\w])_([^_\s](?:[^_\n]*[^_\s])?)_(?![\w])/;
function mdInline(text, ctx) {
  const out = [];
  let rest = text;
  while (rest) {
    const m = INLINE.exec(rest);
    if (!m) { out.push(...noteBody(rest)); break; }
    if (m.index) out.push(...noteBody(rest.slice(0, m.index)));
    rest = rest.slice(m.index + m[0].length);
    if (m[1] != null) out.push(h('code', { class: 'md-code' }, m[1]));
    else if (m[2] != null) out.push(Notes.isDateTag(m[2]) ? dateChip(m[3].trim(), ctx) : placeChip(m[3].trim()));
    else if (m[4] != null) out.push(h('a', { class: 'note-link', href: m[5], title: m[5], draggable: 'false' }, ...mdInline(m[4], ctx)));
    else if (m[6] != null || m[7] != null) out.push(h('strong', {}, ...mdInline(m[6] ?? m[7], ctx)));
    else if (m[8] != null) out.push(h('s', {}, ...mdInline(m[8], ctx)));
    else out.push(h('em', {}, ...mdInline(m[9] ?? m[10], ctx)));
  }
  return out;
}
function placeChip(place) {
  const href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`;
  return h('a', { class: 'note-link md-chip md-place', href, title: I18N.t('Open {x} in Google Maps', { x: place }), draggable: 'false', dataset: { newtab: '1' } },
    h('span', { class: 'md-chip-icon', html: PIN_ICON }), place);
}
function dateChip(value, ctx) {
  const d = Notes.tagDate(value);
  if (!d) return `[${value}]`;
  const loc = I18N.locale();
  const day = Notes.dayLabel(d.at, loc, I18N.t);
  const label = d.allDay ? day : `${day} · ${Notes.timeLabel(d.at, loc, settings.clock24)}`;
  const end = d.allDay ? Notes.startOfDay(d.at) + 864e5 : d.at;
  const now = Date.now();
  const state = ctx.checked ? 'done' : now > end ? 'overdue' : end - now < 864e5 ? 'soon' : '';
  return h('span', { class: 'md-chip md-date' + (state ? ` ${state}` : ''), title: new Date(d.at).toLocaleString(loc) },
    h('span', { class: 'md-chip-icon', html: DATE_ICON }), label,
    state !== 'done' ? h('span', { class: 'md-rel' }, ` · ${I18N.t(Notes.relative(d.at, d.allDay))}`) : '');
}
function noteMarkdown(text) {
  const out = [];
  let list = null; // the open <ul>/<ol>
  const lines = String(text).split('\n');
  lines.forEach((line, i) => {
    let m;
    const item = (kind, el) => {
      if (!list || list.tagName.toLowerCase() !== kind) { list = h(kind, { class: 'md-list' }); out.push(list); }
      list.append(el);
    };
    if ((m = /^\s*[-*+]\s+\[( |x|X)\]\s+(.*)$/.exec(line))) {
      const checked = m[1] !== ' ';
      item('ul', h('li', { class: 'md-task' + (checked ? ' checked' : '') },
        h('button', { type: 'button', class: 'md-check', role: 'checkbox', 'aria-checked': String(checked), dataset: { line: String(i) }, 'aria-label': I18N.t(checked ? 'Done' : 'Not done') }),
        h('span', { class: 'md-task-text' }, ...mdInline(m[2], { checked }))));
      return;
    }
    if ((m = /^\s*[-*+]\s+(.*)$/.exec(line))) { item('ul', h('li', {}, ...mdInline(m[1], {}))); return; }
    if ((m = /^\s*(\d{1,3})[.)]\s+(.*)$/.exec(line))) {
      const li = h('li', {}, ...mdInline(m[2], {}));
      if (!list || list.tagName.toLowerCase() !== 'ol') { list = h('ol', { class: 'md-list', start: m[1] }); out.push(list); }
      list.append(li);
      return;
    }
    list = null;
    if ((m = /^\s*(#{1,3})\s+(.*)$/.exec(line))) { out.push(h('div', { class: `md-h md-h${m[1].length}` }, ...mdInline(m[2], {}))); return; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { out.push(h('hr', { class: 'md-hr' })); return; }
    if ((m = /^\s*>\s?(.*)$/.exec(line))) { out.push(h('div', { class: 'md-quote' }, ...mdInline(m[1], {}))); return; }
    out.push(h('div', { class: 'md-p' + (line.trim() ? '' : ' blank') }, ...mdInline(line, {})));
  });
  return out;
}
// The note's text with web and email addresses as links
function noteBody(text) {
  return Notes.links(text).map(p => (typeof p === 'string' ? p : h('a', { class: 'note-link', href: p.href, title: p.href, draggable: 'false' }, p.text)));
}
// A little calendar page: month on top, day number below
function calPage(at) {
  const d = new Date(at);
  return h('span', { class: 'cal-page', 'aria-hidden': 'true' },
    h('span', { class: 'cal-month' }, d.toLocaleDateString(I18N.locale(), { month: 'short' })),
    h('span', { class: 'cal-day' }, d.toLocaleDateString(I18N.locale(), { day: 'numeric' })));
}
// The time strip at the top of a note: calendar page, "Today · 3:00 PM", and "in 2 h" / "now" / "done"
function noteWhen(t, st) {
  const { at, allDay } = t.when;
  const loc = I18N.locale();
  const day = Notes.dayLabel(at, loc, I18N.t);
  const when = allDay ? day : `${day} · ${Notes.timeLabel(at, loc, settings.clock24)}`;
  const rel = st === 'done' ? 'Done' : st === 'now' ? 'Now' : Notes.relative(at, allDay);
  return h('div', { class: 'note-when' }, calPage(at),
    h('span', { class: 'note-when-text' }, h('span', { class: 'note-when-day' }, when),
      h('span', { class: 'note-when-rel' }, I18N.t(rel),
        t.repeat ? h('span', { class: 'note-repeat', title: I18N.t(Notes.REPEAT_WORDS[t.repeat.freq]), 'aria-label': I18N.t(Notes.REPEAT_WORDS[t.repeat.freq]) }, ' ↻') : '')));
}
// Edit a note in place: the text turns into a box you type in; it saves as you type and when you click away
function editNote(id) {
  const f = findTile(id);
  const el = document.querySelector(`.tile.note[data-id="${CSS.escape(id)}"]`);
  if (!f || !el || el.classList.contains('editing')) return;
  if (f.tile.locked) { lockedHint(f.tile); return; }
  if (f.tile.size === 'small') { openEditor({ tile: f.tile }); return; }
  const t = f.tile;
  const area = h('textarea', { class: 'note-input', maxlength: String(NOTE_MAX), 'aria-label': `${t.title}: note text`, spellcheck: 'true' });
  area.value = t.text || '';
  el.classList.add('editing');
  el.draggable = false;
  el.querySelector('.note-text').replaceWith(area);
  area.focus();
  area.setSelectionRange(area.value.length, area.value.length);
  // saves while typing, but only while this box is still open (a later edit mustn't be overwritten by an older one)
  const saveSoon = debounce(() => {
    if (!noteEdit || noteEdit.area !== area) return;
    const f2 = findTile(id);
    if (f2) { f2.tile.text = area.value.slice(0, NOTE_MAX); saveTiles(); }
  }, 600);
  area.addEventListener('input', saveSoon);
  // a date or time in what you type ("Friday 3pm") is offered as the note's time, one click to add
  const bar = h('div', { class: 'note-suggest' });
  el.append(bar);
  const offer = () => {
    const f2 = findTile(id);
    const found = Notes.find(area.value.replace(Notes.TAG, '')); // [date: …] tags are dates in the text, not the note's time
    const cur = f2 && f2.tile.when;
    if (!found || (cur && cur.at === found.at && cur.allDay === found.allDay)) { bar.replaceChildren(); el.classList.remove('suggesting'); return; }
    const loc = I18N.locale();
    const label = `${Notes.dayLabel(found.at, loc, I18N.t)}${found.allDay ? '' : ` · ${Notes.timeLabel(found.at, loc, settings.clock24)}`}`;
    el.classList.add('suggesting');
    bar.replaceChildren(h('button', {
      type: 'button', class: 'note-suggest-btn', title: I18N.t('Add this time to the note'),
      // keep typing focus in the note
      onmousedown: e => e.preventDefault(),
      onclick: e => {
        e.stopPropagation();
        const f3 = findTile(id);
        if (!f3) return;
        f3.tile.when = { at: found.at, allDay: found.allDay };
        delete f3.tile.done; delete f3.tile.reminded; delete f3.tile.remindAt;
        f3.tile.text = area.value.slice(0, NOTE_MAX);
        saveTiles();
        bar.replaceChildren();
        el.classList.remove('suggesting');
        el.querySelector('.note-when')?.remove();
        el.prepend(noteWhen(f3.tile, Notes.state(f3.tile)));
        el.classList.add('has-when');
        toast(I18N.t('Added the time {x}', { x: label }));
      },
    }, h('span', { class: 'note-suggest-clock', html: CLOCK_ICON }), h('span', {}, `${I18N.t('Add time')}: ${label}`)));
  };
  const offerSoon = debounce(offer, 250);
  area.addEventListener('input', offerSoon);
  offer();
  area.addEventListener('keydown', e => {
    e.stopPropagation(); // typing here mustn't start a tile search
    if (e.key === 'Escape') { e.preventDefault(); area.blur(); }
    mdKeys(e, area);
  });
  area.addEventListener('click', e => e.stopPropagation());
  noteEdit = { id, area };
  area.addEventListener('blur', () => {
    const sel = [area.selectionStart, area.selectionEnd];
    // Start was redrawn while typing (another tab, a news tile updating…): put the box back and keep going
    setTimeout(() => {
      if (!noteEdit || noteEdit.area !== area) return;
      if (!area.isConnected && resumeNote(sel)) return;
      if (document.activeElement === area) return;
      noteEdit = null;
      const f2 = findTile(id);
      if (f2) { f2.tile.text = Notes.freezeTags(area.value.slice(0, NOTE_MAX)); commit(); }
    }, 0);
  });
}
let noteEdit = null;

// ---- typing Markdown: Ctrl+B / Ctrl+I, and the expanded note's buttons
function mdWrap(area, mark) {
  const { selectionStart: a, selectionEnd: b, value: v } = area;
  const inner = v.slice(a, b) || '';
  area.setRangeText(mark + inner + mark, a, b, 'end');
  if (!inner) area.setSelectionRange(a + mark.length, a + mark.length);
  else area.setSelectionRange(a + mark.length, b + mark.length);
  area.dispatchEvent(new Event('input'));
}
function mdLinePrefix(area, prefix) {
  const { selectionStart: a, value: v } = area;
  const start = v.lastIndexOf('\n', a - 1) + 1;
  area.setRangeText(prefix, start, start, 'end');
  area.setSelectionRange(a + prefix.length, a + prefix.length);
  area.dispatchEvent(new Event('input'));
}
function mdInsert(area, before, after = '') {
  const { selectionStart: a, selectionEnd: b } = area;
  const sel = area.value.slice(a, b);
  area.setRangeText(before + sel + after, a, b, 'end');
  const at = a + before.length + sel.length;
  area.setSelectionRange(at, at);
  area.dispatchEvent(new Event('input'));
}
function mdAction(area, what) {
  area.focus();
  if (what === 'bold') mdWrap(area, '**');
  else if (what === 'italic') mdWrap(area, '*');
  else if (what === 'heading') mdLinePrefix(area, '# ');
  else if (what === 'list') mdLinePrefix(area, '- ');
  else if (what === 'check') mdLinePrefix(area, '- [ ] ');
  else if (what === 'date') mdInsert(area, `[${I18N.lang() === 'fa' ? 'تاریخ' : 'date'}: `, ']');
  else if (what === 'place') mdInsert(area, `[${I18N.lang() === 'fa' ? 'مکان' : 'place'}: `, ']');
}
function mdKeys(e, area) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
  const k = e.key.toLowerCase();
  if (k === 'b') { e.preventDefault(); mdWrap(area, '**'); }
  else if (k === 'i') { e.preventDefault(); mdWrap(area, '*'); }
}

// What's new "Show me": a sample note, opened big (with the formatting help)
function showMdDemo(help) {
  const sample = I18N.lang() === 'fa'
    ? '# فهرست خرید\n- [ ] **شیر** و *نان*\n- [x] تخم‌مرغ\n- [ ] برداشتن سفارش [تاریخ: tomorrow 5pm] در [مکان: Costco, Tustin]\n> کیسه‌ها یادت نرود'
    : '# Groceries\n- [ ] **Milk** and *bread*\n- [x] Eggs\n- [ ] Pick up the order [date: tomorrow 5pm] at [place: Costco, Tustin]\n> Don’t forget the bags';
  const t = { id: uid(), type: 'note', title: 'Note', text: Notes.freezeTags(sample), color: NOTE_COLOR, size: 'wide' };
  tiles.push(t);
  commit();
  setTimeout(() => {
    expandNote(t.id);
    if (help && nx.help.hidden) nx.helpBtn.click();
  }, 80);
}

// ---- locking a note
function setLocked(t, on) {
  if (on) t.locked = true; else delete t.locked;
  commit();
  toast(on ? I18N.t('Note locked: clicks tick items and open links, but won’t start typing.') : I18N.t('Note unlocked'));
}
let lockedHinted = false;
function lockedHint(t) {
  if (lockedHinted) return; // once per visit is enough
  lockedHinted = true;
  toast(I18N.t('This note is locked.'), [
    { label: I18N.t('Unlock'), run: () => { const f = findTile(t.id); if (f) setLocked(f.tile, false); } },
    { label: I18N.t('Expand'), run: () => expandNote(t.id) },
  ]);
}

// ---- a note, expanded
const nx = { overlay: $('#nx-overlay'), text: $('#nx-text'), preview: $('#nx-preview'), help: $('#nx-help'), helpBtn: $('#nx-help-btn'), count: $('#nx-count'), id: null };
function expandNote(id) {
  if (noteEdit) { // finish typing in the tile first
    const { area } = noteEdit;
    const f0 = findTile(noteEdit.id);
    if (f0) f0.tile.text = area.value.slice(0, NOTE_MAX);
    noteEdit = null;
  }
  const f = findTile(id);
  if (!f) return;
  nx.id = id;
  nx.text.maxLength = NOTE_MAX;
  nx.text.value = f.tile.text || '';
  nx.overlay.querySelector('.nx-band').style.setProperty('--note-color', f.tile.color);
  nx.preview.classList.toggle('on-light', lightColor(f.tile.color));
  nxLockBtn();
  nxPreview();
  openOverlay(nx.overlay);
  setTimeout(() => { nx.text.focus(); nx.text.setSelectionRange(nx.text.value.length, nx.text.value.length); }, 60);
}
function nxPreview() {
  const v = nx.text.value;
  nx.preview.replaceChildren(...(v.trim() ? noteMarkdown(v) : [h('span', { class: 'muted' }, I18N.t('Your formatted note shows here.'))]));
  nx.count.textContent = I18N.t('{n} of {max} characters', { n: v.length, max: NOTE_MAX });
}
const nxSave = debounce(() => {
  const f = nx.id && findTile(nx.id);
  if (f) { f.tile.text = nx.text.value.slice(0, NOTE_MAX); saveTiles(); }
}, 600);
function closeExpanded() {
  if (nx.overlay.hidden) return;
  const f = nx.id && findTile(nx.id);
  if (f) f.tile.text = Notes.freezeTags(nx.text.value.slice(0, NOTE_MAX));
  nx.id = null;
  closeOverlay(nx.overlay);
  commit();
}
function nxLockBtn() {
  const f = nx.id && findTile(nx.id);
  const on = !!(f && f.tile.locked);
  const b = $('#nx-lock');
  b.setAttribute('aria-pressed', String(on));
  b.replaceChildren(h('span', { class: 'nx-lock-icon', html: LOCK_ICON }), I18N.t(on ? 'Locked' : 'Lock'));
  b.title = I18N.t('Locked notes don’t start typing when you click them, so ticking checklist items is easy');
}
$('#nx-lock').addEventListener('click', () => {
  const f = nx.id && findTile(nx.id);
  if (!f) return;
  if (f.tile.locked) delete f.tile.locked; else f.tile.locked = true;
  saveTiles();
  nxLockBtn();
});
nx.text.addEventListener('input', () => { nxPreview(); nxSave(); });
nx.text.addEventListener('keydown', e => {
  e.stopPropagation();
  if (e.key === 'Escape') { e.preventDefault(); closeExpanded(); }
  mdKeys(e, nx.text);
});
nx.overlay.querySelectorAll('[data-md]').forEach(b => b.addEventListener('click', () => mdAction(nx.text, b.dataset.md)));
nx.helpBtn.addEventListener('click', () => {
  nx.help.hidden = !nx.help.hidden;
  nx.helpBtn.setAttribute('aria-expanded', String(!nx.help.hidden));
  nx.overlay.querySelector('.nx-band').classList.toggle('with-help', !nx.help.hidden);
});
nx.preview.addEventListener('click', e => {
  const check = e.target.closest('.md-check');
  if (check) { nx.text.value = Notes.toggleCheck(nx.text.value, +check.dataset.line); nxPreview(); nxSave(); return; }
  const link = e.target.closest('a.note-link');
  if (link) { e.preventDefault(); openUrl(link.getAttribute('href'), true); }
});
$('#nx-done').addEventListener('click', closeExpanded);
nx.overlay.addEventListener('click', e => { if (e.target === nx.overlay) closeExpanded(); });

function resumeNote(sel) {
  const { id, area } = noteEdit;
  const el = document.querySelector(`.tile.note[data-id="${CSS.escape(id)}"]`);
  const box = el && el.querySelector('.note-text');
  if (!box) return false;
  el.classList.add('editing');
  el.draggable = false;
  box.replaceWith(area);
  area.focus({ preventScroll: true });
  area.setSelectionRange(sel[0], sel[1]);
  return true;
}

function tileEl(t, { draggable = true, preview = false } = {}) {
  if (t.type === 'note') return noteTileEl(t, { draggable, preview });
  if (t.type === 'feed') return feedTileEl(t, { draggable, preview });
  if (t.type === 'music') return Music.tileEl(t, { draggable, preview });
  const isFolder = t.type === 'folder';
  const isGame = t.type === 'game';
  const isButton = (isFolder || isGame) && !preview;
  const [cols, rows] = SIZES[t.size] || SIZES.medium;
  const fill = !isFolder && t.icon && t.icon.mode === 'image' && t.icon.fill;
  const el = h(isFolder || isGame || preview ? 'div' : 'a', {
    class: `tile size-${t.size}` + (isFolder ? ' folder' : '') + (isGame ? ' game' : '') + (fill ? ' has-fill' : ''),
    style: { background: t.color, ...(preview ? {} : { gridColumn: `span ${cols}`, gridRow: `span ${rows}` }) },
    dataset: preview ? {} : { id: t.id },
    draggable: draggable && !preview ? 'true' : 'false',
    href: isFolder || isGame || preview ? null : t.url,
    tabindex: isButton ? '0' : null,
    role: isButton ? 'button' : null,
    title: preview ? null : isFolder ? `${t.title} (${t.children.length})` : isGame ? `Play ${t.title}` : `${t.title}\n${t.url}`,
  });
  if (isFolder) el.append(folderPreview(t), h('span', { class: 'tile-count' }, String(t.children.length), h('span', { class: 'chev', 'aria-hidden': 'true' }, '›')));
  else if (isGame) el.append(gameFace(t));
  else if (!fill && t.size !== 'small') {
    el.classList.add('site');
    el.append(h('div', { class: 'site-head' },
      h('div', { class: 'site-icon' }, tileIcon(t)),
      h('div', { class: 'site-text' },
        h('span', { class: 'site-name' }, t.title),
        h('span', { class: 'site-url' }, displayUrl(t.url)))));
    return el;
  }
  else el.append(h('div', { class: 'tile-face' }, tileIcon(t)));
  if (t.size !== 'small') {
    el.append(isFolder
      ? h('span', { class: 'tile-label' }, h('span', { class: 'label-glyph', html: FOLDER_GLYPH }), h('span', { class: 'label-text' }, shownTitle(t)))
      : h('span', { class: 'tile-label' }, shownTitle(t)));
  }
  return el;
}

// ---- layout: tiles keep their order. They flow left to right, top to bottom inside groups that are
// GROUP_COLS units wide (like Windows 8), and groups continue to the right. A tile only moves forward to find
// room, never back into an earlier gap, so what comes first in the list always comes first on screen.
const GROUP_COLS = 4;
function packTiles(list, groupCols, rows) {
  const used = new Set();
  const free = (c, r, w, hh) => {
    for (let x = c; x < c + w; x++) for (let y = r; y < r + hh; y++) if (used.has(`${x},${y}`)) return false;
    return true;
  };
  const perGroup = groupCols * rows;
  let cursor = 0;
  return list.map(t => {
    let [w, hh] = SIZES[t.size] || SIZES.medium;
    w = Math.min(w, groupCols);
    hh = Math.min(hh, rows);
    for (let i = cursor; ; i++) {
      const g = Math.floor(i / perGroup);
      const r = Math.floor((i % perGroup) / groupCols);
      const c = i % groupCols;
      if (c + w > groupCols || r + hh > rows) continue;
      const x = g * groupCols + c;
      // keep the tile inside its group (rows is finite for Start, effectively unlimited in a folder)
      if (!free(x, g * rows + r, w, hh)) continue;
      for (let dx = 0; dx < w; dx++) for (let dy = 0; dy < hh; dy++) used.add(`${x + dx},${g * rows + r + dy}`);
      cursor = i + 1;
      return { group: g, col: c, row: r, w, h: hh };
    }
  });
}
// Start screen with saved positions. Tiles keep the square you put them on. Tiles without a position yet
// (new, imported, or from before 1.12.1) are placed in order after the last group in use, and that spot is saved.
// A tile that doesn't fit right now (for example, the window got shorter) is shown further along but keeps its saved spot.
const tileDims = (t, rows, cols = GROUP_COLS) => { const [w, hh] = SIZES[t.size] || SIZES.medium; return [Math.min(w, cols), Math.min(hh, rows)]; };
function layoutStart(list, rows) { return layoutFree(list, GROUP_COLS, rows, true); }
// In a folder there's a single group; new tiles go after the last tile rather than into earlier gaps.
function layoutFree(list, groupCols, rows, groups) {
  const GROUP_COLS_ = groupCols;
  const used = new Set();
  const free = (g, c, r, w, hh) => {
    if (c < 0 || r < 0 || c + w > GROUP_COLS_ || r + hh > rows) return false;
    for (let x = c; x < c + w; x++) for (let y = r; y < r + hh; y++) if (used.has(`${g},${x},${y}`)) return false;
    return true;
  };
  const take = (g, c, r, w, hh) => { for (let x = c; x < c + w; x++) for (let y = r; y < r + hh; y++) used.add(`${g},${x},${y}`); };
  const spots = new Array(list.length);
  list.forEach((t, i) => {
    const [w, hh] = tileDims(t, rows, GROUP_COLS_);
    const p = t.pos;
    if (p && (groups || p.g === 0) && free(p.g, p.c, p.r, w, hh)) { take(p.g, p.c, p.r, w, hh); spots[i] = { group: p.g, col: p.c, row: p.r, w, h: hh }; }
  });
  const perGroup = GROUP_COLS_ * rows;
  let cursor;
  if (groups) cursor = spots.reduce((m, sp) => (sp ? Math.max(m, sp.group) : m), 0) * perGroup;
  else cursor = spots.reduce((m, sp) => (sp ? Math.max(m, sp.row * GROUP_COLS_ + sp.col + 1) : m), 0);
  let changed = false;
  list.forEach((t, i) => {
    if (spots[i]) return;
    const [w, hh] = tileDims(t, rows, GROUP_COLS_);
    for (let k = cursor; ; k++) {
      const g = Math.floor(k / perGroup);
      const r = Math.floor((k % perGroup) / GROUP_COLS_);
      const c = k % GROUP_COLS_;
      if (!free(g, c, r, w, hh)) continue;
      take(g, c, r, w, hh);
      spots[i] = { group: g, col: c, row: r, w, h: hh };
      cursor = k + 1;
      if (!t.pos) { t.pos = { g, c, r }; changed = true; }
      break;
    }
  });
  return { spots, changed };
}
function applySpots(els, spots) {
  const groups = spots.reduce((n, p) => Math.max(n, p.group + 1), 1);
  const cols = [];
  for (let g = 0; g < groups; g++) cols.push(`repeat(${GROUP_COLS}, var(--unit))`, g < groups - 1 ? 'calc(var(--unit) * .3)' : '');
  grid.style.gridTemplateColumns = cols.filter(Boolean).join(' ');
  els.forEach((el, i) => {
    const p = spots[i];
    el.style.gridColumn = `${p.group * (GROUP_COLS + 1) + p.col + 1} / span ${p.w}`;
    el.style.gridRow = `${p.row + 1} / span ${p.h}`;
  });
}
// Search results: just the matches, packed in order
function placeOnStart(els, list, rows) {
  const spots = packTiles(list, GROUP_COLS, rows);
  const groups = spots.reduce((n, p) => Math.max(n, p.group + 1), 1);
  const cols = [];
  for (let g = 0; g < groups; g++) cols.push(`repeat(${GROUP_COLS}, var(--unit))`, g < groups - 1 ? 'calc(var(--unit) * .3)' : '');
  grid.style.gridTemplateColumns = cols.filter(Boolean).join(' ');
  els.forEach((el, i) => {
    const p = spots[i];
    el.style.gridColumn = `${p.group * (GROUP_COLS + 1) + p.col + 1} / span ${p.w}`;
    el.style.gridRow = `${p.row + 1} / span ${p.h}`;
  });
}
// A folder: one group as wide as the folder band, as many rows as needed
const FOLDER_ROWS = 999;
let folderCols = GROUP_COLS;
let folderSpots = new Map(); // where each tile in the open folder is shown right now
function placeInFolder(els, list) {
  const unit = UNIT_PX[settings.tileScale] || 70;
  const gap = Math.round(unit / 7);
  // the band's inner width (the folder grid itself may not be laid out yet)
  const inner = folderGrid.parentElement.clientWidth || Math.min(1100, window.innerWidth - 80);
  folderCols = Math.max(GROUP_COLS, Math.floor((inner - 8 + gap) / (unit + gap)));
  const { spots, changed } = layoutFree(list, folderCols, FOLDER_ROWS, false);
  folderGrid.style.gridTemplateColumns = `repeat(${folderCols}, var(--unit))`;
  els.forEach((el, i) => {
    el.style.gridColumn = `${spots[i].col + 1} / span ${spots[i].w}`;
    el.style.gridRow = `${spots[i].row + 1} / span ${spots[i].h}`;
  });
  folderSpots = new Map(list.map((t, i) => [t.id, spots[i]]));
  if (changed) saveTilesSoon();
}
let startRows = 6;
let lastSpots = new Map(); // where each Start tile is shown right now

function searchResults(q) {
  return everyTile().map(x => x.tile).filter(t => `${t.title} ${t.url || ''} ${t.type === 'note' ? t.text : ''}`.toLowerCase().includes(q));
}

function renderGrid({ animate = false } = {}) {
  requestAnimationFrame(() => updateParallax());
  const q = searchQuery.trim().toLowerCase();
  if (q && zoomed) { // typing a search brings Start back to full size
    zoomed = false;
    document.body.classList.remove('zoomed');
    grid.style.zoom = '';
    $('#btn-zoom').setAttribute('aria-pressed', 'false');
  }
  const list = q ? searchResults(q) : tiles;
  const els = list.map(t => tileEl(t, { draggable: !q }));
  if (q) placeOnStart(els, list, startRows);
  else {
    const { spots, changed } = layoutStart(list, startRows);
    applySpots(els, spots);
    lastSpots = new Map(list.map((t, i) => [t.id, spots[i]]));
    if (changed) saveTilesSoon();
  }
  grid.replaceChildren(...els, ...(q ? [] : groupTitles(lastSpots)), ...(q || !zoomed ? [] : groupBlocks(lastSpots)));
  if (typeof renderUpcoming === 'function' && $('#upcoming-widget')) renderUpcoming();
  const hint = $('#empty-hint');
  hint.hidden = list.length > 0;
  hint.textContent = q
    ? `No tiles match “${searchQuery.trim()}”. Press Enter to search the web.`
    : 'Your Start screen is empty. Select + to add a tile or import your bookmarks.';
  if (animate && settings.animations) entrance(grid);
}

// ---- group names: a heading above each group of tiles (Windows 8 style). Click it to name or rename the group.
function groupTitles(spots) {
  const groups = [...new Set([...spots.values()].map(sp => sp.group))].sort((a, b) => a - b);
  return groups.map(g => {
    const name = settings.groupNames[g] || '';
    const el = h('div', {
      class: 'group-title' + (name ? '' : ' unnamed'),
      style: { gridColumn: `${g * (GROUP_COLS + 1) + 1} / span ${GROUP_COLS}`, gridRow: '1' },
      dataset: { group: String(g) },
      tabindex: '0', role: 'button',
      'aria-label': name ? `Group ${name}. Select to rename` : 'Name this group',
      title: name ? 'Rename this group' : null,
      onclick: () => editGroupName(g, el),
      onkeydown: e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); editGroupName(g, el); } },
    }, name || 'Name group');
    return el;
  });
}
function editGroupName(g, el) {
  if (el.querySelector('input')) return;
  const before = settings.groupNames[g] || '';
  const input = h('input', { class: 'group-title-input', type: 'text', value: before, maxlength: '40', placeholder: 'Name group', 'aria-label': 'Group name' });
  el.classList.add('editing');
  el.replaceChildren(input);
  input.focus();
  input.select();
  let done = false;
  const finish = save => {
    if (done) return;
    done = true;
    const v = input.value.trim();
    if (!save || v === before) { renderGrid(); return; }
    updateSetting(s => { if (v) s.groupNames[g] = v; else delete s.groupNames[g]; });
    renderGrid();
  };
  input.addEventListener('keydown', e => {
    e.stopPropagation(); // typing here mustn't start a tile search
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', () => finish(true));
}

// ---- zoomed-out view: Start shrinks so every group fits; click a group to jump to it, drag one to reorder
let zoomed = false;
function usedGroups(spots) { return [...new Set([...spots.values()].map(sp => sp.group))].sort((a, b) => a - b); }
function groupBlocks(spots) {
  return usedGroups(spots).map(g => h('div', {
    class: 'group-block',
    style: { gridColumn: `${g * (GROUP_COLS + 1) + 1} / span ${GROUP_COLS}`, gridRow: `1 / span ${startRows}` },
    dataset: { group: String(g) },
    tabindex: '0', role: 'button',
    'aria-label': `${settings.groupNames[g] || `Group ${usedGroups(spots).indexOf(g) + 1}`}. Select to go there`,
  }));
}
function setZoom(on, focusGroup = null) {
  if (on === zoomed || searchQuery.trim()) return;
  zoomed = on;
  document.body.classList.toggle('zoomed', on);
  $('#btn-zoom').setAttribute('aria-pressed', String(on));
  if (on) {
    grid.style.zoom = '';
    const fit = (scroller.clientWidth - 40) / grid.scrollWidth;
    grid.style.zoom = String(Math.max(0.22, Math.min(0.5, fit)));
  } else grid.style.zoom = '';
  renderGrid();
  if (settings.animations) { grid.classList.remove('zoom-in', 'zoom-out'); void grid.offsetWidth; grid.classList.add(on ? 'zoom-out' : 'zoom-in'); }
  if (on) { scroller.scrollLeft = 0; grid.querySelector('.group-block')?.focus({ preventScroll: true }); }
  else if (focusGroup != null) {
    const first = grid.querySelector(`.group-title[data-group="${focusGroup}"]`);
    if (first) scroller.scrollTo({ left: Math.max(0, first.getBoundingClientRect().left - grid.getBoundingClientRect().left - 40), behavior: settings.animations ? 'smooth' : 'auto' });
  }
}
// Move a whole group to where another one is; groups are renumbered in their new order, names follow them
function moveGroup(from, to) {
  if (from === to) return;
  const order = usedGroups(lastSpots);
  order.splice(order.indexOf(from), 1);
  order.splice(order.indexOf(to) + (from < to ? 1 : 0), 0, from);
  const map = new Map(order.map((g, i) => [g, i]));
  for (const t of tiles) {
    const sp = lastSpots.get(t.id);
    if (sp) t.pos = { g: map.get(sp.group), c: sp.col, r: sp.row };
  }
  const names = {};
  for (const [g, i] of map) if (settings.groupNames[g]) names[i] = settings.groupNames[g];
  updateSetting(s => { s.groupNames = names; });
  commit();
}
$('#btn-zoom').addEventListener('click', () => setZoom(!zoomed));
// Ctrl+scroll (or a trackpad pinch) over Start: out to see all groups, in to come back
scroller.addEventListener('wheel', e => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  if (e.deltaY > 2) setZoom(true);
  else if (e.deltaY < -2) setZoom(false);
}, { passive: false, capture: true });
// In the zoomed-out view: click a group to go there; drag it onto another group to move it there
let groupDrag = null;
grid.addEventListener('pointerdown', e => {
  const b = e.target.closest('.group-block');
  if (!b || e.button !== 0) return;
  groupDrag = { from: +b.dataset.group, x: e.clientX, y: e.clientY, moved: false, el: b };
  b.setPointerCapture(e.pointerId);
});
grid.addEventListener('pointermove', e => {
  if (!groupDrag) return;
  const dx = e.clientX - groupDrag.x;
  const dy = e.clientY - groupDrag.y;
  if (!groupDrag.moved && Math.hypot(dx, dy) < 6) return;
  groupDrag.moved = true;
  groupDrag.el.classList.add('lifting');
  grid.querySelectorAll(`.group-title[data-group="${groupDrag.from}"]`).forEach(x => x.classList.add('lifting'));
  const z = parseFloat(grid.style.zoom) || 1;
  groupDrag.el.style.transform = `translate(${dx / z}px, ${dy / z}px)`;
  groupDrag.el.style.pointerEvents = 'none';
  const over = document.elementFromPoint(e.clientX, e.clientY);
  const target = over && over.closest && over.closest('.group-block');
  grid.querySelectorAll('.group-block.drop-target').forEach(x => x.classList.remove('drop-target'));
  if (target && target !== groupDrag.el) target.classList.add('drop-target');
});
grid.addEventListener('pointerup', e => {
  if (!groupDrag) return;
  const d = groupDrag;
  groupDrag = null;
  if (!d.moved) { setZoom(false, d.from); return; }
  d.el.style.pointerEvents = 'none';
  const over = document.elementFromPoint(e.clientX, e.clientY);
  const target = over && over.closest && over.closest('.group-block');
  if (target && target !== d.el) moveGroup(d.from, +target.dataset.group);
  else renderGrid();
});
grid.addEventListener('keydown', e => {
  const b = e.target.closest && e.target.closest('.group-block');
  if (!b) return;
  const blocks = [...grid.querySelectorAll('.group-block')];
  const i = blocks.indexOf(b);
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setZoom(false, +b.dataset.group); }
  else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && e.altKey) {
    // Alt+arrow moves the group
    e.preventDefault();
    const j = i + (e.key === 'ArrowRight' ? 1 : -1);
    if (blocks[j]) { const from = +b.dataset.group; moveGroup(from, +blocks[j].dataset.group); grid.querySelectorAll('.group-block')[j]?.focus(); }
  } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault();
    blocks[i + (e.key === 'ArrowRight' ? 1 : -1)]?.focus();
  }
});

function entrance(container) {
  const left = container.getBoundingClientRect().left;
  for (const el of container.children) {
    const dx = el.getBoundingClientRect().left - left;
    el.style.animationDelay = Math.min(dx * 0.35, 650) + 'ms';
    el.classList.add('enter');
    el.addEventListener('animationend', () => { el.classList.remove('enter'); el.style.animationDelay = ''; }, { once: true });
  }
}

function layoutGrid() {
  const unit = UNIT_PX[settings.tileScale] || 70;
  const gap = Math.round(unit / 7);
  const root = document.documentElement.style;
  root.setProperty('--unit', unit + 'px');
  root.setProperty('--gap', gap + 'px');
  const avail = scroller.clientHeight - 66; // grid's vertical padding, with room for group names on top
  let rows = Math.floor((avail + gap) / (unit + gap));
  rows = Math.min(MAX_ROWS, Math.max(4, rows - (rows % 2)));
  grid.style.gridTemplateRows = `repeat(${rows}, var(--unit))`;
  if (rows !== startRows) { startRows = rows; renderGrid(); }
}



// ---- flip on open: the tile turns over like a card, shows what's opening, then opens it
function flipThen(el, t, done) {
  if (!settings.flipOpen || !settings.animations || matchMedia('(prefers-reduced-motion: reduce)').matches || el.closest('.preview-stage')) { done(); return; }
  if (el.classList.contains('flipping')) return;
  el.style.transform = '';
  el.classList.add('flipping', 'flip-out');
  const back = t.type === 'folder' ? `${t.children.length} item${t.children.length === 1 ? '' : 's'}`
    : t.type === 'game' ? 'Play' : hostOf(t.url) || t.title;
  let finished = false;
  const finish = () => { if (finished) return; finished = true; done(); setTimeout(() => resetFlip(el), 700); };
  el.addEventListener('animationend', () => {
    el.classList.remove('flip-out');
    el.append(h('div', { class: 'tile-back' }, h('span', { class: 'tile-back-text' }, back)));
    el.classList.add('flipped', 'flip-in');
    el.addEventListener('animationend', finish, { once: true });
  }, { once: true });
  setTimeout(finish, 900); // in case an animation event never arrives
}
function resetFlip(el) {
  el.classList.remove('flipping', 'flip-out', 'flip-in', 'flipped');
  el.querySelectorAll('.tile-back').forEach(b => b.remove());
}
// coming back with the browser's Back button can restore a half-flipped page
window.addEventListener('pageshow', () => document.querySelectorAll('.tile.flipping').forEach(resetFlip));

// ---- shared tile interactions (main grid + folder grid)
function bindTileEvents(container, getFolderId) {
  container.addEventListener('click', e => {
    const el = e.target.closest('.tile');
    if (!el) return;
    const f = findTile(el.dataset.id);
    if (!f) return;
    const t = f.tile;
    if (t.type === 'folder') { e.preventDefault(); flipThen(el, t, () => openFolder(t.id)); return; }
    if (t.type === 'game') { e.preventDefault(); flipThen(el, t, () => openGame(t.game)); return; }
    if (t.type === 'music') { Music.onTileClick(e, t, el); return; }
    if (t.type === 'note') {
      e.preventDefault();
      if (e.target.closest('.note-expand')) { e.stopPropagation(); expandNote(t.id); return; }
      const link = e.target.closest('a.note-link');
      if (link) { openUrl(link.getAttribute('href'), !!link.dataset.newtab || e.ctrlKey || e.metaKey || e.shiftKey); return; }
      // the box, or anywhere on the item's line when the note is locked
      const check = e.target.closest('.md-check') || (t.locked && e.target.closest('.md-task') && e.target.closest('.md-task').querySelector('.md-check'));
      if (check) { e.stopPropagation(); t.text = Notes.toggleCheck(t.text, +check.dataset.line); commit(); return; }
      editNote(t.id);
      return;
    }
    if (t.type === 'feed') {
      const c = Feeds.cached(t.url);
      if (c && c.needsAccess) { e.preventDefault(); allowFeed(t); return; }
      const row = t.style === 'list' && e.target.closest('.feed-row[data-link]');
      if (row) {
        e.preventDefault();
        Feeds.markSeen(t.url);
        if (e.ctrlKey || e.metaKey || e.shiftKey) openUrl(row.dataset.link, true);
        else flipThen(el, t, () => openUrl(row.dataset.link, false));
        return;
      }
      const top = feedTop(t);
      if (t.size === 'small' || !top) { e.preventDefault(); openHeadlines(t.id); return; }
      if (e.ctrlKey || e.metaKey || e.shiftKey) return; // the browser opens the story in a new tab
      e.preventDefault();
      Feeds.markSeen(t.url);
      flipThen(el, t, () => openUrl(top.link, false));
      return;
    }
    const newTab = e.ctrlKey || e.metaKey || e.shiftKey;
    if (newTab) {
      // the browser opens ordinary links in a new tab by itself
      if (SPECIAL_SCHEME.test(t.url)) { e.preventDefault(); openUrl(t.url, true); }
      return;
    }
    e.preventDefault();
    flipThen(el, t, () => openUrl(t.url, false));
  });
  container.addEventListener('auxclick', e => {
    const el = e.target.closest('.tile');
    const f = el && findTile(el.dataset.id);
    if (e.button === 1 && f && f.tile.type === 'link' && SPECIAL_SCHEME.test(f.tile.url)) { e.preventDefault(); openUrl(f.tile.url, true); }
    // middle-click on a headline opens that story (not the tile's top story) in a new tab
    const row = e.button === 1 && f && f.tile.type === 'feed' && e.target.closest('.feed-row[data-link]');
    if (row) { e.preventDefault(); openUrl(row.dataset.link, true); }
  });
  container.addEventListener('keydown', e => {
    const el = e.target.closest('.tile[role="button"]');
    if (el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); el.click(); }
  });
  container.addEventListener('contextmenu', e => tileMenu(e, getFolderId()));

  // the Windows 8 "press" tilt: the tile leans away from where you press it
  container.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !settings.animations) return;
    const el = e.target.closest('.tile');
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    const y = (e.clientY - r.top) / r.height - 0.5;
    el.style.transform = `perspective(700px) rotateY(${x * 16}deg) rotateX(${-y * 16}deg) scale(.97)`;
    const reset = () => {
      el.style.transform = '';
      window.removeEventListener('pointerup', reset);
      window.removeEventListener('pointercancel', reset);
      el.removeEventListener('dragstart', reset);
    };
    window.addEventListener('pointerup', reset);
    window.addEventListener('pointercancel', reset);
    el.addEventListener('dragstart', reset);
  });

  // drag and drop: reorder, or drop a link onto the middle of a folder to file it
  container.addEventListener('dragstart', e => {
    const el = e.target.closest && e.target.closest('.tile');
    if (!el || searchQuery) { e.preventDefault(); return; }
    // remember which square of the tile was grabbed, so it lands where it's dropped
    const r = el.getBoundingClientRect();
    const step = cellStep();
    drag = { id: el.dataset.id, grabC: Math.floor((e.clientX - r.left) / step), grabR: Math.floor((e.clientY - r.top) / step) };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', el.dataset.id);
    requestAnimationFrame(() => el.classList.add('dragging'));
    hideMenu();
    showTrash(true);
  });
  container.addEventListener('dragover', e => {
    if (!drag || (container === grid && startDragOK()) || (container === folderGrid && folderDragOK())) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    clearDropMarks();
    const el = e.target.closest('.tile');
    if (container === grid && startDragOK()) return; // handled by the whole Start area below
    if (!el || el.dataset.id === drag.id) return;
    el.classList.add('drop-' + dropMode(el, e));
  });
  container.addEventListener('drop', e => {
    if (!drag || (container === grid && startDragOK()) || (container === folderGrid && folderDragOK())) return;
    e.preventDefault();
    e.stopPropagation();
    const id = drag.id;
    const el = e.target.closest('.tile');
    if (container === grid && startDragOK()) return; // handled by the whole Start area below
    clearDropMarks();
    if (!el) { moveTile(id, getFolderId()); return; }
    if (el.dataset.id === id) return;
    const mode = dropMode(el, e);
    if (mode === 'into') moveTile(id, el.dataset.id);
    else moveTile(id, getFolderId(), el.dataset.id, mode === 'after');
  });
}

// dragend fires on the original element, which may already be re-rendered away (then it never reaches the page),
// so a drop anywhere also ends the drag, right after the drop itself is handled
function endDrag() {
  showTrash(false);
  document.querySelectorAll('.dragging').forEach(x => x.classList.remove('dragging'));
  folderOverlay.classList.remove('drop-out');
  clearDropMarks();
  drag = null;
}
document.addEventListener('dragend', endDrag);
document.addEventListener('drop', () => setTimeout(endDrag, 0), true);

// ---- the trash: only there while a tile is being dragged; drop a tile on it to delete it (with Undo)
const trash = $('#trash');
function showTrash(on) {
  trash.classList.toggle('show', on);
  trash.classList.remove('hot');
  $('#trash-label').textContent = I18N.t('Drop here to delete');
}
function overTrash(e) {
  if (!drag) return;
  e.preventDefault();
  e.stopPropagation();
  e.dataTransfer.dropEffect = 'move';
  clearDropMarks();
  folderOverlay.classList.remove('drop-out');
  trash.classList.add('hot');
  const f = findTile(drag.id);
  const label = f ? I18N.t('Delete “{x}”', { x: shownTitle(f.tile) }) : I18N.t('Delete');
  if ($('#trash-label').textContent !== label) $('#trash-label').textContent = label;
}
trash.addEventListener('dragenter', overTrash);
trash.addEventListener('dragover', overTrash);
trash.addEventListener('dragleave', e => {
  const r = trash.getBoundingClientRect();
  if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) return; // still over it
  trash.classList.remove('hot');
  $('#trash-label').textContent = I18N.t('Drop here to delete');
});
trash.addEventListener('drop', e => {
  if (!drag) return;
  e.preventDefault();
  e.stopPropagation();
  const id = drag.id;
  showTrash(false);
  clearDropMarks();
  drag = null; // the dragged tile is gone, so its dragend may never arrive
  deleteTile(id);
});

function dropMode(el, e) {
  const target = findTile(el.dataset.id);
  const dragged = findTile(drag.id);
  const r = el.getBoundingClientRect();
  const rx = (e.clientX - r.left) / r.width;
  const canNest = target && dragged && target.tile.type === 'folder' &&
    (dragged.tile.type !== 'folder' || !isInside(dragged.tile, target.tile.id));
  if (canNest && rx > 0.22 && rx < 0.78) return 'into';
  return rx < 0.5 ? 'before' : 'after';
}

// ---- hold a tile over the middle of another tile to make a folder of the two
const COMBINE_HOLD = 500; // ms; a quick pass or a drop near the edge still just moves the tile
function overMiddle(el, e) {
  const r = el.getBoundingClientRect();
  const rx = (e.clientX - r.left) / r.width;
  const ry = (e.clientY - r.top) / r.height;
  return rx > 0.2 && rx < 0.8 && ry > 0.2 && ry < 0.8;
}
// Called on every dragover with the tile under the pointer (or null). True once the hold is complete.
function combineArmed(el, e) {
  const target = el && el.dataset.id !== drag.id ? findTile(el.dataset.id) : null;
  const dragged = findTile(drag.id);
  const ok = target && dragged && target.tile.type !== 'folder' && dragged.tile.type !== 'folder' && overMiddle(el, e);
  if (!ok) { drag.hold = null; return false; }
  const now = performance.now();
  if (!drag.hold || drag.hold.id !== target.tile.id) drag.hold = { id: target.tile.id, since: now };
  return now - drag.hold.since >= COMBINE_HOLD;
}
function combineTiles(dragId, targetId) {
  const a = findTile(targetId);
  const b = findTile(dragId);
  if (!a || !b || a.tile.type === 'folder' || b.tile.type === 'folder') return;
  const snapshot = JSON.stringify(tiles);
  // the folder takes the target's spot and size, so nothing else on the screen moves
  const inFolder = !!a.parent;
  const shown = (inFolder ? folderSpots : lastSpots).get(a.tile.id);
  for (const x of a.list) { // keep everything else exactly where it is shown now
    const sp = (inFolder ? folderSpots : lastSpots).get(x.id);
    if (sp && x.id !== b.tile.id) x.pos = { g: sp.group, c: sp.col, r: sp.row };
  }
  const folder = {
    id: uid(), type: 'folder',
    title: `${a.tile.title} + ${b.tile.title}`.slice(0, 80),
    color: a.tile.color, size: a.tile.size, children: [],
    ...(shown ? { pos: { g: shown.group, c: shown.col, r: shown.row } } : a.tile.pos ? { pos: { ...a.tile.pos } } : {}),
  };
  a.list.splice(a.list.indexOf(a.tile), 1, folder);
  b.list.splice(b.list.indexOf(b.tile), 1);
  for (const t of [a.tile, b.tile]) { delete t.pos; folder.children.push(t); }
  commit();
  toast(`Made the folder “${folder.title}”`, { label: 'Undo', run: () => { tiles = JSON.parse(snapshot); commit(); } });
}
// ---- Folder drag and drop by position: the whole folder band takes the drop
const folderDragOK = () => {
  const f = drag && openFolderId && findFolder(openFolderId);
  return !!f && f.children.some(t => t.id === drag.id);
};
function folderSpotUnder(e) {
  const step = cellStep();
  const box = folderGrid.getBoundingClientRect();
  const pad = parseFloat(getComputedStyle(folderGrid).paddingLeft) || 0;
  const x = e.clientX - box.left - pad + folderGrid.scrollLeft;
  const y = e.clientY - box.top - pad + folderGrid.scrollTop;
  const t = findFolder(openFolderId).children.find(x2 => x2.id === drag.id);
  const [w] = tileDims(t, FOLDER_ROWS, folderCols);
  return {
    g: 0,
    c: Math.max(0, Math.min(folderCols - w, Math.floor(x / step) - drag.grabC)),
    r: Math.max(0, Math.floor(y / step) - drag.grabR),
  };
}
function showFolderGhost(sp) {
  let ghost = folderGrid.querySelector('.drop-ghost');
  if (!ghost) { ghost = h('div', { class: 'drop-ghost' }); folderGrid.append(ghost); }
  const t = findFolder(openFolderId).children.find(x => x.id === drag.id);
  const [w, hh] = tileDims(t, FOLDER_ROWS, folderCols);
  ghost.style.gridColumn = `${sp.c + 1} / span ${w}`;
  ghost.style.gridRow = `${sp.r + 1} / span ${hh}`;
}
const folderBand = $('#folder-band');
folderBand.addEventListener('dragover', e => {
  if (!folderDragOK()) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  clearDropMarks();
  const el = e.target.closest && e.target.closest('#folder-grid .tile');
  if (combineArmed(el, e)) { el.classList.add('drop-combine'); return; }
  if (el && el.dataset.id !== drag.id && dropMode(el, e) === 'into') { el.classList.add('drop-into'); return; }
  showFolderGhost(folderSpotUnder(e));
});
folderBand.addEventListener('drop', e => {
  if (!folderDragOK()) return;
  e.preventDefault();
  e.stopPropagation();
  const id = drag.id;
  const el = e.target.closest && e.target.closest('#folder-grid .tile');
  if (combineArmed(el, e)) { clearDropMarks(); combineTiles(id, el.dataset.id); return; }
  const into = el && el.dataset.id !== id && dropMode(el, e) === 'into';
  const spot = into ? null : folderSpotUnder(e);
  clearDropMarks();
  if (into) moveTile(id, el.dataset.id);
  else placeTileAt(id, spot);
});

// ---- Start drag and drop by position. The whole Start area takes the drop, including the empty space
// to the right of the last group and below the tiles, and it scrolls sideways near the edges.
scroller.addEventListener('dragover', e => {
  if (!startDragOK()) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  clearDropMarks();
  const edge = 70;
  const box = scroller.getBoundingClientRect();
  if (e.clientX > box.right - edge) scroller.scrollLeft += 18;
  else if (e.clientX < box.left + edge) scroller.scrollLeft -= 18;
  const el = e.target.closest && e.target.closest('#grid .tile');
  // held over the middle of a tile: make a folder; over the middle of a folder: file it inside;
  // anywhere else: show where it will land
  if (combineArmed(el, e)) { el.classList.add('drop-combine'); return; }
  if (el && el.dataset.id !== drag.id && dropMode(el, e) === 'into') { el.classList.add('drop-into'); return; }
  showGhost(spotUnder(e));
});
scroller.addEventListener('drop', e => {
  if (!startDragOK()) return;
  e.preventDefault();
  const id = drag.id;
  const el = e.target.closest && e.target.closest('#grid .tile');
  if (combineArmed(el, e)) { clearDropMarks(); combineTiles(id, el.dataset.id); return; }
  const intoFolder = el && el.dataset.id !== id && dropMode(el, e) === 'into';
  const spot = intoFolder ? null : spotUnder(e);
  clearDropMarks();
  if (intoFolder) moveTile(id, el.dataset.id);
  else placeTileAt(id, spot);
});
const startDragOK = () => !searchQuery && drag && tiles.some(t => t.id === drag.id);
function cellStep() {
  const unit = UNIT_PX[settings.tileScale] || 70;
  return unit + Math.round(unit / 7);
}
// The square under the pointer, adjusted for where the tile was grabbed
function spotUnder(e) {
  const unit = UNIT_PX[settings.tileScale] || 70;
  const gap = Math.round(unit / 7);
  const step = unit + gap;
  const groupStride = GROUP_COLS * step + gap + unit * 0.3; // four tiles, the spacer column and its gaps
  const cs = getComputedStyle(grid);
  const box = grid.getBoundingClientRect();
  const x = e.clientX - box.left - parseFloat(cs.paddingLeft);
  const y = e.clientY - box.top - parseFloat(cs.paddingTop);
  const g = Math.max(0, Math.floor(x / groupStride));
  const c = Math.min(GROUP_COLS - 1, Math.max(0, Math.floor((x - g * groupStride) / step)));
  const r = Math.max(0, Math.floor(y / step));
  const t = tiles.find(x2 => x2.id === drag.id);
  const [w, hh] = tileDims(t, startRows);
  return {
    g,
    c: Math.max(0, Math.min(GROUP_COLS - w, c - drag.grabC)),
    r: Math.max(0, Math.min(startRows - hh, r - drag.grabR)),
  };
}
function showGhost(sp) {
  let ghost = grid.querySelector('.drop-ghost');
  if (!ghost) { ghost = h('div', { class: 'drop-ghost' }); grid.append(ghost); }
  const t = tiles.find(x => x.id === drag.id);
  const [w, hh] = tileDims(t, startRows);
  ghost.style.gridColumn = `${sp.g * (GROUP_COLS + 1) + sp.c + 1} / span ${w}`;
  ghost.style.gridRow = `${sp.r + 1} / span ${hh}`;
  // the grid may need a new group on the right for the outline to show
  const groupsNow = (grid.style.gridTemplateColumns.match(/repeat/g) || []).length;
  if (sp.g + 1 > groupsNow) {
    const cols = [];
    for (let g = 0; g <= sp.g; g++) cols.push(`repeat(${GROUP_COLS}, var(--unit))`, g < sp.g ? 'calc(var(--unit) * .3)' : '');
    grid.style.gridTemplateColumns = cols.filter(Boolean).join(' ');
  }
}
function clearDropMarks() {
  document.querySelectorAll('.drop-ghost').forEach(x => x.remove());
  document.querySelectorAll('.drop-before, .drop-after, .drop-into, .drop-combine').forEach(x => x.classList.remove('drop-before', 'drop-after', 'drop-into', 'drop-combine'));
}

// ---------------------------------------------------------------- context menu
// Items: '-' (separator), {header}, {sizes, current, onPick}, {label, action, danger}, or {label, sub: [items]} for a submenu.
// Each level is its own panel inside #ctx; a submenu opens beside its item on hover, click or →, and ← or Esc closes it.
let subTimer = 0;
function menuPanels() { return [...ctx.querySelectorAll('.ctx-panel')]; }
function closeSubs(level) {
  for (const p of menuPanels()) if (+p.dataset.level >= level) p.remove();
  ctx.querySelectorAll(`.ctx-panel[data-level="${level - 1}"] .has-sub`).forEach(b => b.setAttribute('aria-expanded', 'false'));
}
function placePanel(panel, x, y, flipLeft) {
  panel.style.left = '0px';
  panel.style.top = '0px';
  const r = panel.getBoundingClientRect();
  let left = x;
  if (left + r.width > innerWidth - 8) left = flipLeft != null ? flipLeft - r.width : innerWidth - r.width - 8;
  panel.style.left = Math.max(8, left) + 'px';
  panel.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
}
function openSub(btn, items, level, focus) {
  clearTimeout(subTimer);
  if (btn.getAttribute('aria-expanded') === 'true') {
    if (focus) ctx.querySelector(`.ctx-panel[data-level="${level}"] .ctx-item`)?.focus({ preventScroll: true });
    return;
  }
  closeSubs(level);
  btn.setAttribute('aria-expanded', 'true');
  const panel = buildPanel(items, level);
  ctx.append(panel);
  const pr = btn.closest('.ctx-panel').getBoundingClientRect();
  const br = btn.getBoundingClientRect();
  if (document.documentElement.dir === 'rtl') {
    // right to left: submenus open to the left (or to the right when there's no room)
    const w = panel.getBoundingClientRect().width;
    placePanel(panel, pr.left + 3 - w >= 8 ? pr.left + 3 - w : pr.right - 3, br.top - 7, pr.left + 3);
  } else placePanel(panel, pr.right - 3, br.top - 7, pr.left + 3);
  if (focus) panel.querySelector('.ctx-item')?.focus({ preventScroll: true });
}
function buildPanel(items, level) {
  const panel = h('div', { class: 'ctx-panel', role: 'menu', dataset: { level: String(level) } });
  panel.addEventListener('pointerenter', () => clearTimeout(subTimer));
  panel.append(...items.map(it => {
    if (it === '-') return h('div', { class: 'ctx-sep' });
    if (it.header) return h('div', { class: 'ctx-header' }, it.header);
    if (it.sizes) {
      return h('div', { class: 'ctx-sizes' },
        h('span', { class: 'ctx-sizes-label' }, 'Size'),
        Object.keys(SIZES).map(s => h('button', {
          type: 'button', class: 'ctx-size' + (s === it.current ? ' on' : ''), title: SIZE_NAMES[s], 'aria-label': SIZE_NAMES[s],
          html: `<svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">${SIZE_GLYPHS[s]}</svg>`,
          onclick: () => { hideMenu(); it.onPick(s); },
        })));
    }
    if (it.sub) {
      const b = h('button', {
        type: 'button', role: 'menuitem', class: 'ctx-item has-sub', 'aria-haspopup': 'menu', 'aria-expanded': 'false',
        onclick: () => openSub(b, it.sub, level + 1, true),
      }, h('span', {}, it.label), h('span', { class: 'ctx-arrow', 'aria-hidden': 'true' }, '›'));
      b.addEventListener('pointerenter', () => { clearTimeout(subTimer); subTimer = setTimeout(() => openSub(b, it.sub, level + 1, false), 160); });
      return b;
    }
    const b = h('button', {
      type: 'button', role: it.on != null ? 'menuitemradio' : 'menuitem', class: 'ctx-item' + (it.danger ? ' danger' : '') + (it.on ? ' on' : ''),
      ...(it.on != null ? { 'aria-checked': String(!!it.on) } : {}),
      onclick: () => { hideMenu(); it.action(); },
    }, it.label);
    // pointing at another item closes an open submenu after a short pause (so a diagonal move into the submenu still works)
    b.addEventListener('pointerenter', () => { clearTimeout(subTimer); subTimer = setTimeout(() => closeSubs(level + 1), 250); });
    return b;
  }));
  panel.addEventListener('keydown', e => {
    const list = [...panel.querySelectorAll(':scope > .ctx-item')];
    const i = list.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = list.length;
      if (n) list[(i + (e.key === 'ArrowDown' ? 1 : -1) + n) % n].focus({ preventScroll: true });
    } else if (e.key === 'ArrowRight' && document.activeElement?.classList.contains('has-sub')) {
      e.preventDefault();
      document.activeElement.click();
    } else if ((e.key === 'ArrowLeft' || e.key === 'Escape') && level > 0) {
      e.preventDefault();
      e.stopPropagation();
      const parent = ctx.querySelector(`.ctx-panel[data-level="${level - 1}"] .has-sub[aria-expanded="true"]`);
      closeSubs(level);
      parent?.focus({ preventScroll: true });
    }
  });
  return panel;
}
function showMenu(x, y, items) {
  clearTimeout(subTimer);
  const panel = buildPanel(items, 0);
  ctx.replaceChildren(panel);
  ctx.hidden = false;
  placePanel(panel, x, y);
  const first = panel.querySelector('.ctx-item');
  if (first) first.focus({ preventScroll: true });
}
function hideMenu() { clearTimeout(subTimer); ctx.hidden = true; ctx.replaceChildren(); }

function addMenu(x, y, parentId = null) {
  showMenu(x, y, [
    { label: 'Add a tile', action: () => openEditor({ type: 'link', parentId }) },
    { label: 'Add a folder', action: () => openEditor({ type: 'folder', parentId }) },
    { label: 'Add a note', action: () => addNote(parentId) },
    { label: 'Import calendar events', action: () => importCalendar(parentId) },
    { label: 'Add a news feed', sub: feedMenuItems(parentId) },
    { label: 'Add a game', sub: gameItems(parentId) },
    { label: 'Save open tabs', action: () => openTabsImport(parentId) },
    ...(parentId ? [] : [{ label: 'Terminal', action: () => Term.open() }]),
    { label: 'Music', action: () => {
      if (!everyTile().some(x => x.tile.type === 'music')) { const parent = findFolder(parentId); (parent ? parent.children : tiles).push({ id: uid(), type: 'music', title: 'Music', color: '#101010', size: 'large' }); commit(); }
      Music.openPlayer();
    } },
    ...(parentId ? openAllItems(findTile(parentId) && findTile(parentId).tile) : []),
    ...(parentId ? [] : [{ label: 'Import bookmarks…', action: openBookmarkImport }]),
    '-',
    { label: 'Personalize…', action: openSettings },
  ]);
}

function gameItems(parentId) {
  return [{ label: 'All games (Games folder)', action: restoreGames }, '-', { header: 'Add one game' }, ...Object.entries(Games.LIST).map(([id, g]) => ({
    label: g.title,
    action: () => {
      const t = gameTile(id);
      const parent = findFolder(parentId);
      (parent ? parent.children : tiles).push(t);
      commit();
      toast(`Added ${g.title}`);
    },
  }))];
}

// "Move to" items as a tree that follows your folders: a folder with subfolders opens a submenu
// whose first item moves the tile into that folder itself
function moveItems(t, f, up) {
  const skip = folder => t.type === 'folder' && isInside(t, folder.id); // a folder can't go into itself or its own subfolders
  const canGo = folder => folder !== f.parent && folder !== up;
  const node = folder => {
    if (skip(folder)) return null;
    const name = folder.title || 'Folder';
    const kids = folder.children.filter(c => c.type === 'folder').map(node).filter(Boolean);
    const here = canGo(folder) ? { label: name, action: () => moveTile(t.id, folder.id) } : null;
    if (!kids.length) return here;
    return { label: name, sub: [...(here ? [{ label: `Into “${name}”`, action: here.action }, '-'] : []), ...kids] };
  };
  const out = [];
  if (f.parent && pathTo(f.parent.id).length) out.push({ label: 'Start', action: () => moveTile(t.id, null) });
  const folders = tiles.filter(c => c.type === 'folder').map(node).filter(Boolean);
  if (out.length && folders.length) out.push('-');
  return [...out, ...folders];
}

function tileMenu(e, folderId) {
  e.preventDefault();
  const el = e.target.closest('.tile');
  const x = e.clientX || (el ? el.getBoundingClientRect().left + 20 : 40);
  const y = e.clientY || (el ? el.getBoundingClientRect().top + 20 : 40);
  if (!el) { addMenu(x, y, folderId); return; }
  const f = findTile(el.dataset.id);
  if (!f) return;
  const t = f.tile;
  const items = [];
  if (t.type === 'folder') {
    items.push({ label: 'Open', action: () => openFolder(t.id) });
    items.push(...openAllItems(t));
  }
  else if (t.type === 'game') items.push({ label: 'Play', action: () => openGame(t.game) });
  else if (t.type === 'music') items.push(...Music.tileMenuItems(t));
  else if (t.type === 'note') {
    items.push({ label: 'Edit note', action: () => editNote(t.id) });
    items.push({ label: 'Expand', action: () => expandNote(t.id) });
    items.push({ label: t.locked ? 'Unlock note' : 'Lock note', action: () => setLocked(t, !t.locked) });
    items.push({ label: t.when ? 'Change the time…' : 'Add a time…', action: () => openEditor({ tile: t, focus: 'when' }) });
    if (t.when) {
      items.push({ label: t.done ? 'Mark as not done' : 'Mark as done', action: () => {
        if (t.done) delete t.done;
        else { t.done = true; if (t.repeat && Notes.roll(t)) toast(I18N.t('Next time: {x}', { x: whenText(t.when) })); }
        commit();
      } });
      items.push({ label: 'Add to calendar', sub: [
        { label: 'Google Calendar', action: () => openUrl(Notes.googleUrl(t), true) },
        { label: 'Outlook.com', action: () => openUrl(Notes.outlookUrl(t), true) },
        { label: 'Calendar file (.ics)', action: () => downloadIcs(t) },
      ] });
      items.push({ label: 'Alarm', sub: ALARMS.map(([v, label]) => ({ label, on: (t.alarm ?? null) === v, action: () => {
        if (v == null) delete t.alarm;
        else { t.alarm = v; delete t.alarmSnooze; delete t.alarmFired; askForAlarms(); }
        commit();
      } })) });
      items.push({ label: 'Remove the time', action: () => { delete t.when; delete t.done; delete t.reminded; delete t.remindAt; delete t.repeat; delete t.alarm; delete t.alarmSnooze; delete t.alarmFired; commit(); } });
    }
  }
  else if (t.type === 'feed') {
    const top = feedTop(t);
    if (top) items.push({ label: 'Open top story', action: () => { Feeds.markSeen(t.url); openUrl(top.link, false); } });
    items.push({ label: 'All headlines', action: () => openHeadlines(t.id) });
    if (t.size !== 'small') {
      items.push({ label: 'Style', sub: [
        { label: (t.style === 'list' ? '✓ ' : '    ') + 'Headlines', action: () => { t.style = 'list'; commit(); } },
        { label: (t.style !== 'list' ? '✓ ' : '    ') + 'Top story', action: () => { t.style = 'top'; commit(); } },
      ] });
    }
    items.push({ label: 'Open site', action: () => openUrl(feedHome(t), false) });
  }
  else items.push({ label: 'Open in new tab', action: () => openUrl(t.url, true) });
  if (t.type !== 'music') items.push({ label: 'Edit…', action: () => openEditor({ tile: t }) });
  items.push({ sizes: true, current: t.size, onPick: s => { t.size = s; const sp = (f.parent ? folderSpots : lastSpots).get(t.id); if (sp) placeTileAt(t.id, { g: sp.group, c: sp.col, r: sp.row }); else commit(); } });
  const up = f.parent ? findTile(f.parent.id).parent : null;
  if (f.parent) items.push({ label: up ? `Move up to “${up.title}”` : 'Move out of folder', action: () => moveTile(t.id, up ? up.id : null) });
  const moves = moveItems(t, f, up);
  if (moves.length) items.push({ label: 'Move to folder', sub: moves });
  items.push('-', { label: t.type === 'folder' ? 'Delete folder' : 'Delete', danger: true, action: () => deleteTile(t.id) });
  showMenu(x, y, items);
}

// ---------------------------------------------------------------- folders
function openFolder(id) {
  hideMenu();
  openFolderId = id;
  folderOverlay.hidden = false; // so the folder can measure its width
  renderFolder({ animate: true });
  openOverlay(folderOverlay);
}
function renderFolder({ animate = false } = {}) {
  const f = findFolder(openFolderId);
  if (!f) { closeFolder(); return; }
  const path = pathTo(f.id);
  const crumbs = $('#folder-crumbs');
  crumbs.hidden = !path.length;
  crumbs.replaceChildren(...[{ id: null, title: 'Start' }, ...path].flatMap(p => [
    h('button', { type: 'button', class: 'crumb', onclick: () => (p.id ? openFolder(p.id) : closeFolder()) }, p.title),
    h('span', { class: 'crumb-sep', 'aria-hidden': 'true' }, '›'),
  ]));
  const parent = path[path.length - 1];
  $('#folder-out-tip').textContent = `Drag a tile outside this band to move it ${parent ? `to “${parent.title}”` : 'back to Start'}.`;
  if (document.activeElement !== folderTitle) folderTitle.value = f.title;
  $('#folder-band').style.setProperty('--folder-color', f.color);
  const els = f.children.map(t => tileEl(t));
  folderGrid.replaceChildren(...els);
  placeInFolder(els, f.children);
  $('#folder-empty').hidden = f.children.length > 0;
  if (animate && settings.animations) entrance(folderGrid);
}
function closeFolder() {
  openFolderId = null;
  closeOverlay(folderOverlay);
}

// Esc and the overlay backdrop go up one level; Done closes
function folderBack() {
  const parent = openFolderId && findTile(openFolderId) && findTile(openFolderId).parent;
  if (parent) openFolder(parent.id);
  else closeFolder();
}

folderTitle.addEventListener('change', () => {
  const f = findFolder(openFolderId);
  if (!f) return;
  f.title = folderTitle.value.trim() || 'Folder';
  folderTitle.value = f.title;
  commit();
});
folderTitle.addEventListener('keydown', e => { if (e.key === 'Enter') folderTitle.blur(); });
$('#folder-close').addEventListener('click', closeFolder);
$('#folder-add').addEventListener('click', e => {
  const r = e.currentTarget.getBoundingClientRect();
  addMenu(r.left, r.bottom + 6, openFolderId);
});
folderOverlay.addEventListener('click', e => { if (e.target === folderOverlay) folderBack(); });
// dragging a tile onto the dimmed area outside the band moves it back to Start
folderOverlay.addEventListener('dragover', e => {
  if (drag && e.target === folderOverlay) { e.preventDefault(); folderOverlay.classList.add('drop-out'); }
});
folderOverlay.addEventListener('dragleave', e => { if (e.target === folderOverlay) folderOverlay.classList.remove('drop-out'); });
folderOverlay.addEventListener('drop', e => {
  folderOverlay.classList.remove('drop-out');
  if (drag && e.target === folderOverlay) {
    e.preventDefault();
    const f = findTile(drag.id);
    const open = findTile(openFolderId);
    const parent = open && open.parent;
    moveTile(drag.id, parent ? parent.id : null);
    if (f) toast(`Moved “${f.tile.title}” to ${parent ? `“${parent.title}”` : 'Start'}`);
  }
});

// ---------------------------------------------------------------- editor
const ed = {
  overlay: $('#editor-overlay'), form: $('#editor'), heading: $('#ed-heading'),
  typeField: $('#ed-type-field'), type: $('#ed-type'), title: $('#ed-title'),
  urlField: $('#ed-url-field'), url: $('#ed-url'), size: $('#ed-size'), colors: $('#ed-colors'),
  iconField: $('#ed-icon-field'), iconMode: $('#ed-icon-mode'), imageRow: $('#ed-image-row'),
  imageUrl: $('#ed-image-url'), imageUpload: $('#ed-image-upload'), imageFile: $('#ed-image-file'),
  imageFill: $('#ed-image-fill'), preview: $('#ed-preview'), cancel: $('#ed-cancel'), colorCustom: null,
  whenField: $('#ed-when-field'), when: $('#ed-when'), repeat: $('#ed-repeat'), alarm: $('#ed-alarm'), alarmNote: $('#ed-alarm-note'), whenAllDay: $('#ed-when-allday'), whenClear: $('#ed-when-clear'),
  feedStyleField: $('#ed-feed-style-field'), feedStyle: $('#ed-feed-style'), urlLabel: $('#ed-url-label'), feedPresets: $('#ed-feed-presets'), feedStatus: $('#ed-feed-status'), save: $('#ed-save'),
};
let editing = null;

function setSeg(segEl, value) {
  segEl.querySelectorAll('button[data-value]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.value === String(value))));
}
function onSeg(segEl, fn) {
  segEl.addEventListener('click', e => {
    const b = e.target.closest('button[data-value]');
    if (!b) return;
    setSeg(segEl, b.dataset.value);
    fn(b.dataset.value);
  });
}

function buildSwatches(container, colors, onPick) {
  container.replaceChildren(...colors.map(c => h('button', {
    type: 'button', class: 'swatch', style: { background: c }, dataset: { color: c }, title: c, 'aria-label': `Color ${c}`,
    onclick: () => onPick(c),
  })));
  const custom = h('input', { type: 'color', title: 'Pick any color', 'aria-label': 'Pick any color' });
  custom.addEventListener('input', () => onPick(custom.value));
  container.append(custom);
  return custom;
}
function markSwatch(container, color) {
  container.querySelectorAll('.swatch').forEach(s => s.setAttribute('aria-pressed', String(s.dataset.color.toLowerCase() === String(color).toLowerCase())));
}

// "2026-12-04T15:00" for a datetime-local box (or "2026-12-04" for a date box), in your own time
function whenValue(at, allDay) {
  const d = new Date(at);
  const p = x => String(x).padStart(2, '0');
  const day = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  return allDay ? day : `${day}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
function setWhenBox(at, allDay) {
  ed.when.type = allDay ? 'date' : 'datetime-local';
  ed.whenAllDay.checked = !!allDay;
  ed.when.value = at == null ? '' : whenValue(at, allDay);
}
function readWhenBox() {
  const v = ed.when.value;
  if (!v) return null;
  const [y, mo, d, hr = 0, mi = 0] = v.split(/[-T:]/).map(Number);
  const at = new Date(y, mo - 1, d, ed.whenAllDay.checked ? 0 : hr, ed.whenAllDay.checked ? 0 : mi).getTime();
  return Number.isFinite(at) ? { at, allDay: ed.whenAllDay.checked } : null;
}
ed.whenAllDay.addEventListener('change', () => {
  const cur = readWhenBox() || { at: (() => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); return d.getTime(); })() };
  if (!ed.whenAllDay.checked && !ed.when.value) { setWhenBox(null, false); return; }
  setWhenBox(cur.at, ed.whenAllDay.checked);
});
ed.whenClear.addEventListener('click', () => { ed.when.value = ''; });

function openEditor({ tile = null, type = 'link', parentId = null, focus = null } = {}) {
  hideMenu();
  const draft = tile ? structuredClone(tile) : {
    type, title: '', size: 'medium', color: PALETTE[Math.floor(Math.random() * (PALETTE.length - 1))],
    ...(type === 'folder' ? { children: [] } : { url: '', icon: { mode: 'favicon' } }),
    ...(type === 'feed' ? { size: 'large', style: 'list' } : {}),
  };
  if (!draft.icon) draft.icon = { mode: 'favicon' };
  if (!draft.children) draft.children = [];
  const found = tile && findTile(tile.id);
  editing = { draft, id: tile ? tile.id : null, parentId: found && found.parent ? found.parent.id : parentId };

  ed.heading.textContent = tile ? (tile.type === 'folder' ? 'Edit folder' : tile.type === 'game' ? 'Edit game tile' : tile.type === 'feed' ? 'Edit news feed' : tile.type === 'note' ? 'Edit note' : 'Edit tile') : (type === 'folder' ? 'New folder' : type === 'feed' ? 'Add a news feed' : 'Add a tile');
  feedStatus('');
  ed.typeField.hidden = !!tile;
  ed.title.value = draft.title || '';
  ed.url.value = draft.url || '';
  ed.url.classList.remove('invalid');
  const src = draft.icon.mode === 'image' ? String(draft.icon.src || '') : '';
  ed.imageUrl.value = src.startsWith('data:') ? '' : src;
  ed.imageUrl.placeholder = src.startsWith('data:') ? 'Using your uploaded picture' : 'Paste a picture URL, or upload one';
  ed.imageFill.checked = !!draft.icon.fill;
  if (draft.type === 'note') {
    // no time yet: offer the next whole hour, or a time found in the note's text
    const found = !draft.when && Notes.find(draft.text || '');
    const next = new Date(); next.setMinutes(0, 0, 0); next.setHours(next.getHours() + 1);
    const w = draft.when || found || null;
    setWhenBox(w ? w.at : (focus === 'when' ? next.getTime() : null), w ? w.allDay : false);
    ed.repeat.value = draft.repeat ? draft.repeat.freq : '';
    ed.alarm.value = draft.alarm == null ? '' : String(draft.alarm);
    ed.alarmNote.hidden = draft.alarm == null;
  }
  syncEditor();
  openOverlay(ed.overlay);
  setTimeout(() => (focus === 'when' ? ed.when : (draft.type === 'link' || draft.type === 'feed') && !tile ? ed.url : ed.title).focus(), 50);
}

function feedStatus(text, action) {
  ed.feedStatus.hidden = !text;
  ed.feedStatus.replaceChildren(text || '', action ? ' ' : '', action ? h('button', { type: 'button', class: 'btn btn-sm', onclick: action.run }, action.label) : '');
}
ed.feedPresets.append(...Feeds.PRESETS.map(p => h('button', {
  type: 'button', class: 'chip', onclick: () => {
    if (!editing) return;
    ed.url.value = p.feed;
    if (!ed.title.value.trim()) ed.title.value = p.name;
    editing.draft.color = p.color;
    editing.draft.site = p.site;
    markSwatch(ed.colors, p.color);
    feedStatus('');
    renderPreview();
  },
}, p.name)));

function syncEditor() {
  const d = editing.draft;
  setSeg(ed.type, d.type);
  setSeg(ed.size, d.size);
  setSeg(ed.feedStyle, d.style || 'top');
  ed.urlField.hidden = d.type !== 'link' && d.type !== 'feed';
  ed.iconField.hidden = d.type !== 'link';
  ed.urlLabel.textContent = d.type === 'feed' ? 'Site or feed address' : 'Web address';
  ed.url.placeholder = d.type === 'feed' ? 'bbc.com, or a feed’s address' : 'youtube.com';
  ed.feedPresets.hidden = d.type !== 'feed' || !!editing.id;
  ed.feedStyleField.hidden = d.type !== 'feed';
  ed.whenField.hidden = d.type !== 'note';
  setSeg(ed.feedStyle, d.style || 'top');
  setSeg(ed.iconMode, d.icon.mode);
  ed.imageRow.hidden = d.icon.mode !== 'image';
  markSwatch(ed.colors, d.color);
  if (/^#[0-9a-f]{6}$/i.test(d.color)) ed.colorCustom.value = d.color;
  renderPreview();
}

function renderPreview() {
  if (!editing) return; // the editor closed before a delayed preview update ran
  const d = editing.draft;
  const url = normalizeUrl(ed.url.value);
  const shown = {
    ...d,
    url: url || 'https://example.com',
    title: ed.title.value.trim() || (d.type === 'folder' ? 'Folder' : d.type === 'game' ? Games.LIST[d.game].title : d.type === 'feed' ? (url ? prettyName(url) : 'News') : url ? prettyName(url) : 'New tile'),
  };
  ed.preview.replaceChildren(tileEl(shown, { preview: true }));
}
const renderPreviewSoon = debounce(renderPreview, 250);

function closeEditor() {
  closeOverlay(ed.overlay);
  editing = null;
}

ed.colorCustom = buildSwatches(ed.colors, PALETTE, c => { editing.draft.color = c; markSwatch(ed.colors, c); renderPreview(); });
onSeg(ed.type, v => {
  editing.draft.type = v;
  ed.heading.textContent = v === 'folder' ? 'New folder' : v === 'feed' ? 'Add a news feed' : 'Add a tile';
  if (v === 'feed' && editing.draft.size === 'medium') { editing.draft.size = 'large'; setSeg(ed.size, 'large'); }
  if (v === 'feed' && !editing.draft.style) editing.draft.style = 'list';
  if (!editing.draft.icon) editing.draft.icon = { mode: 'favicon' };
  feedStatus('');
  syncEditor();
  (v === 'folder' ? ed.title : ed.url).focus();
});
onSeg(ed.size, v => { editing.draft.size = v; renderPreview(); });
onSeg(ed.feedStyle, v => { editing.draft.style = v; renderPreview(); });
onSeg(ed.iconMode, v => { editing.draft.icon.mode = v; syncEditor(); });
ed.title.addEventListener('input', renderPreview);
ed.url.addEventListener('input', () => { ed.url.classList.remove('invalid'); if (editing) delete editing.draft.site; feedStatus(''); renderPreviewSoon(); });
ed.imageUrl.addEventListener('input', () => {
  const d = editing.draft;
  d.icon.src = normalizeUrl(ed.imageUrl.value);
  d.icon.mode = 'image';
  renderPreviewSoon();
});
ed.imageFill.addEventListener('change', () => { editing.draft.icon.fill = ed.imageFill.checked; renderPreview(); });
ed.imageUpload.addEventListener('click', async () => {
  const file = await pickFile(ed.imageFile);
  if (!file || !editing) return;
  try {
    editing.draft.icon.src = await readImage(file, 320);
    editing.draft.icon.mode = 'image';
    ed.imageUrl.value = '';
    ed.imageUrl.placeholder = 'Using your uploaded picture';
    syncEditor();
  } catch (err) { toast(err.message); }
});
ed.cancel.addEventListener('click', closeEditor);
ed.overlay.addEventListener('click', e => { if (e.target === ed.overlay) closeEditor(); });

ed.form.addEventListener('submit', e => {
  e.preventDefault();
  const d = editing.draft;
  d.title = ed.title.value.trim();
  if (d.type === 'feed') { saveFeedFromEditor(); return; }
  if (d.type === 'note') {
    const w = readWhenBox();
    const was = d.when;
    if (w) {
      d.when = w;
      // a new or moved time starts fresh: not done, not reminded yet
      const moved = !was || was.at !== w.at || was.allDay !== w.allDay;
      if (moved) { delete d.done; delete d.reminded; delete d.remindAt; delete d.alarmSnooze; delete d.alarmFired; }
      const al = ed.alarm.value;
      if (al === '') delete d.alarm;
      else if (d.alarm !== Number(al)) { d.alarm = Number(al); delete d.alarmSnooze; delete d.alarmFired; }
      const freq = ed.repeat.value;
      if (!freq) delete d.repeat;
      else if (!d.repeat || d.repeat.freq !== freq || moved) {
        // a repeat picked here: every day/week/month/year from this time (weekly keeps the weekday)
        d.repeat = { freq, interval: 1, from: w.at };
      }
    } else { delete d.when; delete d.done; delete d.reminded; delete d.remindAt; delete d.repeat; delete d.alarm; delete d.alarmSnooze; delete d.alarmFired; }
  }
  if (d.type === 'link') {
    d.url = normalizeUrl(ed.url.value);
    if (!d.url || (!hostOf(d.url) && !SPECIAL_SCHEME.test(d.url))) {
      ed.url.classList.add('invalid');
      ed.url.focus();
      toast('Enter a web address, like youtube.com');
      return;
    }
    d.title = d.title || prettyName(d.url);
    if (d.icon.mode === 'image' && !d.icon.src) d.icon.mode = 'favicon';
    if (d.icon.mode !== 'image') { delete d.icon.src; delete d.icon.fill; }
    delete d.children;
    delete d.live;
  } else if (d.type === 'game') {
    d.title = d.title || Games.LIST[d.game].title;
    delete d.url;
    delete d.icon;
    delete d.children;
  } else {
    d.title = d.title || 'Folder';
    delete d.url;
    delete d.icon;
  }

  const { id: editId, parentId } = editing;
  const original = editId && findTile(editId);
  if (d.icon && original && hostOf(original.tile.url) !== hostOf(d.url)) delete d.icon.siteIcon;
  saveEditedTile(d, editId, parentId);
});

// A news feed: get Chrome's OK for the site (straight from the click), find its feed, then save the tile
function saveFeedFromEditor() {
  const state = editing;
  const d = state.draft;
  const url = normalizeUrl(ed.url.value);
  if (!hostOf(url)) {
    ed.url.classList.add('invalid');
    ed.url.focus();
    toast('Enter a site or feed address, like bbc.com');
    return;
  }
  const original = state.id && findTile(state.id);
  const finish = feed => {
    if (editing !== state) return;
    d.url = feed.feed;
    d.site = d.site || feed.site || '';
    d.title = d.title || feed.title || prettyName(url);
    delete d.icon;
    delete d.children;
    feedStatus('');
    ed.save.disabled = false;
    saveEditedTile(d, state.id, state.parentId);
    updateFeedTiles(d.url);
  };
  // editing an existing feed tile without changing its address: nothing to look up
  if (original && original.tile.url === url) { finish({ feed: url, site: original.tile.site }); return; }
  const lookUp = async () => {
    feedStatus('Looking for the news feed…');
    ed.save.disabled = true;
    try {
      const feed = await Feeds.discover(url);
      await Feeds.remember(feed.feed, feed);
      finish(feed);
    } catch (err) {
      if (editing !== state) return;
      ed.save.disabled = false;
      if (err.needs) {
        feedStatus(err.message, {
          label: `Allow ${hostOf(err.needs)}`,
          run: () => chrome.permissions.request({ origins: Feeds.originsFor(err.needs) }).then(ok => (ok ? lookUp() : feedStatus('Chrome needs your OK to read that feed.')), () => {}),
        });
      } else feedStatus(err.message || 'Couldn’t read that feed.');
    }
  };
  if (!hasChrome || !chrome.permissions) { lookUp(); return; }
  chrome.permissions.request({ origins: Feeds.originsFor(url) }).then(ok => {
    if (ok) lookUp();
    else feedStatus('Chrome needs your OK for this tile to read the site.');
  }, () => feedStatus('Chrome needs your OK for this tile to read the site.'));
}

function saveEditedTile(d, editId, parentId) {
  let newFolderId = null;
  if (editId) {
    const f = findTile(editId);
    if (f) {
      d.id = editId;
      f.list[f.list.indexOf(f.tile)] = d;
      const sp = d.size !== f.tile.size && (f.parent ? folderSpots : lastSpots).get(d.id);
      if (sp) { closeEditor(); placeTileAt(d.id, { g: sp.group, c: sp.col, r: sp.row }); return; }
    }
  } else {
    d.id = uid();
    const parent = findFolder(parentId);
    (parent ? parent.children : tiles).push(d);
    if (d.type === 'folder') newFolderId = d.id;
  }
  closeEditor();
  commit();
  if (newFolderId) openFolder(newFolderId);
  else if (!openFolderId) requestAnimationFrame(() => {
    const el = grid.querySelector(`[data-id="${CSS.escape(d.id)}"]`);
    if (el) el.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
  });
}

// ---------------------------------------------------------------- clock & weather
const timeEl = $('#time');
const dateEl = $('#date');
let lastMinute = -1;
const clockWidget = $('#clock-widget');
const LOCAL_TZ = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { return ''; } })();
// Your own time first, then the extra clocks (one that matches your own time zone is skipped)
const clockList = () => [{ tz: '', name: '' }, ...settings.clocks.filter(c => c.tz !== LOCAL_TZ)];
let clockIndex = 0;
const TZ_ABBR = { 'Asia/Kolkata': 'IST', 'Asia/Calcutta': 'IST' };
function tzAbbr(tz, date = new Date()) {
  if (TZ_ABBR[tz]) return TZ_ABBR[tz];
  try { return new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'short' }).formatToParts(date).find(p => p.type === 'timeZoneName').value; } catch { return ''; }
}

// "+13½ h", "−3 h" or "same time": how far another time zone is from yours right now
function tzOffsetMin(tz, date) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' })
    .formatToParts(date).filter(x => x.type !== 'literal').map(x => [x.type, +x.value]));
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute);
  return Math.round((asUtc - Math.floor(date.getTime() / 60e3) * 60e3) / 60e3);
}
function tzDiff(tz, date) {
  const d = tzOffsetMin(tz, date) + date.getTimezoneOffset();
  if (!d) return I18N.t('same time');
  const hrs = Math.floor(Math.abs(d) / 60);
  const min = Math.abs(d) % 60;
  const frac = { 0: '', 15: '¼', 30: '½', 45: '¾' }[min] ?? `:${String(min).padStart(2, '0')}`;
  const num = `${hrs || (frac ? '' : '0')}${frac}`;
  if (I18N.lang() === 'fa') return `${d > 0 ? '+' : '−'}${num.replace(/\d/g, x => '۰۱۲۳۴۵۶۷۸۹'[x])} ساعت`;
  return `${d > 0 ? '+' : '−'}${num} h`;
}

function tickClock(force = false) {
  const now = new Date();
  if (!force && now.getMinutes() === lastMinute) return;
  lastMinute = now.getMinutes();
  const list = clockList();
  if (clockIndex >= list.length) clockIndex = 0;
  const c = list[clockIndex];
  const zone = c.tz ? { timeZone: c.tz } : {};
  const parts = new Intl.DateTimeFormat(I18N.locale(), {
    hour: settings.clock24 ? '2-digit' : 'numeric',
    minute: '2-digit',
    hourCycle: settings.clock24 ? 'h23' : 'h12',
    ...zone,
  }).formatToParts(now);
  const time = parts.filter(p => p.type !== 'dayPeriod').map(p => p.value).join('').trim();
  const period = (parts.find(p => p.type === 'dayPeriod') || {}).value || '';
  timeEl.replaceChildren(time, period ? h('span', { class: 'ampm' }, period) : '');
  dateEl.textContent = now.toLocaleDateString(I18N.locale(), { weekday: 'long', month: 'long', day: 'numeric', ...zone });
  // Another city: a small tag floats above the time (it takes no room, so the bottom bar keeps its size)
  const tag = $('#clock-tag');
  if (c.tz) {
    const abbr = tzAbbr(c.tz, now);
    tag.replaceChildren(
      h('span', { class: 'clock-tag-name' }, I18N.t(c.name)),
      abbr && abbr !== c.name ? h('span', { class: 'clock-tag-abbr' }, abbr) : '',
      h('span', { class: 'clock-tag-diff' }, tzDiff(c.tz, now)));
  } else tag.replaceChildren();
  tag.hidden = !c.tz;
  clockWidget.classList.toggle('remote', !!c.tz);
  clockWidget.title = list.length > 1 ? 'Scroll to see your other clocks' : '';
  cycleDots($('#clock-dots'), list.length, clockIndex, i => { clockIndex = i; tickClock(true); });
}

// ---- switching clocks and weather places with the mouse wheel (or arrow keys when focused)
function cycleDots(el, n, index, pick) {
  el.hidden = n < 2;
  if (n < 2) { el.replaceChildren(); return; }
  el.replaceChildren(...Array.from({ length: n }, (_, i) => h('span', { class: 'cycle-dot' + (i === index ? ' on' : ''), onclick: e => { e.stopPropagation(); pick(i); } })));
}
function onCycle(el, count, step) {
  let acc = 0;
  let lock = 0;
  el.addEventListener('wheel', e => {
    if (count() < 2) return;
    e.preventDefault();
    if (performance.now() < lock) return;
    const d = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 30 : e.deltaMode === 2 ? 300 : 1);
    acc += d;
    if (Math.abs(acc) < 40) return; // trackpads send many small steps; one notch of a wheel is about 100
    step(acc > 0 ? 1 : -1);
    acc = 0;
    lock = performance.now() + 220;
  }, { passive: false });
  el.addEventListener('keydown', e => {
    if (count() < 2) return;
    const dir = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (dir) { e.preventDefault(); step(dir); }
  });
}
function slideIn(el, dir) {
  el.classList.remove('slide-up', 'slide-down');
  void el.offsetWidth;
  el.classList.add(dir > 0 ? 'slide-up' : 'slide-down');
}
onCycle(clockWidget, () => clockList().length, dir => {
  const n = clockList().length;
  clockIndex = (clockIndex + dir + n) % n;
  tickClock(true);
  slideIn(clockWidget, dir);
});

let weatherTimer = null;
// Your main location first, then the extra weather places
const placeList = () => [null, ...settings.places];
let placeIndex = 0;
let weatherRun = 0;
async function refreshWeather(force = false) {
  clearTimeout(weatherTimer);
  if (!settings.showWeather || settings.widgetPos === 'hidden') return;
  const places = placeList();
  if (placeIndex >= places.length) placeIndex = 0;
  const run = ++weatherRun;
  weatherWidget.classList.add('loading');
  cycleDots($('#weather-dots'), places.length, placeIndex, i => { placeIndex = i; refreshWeather(); });
  weatherWidget.title = places.length > 1 ? 'Scroll to see your other weather places' : 'Weather';
  try {
    const w = await Weather.get(settings, { force, place: places[placeIndex] });
    if (run !== weatherRun) return; // the person already scrolled on to another place
    const d = Weather.describe(w.code, w.isDay);
    $('#w-icon').innerHTML = Weather.icon(d.icon);
    $('#w-temp').textContent = `${w.temp}°`;
    $('#w-desc').textContent = d.text;
    $('#w-range').textContent = `High ${w.hi}°, low ${w.lo}°`;
    $('#w-place').textContent = w.place || '';
    weatherWidget.dataset.place = w.place || '';
    if (places.length < 2) weatherWidget.title = w.place ? `Weather for ${w.place}` : 'Weather';
  } catch (err) {
    if (run !== weatherRun) return;
    console.info('Weather unavailable:', err && err.message);
    $('#w-icon').innerHTML = Weather.icon('cloud');
    $('#w-temp').textContent = '--°';
    $('#w-desc').textContent = 'Weather unavailable';
    $('#w-range').textContent = (err && err.message) || '';
    $('#w-place').textContent = 'Select to try again';
    weatherWidget.title = 'Try again';
    weatherWidget.dataset.place = '';
  } finally {
    if (run === weatherRun) {
      weatherWidget.classList.remove('loading');
      weatherTimer = setTimeout(() => refreshWeather(), 30 * 60 * 1000);
    }
  }
}
onCycle(weatherWidget, () => placeList().length, dir => {
  const n = placeList().length;
  placeIndex = (placeIndex + dir + n) % n;
  refreshWeather().then(() => slideIn(weatherWidget, dir));
});

weatherWidget.addEventListener('click', () => {
  const place = weatherWidget.dataset.place;
  if (place) webSearch(`weather ${place}`);
  else if ($('#w-desc').textContent === 'Weather unavailable') refreshWeather(true);
  else openSettings();
});

// ---------------------------------------------------------------- settings
const set = {
  name: $('#set-name'), title: $('#set-title'), bgSwatches: $('#set-bg-swatches'), bgUpload: $('#set-bg-upload'),
  bgFile: $('#set-bg-file'), bgClear: $('#set-bg-clear'), bgUrl: $('#set-bg-url'), dim: $('#set-dim'), dimVal: $('#set-dim-val'),
  scale: $('#set-scale'), anim: $('#set-anim'), flip: $('#set-flip'), parallax: $('#set-parallax'), font: $('#set-font'), pos: $('#set-pos'), clock: $('#set-clock'), weather: $('#set-weather'),
  units: $('#set-units'), news: $('#set-news'), newsTopic: $('#set-news-topic'), newsFeed: $('#set-news-feed'),
  stocks: $('#set-stocks'), stockSymbols: $('#set-stock-symbols'), locCurrent: $('#set-loc-current'), locAuto: $('#set-loc-auto'), city: $('#set-city'),
  cityResults: $('#set-city-results'), exportBtn: $('#set-export'), importBtn: $('#set-import'),
  importFile: $('#set-import-file'), reset: $('#set-reset'), bgCustom: null,
};

let shownGroupNames = '{}';
function applySettings() {
  const s = settings;
  // group names changed (here, in another tab or from a backup): redraw the headings
  const names = JSON.stringify(s.groupNames || {});
  if (names !== shownGroupNames) { shownGroupNames = names; if (typeof grid !== 'undefined' && grid.childElementCount) renderGrid(); }
  document.documentElement.style.setProperty('--bg', s.bg.color);
  $('#bg').style.backgroundImage = s.bg.image ? `url("${s.bg.image.replace(/["\\]/g, '\\$&')}")` : 'none';
  const credit = $('#bg-credit');
  const cr = s.bg.image && s.bg.credit;
  credit.hidden = !cr;
  if (cr) {
    credit.textContent = [cr.title, cr.author && `by ${cr.author}`, cr.license].filter(Boolean).join(' · ');
    credit.href = cr.page || 'https://commons.wikimedia.org/';
    credit.title = 'See this picture on Wikimedia Commons';
  }
  $('#bg-dim').style.opacity = s.bg.image ? s.bg.dim / 100 : 0;
  $('#start-title').hidden = !s.showTitle;
  $('#user').hidden = !s.userName.trim();
  $('#user-name').textContent = s.userName.trim();
  $('#avatar').textContent = s.userName.trim().charAt(0).toUpperCase();
  infoBar.dataset.pos = s.widgetPos;
  infoBar.hidden = s.widgetPos === 'hidden';
  weatherWidget.hidden = !s.showWeather;
  renderWidgets();
  document.body.classList.toggle('no-anim', !s.animations);
  applyFont(s.font);
  layoutGrid();
  updateParallax();
  tickClock(true);
}

// Nunito is loaded from Google Fonts only when the Rounded font is chosen; offline it falls back to the system font
function applyFont(font) {
  const rounded = font !== 'metro';
  document.documentElement.classList.toggle('font-rounded', rounded);
  if (rounded && !document.getElementById('font-nunito')) {
    document.head.append(
      h('link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }),
      h('link', { id: 'font-nunito', rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Nunito:wght@300;400;600;700&display=swap' }));
    // grid rows and entrance positions depend on text metrics, so re-measure once the font arrives
    document.fonts.ready.then(() => layoutGrid());
  }
}

function syncSettingsUI() {
  renderPlaceSettings();
  $('#set-upcoming').checked = settings.showUpcoming;
  $('#set-closed').checked = !!settings.showClosed;
  $('#set-alarm-sound').checked = settings.alarmSound !== false;
  setSeg($('#set-past'), settings.pastEvents || 'move');
  setSeg($('#set-upcoming-count'), String(settings.upcomingCount));
  $('#set-lang').value = settings.lang;
  const s = settings;
  set.name.value = s.userName;
  set.title.checked = s.showTitle;
  markSwatch(set.bgSwatches, s.bg.image ? '' : s.bg.color);
  if (/^#[0-9a-f]{6}$/i.test(s.bg.color)) set.bgCustom.value = s.bg.color;
  set.bgUrl.value = s.bg.image.startsWith('data:') ? '' : s.bg.image;
  set.bgUrl.placeholder = s.bg.image.startsWith('data:') ? 'Using your uploaded picture' : 'https://…/wallpaper.jpg';
  set.bgClear.hidden = !s.bg.image;
  set.dim.value = s.bg.dim;
  set.dimVal.textContent = s.bg.dim + '%';
  setSeg(set.scale, s.tileScale);
  set.anim.checked = s.animations;
  set.flip.checked = s.flipOpen;
  set.parallax.checked = s.parallax;
  try { $('#set-version').textContent = `Metro Start ${chrome.runtime.getManifest().version}`; } catch { $('#set-version').textContent = 'Metro Start (preview)'; }
  setSeg(set.font, s.font);
  setSeg(set.pos, s.widgetPos);
  setSeg(set.clock, s.clock24 ? '24' : '12');
  set.weather.checked = s.showWeather;
  setSeg(set.units, s.units);
  set.news.checked = s.showNews;
  set.newsTopic.value = s.newsTopic;
  set.newsFeed.hidden = s.newsTopic !== 'custom';
  if (document.activeElement !== set.newsFeed) set.newsFeed.value = s.newsFeed;
  set.stocks.checked = s.showStocks;
  if (document.activeElement !== set.stockSymbols) set.stockSymbols.value = s.stocks.join(', ');
  set.locCurrent.textContent = s.location.mode === 'manual' && s.location.name
    ? `Showing weather for ${s.location.name}.`
    : 'Showing weather for your current location.';
}

function updateSetting(mutator, { weather = false } = {}) {
  mutator(settings);
  applySettings();
  syncSettingsUI();
  saveSettings();
  if (weather) refreshWeather(true);
}

function openSettings() {
  hideMenu();
  syncSettingsUI();
  settingsScrim.hidden = false;
  settingsPanel.classList.add('open');
  setTimeout(() => $('#set-close').focus(), 60);
}
function closeSettings() {
  settingsPanel.classList.remove('open');
  settingsScrim.hidden = true;
}

set.bgCustom = buildSwatches(set.bgSwatches, BACKGROUNDS, c => updateSetting(s => { s.bg.color = c; s.bg.image = ''; s.bg.credit = null; }));
set.name.addEventListener('input', () => { settings.userName = set.name.value; applySettings(); saveSettingsSoon(); });
set.title.addEventListener('change', () => updateSetting(s => { s.showTitle = set.title.checked; }));
set.bgUpload.addEventListener('click', async () => {
  const file = await pickFile(set.bgFile);
  if (!file) return;
  try {
    const data = await readImage(file, 2560, 'image/jpeg', 0.86);
    updateSetting(s => { s.bg.image = data; s.bg.credit = null; });
  } catch (err) { toast(err.message); }
});
set.bgClear.addEventListener('click', () => updateSetting(s => { s.bg.image = ''; s.bg.credit = null; }));
set.bgUrl.addEventListener('change', () => {
  const v = set.bgUrl.value.trim();
  if (v) updateSetting(s => { s.bg.image = normalizeUrl(v); s.bg.credit = null; });
});
set.dim.addEventListener('input', () => {
  settings.bg.dim = Number(set.dim.value);
  set.dimVal.textContent = settings.bg.dim + '%';
  applySettings();
  saveSettingsSoon();
});
onSeg(set.scale, v => updateSetting(s => { s.tileScale = v; }));
onSeg(set.font, v => updateSetting(s => { s.font = v; }));
set.anim.addEventListener('change', () => updateSetting(s => { s.animations = set.anim.checked; }));
set.flip.addEventListener('change', () => updateSetting(s => { s.flipOpen = set.flip.checked; }));
set.parallax.addEventListener('change', () => updateSetting(s => { s.parallax = set.parallax.checked; }));
onSeg(set.pos, v => { updateSetting(s => { s.widgetPos = v; }, { weather: v !== 'hidden' }); refreshWidgets(); });
onSeg(set.clock, v => updateSetting(s => { s.clock24 = v === '24'; }));
set.weather.addEventListener('change', () => updateSetting(s => { s.showWeather = set.weather.checked; }, { weather: set.weather.checked }));
onSeg(set.units, v => updateSetting(s => { s.units = v; }, { weather: true }));
set.locAuto.addEventListener('click', () => updateSetting(s => { s.location = { mode: 'auto' }; }, { weather: true }));

const searchCities = debounce(async q => {
  if (q.length < 2) { set.cityResults.replaceChildren(); return; }
  try {
    const results = await Weather.searchCity(q);
    if (set.city.value.trim() !== q) return;
    set.cityResults.replaceChildren(...(results.length ? results.map(r => h('li', {},
      h('button', {
        type: 'button',
        onclick: () => {
          set.city.value = '';
          set.cityResults.replaceChildren();
          updateSetting(s => { s.location = { mode: 'manual', name: r.name, lat: r.lat, lon: r.lon }; }, { weather: true });
        },
      }, r.name, h('small', {}, r.region)))) : [h('li', { class: 'muted' }, 'No cities found with that name.')]));
  } catch {
    set.cityResults.replaceChildren(h('li', { class: 'muted' }, 'City search needs an internet connection.'));
  }
}, 350);
set.city.addEventListener('input', () => searchCities(set.city.value.trim()));

$('#set-alarm-sound').addEventListener('change', e => { updateSetting(s => { s.alarmSound = e.target.checked; }); if (e.target.checked) chime(); });
onSeg($('#set-past'), v => { updateSetting(s => { s.pastEvents = v; }); tidyPastEvents(); });
$('#set-closed').addEventListener('change', async e => {
  const on = e.target.checked;
  if (on && !(await askForSessions())) { e.target.checked = false; return; }
  updateSetting(s => { s.showClosed = on; });
  renderClosed();
});
$('#set-upcoming').addEventListener('change', e => { updateSetting(s => { s.showUpcoming = e.target.checked; }); renderUpcoming(); });
onSeg($('#set-upcoming-count'), v => { updateSetting(s => { s.upcomingCount = +v; }); renderUpcoming(); });

// ---- language: changing it reloads the page so everything is redrawn in the new language and direction
$('#set-lang').addEventListener('change', async e => {
  settings.lang = e.target.value;
  await saveSettings();
  setTimeout(() => location.reload(), 150); // a moment for the save to land
});

// ---- sync across computers
const syncUI = { toggle: $('#set-sync'), status: $('#sync-status'), choice: $('#sync-choice'), text: $('#sync-choice-text') };
let syncOnNow = false;
Store.get('syncOn', false).then(v => { syncOnNow = !!v; syncUI.toggle.checked = syncOnNow; });
const kb = n => `${Math.max(1, Math.round(n / 1024))} KB`;
function renderSyncStatus(st = Sync.status()) {
  const t = syncUI.status;
  syncUI.toggle.disabled = st.state === 'unavailable';
  if (st.state === 'unavailable') t.textContent = 'Sync works when Metro Start is installed in Chrome.';
  else if (!syncOnNow || st.state === 'off') t.textContent = 'Your tiles, folders, notes and settings follow you to every computer where you’re signed in to Chrome. Pictures you upload stay on this computer.';
  else if (st.state === 'saving') t.textContent = 'Syncing…';
  else if (st.state === 'full') t.textContent = `Your Start screen is too big to sync: ${kb(st.size)} of 100 KB. Remove some tiles, or turn sync off.`;
  else if (st.state === 'error') t.textContent = 'Couldn’t sync just now. It will try again shortly.';
  else t.textContent = st.at ? `Synced ${Date.now() - st.at < 60e3 ? 'just now' : Feeds.ago(st.at) + ' ago'}${st.size ? ` · using ${kb(st.size)} of 100 KB` : ''}.` : 'Sync is on.';
}
async function turnSyncOn(choice) {
  syncUI.choice.hidden = true;
  syncOnNow = true;
  syncUI.toggle.checked = true;
  await Store.set('syncOn', true);
  await Sync.enable(choice);
  renderSyncStatus();
}
syncUI.toggle.addEventListener('change', async () => {
  if (!syncUI.toggle.checked) {
    syncOnNow = false;
    syncUI.choice.hidden = true;
    await Store.set('syncOn', false);
    Sync.disable();
    renderSyncStatus();
    return;
  }
  // another computer saved a copy already: ask which Start screen both should use
  const other = await Sync.peek();
  if (!other) { turnSyncOn('mine'); return; }
  syncUI.text.textContent = `Another computer already synced its Start screen (${new Date(other.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}). Which one should your computers use?`;
  syncUI.choice.hidden = false;
});
$('#sync-theirs').addEventListener('click', () => turnSyncOn('theirs'));
$('#sync-mine').addEventListener('click', () => turnSyncOn('mine'));
$('#sync-cancel').addEventListener('click', () => { syncUI.choice.hidden = true; syncUI.toggle.checked = false; });
setInterval(() => { if (!document.hidden && syncOnNow) renderSyncStatus(); }, 60e3);

// ---- more clocks and weather places
const CLOCK_PRESETS = DEFAULT_SETTINGS.clocks;
function placeRow(label, note, { up, remove }) {
  return h('li', {},
    h('span', { class: 'place-name' }, label, note ? h('small', {}, note) : null),
    up ? h('button', { type: 'button', class: 'place-btn', title: 'Move up', 'aria-label': `Move ${label} up`, onclick: up }, '↑') : null,
    h('button', { type: 'button', class: 'place-btn', title: 'Remove', 'aria-label': `Remove ${label}`, onclick: remove }, '×'));
}
function moveUp(list, i) { if (i > 0) [list[i - 1], list[i]] = [list[i], list[i - 1]]; }
function renderPlaceSettings() {
  const clocks = settings.clocks;
  $('#set-clock-list').replaceChildren(...clocks.map((c, i) => placeRow(I18N.t(c.name),
    c.tz === LOCAL_TZ ? I18N.t('your time zone, so it’s skipped') : tzAbbr(c.tz) !== c.name ? tzAbbr(c.tz) : '', {
      up: i ? () => updateSetting(s => moveUp(s.clocks, i)) : null,
      remove: () => updateSetting(s => { s.clocks.splice(i, 1); }),
    })));
  const missing = CLOCK_PRESETS.filter(p => !clocks.some(c => c.tz === p.tz));
  $('#set-clock-presets').replaceChildren(...(clocks.length < MAX_CLOCKS ? missing : []).map(p => h('button', {
    type: 'button', class: 'chip', onclick: () => updateSetting(s => { s.clocks.push({ ...p }); }),
  }, `+ ${I18N.t(p.name)}`)));
  $('#set-clock-city').hidden = clocks.length >= MAX_CLOCKS;
  const places = settings.places;
  $('#set-place-list').replaceChildren(...places.map((p, i) => placeRow(p.name, '', {
    up: i ? () => updateSetting(s => moveUp(s.places, i)) : null,
    remove: () => updateSetting(s => { s.places.splice(i, 1); }, { weather: true }),
  })));
  $('#set-place-city').hidden = places.length >= MAX_PLACES;
}
// City search for adding a clock (needs the city's time zone) or a weather place
function citySearch(input, results, pick) {
  const run = debounce(async q => {
    if (q.length < 2) { results.replaceChildren(); return; }
    try {
      const found = await Weather.searchCity(q);
      if (input.value.trim() !== q) return;
      results.replaceChildren(...(found.length ? found.map(r => h('li', {}, h('button', {
        type: 'button',
        onclick: () => { input.value = ''; results.replaceChildren(); pick(r); },
      }, r.name, h('small', {}, r.region)))) : [h('li', { class: 'muted' }, 'No cities found with that name.')]));
    } catch {
      results.replaceChildren(h('li', { class: 'muted' }, 'City search needs an internet connection.'));
    }
  }, 350);
  input.addEventListener('input', () => run(input.value.trim()));
}
citySearch($('#set-clock-city'), $('#set-clock-results'), r => {
  if (!validTz(r.tz)) { toast('Couldn’t find the time zone for that city.'); return; }
  if (settings.clocks.some(c => c.tz === r.tz && c.name === r.name)) return;
  updateSetting(s => { s.clocks.push({ tz: r.tz, name: r.name }); });
});
citySearch($('#set-place-city'), $('#set-place-results'), r => {
  updateSetting(s => { s.places.push({ name: r.name, lat: r.lat, lon: r.lon }); }, { weather: true });
});

set.exportBtn.addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app: 'metro-start', version: 1, tiles, settings, games: gameData }, null, 2)], { type: 'application/json' });
  const a = h('a', { href: URL.createObjectURL(blob), download: `metro-start-backup-${new Date().toISOString().slice(0, 10)}.json` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});
set.importBtn.addEventListener('click', async () => {
  const file = await pickFile(set.importFile);
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!Array.isArray(data.tiles)) throw new Error('missing tiles');
    tiles = sanitizeTiles(data.tiles);
    if (data.settings) settings = mergeSettings(data.settings);
    if (data.games && typeof data.games === 'object') {
      gameData = { saves: data.games.saves || {}, stats: data.games.stats || {} };
      flushGameData();
    }
    await Promise.all([saveTiles(), saveSettings()]);
    applySettings();
    syncSettingsUI();
    renderGrid({ animate: true });
    refreshWeather(true);
    toast(`Imported ${tiles.length} tiles`);
  } catch {
    toast('That file isn’t a Metro Start backup.');
  }
});
set.reset.addEventListener('click', async () => {
  if (!confirm('Reset all tiles, folders and settings to the defaults?')) return;
  tiles = defaultTiles();
  settings = structuredClone(DEFAULT_SETTINGS);
  await Promise.all([saveTiles(), saveSettings()]);
  applySettings();
  syncSettingsUI();
  renderGrid({ animate: true });
  refreshWeather(true);
  refreshWidgets(true);
});
$('#set-close').addEventListener('click', closeSettings);
$('#set-bookmarks').addEventListener('click', openBookmarkImport);
$('#set-restore-games').addEventListener('click', () => { closeSettings(); restoreGames(); });
settingsScrim.addEventListener('click', closeSettings);


// ---------------------------------------------------------------- bookmark import
const bm = {
  overlay: $('#bm-overlay'), tree: $('#bm-tree'), size: $('#bm-size'), keepFolders: $('#bm-folders'),
  skipDupes: $('#bm-dupes'), icons: $('#bm-icons'), replace: $('#bm-replace'), keepGames: $('#bm-keep-games'), widen: $('#bm-widen'), go: $('#bm-import'), cancel: $('#bm-cancel'), all: $('#bm-all'), none: $('#bm-none'),
};
let bmState = null; // { roots, selected: Set<id>, open: Set<id>, size }

const IMPORTABLE = /^(https?|ftp|file|chrome):/i;
const CHEVRON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 3l5 5-5 5"/></svg>';
const FOLDER_ICON = '<svg class="bm-ficon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 6h7l2 2h9v11H3z"/></svg>';

function urlKey(u) {
  try {
    const x = new URL(normalizeUrl(u));
    return (x.hostname.replace(/^www\./, '') + x.pathname.replace(/\/+$/, '') + x.search).toLowerCase();
  } catch { return String(u).toLowerCase(); }
}
function colorFor(str) {
  let hsh = 0;
  for (const ch of String(str)) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[hsh % (PALETTE.length - 1)]; // skip the near-black last swatch
}
function bmLeaves(node) {
  if (node.url) return IMPORTABLE.test(node.url) ? [node] : [];
  return (node.children || []).flatMap(bmLeaves);
}

async function openBookmarkImport() {
  hideMenu();
  closeSettings();
  if (!hasChrome || !chrome.permissions) {
    toast('Bookmark import works once Metro Start is installed as an extension.');
    return;
  }
  // must be called straight from the click so Chrome can show its permission prompt
  let granted = false;
  try { granted = await chrome.permissions.request({ permissions: ['bookmarks'] }); } catch { granted = false; }
  if (!granted || !chrome.bookmarks) {
    toast('Allow Metro Start to read your bookmarks to import them.');
    return;
  }
  const [root] = await chrome.bookmarks.getTree();
  const roots = (root.children || []).filter(r => bmLeaves(r).length);
  const bar = roots.find(r => r.id === '1') || roots[0];
  bmState = { roots, selected: new Set(), open: new Set(), size: 'medium' };
  if (bar) {
    bmState.open.add(bar.id);
    for (const l of bmLeaves(bar)) bmState.selected.add(l.id);
  }
  setSeg(bm.size, bmState.size);
  bm.replace.checked = false; // never carried over from a previous import
  bm.keepGames.checked = true;
  renderBmTree();
  openOverlay(bm.overlay);
  setTimeout(() => bm.go.focus(), 60);
}
function closeBookmarkImport() {
  closeOverlay(bm.overlay);
  bmState = null;
}

function renderBmTree() {
  const top = bm.tree.scrollTop;
  const nodes = bmState.roots.map(n => bmNode(n)).filter(Boolean);
  bm.tree.replaceChildren(...(nodes.length ? nodes : [h('li', { class: 'bm-empty' }, 'Chrome has no bookmarks to import.')]));
  bm.tree.scrollTop = top;
  const n = bmState.selected.size;
  bm.go.disabled = n === 0;
  const replace = bm.replace.checked;
  const keep = bm.keepGames.checked;
  bm.go.textContent = n === 0 ? 'Add tiles' : replace ? `Erase Start${keep ? ' (except games)' : ''} and add ${n} tile${n === 1 ? '' : 's'}` : `Add ${n} tile${n === 1 ? '' : 's'}`;
  bm.keepGames.disabled = !replace;
  bm.go.classList.toggle('danger-fill', replace);
  bm.skipDupes.disabled = replace;
}

function bmNode(n) {
  const sel = bmState.selected;
  if (n.url) {
    if (!IMPORTABLE.test(n.url)) return null;
    const cb = h('input', { type: 'checkbox' });
    cb.checked = sel.has(n.id);
    cb.addEventListener('change', () => { cb.checked ? sel.add(n.id) : sel.delete(n.id); renderBmTree(); });
    return h('li', { class: 'bm-link' }, h('label', { title: n.url },
      cb,
      h('img', { class: 'bm-fav', src: faviconSrc(n.url), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: e => { e.target.style.visibility = 'hidden'; } }),
      h('span', { class: 'bm-title' }, (n.title || '').trim() || prettyName(n.url)),
      h('span', { class: 'bm-meta' }, hostOf(n.url))));
  }
  const leaves = bmLeaves(n);
  if (!leaves.length) return null;
  const picked = leaves.filter(l => sel.has(l.id)).length;
  const open = bmState.open.has(n.id);
  const cb = h('input', { type: 'checkbox', 'aria-label': `Select everything in ${n.title || 'folder'}` });
  cb.checked = picked === leaves.length;
  cb.indeterminate = picked > 0 && picked < leaves.length;
  cb.addEventListener('change', () => {
    for (const l of leaves) cb.checked ? sel.add(l.id) : sel.delete(l.id);
    renderBmTree();
  });
  const li = h('li', { class: 'bm-folder' }, h('div', { class: 'bm-row' },
    h('button', {
      type: 'button', class: 'bm-toggle', 'aria-expanded': String(open), 'aria-label': open ? 'Collapse folder' : 'Expand folder', html: CHEVRON,
      onclick: () => { open ? bmState.open.delete(n.id) : bmState.open.add(n.id); renderBmTree(); },
    }),
    h('label', {},
      cb,
      h('span', { html: FOLDER_ICON, style: { display: 'grid' } }),
      h('span', { class: 'bm-title' }, n.title || 'Untitled folder'),
      h('span', { class: 'bm-meta' }, `${picked} of ${leaves.length}`))));
  if (open) li.append(h('ul', {}, ...(n.children || []).map(c => bmNode(c)).filter(Boolean)));
  return li;
}


// ---- icons for imported bookmarks
function loadImage(src, timeout = 6000) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.referrerPolicy = 'no-referrer';
    const timer = setTimeout(() => { img.src = ''; reject(new Error('timeout')); }, timeout);
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); reject(new Error('failed')); };
    img.src = src;
  });
}
function imageToDataUrl(img) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 64;
  c.height = img.naturalHeight || 64;
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/png');
}

// The icon Chrome saved for a bookmark. Chrome answers with a grey globe when it has none, so compare against that.
async function chromeSavedIcon(url, globe) {
  if (!hasChrome) return null;
  const img = await loadImage(localFavicon(url), 4000);
  const data = imageToDataUrl(img);
  return data === globe ? null : { src: data, size: img.naturalWidth };
}

// The icon a site declares in its page: prefers the large phone home-screen icon, then the biggest listed one
async function websiteIcon(pageUrl) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 7000);
  let res, html;
  try {
    // Redirects aren't followed: a redirect to another site is refused by Chrome and shows up as an extension error.
    // Instead, try the same address and its https version (both are covered by the permission asked for at import).
    const u = new URL(pageUrl);
    const tries = [...new Set([pageUrl, `https://${u.hostname}${u.pathname}`, `https://${u.hostname}/`])];
    for (const t of tries) {
      res = await fetch(t, { signal: ctrl.signal, credentials: 'omit', redirect: 'manual' }).catch(() => null);
      if (res && res.type !== 'opaqueredirect' && res.ok) break;
      res = null;
    }
    if (!res) return null;
    html = /html/i.test(res.headers.get('content-type') || '') ? (await res.text()).slice(0, 400000) : '';
  } finally {
    clearTimeout(timer);
  }
  const base = res.url || pageUrl;
  const origin = new URL(base).origin;
  const candidates = [];
  if (html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    for (const l of doc.querySelectorAll('link[rel][href]')) {
      const rel = l.getAttribute('rel').toLowerCase();
      if (!/(^|\s)(icon|apple-touch-icon|apple-touch-icon-precomposed)(\s|$)/.test(rel)) continue;
      let href;
      try { href = new URL(l.getAttribute('href'), base).href; } catch { continue; }
      const sizes = (l.getAttribute('sizes') || '').toLowerCase();
      const svg = /svg/i.test(l.getAttribute('type') || '') || /\.svg(\?|$)/i.test(href);
      const listed = Math.max(0, ...(sizes.match(/\d+/g) || []).map(Number));
      const score = sizes.includes('any') || svg ? 512 : listed || (rel.includes('apple') ? 180 : 32);
      candidates.push({ href, score, svg });
    }
  }
  if (!candidates.some(c => c.score >= 120)) candidates.push({ href: origin + '/apple-touch-icon.png', score: 120 });
  candidates.push({ href: origin + '/favicon.ico', score: 16 });
  candidates.sort((a, b) => b.score - a.score);
  for (const c of candidates) {
    try {
      const img = await loadImage(c.href, 5000);
      const size = c.svg ? 512 : img.naturalWidth;
      if (size >= 16) return { src: c.href, size };
    } catch { /* try the next candidate */ }
  }
  return null;
}

// Run tasks a few at a time
async function inBatches(items, limit, task) {
  let i = 0;
  const worker = async () => { while (i < items.length) await task(items[i++]); };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

function selectedBookmarks() {
  const out = [];
  const walk = nodes => nodes.forEach(n => {
    if (n.children) walk(n.children);
    else if (n.url && bmState.selected.has(n.id) && IMPORTABLE.test(n.url)) out.push(n);
  });
  walk(bmState.roots);
  return out;
}

function setImportBusy(busy, text = '') {
  bmState.busy = busy;
  bm.go.disabled = busy || !bmState.selected.size;
  if (busy) bm.go.textContent = text;
  bm.cancel.textContent = busy ? 'Skip icons' : 'Cancel';
  [bm.all, bm.none, bm.keepFolders, bm.skipDupes, bm.icons, bm.replace, bm.keepGames, bm.widen].forEach(x => { x.disabled = busy; });
  bm.tree.style.pointerEvents = busy ? 'none' : '';
  bm.tree.style.opacity = busy ? '.6' : '';
}

// Started straight from the click, so Chrome can show its permission prompt
function startBookmarkImport() {
  if (!bmState || bmState.busy || !bmState.selected.size) return;
  const state = bmState;
  const replace = bm.replace.checked;
  const existing = new Set(replace ? [] : allLinkKeys());
  const picks = selectedBookmarks().filter(n => !(bm.skipDupes.checked && existing.has(urlKey(n.url))));
  const web = bm.icons.checked && hasChrome && chrome.permissions && picks.length;
  const origins = web ? [...new Set(picks.map(n => {
    try { const u = new URL(n.url); return /^https?:$/.test(u.protocol) ? [`https://${u.hostname}/*`, `http://${u.hostname}/*`] : null; } catch { return null; }
  }).filter(Boolean).flat())] : [];
  const ask = origins.length ? chrome.permissions.request({ origins }).catch(() => false) : Promise.resolve(false);

  ask.then(async allowed => {
    const giveBack = () => { if (allowed) { try { chrome.permissions.remove({ origins }).catch(() => {}); } catch { /* nothing to give back */ } } };
    if (bmState !== state) { giveBack(); return; }
    const icons = new Map();
    if (hasChrome && picks.length) {
      let done = 0;
      setImportBusy(true, `Getting icons… 0 of ${picks.length}`);
      let globe = '';
      try { globe = imageToDataUrl(await loadImage(localFavicon('https://no-icon.metro-start.invalid/'), 3000)); } catch { /* no comparison available */ }
      await inBatches(picks, 6, async n => {
        if (bmState !== state || state.skipIcons) return;
        let best = null;
        if (allowed) { try { best = await websiteIcon(n.url); } catch { /* site unreachable */ } }
        if (!best || best.size < 48) {
          try {
            const saved = globe ? await chromeSavedIcon(n.url, globe) : null;
            if (saved && (!best || saved.size > best.size)) best = saved;
          } catch { /* no saved icon */ }
        }
        if (best) icons.set(n.id, best.src);
        done++;
        if (bmState === state && !state.skipIcons) bm.go.textContent = `Getting icons… ${done} of ${picks.length}`;
      });
    }
    giveBack(); // the site access was only needed for the icons
    if (bmState !== state) return;
    setImportBusy(false);
    importSelectedBookmarks(icons);
  });
}

function allLinkKeys() {
  return allLinksDeep().map(t => urlKey(t.url));
}

// Does a name need more than the two lines a medium tile has room for?
let measureCtx = null;
function nameTooLong(title) {
  const unit = UNIT_PX[settings.tileScale] || 70;
  const gap = Math.round(unit / 7);
  const textWidth = (unit * 2 + gap) - 20 - Math.round(unit * 0.5) - 8; // tile minus padding, icon and spacing
  measureCtx = measureCtx || document.createElement('canvas').getContext('2d');
  measureCtx.font = `700 14px ${getComputedStyle(document.documentElement).getPropertyValue('--font') || 'sans-serif'}`;
  // words wrap, so two lines hold a bit less than twice the width
  return measureCtx.measureText(title).width > textWidth * 1.75;
}
function importSelectedBookmarks(icons = new Map()) {
  if (!bmState || !bmState.selected.size) return;
  const keepFolders = bm.keepFolders.checked;
  const replace = bm.replace.checked;
  const skipDupes = replace || bm.skipDupes.checked; // when replacing, only repeats within the import are skipped
  const size = bmState.size;
  const snapshot = JSON.stringify(tiles);
  if (replace) {
    // keep games (and the folders that hold them) unless asked to erase them too
    tiles = bm.keepGames.checked ? gamesOnly(tiles) : [];
    if (openFolderId) closeFolder();
  }
  const existing = new Set(allLinkKeys());
  let added = 0;
  let skipped = 0;

  // A tile folder for a bookmark folder, made only when something is actually imported into it.
  // Reuses a folder with the same name in the same place instead of making a twin.
  const lazyFolder = (bmFolder, parentList) => {
    let f = null;
    return () => {
      if (f) return f.children;
      const list = parentList();
      const title = (bmFolder.title || 'Bookmarks').slice(0, 80);
      f = list.find(t => t.type === 'folder' && t.title.toLowerCase() === title.toLowerCase());
      if (!f) {
        f = { id: uid(), type: 'folder', title, color: colorFor(title), size: 'medium', children: [] };
        list.push(f);
      }
      return f.children;
    };
  };

  // links directly in "Bookmarks bar" / "Other bookmarks" go on Start;
  // bookmark folders become tile folders, nested the same way they are in Chrome
  const walk = (nodes, listFor) => {
    for (const n of nodes) {
      if (n.children) { walk(n.children, keepFolders ? lazyFolder(n, listFor) : listFor); continue; }
      if (!n.url || !bmState.selected.has(n.id) || !IMPORTABLE.test(n.url)) continue;
      const key = urlKey(n.url);
      if (skipDupes && existing.has(key)) { skipped++; continue; }
      existing.add(key);
      const t = link(((n.title || '').trim() || prettyName(n.url)).slice(0, 80), n.url, colorFor(hostOf(n.url) || n.url), size);
      if (icons.has(n.id)) t.icon.siteIcon = icons.get(n.id);
      if (bm.widen.checked && size === 'medium' && nameTooLong(t.title)) t.size = 'wide';
      listFor().push(t);
      added++;
    }
  };
  for (const r of bmState.roots) walk(r.children || [], () => tiles);

  closeBookmarkImport();
  commit();
  if (settings.animations) entrance(grid);
  const plural = n => `${n} tile${n === 1 ? '' : 's'}`;
  const msg = replace
    ? `Replaced Start with ${plural(added)}` + (skipped ? `, skipped ${skipped} repeated` : '')
    : added
      ? `Added ${plural(added)}` + (skipped ? `, skipped ${skipped} already on Start` : '')
      : 'Those sites are already on Start';
  toast(msg, added || replace ? { label: 'Undo', run: () => { tiles = JSON.parse(snapshot); commit(); } } : undefined);
  if (added) scroller.scrollTo({ left: replace ? 0 : scroller.scrollWidth, behavior: 'smooth' });
}

onSeg(bm.size, v => { if (bmState) bmState.size = v; });
bm.replace.addEventListener('change', () => { if (bmState) renderBmTree(); });
bm.keepGames.addEventListener('change', () => { if (bmState) renderBmTree(); });
bm.all.addEventListener('click', () => { bmState.roots.flatMap(bmLeaves).forEach(l => bmState.selected.add(l.id)); renderBmTree(); });
bm.none.addEventListener('click', () => { bmState.selected.clear(); renderBmTree(); });
bm.cancel.addEventListener('click', () => { if (bmState && bmState.busy) bmState.skipIcons = true; else closeBookmarkImport(); });
bm.go.addEventListener('click', startBookmarkImport);
bm.overlay.addEventListener('click', e => { if (e.target === bm.overlay) closeBookmarkImport(); });



// ---------------------------------------------------------------- save open tabs as tiles
// Chrome asks for the "tabs" permission (and "tabGroups") when this is used; both are given back as soon as
// the tabs have been read, so Metro Start never keeps access to them.
const tabsUI = {
  overlay: $('#tabs-overlay'), tree: $('#tabs-tree'), name: $('#tabs-name'), close: $('#tabs-close'),
  go: $('#tabs-save'), cancel: $('#tabs-cancel'), all: $('#tabs-all'), none: $('#tabs-none'),
};
const TAB_PERMS = ['tabs', 'tabGroups'];
// Chrome's tab group colors as Metro colors
const GROUP_COLORS = { grey: '#5d5d5d', blue: '#2d89ef', red: '#e51400', yellow: '#e3a21a', green: '#00a300', pink: '#ff0097', purple: '#603cba', cyan: '#00aba9', orange: '#f09609' };
const SAVABLE = /^(https?|ftp|file):/i;
let tabsState = null; // { roots: [{id, title, children}], selected: Set, open: Set, parentId }

async function openTabsImport(parentId = null) {
  hideMenu();
  closeSettings();
  if (!hasChrome || !chrome.permissions || !chrome.windows) {
    toast(I18N.t('Saving open tabs works once Metro Start is installed as an extension.'));
    return;
  }
  // straight from the click, so Chrome can show its permission prompt
  let granted = false;
  try { granted = await chrome.permissions.request({ permissions: TAB_PERMS }); } catch {
    try { granted = await chrome.permissions.request({ permissions: ['tabs'] }); } catch { granted = false; } // a Chrome without tab groups
  }
  if (!granted) { toast(I18N.t('Allow Metro Start to see your open tabs to save them.')); return; }
  let windows = [], groups = [], here = null;
  try {
    windows = await chrome.windows.getAll({ populate: true, windowTypes: ['normal'] });
    here = await chrome.windows.getCurrent().catch(() => null);
    if (chrome.tabGroups) groups = await chrome.tabGroups.query({}).catch(() => []);
  } finally {
    chrome.permissions.remove({ permissions: TAB_PERMS }).catch(() => {}); // read once, then given back
  }
  const groupById = new Map(groups.map(g => [g.id, g]));
  const existing = new Set(allLinkKeys());
  const seen = new Set();
  const roots = [];
  const ordered = windows.filter(w => !w.incognito).sort((a, b) => (here && b.id === here.id) - (here && a.id === here.id));
  let n = 0;
  for (const w of ordered) {
    const win = { id: `w${w.id}`, title: here && w.id === here.id ? I18N.t('This window') : I18N.t('Window {n}', { n: ++n }), children: [] };
    let lastGroup = null;
    for (const t of w.tabs || []) {
      if (!t.url || !SAVABLE.test(t.url)) continue;
      const key = urlKey(t.url);
      if (seen.has(key)) continue; // the same page open twice becomes one tile
      seen.add(key);
      const leaf = { id: `t${t.id}`, tabId: t.id, url: t.url, title: (t.title || '').trim() || prettyName(t.url), onStart: existing.has(key) };
      const g = t.groupId != null && t.groupId >= 0 ? groupById.get(t.groupId) : null;
      if (g) {
        if (!lastGroup || lastGroup.groupId !== g.id) {
          lastGroup = win.children.find(c => c.groupId === g.id);
          if (!lastGroup) { lastGroup = { id: `g${g.id}`, groupId: g.id, title: (g.title || '').trim() || I18N.t('Tab group'), color: GROUP_COLORS[g.color] || colorFor(g.title || 'group'), children: [] }; win.children.push(lastGroup); }
        }
        lastGroup.children.push(leaf);
      } else {
        lastGroup = null;
        win.children.push(leaf);
      }
    }
    if (win.children.length) roots.push(win);
  }
  tabsState = { roots, selected: new Set(), open: new Set(roots.flatMap(r => [r.id, ...r.children.filter(c => c.children).map(c => c.id)])), parentId };
  for (const l of roots.flatMap(bmLeaves)) if (!l.onStart) tabsState.selected.add(l.id);
  tabsUI.name.value = I18N.t('Tabs · {d}', { d: new Date().toLocaleDateString(I18N.locale(), { month: 'short', day: 'numeric' }) });
  tabsUI.close.checked = false;
  renderTabsTree();
  openOverlay(tabsUI.overlay);
  setTimeout(() => tabsUI.go.focus(), 60);
}
function closeTabsImport() { closeOverlay(tabsUI.overlay); tabsState = null; }

function renderTabsTree() {
  const top = tabsUI.tree.scrollTop;
  const nodes = tabsState.roots.map(tabsNode);
  tabsUI.tree.replaceChildren(...(nodes.length ? nodes : [h('li', { class: 'bm-empty' }, I18N.t('No open tabs to save.'))]));
  tabsUI.tree.scrollTop = top;
  const k = tabsState.selected.size;
  tabsUI.go.disabled = k === 0;
  tabsUI.go.textContent = k === 0 ? I18N.t('Save tabs') : k === 1 ? I18N.t('Save 1 tab') : I18N.t('Save {n} tabs', { n: k });
}
function tabsNode(n) {
  const sel = tabsState.selected;
  if (n.url) {
    const cb = h('input', { type: 'checkbox' });
    cb.checked = sel.has(n.id);
    cb.addEventListener('change', () => { cb.checked ? sel.add(n.id) : sel.delete(n.id); renderTabsTree(); });
    return h('li', { class: 'bm-link' }, h('label', { title: n.url },
      cb,
      h('img', { class: 'bm-fav', src: faviconSrc(n.url), alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: e => { e.target.style.visibility = 'hidden'; } }),
      h('span', { class: 'bm-title' }, n.title),
      h('span', { class: 'bm-meta' }, n.onStart ? I18N.t('already on Start') : hostOf(n.url))));
  }
  const leaves = bmLeaves(n);
  const picked = leaves.filter(l => sel.has(l.id)).length;
  const open = tabsState.open.has(n.id);
  const cb = h('input', { type: 'checkbox', 'aria-label': I18N.t('Select everything in {x}', { x: n.title }) });
  cb.checked = picked === leaves.length;
  cb.indeterminate = picked > 0 && picked < leaves.length;
  cb.addEventListener('change', () => { for (const l of leaves) cb.checked ? sel.add(l.id) : sel.delete(l.id); renderTabsTree(); });
  const li = h('li', { class: 'bm-folder' }, h('div', { class: 'bm-row' },
    h('button', { type: 'button', class: 'bm-toggle', 'aria-expanded': String(open), 'aria-label': open ? 'Collapse folder' : 'Expand folder', html: CHEVRON,
      onclick: () => { open ? tabsState.open.delete(n.id) : tabsState.open.add(n.id); renderTabsTree(); } }),
    h('label', {},
      cb,
      n.color ? h('span', { class: 'tabs-swatch', style: { background: n.color } }) : h('span', { html: FOLDER_ICON, style: { display: 'grid' } }),
      h('span', { class: 'bm-title' }, n.title),
      h('span', { class: 'bm-meta' }, I18N.t('{a} of {b}', { a: picked, b: leaves.length })))));
  if (open) li.append(h('ul', {}, ...n.children.map(tabsNode)));
  return li;
}

function saveOpenTabs() {
  if (!tabsState || !tabsState.selected.size) return;
  const { roots, selected, parentId } = tabsState;
  const title = tabsUI.name.value.trim().slice(0, 80) || I18N.t('Tabs');
  const closeThem = tabsUI.close.checked;
  const snapshot = JSON.stringify(tiles);
  const tileFor = l => {
    const t = link(l.title.slice(0, 80), l.url, colorFor(hostOf(l.url) || l.url), 'medium');
    if (nameTooLong(t.title)) t.size = 'wide';
    return t;
  };
  const build = node => node.children.map(c => {
    if (c.url) return selected.has(c.id) ? tileFor(c) : null;
    const kids = build(c);
    return kids.length ? { id: uid(), type: 'folder', title: c.title.slice(0, 80), color: c.color || colorFor(c.title), size: 'medium', children: kids } : null;
  }).filter(Boolean);
  const wins = roots.map(w => ({ w, kids: build(w) })).filter(x => x.kids.length);
  // one window: its tabs go straight into the folder; several: a folder per window inside it
  const children = wins.length === 1 ? wins[0].kids
    : wins.map(({ w, kids }) => ({ id: uid(), type: 'folder', title: w.title, color: colorFor(w.title), size: 'medium', children: kids }));
  const folder = { id: uid(), type: 'folder', title, color: colorFor(title), size: 'medium', children };
  const parent = parentId ? findTile(parentId) : null;
  (parent && parent.tile.children ? parent.tile.children : tiles).push(folder);
  const ids = roots.flatMap(bmLeaves).filter(l => selected.has(l.id)).map(l => l.tabId);
  const count = ids.length;
  closeTabsImport();
  commit();
  if (!parentId) scroller.scrollTo({ left: scroller.scrollWidth, behavior: 'smooth' });
  if (closeThem && chrome.tabs) chrome.tabs.remove(ids).catch(() => {}); // no permission needed to close tabs
  const msg = closeThem
    ? (count === 1 ? I18N.t('Saved 1 tab to “{x}” and closed it', { x: title }) : I18N.t('Saved {n} tabs to “{x}” and closed them', { n: count, x: title }))
    : (count === 1 ? I18N.t('Saved 1 tab to “{x}”', { x: title }) : I18N.t('Saved {n} tabs to “{x}”', { n: count, x: title }));
  toast(msg, { label: I18N.t('Undo'), run: () => { tiles = JSON.parse(snapshot); commit(); } }, 8000);
}
tabsUI.all.addEventListener('click', () => { tabsState.roots.flatMap(bmLeaves).forEach(l => tabsState.selected.add(l.id)); renderTabsTree(); });
tabsUI.none.addEventListener('click', () => { tabsState.selected.clear(); renderTabsTree(); });
tabsUI.cancel.addEventListener('click', closeTabsImport);
tabsUI.go.addEventListener('click', saveOpenTabs);
tabsUI.name.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveOpenTabs(); } });
tabsUI.overlay.addEventListener('click', e => { if (e.target === tabsUI.overlay) closeTabsImport(); });

// ---------------------------------------------------------------- wallpaper gallery
const wp = { overlay: $('#wp-overlay'), tabs: $('#wp-tabs'), grid: $('#wp-grid'), note: $('#wp-note'), more: $('#wp-more') };
let wpCat = Wallpapers.CATEGORIES[0].id;
let wpBusy = false;

function openGallery() {
  closeSettings();
  wp.tabs.replaceChildren(...Wallpapers.CATEGORIES.map(c => h('button', {
    type: 'button', role: 'tab', dataset: { value: c.id }, 'aria-pressed': String(c.id === wpCat),
    onclick: () => { wpCat = c.id; setSeg(wp.tabs, c.id); showCategory(); },
  }, c.label)));
  openOverlay(wp.overlay);
  showCategory();
}
function closeGallery() { closeOverlay(wp.overlay); }

async function showCategory(more = false) {
  const cat = wpCat;
  if (!more) { wp.grid.replaceChildren(...Array.from({ length: 12 }, () => h('div', { class: 'wp-item loading' }))); wp.more.hidden = true; }
  wp.note.textContent = '';
  wp.more.disabled = true;
  try {
    const { items, done } = await Wallpapers.load(cat, { more });
    if (cat !== wpCat) return; // another tab was picked meanwhile
    const current = settings.bg.credit && settings.bg.credit.id;
    wp.grid.replaceChildren(...items.map(it => h('button', {
      type: 'button', role: 'listitem', class: 'wp-item' + (it.id === current ? ' current' : ''),
      title: [it.title, it.author && `by ${it.author}`].filter(Boolean).join(' '),
      onclick: e => pickWallpaper(it, e.currentTarget),
    },
      h('img', { src: it.thumb, alt: it.title, loading: 'lazy', referrerpolicy: 'no-referrer', onerror: e => { e.target.closest('.wp-item').hidden = true; } }),
      h('span', { class: 'wp-cap' }, it.title))));
    if (!items.length) wp.note.textContent = 'No pictures in this category right now.';
    wp.more.hidden = done;
    wp.more.disabled = false;
  } catch (err) {
    if (cat !== wpCat) return;
    wp.grid.replaceChildren();
    wp.note.replaceChildren(err.message + ' ', h('button', { type: 'button', class: 'widget-btn', onclick: () => showCategory(more) }, 'Try again'));
  }
}

async function pickWallpaper(item, el) {
  if (wpBusy) return;
  wpBusy = true;
  el.classList.add('saving');
  wp.grid.querySelectorAll('.wp-item.current').forEach(x => x.classList.remove('current'));
  try {
    const image = await Wallpapers.download(item, readImage);
    updateSetting(s => {
      s.bg.image = image;
      s.bg.credit = { id: item.id, title: item.title, author: item.author, license: item.license, page: item.page };
      if (s.bg.dim < 15) s.bg.dim = 25; // keep tiles readable on a busy photo
    });
    el.classList.add('current');
    toast(`Wallpaper set: ${item.title}`);
  } catch (err) {
    toast('Couldn’t set that wallpaper. Try again.');
  } finally {
    el.classList.remove('saving');
    wpBusy = false;
  }
}

$('#set-bg-gallery').addEventListener('click', openGallery);
$('#wp-close').addEventListener('click', closeGallery);
wp.more.addEventListener('click', () => showCategory(true));
wp.overlay.addEventListener('click', e => { if (e.target === wp.overlay) closeGallery(); });

// ---------------------------------------------------------------- news feed tiles
const feedTiles = () => everyTile().map(x => x.tile).filter(t => t.type === 'feed');

// Redraw just the feed tiles that show this feed (no full re-render, so nothing jumps or animates)
function updateFeedTiles(url) {
  for (const t of feedTiles().filter(x => x.url === url)) {
    for (const el of document.querySelectorAll(`#grid .tile[data-id="${CSS.escape(t.id)}"], #folder-grid .tile[data-id="${CSS.escape(t.id)}"]`)) {
      const fresh = feedTileEl(t);
      const keep = ['dragging', 'enter', 'flipping', 'flip-out', 'flip-in', 'flipped'].filter(k => el.classList.contains(k));
      el.className = fresh.className;
      keep.forEach(k => el.classList.add(k));
      if (fresh.getAttribute('href')) el.setAttribute('href', fresh.getAttribute('href'));
      el.title = fresh.title;
      el.replaceChildren(...fresh.childNodes);
    }
  }
  if (headlines.id && (findTile(headlines.id) || {}).tile && findTile(headlines.id).tile.url === url) renderHeadlines();
}

let feedsBusy = false;
async function refreshFeeds(force = false) {
  if (feedsBusy) return;
  feedsBusy = true;
  try {
    const urls = [...new Set(feedTiles().map(t => t.url))];
    await Feeds.prune(urls);
    for (const url of urls) {
      if (!force && !Feeds.stale(url)) continue;
      await Feeds.refresh(url);
      updateFeedTiles(url);
    }
  } finally { feedsBusy = false; }
}
setInterval(() => { if (!document.hidden) refreshFeeds(); }, 5 * 60e3);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshFeeds(); });

// Chrome only shows its permission prompt straight from a click
function allowFeed(t) {
  if (!hasChrome || !chrome.permissions) return;
  chrome.permissions.request({ origins: Feeds.originsFor(t.url) }).then(async ok => {
    if (!ok) { toast('Chrome needs your OK for this tile to read its news feed.'); return; }
    await Feeds.refresh(t.url);
    updateFeedTiles(t.url);
  }, () => {});
}

// Add one of the ready-made feeds (from the + menu)
// A calendar file for Apple Calendar, Outlook and others
function downloadIcs(t) {
  const url = URL.createObjectURL(new Blob([Notes.ics(t)], { type: 'text/calendar' }));
  const name = `${Notes.firstLine(t).replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 60) || 'Note'}.ics`;
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10e3);
}
// When a note's time comes (and the page is open), say so once, with Snooze and Done
// ---- alarms: a Chrome notification from background.js when Chrome allows it, otherwise a reminder here on the page
const ALARMS = [[null, 'None'], [0, 'At the time'], [5, '5 minutes before'], [10, '10 minutes before'], [15, '15 minutes before'], [30, '30 minutes before'], [60, '1 hour before'], [1440, '1 day before']];
const ALARM_PERMS = { permissions: ['alarms', 'notifications'] };
let alarmsOn = false;
function checkAlarms() {
  if (!hasChrome || !chrome.permissions) return Promise.resolve(false);
  return chrome.permissions.contains(ALARM_PERMS).then(ok => (alarmsOn = !!ok), () => false);
}
// Called from a click (Chrome only asks during one): asks once for the right to ring alarms
function askForAlarms() {
  if (alarmsOn || !hasChrome || !chrome.permissions) return;
  chrome.permissions.request(ALARM_PERMS).then(ok => {
    alarmsOn = !!ok;
    if (!ok) toast(I18N.t('Without notifications, alarms ring only while a new tab is open.'));
  }, () => {});
}
ed.alarm.addEventListener('change', () => {
  ed.alarmNote.hidden = ed.alarm.value === '';
  if (ed.alarm.value !== '') askForAlarms();
});
// When a note's alarm rings (all-day notes count from 9 AM), or null
function alarmDue(t) {
  if (t.alarmSnooze) return t.alarmSnooze;
  if (t.alarm == null) return t.when.allDay ? null : (t.remindAt || t.when.at); // no alarm: a quiet reminder on the page at the time
  return (t.when.allDay ? t.when.at + 9 * 3600e3 : t.when.at) - t.alarm * 60e3;
}
function chime() {
  if (settings.alarmSound === false) return;
  try {
    const ac = new AudioContext();
    [[880, 0], [1175, .18], [1568, .36]].forEach(([f, at]) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.frequency.value = f; o.type = 'sine';
      g.gain.setValueAtTime(0, ac.currentTime + at);
      g.gain.linearRampToValueAtTime(.18, ac.currentTime + at + .02);
      g.gain.exponentialRampToValueAtTime(.001, ac.currentTime + at + .6);
      o.connect(g).connect(ac.destination);
      o.start(ac.currentTime + at); o.stop(ac.currentTime + at + .65);
    });
    setTimeout(() => ac.close(), 1500);
  } catch { /* no sound */ }
}
function checkNoteTimes() {
  const now = Date.now();
  let changed = false;
  for (const { tile: t } of everyTile()) {
    if (t.type !== 'note' || !t.when || t.done) continue;
    if (t.alarm != null && alarmsOn) continue; // Chrome rings it (background.js)
    const due = alarmDue(t);
    if (due == null) continue;
    if (now < due || now - due > 6 * 3600e3 || t.reminded === due) continue;
    t.reminded = due;
    changed = true;
    const line = Notes.firstLine(t);
    if (t.alarm != null) chime();
    toast(`⏰ ${line}`, [
      { label: I18N.t('Snooze 10 min'), run: () => { const f = findTile(t.id); if (f) { if (f.tile.alarm != null || f.tile.alarmSnooze) f.tile.alarmSnooze = Date.now() + 10 * 60e3; else f.tile.remindAt = Date.now() + 10 * 60e3; commit(); } } },
      { label: I18N.t('Done'), run: () => { const f = findTile(t.id); if (f) { f.tile.done = true; delete f.tile.alarmSnooze; Notes.roll(f.tile); commit(); } } },
    ], 60e3);
  }
  if (changed) saveTiles();
}
// Redraw notes with a time once a minute, so "in 25 min" counts down and "now" / "overdue" show up
let noteMinute = -1;
// ---- What's new: shown once on each computer after an update that has news (versions you skipped are merged),
// and a short welcome on a new install. Personalize has a link to see it again.
const ICONS = {
  music: '<path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
  radio: '<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19 5a10 10 0 0 1 0 14M5 19A10 10 0 0 1 5 5"/>',
  term: '<rect x="2.5" y="4.5" width="19" height="15" rx="1.5"/><path d="M6.5 9.5l3 2.5-3 2.5M12 15h5"/>',
  snow: '<path d="M12 2v20M4.2 6.5l15.6 11M4.2 17.5l15.6-11M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5"/>',
  expand: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
  folderOpen: '<path d="M3 7.5V18a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1h-8l-2-2.5H4a1 1 0 0 0-1 1z"/><path d="M10 12.5h6M13.5 10l2.5 2.5-2.5 2.5"/>',
  restore: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v4h4"/><path d="M12 8v4l2.5 1.5"/>',
  keys: '<rect x="2.5" y="6" width="19" height="12" rx="1.5"/><path d="M6 10h.01M9 10h.01M12 10h.01M15 10h.01M18 10h.01M7 14h10"/>',
  groups: '<rect x="3" y="4" width="8" height="7"/><rect x="13" y="4" width="8" height="7"/><rect x="3" y="13" width="18" height="7"/>',
  closeTabs: '<path d="M3 8V19h18V8zM3 8l1.5-3h6L12 8"/><path d="M10 11.5l4 4M14 11.5l-4 4"/>',
  tabs: '<path d="M3 8V19h18V8zM3 8l1.5-3h6L12 8M12 8l1.5-3h5L20 8"/><path d="M8 13h8M8 16h5"/>',
  alarm: '<circle cx="12" cy="13" r="7"/><path d="M12 9.5V13l2.5 1.5M5 4.5 3 6.5M19 4.5l2 2"/>',
  trash: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  past: '<path d="M3 7.5V18a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1h-8l-2-2.5H4a1 1 0 0 0-1 1z"/><path d="M12 11.5v3l2 1"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15" rx="1"/><path d="M3.5 9.5h17M8 3v4M16 3v4M9 14l2 2 4-4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  drag: '<rect x="3" y="3" width="8" height="8"/><rect x="13" y="13" width="8" height="8"/><path d="M14 7h3v3M10 17H7v-3"/>',
  brush: '<path d="M19 3 9 13l2 2L21 5zM9 13c-2 0-4 1.5-4 4 0 1.3-1 2-2 2 1.5 1.5 6 2 7.5-.5.8-1.4.5-3.5-1.5-5.5z"/>',
  note: '<path d="M5 3h10l4 4v14H5z"/><path d="M15 3v4h4M8 12h8M8 16h5"/>',
};
const NEWS = [
  { v: '1.25.0', items: [
    { icon: 'note', color: '#e3008c', title: 'Synced lyrics', text: 'In Now playing, select lyrics or press L. The words scroll with the song, the line being sung is big, and selecting a line jumps there. Lyrics come from a .lrc file next to the song, from the song itself, or from LRCLIB, a free, open lyrics library.', show: () => Music.openPlayer('now') },
    { icon: 'music', color: '#f15a24', title: 'Covers for every album', text: 'Albums without a cover get one from MusicBrainz and the Cover Art Archive, with a missing year or genre filled in. Your files aren’t changed, and you can pick your own picture with Change cover.', show: () => Music.openPlayer() },
    { icon: 'radio', color: '#0063b1', title: 'A new Add a station', text: 'Paste a stream address and Metro Start checks it, fills in the name and logo, and lets you listen before you add it. A station you found can be kept right from Now playing.', show: () => Music.openPlayer('radio') },
  ] },
  { v: '1.24.1', items: [
    { icon: 'radio', color: '#0063b1', title: 'Find any station', text: 'Type a station’s name, its city or a style in radio and Metro Start finds it in a free, open list of stations, with its logo. Select one to listen and + to keep it.', show: () => Music.openPlayer('radio') },
    { icon: 'radio', color: '#d80073', title: 'Logos and colours for your stations', text: 'Stations show their logos, and ones you add get a colour of their own instead of grey. Three Los Angeles stations join the list: pop, alternative rock and talk.', show: () => Music.openPlayer('radio') },
  ] },
  { v: '1.24.0', items: [
    { icon: 'music', color: '#e3008c', title: 'Your music, Zune style', text: 'Choose the folder where you keep your songs and Metro Start shows your artists, albums and songs with their covers. The big Music tile shows what’s playing.', show: () => Music.openPlayer() },
    { icon: 'note', color: '#1d1d1d', title: 'Keeps playing when you leave Start', text: 'Open a site or close the tab and the music goes on. Every new tab shows it in the bottom bar, and you can set keys for play, pause and skip at chrome://extensions/shortcuts.' },
    { icon: 'radio', color: '#00796b', title: 'Internet radio', text: 'Nine stations to start with, from eclectic to jazz and classical, and you can add any station by its stream address.', show: () => Music.openPlayer('radio') },
  ] },
  { v: '1.23.0', items: [
    { icon: 'term', color: '#1d1d1d', title: 'Type commands for your tiles and bookmarks', text: 'Press ` (the key above Tab) or select + and then Terminal. Use ls to list, cd to go into folders, including /bookmarks for your Chrome bookmarks, and open to open a site. Tab completes names; ↑ brings back past commands.', show: () => Term.open('help') },
    { icon: 'snow', color: '#2d89ef', title: 'Holiday extras in the terminal', text: 'Type snow for falling snow over Start, countdown for a live countdown to the New Year, and fortune for a tip. Happy holidays!', show: () => Term.open('snow') },
  ] },
  { v: '1.22.1', items: [
    { icon: 'note', color: '#e3a21a', title: 'Format your notes', text: 'Notes understand Markdown: # headings, **bold**, *italic*, lists and links. Start a line with - [ ] for a checklist you can tick right on the tile, with “2 of 5 done” in the corner.', show: () => showMdDemo(true) },
    { icon: 'calendar', color: '#e51400', title: 'Dates and places in notes', text: 'Type [date: Friday 3pm] for a date that turns orange when it’s close and red when it’s overdue, or [place: Costco, Tustin] for a link to the map. A note’s first place goes along when you add it to your calendar.' },
    { icon: 'expand', color: '#603cba', title: 'More room to write', text: 'New notes start wide, long notes scroll, and the Expand button opens a big editor with formatting buttons and the finished note beside it. Lock a note and clicking it only ticks items and opens links.', show: () => showMdDemo(false) },
    { icon: 'folderOpen', color: '#2d89ef', title: 'Open a whole folder', text: 'Right-click a folder and choose Open all to open every site in it at once, or Open all in a new window. Handy with Save open tabs.' },
    { icon: 'restore', color: '#00aba9', title: 'Recently closed tabs', text: 'Turn on Recently closed in Personalize to see the tabs you just closed at the bottom of Start. One click brings one back.', show: () => { openSettings(); setTimeout(() => $('#set-closed').scrollIntoView({ block: 'center', behavior: 'smooth' }), 120); } },
    { icon: 'keys', color: '#5d5d5d', title: 'Keyboard shortcuts', text: 'Use the arrow keys to move between tiles and Enter to open one. Hold Alt to see numbers on your first nine tiles, and press Alt+1 to 9 to open them.', show: () => { showKeys(true); setTimeout(() => showKeys(false), 3000); } },
  ] },
  { v: '1.21.0', items: [
    { icon: 'tabs', color: '#2d89ef', title: 'Save your open tabs', text: 'Select + and then Save open tabs to turn the tabs you have open into tiles, in a new folder named after today’s date. Pick the tabs you want; ones already on Start are left unticked.', show: () => openTabsImport(null) },
    { icon: 'groups', color: '#00a300', title: 'Windows and tab groups come along', text: 'Each window gets its own folder, and each Chrome tab group becomes a folder with the group’s name and color.' },
    { icon: 'closeTabs', color: '#e51400', title: 'Close them in one go', text: 'Turn on “Close these tabs after saving” to tidy up your windows. Your tabs wait on Start until you need them again.' },
  ] },
  { v: '1.20.0', items: [
    { icon: 'alarm', color: '#e51400', title: 'Alarms for your notes', text: 'Give a note a time and pick when it rings: at the time, minutes before, or a day before. Chrome shows the alarm with Snooze and Done, even when no new tab is open.', show: () => { const n = upcomingNotes()[0]; if (n) openEditor({ tile: n, focus: 'when' }); else addNote(null); } },
    { icon: 'trash', color: '#2d89ef', title: 'Drag to delete', text: 'Start dragging any tile and a trash appears at the bottom. Drop the tile on it to delete it. Undo brings it back.', show: () => { showTrash(true); $('#trash-label').textContent = I18N.t('Drag a tile here'); setTimeout(() => { if (!drag) showTrash(false); }, 2500); } },
    { icon: 'past', color: '#5d5d5d', title: 'Past events tidy themselves up', text: 'Once a one-time event is over, it moves to a Past events folder. Choose Keep, Move or Delete in Personalize.', show: () => { openSettings(); setTimeout(() => $('#set-past').scrollIntoView({ block: 'center', behavior: 'smooth' }), 120); } },
    { icon: 'calendar', color: '#00a300', title: 'Calendar alarms come along', text: 'Events you import from a calendar file keep their own reminders as alarms.', show: () => importCalendar(null) },
  ] },
];
const WELCOME = [
  { icon: 'menu', color: '#2d89ef', title: 'Right-click for everything', text: 'Right-click any empty spot (or a tile) to add tiles, folders, notes, news feeds and games.' },
  { icon: 'drag', color: '#00aba9', title: 'Drag to arrange', text: 'Drag tiles where you like. Hold one over another to make a folder; drop it on the trash to delete it.' },
  { icon: 'note', color: '#e3a21a', title: 'Notes with times and alarms', text: 'Type “Dentist Friday 3pm” in a note and Metro Start offers to set the time and an alarm.', show: () => addNote(null) },
  { icon: 'brush', color: '#603cba', title: 'Make it yours', text: 'Wallpapers, colors, clocks, weather and more, in Personalize.', show: openSettings },
];
const whatsNew = { overlay: $('#wn-overlay'), list: $('#wn-list'), title: $('#wn-title'), sub: $('#wn-sub') };
function cmpVersion(a, b) {
  const x = String(a || '0').split('.').map(Number), y = String(b || '0').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}
function showNews(items, title, sub) {
  whatsNew.title.textContent = I18N.t(title);
  whatsNew.sub.textContent = sub || '';
  whatsNew.sub.hidden = !sub;
  whatsNew.list.replaceChildren(...items.slice(0, 6).map(it => h('li', { class: 'wn-item' },
    h('span', { class: 'wn-icon', style: { background: it.color }, html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[it.icon]}</svg>` }),
    h('div', { class: 'wn-text' },
      h('strong', {}, I18N.t(it.title)),
      h('p', {}, I18N.t(it.text)),
      it.show ? h('button', { type: 'button', class: 'link-btn', onclick: () => { closeNews(); setTimeout(it.show, 150); } }, I18N.t('Show me')) : null))));
  openOverlay(whatsNew.overlay);
  setTimeout(() => $('#wn-ok').focus(), 60);
}
function closeNews() { closeOverlay(whatsNew.overlay); }
$('#wn-ok').addEventListener('click', closeNews);
whatsNew.overlay.addEventListener('click', e => { if (e.target === whatsNew.overlay) closeNews(); });
function newsSince(seen, now) {
  return NEWS.filter(n => cmpVersion(n.v, seen) > 0 && cmpVersion(n.v, now) <= 0).sort((a, b) => cmpVersion(b.v, a.v)).flatMap(n => n.items);
}
function currentVersion() { try { return chrome.runtime.getManifest().version; } catch { return ''; } } // no version when previewing the page by itself
async function maybeShowNews(fresh) {
  const now = currentVersion();
  if (!/^\d+(\.\d+)*$/.test(now)) return;
  const seen = await Store.get('seenVersion', null);
  if (seen && cmpVersion(seen, now) >= 0) return;
  await Store.set('seenVersion', now); // shown once on this computer, whether or not it's read
  if (gameSession) return;
  if (fresh && !seen) { showNews(WELCOME, 'Welcome to Metro Start', I18N.t('A few things to know:')); return; }
  const items = newsSince(seen || '1.19.0', now);
  if (items.length) showNews(items, 'What’s new in Metro Start', I18N.t('Version {x}', { x: now }));
}
// the last few versions' news (at most 5 items)
$('#set-whatsnew').addEventListener('click', () => { closeSettings(); const now = currentVersion() || NEWS[0].v; showNews(newsSince('1.19.0', now), 'What’s new in Metro Start', I18N.t('Version {x}', { x: now })); });

// ---- past events: one-time events that are over move into a "Past events" folder (or are deleted), per Personalize.
// Over means: marked done and its time has passed, or an imported calendar event more than a day ago.
// Notes without a time, repeating notes, and your own notes that are overdue but not done are never touched.
const DAY = 864e5;
function isPastEvent(t, now = Date.now()) {
  if (t.type !== 'note' || !t.when || t.repeat || t.keepPast || t.pastMoved) return false; // moved once: wherever you put it after that, it stays
  const end = t.when.allDay ? Notes.startOfDay(t.when.at) + DAY : t.when.at;
  if (t.done) return now > end;
  return !!t.icsUid && now > end + DAY;
}
function pastFolder(create) {
  let f = tiles.find(t => t.type === 'folder' && t.pastEvents);
  if (!f && create) {
    f = { id: uid(), type: 'folder', title: I18N.t('Past events'), color: '#5d5d5d', size: 'medium', children: [], pastEvents: true };
    tiles.push(f);
  }
  return f;
}
function tidyPastEvents() {
  const mode = settings.pastEvents || 'move';
  if (mode === 'keep' || editing || noteEdit || drag) return false;
  const home = pastFolder(false);
  const over = everyTile().filter(x => isPastEvent(x.tile) && !(home && isInside(home, x.tile.id)) && !(openFolderId && x.path.some(p => p.id === openFolderId))); // not out from under an open folder
  if (!over.length) return false;
  const snapshot = JSON.stringify(tiles);
  const ids = over.map(x => x.tile.id);
  for (const id of ids) { const f = findTile(id); f.list.splice(f.list.indexOf(f.tile), 1); }
  if (mode === 'move') {
    const folder = pastFolder(true);
    for (const { tile } of over) { delete tile.pos; delete tile.alarmSnooze; tile.pastMoved = true; folder.children.unshift(tile); }
  }
  if (openFolderId && !findTile(openFolderId)) closeFolder();
  commit();
  const n = ids.length;
  const msg = mode === 'move'
    ? (n === 1 ? I18N.t('Moved a past event to Past events') : I18N.t('Moved {n} past events to Past events', { n }))
    : (n === 1 ? I18N.t('Deleted a past event') : I18N.t('Deleted {n} past events', { n }));
  // Undo puts them back and leaves them be from then on
  toast(msg, { label: I18N.t('Undo'), run: () => {
    tiles = JSON.parse(snapshot);
    for (const id of ids) { const f = findTile(id); if (f) f.tile.keepPast = true; }
    commit();
  } }, 8000);
  return true;
}
// Repeating notes whose time has passed move on to their next time
function rollNotes() {
  let moved = false;
  for (const { tile: t } of everyTile()) if (t.type === 'note' && t.repeat && Notes.roll(t)) moved = true;
  return moved;
}
setInterval(() => {
  if (document.hidden) return;
  checkNoteTimes();
  const m = new Date().getMinutes();
  if (m === noteMinute) return;
  noteMinute = m;
  renderUpcoming();
  if (noteEdit) return; // don't redraw under someone who's typing
  if (tidyPastEvents()) return;
  if (rollNotes()) { commit(); return; }
  for (const { tile: t } of everyTile()) {
    if (t.type !== 'note' || !t.when) continue;
    for (const el of document.querySelectorAll(`.tile.note[data-id="${CSS.escape(t.id)}"]`)) {
      const fresh = noteTileEl(t);
      el.className = fresh.className;
      el.replaceChildren(...fresh.childNodes);
    }
  }
}, 15e3);

// "Today · 3:00 PM", "Fri, Dec 11", …
function whenText(w, compact = false) {
  const loc = I18N.locale();
  return `${Notes.dayLabel(w.at, loc, I18N.t)}${w.allDay ? '' : `${compact ? ' ' : ' · '}${Notes.timeLabel(w.at, loc, settings.clock24)}`}`;
}

// ---- importing calendar events (.ics): each event becomes a note with its time
const cal = {
  overlay: $('#cal-overlay'), list: $('#cal-list'), sub: $('#cal-sub'), file: $('#cal-file'),
  upcoming: $('#cal-upcoming'), folder: $('#cal-folder'), folderName: $('#cal-folder-name'), add: $('#cal-add'),
  items: [], parentId: null, fileName: '',
};
function importCalendar(parentId = null) {
  cal.parentId = parentId;
  cal.file.value = '';
  cal.file.click();
}
cal.file.addEventListener('change', async () => {
  const f = cal.file.files && cal.file.files[0];
  if (!f) return;
  let parsed;
  try { parsed = Notes.parseIcs(await f.text()); } catch { parsed = null; }
  if (!parsed || !parsed.items.length) { toast(I18N.t('That file has no calendar events.')); return; }
  cal.fileName = f.name.replace(/\.ics$/i, '');
  const now = Date.now();
  // when each one happens next (repeats move on to their next time); newest calendars can hold years of history
  cal.items = parsed.items.map((it, i) => ({ ...it, i, next: Notes.upcomingTime(it, now) }))
    .sort((a, b) => (a.next ?? Infinity) - (b.next ?? Infinity));
  cal.folderName.value = parsed.name || cal.fileName || I18N.t('Calendar');
  cal.upcoming.checked = true;
  renderCalendarList(true);
  openOverlay(cal.overlay);
});
const isUpcoming = it => it.next == null ? it.kind === 'VJOURNAL' : (it.when.allDay ? Notes.startOfDay(it.next) >= Notes.startOfDay(Date.now()) : it.next >= Date.now() - 60 * 60e3);
function renderCalendarList(selectAll = false) {
  const shown = cal.items.filter(it => !cal.upcoming.checked || isUpcoming(it));
  const known = new Set(everyTile().map(x => x.tile.icsUid).filter(Boolean));
  cal.sub.textContent = I18N.t('{n} events in “{f}”. Pick the ones to add as notes with their times.', { n: shown.length, f: cal.fileName });
  cal.list.replaceChildren(...shown.slice(0, 500).map(it => {
    const box = h('input', { type: 'checkbox', dataset: { i: String(it.i) } });
    box.checked = selectAll ? true : !!it.picked;
    it.picked = box.checked;
    box.addEventListener('change', () => { it.picked = box.checked; countCalendar(); });
    return h('li', {}, h('label', { class: 'cal-item' }, box,
      h('span', { class: 'cal-item-when' }, it.next != null ? whenText({ at: it.next, allDay: it.when.allDay }) : I18N.t('No date')),
      h('span', { class: 'cal-item-title' }, it.title, it.repeat ? h('span', { class: 'note-repeat' }, ' ↻') : ''),
      known.has(it.uid) ? h('span', { class: 'cal-item-tag' }, I18N.t('updates your note')) : ''));
  }));
  if (shown.length > 500) cal.list.append(h('li', { class: 'muted' }, I18N.t('Showing the first 500.')));
  cal.items.forEach(it => { if (!shown.includes(it)) it.picked = false; });
  countCalendar();
}
function countCalendar() {
  const n = cal.items.filter(it => it.picked).length;
  cal.add.textContent = n === 1 ? I18N.t('Add 1 event') : I18N.t('Add {n} events', { n });
  cal.add.disabled = !n;
}
cal.upcoming.addEventListener('change', () => renderCalendarList(true));
cal.folder.addEventListener('change', () => { cal.folderName.disabled = !cal.folder.checked; });
$('#cal-all').addEventListener('click', () => renderCalendarList(true));
$('#cal-none').addEventListener('click', () => { cal.items.forEach(it => { it.picked = false; }); renderCalendarList(false); });
$('#cal-cancel').addEventListener('click', () => closeOverlay(cal.overlay));
cal.add.addEventListener('click', () => {
  const picked = cal.items.filter(it => it.picked);
  if (!picked.length) return;
  if (picked.some(it => it.alarm != null && it.next != null)) askForAlarms(); // the events' own alarms come along
  // the same event imported again (same calendar ID) updates its note instead of adding another
  const byUid = new Map(everyTile().filter(x => x.tile.type === 'note' && x.tile.icsUid).map(x => [x.tile.icsUid, x.tile]));
  let target = findFolder(cal.parentId);
  const fresh = [];
  let updated = 0;
  for (const it of picked) {
    const when = it.next != null ? { at: it.next, allDay: it.when.allDay } : null;
    const old = it.uid && byUid.get(it.uid);
    if (old) {
      old.text = it.text.slice(0, NOTE_MAX);
      if (when) old.when = when; else delete old.when;
      if (it.repeat) old.repeat = it.repeat; else delete old.repeat;
      if (it.done) old.done = true;
      if (it.alarm != null && when) old.alarm = it.alarm;
      delete old.reminded; delete old.remindAt; delete old.alarmSnooze; delete old.alarmFired;
      updated++;
      continue;
    }
    fresh.push({
      id: uid(), type: 'note', title: 'Note', text: it.text.slice(0, NOTE_MAX), color: NOTE_COLOR, size: 'medium',
      ...(when ? { when } : {}), ...(it.repeat && when ? { repeat: it.repeat } : {}), ...(it.done && when ? { done: true } : {}),
      ...(it.uid ? { icsUid: it.uid } : {}), ...(it.alarm != null && when ? { alarm: it.alarm } : {}),
    });
  }
  if (fresh.length) {
    if (cal.folder.checked) {
      const name = cal.folderName.value.trim() || I18N.t('Calendar');
      // add to a folder with that name if there is one here already
      const list = target ? target.children : tiles;
      let folder = list.find(x => x.type === 'folder' && x.title === name);
      if (!folder) { folder = { id: uid(), type: 'folder', title: name, color: '#e51400', size: 'medium', children: [] }; list.push(folder); }
      target = folder;
    }
    (target ? target.children : tiles).push(...fresh);
  }
  commit();
  closeOverlay(cal.overlay);
  const parts = [];
  if (fresh.length) parts.push(fresh.length === 1 ? I18N.t('Added 1 event') : I18N.t('Added {n} events', { n: fresh.length }));
  if (updated) parts.push(updated === 1 ? I18N.t('updated 1') : I18N.t('updated {n}', { n: updated }));
  toast(parts.join(', '));
});

function addNote(parentId) {
  const t = { id: uid(), type: 'note', title: 'Note', text: '', color: NOTE_COLOR, size: 'wide' };
  const parent = findFolder(parentId);
  (parent ? parent.children : tiles).push(t);
  commit();
  setTimeout(() => editNote(t.id), 60);
}
function addPresetFeed(p, parentId) {
  const ask = hasChrome && chrome.permissions ? chrome.permissions.request({ origins: Feeds.originsFor(p.feed) }).catch(() => false) : Promise.resolve(true);
  ask.then(async ok => {
    if (!ok) { toast('Chrome needs your OK for this tile to read its news feed.'); return; }
    const t = { id: uid(), type: 'feed', title: p.name, url: p.feed, site: p.site, color: p.color, size: 'large', style: 'list' };
    const parent = findFolder(parentId);
    (parent ? parent.children : tiles).push(t);
    commit();
    toast(`Added ${p.name}`);
    await Feeds.refresh(p.feed);
    updateFeedTiles(p.feed);
  });
}
function feedMenuItems(parentId) {
  return [
    ...Feeds.PRESETS.map(p => ({ label: p.name, action: () => addPresetFeed(p, parentId) })),
    '-',
    { label: 'Another site…', action: () => openEditor({ type: 'feed', parentId }) },
  ];
}

// ---- all headlines: a band listing the feed's latest stories
const headlines = { overlay: $('#feed-overlay'), list: $('#feed-list'), title: $('#feed-title'), sub: $('#feed-sub'), id: null };
function openHeadlines(id) {
  const f = findTile(id);
  if (!f) return;
  headlines.id = id;
  renderHeadlines();
  openOverlay(headlines.overlay);
  if (Feeds.stale(f.tile.url)) Feeds.refresh(f.tile.url).then(() => updateFeedTiles(f.tile.url));
  Feeds.markSeen(f.tile.url).then(() => updateFeedTiles(f.tile.url));
  setTimeout(() => (headlines.list.querySelector('a') || $('#feed-close')).focus({ preventScroll: true }), 50);
}
function renderHeadlines() {
  const f = findTile(headlines.id);
  if (!f) return;
  const t = f.tile;
  const c = Feeds.cached(t.url);
  headlines.title.textContent = t.title;
  headlines.sub.textContent = c && c.at && !c.needsAccess ? `Updated ${Date.now() - c.at < 60e3 ? 'just now' : Feeds.ago(c.at) + ' ago'}` : '';
  const items = (c && c.items) || [];
  if (!items.length) {
    headlines.list.replaceChildren(h('li', { class: 'feed-empty' }, c && c.needsAccess ? 'Metro Start needs your OK to read this feed. ' : (c && c.error) || 'Loading stories…',
      c && c.needsAccess ? h('button', { type: 'button', class: 'btn', onclick: () => allowFeed(t) }, 'Allow') : null));
    return;
  }
  headlines.list.replaceChildren(...items.map(i => h('li', {},
    h('a', { class: 'feed-item', href: i.link },
      i.image ? h('img', { class: 'feed-thumb', src: i.image, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: e => e.target.remove() }) : null,
      h('span', { class: 'feed-item-text' },
        h('span', { class: 'feed-item-title' }, i.title),
        h('span', { class: 'feed-item-meta' }, [i.source, Feeds.ago(i.date)].filter(Boolean).join(' · ')))))));
}
function closeHeadlines() { closeOverlay(headlines.overlay); headlines.id = null; }
$('#feed-close').addEventListener('click', closeHeadlines);
$('#feed-site').addEventListener('click', () => { const f = findTile(headlines.id); if (f) openUrl(feedHome(f.tile), false); });
$('#feed-refresh').addEventListener('click', async () => {
  const f = findTile(headlines.id);
  if (!f) return;
  headlines.sub.textContent = 'Updating…';
  await Feeds.refresh(f.tile.url);
  updateFeedTiles(f.tile.url);
  renderHeadlines();
});
headlines.overlay.addEventListener('click', e => { if (e.target === headlines.overlay) closeHeadlines(); });

// ---------------------------------------------------------------- news and markets widgets
let widgetCache = { news: null, stocks: null }; // { key, at, data, error }
const WIDGET_TTL = { news: 20 * 60e3, stocks: 5 * 60e3 };
const WIDGET_RETRY = 3 * 60e3;
const newsWidget = $('#news-widget');
const stocksWidget = $('#stocks-widget');

const widgetKey = kind => (kind === 'news' ? Widgets.newsUrl(settings) : settings.stocks.join(','));
const widgetOn = kind => settings.widgetPos !== 'hidden' &&
  (kind === 'news' ? settings.showNews && !!Widgets.newsUrl(settings) : settings.showStocks && settings.stocks.length > 0);

// Chrome only shows its permission prompt straight from a click, so callers run this inside one
function askWidgetAccess(kind, then) {
  const origins = Widgets.origins(kind, settings);
  if (!origins.length || !hasChrome || !chrome.permissions) { then(true); return; }
  chrome.permissions.request({ origins }).then(then, () => then(false));
}
async function hasWidgetAccess(kind) {
  const origins = Widgets.origins(kind, settings);
  if (!origins.length || !hasChrome || !chrome.permissions) return true;
  try { return await chrome.permissions.contains({ origins }); } catch { return false; }
}

const fmtPrice = n => n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function widgetMessage(list, text, action) {
  list.replaceChildren(h('li', { class: 'widget-note' }, text, action ? ' ' : '',
    action && h('button', { type: 'button', class: 'widget-btn', onclick: action.run }, action.label)));
}

function renderWidget(kind) {
  const el = kind === 'news' ? newsWidget : stocksWidget;
  const list = kind === 'news' ? $('#news-list') : $('#stock-list');
  el.hidden = !widgetOn(kind);
  if (el.hidden) return;
  if (kind === 'news') $('#news-sub').textContent = Widgets.NEWS_TOPICS[settings.newsTopic] || '';
  const c = widgetCache[kind] && widgetCache[kind].key === widgetKey(kind) ? widgetCache[kind] : null;
  if (el.dataset.needsAccess === '1') {
    widgetMessage(list, kind === 'news' ? 'Show the latest headlines here.' : 'Show market prices here.', {
      label: 'Turn on', run: () => askWidgetAccess(kind, ok => {
        if (!ok) { toast('Chrome needs your OK for this widget to read its site.'); return; }
        el.dataset.needsAccess = '';
        refreshWidget(kind, true);
      }),
    });
    return;
  }
  if (!c || !c.data) {
    if (c && c.error) widgetMessage(list, c.error, { label: 'Try again', run: () => refreshWidget(kind, true) });
    else widgetMessage(list, 'Loading…');
    return;
  }
  if (kind === 'news') {
    list.replaceChildren(...c.data.slice(0, 3).map(n => h('li', {},
      h('a', { href: n.link, title: n.source ? `${n.title} (${n.source})` : n.title }, n.title,
        n.source ? h('span', { class: 'news-src' }, n.source) : null))));
  } else {
    list.replaceChildren(...c.data.map(q => {
      const link = `https://finance.yahoo.com/quote/${encodeURIComponent(q.symbol)}`;
      if (q.failed) return h('li', {}, h('span', { class: 'stock-name' }, q.name), h('span', { class: 'stock-price' }, '—'), h('span', { class: 'stock-chg' }, ''));
      const dir = q.change > 0 ? 'up' : q.change < 0 ? 'down' : '';
      const sign = q.change > 0 ? '+' : q.change < 0 ? '−' : '';
      return h('li', { title: `${q.name}: ${fmtPrice(q.price)} ${q.currency}` },
        h('a', { class: 'stock-name', href: link, style: { color: 'inherit', textDecoration: 'none' } }, q.name),
        h('span', { class: 'stock-price' }, fmtPrice(q.price)),
        h('span', { class: `stock-chg ${dir}` }, `${sign}${Math.abs(q.pct).toFixed(2)}%`));
    }));
  }
  $(kind === 'news' ? '#news-sub' : '#stocks-sub').title = c.error ? `Last update failed: ${c.error}` : `Updated ${new Date(c.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}
function renderWidgets() { renderWidget('news'); renderWidget('stocks'); renderUpcoming(); renderClosed(); }

// ---- "Recently closed": the last few tabs and windows you closed; one click brings one back
const SESSIONS = { permissions: ['sessions'] };
function askForSessions() { // from a click, so Chrome can ask
  if (!hasChrome || !chrome.permissions) return Promise.resolve(false);
  return chrome.permissions.request(SESSIONS).catch(() => false);
}
let closedHooked = false;
async function renderClosed() {
  const el = $('#closed-widget');
  if (!settings.showClosed || settings.widgetPos === 'hidden' || !hasChrome || !chrome.permissions) { el.hidden = true; return; }
  const ok = await chrome.permissions.contains(SESSIONS).catch(() => false);
  const list = $('#closed-list');
  if (!ok || !chrome.sessions) { // turned on on another computer (sync): this one still needs Chrome's OK
    el.hidden = false;
    list.replaceChildren(h('li', {}, h('button', { type: 'button', class: 'up-item closed-allow', onclick: async () => { if (await askForSessions()) renderClosed(); } },
      h('span', { class: 'up-title' }, I18N.t('Allow Metro Start to show your recently closed tabs')))));
    return;
  }
  if (!closedHooked && chrome.sessions.onChanged) { closedHooked = true; chrome.sessions.onChanged.addListener(debounce(renderClosed, 300)); }
  let items = [];
  try { items = await chrome.sessions.getRecentlyClosed({ maxResults: 10 }); } catch { items = []; }
  const own = chrome.runtime.getURL('');
  const rows = items.map(x => {
    if (x.tab) {
      if (!x.tab.url || x.tab.url.startsWith(own) || /^chrome:\/\/newtab/i.test(x.tab.url)) return null;
      return { id: x.tab.sessionId, title: x.tab.title || prettyName(x.tab.url), url: x.tab.url };
    }
    if (x.window) return { id: x.window.sessionId, title: I18N.t('Window with {n} tabs', { n: (x.window.tabs || []).length }), window: true };
    return null;
  }).filter(Boolean).slice(0, settings.upcomingCount || 3);
  el.hidden = !rows.length;
  list.replaceChildren(...rows.map(r => h('li', {}, h('button', {
    type: 'button', class: 'up-item closed-item', title: r.url || r.title,
    onclick: () => chrome.sessions.restore(r.id).catch(() => { if (r.url) openUrl(r.url, true); }),
  },
  r.url ? h('img', { class: 'closed-fav', src: faviconSrc(r.url), alt: '', referrerpolicy: 'no-referrer', onerror: e => { e.target.style.visibility = 'hidden'; } })
    : h('span', { class: 'closed-fav closed-win', html: FOLDER_ICON }),
  h('span', { class: 'up-title' }, r.title)))));
}

// ---- "Coming up": the next few notes with a time, in order; select one to go to its note
function upcomingNotes() {
  const now = Date.now();
  const today = Notes.startOfDay(now);
  return everyTile().map(x => x.tile).filter(t => t.type === 'note' && t.when && !t.done)
    .filter(t => (t.when.allDay ? Notes.startOfDay(t.when.at) >= today : t.when.at >= today)) // today's late ones stay on the list, in red
    .sort((a, b) => a.when.at - b.when.at || (b.when.allDay ? 1 : 0) - (a.when.allDay ? 1 : 0));
}
function renderUpcoming() {
  const el = $('#upcoming-widget');
  const list = upcomingNotes();
  el.hidden = !settings.showUpcoming || settings.widgetPos === 'hidden' || !list.length;
  if (el.hidden) return;
  const n = settings.upcomingCount;
  $('#upcoming-sub').textContent = list.length > n ? I18N.t('{n} more', { n: list.length - n }) : '';
  $('#upcoming-list').replaceChildren(...list.slice(0, n).map(t => {
    const st = Notes.state(t);
    return h('li', {}, h('button', {
      type: 'button', class: `up-item up-${st}`, title: Notes.firstLine(t), onclick: () => revealNote(t.id),
    },
    h('span', { class: 'up-when' }, whenText(t.when, true), st === 'now' ? h('span', { class: 'up-badge' }, I18N.t('Now')) : st === 'overdue' ? h('span', { class: 'up-badge' }, I18N.t(Notes.relative(t.when.at, t.when.allDay))) : ''),
    h('span', { class: 'up-title' }, Notes.firstLine(t), t.repeat ? ' ↻' : '')));
  }));
}
// Show a note: open its folder if it's in one, scroll to it and make it blink
function revealNote(id) {
  const f = findTile(id);
  if (!f) return;
  const go = () => {
    const el = document.querySelector(`${f.parent ? '#folder-grid' : '#grid'} .tile[data-id="${CSS.escape(id)}"]`);
    if (!el) return;
    el.scrollIntoView({ behavior: settings.animations ? 'smooth' : 'auto', block: 'nearest', inline: 'center' });
    el.classList.remove('blink');
    void el.offsetWidth;
    el.classList.add('blink');
    el.focus({ preventScroll: true });
  };
  if (f.parent) { if (openFolderId !== f.parent.id) openFolder(f.parent.id); setTimeout(go, 350); }
  else { if (openFolderId) closeFolder(); setTimeout(go, 50); }
}

const widgetBusy = new Set();
async function refreshWidget(kind, force = false) {
  if (!widgetOn(kind) || widgetBusy.has(kind)) { renderWidget(kind); return; }
  const key = widgetKey(kind);
  const prev = widgetCache[kind] && widgetCache[kind].key === key ? widgetCache[kind] : null;
  if (!force && prev && Date.now() - prev.at < (prev.error ? WIDGET_RETRY : WIDGET_TTL[kind])) { renderWidget(kind); return; }
  const el = kind === 'news' ? newsWidget : stocksWidget;
  if (!(await hasWidgetAccess(kind))) { el.dataset.needsAccess = '1'; renderWidget(kind); return; }
  el.dataset.needsAccess = '';
  widgetBusy.add(kind);
  try {
    const data = kind === 'news' ? await Widgets.fetchNews(key) : await Widgets.fetchQuotes(settings.stocks);
    widgetCache[kind] = { key, at: Date.now(), data };
  } catch (err) {
    widgetCache[kind] = { key, at: Date.now(), data: prev ? prev.data : null, error: (err && err.message) || 'Couldn’t update.' };
  } finally {
    widgetBusy.delete(kind);
  }
  Store.set('widgetCache', widgetCache).catch(() => {});
  renderWidget(kind);
}
function refreshWidgets(force = false) { refreshWidget('news', force); refreshWidget('stocks', force); }

// settings: turning a widget on asks Chrome for access in the same click
Object.entries(Widgets.NEWS_TOPICS).forEach(([value, label]) => set.newsTopic.append(h('option', { value }, label)));
set.news.addEventListener('change', () => {
  const on = set.news.checked;
  const apply = () => updateSetting(s => { s.showNews = on; }) || refreshWidget('news');
  if (on) askWidgetAccess('news', ok => { if (!ok) toast('Chrome needs your OK for the News widget to read Google News.'); apply(); });
  else apply();
});
set.newsTopic.addEventListener('change', () => {
  const topic = set.newsTopic.value;
  updateSetting(s => { s.newsTopic = topic; });
  if (topic === 'custom') { set.newsFeed.focus(); return; }
  askWidgetAccess('news', () => refreshWidget('news', true));
});
set.newsFeed.addEventListener('change', () => {
  const v = set.newsFeed.value.trim();
  updateSetting(s => { s.newsFeed = v ? normalizeUrl(v) : ''; });
  askWidgetAccess('news', () => refreshWidget('news', true));
});
set.stocks.addEventListener('change', () => {
  const on = set.stocks.checked;
  const apply = () => updateSetting(s => { s.showStocks = on; }) || refreshWidget('stocks');
  if (on) askWidgetAccess('stocks', ok => { if (!ok) toast('Chrome needs your OK for the Markets widget to read Yahoo Finance.'); apply(); });
  else apply();
});
set.stockSymbols.addEventListener('change', () => {
  const list = Widgets.parseSymbols(set.stockSymbols.value);
  set.stockSymbols.value = list.join(', ');
  updateSetting(s => { s.stocks = list; });
  refreshWidget('stocks', true);
});


// ---------------------------------------------------------------- games
// Progress and best scores live in one storage entry: { saves: {game: state}, stats: {game: {...}} }
let gameData = { saves: {}, stats: {} };
let gameSession = null;
const gameOverlay = $('#game-overlay');
const gameBanner = $('#game-banner');
const saveGameData = debounce(() => Store.set('games', gameData).catch(() => toast('Couldn’t save game progress.')), 400);
const flushGameData = () => Store.set('games', gameData).catch(() => {});

function openGame(id) {
  const def = Games.LIST[id];
  if (!def) return;
  if (gameSession) closeGame();
  hideMenu();
  $('#game-title').textContent = def.title;
  gameOverlay.style.setProperty('--game-color', def.color);
  const stage = $('#game-stage');
  stage.replaceChildren();
  $('#game-tools').replaceChildren();
  $('#game-status').replaceChildren();
  gameBanner.hidden = true;
  gameOverlay.hidden = false;
  const keys = [];
  const api = {
    stage,
    load: () => (gameData.saves[id] ? structuredClone(gameData.saves[id]) : null),
    save: st => { gameData.saves[id] = structuredClone(st); saveGameData(); },
    stats: () => gameData.stats[id] || {},
    setStats: obj => { gameData.stats[id] = { ...(gameData.stats[id] || {}), ...obj }; saveGameData(); },
    status: items => $('#game-status').replaceChildren(...items.map(([label, value]) =>
      h('div', { class: 'gs-item' }, h('span', { class: 'gs-label' }, label), h('span', { class: 'gs-value' }, value)))),
    tools: nodes => $('#game-tools').replaceChildren(...nodes),
    banner: ({ title, text, actions = [] }) => {
      gameBanner.replaceChildren(h('div', { class: 'band-inner game-banner-inner' },
        h('h3', {}, title), text ? h('p', {}, text) : null,
        h('div', { class: 'actions' }, actions.map(a => h('button', { type: 'button', class: 'btn' + (a.primary ? ' primary' : ''), onclick: a.run }, a.label)))));
      gameBanner.hidden = false;
      const first = gameBanner.querySelector('.btn.primary') || gameBanner.querySelector('.btn');
      if (first) first.focus({ preventScroll: true });
    },
    clearBanner: () => { gameBanner.hidden = true; },
    bannerOpen: () => !gameBanner.hidden,
    confirm: (text, label, run) => api.banner({ title: text, actions: [{ label, primary: true, run: () => { api.clearBanner(); run(); } }, { label: 'Cancel', run: () => api.clearBanner() }] }),
    onKey: fn => keys.push(fn),
    toast,
  };
  let instance = null;
  try {
    instance = Games.mount(id, api);
  } catch (err) {
    // a damaged save shouldn't lock you out of a game: start it fresh
    console.warn('Game failed to load; starting fresh.', err);
    delete gameData.saves[id];
    stage.replaceChildren();
    instance = Games.mount(id, api);
  }
  gameSession = { id, instance, keys };
  stage.focus({ preventScroll: true });
}
function closeGame() {
  if (!gameSession) return;
  try { gameSession.instance && gameSession.instance.destroy(); } catch (err) { console.warn(err); }
  gameSession = null;
  flushGameData();
  gameOverlay.hidden = true;
  $('#game-stage').replaceChildren();
}
$('#game-back').addEventListener('click', closeGame);
// after clicking a toolbar button, hand the keyboard back to the game (so Enter or Space doesn't press the button again)
$('#game-tools').addEventListener('click', () => setTimeout(() => { if (gameSession && gameBanner.hidden) $('#game-stage').focus({ preventScroll: true }); }, 0));
gameBanner.addEventListener('click', e => { if (e.target.closest('.btn')) setTimeout(() => { if (gameSession && gameBanner.hidden) $('#game-stage').focus({ preventScroll: true }); }, 0); });
document.addEventListener('keydown', e => {
  if (!gameSession || e.key === 'Escape') return;
  if (e.target.closest && e.target.closest('input, textarea, select')) return;
  gameSession.keys.forEach(fn => fn(e));
});
window.addEventListener('pagehide', () => { if (gameSession) { try { gameSession.instance.destroy(); } catch { /* closing anyway */ } } flushGameData(); });

// ---------------------------------------------------------------- search
function clearSearch() {
  searchInput.value = '';
  searchQuery = '';
  $('#search-hint').hidden = true;
  renderGrid();
}
searchInput.addEventListener('input', () => {
  searchQuery = searchInput.value;
  $('#search-hint').hidden = !searchQuery.trim();
  renderGrid();
  scroller.scrollLeft = 0;
});
searchInput.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.stopPropagation(); clearSearch(); searchInput.blur(); return; }
  if (e.key !== 'Enter') return;
  e.preventDefault();
  const q = searchInput.value.trim();
  if (!q) return;
  const first = grid.querySelector('.tile');
  const f = first && findTile(first.dataset.id);
  if (f && !e.shiftKey) {
    if (f.tile.type === 'folder') openFolder(f.tile.id);
    else openUrl(f.tile.url, e.ctrlKey || e.metaKey);
    return;
  }
  if (!/\s/.test(q) && /^[^.]+\.[a-z]{2,}(\S*)$/i.test(q)) { openUrl(normalizeUrl(q)); return; }
  webSearch(q);
});

// ---------------------------------------------------------------- global events
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (gameSession) {
      if (!gameBanner.hidden) gameBanner.hidden = true; // Esc only dismisses a message, never changes the game
      else closeGame();
      return;
    }
    if (!ctx.hidden) hideMenu();
    else if (zoomed) setZoom(false);
    else if (!ed.overlay.hidden) closeEditor();
    else if (!headlines.overlay.hidden) closeHeadlines();
    else if (!cal.overlay.hidden) closeOverlay(cal.overlay);
    else if (!tabsUI.overlay.hidden) closeTabsImport();
    else if (Music.isOpen()) Music.back();
    else if (!nx.overlay.hidden) closeExpanded();
    else if (!whatsNew.overlay.hidden) closeNews();
    else if (!bm.overlay.hidden) closeBookmarkImport();
    else if (!wp.overlay.hidden) closeGallery();
    else if (openFolderId) folderBack();
    else if (settingsPanel.classList.contains('open')) closeSettings();
    else if (searchInput.value) clearSearch();
    return;
  }
  if (gameSession) return;
  // the terminal: ` or Ctrl+` (or > in the search box)
  if (e.key === '`' && !e.altKey && !e.metaKey && !(e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) && !overlayOpen()) {
    e.preventDefault();
    if (Term.isOpen()) Term.close(); else Term.open();
    return;
  }
  if (keyNav(e)) return;
  // Like Windows 8: just start typing on Start to search
  if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
  if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
  if (!ed.overlay.hidden || !headlines.overlay.hidden || !cal.overlay.hidden || !whatsNew.overlay.hidden || !tabsUI.overlay.hidden || !nx.overlay.hidden || Music.isOpen() || !bm.overlay.hidden || !wp.overlay.hidden || openFolderId || settingsPanel.classList.contains('open') || !ctx.hidden) return;
  if (e.key === ' ') return;
  searchInput.focus();
});
document.addEventListener('pointerdown', e => { if (!ctx.hidden && !ctx.contains(e.target)) hideMenu(); });

// ---- keyboard: arrow keys move between tiles, Enter opens, Alt+1…9 open the first nine (hold Alt to see the numbers)
function overlayOpen() {
  return !ed.overlay.hidden || !headlines.overlay.hidden || !cal.overlay.hidden || !whatsNew.overlay.hidden || !tabsUI.overlay.hidden
    || !nx.overlay.hidden || Music.isOpen() || !bm.overlay.hidden || !wp.overlay.hidden || settingsPanel.classList.contains('open') || !ctx.hidden;
}
function navTiles() {
  const box = openFolderId ? $('#folder-grid') : grid;
  return [...box.querySelectorAll('.tile[data-id]')].filter(el => el.offsetParent && el.parentElement.closest('.tile') == null);
}
function moveFocus(dir) {
  const tilesHere = navTiles();
  if (!tilesHere.length) return;
  const cur = document.activeElement && document.activeElement.closest && document.activeElement.closest('.tile[data-id]');
  if (!cur || !tilesHere.includes(cur)) { focusTile(tilesHere[0]); return; }
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  let best = null, bestScore = Infinity;
  for (const el of tilesHere) {
    if (el === cur) continue;
    const q = el.getBoundingClientRect();
    const x = q.left + q.width / 2, y = q.top + q.height / 2;
    const dx = x - cx, dy = y - cy;
    const ahead = dir === 'ArrowRight' ? q.left >= r.right - 4 : dir === 'ArrowLeft' ? q.right <= r.left + 4 : dir === 'ArrowDown' ? q.top >= r.bottom - 4 : q.bottom <= r.top + 4;
    if (!ahead) continue;
    const along = Math.abs(dir === 'ArrowRight' || dir === 'ArrowLeft' ? dx : dy);
    const across = Math.abs(dir === 'ArrowRight' || dir === 'ArrowLeft' ? dy : dx);
    const score = along + across * 2.5;
    if (score < bestScore) { bestScore = score; best = el; }
  }
  if (best) focusTile(best);
}
function focusTile(el) {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: settings.animations ? 'smooth' : 'auto' });
}
function showKeys(on) {
  document.body.classList.toggle('show-keys', on);
  navTiles().forEach((el, i) => { if (on && i < 9) el.dataset.key = String(i + 1); else delete el.dataset.key; });
}
function keyNav(e) {
  if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return false;
  if (overlayOpen() || zoomed) return false;
  if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown'].includes(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    moveFocus(e.key);
    return true;
  }
  if (e.key === 'Alt' && !e.repeat) { showKeys(true); return true; }
  const n = /^Digit([1-9])$/.exec(e.code);
  if (n && e.altKey && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    const el = navTiles()[+n[1] - 1];
    showKeys(false);
    if (!el) return true;
    const f = findTile(el.dataset.id);
    if (f && f.tile.type === 'link') openUrl(f.tile.url, e.shiftKey);
    else el.click();
    return true;
  }
  return false;
}
document.addEventListener('keyup', e => { if (e.key === 'Alt') showKeys(false); });
window.addEventListener('blur', () => showKeys(false));
// > in the search box opens the terminal (anything typed after it runs there)
searchInput.addEventListener('input', () => {
  const v = searchInput.value;
  if (!v.startsWith('>')) return;
  searchInput.value = '';
  searchInput.dispatchEvent(new Event('input'));
  searchInput.blur();
  Term.open(v.slice(1).trim() || undefined);
});
// from the search box, the down arrow goes to the results
searchInput.addEventListener('keydown', e => { if (e.key === 'ArrowDown') { const first = navTiles()[0]; if (first) { e.preventDefault(); focusTile(first); } } });
window.addEventListener('blur', hideMenu);

scroller.addEventListener('wheel', e => {
  if (e.ctrlKey || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
  if (scroller.scrollWidth <= scroller.clientWidth) return;
  scroller.scrollLeft += e.deltaY;
  e.preventDefault();
}, { passive: false });

$('#btn-add').addEventListener('click', e => {
  const r = e.currentTarget.getBoundingClientRect();
  addMenu(r.right - 210, r.bottom + 6);
});
$('#btn-settings').addEventListener('click', openSettings);

bindTileEvents(grid, () => null);
bindTileEvents(folderGrid, () => openFolderId);
scroller.addEventListener('contextmenu', e => { if (!e.target.closest('.tile')) tileMenu(e, null); });

new ResizeObserver(debounce(() => { layoutGrid(); updateParallax(); }, 60)).observe(scroller);
window.addEventListener('resize', debounce(() => { if (openFolderId) renderFolder(); }, 120));

// ---- Windows 8 parallax: as the tiles scroll sideways, the wallpaper follows at a fraction of the speed
let parallaxQueued = false;
function parallaxOn() {
  return settings.parallax && settings.animations && !!settings.bg.image &&
    !matchMedia('(prefers-reduced-motion: reduce)').matches && scroller.scrollWidth > scroller.clientWidth + 4;
}
function updateParallax() {
  const bgEl = document.getElementById('bg');
  if (!parallaxOn()) {
    bgEl.classList.remove('parallax');
    bgEl.style.transform = '';
    return;
  }
  // the picture gets up to 15% extra width; scrolling end to end slides across all of it
  const extra = Math.round(Math.min(window.innerWidth * 0.15, 260));
  const max = scroller.scrollWidth - scroller.clientWidth;
  const t = Math.min(1, Math.max(0, scroller.scrollLeft / max));
  bgEl.style.setProperty('--px-extra', `${extra}px`);
  bgEl.classList.add('parallax');
  bgEl.style.transform = `translate3d(${-Math.round(t * extra)}px, 0, 0)`;
}
scroller.addEventListener('scroll', () => {
  if (parallaxQueued) return;
  parallaxQueued = true;
  requestAnimationFrame(() => { parallaxQueued = false; updateParallax(); });
}, { passive: true });
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', updateParallax);
setInterval(() => tickClock(), 1000);

// keep several open new-tab pages in sync
Store.onChange(changes => {
  if (changes.tiles && changes.tiles.newValue && stable(changes.tiles.newValue) !== stable(tiles) &&
      !recentSaves.includes(stable(changes.tiles.newValue))) {
    tiles = sanitizeTiles(changes.tiles.newValue);
    renderGrid();
    if (openFolderId) renderFolder();
  }
  if (changes.games && !gameSession && changes.games.newValue) {
    gameData = { saves: changes.games.newValue.saves || {}, stats: changes.games.newValue.stats || {} };
  }
  if (changes.settings && changes.settings.newValue && stable(changes.settings.newValue) !== stable(settings) &&
      !recentSettings.includes(stable(changes.settings.newValue))) {
    settings = mergeSettings(changes.settings.newValue);
    applySettings();
    refreshWidgets();
    if (settingsPanel.classList.contains('open')) syncSettingsUI();
  }
});

// ---------------------------------------------------------------- toast
let toastTimer = null;
function toast(msg, action, ms = 5000) {
  const t = $('#toast');
  t.replaceChildren(h('span', {}, msg));
  for (const a of [].concat(action || [])) t.append(h('button', { type: 'button', onclick: () => { a.run(); t.classList.remove('show'); } }, a.label));
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}

// ---------------------------------------------------------------- start
(async function init() {
  await load();
  I18N.setLang(I18N.resolve(settings.lang));
  if (rollNotes()) saveTilesSoon(); // repeating notes whose time passed while Chrome was closed
  checkAlarms();
  Music.init();
  if (hasChrome && chrome.permissions && chrome.permissions.onAdded) {
    chrome.permissions.onAdded.addListener(checkAlarms);
    chrome.permissions.onRemoved.addListener(checkAlarms);
  }
  await Feeds.loadCache();
  const storedGames = await Store.get('games', null);
  if (storedGames && typeof storedGames === 'object') gameData = { saves: storedGames.saves || {}, stats: storedGames.stats || {} };
  // 1.8.0 turned the flip on for everyone; from 1.8.1 it's off unless you switch it on (done once, so your choice sticks)
  if (!settings.flipDefaultOff) {
    settings.flipOpen = false;
    settings.flipDefaultOff = true;
    saveSettings();
  }
  // 1.24: the Music tile (once; delete it and it stays deleted, + → Music brings it back)
  if (!settings.musicAdded) {
    if (!everyTile().some(x => x.tile.type === 'music')) tiles.push({ id: uid(), type: 'music', title: 'Music', color: '#101010', size: 'large' });
    settings.musicAdded = true;
    saveTiles();
    saveSettings();
  }
  if (!settings.gamesAdded) {
    if (!everyTile().some(x => x.tile.type === 'game')) tiles.push(gamesFolder());
    settings.gamesAdded = true;
    settings.gamesAdded2 = true;
    settings.gamesAdded3 = true;
    saveTiles();
    saveSettings();
  }
  // 1.9: put the new games into the Games folder you already have (only once, and only if that folder still exists)
  if (!settings.gamesAdded2) {
    const have = new Set(everyTile().filter(x => x.tile.type === 'game').map(x => x.tile.game));
    const folder = everyTile().map(x => x.tile).find(t => t.type === 'folder' && t.children.some(c => c.type === 'game'));
    if (folder) NEW_IN_1_9.filter(g => !have.has(g)).forEach(g => folder.children.push(gameTile(g)));
    settings.gamesAdded2 = true;
    saveTiles();
    saveSettings();
  }
  // 1.12: the same for Cat Nap and Pairs
  if (!settings.gamesAdded3) {
    const have = new Set(everyTile().filter(x => x.tile.type === 'game').map(x => x.tile.game));
    const folder = everyTile().map(x => x.tile).find(t => t.type === 'folder' && t.children.some(c => c.type === 'game'));
    if (folder) NEW_IN_1_12.filter(g => !have.has(g)).forEach(g => folder.children.push(gameTile(g)));
    settings.gamesAdded3 = true;
    saveTiles();
    saveSettings();
  }
  applySettings();
  renderGrid();
  document.body.classList.add('ready');
  if (settings.animations) requestAnimationFrame(() => entrance(grid));
  refreshWeather();
  refreshFeeds();
  Sync.init({ collect: syncPayload, apply: useSyncedCopy, onStatus: renderSyncStatus }, await Store.get('syncOn', false));
  widgetCache = (await Store.get('widgetCache', null)) || { news: null, stocks: null };
  refreshWidgets();
  setInterval(() => refreshWidgets(), 60e3); // only refetches what's stale
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { refreshWidgets(); renderClosed(); } });
  renderClosed();
  if (hasChromeStorage) chrome.storage.local.remove('liveCache').catch(() => {}); // leftover from the live-tiles version
  if (!(await Store.get('tiles', null))) saveTiles();
  maybeShowNews(freshInstall);
  // opened from an alarm's notification: show that note
  const m = /^#note=(.+)$/.exec(location.hash);
  if (m) { history.replaceState(null, '', location.pathname); setTimeout(() => revealNote(decodeURIComponent(m[1])), 400); }
  setTimeout(tidyPastEvents, 1500);
})();
