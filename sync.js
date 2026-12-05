'use strict';
/* Sync across computers, through Chrome's own sync (chrome.storage.sync) for the Google account signed in to Chrome.
   Nothing goes to any other server. Chrome gives each extension about 100 KB of sync space in items of 8 KB,
   so the Start screen is compressed and split into pieces: 'ms:meta' says how many pieces there are and who wrote them.
   The app decides what goes in (hooks.collect) and how a copy from another computer is used (hooks.apply). */
const Sync = (() => {
  const area = typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync ? chrome.storage.sync : null;
  const META = 'ms:meta';
  const PIECE = 7600;      // characters per piece (each sync item may hold 8192 bytes, key included)
  const LIMIT = 98000;     // all pieces together, under Chrome's 102,400-byte total
  const DEVICE_KEY = 'syncDevice';
  let hooks = null;
  let on = false;
  let device = '';
  let lastSent = '';        // what this computer last sent, so an unchanged Start isn't sent again
  let lastSeen = 0;         // time of the newest copy this computer has sent or used (kept, so a restart knows it)
  let dirtyAt = 0;          // when this computer last changed something (kept, so offline edits aren't overwritten)
  const remember = () => Store.set('syncSeen', { seen: lastSeen, dirty: dirtyAt }).catch(() => {});
  let status = { state: 'off' };

  const available = () => !!area && typeof CompressionStream !== 'undefined';

  function report(next) {
    status = { ...status, ...next };
    if (hooks && hooks.onStatus) hooks.onStatus(status);
  }

  // ---- packing: JSON → deflate → base64
  async function pack(text) {
    const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  async function unpack(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(stream).text();
  }

  // The newest copy in Chrome sync: { meta, data } or null
  async function read() {
    const meta = (await area.get(META))[META];
    if (!meta || !Number.isInteger(meta.n) || meta.n < 1 || meta.n > 40) return null;
    const keys = Array.from({ length: meta.n }, (_, i) => `ms:${i}`);
    const got = await area.get(keys);
    const packed = keys.map(k => got[k] || '').join('');
    if (packed.length !== meta.size) return null; // pieces from two different saves; the next change event brings the rest
    return { meta, data: JSON.parse(await unpack(packed)) };
  }

  async function send(force = false) {
    if (!on || !hooks) return;
    const text = JSON.stringify(hooks.collect());
    if (!force && text === lastSent) return;
    report({ state: 'saving' });
    try {
      const packed = await pack(text);
      if (packed.length > LIMIT) {
        report({ state: 'full', size: packed.length, limit: LIMIT });
        return;
      }
      const pieces = [];
      for (let i = 0; i < packed.length; i += PIECE) pieces.push(packed.slice(i, i + PIECE));
      const meta = { v: 1, n: pieces.length, size: packed.length, at: Date.now(), device };
      const items = { [META]: meta };
      pieces.forEach((p, i) => { items[`ms:${i}`] = p; });
      const old = (await area.get(META))[META];
      await area.set(items);
      if (old && old.n > pieces.length) await area.remove(Array.from({ length: old.n - pieces.length }, (_, i) => `ms:${pieces.length + i}`));
      lastSent = text;
      lastSeen = meta.at;
      remember();
      report({ state: 'ok', at: meta.at, size: packed.length, limit: LIMIT });
    } catch (e) {
      // most likely Chrome's limit on how often sync may be written; try again a little later
      report({ state: 'error', message: e && e.message ? e.message : String(e) });
      setTimeout(() => send(), 60e3);
    }
  }
  let timer = 0;
  // Called after every local change: sends a few seconds later, so a burst of edits is one write
  function changed() {
    if (!on) return;
    dirtyAt = Date.now();
    remember();
    clearTimeout(timer);
    timer = setTimeout(() => send(), 3000);
  }

  // A newer copy from another computer: use it
  async function receive() {
    if (!on || !hooks) return;
    try {
      const got = await read();
      if (!got || got.meta.device === device || got.meta.at <= lastSeen) return;
      // this computer changed things after that copy was made (e.g. while offline): keep ours and send it instead
      if (dirtyAt > got.meta.at && dirtyAt > lastSeen) { send(true); return; }
      lastSeen = got.meta.at;
      remember();
      await hooks.apply(got.data);
      lastSent = JSON.stringify(hooks.collect());
      report({ state: 'ok', at: got.meta.at, size: got.meta.size, limit: LIMIT, from: 'other' });
    } catch (e) {
      report({ state: 'error', message: e && e.message ? e.message : String(e) });
    }
  }

  async function init(h, enabled) {
    hooks = h;
    if (!available()) { report({ state: 'unavailable' }); return; }
    const seen = await Store.get('syncSeen', null);
    if (seen) { lastSeen = +seen.seen || 0; dirtyAt = +seen.dirty || 0; }
    device = await Store.get(DEVICE_KEY, '');
    if (!device) { device = Math.random().toString(36).slice(2, 12); await Store.set(DEVICE_KEY, device); }
    chrome.storage.onChanged.addListener((changes, where) => {
      if (where === 'sync' && changes[META] && changes[META].newValue) receive();
    });
    if (enabled) { on = true; report({ state: 'ok' }); await receive(); changed(); }
  }

  // Turning sync on. If another computer already saved a copy, `choice` decides: 'theirs' uses it, 'mine' replaces it.
  async function peek() {
    if (!available()) return null;
    try { const got = await read(); return got && got.meta.device !== device ? got.meta : null; } catch { return null; }
  }
  async function enable(choice = 'mine') {
    if (!available()) return;
    on = true;
    if (choice === 'theirs') { lastSeen = 0; dirtyAt = 0; await receive(); } else await send(true);
  }
  function disable() { on = false; clearTimeout(timer); report({ state: 'off' }); }

  return { available, init, changed, enable, disable, peek, status: () => status, LIMIT, _pack: pack, _unpack: unpack };
})();
