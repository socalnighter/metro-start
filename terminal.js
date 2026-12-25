'use strict';
/* Terminal: move around Start and your Chrome bookmarks with shell commands.
   ~ is Start (tiles and folders); /bookmarks is Chrome's bookmarks (Chrome asks for the bookmarks permission the first time).
   It only reads and opens: nothing is moved, renamed or deleted, and nothing typed runs as code.
   Uses app.js's globals (tiles, openUrl, expandNote, openGame, I18N, Notes, Store …). */
const Term = (() => {
  const $ = s => document.querySelector(s);
  const panel = $('#term'), out = $('#term-out'), input = $('#term-in'), promptEl = $('#term-prompt');
  const T = (s, v) => I18N.t(s, v);
  let cwd = { root: 'start', path: [] }; // path: the folder ids from the root down
  let lastDir = null;
  let history = [];
  let hIndex = -1;
  let draft = '';
  let bmTree = null; // Chrome's bookmarks, read when first needed
  let ticker = 0; // the countdown's timer
  let loaded = false;

  // ---------- the two trees as one set of nodes: { name, kind: dir|link|note|feed|game|other, url, kids(), tile }
  const ICON = { dir: '📁', link: '🌐', note: '📝', feed: '📰', game: '🎮', other: '▫️' };
  function fromTile(t) {
    const kind = t.type === 'folder' ? 'dir' : t.type === 'link' ? 'link' : t.type === 'note' ? 'note' : t.type === 'feed' ? 'feed' : t.type === 'game' ? 'game' : 'other';
    const name = t.type === 'note' ? Notes.firstLine(t).slice(0, 60) : shownTitle(t);
    return { id: t.id, name: String(name || t.title || 'Untitled'), kind, url: t.type === 'link' ? t.url : t.type === 'feed' ? feedHome(t) : '', tile: t,
      kids: t.type === 'folder' ? async () => (t.children || []).map(fromTile) : null };
  }
  function fromBm(n) {
    if (n.url) return { id: n.id, name: n.title || prettyName(n.url), kind: 'link', url: n.url, kids: null };
    return { id: n.id, name: n.title || T('Bookmarks'), kind: 'dir', url: '', kids: async () => (n.children || []).map(fromBm) };
  }
  const startRoot = () => ({ id: '~', name: '~', kind: 'dir', kids: async () => tiles.map(fromTile) });
  async function bookmarks(ask) {
    if (bmTree) return bmTree;
    if (typeof chrome === 'undefined' || !chrome.permissions) throw new Error(T('Bookmarks need Metro Start installed as an extension.'));
    let ok = await chrome.permissions.contains({ permissions: ['bookmarks'] }).catch(() => false);
    if (!ok && ask) ok = await chrome.permissions.request({ permissions: ['bookmarks'] }).catch(() => false);
    if (!ok || !chrome.bookmarks) throw new Error(T('Metro Start needs permission to read your bookmarks. Type cd /bookmarks again and choose Allow.'));
    const [top] = await chrome.bookmarks.getTree();
    bmTree = top;
    return bmTree;
  }
  const bmRoot = async ask => {
    const top = await bookmarks(ask); // ask right away (cd /bookmarks), not on the first ls
    return { id: 'bm', name: 'bookmarks', kind: 'dir', kids: async () => (top.children || []).map(fromBm) };
  };
  const slashRoot = { id: '/', name: '/', kind: 'dir', kids: async () => [{ ...startRoot(), name: 'start' }, { id: 'bm', name: 'bookmarks', kind: 'dir', kids: null, lazy: true }] };

  // Walk a cwd to its node chain; null if a folder is gone (deleted since)
  async function chain(c, ask) {
    if (c.root === '/') return [slashRoot];
    let node = c.root === 'bm' ? await bmRoot(ask) : startRoot();
    const nodes = [node];
    for (const id of c.path) {
      const next = (await node.kids()).find(k => k.id === id && k.kind === 'dir');
      if (!next) return null;
      node = next;
      nodes.push(node);
    }
    return nodes;
  }
  function label(c, nodes) {
    if (c.root === '/') return '/';
    const names = nodes.slice(1).map(n => n.name);
    return (c.root === 'bm' ? '/bookmarks' : '~') + (names.length ? '/' + names.join('/') : '');
  }

  // ---------- finding things by name: exact, then a unique start of a name, then a unique part of one
  const norm = s => String(s).toLowerCase().replace(/\s+/g, ' ').trim();
  function pick(list, word) {
    if (/^\d+$/.test(word) && +word >= 1 && +word <= list.length) return { hit: list[+word - 1] };
    const w = norm(word.replace(/\/+$/, ''));
    let m = list.filter(n => norm(n.name) === w);
    if (m.length === 1) return { hit: m[0] };
    if (m.length > 1) return { many: m };
    m = list.filter(n => norm(n.name).startsWith(w));
    if (m.length === 1) return { hit: m[0] };
    if (m.length > 1) return { many: m };
    m = list.filter(n => norm(n.name).includes(w));
    if (m.length === 1) return { hit: m[0] };
    if (m.length > 1) return { many: m };
    return { none: true, near: closest(list.map(n => n.name), w) };
  }
  function lev(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  function closest(names, w) {
    let best = null, score = Infinity;
    for (const n of names) { const s = lev(norm(n).slice(0, w.length + 3), w); if (s < score) { score = s; best = n; } }
    return best && score <= Math.max(2, Math.floor(w.length / 3)) ? best : null;
  }

  // Resolve a path ("Work/Reports", "..", "~/News", "/bookmarks/Bookmarks bar") to a cwd and its final node
  async function resolve(path, ask) {
    let c = { root: cwd.root, path: [...cwd.path] };
    let p = String(path);
    if (p === '-') return lastDir ? { c: lastDir } : { err: T('cd: no previous folder') };
    if (p === '~' || p.startsWith('~/')) { c = { root: 'start', path: [] }; p = p.slice(1); }
    else if (/^\/bookmarks(\/|$)/i.test(p)) { c = { root: 'bm', path: [] }; p = p.slice(10); }
    else if (/^\/start(\/|$)/i.test(p)) { c = { root: 'start', path: [] }; p = p.slice(6); }
    else if (p === '/' || p.startsWith('/')) { c = { root: '/', path: [] }; p = p.slice(1); }
    const parts = p.split('/').filter(x => x && x !== '.');
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (part === '..') {
        if (c.path.length) c.path.pop();
        else if (c.root !== '/') c = { root: '/', path: [] };
        continue;
      }
      if (c.root === '/') {
        if (/^(start|~)$/i.test(part)) { c = { root: 'start', path: [] }; continue; }
        if (/^bookmarks?$/i.test(part)) { c = { root: 'bm', path: [] }; continue; }
        return { err: T('No such folder: {x}', { x: part }) };
      }
      const nodes = await chain(c, ask);
      if (!nodes) return { err: T('That folder is gone.') };
      const list = await nodes[nodes.length - 1].kids();
      const r = pick(list, part);
      if (r.many) return { err: T('“{x}” could be: {list}', { x: part, list: r.many.slice(0, 6).map(n => n.name).join(', ') }) };
      if (r.none) return { err: T('No such folder or item: {x}', { x: part }) + (r.near ? ` · ${T('did you mean {x}?', { x: r.near })}` : '') };
      if (r.hit.kind !== 'dir') {
        if (i === parts.length - 1) return { c, item: r.hit };
        return { err: T('Not a folder: {x}', { x: r.hit.name }) };
      }
      c.path.push(r.hit.id);
    }
    return { c };
  }

  // ---------- output (always text, never HTML)
  function line(...parts) {
    const div = document.createElement('div');
    div.className = 'term-line';
    for (const p of parts) {
      if (p == null) continue;
      if (typeof p === 'string') div.append(p);
      else div.append(p);
    }
    out.append(div);
    while (out.childElementCount > 600) out.firstElementChild.remove();
    out.scrollTop = out.scrollHeight;
    return div;
  }
  const toEnd = () => { out.scrollTop = out.scrollHeight; };
  const span = (cls, text) => { const s = document.createElement('span'); s.className = cls; s.textContent = text; return s; };
  const err = msg => line(span('term-err', msg));
  const dim = msg => line(span('term-dim', msg));
  function clickable(n, text) {
    const s = span('term-item term-' + n.kind, text);
    s.tabIndex = -1;
    s.title = n.url || n.name;
    s.addEventListener('click', () => (n.kind === 'dir' ? run(`cd ${quote(n.name)}`) : run(`open ${quote(n.name)}`)));
    return s;
  }
  const quote = s => (/[\s"'\\]/.test(s) ? `"${s.replace(/(["\\])/g, '\\$1')}"` : s);

  // ---------- words: quotes and backslash-spaces, like a shell
  function words(s) {
    const outW = [];
    let cur = '', q = null, any = false;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (q) { if (ch === q) q = null; else if (ch === '\\' && q === '"' && i + 1 < s.length) cur += s[++i]; else cur += ch; continue; }
      if (ch === '"' || ch === "'") { q = ch; any = true; continue; }
      if (ch === '\\' && i + 1 < s.length) { cur += s[++i]; any = true; continue; }
      if (/\s/.test(ch)) { if (cur || any) outW.push(cur); cur = ''; any = false; continue; }
      cur += ch;
    }
    if (cur || any) outW.push(cur);
    return outW;
  }

  // ---------- commands
  const HELP = [
    ['ls [-l] [folder]', 'List what’s here; -l adds addresses and numbers'],
    ['cd <folder>', 'Go into a folder: .. goes up, ~ is Start, - goes back, /bookmarks is Chrome’s bookmarks'],
    ['pwd', 'Show where you are'],
    ['tree [folder]', 'Show the folders and what’s in them'],
    ['open <name or number>', 'Open a site, note, game or news feed in a new tab (-h here instead)'],
    ['open .', 'Open every site in this folder (-w in a new window)'],
    ['find <text>', 'Search every folder here by name and address'],
    ['cat <note>', 'Show a note’s text'],
    ['history, clear, exit', 'Past commands, clear the screen, close the terminal'],
    ['snow, countdown, fortune', 'Holiday extras'],
  ];
  const FORTUNES = [
    'Hold Alt to see numbers on your first nine tiles, then press Alt+1 to 9 to open them.',
    'Hold one tile over another for half a second to make a folder of the two.',
    'Type “Dentist Friday 3pm” in a note and Metro Start offers to set the time and an alarm.',
    'Start a line in a note with - [ ] to make a checklist you tick right on the tile.',
    'Lock a note and clicking it only ticks checklist items.',
    'Right-click a folder and choose Open all to open every site in it.',
    'Press Ctrl and scroll to zoom out and see all your groups at once.',
    '+ → Save open tabs turns your open tabs into a folder of tiles.',
    'Scroll over the clock to see the time in other cities.',
    'Drag a tile onto the trash at the bottom to delete it. Undo brings it back.',
    'Type [place: somewhere] in a note for a link to the map.',
    'Turn on Recently closed in Personalize to bring back tabs you closed.',
  ];
  const COMMANDS = ['ls', 'cd', 'pwd', 'tree', 'open', 'find', 'cat', 'history', 'clear', 'help', 'exit', 'snow', 'countdown', 'fortune', 'date', 'echo', 'whoami'];

  async function here(ask) {
    const nodes = await chain(cwd, ask);
    if (!nodes) { cwd = { root: 'start', path: [] }; return chain(cwd); }
    return nodes;
  }

  async function ls(args) {
    const long = args.includes('-l') || args.includes('-la') || args.includes('-al');
    const target = args.filter(a => !a.startsWith('-'))[0];
    let c = cwd;
    if (target) { const r = await resolve(target, true); if (r.err) return err(r.err); if (r.item) return listLong([r.item]); c = r.c; }
    const nodes = await chain(c, true);
    if (!nodes) return err(T('That folder is gone.'));
    const list = await nodes[nodes.length - 1].kids();
    if (!list.length) return dim(T('(empty)'));
    if (long) return listLong(list, true);
    const row = line();
    row.classList.add('term-grid');
    for (const n of list) row.append(clickable(n, `${ICON[n.kind]} ${n.name}${n.kind === 'dir' ? '/' : ''}`));
    toEnd();
  }
  async function listLong(list, numbered) {
    const width = Math.min(34, Math.max(...list.map(n => n.name.length + (n.kind === 'dir' ? 1 : 0))));
    list.forEach((n, i) => {
      const extra = n.kind === 'dir' ? (n.lazy ? '' : '…') : n.url ? n.url : n.kind === 'note' ? T('note') : n.kind === 'game' ? T('game') : '';
      const row = line(numbered ? span('term-num', String(i + 1).padStart(3) + '  ') : null, clickable(n, `${ICON[n.kind]} ${(n.name + (n.kind === 'dir' ? '/' : '')).padEnd(width)}`), extra ? span('term-dim', '  ' + extra) : null);
      if (n.kind === 'dir' && n.kids && !n.lazy) n.kids().then(k => { row.lastChild.textContent = '  ' + T('{n} items', { n: k.length }); }).catch(() => {});
    });
  }

  async function cd(args) {
    const target = args[0] || '~';
    const r = await resolve(target, true);
    if (r.err) return err(r.err);
    if (r.item) return err(T('Not a folder: {x}', { x: r.item.name }) + ` · ${T('try open {x}', { x: quote(r.item.name) })}`);
    const nodes = await chain(r.c, true);
    if (!nodes) return err(T('That folder is gone.'));
    lastDir = cwd;
    cwd = r.c;
    if (target === '-') line(label(cwd, nodes));
  }

  async function tree(args) {
    let c = cwd;
    if (args[0]) { const r = await resolve(args[0], true); if (r.err) return err(r.err); if (r.item) return err(T('Not a folder: {x}', { x: r.item.name })); c = r.c; }
    const nodes = await chain(c, true);
    if (!nodes) return err(T('That folder is gone.'));
    line(label(c, nodes));
    let count = 0;
    const walk = async (node, pre, depth) => {
      const kids = await node.kids();
      for (let i = 0; i < kids.length; i++) {
        if (++count > 400) { if (count === 401) dim(T('… and more')); return; }
        const k = kids[i], last = i === kids.length - 1;
        line(span('term-dim', pre + (last ? '└── ' : '├── ')), clickable(k, `${ICON[k.kind]} ${k.name}${k.kind === 'dir' ? '/' : ''}`));
        if (k.kind === 'dir' && k.kids && depth < 6) await walk(k, pre + (last ? '    ' : '│   '), depth + 1);
      }
    };
    await walk(nodes[nodes.length - 1], '', 1);
  }

  async function sitesIn(node, outList = [], seen = new Set()) {
    for (const k of await node.kids()) {
      if (k.kind === 'link' && k.url && !seen.has(urlKey(k.url))) { seen.add(urlKey(k.url)); outList.push(k.url); }
      if (k.kind === 'dir' && k.kids) await sitesIn(k, outList, seen);
    }
    return outList;
  }
  function openMany(urls, win, sure) {
    if (!urls.length) return dim(T('No sites to open here.'));
    if (urls.length > 20 && !sure) return err(T('That’s {n} tabs. Add -y to open them all: {cmd}', { n: urls.length, cmd: `open -y${win ? 'w' : ''} .` }));
    if (typeof chrome !== 'undefined' && win && chrome.windows) chrome.windows.create({ url: urls, focused: true });
    else if (typeof chrome !== 'undefined' && chrome.tabs) urls.forEach((url, i) => chrome.tabs.create({ url, active: i === 0 }));
    else urls.forEach(url => window.open(url, '_blank', 'noopener'));
    line(T('Opening {n} sites…', { n: urls.length }));
  }
  async function open(args) {
    // a new tab by default, so the terminal stays open; -h opens here instead of Start
    const flags = args.filter(a => /^-[nwyh]+$/.test(a)).join('');
    const target = args.filter(a => !/^-[nwyh]+$/.test(a)).join(' ');
    const newTab = !flags.includes('h'), win = flags.includes('w'), sure = flags.includes('y');
    if (!target) return err(T('open: what should I open? Try ls, then open and a name or number.'));
    if (/^https?:\/\//i.test(target)) { openUrl(target, newTab); return line(T('Opening {x}…', { x: target })); }
    if (target === '.' || target.endsWith('/')) {
      const r = target === '.' ? { c: cwd } : await resolve(target, true);
      if (r.err) return err(r.err);
      const nodes = await chain(r.c, true);
      return openMany(await sitesIn(nodes[nodes.length - 1]), win, sure);
    }
    const r = await resolve(target, true);
    if (r.err) return err(r.err);
    if (!r.item) { // a folder
      const nodes = await chain(r.c, true);
      return openMany(await sitesIn(nodes[nodes.length - 1]), win, sure);
    }
    const n = r.item;
    if (n.kind === 'link' || (n.kind === 'feed' && n.url)) {
      line(T('Opening {x}…', { x: n.name }));
      if (win && typeof chrome !== 'undefined' && chrome.windows) chrome.windows.create({ url: n.url, focused: true });
      else openUrl(n.url, newTab);
      return;
    }
    if (n.kind === 'note') { close(); expandNote(n.tile.id); return; }
    if (n.kind === 'game') { close(); openGame(n.tile.game); return; }
    err(T('Can’t open {x} from here.', { x: n.name }));
  }

  async function find(args) {
    const q = norm(args.join(' '));
    if (!q) return err(T('find: what should I look for?'));
    const nodes = await here(true);
    const start = nodes[nodes.length - 1];
    let hits = 0;
    const walk = async (node, path) => {
      for (const k of await node.kids()) {
        const p = path ? `${path}/${k.name}` : k.name;
        if (norm(k.name).includes(q) || (k.url && k.url.toLowerCase().includes(q))) {
          if (++hits <= 100) line(clickableAt(k, p));
        }
        if (k.kind === 'dir' && k.kids && !k.lazy) await walk(k, p);
      }
    };
    await walk(start, '');
    if (!hits) dim(T('Nothing found for “{x}”.', { x: args.join(' ') }));
    else if (hits > 100) dim(T('… and {n} more', { n: hits - 100 }));
  }
  function clickableAt(n, path) {
    const s = span('term-item term-' + n.kind, `${ICON[n.kind]} ${path}${n.kind === 'dir' ? '/' : ''}`);
    s.title = n.url || n.name;
    s.addEventListener('click', () => (n.kind === 'dir' ? run(`cd ${quote(path)}`) : run(`open ${quote(path)}`)));
    return s;
  }

  async function cat(args) {
    if (!args.length) return err(T('cat: which note?'));
    const r = await resolve(args.join(' '), true);
    if (r.err) return err(r.err);
    if (!r.item || r.item.kind !== 'note') return err(T('Not a note: {x}', { x: r.item ? r.item.name : args.join(' ') }));
    const text = Notes.plain(r.item.tile.text || '', d => new Date(d.at).toLocaleString(I18N.locale(), d.allDay ? { dateStyle: 'medium' } : { dateStyle: 'medium', timeStyle: 'short' }));
    for (const l of text.split('\n')) line(l || ' ');
  }

  // ---------- holiday extras
  let snowing = null;
  function snow(args) {
    if (args[0] === 'off' || snowing) {
      if (snowing) { snowing.stop(); snowing = null; return line(T('The snow stops.')); }
      return dim(T('It isn’t snowing.'));
    }
    snowing = startSnow();
    line(T('❄ Let it snow. Type snow again to stop it.'));
  }
  function startSnow() {
    const cv = document.createElement('canvas');
    cv.id = 'snow';
    document.body.append(cv);
    const g = cv.getContext('2d');
    let w = 0, hgt = 0, raf = 0, alive = true;
    const size = () => { w = cv.width = innerWidth; hgt = cv.height = innerHeight; };
    size();
    addEventListener('resize', size);
    const flakes = Array.from({ length: Math.round(Math.min(220, (w * hgt) / 9000)) }, () => ({
      x: Math.random() * w, y: Math.random() * hgt, r: 1 + Math.random() * 2.6, s: .4 + Math.random() * 1.1, d: Math.random() * Math.PI * 2,
    }));
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const draw = () => {
      if (!alive) return;
      g.clearRect(0, 0, w, hgt);
      g.fillStyle = 'rgba(255,255,255,.85)';
      g.beginPath();
      for (const f of flakes) {
        if (!still) {
          f.d += .01; f.y += f.s; f.x += Math.sin(f.d) * .5;
          if (f.y > hgt + 4) { f.y = -4; f.x = Math.random() * w; }
        }
        g.moveTo(f.x, f.y); g.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      }
      g.fill();
      if (!still) raf = requestAnimationFrame(draw);
    };
    draw();
    return { stop() { alive = false; cancelAnimationFrame(raf); removeEventListener('resize', size); cv.remove(); } };
  }
  function countdown() {
    clearInterval(ticker);
    const row = line();
    const tick = () => {
      const now = new Date();
      const next = new Date(now.getFullYear() + 1, 0, 1);
      const sinceNewYear = now - new Date(now.getFullYear(), 0, 1);
      if (sinceNewYear < 864e5) { row.textContent = `🎉 ${T('Happy New Year {y}!', { y: now.getFullYear() })}`; return; }
      let s = Math.floor((next - now) / 1000);
      const d = Math.floor(s / 86400); s -= d * 86400;
      const hh = String(Math.floor(s / 3600)).padStart(2, '0'); s %= 3600;
      const mm = String(Math.floor(s / 60)).padStart(2, '0'), ss = String(s % 60).padStart(2, '0');
      row.textContent = `🎆 ${T('{d} days {t} until {y}', { d, t: `${hh}:${mm}:${ss}`, y: next.getFullYear() })}`;
    };
    tick();
    ticker = setInterval(tick, 1000);
  }
  const fortune = () => line(`🥠 ${T(FORTUNES[Math.floor(Math.random() * FORTUNES.length)])}`);

  // ---------- running a line
  async function run(raw, quiet) {
    const text = String(raw).trim();
    clearInterval(ticker); // a running countdown stops at the next command
    if (!quiet) {
      const nodes = await here(false).catch(() => null);
      line(span('term-ps', `${nodes ? label(cwd, nodes) : '~'} $ `), text);
    }
    if (!text) return;
    if (history[history.length - 1] !== text) { history.push(text); if (history.length > 200) history.shift(); Store.set('termHistory', history); }
    hIndex = -1;
    const [cmd0, ...args] = words(text);
    const cmd = (cmd0 || '').toLowerCase();
    try {
      switch (cmd) {
        case 'ls': case 'dir': case 'll': await ls(cmd === 'll' ? ['-l', ...args] : args); break;
        case 'cd': await cd(args.length ? [args.join(' ')] : []); break;
        case 'pwd': line(label(cwd, await here(false))); break;
        case 'tree': await tree(args.length ? [args.join(' ')] : []); break;
        case 'open': case 'run': case 'start': await open(args); break;
        case 'find': case 'grep': await find(args); break;
        case 'cat': case 'less': case 'more': await cat(args); break;
        case 'history': history.forEach((h2, i) => line(span('term-num', String(i + 1).padStart(4) + '  '), h2)); break;
        case 'clear': case 'cls': out.replaceChildren(); break;
        case 'help': case '?':
          line(T('Move around Start and your bookmarks. Tab completes names, ↑ and ↓ go through past commands.'));
          for (const [c, d] of HELP) line(span('term-cmd', c.padEnd(26)), span('term-dim', T(d)));
          break;
        case 'exit': case 'quit': case 'q': close(); break;
        case 'snow': snow(args); break;
        case 'countdown': countdown(); break;
        case 'fortune': fortune(); break;
        case 'date': line(new Date().toLocaleString(I18N.locale(), { dateStyle: 'full', timeStyle: 'medium' })); break;
        case 'echo': line(args.join(' ')); break;
        case 'whoami': line(settings.userName || T('you')); break;
        case 'mkdir': case 'rm': case 'rmdir': case 'mv': case 'cp': case 'touch': case 'del': case 'rename':
          err(T('{x}: the terminal only looks and opens. To change tiles, use Start itself.', { x: cmd })); break;
        case 'sudo': err(T('Nice try. 🎅')); break;
        default: {
          const near = closest(COMMANDS, cmd);
          err(T('{x}: command not found', { x: cmd0 }) + (near ? ` · ${T('did you mean {x}?', { x: near })}` : ` · ${T('type help')}`));
        }
      }
    } catch (e) { err(String(e && e.message || e)); }
    await showPrompt();
    toEnd();
  }
  async function showPrompt() {
    const nodes = await here(false).catch(() => null);
    promptEl.textContent = `${nodes ? label(cwd, nodes) : '~'} $`;
  }

  // ---------- Tab completion
  // Everything after the command (and its -flags) is one name or path, as when it runs, so names with spaces
  // complete without quotes or backslashes: "cd Work S" + Tab → "cd Work Stuff/"
  const lower = x => String(x).toLowerCase().replace(/\s+/g, ' ');
  async function complete() {
    const v = input.value.slice(0, input.selectionStart);
    const after = input.value.slice(input.selectionStart);
    const m0 = /^(\s*)(\S*)$/.exec(v);
    if (m0) { // still typing the command
      const m = COMMANDS.filter(c => c.startsWith(m0[2].toLowerCase()));
      if (m.length === 1) { input.value = m0[1] + m[0] + ' ' + after; caret(after); }
      else if (m.length > 1) line(span('term-dim', m.join('  ')));
      return;
    }
    const m1 = /^(\s*(\S+)\s+(?:-[a-z]+\s+)*)(.*)$/i.exec(v);
    if (!m1) return;
    const cmd = m1[2].toLowerCase();
    if (!['cd', 'ls', 'dir', 'll', 'tree', 'open', 'run', 'start', 'cat', 'less', 'more'].includes(cmd)) return;
    const prefix = m1[1];
    const typed = /["'\\]/.test(m1[3]) ? words(m1[3]).join(' ') : m1[3]; // quotes or backslashes typed by hand still work
    const slash = typed.lastIndexOf('/');
    const dirPart = slash >= 0 ? typed.slice(0, slash + 1) : '';
    const stem = typed.slice(slash + 1);
    let list;
    try {
      const r = dirPart ? await resolve(dirPart, false) : { c: cwd };
      if (r.err || r.item) return;
      const nodes = await chain(r.c, false);
      list = nodes ? await nodes[nodes.length - 1].kids() : [];
    } catch { return; }
    if (cmd === 'cd' || cmd === 'tree') list = list.filter(n => n.kind === 'dir');
    if (cmd === 'cat' || cmd === 'less' || cmd === 'more') list = list.filter(n => n.kind === 'dir' || n.kind === 'note');
    const hits = list.filter(n => lower(n.name).startsWith(lower(stem)));
    if (!hits.length) return;
    if (hits.length === 1) {
      const n = hits[0];
      input.value = prefix + dirPart + n.name + (n.kind === 'dir' ? '/' : '') + after;
      caret(after);
      return;
    }
    // several: fill in what they share, or list them
    let pre = hits[0].name;
    for (const n of hits) while (pre && !lower(n.name).startsWith(lower(pre))) pre = pre.slice(0, -1);
    if (pre.length > stem.length) { input.value = prefix + dirPart + pre + after; caret(after); }
    else line(span('term-dim', hits.map(n => n.name + (n.kind === 'dir' ? '/' : '')).join('   ')));
  }
  function caret(after) { const at = input.value.length - after.length; input.setSelectionRange(at, at); }

  // ---------- open and close
  async function open_(first) {
    bmTree = null; // read the bookmarks fresh each time
    if (!loaded) {
      loaded = true;
      history = (await Store.get('termHistory', [])) || [];
      line(span('term-title', T('Metro Start terminal')), span('term-dim', ` · ${T('type help to see what you can do')}`));
    }
    panel.hidden = false;
    document.body.classList.add('term-open');
    requestAnimationFrame(() => panel.classList.add('show'));
    await showPrompt();
    input.focus();
    if (first) run(first);
  }
  function close() {
    clearInterval(ticker);
    panel.classList.remove('show');
    document.body.classList.remove('term-open');
    setTimeout(() => { if (!panel.classList.contains('show')) panel.hidden = true; }, 200);
    input.blur();
  }
  const isOpen = () => !panel.hidden;

  input.addEventListener('keydown', async e => {
    e.stopPropagation(); // keep Start's own keys (search, arrows) out of it
    if (e.key === 'Enter') { e.preventDefault(); const v = input.value; input.value = ''; draft = ''; await run(v); return; }
    if (e.key === 'Escape') { e.preventDefault(); if (input.value) input.value = ''; else close(); return; }
    if (e.key === 'Tab') { e.preventDefault(); await complete(); return; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      if (!history.length) return;
      e.preventDefault();
      if (hIndex === -1) draft = input.value;
      hIndex = e.key === 'ArrowUp' ? (hIndex === -1 ? history.length - 1 : Math.max(0, hIndex - 1)) : (hIndex === -1 ? -1 : hIndex + 1);
      if (hIndex >= history.length) hIndex = -1;
      input.value = hIndex === -1 ? draft : history[hIndex];
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') { e.preventDefault(); out.replaceChildren(); return; }
    if (e.ctrlKey && e.key.toLowerCase() === 'c') { if (input.selectionStart === input.selectionEnd) { e.preventDefault(); line(span('term-ps', `${promptEl.textContent} `), input.value + '^C'); input.value = ''; clearInterval(ticker); } return; }
    if (e.key === '`' && e.ctrlKey) { e.preventDefault(); close(); }
  });
  out.addEventListener('click', () => { if (!getSelection().toString()) input.focus(); });
  $('#term-close').addEventListener('click', close);

  return { open: open_, close, isOpen, run, words, _state: () => ({ cwd, history }) };
})();
