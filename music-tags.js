'use strict';
/* Reads a song's details from the file itself: title, artist, album, album artist, track, disc, genre, year,
   length when the file says it, and the cover picture. MP3 (ID3v2 and ID3v1), M4A/AAC/ALAC (MP4 tags),
   FLAC, OGG Vorbis and Opus. Nothing is looked up online. Works on a File (or Blob). */
const MusicTags = (() => {
  const td8 = new TextDecoder('utf-8'), td16le = new TextDecoder('utf-16le'), td16be = new TextDecoder('utf-16be'), tdl1 = new TextDecoder('latin1');
  const clean = s => String(s || '').replace(/\0+$/g, '').replace(/\0/g, ' ').trim();
  async function bytes(file, start, end) {
    if (start < 0) start = Math.max(0, file.size + start);
    return new Uint8Array(await file.slice(start, end).arrayBuffer());
  }
  const u32 = (b, i) => ((b[i] << 24) >>> 0) + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3];
  const u32le = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
  const syncsafe = (b, i) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3];
  const str4 = (b, i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]);
  function num(s) { const m = /^\s*(\d+)/.exec(String(s || '')); return m ? +m[1] : 0; }

  // ---------- ID3v2 (and the old ID3v1 at the end)
  function textOf(b, enc) {
    if (!b.length) return '';
    if (enc === 0) return clean(tdl1.decode(b));
    if (enc === 3) return clean(td8.decode(b));
    if (enc === 1) {
      if (b[0] === 0xff && b[1] === 0xfe) return clean(td16le.decode(b.subarray(2)));
      if (b[0] === 0xfe && b[1] === 0xff) return clean(td16be.decode(b.subarray(2)));
      return clean(td16le.decode(b));
    }
    return clean(td16be.decode(b));
  }
  function termIndex(b, start, enc) { // end of a text that ends with a null (one or two bytes)
    if (enc === 1 || enc === 2) { for (let i = start; i + 1 < b.length; i += 2) if (b[i] === 0 && b[i + 1] === 0) return i; return b.length; }
    for (let i = start; i < b.length; i++) if (b[i] === 0) return i;
    return b.length;
  }
  function unsync(b) { // undo ID3 "unsynchronisation" (FF 00 → FF)
    const out = [];
    for (let i = 0; i < b.length; i++) { out.push(b[i]); if (b[i] === 0xff && b[i + 1] === 0) i++; }
    return Uint8Array.from(out);
  }
  async function id3(file) {
    const head = await bytes(file, 0, 10);
    if (head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return null;
    const ver = head[3], flags = head[5];
    const size = syncsafe(head, 6);
    let b = await bytes(file, 10, 10 + Math.min(size, 16 * 1024 * 1024));
    if ((flags & 0x80) && ver < 4) b = unsync(b);
    let i = 0;
    if (flags & 0x40) i += ver === 4 ? syncsafe(b, 0) : u32(b, 0) + 4; // extended header
    const t = {};
    const short = ver === 2;
    const map = short
      ? { TT2: 'title', TP1: 'artist', TP2: 'albumArtist', TAL: 'album', TRK: 'track', TPA: 'disc', TCO: 'genre', TYE: 'year' }
      : { TIT2: 'title', TPE1: 'artist', TPE2: 'albumArtist', TALB: 'album', TRCK: 'track', TPOS: 'disc', TCON: 'genre', TYER: 'year', TDRC: 'year', TLEN: 'tlen' };
    while (i < b.length) {
      const idLen = short ? 3 : 4;
      if (i + (short ? 6 : 10) > b.length || b[i] === 0) break;
      const id = String.fromCharCode(...b.subarray(i, i + idLen));
      let fsize = short ? (b[i + 3] << 16) | (b[i + 4] << 8) | b[i + 5] : ver === 4 ? syncsafe(b, i + 4) : u32(b, i + 4);
      const fflags = short ? 0 : b[i + 9];
      i += short ? 6 : 10;
      if (fsize <= 0 || i + fsize > b.length) break;
      let f = b.subarray(i, i + fsize);
      i += fsize;
      if (ver === 4 && (fflags & 0x02)) f = unsync(f);
      if (ver === 4 && (fflags & 0x01)) f = f.subarray(4); // data length indicator
      if (map[id]) { if (!t[map[id]]) t[map[id]] = textOf(f.subarray(1), f[0]); continue; }
      if ((id === 'TXXX' || id === 'TXX') && !t.lyrics && f.length > 3) { // some programs keep lyrics in a user text frame
        const enc = f[0];
        const e = termIndex(f, 1, enc);
        const desc = textOf(f.subarray(1, e), enc).toLowerCase();
        if (/^(unsynced ?)?lyrics(-[a-z]{3})?$/.test(desc)) t.lyrics = textOf(f.subarray(e + (enc === 1 || enc === 2 ? 2 : 1)), enc);
        continue;
      }
      if ((id === 'USLT' || id === 'ULT') && !t.lyrics && f.length > 5) { // unsynced lyrics: encoding, language, description, text
        const enc = f[0];
        const e = termIndex(f, 4, enc);
        t.lyrics = textOf(f.subarray(e + (enc === 1 || enc === 2 ? 2 : 1)), enc);
        continue;
      }
      if ((id === 'APIC' || id === 'PIC') && !t.picture) {
        const enc = f[0];
        let p = 1, mime;
        if (short) { mime = String.fromCharCode(f[1], f[2], f[3]).toLowerCase() === 'png' ? 'image/png' : 'image/jpeg'; p = 4; }
        else { const e = termIndex(f, 1, 0); mime = tdl1.decode(f.subarray(1, e)) || 'image/jpeg'; p = e + 1; }
        const type = f[p]; p++;
        const e2 = termIndex(f, p, enc);
        p = e2 + (enc === 1 || enc === 2 ? 2 : 1);
        const data = f.subarray(p);
        if (data.length > 64 && (type === 3 || type === 0 || !t.picture)) t.picture = { mime: /^image\//.test(mime) ? mime : 'image/' + mime.replace(/^-->$/, 'jpeg'), data: data.slice() };
      }
    }
    if (t.genre) t.genre = t.genre.replace(/^\((\d+)\)$/, (m, n) => GENRES[+n] || m).replace(/^(\d+)$/, (m, n) => GENRES[+n] || m);
    if (t.tlen) { t.duration = num(t.tlen) / 1000; delete t.tlen; }
    return t;
  }
  async function id3v1(file) {
    if (file.size < 128) return null;
    const b = await bytes(file, file.size - 128, file.size);
    if (b[0] !== 0x54 || b[1] !== 0x41 || b[2] !== 0x47) return null;
    const s = (a, z) => clean(tdl1.decode(b.subarray(a, z)));
    return { title: s(3, 33), artist: s(33, 63), album: s(63, 93), year: s(93, 97), track: b[125] === 0 && b[126] ? String(b[126]) : '', genre: GENRES[b[127]] || '' };
  }

  // ---------- MP4 (M4A, AAC, ALAC)
  async function atomsAt(file, start, end) {
    const out = [];
    let p = start;
    while (p + 8 <= end && out.length < 500) {
      const h = await bytes(file, p, p + 16);
      let size = u32(h, 0);
      const type = str4(h, 4);
      let hdr = 8;
      if (size === 1) { size = u32(h, 8) * 4294967296 + u32(h, 12); hdr = 16; }
      else if (size === 0) size = end - p;
      if (size < hdr) break;
      out.push({ type, start: p, hdr, size });
      p += size;
    }
    return out;
  }
  async function mp4(file) {
    const head = await bytes(file, 4, 8);
    if (str4(head, 0) !== 'ftyp') return null;
    const top = await atomsAt(file, 0, file.size);
    const moov = top.find(a => a.type === 'moov');
    if (!moov || moov.size > 64 * 1024 * 1024) return {};
    const b = await bytes(file, moov.start, moov.start + moov.size);
    const kids = (s, e) => { const out = []; let p = s; while (p + 8 <= e) { const size = u32(b, p); if (size < 8 || p + size > e) break; out.push({ type: str4(b, p + 4), s: p + 8, e: p + size }); p += size; } return out; };
    const t = {};
    const level1 = kids(8, b.length);
    const mvhd = level1.find(a => a.type === 'mvhd');
    if (mvhd) {
      const v = b[mvhd.s];
      const scale = v === 1 ? u32(b, mvhd.s + 20) : u32(b, mvhd.s + 12);
      const dur = v === 1 ? u32(b, mvhd.s + 24) * 4294967296 + u32(b, mvhd.s + 28) : u32(b, mvhd.s + 16);
      if (scale) t.duration = dur / scale;
    }
    const udta = level1.find(a => a.type === 'udta');
    const meta = udta && kids(udta.s, udta.e).find(a => a.type === 'meta');
    const ilst = meta && kids(meta.s + 4, meta.e).find(a => a.type === 'ilst');
    if (!ilst) return t;
    const names = { '©nam': 'title', '©ART': 'artist', 'aART': 'albumArtist', '©alb': 'album', '©gen': 'genre', '©day': 'year', '©lyr': 'lyrics' };
    for (const item of kids(ilst.s, ilst.e)) {
      const data = kids(item.s, item.e).find(a => a.type === 'data');
      if (!data) continue;
      const kind = u32(b, data.s) & 0xffffff;
      const payload = b.subarray(data.s + 8, data.e);
      if (item.type === '©lyr') t.lyrics = td8.decode(payload);
      else if (names[item.type]) t[names[item.type]] = clean(td8.decode(payload));
      else if (item.type === 'trkn' && payload.length >= 4) t.track = String((payload[2] << 8) | payload[3]);
      else if (item.type === 'disk' && payload.length >= 4) t.disc = String((payload[2] << 8) | payload[3]);
      else if (item.type === 'gnre' && payload.length >= 2) t.genre = t.genre || GENRES[((payload[0] << 8) | payload[1]) - 1] || '';
      else if (item.type === 'covr' && !t.picture && payload.length > 64) t.picture = { mime: kind === 14 ? 'image/png' : 'image/jpeg', data: payload.slice() };
    }
    return t;
  }

  // ---------- Vorbis comments (FLAC, OGG Vorbis, Opus)
  const VC = { TITLE: 'title', ARTIST: 'artist', ALBUMARTIST: 'albumArtist', 'ALBUM ARTIST': 'albumArtist', ALBUM: 'album', TRACKNUMBER: 'track', DISCNUMBER: 'disc', GENRE: 'genre', DATE: 'year' };
  function vorbisComments(b, i, t) {
    const vlen = u32le(b, i); i += 4 + vlen;
    const n = u32le(b, i); i += 4;
    for (let k = 0; k < n && i + 4 <= b.length; k++) {
      const len = u32le(b, i); i += 4;
      const s = td8.decode(b.subarray(i, i + len)); i += len;
      const eq = s.indexOf('=');
      if (eq < 0) continue;
      const key = s.slice(0, eq).toUpperCase(), val = s.slice(eq + 1);
      if (VC[key] && !t[VC[key]]) t[VC[key]] = clean(val);
      if ((key === 'LYRICS' || key === 'UNSYNCEDLYRICS') && !t.lyrics) t.lyrics = val;
      if (key === 'METADATA_BLOCK_PICTURE' && !t.picture) {
        try { const bin = Uint8Array.from(atob(val), c => c.charCodeAt(0)); t.picture = flacPicture(bin); } catch { /* skip */ }
      }
    }
  }
  function flacPicture(b) {
    let i = 4;
    const ml = u32(b, i); i += 4;
    const mime = tdl1.decode(b.subarray(i, i + ml)); i += ml;
    const dl = u32(b, i); i += 4 + dl + 16;
    const len = u32(b, i); i += 4;
    return { mime: mime || 'image/jpeg', data: b.slice(i, i + len) };
  }
  async function flac(file) {
    const head = await bytes(file, 0, 4);
    if (str4(head, 0) !== 'fLaC') return null;
    const t = {};
    let p = 4;
    for (let k = 0; k < 64; k++) {
      const h = await bytes(file, p, p + 4);
      const last = h[0] & 0x80, type = h[0] & 0x7f, len = (h[1] << 16) | (h[2] << 8) | h[3];
      p += 4;
      if (type === 0 || type === 4 || (type === 6 && !t.picture && len < 16 * 1024 * 1024)) {
        const b = await bytes(file, p, p + len);
        if (type === 0) {
          const rate = (b[10] << 12) | (b[11] << 4) | (b[12] >> 4);
          const total = (b[13] & 0x0f) * 4294967296 + u32(b, 14);
          if (rate) t.duration = total / rate;
        } else if (type === 4) vorbisComments(b, 0, t);
        else t.picture = flacPicture(b);
      }
      p += len;
      if (last || p >= file.size) break;
    }
    return t;
  }
  async function ogg(file) {
    const b = await bytes(file, 0, Math.min(file.size, 1024 * 1024));
    if (str4(b, 0) !== 'OggS') return null;
    // join the pages into packets until the comment packet is complete
    const packets = [];
    let cur = [], p = 0;
    while (p + 27 <= b.length && packets.length < 3) {
      if (str4(b, p) !== 'OggS') break;
      const segs = b[p + 26];
      const table = b.subarray(p + 27, p + 27 + segs);
      let q = p + 27 + segs;
      for (const len of table) {
        cur.push(b.subarray(q, q + len)); q += len;
        if (len < 255) { const total = cur.reduce((a, c) => a + c.length, 0); const pk = new Uint8Array(total); let o = 0; for (const c of cur) { pk.set(c, o); o += c.length; } packets.push(pk); cur = []; }
      }
      p = q;
    }
    const t = {};
    for (const pk of packets) {
      if (pk[0] === 3 && tdl1.decode(pk.subarray(1, 7)) === 'vorbis') { vorbisComments(pk, 7, t); break; }
      if (tdl1.decode(pk.subarray(0, 8)) === 'OpusTags') { vorbisComments(pk, 8, t); break; }
    }
    // length: the last page's granule position
    const tail = await bytes(file, -65536);
    for (let i = tail.length - 27; i >= 0; i--) {
      if (tail[i] === 0x4f && tail[i + 1] === 0x67 && tail[i + 2] === 0x67 && tail[i + 3] === 0x53) {
        const gran = u32le(tail, i + 6) + u32le(tail, i + 10) * 4294967296;
        const opus = packets[0] && tdl1.decode(packets[0].subarray(0, 8)) === 'OpusHead';
        const rate = opus ? 48000 : packets[0] && packets[0][0] === 1 ? u32le(packets[0], 12) : 0;
        if (rate && gran > 0) t.duration = gran / rate;
        break;
      }
    }
    return t;
  }

  // ---------- MP3 length: from the Xing/Info/VBRI header, else from the bit rate
  async function mp3Length(file) {
    const head = await bytes(file, 0, 10);
    let start = 0;
    if (head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) start = 10 + syncsafe(head, 6) + (head[5] & 0x10 ? 10 : 0);
    const b = await bytes(file, start, start + 16384);
    let i = 0;
    while (i + 4 < b.length && !(b[i] === 0xff && (b[i + 1] & 0xe0) === 0xe0)) i++;
    if (i + 4 >= b.length) return 0;
    const v = (b[i + 1] >> 3) & 3, layer = (b[i + 1] >> 1) & 3, bi = b[i + 2] >> 4, si = (b[i + 2] >> 2) & 3, mode = b[i + 3] >> 6;
    if (layer !== 1 || bi === 0 || bi === 15 || si === 3) return 0; // Layer III only
    const v1 = v === 3;
    const rates = v1 ? [44100, 48000, 32000] : v === 2 ? [22050, 24000, 16000] : [11025, 12000, 8000];
    const kbps = (v1 ? [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320] : [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160])[bi];
    const rate = rates[si], spf = v1 ? 1152 : 576;
    const side = v1 ? (mode === 3 ? 17 : 32) : (mode === 3 ? 9 : 17);
    const x = i + 4 + side;
    const tag = String.fromCharCode(b[x], b[x + 1], b[x + 2], b[x + 3]);
    if ((tag === 'Xing' || tag === 'Info') && (b[x + 7] & 1)) return u32(b, x + 8) * spf / rate;
    if (String.fromCharCode(b[i + 36], b[i + 37], b[i + 38], b[i + 39]) === 'VBRI') return u32(b, i + 50) * spf / rate;
    return ((file.size - start - i) * 8) / (kbps * 1000);
  }

  // ---------- one call for any song: tags, then what the file and folder names say
  async function read(file, path) {
    let t = null;
    try { t = (await id3(file)) || (await mp4(file)) || (await flac(file)) || (await ogg(file)); } catch { t = null; }
    if (!t || (!t.title && !t.artist)) { try { const v1 = await id3v1(file); if (v1) t = { ...v1, ...(t || {}) }; } catch { /* none */ } }
    t = t || {};
    if (!t.duration && /\.mp3$/i.test(path || file.name || '')) { try { t.duration = await mp3Length(file); } catch { /* unknown */ } }
    // Artist/Album/01 Title.mp3 is the usual way music folders are kept
    const parts = String(path || file.name).split('/');
    const fileName = parts[parts.length - 1].replace(/\.[^.]+$/, '');
    const folder = parts.length > 1 ? parts[parts.length - 2] : '';
    const parent = parts.length > 2 ? parts[parts.length - 3] : '';
    let title = t.title, artist = t.artist;
    if (!title) {
      const m = /^(?:(\d{1,3})[\s.\-_]+)?(?:(.+?)\s+-\s+)?(.+)$/.exec(fileName);
      title = m ? m[3] : fileName;
      if (!artist && m && m[2]) artist = m[2];
      if (!t.track && m && m[1]) t.track = m[1];
    }
    return {
      title: title.trim(),
      artist: (artist || t.albumArtist || parent || '').trim() || 'Unknown artist',
      albumArtist: (t.albumArtist || artist || parent || '').trim() || 'Unknown artist',
      album: (t.album || folder || '').trim() || 'Unknown album',
      track: num(t.track), disc: num(t.disc) || 1,
      genre: (t.genre || '').trim(), year: num(t.year),
      duration: t.duration && isFinite(t.duration) ? Math.round(t.duration) : 0,
      picture: t.picture || null,
      lyrics: typeof t.lyrics === 'string' ? t.lyrics.replace(/\r\n?/g, '\n').replace(/\u0000+$/, '').trim() : '',
    };
  }

  const GENRES = ['Blues', 'Classic Rock', 'Country', 'Dance', 'Disco', 'Funk', 'Grunge', 'Hip-Hop', 'Jazz', 'Metal', 'New Age', 'Oldies', 'Other', 'Pop', 'R&B', 'Rap', 'Reggae', 'Rock', 'Techno', 'Industrial', 'Alternative', 'Ska', 'Death Metal', 'Pranks', 'Soundtrack', 'Euro-Techno', 'Ambient', 'Trip-Hop', 'Vocal', 'Jazz+Funk', 'Fusion', 'Trance', 'Classical', 'Instrumental', 'Acid', 'House', 'Game', 'Sound Clip', 'Gospel', 'Noise', 'Alternative Rock', 'Bass', 'Soul', 'Punk', 'Space', 'Meditative', 'Instrumental Pop', 'Instrumental Rock', 'Ethnic', 'Gothic', 'Darkwave', 'Techno-Industrial', 'Electronic', 'Pop-Folk', 'Eurodance', 'Dream', 'Southern Rock', 'Comedy', 'Cult', 'Gangsta', 'Top 40', 'Christian Rap', 'Pop/Funk', 'Jungle', 'Native American', 'Cabaret', 'New Wave', 'Psychedelic', 'Rave', 'Showtunes', 'Trailer', 'Lo-Fi', 'Tribal', 'Acid Punk', 'Acid Jazz', 'Polka', 'Retro', 'Musical', 'Rock & Roll', 'Hard Rock'];
  const AUDIO = /\.(mp3|m4a|m4b|aac|mp4|flac|ogg|oga|opus|wav|webm|weba)$/i;
  return { read, AUDIO };
})();
if (typeof module !== 'undefined') module.exports = MusicTags;
