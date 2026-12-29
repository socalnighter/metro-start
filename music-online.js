'use strict';
/* Music details from free, open services, only after you say OK (Chrome asks once):
   - lyrics from LRCLIB (lrclib.net), looked up when you open lyrics for a song: its title, artist, album and length are sent
   - covers and missing details from MusicBrainz and the Cover Art Archive, for albums without a cover: the album and
     artist names are sent
   Nothing is sent before the OK, and your music files are never changed or uploaded. */
const MusicOnline = (() => {
  const ORIGINS = ['https://lrclib.net/*', 'https://musicbrainz.org/*', 'https://coverartarchive.org/*', 'https://*.archive.org/*'];
  const canAsk = () => typeof chrome !== 'undefined' && chrome.permissions && chrome.permissions.contains;
  let allowed = canAsk() ? null : true;
  const listeners = new Set();
  async function check() {
    if (!canAsk()) return true;
    const ok = await chrome.permissions.contains({ origins: ORIGINS }).catch(() => false);
    if (ok !== allowed) { allowed = ok; listeners.forEach(f => f(ok)); }
    return ok;
  }
  // must run from a click: Chrome only shows its question then
  async function ask() {
    if (!canAsk()) return true;
    const ok = await chrome.permissions.request({ origins: ORIGINS }).catch(() => false);
    if (ok !== allowed) { allowed = ok; listeners.forEach(f => f(ok)); }
    return ok;
  }
  if (canAsk() && chrome.permissions.onAdded) { chrome.permissions.onAdded.addListener(() => check()); chrome.permissions.onRemoved.addListener(() => check()); }

  async function get(url, as = 'json', ms = 12000) {
    if (allowed === null) await check();
    if (allowed === false) { const e = new Error('needs-permission'); e.needsPermission = true; throw e; }
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, credentials: 'omit', headers: as === 'json' ? { Accept: 'application/json' } : {} });
      if (r.status === 404) return null;
      if (!r.ok) { const e = new Error('http ' + r.status); e.status = r.status; throw e; }
      return as === 'blob' ? await r.blob() : await r.json();
    } finally { clearTimeout(timer); }
  }

  // ---------- lyrics
  // [mm:ss.xx] lines, several stamps on one line, and an [offset:±ms] tag
  function parseLrc(text) {
    const lines = [];
    let offset = 0;
    for (const raw of String(text || '').split(/\r?\n/)) {
      const off = /^\[offset:\s*([+-]?\d+)\s*\]/i.exec(raw);
      if (off) { offset = Number(off[1]) / 1000; continue; }
      const stamps = [];
      let rest = raw;
      let m;
      while ((m = /^\s*\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/.exec(rest))) {
        stamps.push(Number(m[1]) * 60 + Number(m[2].replace(':', '.')));
        rest = rest.slice(m[0].length);
      }
      if (!stamps.length) continue;
      const words = rest.replace(/<\d{1,3}:\d{1,2}(?:\.\d{1,3})?>/g, '').trim(); // word-by-word stamps: keep the words
      for (const t of stamps) lines.push({ t: Math.max(0, t - offset), text: words });
    }
    lines.sort((a, b) => a.t - b.t);
    return lines;
  }
  const isSynced = text => parseLrc(text).filter(l => l.text).length >= 3;
  const plainOf = text => String(text || '').replace(/^\s*\[[a-z]+:[^\]]*\]\s*$/gim, '').replace(/\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/g, '').replace(/\n{3,}/g, '\n\n').trim();
  // a song's lyrics from LRCLIB: the exact match first (title, artist, album, length), then a search by title and artist
  async function lrclib(t) {
    const q = new URLSearchParams({ track_name: t.title, artist_name: t.artist });
    if (t.album && !/^unknown album$/i.test(t.album)) q.set('album_name', t.album);
    if (t.duration) q.set('duration', String(Math.round(t.duration)));
    let hit = null;
    if (q.has('album_name') && q.has('duration')) hit = await get('https://lrclib.net/api/get?' + q.toString());
    if (!hit) {
      const rows = (await get('https://lrclib.net/api/search?' + new URLSearchParams({ track_name: t.title, artist_name: t.artist }).toString())) || [];
      const close = r => !t.duration || !r.duration || Math.abs(r.duration - t.duration) <= 4;
      hit = rows.find(r => close(r) && r.syncedLyrics) || rows.find(r => close(r) && (r.plainLyrics || r.instrumental)) || null;
    }
    if (!hit) return { kind: 'none', source: 'lrclib' };
    if (hit.instrumental) return { kind: 'instrumental', source: 'lrclib' };
    if (hit.syncedLyrics && isSynced(hit.syncedLyrics)) return { kind: 'synced', text: hit.syncedLyrics, source: 'lrclib' };
    if (hit.plainLyrics) return { kind: 'plain', text: hit.plainLyrics, source: 'lrclib' };
    return { kind: 'none', source: 'lrclib' };
  }

  // ---------- covers and details (MusicBrainz asks for no more than one request a second)
  let lastMb = 0;
  async function mb(path) {
    const wait = lastMb + 1100 - Date.now();
    if (wait > 0) await new Promise(r => setTimeout(r, wait));
    lastMb = Date.now();
    return get('https://musicbrainz.org/ws/2/' + path + (path.includes('?') ? '&' : '?') + 'fmt=json');
  }
  const lucene = s => '"' + String(s).replace(/(["\\])/g, '\\$1') + '"';
  const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s*[([].*?[)\]]\s*/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
  // the album on MusicBrainz, its front cover (500px), first year and main genre
  async function album(title, artist) {
    if (!title || /^unknown album$/i.test(title)) return null;
    const q = `release:${lucene(title)}` + (artist && !/^unknown artist$/i.test(artist) ? ` AND artist:${lucene(artist)}` : '');
    const res = await mb('release/?limit=8&query=' + encodeURIComponent(q));
    const rows = (res && res.releases) || [];
    const want = norm(title), who = norm(artist);
    const ok = rows.filter(r => (r.score || 0) >= 85 && norm(r.title) === want &&
      (!who || (r['artist-credit'] || []).some(c => norm(c.name || (c.artist && c.artist.name)) === who || norm(c.artist && c.artist.name) === who)));
    if (!ok.length) return null;
    const best = ok[0];
    const rg = best['release-group'] && best['release-group'].id;
    const years = ok.map(r => parseInt(String(r.date || '').slice(0, 4), 10)).filter(y => y > 1000);
    const out = { mbid: best.id, group: rg || '', year: years.length ? Math.min(...years) : 0, genre: '', cover: null };
    // the cover: the album's own picture, else the first release that has one
    for (const url of [rg && `https://coverartarchive.org/release-group/${rg}/front-500`, ...ok.slice(0, 3).map(r => `https://coverartarchive.org/release/${r.id}/front-500`)].filter(Boolean)) {
      try { const b = await get(url, 'blob', 20000); if (b && b.size > 500 && /^image\//.test(b.type || 'image/jpeg')) { out.cover = b; break; } } catch { /* try the next */ }
    }
    if (rg) {
      try {
        const g = await mb('release-group/' + rg + '?inc=genres');
        const top = ((g && g.genres) || []).sort((a, b) => (b.count || 0) - (a.count || 0))[0];
        if (top && top.name) out.genre = top.name.replace(/\b\w/g, c => c.toUpperCase());
      } catch { /* no genre */ }
    }
    return out;
  }

  return { ORIGINS, check, ask, allowed: () => allowed, onChange: f => listeners.add(f), parseLrc, isSynced, plainOf, lrclib, album, _norm: norm };
})();
if (typeof module !== 'undefined') module.exports = MusicOnline;
