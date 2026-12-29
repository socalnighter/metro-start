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
    { id: 'kiis', name: '102.7 KIIS FM', kind: 'Los Angeles · pop, hits', tag: 'pop', color: '#d80073', url: 'https://stream.revma.ihrhls.com/zc185' },
    { id: 'alt987', name: 'ALT 98.7', kind: 'Los Angeles · alternative rock', tag: 'rock', color: '#c43f00', url: 'https://stream.revma.ihrhls.com/zc201' },
    { id: 'kfi', name: 'KFI AM 640', kind: 'Los Angeles · news, talk', tag: 'talk', color: '#a20025', url: 'https://stream.revma.ihrhls.com/zc177' },
  ];
  const FILTERS = ['all', 'pop', 'rock', 'chill', 'eclectic', 'jazz', 'classical', 'talk', 'mine'];
  // stations you add get a Metro colour of their own instead of grey
  const PALETTE = ['#0063b1', '#008a00', '#e51400', '#6a00ff', '#00897b', '#c43f00', '#8e24aa', '#0050ef', '#a20025', '#825a2c', '#d80073', '#5b6b4e'];
  const colorFor = name => { let h = 0; for (const c of String(name)) h = (h * 31 + c.codePointAt(0)) >>> 0; return PALETTE[h % PALETTE.length]; };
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
    clock = { pos: m.position || 0, at: performance.now(), playing: !!m.playing && !m.buffering };
    if (m.needAccess) needAccess = true;
    paint();
  });
  // the player reports about once a second; in between, count on from the last report (for lyrics)
  let clock = { pos: 0, at: 0, playing: false };
  const nowPos = () => clock.pos + (clock.playing ? (performance.now() - clock.at) / 1000 : 0);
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
      if (!a) { a = { key: k, title: t.album, artist: t.albumArtist, year: t.year, genre: t.genre, art: t.art, tracks: [] }; albums.set(k, a); }
      if (!a.art && t.art) a.art = t.art;
      if (!a.year && t.year) a.year = t.year;
      if (!a.genre && t.genre) a.genre = t.genre;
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
    if (view.album) view.album = albumList.find(x => x.key === view.album.key) || view.album;
    if (view.artist) view.artist = artistList.find(x => x.key === view.artist.key) || view.artist;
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
    setTimeout(() => findInfo(), 500);
    toast(lib.tracks.length === 1 ? T('Your music: 1 song') : T('Your music: {n} songs', { n: lib.tracks.length }));
  }
  // the library from a list of files, for testing and for browsers without folder access
  async function addTracksForTest(records, arts) {
    for (const [k, blob] of Object.entries(arts || {})) await MusicDB.put('art', blob, k);
    await MusicDB.putMany('tracks', records);
    await loadLibrary();
    paint();
  }

  // ---------- covers and details from MusicBrainz, for albums that have none (only after your OK)
  let finding = null; // { done, total, found }
  const findOn = () => settings.musicFindInfo !== false;
  const albumsMissing = () => lib.albums.filter(a => !/^unknown album$/i.test(a.title || '') && (!a.art || !a.year));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function turnOnFinding() {
    updateSetting(st => { st.musicFindInfo = true; });
    const ok = await MusicOnline.ask();
    lastLibKey = ''; paint();
    if (ok) findInfo(true);
  }
  async function findInfo(again) {
    if (finding || !findOn() || !lib.tracks.length) return;
    if (MusicOnline.allowed() === null) await MusicOnline.check();
    if (MusicOnline.allowed() === false) { lastLibKey = ''; paint(); return; }
    const month = 30 * 864e5;
    const todo = [];
    for (const a of albumsMissing()) {
      const was = await MusicDB.get('kv', 'mbx:' + hash(a.key)).catch(() => null);
      if (was && (!again || was.hit) && Date.now() - was.t < month) continue;
      todo.push(a);
    }
    if (!todo.length) return;
    finding = { done: 0, total: todo.length, found: 0 };
    lastLibKey = ''; paint();
    for (const a of todo) {
      if (!findOn()) break;
      try {
        const info = await MusicOnline.album(a.title, a.artist);
        const changed = [];
        if (info) {
          let artKey = a.art;
          if (!artKey && info.cover) {
            const small = await thumb(info.cover);
            if (small) { artKey = 'art:' + hash(a.key); await MusicDB.put('art', small, artKey); artUrls.delete(artKey); }
          }
          for (const t of a.tracks) {
            const n = { ...t };
            if (!t.art && artKey) n.art = artKey;
            if (!t.year && info.year) n.year = info.year;
            if (!t.genre && info.genre) n.genre = info.genre;
            if (n.art !== t.art || n.year !== t.year || n.genre !== t.genre) changed.push(n);
          }
        }
        await MusicDB.put('kv', { t: Date.now(), hit: !!info }, 'mbx:' + hash(a.key));
        if (changed.length) {
          await MusicDB.putMany('tracks', changed);
          finding.found++;
          const fresh = new Map(changed.map(x => [x.id, x]));
          build(lib.tracks.map(x => fresh.get(x.id) || x));
        }
      } catch (e) {
        if (e.needsPermission) break;
        if (e.status === 503) await sleep(5000); // MusicBrainz is busy: slow down
      }
      finding.done++;
      lastLibKey = ''; paint();
    }
    const f = finding;
    finding = null;
    lastLibKey = ''; paint();
    if (f && f.found) toast(f.found === 1 ? T('Found a cover and details for 1 album') : T('Found covers and details for {n} albums', { n: f.found }));
  }
  // pick your own picture for an album
  function changeCover(a) {
    const input = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      input.remove();
      if (!file) return;
      const small = await thumb(file);
      if (!small) { toast(T('Couldn’t read that picture.')); return; }
      const key = 'art:' + hash(a.key);
      await MusicDB.put('art', small, key);
      const old = artUrls.get(key); artUrls.delete(key); if (old) old.then(u => u && URL.revokeObjectURL(u));
      const changed = a.tracks.map(t => ({ ...t, art: key }));
      await MusicDB.putMany('tracks', changed);
      const fresh = new Map(changed.map(x => [x.id, x]));
      build(lib.tracks.map(x => fresh.get(x.id) || x));
      lastLibKey = ''; paint();
      toast(T('New cover for {x}', { x: a.title }));
    });
    document.body.append(input);
    input.click();
  }

  // ---------- lyrics, when you ask for them: from a .lrc file next to the song, from inside the song, or from LRCLIB
  let lyricsOn = (() => { try { return localStorage.getItem('metro:lyricsOn') === '1'; } catch { return false; } })();
  let lyr = { id: '', status: '', lines: [], text: '', source: '', offset: 0 };
  let lyricsBig = (() => { try { return localStorage.getItem('metro:lyricsBig') === '1'; } catch { return false; } })();
  function fromKept(r) {
    if (!r) return null;
    if (r.kind === 'synced') return { status: 'synced', lines: MusicOnline.parseLrc(r.text), text: '', source: r.source };
    if (r.kind === 'plain') return { status: 'plain', lines: [], text: MusicOnline.plainOf(r.text), source: r.source };
    return { status: r.kind, lines: [], text: '', source: r.source };
  }
  async function localLyrics(t) {
    if (!t.path) return null;
    try {
      const f = await MusicDB.file(t.path.replace(/\.[^./]+$/, '.lrc'));
      const text = f ? await f.text() : '';
      if (text.trim()) return fromKept({ kind: MusicOnline.isSynced(text) ? 'synced' : 'plain', text, source: 'file' });
    } catch { /* no .lrc */ }
    try {
      const f = await MusicDB.file(t.path);
      if (!f) return null;
      const tags = await MusicTags.read(f, t.path);
      if (tags.lyrics) return fromKept({ kind: MusicOnline.isSynced(tags.lyrics) ? 'synced' : 'plain', text: tags.lyrics, source: 'tags' });
    } catch { /* can't read it */ }
    return null;
  }
  async function loadLyrics(cur, ask) {
    const id = cur.id;
    lyr = { id, status: 'loading', lines: [], text: '', source: '', offset: 0 };
    paintLyrics();
    const t = lib.byId.get(id) || cur;
    const finish = r => { if (lyr.id !== id) return; Object.assign(lyr, r); paintLyrics(); };
    const off = await MusicDB.get('kv', 'lyroff:' + id).catch(() => 0);
    lyr.offset = Number(off) || 0;
    const local = await localLyrics(t);
    if (local) return finish(local);
    const kept = await MusicDB.get('kv', 'lyr:' + id).catch(() => null);
    if (kept && (kept.kind !== 'none' || Date.now() - kept.t < 7 * 864e5)) return finish(fromKept(kept));
    if (ask) await MusicOnline.ask();
    if (MusicOnline.allowed() === null) await MusicOnline.check();
    if (MusicOnline.allowed() === false) return finish({ status: 'permission' });
    try {
      const r = await MusicOnline.lrclib(t);
      await MusicDB.put('kv', { ...r, t: Date.now() }, 'lyr:' + id).catch(() => {});
      finish(fromKept(r));
    } catch (e) { finish({ status: e.needsPermission ? 'permission' : 'offline' }); }
  }
  function toggleLyrics() {
    lyricsOn = !lyricsOn;
    try { localStorage.setItem('metro:lyricsOn', lyricsOn ? '1' : '0'); } catch { /* fine */ }
    nowKey = ''; paint();
  }
  const SOURCE = { lrclib: 'Lyrics from LRCLIB', file: 'Lyrics from the .lrc file next to the song', tags: 'Lyrics from the song file' };
  function paintLyrics() {
    const box = ui && ui.now.querySelector('.mn-lyrics');
    const cur = state && state.current;
    if (!box || !cur) return;
    if (lyr.id !== cur.id) { loadLyrics(cur); return; }
    box.classList.toggle('big', lyricsBig);
    const msg = (text, ...more) => h('div', { class: 'mn-ly-msg' }, h('p', {}, text), ...more);
    let body;
    if (lyr.status === 'loading') body = msg(T('Looking for lyrics…'));
    else if (lyr.status === 'permission') body = msg(T('Lyrics come from LRCLIB, a free, open lyrics library. Chrome needs your OK for Metro Start to look songs up there: only the song’s title, artist, album and length are sent.'),
      h('button', { type: 'button', class: 'mu-btn', onclick: () => loadLyrics(cur, true) }, T('Allow')));
    else if (lyr.status === 'offline') body = msg(T('Couldn’t reach LRCLIB. Check your connection and try again.'), h('button', { type: 'button', class: 'mu-btn', onclick: () => loadLyrics(cur) }, T('Try again')));
    else if (lyr.status === 'instrumental') body = msg(T('Instrumental: no words to show.'));
    else if (lyr.status === 'none') body = msg(T('No lyrics found for this song.'), h('p', { class: 'mu-small' }, T('LRCLIB is a free, open lyrics library that anyone can add to.')));
    else if (lyr.status === 'plain') body = h('div', { class: 'mn-ly-scroll plain' }, h('div', { class: 'mn-ly-plain' }, lyr.text));
    else if (lyr.status === 'synced') {
      const scroller = h('div', { class: 'mn-ly-scroll', onwheel: () => { lyrUserScroll = Date.now(); }, ontouchmove: () => { lyrUserScroll = Date.now(); } });
      const list = h('div', { class: 'mn-ly-lines' });
      lyr.lines.forEach((l, i) => list.append(h('button', { type: 'button', class: 'mn-ly-line' + (l.text ? '' : ' gap'), dataset: { i: String(i) },
        onclick: () => { lyrUserScroll = 0; cmd('seek', { to: Math.max(0, l.t - lyr.offset) }); } }, l.text || '♪')));
      scroller.append(list);
      body = scroller;
    }
    const foot = ['synced', 'plain'].includes(lyr.status) ? h('div', { class: 'mn-ly-foot' },
      h('span', { class: 'mn-ly-src' }, T(SOURCE[lyr.source] || 'Lyrics')),
      h('span', { class: 'mn-ly-tools' },
        h('button', { type: 'button', class: 'mu-link', 'aria-pressed': String(lyricsBig), onclick: () => { lyricsBig = !lyricsBig; try { localStorage.setItem('metro:lyricsBig', lyricsBig ? '1' : '0'); } catch {} box.classList.toggle('big', lyricsBig); lyrIdx = -2; } }, T(lyricsBig ? 'Smaller text' : 'Bigger text')),
        lyr.status === 'synced' ? h('span', { class: 'mn-ly-nudge' }, T('Words early or late?'),
          h('button', { type: 'button', class: 'mu-icon', 'aria-label': T('Show the words earlier'), title: T('Show the words earlier'), onclick: () => nudge(0.5) }, '−'),
          h('span', { class: 'mn-ly-off' }, (lyr.offset > 0 ? '+' : '') + lyr.offset.toFixed(1) + 's'),
          h('button', { type: 'button', class: 'mu-icon', 'aria-label': T('Show the words later'), title: T('Show the words later'), onclick: () => nudge(-0.5) }, '+')) : '')) : '';
    box.replaceChildren(body || '', foot);
    lyrIdx = -2;
    tickLyrics();
  }
  function nudge(d) {
    lyr.offset = Math.round((lyr.offset + d) * 10) / 10;
    MusicDB.put('kv', lyr.offset, 'lyroff:' + lyr.id).catch(() => {});
    const o = ui.now.querySelector('.mn-ly-off'); if (o) o.textContent = (lyr.offset > 0 ? '+' : '') + lyr.offset.toFixed(1) + 's';
    lyrIdx = -2;
  }
  let lyrIdx = -2, lyrRaf = 0, lyrUserScroll = 0;
  function tickLyrics() {
    cancelAnimationFrame(lyrRaf);
    const box = ui && !ui.now.hidden && ui.now.querySelector('.mn-lyrics .mn-ly-scroll:not(.plain)');
    if (!box || lyr.status !== 'synced') return;
    const pos = nowPos() + lyr.offset;
    let i = -1;
    for (let k = 0; k < lyr.lines.length; k++) { if (lyr.lines[k].t <= pos) i = k; else break; }
    if (i !== lyrIdx) {
      lyrIdx = i;
      box.querySelectorAll('.mn-ly-line').forEach((el, k) => { el.classList.toggle('now', k === i); el.classList.toggle('past', k < i); });
      const el = box.querySelector(`.mn-ly-line[data-i="${Math.max(0, i)}"]`);
      if (el && Date.now() - lyrUserScroll > 4000) box.scrollTo({ top: el.offsetTop - box.clientHeight * 0.32, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    lyrRaf = requestAnimationFrame(tickLyrics);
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
  function playStation(s) {
    const logo = s.logo || logoOf(s.url);
    cmd('play', { queue: [{ id: s.id, name: s.name, kind: s.kind || T('Radio'), url: s.url, color: s.color || colorFor(s.name), logo }], index: 0, kind: 'radio' });
    if (s.uuid) rb('/json/url/' + encodeURIComponent(s.uuid)).catch(() => {}); // the directory counts plays to rank stations
  }

  // ---------- the station directory: radio-browser.info, a free, open, community-kept list of stations
  const RB_HOSTS = ['https://api.radio-browser.info', 'https://de1.api.radio-browser.info', 'https://nl1.api.radio-browser.info', 'https://at1.api.radio-browser.info', 'https://fi1.api.radio-browser.info'];
  const RB_ORIGINS = ['https://*.radio-browser.info/*'];
  let rbHost = null;
  // radio-browser.info doesn't answer extensions directly, so Chrome needs your OK (an optional permission) first:
  // without it nothing is sent at all
  const canAsk = () => typeof chrome !== 'undefined' && chrome.permissions && chrome.permissions.contains;
  let rbAllowed = canAsk() ? null : true;
  async function checkRb() {
    if (!canAsk()) return true;
    const ok = await chrome.permissions.contains({ origins: RB_ORIGINS }).catch(() => false);
    if (ok !== rbAllowed) { rbAllowed = ok; if (ok) lookupPausedUntil = 0; lastLibKey = ''; paint(); }
    return ok;
  }
  function askRb(then) {
    if (!canAsk()) { then && then(); return; }
    chrome.permissions.request({ origins: RB_ORIGINS }).then(ok => { rbAllowed = ok; if (ok) { lookupPausedUntil = 0; then && then(); } lastLibKey = ''; paint(); }, () => {});
  }
  async function rb(path) {
    if (rbAllowed === null) await checkRb();
    if (rbAllowed === false) { const e = new Error('needs-permission'); e.needsPermission = true; throw e; }
    const hosts = rbHost ? [rbHost, ...RB_HOSTS.filter(x => x !== rbHost)] : RB_HOSTS;
    let last = null;
    for (const host of hosts) {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), 8000);
      try {
        const r = await fetch(host + path, { signal: ctl.signal, credentials: 'omit' });
        if (!r.ok) throw new Error('http ' + r.status);
        const j = await r.json();
        rbHost = host;
        return j;
      } catch (e) { last = e; } finally { clearTimeout(timer); }
    }
    throw last || new Error('offline');
  }
  const https = u => (/^https:\/\/[^\s]+$/i.test(u || '') ? u : '');
  const urlKey = u => { try { const x = new URL(u); return (x.hostname + x.pathname).toLowerCase().replace(/\/+$/, ''); } catch { return ''; } };
  const tidy = t => String(t || '').replace(/\s+/g, ' ').trim();
  function fromDirectory(r) {
    if (!r || r.hls === 1) return null;
    const url = https(tidy(r.url)) || https(tidy(r.url_resolved));
    if (!url || /\.m3u8(\?|$)/i.test(url)) return null;
    const place = [tidy(r.state), tidy(r.countrycode)].filter(Boolean).join(', ');
    const tags = String(r.tags || '').split(',').map(tidy).filter(Boolean).slice(0, 2).join(', ');
    const name = tidy(r.name).slice(0, 60) || prettyName(url);
    return { name, url, logo: https(tidy(r.favicon)), kind: [place, tags].filter(Boolean).join(' · ') || hostOf(url), uuid: r.stationuuid || '', tag: guessTag(r.tags), quality: [tidy(r.codec), r.bitrate ? r.bitrate + ' kbps' : ''].filter(Boolean).join(' ') };
  }
  function guessTag(tags) {
    const t = String(tags || '').toLowerCase();
    if (/talk|news/.test(t)) return 'talk';
    if (/classical/.test(t)) return 'classical';
    if (/jazz/.test(t)) return 'jazz';
    if (/rock|alternative|indie|metal|punk/.test(t)) return 'rock';
    if (/ambient|chill|lounge|downtempo|easy/.test(t)) return 'chill';
    if (/pop|top 40|hits|dance/.test(t)) return 'pop';
    return '';
  }
  // logos (and nicer descriptions) for stations, looked up once and kept on this computer
  const INFO_KEY = 'metro:radioInfo';
  let infoMemo = null;
  function infoCache() { if (!infoMemo) { try { infoMemo = JSON.parse(localStorage.getItem(INFO_KEY)) || {}; } catch { infoMemo = {}; } } return infoMemo; }
  function saveInfo(url, v) { infoCache()[url] = { ...v, t: Date.now() }; try { localStorage.setItem(INFO_KEY, JSON.stringify(infoMemo)); } catch {} }
  const logoOf = url => (infoCache()[url] && infoCache()[url].logo) || '';
  async function lookUp(s) {
    const key = urlKey(s.url);
    const same = r => [r.url, r.url_resolved].some(u => { const k = urlKey(tidy(u)); return k && (k === key || k.startsWith(key + '/')); });
    let hit = (await rb('/json/stations/byurl?url=' + encodeURIComponent(s.url))).find(r => https(tidy(r.favicon))) || null;
    if (!hit && s.name) { // the directory may list it under another address for the same stream
      const words = tidy(s.name).split(' ');
      const tries = [...new Set([tidy(s.name), words.slice(0, 2).join(' '), words.find(w => /[a-z]{3,}/i.test(w)) || ''])].filter(q => q.length >= 2);
      for (const q of tries) {
        const rows = await rb('/json/stations/search?limit=60&hidebroken=true&order=clickcount&reverse=true&name=' + encodeURIComponent(q));
        hit = rows.find(r => same(r) && https(tidy(r.favicon))) || null;
        if (hit) break;
      }
    }
    const d = hit && fromDirectory({ ...hit, url: s.url });
    saveInfo(s.url, d ? { logo: d.logo, kind: d.kind } : { none: true });
    return !!d;
  }
  let lookingUp = false;
  let lookupPausedUntil = 0; // after the list couldn't be reached, wait before trying again
  async function fillLogos(stations) {
    if (lookingUp || Date.now() < lookupPausedUntil || rbAllowed === false) return;
    const week = 7 * 864e5;
    const todo = stations.filter(s => !s.logo && (!infoCache()[s.url] || (infoCache()[s.url].none && Date.now() - infoCache()[s.url].t > week)));
    if (!todo.length) return;
    lookingUp = true;
    try {
      for (const s of todo) {
        try { if (await lookUp(s)) { lastLibKey = ''; paint(); } } catch { lookupPausedUntil = Date.now() + 10 * 60e3; break; }
      }
    } finally { lookingUp = false; }
  }
  // a station's picture: its logo when there is one, else the radio sign on its colour
  function stationArt(cur, cls) {
    const box = h('div', { class: cls + ' mt-radio', style: { background: cur.color || ACCENT } });
    const logo = https(cur.logo);
    if (!logo) { box.innerHTML = I.radio; return box; }
    box.classList.add('has-logo');
    box.append(h('img', { src: logo, alt: '', referrerpolicy: 'no-referrer', onerror: () => { box.classList.remove('has-logo'); box.innerHTML = I.radio; } }));
    return box;
  }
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
      if (isLive()) kids.push(stationArt(cur, 'mt-art'));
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
        isLive() ? stationArt(cur, 'mm-art') : cover(cur.art, cur.album, 46, 'mm-art'),
        h('span', { class: 'mm-text' }, h('span', { class: 'mm-title' }, nowTitle()), h('span', { class: 'mm-artist' }, nowArtist()),
          isLive() ? h('span', { class: 'mm-live' }, T('LIVE')) : h('span', { class: 'mm-bar' }, h('span', { style: { width: dur ? `${Math.min(100, (state.position / dur) * 100)}%` : '0' } })))),
      h('span', { class: 'mm-buttons' },
        isLive() && !isSaved(cur) ? keepButton(cur, 'mm-keep mu-icon', false) : '',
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
    if (view.pivot === 'radio' && radioSearch.q) { clearSearch(); return; }
    if (view.pivot === 'radio' && addPanel.open) { closeAdd(); return; }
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
    const key = [view.pivot, view.album && view.album.key, view.artist && view.artist.key, lib.tracks.length, !!scanning, needAccess, hasFolder, radioFilter, myStations().length, radioSearch.q, rbAllowed, addPanel.open, finding && finding.done, MusicOnline.allowed(), findOn(), state && state.error, radioSearch.busy, radioSearch.error, radioSearch.rows && radioSearch.rows.length, state && state.current && (state.current.id), state && state.playing].join('|');
    paintBar();
    if (key === lastLibKey && !scanning) { // only the live label can have changed (tuning in → playing)
      const lv = ui.body.querySelector('.mu-station.on .mu-live');
      if (lv && state) lv.lastChild.textContent = state.playing ? (state.buffering ? T('TUNING IN…') : T('LIVE · PLAYING')) : T('PAUSED');
      const pv = ui.body.querySelector('.mu-pv-live');
      if (pv && state) pv.lastChild.textContent = previewLabel();
      return;
    }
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
    if (finding && view.pivot !== 'radio') content.append(h('div', { class: 'mu-scan mu-finding', role: 'status' }, h('i', { class: 'mu-spin', 'aria-hidden': 'true' }), T('Finding covers and details… {a} of {b} albums', { a: finding.done, b: finding.total })));
    else if (!scanning && view.pivot !== 'radio' && !view.album && lib.tracks.length && findOn() && MusicOnline.allowed() === false) {
      const n = albumsMissing().filter(a => !a.art).length;
      if (n) content.append(h('div', { class: 'mu-notice mu-find-offer' },
        h('span', {}, n === 1 ? T('1 album has no cover. Metro Start can find covers and missing details on MusicBrainz, a free, open music encyclopedia.') : T('{n} albums have no cover. Metro Start can find covers and missing details on MusicBrainz, a free, open music encyclopedia.', { n })),
        h('button', { type: 'button', class: 'mu-btn', onclick: () => turnOnFinding() }, T('Find them')),
        h('button', { type: 'button', class: 'mu-btn ghost', onclick: () => { updateSetting(st => { st.musicFindInfo = false; }); lastLibKey = ''; paint(); } }, T('Not now'))));
    }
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
      findOn() ? { label: 'Stop finding covers and details', action: () => { updateSetting(st => { st.musicFindInfo = false; }); lastLibKey = ''; paint(); } }
        : { label: 'Find missing covers and details', action: () => turnOnFinding() },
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
      h('div', { class: 'mu-detail-side' }, cover(a.art, a.title, 260, 'mu-detail-art'),
        h('button', { type: 'button', class: 'mu-link mu-change-cover', onclick: () => changeCover(a) }, T('Change cover…'))),
      h('div', { class: 'mu-detail-main' },
        h('h2', { class: 'mu-detail-title' }, a.title),
        h('div', { class: 'mu-detail-sub' }, [a.artist, a.year || '', a.genre || '', `${a.tracks.length === 1 ? T('1 song') : T('{n} songs', { n: a.tracks.length })}${total ? ' · ' + fmt(total) : ''}`].filter(Boolean).join(' · ')),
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
    const info = u => infoCache()[u] || {};
    const all = [...STATIONS.map(s => ({ ...s, preset: true, logo: info(s.url).logo || '' })),
      ...myStations().map(s => ({ ...s, tag: 'mine', color: s.color || colorFor(s.name), logo: s.logo || info(s.url).logo || '', kind: (s.kind && s.kind !== hostOf(s.url) ? s.kind : info(s.url).kind) || s.kind }))];
    fillLogos(all);
    const shown = radioFilter === 'all' ? all : all.filter(s => s.tag === radioFilter);
    const filters = h('div', { class: 'mu-filters' }, ...FILTERS.filter(f => f === 'all' || all.some(s => s.tag === f)).map(f =>
      h('button', { type: 'button', class: 'mu-filter' + (radioFilter === f ? ' on' : ''), 'aria-pressed': String(radioFilter === f), onclick: () => { radioFilter = f; paint(); } }, T(f === 'mine' ? 'my stations' : f))));
    if (radioSearch.q) return h('div', {}, searchForm(), searchResults());
    const grid = h('div', { class: 'mu-stations' });
    for (const s of shown) {
      const on = s.id === (isLive() && state.current && state.current.id);
      grid.append(h('div', { class: 'mu-station' + (on ? ' on' : '') + (s.logo ? ' has-logo' : ''), style: { background: s.color } },
        h('button', { type: 'button', class: 'mu-station-main', onclick: () => (on && state.playing ? cmd('toggle') : playStation(s)), 'aria-label': on && state.playing ? T('Stop {x}', { x: s.name }) : T('Play {x}', { x: s.name }) },
          on ? h('span', { class: 'mu-live' }, h('i'), state.playing ? (state.buffering ? T('TUNING IN…') : T('LIVE · PLAYING')) : T('PAUSED')) : stationIcon(s),
          h('span', { class: 'mu-station-name' }, s.name),
          h('span', { class: 'mu-station-kind' }, s.kind || hostOf(s.url))),
        on && s.logo ? h('img', { class: 'mu-station-logo on', src: s.logo, alt: '', referrerpolicy: 'no-referrer', onerror: e => e.currentTarget.remove() }) : '',
        on && state.error ? h('span', { class: 'mu-station-err' }, T('This station isn’t playing right now.')) : '',
        s.preset ? '' : h('button', { type: 'button', class: 'mu-station-x', 'aria-label': T('Remove {x}', { x: s.name }), title: T('Remove'), html: I.x,
          onclick: () => { const before = myStations(); updateSetting(st => { st.radioStations = before.filter(x => x.id !== s.id); }); lastLibKey = ''; paint(); toast(T('Removed {x}', { x: s.name }), { label: T('Undo'), run: () => { updateSetting(st => { st.radioStations = before; }); lastLibKey = ''; paint(); } }); } })));
    }
    grid.append(addStationCard());
    const panel = addPanel.open ? addPanelEl() : '';
    const offer = rbAllowed === false ? h('p', { class: 'mu-small mu-rb-offer' }, T('Station logos and search come from radio-browser.info, a free, open list of stations.'), ' ',
      h('button', { type: 'button', class: 'mu-link', onclick: () => askRb() }, T('Turn them on'))) : '';
    return h('div', {}, searchForm(), offer, filters, grid, panel, h('p', { class: 'mu-small mu-radio-note' }, T('Stations play straight from each broadcaster. Support the ones you enjoy.')));
  }
  function stationIcon(s) {
    if (!s.logo) return h('span', { class: 'mu-station-icon', html: I.radio });
    return h('img', { class: 'mu-station-logo', src: s.logo, alt: '', referrerpolicy: 'no-referrer', onerror: e => e.currentTarget.replaceWith(h('span', { class: 'mu-station-icon', html: I.radio })) });
  }

  // find a station by name, city or style
  const radioSearch = { q: '', busy: false, rows: null, error: '' };
  function searchForm() {
    const wasFocused = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('mu-find-input');
    const input = h('input', { class: 'mu-find-input', type: 'search', value: radioSearch.draft != null ? radioSearch.draft : radioSearch.q, oninput: e => { radioSearch.draft = e.currentTarget.value; }, placeholder: T('Find a station: name, city or style'), 'aria-label': T('Find a station'), maxlength: '80' });
    const form = h('form', { class: 'mu-find', role: 'search' },
      h('span', { class: 'mu-find-icon', html: I.search || '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>' }),
      input,
      radioSearch.q ? h('button', { type: 'button', class: 'mu-find-clear', 'aria-label': T('Back to your stations'), title: T('Back to your stations'), html: I.x, onclick: () => clearSearch() }) : '',
      h('button', { type: 'submit', class: 'mu-btn small' }, T('Find')));
    form.addEventListener('keydown', e => { if (e.key === 'Escape' && radioSearch.q) { e.preventDefault(); e.stopPropagation(); clearSearch(); return; } e.stopPropagation(); });
    form.addEventListener('submit', e => {
      e.preventDefault();
      const q = input.value;
      if (/^https?:\/\//i.test(q.trim())) { radioSearch.draft = ''; clearSearch(); openAdd(q.trim()); return; }
      if (rbAllowed === false) { radioSearch.draft = q; askRb(() => findStations(q)); return; }
      findStations(q);
    });
    if (radioSearch.focus || wasFocused) { radioSearch.focus = false; requestAnimationFrame(() => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }); }
    return form;
  }
  function clearSearch() { Object.assign(radioSearch, { q: '', draft: null, rows: null, error: '', busy: false }); lastLibKey = ''; paint(); }
  let searchSeq = 0;
  async function findStations(q) {
    q = tidy(q).slice(0, 80);
    if (!q) { clearSearch(); return; }
    const seq = ++searchSeq;
    Object.assign(radioSearch, { q, draft: null, busy: true, rows: null, error: '', focus: true });
    lastLibKey = ''; paint();
    try {
      const enc = encodeURIComponent(q);
      const base = '/json/stations/search?limit=60&hidebroken=true&order=clickcount&reverse=true';
      let rows = await rb(base + '&name=' + enc);
      if (rows.length < 12) rows = rows.concat(await rb(base + '&tag=' + enc.toLowerCase()).catch(() => []));
      if (rows.length < 12) rows = rows.concat(await rb(base + '&state=' + enc).catch(() => []));
      const seen = new Set();
      const list = [];
      for (const r of rows) {
        const s = fromDirectory(r);
        if (!s) continue;
        const k = urlKey(s.url) + '|' + s.name.toLowerCase();
        if (seen.has(urlKey(s.url)) || seen.has(k)) continue;
        seen.add(urlKey(s.url)); seen.add(k);
        list.push({ ...s, id: 'rb-' + (s.uuid || uid()), color: colorFor(s.name) });
        if (list.length >= 40) break;
      }
      lookupPausedUntil = 0;
      if (seq !== searchSeq) return;
      Object.assign(radioSearch, { busy: false, rows: list });
    } catch (e) {
      if (seq !== searchSeq) return;
      Object.assign(radioSearch, { busy: false, rows: null, error: e.needsPermission ? 'permission' : 'offline' });
    }
    lastLibKey = ''; paint();
  }
  function searchResults() {
    const wrap = h('div', { class: 'mu-found' });
    if (radioSearch.busy) { wrap.append(h('p', { class: 'mu-small' }, T('Looking for “{x}”…', { x: radioSearch.q }))); return wrap; }
    if (radioSearch.error === 'permission') {
      wrap.append(h('p', { class: 'mu-small' }, T('To search the station list, Chrome needs your OK for Metro Start to reach radio-browser.info, a free, open list of stations.')),
        h('button', { type: 'button', class: 'mu-btn small', onclick: () => askRb(() => findStations(radioSearch.q)) }, T('Allow')));
      return wrap;
    }
    if (radioSearch.error) {
      wrap.append(h('p', { class: 'mu-small' }, T('Couldn’t reach the station list. Check your connection and try again.')),
        h('button', { type: 'button', class: 'mu-btn small', onclick: () => findStations(radioSearch.q) }, T('Try again')));
      return wrap;
    }
    const rows = radioSearch.rows || [];
    if (!rows.length) { wrap.append(h('p', { class: 'mu-small' }, T('No stations found for “{x}”. Try its call letters, its city or a style like jazz.', { x: radioSearch.q }))); return wrap; }
    const mine = new Set(myStations().map(s => urlKey(s.url)));
    const playingUrl = isLive() && state.current && urlKey(state.current.url);
    const grid = h('div', { class: 'mu-stations found' });
    for (const s of rows) {
      const on = playingUrl && playingUrl === urlKey(s.url);
      const added = mine.has(urlKey(s.url));
      grid.append(h('div', { class: 'mu-station' + (on ? ' on' : '') + (s.logo ? ' has-logo' : ''), style: { background: s.color } },
        h('button', { type: 'button', class: 'mu-station-main', onclick: () => (on && state.playing ? cmd('toggle') : playStation(s)), 'aria-label': on && state.playing ? T('Stop {x}', { x: s.name }) : T('Play {x}', { x: s.name }) },
          on ? h('span', { class: 'mu-live' }, h('i'), state.playing ? (state.buffering ? T('TUNING IN…') : T('LIVE · PLAYING')) : T('PAUSED')) : stationIcon(s),
          h('span', { class: 'mu-station-name' }, s.name),
          h('span', { class: 'mu-station-kind' }, [s.kind, s.quality].filter(Boolean).join(' · '))),
        on && s.logo ? h('img', { class: 'mu-station-logo on', src: s.logo, alt: '', referrerpolicy: 'no-referrer', onerror: e => e.currentTarget.remove() }) : '',
        on ? keepButton(s, 'mu-station-keep', true) : h('button', { type: 'button', class: 'mu-station-add' + (added ? ' done' : ''), disabled: added, 'aria-label': added ? T('{x} is in your stations', { x: s.name }) : T('Add {x} to your stations', { x: s.name }), title: added ? T('In your stations') : T('Add to my stations'),
          html: added ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>' : I.plus,
          onclick: () => { saveStation(s); toast(T('Added {x} to your stations', { x: s.name })); lastLibKey = ''; paint(); } })));
    }
    wrap.append(h('p', { class: 'mu-small' }, T('{n} stations from radio-browser.info. Select one to listen; + keeps it in your stations.', { n: rows.length })), grid);
    return wrap;
  }
  const isSaved = s => !!s && [...STATIONS, ...myStations()].some(x => urlKey(x.url) === urlKey(s.url));
  const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
  // "Add to my stations" for the station that's playing, wherever it shows
  function keepButton(s, cls, labelled) {
    const saved = isSaved(s);
    const label = saved ? T('In my stations') : T('Add to my stations');
    return h('button', { type: 'button', class: 'mu-keep ' + cls + (saved ? ' done' : ''), disabled: saved, title: label,
      'aria-label': saved ? T('{x} is in your stations', { x: s.name }) : T('Add {x} to your stations', { x: s.name }),
      html: (saved ? CHECK : I.plus) + (labelled ? `<span>${escapeText(label)}</span>` : ''),
      onclick: e => { e.stopPropagation(); saveStation(s); toast(T('Added {x} to your stations', { x: s.name }), { label: T('Show'), run: () => { clearSearch(); radioFilter = 'mine'; view.now = false; view.pivot = 'radio'; openPlayer('radio'); } }); lastLibKey = ''; nowKey = ''; paint(); } });
  }
  function saveStation(s) {
    const st = { id: 'my-' + uid(), name: s.name, url: s.url, kind: s.kind, logo: s.logo || '', color: s.color || colorFor(s.name) };
    if (s.logo) saveInfo(s.url, { logo: s.logo, kind: s.kind });
    updateSetting(x => { x.radioStations = [...myStations().filter(y => urlKey(y.url) !== urlKey(s.url)), st].slice(-50); });
    return st;
  }
  // Add a station: a tile like the others, which opens a panel under the stations. Paste a stream address and
  // Metro Start checks it, fills in the name and logo from the station list, and lets you listen before you keep it.
  const addPanel = { open: false, url: '', name: '', nameTouched: false, found: null, status: '', focus: '' };
  function addStationCard() {
    return h('button', { type: 'button', class: 'mu-station mu-add-tile' + (addPanel.open ? ' open' : ''), 'aria-expanded': String(addPanel.open),
      onclick: () => (addPanel.open ? closeAdd() : openAdd()) },
      h('span', { class: 'mu-add-plus', html: I.plus }), h('span', { class: 'mu-add-label' }, T('Add a station')));
  }
  function openAdd(url) {
    Object.assign(addPanel, { open: true, focus: 'url' });
    if (url != null) { Object.assign(addPanel, { url, name: '', nameTouched: false, found: null, status: '' }); checkAddress(); }
    lastLibKey = ''; paint();
    requestAnimationFrame(() => { const el = ui.body.querySelector('.mu-addpanel'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
  }
  function closeAdd() { Object.assign(addPanel, { open: false, url: '', name: '', nameTouched: false, found: null, status: '' }); lastLibKey = ''; paint(); }
  const previewOf = () => {
    const u = addPanel.url.trim();
    const f = addPanel.found;
    const name = addPanel.name.trim().slice(0, 60) || (f && f.name) || prettyName(u);
    return { id: 'add-' + urlKey(u), name, url: u, kind: (f && f.kind) || hostOf(u), logo: (f && f.logo) || '', quality: (f && f.quality) || '', uuid: (f && f.uuid) || '', color: colorFor(name) };
  };
  let checkSeq = 0;
  let checkTimer = 0;
  function checkAddress() {
    clearTimeout(checkTimer);
    const u = addPanel.url.trim();
    addPanel.found = null;
    if (!addPanel.nameTouched) addPanel.name = ''; // a name we filled in belongs to the old address
    if (!u) { addPanel.status = ''; refreshAdd(); return; }
    if (/^http:\/\//i.test(u)) { addPanel.status = 'http'; refreshAdd(); return; }
    if (!https(u)) { addPanel.status = 'bad'; refreshAdd(); return; }
    if (/\.(m3u8|pls|m3u)(\?|$)/i.test(u)) { addPanel.status = 'playlist'; refreshAdd(); return; }
    if (rbAllowed === false) { addPanel.status = 'ok-unchecked'; refreshAdd(); return; }
    addPanel.status = 'checking'; refreshAdd();
    const seq = ++checkSeq;
    checkTimer = setTimeout(async () => {
      let hit = null;
      try { hit = (await rb('/json/stations/byurl?url=' + encodeURIComponent(u))).find(r => r && !r.hls) || null; } catch { hit = null; }
      if (seq !== checkSeq) return;
      const d = hit && fromDirectory({ ...hit, url: u });
      addPanel.found = d || null;
      addPanel.status = d ? 'found' : 'ok';
      if (d && d.logo) saveInfo(u, { logo: d.logo, kind: d.kind });
      if (d && !addPanel.nameTouched) addPanel.name = d.name;
      refreshAdd();
    }, 450);
  }
  // redraw just the panel, keeping the cursor where it was
  function refreshAdd() {
    const old = ui && ui.body.querySelector('.mu-addpanel');
    if (!old) return;
    const a = document.activeElement;
    const field = a && a.dataset && a.dataset.field;
    const caret = field && a.selectionStart;
    const fresh = addPanelEl();
    old.replaceWith(fresh);
    if (field) { const f = fresh.querySelector(`[data-field="${field}"]`); if (f) { f.focus(); try { f.setSelectionRange(caret, caret); } catch {} } }
  }
  const previewLabel = () => (state.error ? T('THIS STREAM ISN’T PLAYING') : state.playing ? (state.buffering ? T('TUNING IN…') : T('LIVE · PLAYING A PREVIEW')) : T('PAUSED'));
  function addPanelEl() {
    const a = document.activeElement;
    if (a && a.closest && a.closest('.mu-addpanel') && a.dataset.field && !addPanel.focus) addPanel.focus = a.dataset.field;
    const p = previewOf();
    const valid = ['ok', 'found', 'ok-unchecked', 'checking'].includes(addPanel.status);
    const playingHere = valid && isLive() && state.current && urlKey(state.current.url) === urlKey(p.url);
    const saved = valid && isSaved(p);
    const url = h('input', { class: 'mu-field', 'data-field': 'url', type: 'url', inputmode: 'url', maxlength: '500', placeholder: 'https://…', value: addPanel.url, 'aria-label': T('Stream address'),
      oninput: e => { addPanel.url = e.currentTarget.value; checkAddress(); } });
    const name = h('input', { class: 'mu-field', 'data-field': 'name', maxlength: '60', placeholder: T('We’ll fill it in'), value: addPanel.name, 'aria-label': T('Name'),
      oninput: e => { addPanel.name = e.currentTarget.value; addPanel.nameTouched = true; const n = panel.querySelector('.mu-pv-name'); if (n) n.textContent = previewOf().name; } });
    const status = {
      '': h('span', {}, T('Paste the station’s stream address. It starts with https://')),
      http: h('span', { class: 'warn' }, T('Use the station’s https:// address: Chrome won’t play plain http:// here.')),
      bad: h('span', { class: 'warn' }, T('That doesn’t look like a stream address. It starts with https://')),
      playlist: h('span', { class: 'warn' }, T('That’s a playlist file, not the stream. Open it in a text editor and copy the https:// address inside.')),
      checking: h('span', {}, T('Checking the station list…')),
      found: h('span', { class: 'good', html: CHECK + escapeText(T('Found it: {x}', { x: [p.name, addPanel.found && addPanel.found.kind].filter(Boolean).join(', ') })) }),
      ok: h('span', {}, T('Not in the station list, so name it yourself. Select Listen to check that it plays.')),
      'ok-unchecked': h('span', {}, T('Name it yourself, or '), h('button', { type: 'button', class: 'mu-link', onclick: () => askRb(() => checkAddress()) }, T('turn on station logos')), T(' to have it filled in.')),
    }[addPanel.status] || '';
    const save = () => {
      if (!valid) { refreshAdd(); const f = panel.querySelector('[data-field="url"]'); if (f) f.focus(); return; }
      const st = saveStation(previewOf()); // what's in the boxes now, not when the panel was drawn
      toast(T('Added {x} to your stations', { x: st.name }));
      const wasPlaying = isLive() && state.current && urlKey(state.current.url) === urlKey(st.url);
      radioFilter = 'mine';
      closeAdd();
      if (!wasPlaying) playStation(st);
    };
    const panel = h('form', { class: 'mu-addpanel', 'aria-label': T('Add a station') },
      h('div', { class: 'mu-ap-head' }, h('h3', {}, T('add a station')),
        h('button', { type: 'button', class: 'mu-ap-close', 'aria-label': T('Close'), title: T('Close'), html: I.x, onclick: closeAdd })),
      h('div', { class: 'mu-ap-fields' },
        h('label', { class: 'mu-ap-field' }, h('span', { class: 'mu-ap-label' }, T('Stream address')), url, h('span', { class: 'mu-ap-status' }, status)),
        h('label', { class: 'mu-ap-field' }, h('span', { class: 'mu-ap-label' }, T('Name')), name,
          h('span', { class: 'mu-ap-status' }, addPanel.found && !addPanel.nameTouched ? T('Filled in from the station list. Change it if you like.') : T('Optional')))),
      valid ? h('div', { class: 'mu-preview', style: { background: p.color } },
        p.logo ? h('img', { class: 'mu-pv-logo', src: p.logo, alt: '', referrerpolicy: 'no-referrer', onerror: e => e.currentTarget.replaceWith(h('span', { class: 'mu-pv-logo icon', html: I.radio })) }) : h('span', { class: 'mu-pv-logo icon', html: I.radio }),
        h('div', { class: 'mu-pv-text' },
          playingHere ? h('span', { class: 'mu-pv-live' }, h('i'), previewLabel()) : '',
          h('span', { class: 'mu-pv-name' }, p.name),
          h('span', { class: 'mu-pv-kind' }, [p.kind, p.quality].filter(Boolean).join(' · '))),
        h('div', { class: 'mu-pv-buttons' },
          h('button', { type: 'button', class: 'mu-keep', html: (playingHere && state.playing ? I.stop : I.play) + `<span>${escapeText(playingHere && state.playing ? T('Stop') : T('Listen'))}</span>`,
            onclick: () => (playingHere && state.playing ? cmd('toggle') : playStation(previewOf())) }),
          h('button', { type: 'submit', class: 'mu-keep solid' + (saved ? ' done' : ''), disabled: saved, html: (saved ? CHECK : I.plus) + `<span>${escapeText(saved ? T('In my stations') : T('Add to my stations'))}</span>` }))) : '',
      h('p', { class: 'mu-small mu-ap-tip' }, T('Where do I find this? On the station’s website, look for “listen in another player” or “stream links”. Or search for the station above.')));
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeAdd(); return; } e.stopPropagation(); });
    panel.addEventListener('submit', e => { e.preventDefault(); save(); });
    if (addPanel.focus) { const which = addPanel.focus; addPanel.focus = ''; requestAnimationFrame(() => { const f = panel.querySelector(`[data-field="${which}"]`); if (f && panel.isConnected) f.focus(); }); }
    return panel;
  }

  // the playing bar along the bottom of the library
  function paintBar() {
    const cur = state && state.current;
    ui.bar.hidden = !cur;
    if (!cur) return;
    const dur = state.duration || 0;
    ui.bar.replaceChildren(
      h('button', { type: 'button', class: 'mb-open', onclick: () => { view.now = true; paint(); }, 'aria-label': T('Open now playing') },
        isLive() ? stationArt(cur, 'mb-art') : cover(cur.art, cur.album, 44, 'mb-art'),
        h('span', { class: 'mb-text' }, h('span', { class: 'mb-title' }, nowTitle()), h('span', { class: 'mb-artist' }, nowArtist())),
        h('span', { class: 'mb-time' }, isLive() ? T('LIVE') : `${fmt(state.position)} / ${fmt(dur)}`, ' · ', T('now playing ›'))),
      h('span', { class: 'mb-buttons' },
        isLive() && !isSaved(cur) ? keepButton(cur, 'mb-keep', true) : '',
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
    const showLyrics = lyricsOn && !isLive();
    ui.now.classList.toggle('lyrics-on', showLyrics);
    const key = [cur.id, showLyrics, isLive(), isLive() && isSaved(cur), state.index, state.queueLength, (state.upNext || []).map(u => u.id).join(), state.shuffle, state.repeat].join('|');
    if (key !== nowKey) {
      nowKey = key;
      const big = isLive() ? cur.name : cur.artist;
      ui.now.replaceChildren(
        h('div', { class: 'mn-bg', 'aria-hidden': 'true' }, isLive() ? h('div', { class: 'mn-bg-color', style: { background: cur.color || ACCENT } }) : cover(cur.art, cur.album, 0, 'mn-bg-art')),
        h('div', { class: 'mn-dim', 'aria-hidden': 'true' }),
        h('div', { class: 'mn-big', 'aria-hidden': 'true' }, String(big || '').toLowerCase()),
        h('div', { class: 'mn-top' },
          h('button', { type: 'button', class: 'mu-back', onclick: back, html: I.back + `<span>${escapeText(T('music'))}</span>` }),
          h('span', { class: 'mn-topright' },
            h('span', { class: 'mn-kicker' }, T(isLive() ? 'radio' : 'now playing')),
            isLive() ? '' : h('button', { type: 'button', class: 'mn-lyrics-btn' + (lyricsOn ? ' on' : ''), 'aria-pressed': String(lyricsOn), title: T('Lyrics (L)'),
              html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h10M4 18h13"/></svg>' + `<span>${escapeText(T('lyrics'))}</span>`, onclick: toggleLyrics }))),
        h('div', { class: 'mn-main' },
          isLive() ? stationArt(cur, 'mn-art') : cover(cur.art, cur.album, 0, 'mn-art'),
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
              isLive() ? keepButton(cur, 'mn-keep', true) : '',
              isLive() ? '' : iconBtn('next', 'Next', () => cmd('next'), 'mn-ring'),
              isLive() ? '' : h('button', { type: 'button', class: 'mu-icon mn-small' + (state.repeat !== 'off' ? ' on' : ''), 'aria-label': T(state.repeat === 'one' ? 'Repeat one' : state.repeat === 'all' ? 'Repeat all' : 'Repeat is off'), title: T(state.repeat === 'one' ? 'Repeat one' : state.repeat === 'all' ? 'Repeat all' : 'Repeat is off'), onclick: () => cmd('repeat'), html: I.repeat + (state.repeat === 'one' ? '<b class="mn-one">1</b>' : '') }),
              h('span', { class: 'mn-vol' }, h('span', { class: 'mn-vol-icon', html: I.vol }),
                h('input', { type: 'range', class: 'mn-volume', min: '0', max: '100', value: String(Math.round((state.volume ?? 1) * 100)), 'aria-label': T('Volume'), oninput: e => cmd('volume', { value: e.target.value / 100 }) })))),
          isLive() ? h('div', { class: 'mn-next' }) : showLyrics ? h('div', { class: 'mn-lyrics', 'aria-live': 'off' }) : h('div', { class: 'mn-next' },
            h('div', { class: 'mn-next-h' }, T('up next')),
            ...(state.upNext || []).map(u => h('button', { type: 'button', class: 'mn-next-item', onclick: () => cmd('jump', { index: u.queueIndex }) }, h('span', { class: 'mn-next-title' }, u.title), h('span', { class: 'mn-next-meta' }, `${u.artist}${u.duration ? ' · ' + fmt(u.duration) : ''}`))),
            state.queueLength - state.index - 1 > (state.upNext || []).length ? h('div', { class: 'mn-next-more' }, T('+ {n} more in the queue', { n: state.queueLength - state.index - 1 - (state.upNext || []).length })) : '',
            !(state.upNext || []).length ? h('div', { class: 'mn-next-more' }, T('Nothing after this song.')) : '')));
      if (showLyrics) paintLyrics();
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
      else if ((e.key === 'l' || e.key === 'L') && !e.ctrlKey && !e.metaKey && !e.altKey && view.now && state && state.current && !isLive()) { e.preventDefault(); toggleLyrics(); }
    });
    MusicOnline.onChange(ok => { lastLibKey = ''; nowKey = ''; paint(); if (ok) findInfo(); });
    await loadLibrary();
    if (!state) state = await lastState();
    setTimeout(() => findInfo(), 2500); // covers for albums without one, if you said OK
    if (canAsk()) {
      checkRb();
      if (chrome.permissions.onAdded) { chrome.permissions.onAdded.addListener(() => checkRb()); chrome.permissions.onRemoved.addListener(() => checkRb()); }
    }
    if (extension()) {
      try {
        const has = chrome.offscreen.hasDocument ? await chrome.offscreen.hasDocument() : false;
        if (has) { engineP = Promise.resolve(); ch.postMessage({ type: 'cmd', cmd: 'hello' }); }
      } catch { /* fine */ }
    }
    paint();
  }
  const isOpen = () => !!ui && !ui.overlay.hidden;

  return { init, tileEl, onTileClick, tileMenuItems, openPlayer, closePlayer, back, isOpen, toggle, chooseFolder, STATIONS, _lib: () => lib, _state: () => state, _view: () => view, _addTracksForTest: addTracksForTest, _scan: scan, _cmd: cmd, _build: build, _find: findStations, _findInfo: findInfo, _lyr: () => lyr, _nowPos: () => nowPos(), _addPanel: () => addPanel, _radioSearch: () => radioSearch, _lookUp: lookUp, _info: infoCache };
})();
