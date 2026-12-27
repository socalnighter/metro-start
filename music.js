'use strict';
/* Music: your own songs (a folder you choose) and internet radio, in the style of the Zune player.
   The library is read here and kept in this browser (music-db.js); the playing happens in music-engine.js, in Chrome's
   hidden page for extensions, so it keeps going when you leave Start. This file is the Music tile, the mini player in the
   bottom bar, and the player screens (artists, albums, songs, radio, now playing). Loaded before app.js; init() is called
   from app.js once Start is ready, and everything else uses app.js's helpers (h, toast, settings …) when it runs. */
const Music = (() => {
  const ACCENT = '#e3008c';
  const T = (s, v) => I18N.t(s, v);
  const ch = new BroadcastChannel('metro-music');
  let state = null; // the player's last report
  let lib = { tracks: [], albums: [], artists: [], byId: new Map(), loaded: false };
  let view = { pivot: 'albums', album: null, artist: null, now: false };
  let scanning = null; // { done, found }
  let needAccess = false;
  let hasFolder = false;
  const artUrls = new Map();
  let ui = null;

  // Stations everyone gets: listener-supported and public broadcasters with free public streams
  const STATIONS = [
    { id: 'rp-main', name: 'Radio Paradise', kind: 'Main mix · eclectic', tag: 'eclectic', color: '#e3008c', url: 'https://stream.radioparadise.com/aac-320' },
    { id: 'rp-mellow', name: 'Radio Paradise Mellow', kind: 'Mellow mix · chill', tag: 'chill', color: '#5d4037', url: 'https://stream.radioparadise.com/mellow-aac-320' },
    { id: 'soma-groove', name: 'Groove Salad', kind: 'SomaFM · ambient, downtempo', tag: 'chill', color: '#00796b', url: 'https://ice2.somafm.com/groovesalad-128-mp3' },
    { id: 'soma-drone', name: 'Drone Zone', kind: 'SomaFM · atmospheric', tag: 'chill', color: '#37474f', url: 'https://ice2.somafm.com/dronezone-128-mp3' },
    { id: 'kexp', name: 'KEXP 90.3', kind: 'Seattle · indie, eclectic', tag: 'eclectic', color: '#c8401a', url: 'https://kexp.streamguys1.com/kexp160.aac' },
    { id: 'fip', name: 'FIP', kind: 'Paris · eclectic', tag: 'eclectic', color: '#c2185b', url: 'https://icecast.radiofrance.fr/fip-hifi.aac' },
    { id: 'jazz24', name: 'Jazz24', kind: 'Seattle · jazz', tag: 'jazz', color: '#6a1b9a', url: 'https://live.amperwave.net/direct/ppm-jazz24aac256-ibc1' },
    { id: 'kusc', name: 'Classical California', kind: 'KUSC Los Angeles · classical', tag: 'classical', color: '#1565c0', url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/KUSCAAC96.aac' },
    { id: 'wqxr', name: 'WQXR', kind: 'New York · classical', tag: 'classical', color: '#2e7d32', url: 'https://stream.wqxr.org/wqxr' },
  ];
  const myStations = () => (Array.isArray(settings.radioStations) ? settings.radioStations : []);
  let radioFilter = 'all';

  // ---------- talking to the player
  const extension = () => typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.id && chrome.offscreen;
  let engineP = null;
  function engine() {
    if (engineP) return engineP;
    engineP = (async () => {
      if (extension()) {
        try {
          const has = chrome.offscreen.hasDocument ? await chrome.offscreen.hasDocument()
            : (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0;
          if (!has) {
            const ready = waitFor('ready', 4000);
            await chrome.offscreen.createDocument({ url: 'offscreen.html', reasons: ['AUDIO_PLAYBACK'], justification: 'Plays the music and radio you choose in Metro Start, so it keeps playing after you leave the new tab page.' });
            await ready;
          }
        } catch (e) {
          if (!/single offscreen|already/i.test(String(e && e.message))) { engineP = null; throw e; }
        }
      } else if (typeof MusicEngine === 'undefined') { // opened as a plain page: play here
        await new Promise((resolve, reject) => { const s = document.createElement('script'); s.src = 'music-engine.js'; s.onload = resolve; s.onerror = reject; document.body.append(s); });
        await waitFor('ready', 2000);
      }
    })();
    engineP.catch(() => { engineP = null; });
    return engineP;
  }
  function waitFor(type, ms) {
    return new Promise(resolve => {
      const t = setTimeout(done, ms);
      function done() { clearTimeout(t); ch.removeEventListener('message', on); resolve(); }
      function on(e) { if (e.data && e.data.type === type) done(); }
      ch.addEventListener('message', on);
    });
  }
  async function cmd(name, data = {}) {
    await engine();
    ch.postMessage({ type: 'cmd', cmd: name, ...data });
  }
  ch.addEventListener('message', e => {
    const m = e.data || {};
    if (m.type !== 'state') return;
    // the player's report says nothing about the files; if it couldn't open a song, Chrome needs the person's OK
    state = m;
    if (m.needAccess) needAccess = true;
    paint();
  });
  // the player isn't running yet (Chrome just started, or nothing played): show where things were left
  async function lastState() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('metro:musicState') || 'null'); } catch { saved = null; }
    if (!saved || !saved.queue || !saved.queue[saved.index]) return null;
    return { type: 'state', kind: saved.kind, index: saved.index, queueLength: saved.queue.length, current: saved.queue[saved.index], upNext: [], playing: false, position: saved.position || 0, duration: saved.queue[saved.index].duration || 0, shuffle: saved.shuffle, repeat: saved.repeat, volume: saved.volume ?? 1 };
  }

  // ---------- the library
  const hash = s => { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return (x >>> 0).toString(36); };
  const albumKey = t => `${(t.albumArtist || '').toLowerCase()}\u0001${(t.album || '').toLowerCase()}`;
  function build(tracks) {
    const albums = new Map(), artists = new Map();
    for (const t of tracks) {
      const k = albumKey(t);
      let a = albums.get(k);
      if (!a) { a = { key: k, title: t.album, artist: t.albumArtist, year: t.year, art: t.art, tracks: [] }; albums.set(k, a); }
      if (!a.art && t.art) a.art = t.art;
      if (!a.year && t.year) a.year = t.year;
      a.tracks.push(t);
      const ak = (t.albumArtist || '').toLowerCase();
      let r = artists.get(ak);
      if (!r) { r = { key: ak, name: t.albumArtist, albums: new Set(), tracks: [] }; artists.set(ak, r); }
      r.albums.add(a);
      r.tracks.push(t);
    }
    const byName = (x, y) => String(x).localeCompare(String(y), undefined, { sensitivity: 'base', numeric: true });
    for (const a of albums.values()) a.tracks.sort((x, y) => (x.disc - y.disc) || (x.track - y.track) || byName(x.title, y.title));
    const albumList = [...albums.values()].sort((x, y) => byName(x.title, y.title));
    const artistList = [...artists.values()].map(r => ({ ...r, albums: [...r.albums].sort((x, y) => (x.year || 9999) - (y.year || 9999) || byName(x.title, y.title)) })).sort((x, y) => byName(x.name, y.name));
    const songs = [...tracks].sort((x, y) => byName(x.title, y.title));
    lib = { tracks: songs, albums: albumList, artists: artistList, byId: new Map(tracks.map(t => [t.id, t])), loaded: true };
  }
  async function loadLibrary() {
    try {
      const [tracks, root] = await Promise.all([MusicDB.all('tracks'), MusicDB.get('kv', 'root')]);
      hasFolder = !!root;
      if (root && root.queryPermission) needAccess = (await root.queryPermission({ mode: 'read' })) !== 'granted';
      build(tracks);
    } catch (e) { console.warn('Metro Start music library:', e); build([]); }
  }
  const supported = () => typeof window.showDirectoryPicker === 'function';
  async function chooseFolder() {
    if (!supported()) { toast(T('Choosing a music folder needs Chrome on a computer.')); return; }
    let root;
    try { root = await window.showDirectoryPicker({ id: 'metro-music', mode: 'read' }); } catch { return; } // cancelled
    await MusicDB.put('kv', root, 'root');
    hasFolder = true;
    needAccess = false;
    await scan(root);
  }
  async function allowAccess() {
    const root = await MusicDB.get('kv', 'root');
    if (!root) return chooseFolder();
    const ok = (await root.requestPermission({ mode: 'read' })) === 'granted';
    needAccess = !ok;
    paint();
    if (ok && state && state.needAccess) cmd('retry');
    return ok;
  }
  async function rescan() {
    const root = await MusicDB.get('kv', 'root');
    if (!root) return chooseFolder();
    if (root.queryPermission && (await root.queryPermission({ mode: 'read' })) !== 'granted' && !(await allowAccess())) return;
    await scan(root);
  }
  async function thumb(blob) {
    try {
      const bmp = await createImageBitmap(blob);
      const s = Math.min(1, 400 / Math.max(bmp.width, bmp.height));
      const c = new OffscreenCanvas(Math.max(1, Math.round(bmp.width * s)), Math.max(1, Math.round(bmp.height * s)));
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      return await c.convertToBlob({ type: 'image/jpeg', quality: 0.86 });
    } catch { return null; }
  }
  const COVER = /^(cover|folder|front|album|albumart(small|large)?)\.(jpe?g|png|webp)$/i;
  async function scan(root) {
    if (scanning) return;
    scanning = { done: 0, found: 0 };
    paint();
    const old = new Map((await MusicDB.all('tracks')).map(t => [t.path, t]));
    const haveArt = new Set(await MusicDB.keys('art'));
    const seen = new Set();
    let batch = [];
    const flush = async () => { if (batch.length) { await MusicDB.putMany('tracks', batch); batch = []; } };
    async function walk(dir, prefix, depth) {
      if (depth > 12) return;
      const files = [], dirs = [];
      let folderArt = null;
      for await (const [name, handle] of dir.entries()) {
        if (name.startsWith('.')) continue;
        if (handle.kind === 'directory') dirs.push([name, handle]);
        else if (MusicTags.AUDIO.test(name)) files.push([name, handle]);
        else if (COVER.test(name)) folderArt = handle;
      }
      scanning.found += files.length;
      for (const [name, handle] of files) {
        const path = prefix + name;
        seen.add(path);
        try {
          const file = await handle.getFile();
          const was = old.get(path);
          if (was && was.size === file.size && was.mtime === file.lastModified) { scanning.done++; continue; }
          const tags = await MusicTags.read(file, path);
          const t = { id: hash(path) + hash(path.split('').reverse().join('')), path, title: tags.title, artist: tags.artist, albumArtist: tags.albumArtist, album: tags.album, track: tags.track, disc: tags.disc, genre: tags.genre, year: tags.year, duration: tags.duration || (was && was.duration) || 0, size: file.size, mtime: file.lastModified, art: '' };
          const artKey = 'art:' + hash(albumKey(t));
          if (haveArt.has(artKey)) t.art = artKey;
          else {
            const src = tags.picture ? new Blob([tags.picture.data], { type: tags.picture.mime }) : folderArt ? await folderArt.getFile() : null;
            const small = src && (await thumb(src));
            if (small) { await MusicDB.put('art', small, artKey); haveArt.add(artKey); t.art = artKey; }
          }
          batch.push(t);
          if (batch.length >= 100) await flush();
        } catch (e) { console.warn('Metro Start music: skipped', path, e); }
        scanning.done++;
        if (scanning.done % 25 === 0) paintScan();
      }
      for (const [name, handle] of dirs) await walk(handle, prefix + name + '/', depth + 1);
    }
    try {
      await walk(root, '', 0);
      await flush();
      const gone = [...old.keys()].filter(p => !seen.has(p)).map(p => old.get(p).id);
      if (gone.length) await MusicDB.delMany('tracks', gone);
    } catch (e) {
      console.warn('Metro Start music scan:', e);
      toast(T('Couldn’t read all of the music folder.'));
    }
    scanning = null;
    await loadLibrary();
    paint();
    toast(lib.tracks.length === 1 ? T('Your music: 1 song') : T('Your music: {n} songs', { n: lib.tracks.length }));
  }
  // the library from a list of files, for testing and for browsers without folder access
  async function addTracksForTest(records, arts) {
    for (const [k, blob] of Object.entries(arts || {})) await MusicDB.put('art', blob, k);
    await MusicDB.putMany('tracks', records);
    await loadLibrary();
    paint();
  }

  // ---------- pictures
  async function artUrl(key) {
    if (!key) return '';
    if (artUrls.has(key)) return artUrls.get(key);
    const p = MusicDB.get('art', key).then(b => (b ? URL.createObjectURL(b) : '')).catch(() => '');
    artUrls.set(key, p);
    return p;
  }
  // a cover: the picture once it's read, a colored square with the album's initial before that or without one
  function cover(key, label, size, cls = '') {
    const tint = ['#0b3954', '#4a148c', '#006064', '#bf360c', '#1a237e', '#880e4f', '#263238', '#1b5e20'][parseInt(hash(label || '?'), 36) % 8];
    const el = h('div', { class: 'mu-cover ' + cls, style: { background: tint, width: size ? size + 'px' : null, height: size ? size + 'px' : null }, 'aria-hidden': 'true' },
      h('span', { class: 'mu-cover-letter' }, (label || '♪').trim().charAt(0).toUpperCase()));
    if (key) artUrl(key).then(u => { if (u) { el.replaceChildren(h('img', { src: u, alt: '', loading: 'lazy', decoding: 'async' })); } });
    return el;
  }

  // ---------- playing things
  const ref = t => ({ id: t.id, path: t.path, title: t.title, artist: t.artist, album: t.album, art: t.art, duration: t.duration });
  function playList(list, index = 0, shuffle) {
    if (!list.length) return;
    if (needAccess) { allowAccess().then(ok => { if (ok) playList(list, index, shuffle); }); return; }
    cmd('play', { queue: list.map(ref), index, kind: 'library', ...(shuffle != null ? { shuffle } : {}) });
  }
  const shuffleAll = () => playList(lib.tracks, -1, true);
  function playStation(s) { cmd('play', { queue: [{ id: s.id, name: s.name, kind: s.kind || T('Radio'), url: s.url, color: s.color }], index: 0, kind: 'radio' }); }
  function toggle() {
    if (!state || !state.current) { if (lib.tracks.length) shuffleAll(); else openPlayer(); return; }
    if (state.kind === 'library' && needAccess) { allowAccess().then(ok => { if (ok) cmd('toggle'); }); return; }
    cmd('toggle');
  }
  const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const isLive = () => state && state.kind === 'radio';
  const nowTitle = () => (!state || !state.current ? '' : isLive() ? state.current.name : state.current.title);
  const nowArtist = () => (!state || !state.current ? '' : isLive() ? state.current.kind : state.current.artist);

  // ---------- icons
  const I = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5.5" y="4" width="4.5" height="16"/><rect x="14" y="4" width="4.5" height="16"/></svg>',
    stop: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5.5" y="5.5" width="13" height="13"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M5 5l10 7-10 7z"/><rect x="16.5" y="5" width="2.5" height="14"/></svg>',
    prev: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 5 9 12l10 7z"/><rect x="5" y="5" width="2.5" height="14"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/></svg>',
    radio: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19 5a10 10 0 0 1 0 14M5 19A10 10 0 0 1 5 5"/></svg>',
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M11 5 6 9H3v6h3l5 4zM15.5 8.5a5 5 0 0 1 0 7"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7.5V18a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1h-8l-2-2.5H4a1 1 0 0 0-1 1z"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  };
  const iconBtn = (icon, label, onclick, cls = '') => h('button', { type: 'button', class: 'mu-icon ' + cls, 'aria-label': T(label), title: T(label), html: I[icon], onclick });

  // ---------- the Music tile
  function tileEl(t, { draggable = true, preview = false } = {}) {
    const [cols, rows] = SIZES[t.size] || SIZES.large;
    const el = h('div', {
      class: `tile size-${t.size} music-tile`,
      style: { background: '#101010', ...(preview ? {} : { gridColumn: `span ${cols}`, gridRow: `span ${rows}` }) },
      dataset: preview ? {} : { id: t.id },
      draggable: draggable && !preview ? 'true' : 'false',
      tabindex: preview ? null : '0', role: preview ? null : 'button',
      'aria-label': T('Music'),
    });
    fillTile(el, t);
    return el;
  }
  function fillTile(el, t) {
    const cur = state && state.current;
    const kids = [];
    if (cur) {
      if (isLive()) kids.push(h('div', { class: 'mt-art mt-radio', style: { background: cur.color || ACCENT }, html: I.radio }));
      else kids.push(cover(cur.art, cur.album, 0, 'mt-art'));
      kids.push(h('div', { class: 'mt-shade' }));
      kids.push(h('div', { class: 'mt-text' },
        h('div', { class: 'mt-kicker' }, state.playing ? T('Now playing') : T('Paused')),
        h('div', { class: 'mt-title' }, nowTitle()),
        h('div', { class: 'mt-artist' }, nowArtist())));
      kids.push(h('button', { type: 'button', class: 'mt-play', 'aria-label': T(state.playing ? 'Pause' : 'Play'), title: T(state.playing ? 'Pause' : 'Play'), html: state.playing ? (isLive() ? I.stop : I.pause) : I.play }));
    } else {
      const covers = lib.albums.filter(a => a.art).slice(0, 4);
      if (covers.length === 4) kids.push(h('div', { class: 'mt-mosaic' }, ...covers.map(a => cover(a.art, a.title, 0))));
      else kids.push(h('div', { class: 'mt-empty', html: I.note }));
      kids.push(h('div', { class: 'mt-shade' }));
      kids.push(h('div', { class: 'mt-text' },
        h('div', { class: 'mt-title' }, lib.tracks.length ? T('Shuffle your music') : T('Your music and radio')),
        h('div', { class: 'mt-artist' }, lib.tracks.length ? (lib.tracks.length === 1 ? T('1 song') : T('{n} songs', { n: lib.tracks.length })) : T('Choose a folder or play a station'))));
      if (lib.tracks.length) kids.push(h('button', { type: 'button', class: 'mt-play', 'aria-label': T('Shuffle all'), title: T('Shuffle all'), html: I.shuffle }));
    }
    kids.push(h('span', { class: 'mt-label' }, h('span', { class: 'mt-label-icon', html: I.note }), t.title || T('Music')));
    el.replaceChildren(...kids);
    el.classList.toggle('playing', !!(state && state.playing));
  }
  function onTileClick(e, t, el) {
    e.preventDefault();
    if (e.target.closest('.mt-play')) { e.stopPropagation(); toggle(); return; }
    openPlayer(state && state.current ? 'now' : null);
  }
  function tileMenuItems(t) {
    const items = [{ label: 'Open music', action: () => openPlayer() }];
    if (state && state.current) items.push({ label: state.playing ? 'Pause' : 'Play', action: toggle });
    if (lib.tracks.length) items.push({ label: 'Shuffle all', action: shuffleAll });
    items.push({ label: 'Radio', action: () => openPlayer('radio') });
    return items;
  }

  // ---------- the mini player in the bottom bar
  function paintMini() {
    const box = document.getElementById('music-mini');
    if (!box) return;
    const cur = state && state.current;
    box.hidden = !cur || !ui || !ui.overlay.hidden;
    if (!cur) return;
    const dur = state.duration || 0;
    box.replaceChildren(
      h('button', { type: 'button', class: 'mm-open', onclick: () => openPlayer('now'), 'aria-label': T('Open now playing') },
        isLive() ? h('div', { class: 'mm-art mt-radio', style: { background: cur.color || ACCENT }, html: I.radio }) : cover(cur.art, cur.album, 46, 'mm-art'),
        h('span', { class: 'mm-text' }, h('span', { class: 'mm-title' }, nowTitle()), h('span', { class: 'mm-artist' }, nowArtist()),
          isLive() ? h('span', { class: 'mm-live' }, T('LIVE')) : h('span', { class: 'mm-bar' }, h('span', { style: { width: dur ? `${Math.min(100, (state.position / dur) * 100)}%` : '0' } })))),
      h('span', { class: 'mm-buttons' },
        isLive() ? '' : iconBtn('prev', 'Previous', () => cmd('prev')),
        iconBtn(state.playing ? (isLive() ? 'stop' : 'pause') : 'play', state.playing ? 'Pause' : 'Play', toggle, 'mm-toggle'),
        isLive() ? '' : iconBtn('next', 'Next', () => cmd('next'))));
  }

  // ---------- the player screens
  function openPlayer(where) {
    if (!ui) return;
    if (where === 'radio') { view = { pivot: 'radio', album: null, artist: null, now: false }; }
    else if (where === 'now' && state && state.current) view.now = true;
    else view.now = false;
    if (!lib.tracks.length && !scanning && where == null && !(state && state.current)) view.pivot = hasFolder ? 'albums' : 'radio';
    hideMenu();
    openOverlay(ui.overlay);
    paint();
    setTimeout(() => { const f = ui.overlay.querySelector(view.now ? '.mn-toggle' : '.mu-pivot.on'); if (f) f.focus({ preventScroll: true }); }, 60);
  }
  function closePlayer() { if (ui && !ui.overlay.hidden) { closeOverlay(ui.overlay); paintMini(); } }
  function back() {
    if (view.now) { view.now = false; paint(); return; }
    if (view.album && view.albumFromArtist) { view.album = null; view.albumFromArtist = false; paint(); return; }
    if (view.album || view.artist) { view.album = null; view.artist = null; paint(); return; }
    closePlayer();
  }
  let paintQueued = false;
  function paint() {
    if (paintQueued) return;
    paintQueued = true;
    requestAnimationFrame(() => {
      paintQueued = false;
      document.querySelectorAll('.tile.music-tile[data-id]').forEach(el => { const f = findTile(el.dataset.id); if (f) fillTile(el, f.tile); });
      paintMini();
      if (!ui || ui.overlay.hidden) return;
      if (view.now) paintNow(); else paintLibrary();
    });
  }
  function paintScan() {
    const bar = ui && ui.overlay.querySelector('.mu-scan');
    if (bar && scanning) bar.textContent = T('Reading your music… {a} of {b}', { a: scanning.done, b: scanning.found });
  }

  let lastLibKey = '';
  function paintLibrary() {
    ui.now.hidden = true;
    ui.lib.hidden = false;
    // the library itself only redraws when what it shows changes (not on every second of playback)
    const key = [view.pivot, view.album && view.album.key, view.artist && view.artist.key, lib.tracks.length, !!scanning, needAccess, hasFolder, radioFilter, myStations().length, state && state.current && (state.current.id), state && state.playing].join('|');
    paintBar();
    if (key === lastLibKey && !scanning) return;
    lastLibKey = key;
    const top = ui.body.scrollTop;
    const head = h('div', { class: 'mu-head' },
      h('div', { class: 'mu-topline' },
        h('button', { type: 'button', class: 'mu-back', onclick: back, html: I.back + `<span>${escapeText(view.album ? (view.albumFromArtist && view.artist ? view.artist.name : T('albums')) : view.artist ? T('artists') : T('Start'))}</span>` }),
        h('span', { class: 'mu-actions' },
          lib.tracks.length ? h('button', { type: 'button', class: 'mu-shuffle', onclick: shuffleAll, html: I.shuffle + `<span>${escapeText(T('shuffle all · {n} songs', { n: lib.tracks.length.toLocaleString(I18N.locale()) }))}</span>` }) : '',
          hasFolder ? iconBtn('folder', 'Music folder', e => folderMenu(e)) : '')),
      h('h1', { class: 'mu-h1' }, T('music')),
      h('nav', { class: 'mu-pivots', 'aria-label': T('Music sections') }, ...['artists', 'albums', 'songs', 'radio'].map(p =>
        h('button', { type: 'button', class: 'mu-pivot' + (view.pivot === p && !view.album && !view.artist ? ' on' : view.pivot === p ? ' on-dim' : ''), 'aria-pressed': String(view.pivot === p),
          onclick: () => { view = { pivot: p, album: null, artist: null, now: false }; ui.body.scrollTop = 0; paint(); } }, T(p)))));
    const content = h('div', { class: 'mu-content' });
    if (needAccess && hasFolder && view.pivot !== 'radio') content.append(h('div', { class: 'mu-notice' }, h('span', {}, T('Chrome needs your OK to play from your music folder again.')), h('button', { type: 'button', class: 'mu-btn', onclick: allowAccess }, T('Allow'))));
    if (scanning) content.append(h('div', { class: 'mu-scan', role: 'status' }, T('Reading your music… {a} of {b}', { a: scanning.done, b: scanning.found })));
    if (view.pivot === 'radio') content.append(radioView());
    else if (!lib.tracks.length) content.append(emptyView());
    else if (view.album) content.append(albumView(view.album));
    else if (view.artist) content.append(artistView(view.artist));
    else if (view.pivot === 'albums') content.append(albumsView());
    else if (view.pivot === 'artists') content.append(artistsView());
    else content.append(songsView(lib.tracks, true));
    ui.body.replaceChildren(head, content);
    ui.body.scrollTop = top;
  }
  const escapeText = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function emptyView() {
    if (!supported()) return h('div', { class: 'mu-empty' }, h('p', {}, T('Playing your own music needs Chrome on a computer. Radio works everywhere: see radio above.')));
    return h('div', { class: 'mu-empty' },
      h('div', { class: 'mu-empty-art', html: I.note }),
      h('h2', {}, T('Bring your music')),
      h('p', {}, T('Choose the folder where you keep your songs. Metro Start reads their titles, artists, albums and covers from the files. They stay on your computer.')),
      h('button', { type: 'button', class: 'mu-btn big', onclick: chooseFolder, html: I.folder + `<span>${escapeText(T('Choose your music folder'))}</span>` }),
      h('p', { class: 'mu-small' }, T('MP3, M4A, FLAC, OGG, Opus and WAV. Copy-protected songs can’t play.')));
  }
  function folderMenu(e) {
    const r = e.currentTarget.getBoundingClientRect();
    showMenu(r.left, r.bottom + 4, [
      { label: 'Look for new songs', action: rescan },
      { label: 'Choose another folder…', action: chooseFolder },
      '-',
      { label: 'Forget this folder', danger: true, action: async () => { await MusicDB.clear('tracks'); await MusicDB.clear('art'); await MusicDB.del('kv', 'root'); hasFolder = false; needAccess = false; await loadLibrary(); lastLibKey = ''; paint(); } },
    ]);
  }
  // long lists draw a screenful at a time
  function lazyList(container, items, make, step = 60) {
    let i = 0;
    const sentinel = h('div', { class: 'mu-sentinel' });
    const more = () => { const end = Math.min(items.length, i + step); for (; i < end; i++) container.append(make(items[i], i)); if (i >= items.length) sentinel.remove(); else container.append(sentinel); };
    more();
    if (i < items.length) new IntersectionObserver((es, ob) => { if (es.some(x => x.isIntersecting)) { more(); if (i >= items.length) ob.disconnect(); } }, { root: ui.body, rootMargin: '600px' }).observe(sentinel);
    return container;
  }
  function albumCard(a, onclick) {
    return h('button', { type: 'button', class: 'mu-album', onclick, title: `${a.title} · ${a.artist}` },
      cover(a.art, a.title, 0, 'mu-album-art'),
      h('span', { class: 'mu-album-title' }, a.title),
      h('span', { class: 'mu-album-artist' }, a.artist));
  }
  function albumsView() {
    const grid = h('div', { class: 'mu-albums' });
    return lazyList(grid, lib.albums, a => albumCard(a, () => { view.album = a; view.artist = null; ui.body.scrollTop = 0; paint(); }), 48);
  }
  function artistsView() {
    const list = h('div', { class: 'mu-artists' });
    return lazyList(list, lib.artists, r => h('button', { type: 'button', class: 'mu-artist', onclick: () => { view.artist = r; view.album = null; ui.body.scrollTop = 0; paint(); } },
      h('span', { class: 'mu-artist-name' }, r.name),
      h('span', { class: 'mu-artist-meta' }, `${r.albums.length === 1 ? T('1 album') : T('{n} albums', { n: r.albums.length })} · ${r.tracks.length === 1 ? T('1 song') : T('{n} songs', { n: r.tracks.length })}`)), 80);
  }
  function artistView(r) {
    const all = r.albums.flatMap(a => a.tracks);
    return h('div', { class: 'mu-detail' },
      h('h2', { class: 'mu-detail-title' }, r.name),
      h('div', { class: 'mu-detail-actions' },
        h('button', { type: 'button', class: 'mu-btn', onclick: () => playList(all, 0, false), html: I.play + `<span>${escapeText(T('play all'))}</span>` }),
        h('button', { type: 'button', class: 'mu-btn ghost', onclick: () => playList(all, -1, true), html: I.shuffle + `<span>${escapeText(T('shuffle'))}</span>` })),
      h('div', { class: 'mu-albums' }, ...r.albums.map(a => albumCard(a, () => { view.album = a; view.albumFromArtist = true; ui.body.scrollTop = 0; paint(); }))));
  }
  function albumView(a) {
    const total = a.tracks.reduce((s, t) => s + (t.duration || 0), 0);
    return h('div', { class: 'mu-detail mu-album-detail' },
      cover(a.art, a.title, 260, 'mu-detail-art'),
      h('div', { class: 'mu-detail-main' },
        h('h2', { class: 'mu-detail-title' }, a.title),
        h('div', { class: 'mu-detail-sub' }, [a.artist, a.year || '', `${a.tracks.length === 1 ? T('1 song') : T('{n} songs', { n: a.tracks.length })}${total ? ' · ' + fmt(total) : ''}`].filter(Boolean).join(' · ')),
        h('div', { class: 'mu-detail-actions' },
          h('button', { type: 'button', class: 'mu-btn', onclick: () => playList(a.tracks, 0, false), html: I.play + `<span>${escapeText(T('play'))}</span>` }),
          h('button', { type: 'button', class: 'mu-btn ghost', onclick: () => playList(a.tracks, -1, true), html: I.shuffle + `<span>${escapeText(T('shuffle'))}</span>` })),
        songsView(a.tracks, false)));
  }
  function songsView(list, showAlbum) {
    const box = h('div', { class: 'mu-songs' + (showAlbum ? ' wide' : '') });
    const playingId = state && state.kind === 'library' && state.current && state.current.id;
    return lazyList(box, list, (t, i) => {
      const row = h('div', { class: 'mu-song' + (t.id === playingId ? ' now' : ''), role: 'listitem' },
        h('button', { type: 'button', class: 'mu-song-main', onclick: () => playList(list, i, false), title: T('Play {x}', { x: t.title }) },
          h('span', { class: 'mu-song-num' }, t.id === playingId ? h('span', { class: 'mu-eq', 'aria-label': T('Now playing') }, h('i'), h('i'), h('i')) : showAlbum ? '' : String(t.track || i + 1)),
          h('span', { class: 'mu-song-title' }, t.title),
          showAlbum ? h('span', { class: 'mu-song-artist' }, t.artist) : t.artist !== t.albumArtist ? h('span', { class: 'mu-song-artist' }, t.artist) : '',
          showAlbum ? h('span', { class: 'mu-song-album' }, t.album) : '',
          h('span', { class: 'mu-song-time' }, t.duration ? fmt(t.duration) : '')),
        h('button', { type: 'button', class: 'mu-song-more', 'aria-label': T('More for {x}', { x: t.title }), title: T('More'), html: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>',
          onclick: e => { const r = e.currentTarget.getBoundingClientRect(); showMenu(r.left - 140, r.bottom + 4, [
            { label: 'Play next', action: () => { cmd('playNext', { items: [ref(t)] }); toast(T('Plays next: {x}', { x: t.title })); } },
            { label: 'Add to queue', action: () => { cmd('enqueue', { items: [ref(t)] }); toast(T('Added to the queue: {x}', { x: t.title })); } },
            { label: 'Go to album', action: () => { const a = lib.albums.find(x => x.key === albumKey(t)); if (a) { view.album = a; view.artist = null; view.now = false; paint(); } } },
            { label: 'Go to artist', action: () => { const r2 = lib.artists.find(x => x.key === (t.albumArtist || '').toLowerCase()); if (r2) { view.artist = r2; view.album = null; view.pivot = 'artists'; view.now = false; paint(); } } },
          ]); } }));
      return row;
    }, 120);
  }
  function radioView() {
    const all = [...STATIONS.map(s => ({ ...s, preset: true })), ...myStations().map(s => ({ ...s, tag: 'mine', color: s.color || '#455a64' }))];
    const shown = radioFilter === 'all' ? all : all.filter(s => s.tag === radioFilter);
    const playingId = isLive() && state.current && state.current.id;
    const filters = h('div', { class: 'mu-filters' }, ...['all', 'chill', 'eclectic', 'jazz', 'classical', 'mine'].map(f =>
      h('button', { type: 'button', class: 'mu-filter' + (radioFilter === f ? ' on' : ''), 'aria-pressed': String(radioFilter === f), onclick: () => { radioFilter = f; paint(); } }, T(f === 'mine' ? 'my stations' : f))));
    const grid = h('div', { class: 'mu-stations' });
    for (const s of shown) {
      const on = s.id === playingId;
      grid.append(h('div', { class: 'mu-station' + (on ? ' on' : ''), style: { background: s.color } },
        h('button', { type: 'button', class: 'mu-station-main', onclick: () => (on && state.playing ? cmd('toggle') : playStation(s)), 'aria-label': on && state.playing ? T('Stop {x}', { x: s.name }) : T('Play {x}', { x: s.name }) },
          on ? h('span', { class: 'mu-live' }, h('i'), state.playing ? (state.buffering ? T('TUNING IN…') : T('LIVE · PLAYING')) : T('PAUSED')) : h('span', { class: 'mu-station-icon', html: I.radio }),
          h('span', { class: 'mu-station-name' }, s.name),
          h('span', { class: 'mu-station-kind' }, s.kind || hostOf(s.url))),
        on && state.error ? h('span', { class: 'mu-station-err' }, T('This station isn’t playing right now.')) : '',
        s.preset ? '' : h('button', { type: 'button', class: 'mu-station-x', 'aria-label': T('Remove {x}', { x: s.name }), title: T('Remove'), html: I.x,
          onclick: () => { const before = myStations(); updateSetting(st => { st.radioStations = before.filter(x => x.id !== s.id); }); lastLibKey = ''; paint(); toast(T('Removed {x}', { x: s.name }), { label: T('Undo'), run: () => { updateSetting(st => { st.radioStations = before; }); lastLibKey = ''; paint(); } }); } })));
    }
    grid.append(addStationCard());
    return h('div', {}, filters, grid, h('p', { class: 'mu-small mu-radio-note' }, T('Stations play straight from each broadcaster. Support the ones you enjoy.')));
  }
  function addStationCard() {
    const card = h('form', { class: 'mu-station mu-add' });
    const name = h('input', { class: 'text', placeholder: T('Station name'), 'aria-label': T('Station name'), maxlength: '60' });
    const url = h('input', { class: 'text', placeholder: 'https://…', 'aria-label': T('Stream address'), inputmode: 'url', maxlength: '500' });
    card.append(h('span', { class: 'mu-station-icon', html: I.plus }), h('span', { class: 'mu-station-name' }, T('Add a station')), name, url,
      h('button', { type: 'submit', class: 'mu-btn small' }, T('Add')));
    card.addEventListener('keydown', e => e.stopPropagation());
    card.addEventListener('submit', e => {
      e.preventDefault();
      const u = url.value.trim();
      if (!/^https:\/\/[^\s]+$/i.test(u)) { toast(T(/^http:/i.test(u) ? 'Use the station’s https:// address: Chrome won’t play plain http:// here.' : 'Paste the station’s stream address, starting with https://')); url.focus(); return; }
      const s = { id: 'my-' + uid(), name: name.value.trim().slice(0, 60) || prettyName(u), url: u, kind: hostOf(u) };
      updateSetting(st => { st.radioStations = [...myStations(), s].slice(-50); });
      radioFilter = 'mine';
      lastLibKey = '';
      paint();
      playStation(s);
    });
    return card;
  }

  // the playing bar along the bottom of the library
  function paintBar() {
    const cur = state && state.current;
    ui.bar.hidden = !cur;
    if (!cur) return;
    const dur = state.duration || 0;
    ui.bar.replaceChildren(
      h('button', { type: 'button', class: 'mb-open', onclick: () => { view.now = true; paint(); }, 'aria-label': T('Open now playing') },
        isLive() ? h('div', { class: 'mb-art mt-radio', style: { background: cur.color || ACCENT }, html: I.radio }) : cover(cur.art, cur.album, 44, 'mb-art'),
        h('span', { class: 'mb-text' }, h('span', { class: 'mb-title' }, nowTitle()), h('span', { class: 'mb-artist' }, nowArtist())),
        h('span', { class: 'mb-time' }, isLive() ? T('LIVE') : `${fmt(state.position)} / ${fmt(dur)}`, ' · ', T('now playing ›'))),
      h('span', { class: 'mb-buttons' },
        isLive() ? '' : iconBtn('prev', 'Previous', () => cmd('prev')),
        iconBtn(state.playing ? (isLive() ? 'stop' : 'pause') : 'play', state.playing ? 'Pause' : 'Play', toggle),
        isLive() ? '' : iconBtn('next', 'Next', () => cmd('next'))));
  }

  // ---------- now playing
  let nowKey = '';
  function paintNow() {
    ui.lib.hidden = true;
    ui.now.hidden = false;
    const cur = state && state.current;
    if (!cur) { view.now = false; paintLibrary(); return; }
    const key = [cur.id, isLive(), state.index, state.queueLength, (state.upNext || []).map(u => u.id).join(), state.shuffle, state.repeat].join('|');
    if (key !== nowKey) {
      nowKey = key;
      const big = isLive() ? cur.name : cur.artist;
      ui.now.replaceChildren(
        h('div', { class: 'mn-bg', 'aria-hidden': 'true' }, isLive() ? h('div', { class: 'mn-bg-color', style: { background: cur.color || ACCENT } }) : cover(cur.art, cur.album, 0, 'mn-bg-art')),
        h('div', { class: 'mn-dim', 'aria-hidden': 'true' }),
        h('div', { class: 'mn-big', 'aria-hidden': 'true' }, String(big || '').toLowerCase()),
        h('div', { class: 'mn-top' },
          h('button', { type: 'button', class: 'mu-back', onclick: back, html: I.back + `<span>${escapeText(T('music'))}</span>` }),
          h('span', { class: 'mn-kicker' }, T(isLive() ? 'radio' : 'now playing'))),
        h('div', { class: 'mn-main' },
          isLive() ? h('div', { class: 'mn-art mt-radio', style: { background: cur.color || ACCENT }, html: I.radio }) : cover(cur.art, cur.album, 0, 'mn-art'),
          h('div', { class: 'mn-info' },
            h('h2', { class: 'mn-title' }, nowTitle()),
            h('div', { class: 'mn-sub' }, isLive() ? (cur.kind || '') : [cur.artist, cur.album].filter(Boolean).join(' · ')),
            isLive() ? h('div', { class: 'mn-live' }, h('i'), T('LIVE')) : h('div', { class: 'mn-seek' },
              h('input', { type: 'range', class: 'mn-range', min: '0', max: '1000', value: '0', 'aria-label': T('Position in the song'),
                oninput: e => { const d = state.duration || 0; ui.now.querySelector('.mn-pos').textContent = fmt((e.target.value / 1000) * d); },
                onchange: e => cmd('seek', { to: (e.target.value / 1000) * (state.duration || 0) }) }),
              h('div', { class: 'mn-times' }, h('span', { class: 'mn-pos' }, '0:00'), h('span', { class: 'mn-dur' }, '0:00'))),
            h('div', { class: 'mn-controls' },
              isLive() ? '' : iconBtn('shuffle', state.shuffle ? 'Shuffle is on' : 'Shuffle is off', () => cmd('shuffle'), 'mn-small' + (state.shuffle ? ' on' : '')),
              isLive() ? '' : iconBtn('prev', 'Previous', () => cmd('prev'), 'mn-ring'),
              iconBtn(state.playing ? (isLive() ? 'stop' : 'pause') : 'play', state.playing ? 'Pause' : 'Play', toggle, 'mn-toggle'),
              isLive() ? '' : iconBtn('next', 'Next', () => cmd('next'), 'mn-ring'),
              isLive() ? '' : h('button', { type: 'button', class: 'mu-icon mn-small' + (state.repeat !== 'off' ? ' on' : ''), 'aria-label': T(state.repeat === 'one' ? 'Repeat one' : state.repeat === 'all' ? 'Repeat all' : 'Repeat is off'), title: T(state.repeat === 'one' ? 'Repeat one' : state.repeat === 'all' ? 'Repeat all' : 'Repeat is off'), onclick: () => cmd('repeat'), html: I.repeat + (state.repeat === 'one' ? '<b class="mn-one">1</b>' : '') }),
              h('span', { class: 'mn-vol' }, h('span', { class: 'mn-vol-icon', html: I.vol }),
                h('input', { type: 'range', class: 'mn-volume', min: '0', max: '100', value: String(Math.round((state.volume ?? 1) * 100)), 'aria-label': T('Volume'), oninput: e => cmd('volume', { value: e.target.value / 100 }) })))),
          isLive() ? h('div', { class: 'mn-next' }) : h('div', { class: 'mn-next' },
            h('div', { class: 'mn-next-h' }, T('up next')),
            ...(state.upNext || []).map(u => h('button', { type: 'button', class: 'mn-next-item', onclick: () => cmd('jump', { index: u.queueIndex }) }, h('span', { class: 'mn-next-title' }, u.title), h('span', { class: 'mn-next-meta' }, `${u.artist}${u.duration ? ' · ' + fmt(u.duration) : ''}`))),
            state.queueLength - state.index - 1 > (state.upNext || []).length ? h('div', { class: 'mn-next-more' }, T('+ {n} more in the queue', { n: state.queueLength - state.index - 1 - (state.upNext || []).length })) : '',
            !(state.upNext || []).length ? h('div', { class: 'mn-next-more' }, T('Nothing after this song.')) : '')));
    }
    // the parts that change every second
    const d = state.duration || 0;
    const range = ui.now.querySelector('.mn-range');
    if (range && document.activeElement !== range) { range.value = d ? String(Math.round((state.position / d) * 1000)) : '0'; ui.now.querySelector('.mn-pos').textContent = fmt(state.position); }
    const dur = ui.now.querySelector('.mn-dur'); if (dur) dur.textContent = fmt(d);
    const tg = ui.now.querySelector('.mn-toggle');
    if (tg) { const lbl = T(state.playing ? 'Pause' : 'Play'); tg.innerHTML = state.playing ? (isLive() ? I.stop : I.pause) : I.play; tg.setAttribute('aria-label', lbl); tg.title = lbl; }
    const lv = ui.now.querySelector('.mn-live'); if (lv) lv.lastChild.textContent = state.playing ? (state.buffering ? T('TUNING IN…') : T('LIVE')) : T('PAUSED');
    ui.now.classList.toggle('playing', !!state.playing);
  }

  // ---------- start
  async function init() {
    const overlay = document.getElementById('music-overlay');
    ui = { overlay, lib: overlay.querySelector('.mu-lib'), body: overlay.querySelector('.mu-body'), bar: overlay.querySelector('.mu-bar'), now: overlay.querySelector('.mu-now') };
    overlay.addEventListener('keydown', e => {
      if (e.target.closest('input, textarea, select, form')) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); back(); }
      else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); toggle(); }
    });
    await loadLibrary();
    if (!state) state = await lastState();
    if (extension()) {
      try {
        const has = chrome.offscreen.hasDocument ? await chrome.offscreen.hasDocument() : false;
        if (has) { engineP = Promise.resolve(); ch.postMessage({ type: 'cmd', cmd: 'hello' }); }
      } catch { /* fine */ }
    }
    paint();
  }
  const isOpen = () => !!ui && !ui.overlay.hidden;

  return { init, tileEl, onTileClick, tileMenuItems, openPlayer, closePlayer, back, isOpen, toggle, chooseFolder, STATIONS, _lib: () => lib, _state: () => state, _view: () => view, _addTracksForTest: addTracksForTest, _scan: scan, _cmd: cmd, _build: build };
})();
