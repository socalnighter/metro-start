'use strict';
/* The player itself: one <audio> that plays your songs and radio stations, the queue, shuffle and repeat.
   It runs in Chrome's hidden page for extensions (offscreen.html) so the music keeps going when you leave Start or
   close it; every Start tab shows and controls it through a BroadcastChannel. Without that (the page opened by itself),
   Start runs it in the page instead. Your keyboard's media keys and Chrome's media controls work through Media Session. */
const MusicEngine = (() => {
  const ch = new BroadcastChannel('metro-music');
  const audio = new Audio();
  audio.preload = 'auto';
  let st = { queue: [], index: -1, shuffle: false, repeat: 'off', volume: 1, kind: 'none', position: 0 };
  let order = []; // the play order when shuffling (indexes into the queue)
  let url = '';
  let artUrl = '';
  let error = '';
  let needAccess = false;
  let buffering = false;
  let lastSent = 0;
  let saveTimer = 0;
  let loading = false;

  // localStorage: Chrome's hidden page can't use chrome.storage, and every Start page (same extension) can read this
  const store = {
    get: async () => { try { return JSON.parse(localStorage.getItem('metro:musicState')); } catch { return null; } },
    set: v => { try { localStorage.setItem('metro:musicState', JSON.stringify(v)); } catch { /* full */ } },
  };
  const current = () => st.queue[st.index] || null;

  function snapshot() {
    const cur = current();
    const upNext = [];
    for (let k = 1; k <= 6 && upNext.length < 5; k++) {
      const i = nextIndex(k);
      if (i == null || i === st.index) break;
      upNext.push({ ...st.queue[i], queueIndex: i });
    }
    return {
      type: 'state', kind: st.kind, index: st.index, queueLength: st.queue.length, current: cur, upNext,
      playing: !audio.paused && !!audio.src, buffering, position: audio.src ? audio.currentTime : st.position,
      duration: isFinite(audio.duration) ? audio.duration : (cur && cur.duration) || 0,
      shuffle: st.shuffle, repeat: st.repeat, volume: st.volume, error, needAccess,
    };
  }
  function send(force) {
    const now = Date.now();
    if (!force && now - lastSent < 900) return;
    lastSent = now;
    ch.postMessage(snapshot());
  }
  function save(soon) {
    clearTimeout(saveTimer);
    const write = () => store.set({ ...st, queue: st.queue.slice(0, 3000), position: audio.src ? audio.currentTime : st.position });
    if (soon) saveTimer = setTimeout(write, 400); else write();
  }

  // the k-th song after the current one, following shuffle and repeat-all
  function nextIndex(k = 1) {
    const n = st.queue.length;
    if (!n || st.kind === 'radio') return null;
    if (st.shuffle) {
      const at = order.indexOf(st.index);
      const j = at + k;
      if (j < order.length) return order[j];
      return st.repeat === 'all' ? order[j % order.length] : null;
    }
    const j = st.index + k;
    if (j < n) return j;
    return st.repeat === 'all' ? j % n : null;
  }
  function prevIndex() {
    if (st.shuffle) { const at = order.indexOf(st.index); return at > 0 ? order[at - 1] : st.index; }
    return st.index > 0 ? st.index - 1 : st.repeat === 'all' ? st.queue.length - 1 : 0;
  }
  function reshuffle(keepFirst) {
    order = st.queue.map((_, i) => i).filter(i => i !== keepFirst);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    if (keepFirst != null && keepFirst >= 0) order.unshift(keepFirst);
  }

  let startSeq = 0;
  async function start(position = 0, autoplay = true) {
    const item = current();
    if (!item) { stop(); return; }
    const mine = ++startSeq; // a newer start (another station, the next song) takes over from this one
    loading = true;
    error = ''; needAccess = false;
    if (url) { URL.revokeObjectURL(url); url = ''; }
    try {
      if (st.kind === 'radio') {
        audio.src = item.url;
      } else {
        const file = await MusicDB.file(item.path);
        if (mine !== startSeq) return;
        if (!file) { needAccess = true; loading = false; send(true); return; }
        url = URL.createObjectURL(file);
        audio.src = url;
      }
      if (position) audio.currentTime = position;
      await mediaInfo(item);
      if (autoplay && mine === startSeq) await audio.play();
    } catch (e) {
      if (mine !== startSeq) return;
      // play() is cut short when you pick something else or press stop; that isn't a problem
      if (!(e && e.name === 'AbortError')) {
        error = st.kind === 'radio' ? 'station' : 'song';
        // the screen says so ("This station isn't playing right now"); note why, quietly, for anyone looking
        console.log('Metro Start music: couldn’t play ' + (item.name || item.title || '') + ': ' + (e && e.name ? e.name + ' (' + e.message + ')' : String(e)));
      }
    }
    if (mine !== startSeq) return;
    loading = false;
    send(true);
    save(true);
  }
  function stop() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    if (url) { URL.revokeObjectURL(url); url = ''; }
    st = { ...st, queue: [], index: -1, kind: 'none', position: 0 };
    if (navigator.mediaSession) navigator.mediaSession.metadata = null;
    send(true);
    save();
  }
  async function mediaInfo(item) {
    if (!navigator.mediaSession || typeof MediaMetadata === 'undefined') return;
    if (artUrl) { URL.revokeObjectURL(artUrl); artUrl = ''; }
    let artwork = [];
    try {
      const blob = item.art && (await MusicDB.get('art', item.art));
      if (blob) { artUrl = URL.createObjectURL(blob); artwork = [{ src: artUrl, sizes: '400x400', type: blob.type || 'image/jpeg' }]; }
    } catch { /* no picture */ }
    navigator.mediaSession.metadata = st.kind === 'radio'
      ? new MediaMetadata({ title: item.name, artist: item.kind || 'Radio', album: 'Metro Start radio', artwork })
      : new MediaMetadata({ title: item.title, artist: item.artist, album: item.album, artwork });
  }

  async function advance(manual) {
    if (st.kind === 'radio') return;
    if (st.repeat === 'one' && !manual) { audio.currentTime = 0; audio.play().catch(() => {}); return; }
    const n = nextIndex(1);
    if (n == null) { audio.pause(); st.position = 0; send(true); save(); return; }
    st.index = n;
    await start(0);
  }

  const commands = {
    hello() { send(true); },
    play({ queue, index = 0, kind = 'library', shuffle }) {
      st.queue = (queue || []).slice(0, 5000);
      if (!st.queue.length) return stop();
      st.kind = kind;
      if (shuffle != null) st.shuffle = !!shuffle;
      if (index < 0) index = Math.floor(Math.random() * st.queue.length); // "shuffle all" starts anywhere
      st.index = Math.min(index, st.queue.length - 1);
      if (st.shuffle && kind !== 'radio') reshuffle(st.index);
      return start(0);
    },
    toggle() {
      if (!current()) return;
      if (!audio.src || needAccess || error) return start(st.position || 0);
      if (audio.paused) return audio.play().catch(() => {});
      audio.pause();
    },
    pause() { audio.pause(); },
    resume() { return audio.src ? audio.play().catch(() => {}) : start(st.position || 0); },
    next() { return advance(true); },
    prev() {
      if (st.kind === 'radio') return;
      if (audio.currentTime > 4) { audio.currentTime = 0; return; }
      st.index = prevIndex();
      return start(0);
    },
    seek({ to }) { if (audio.src && isFinite(to)) { audio.currentTime = to; send(true); } },
    volume({ value }) { st.volume = Math.max(0, Math.min(1, value)); audio.volume = st.volume; send(true); save(true); },
    shuffle({ on }) { st.shuffle = on == null ? !st.shuffle : !!on; if (st.shuffle) reshuffle(st.index); send(true); save(true); },
    repeat({ mode }) { st.repeat = mode || ({ off: 'all', all: 'one', one: 'off' })[st.repeat]; send(true); save(true); },
    jump({ index }) { if (index >= 0 && index < st.queue.length) { st.index = index; return start(0); } },
    playNext({ items }) { if (st.kind !== 'library' || !current()) return commands.play({ queue: items, index: 0 }); st.queue.splice(st.index + 1, 0, ...items); if (st.shuffle) { const at = order.indexOf(st.index); order = order.map(i => (i > st.index ? i + items.length : i)); order.splice(at + 1, 0, ...items.map((_, k) => st.index + 1 + k)); } send(true); save(true); },
    enqueue({ items }) { if (st.kind !== 'library' || !current()) return commands.play({ queue: items, index: 0 }); const base = st.queue.length; st.queue.push(...items); if (st.shuffle) order.push(...items.map((_, k) => base + k)); send(true); save(true); },
    stop() { stop(); },
    retry() { return start(st.position || 0); },
  };
  ch.onmessage = e => {
    const m = e.data || {};
    if (m.type !== 'cmd' || !commands[m.cmd]) return;
    Promise.resolve(commands[m.cmd](m)).catch(err => console.warn('Metro Start music:', err));
  };

  audio.addEventListener('timeupdate', () => {
    st.position = audio.currentTime;
    if (buffering && !audio.paused) { buffering = false; send(true); return; } // sound is coming out, so it's not waiting any more
    send();
  });
  audio.addEventListener('play', () => send(true));
  audio.addEventListener('pause', () => { st.position = audio.currentTime; send(true); save(); });
  audio.addEventListener('waiting', () => { buffering = true; send(true); });
  audio.addEventListener('playing', () => { buffering = false; send(true); });
  audio.addEventListener('ended', () => advance(false));
  audio.addEventListener('error', () => {
    if (loading || !audio.src) return;
    error = st.kind === 'radio' ? 'station' : 'song';
    send(true);
    if (st.kind === 'library') setTimeout(() => { if (error) advance(true); }, 1500); // skip a song that won't play
  });
  audio.addEventListener('durationchange', async () => {
    const item = current();
    if (st.kind !== 'library' || !item || !isFinite(audio.duration)) return;
    const d = Math.round(audio.duration);
    if (item.duration !== d) {
      item.duration = d;
      try { const t = await MusicDB.get('tracks', item.id); if (t && t.duration !== d) { t.duration = d; await MusicDB.put('tracks', t); } } catch { /* fine */ }
    }
    send(true);
  });
  setInterval(() => { if (!audio.paused) save(); }, 5000);

  if (navigator.mediaSession) {
    const ms = navigator.mediaSession;
    const on = (a, f) => { try { ms.setActionHandler(a, f); } catch { /* not supported */ } };
    on('play', () => commands.resume());
    on('pause', () => commands.pause());
    on('nexttrack', () => commands.next());
    on('previoustrack', () => commands.prev());
    on('seekto', d => commands.seek({ to: d.seekTime }));
    on('stop', () => commands.pause());
  }

  // pick up where it left off
  (async () => {
    const saved = await store.get().catch(() => null);
    if (saved && Array.isArray(saved.queue)) {
      st = { ...st, ...saved };
      audio.volume = st.volume ?? 1;
      if (st.shuffle) reshuffle(st.index);
    }
    ch.postMessage({ type: 'ready' });
    send(true);
  })();

  return { _state: () => snapshot(), _audio: audio };
})();
