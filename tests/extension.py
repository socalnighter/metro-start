"""Metro Start tests that need the real extension (Chrome storage, multiple tabs).

Loads this folder as an unpacked extension in Chromium and checks that tiles stay where you put them:
dragging to an empty square, dragging onto another tile, quick resizes, reloading and a second tab.

    python tests/extension.py

Set CHROME_PATH to use a specific Chromium binary. Network requests are blocked, so it runs offline.
"""
import asyncio, os, pathlib, sys, tempfile
from playwright.async_api import async_playwright
EXT=str(pathlib.Path(__file__).resolve().parent.parent)
LAUNCH={"executable_path": os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {}
POS="""Object.fromEntries([...document.querySelectorAll('#grid .tile')].map(e=>{const r=e.getBoundingClientRect();return [(e.title||'').split('\\n')[0].replace(/ \\(\\d+\\)$/,''), [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]]}))"""
res=[]
def check(n, ok, x=''): res.append(ok); print('PASS' if ok else 'FAIL', n, x)
def overlaps(p):
    v=list(p.items()); out=[]
    for i,(an,a) in enumerate(v):
        for bn,b in v[i+1:]:
            if a[0] < b[0]+b[2] and b[0] < a[0]+a[2] and a[1] < b[1]+b[3] and b[1] < a[1]+a[3]: out.append((an,bn))
    return out
async def alarm_tests(p):
    """1.20 alarms, with a copy of the extension where alarms and notifications are already allowed
    (a test can't click Chrome's permission prompt)."""
    import json, shutil
    tmp=tempfile.mkdtemp(prefix="metro-start-alarms-"); ext=os.path.join(tmp,"ext")
    shutil.copytree(EXT, ext, ignore=shutil.ignore_patterns('.git','tests','*.zip'))
    m=json.load(open(os.path.join(ext,"manifest.json"))); m["permissions"]+= ["alarms","notifications","tabs","tabGroups","sessions","bookmarks"]
    json.dump(m, open(os.path.join(ext,"manifest.json"),"w"))
    ctx=await p.chromium.launch_persistent_context(os.path.join(tmp,"profile"), **LAUNCH, headless=True, viewport={"width":1440,"height":860},
        args=["--headless=new",f"--disable-extensions-except={ext}",f"--load-extension={ext}"])
    # web pages are stand-ins (the test has no network)
    await ctx.route("**/*", lambda r: r.fulfill(status=200, content_type="text/html", body="<title>Page "+r.request.url.rsplit('/',1)[-1]+"</title>") if r.request.url.startswith('http') else r.continue_())
    sw=ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
    check("alarms: the background script runs", "background.js" in sw.url, sw.url)
    pg=await ctx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto("chrome://newtab/"); await asyncio.sleep(1.5)
    await pg.evaluate("closeNews()") # the welcome on this new profile
    check("alarms: the page knows Chrome can ring them", await pg.evaluate("checkAlarms()"))
    await pg.evaluate("""(()=>{const now=Date.now();tiles.push({id:'a1',type:'note',title:'Note',text:'Dentist\\nBring the card',color:'#fff',size:'medium',alarm:10,when:{at:now+2*3600e3,allDay:false}},
      {id:'a2',type:'note',title:'Note',text:'Standup',color:'#fff',size:'medium',alarm:0,repeat:{freq:'daily',interval:1,from:now+3600e3},when:{at:now+3600e3,allDay:false}},
      {id:'a3',type:'note',title:'Note',text:'No alarm',color:'#fff',size:'medium',when:{at:now+3600e3,allDay:false}});commit()})()""")
    await asyncio.sleep(1.5)
    al=await sw.evaluate("chrome.alarms.getAll().then(a=>a.map(x=>[x.name,x.scheduledTime]))")
    names=sorted(a[0] for a in al)
    check("alarms: one Chrome alarm per note with an alarm", names==["note:a1","note:a2"], al)
    at1=await pg.evaluate("findTile('a1').tile.when.at")
    check("alarms: rings 10 minutes before", any(n=="note:a1" and abs(t-(at1-600000))<2000 for n,t in al), (al, at1))
    await pg.evaluate("(()=>{const t=findTile('a1').tile;t.alarm=60;commit()})()"); await asyncio.sleep(1.5)
    al=dict(await sw.evaluate("chrome.alarms.getAll().then(a=>a.map(x=>[x.name,x.scheduledTime]))"))
    check("alarms: changing the alarm moves it", abs(al.get("note:a1",0)-(at1-3600000))<2000, al)
    await sw.evaluate("ring({name:'note:a1'})"); await asyncio.sleep(0.8)
    shown=await sw.evaluate("chrome.notifications.getAll()")
    check("alarms: ringing shows a notification", "note:a1" in shown, shown)
    check("alarms: and remembers it rang", await sw.evaluate("chrome.storage.local.get('tiles').then(r=>r.tiles.find(t=>t.id==='a1').alarmFired)")==at1-3600000)
    await sw.evaluate("onButton('note:a1',0)"); await asyncio.sleep(1.2)
    snooze=await sw.evaluate("chrome.storage.local.get('tiles').then(r=>r.tiles.find(t=>t.id==='a1').alarmSnooze)")
    al=dict(await sw.evaluate("chrome.alarms.getAll().then(a=>a.map(x=>[x.name,x.scheduledTime]))"))
    check("alarms: Snooze rings again in 10 minutes", snooze and abs(al.get("note:a1",0)-snooze)<2000, (snooze, al))
    await sw.evaluate("onButton('note:a2',1)"); await asyncio.sleep(1.2)
    a2=await sw.evaluate("chrome.storage.local.get('tiles').then(r=>r.tiles.find(t=>t.id==='a2'))")
    check("alarms: Done on a repeating note moves it to its next time", not a2.get('done') and a2['when']['at']>at1, a2['when'])
    await asyncio.sleep(1)
    check("alarms: the page shows those changes", await pg.evaluate("!!findTile('a1').tile.alarmSnooze"))
    await pg.evaluate("(()=>{const t=findTile('a1').tile;t.done=true;commit()})()"); await asyncio.sleep(1.5)
    names=sorted(a[0] for a in await sw.evaluate("chrome.alarms.getAll().then(a=>a.map(x=>[x.name,x.scheduledTime]))"))
    check("alarms: a done note's alarm is cleared", names==["note:a2"], names)
    # 1.21: save open tabs, with real tabs in two windows
    other=await ctx.new_page(); await other.goto("https://example.org/one")
    await other.evaluate("1")
    sw_tabs=await sw.evaluate("""(async()=>{const w=await chrome.windows.create({url:['https://example.com/two','https://example.com/three']});
      const t=await chrome.tabs.query({windowId:w.id}); const g=await chrome.tabs.group({tabIds:[t[0].id,t[1].id]}); await chrome.tabGroups.update(g,{title:'Reading',color:'blue'}); return t.length})()""")
    await asyncio.sleep(1)
    await pg.bring_to_front(); await pg.evaluate("openTabsImport(null)"); await asyncio.sleep(1)
    titles=await pg.evaluate("[...document.querySelectorAll('#tabs-tree .bm-title')].map(e=>e.textContent)")
    check("tabs (real Chrome): windows and the tab group are listed", "Reading" in titles and sum(1 for t in titles if t.startswith("Window") or t=="This window")==2, titles)
    await pg.check("#tabs-close"); await pg.click("#tabs-save"); await asyncio.sleep(1)
    f=await pg.evaluate("(()=>{const f=tiles[tiles.length-1];const c=x=>x.children?x.children.reduce((a,k)=>a+c(k),0):1;return [f.title,c(f),JSON.stringify(f).includes('Reading')]})()")
    check("tabs (real Chrome): saved as a folder of tiles", f[1]==3 and f[2], f)
    left=await sw.evaluate("chrome.tabs.query({}).then(t=>t.map(x=>x.url).filter(u=>/example\\.(com|org)/.test(u)))")
    check("tabs (real Chrome): and the saved tabs are closed", left==[], left)
    # 1.22: open all in a new window, then recently closed brings one back
    await pg.evaluate("""tiles.push({id:'oa',type:'folder',title:'Work',color:'#2d89ef',size:'medium',children:[
      {id:'oa1',type:'link',title:'A',url:'https://example.com/alpha',color:'#111',size:'medium',icon:{mode:'favicon'}},
      {id:'oa2',type:'link',title:'B',url:'https://example.com/beta',color:'#111',size:'medium',icon:{mode:'favicon'}}]});commit()""")
    nw=await sw.evaluate("chrome.windows.getAll().then(w=>w.length)")
    await pg.evaluate("openAll(findTile('oa').tile,true)"); await asyncio.sleep(1.5)
    urls=await sw.evaluate("chrome.windows.getAll({populate:true}).then(ws=>ws.flatMap(w=>w.tabs.map(t=>t.pendingUrl||t.url)).filter(u=>/example\\.com\\/(alpha|beta)/.test(u)))")
    check("open all (real Chrome): a new window with the folder's sites", await sw.evaluate("chrome.windows.getAll().then(w=>w.length)")==nw+1 and len(urls)==2, urls)
    await sw.evaluate("chrome.tabs.query({}).then(ts=>chrome.tabs.remove(ts.filter(t=>/example\\.com\\/alpha/.test(t.pendingUrl||t.url)).map(t=>t.id)))"); await asyncio.sleep(1)
    await pg.bring_to_front()
    await pg.evaluate("updateSetting(s=>{s.showClosed=true}); renderClosed()"); await asyncio.sleep(1)
    rows=await pg.evaluate("[...document.querySelectorAll('#closed-list .up-title')].map(e=>e.textContent)")
    check("recently closed (real Chrome): the closed tab is listed", any('alpha' in r for r in rows), rows)
    await pg.click("#closed-list .closed-item >> nth=0"); await asyncio.sleep(1.2)
    back=await sw.evaluate("chrome.tabs.query({}).then(ts=>ts.some(t=>/example\\.com\\/alpha/.test(t.pendingUrl||t.url)))")
    check("recently closed (real Chrome): one click brings it back", back)
    # 1.23: the terminal, with real Chrome bookmarks
    await sw.evaluate("""(async()=>{const f=await chrome.bookmarks.create({parentId:'1',title:'Dev Links'});await chrome.bookmarks.create({parentId:f.id,title:'Example Docs',url:'https://example.com/docs'});})()""")
    await pg.bring_to_front()
    await pg.evaluate("Term.open()"); await asyncio.sleep(0.4)
    for c in ['cd /bookmarks', 'cd "Bookmarks bar/Dev Links"']:
        await pg.fill("#term-in", c); await pg.press("#term-in", "Enter"); await asyncio.sleep(0.4)
    prompt=(await pg.text_content("#term-prompt")).strip()
    check("terminal (real Chrome): cd into a bookmarks folder", prompt.startswith("/bookmarks/") and prompt.endswith("/Dev Links $"), prompt)
    await pg.fill("#term-in", "ls -l"); await pg.press("#term-in", "Enter"); await asyncio.sleep(0.4)
    txt=await pg.text_content("#term-out")
    check("terminal (real Chrome): ls shows the bookmark and its address", "Example Docs" in txt and "https://example.com/docs" in txt)
    n=await sw.evaluate("chrome.tabs.query({}).then(t=>t.length)")
    await pg.fill("#term-in", "open example"); await pg.press("#term-in", "Enter"); await asyncio.sleep(1)
    check("terminal (real Chrome): open opens it in a new tab", await sw.evaluate("chrome.tabs.query({}).then(t=>t.length)")==n+1)
    await pg.bring_to_front(); await pg.evaluate("Term.close()")
    check("no page errors (alarms)", not errs, errs)
    await ctx.close()

async def music_tests(p):
    """1.24: songs from a real folder, played by Chrome's hidden player page, which keeps going after Start is gone."""
    import base64
    fx=pathlib.Path(__file__).resolve().parent/"fixtures"
    long_song=base64.b64encode((fx/"long-song.mp3").read_bytes()).decode()
    m4a=base64.b64encode((fx/"music"/"song.m4a").read_bytes()).decode()
    ctx=await p.chromium.launch_persistent_context(tempfile.mkdtemp(prefix="metro-start-music-"), **LAUNCH, headless=True, viewport={"width":1440,"height":860},
        args=["--headless=new","--autoplay-policy=no-user-gesture-required",f"--disable-extensions-except={EXT}",f"--load-extension={EXT}"])
    await ctx.route("**/*", lambda r: r.fulfill(status=200, content_type="text/html", body="<title>Page</title>") if r.request.url.startswith('http') else r.continue_())
    sw=ctx.service_workers[0] if ctx.service_workers else await ctx.wait_for_event("serviceworker")
    pg=await ctx.new_page(); errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.goto("chrome://newtab/"); await asyncio.sleep(1.5)
    await pg.evaluate("closeNews()")
    check("music (real Chrome): the Music tile is on Start", await pg.evaluate("!!document.querySelector('.tile.music-tile')"))
    # a music folder (Chrome's private storage stands in for a folder on disk: the same kind of folder handle)
    await pg.evaluate("""async ([a,b])=>{
      const bin=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
      const root=await (await navigator.storage.getDirectory()).getDirectoryHandle('Music',{create:true});
      const album=await (await root.getDirectoryHandle('Aurora Fields',{create:true})).getDirectoryHandle('Quiet Harbors',{create:true});
      for (const [n,d] of [['01 Northern Lights.mp3',a],['02 Harbor Lights.m4a',b]]) { const w=await (await album.getFileHandle(n,{create:true})).createWritable(); await w.write(bin(d)); await w.close(); }
      await MusicDB.put('kv', root, 'root'); await Music._scan(root);}""", [long_song, m4a])
    await asyncio.sleep(0.8)
    check("music (real Chrome): reads the folder", await pg.evaluate("Music._lib().tracks.length")==2)
    await pg.evaluate("Music.openPlayer()"); await asyncio.sleep(0.3)
    await pg.click(".mu-pivot >> text=songs"); await asyncio.sleep(0.3)
    await pg.click(".mu-song-main:has-text('01 Northern Lights'), .mu-song-main:has-text('Northern Lights')"); await asyncio.sleep(2.5)
    ctxs=await sw.evaluate("chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']}).then(c=>c.map(x=>x.documentUrl))")
    check("music (real Chrome): Chrome's hidden player page plays it", len(ctxs)==1 and ctxs[0].endswith("/offscreen.html"), ctxs)
    st=await pg.evaluate("(s=>s&&[s.playing,s.current&&s.current.title,s.kind])(Music._state())")
    check("music (real Chrome): playing", st and st[0] is True and st[2]=="library", st)
    pos1=await pg.evaluate("Music._state().position")
    # leave Start: open a website in the same tab, then come back in a new tab
    await pg.goto("https://example.com/"); await asyncio.sleep(2.5)
    pg2=await ctx.new_page(); pg2.on("pageerror", lambda e: errs.append(str(e)))
    await pg2.goto("chrome://newtab/"); await asyncio.sleep(2)
    st2=await pg2.evaluate("(s=>s&&[s.playing,s.current&&s.current.title,s.position])(Music._state())")
    check("music (real Chrome): still playing after leaving Start, and a new Start shows it", st2 and st2[0] is True and st2[2]>pos1+2, (st2, pos1))
    check("music (real Chrome): the mini player and the tile show the song", await pg2.evaluate("!document.querySelector('#music-mini').hidden && document.querySelector('.tile.music-tile').textContent.includes('Now playing')"))
    await pg2.click("#music-mini .mm-toggle"); await asyncio.sleep(0.8)
    check("music (real Chrome): pause from the new Start", await pg2.evaluate("Music._state().playing===false"))
    await pg2.click("#music-mini .mm-toggle"); await asyncio.sleep(1)
    await pg2.click("#music-mini .mm-buttons .mu-icon >> nth=2"); await asyncio.sleep(1.5)
    st3=await pg2.evaluate("(s=>[s.playing,s.current.title,s.index])(Music._state())")
    check("music (real Chrome): next plays the second song (an M4A)", st3[2]==1 and st3[0] is True, st3)
    await asyncio.sleep(5.5) # it saves every few seconds while playing
    saved=await pg2.evaluate("(m=>m && [m.index, m.queue.length])(JSON.parse(localStorage.getItem('metro:musicState')||'null'))")
    check("music (real Chrome): the queue is saved for next time", saved==[1,2], saved)
    # a shortcut (chrome://extensions/shortcuts) reaches the player from anywhere: the background passes it on
    before=await pg2.evaluate("Music._state().playing")
    await sw.evaluate("music.postMessage({type:'cmd',cmd:'toggle'})"); await asyncio.sleep(1.5)
    check("music (real Chrome): the background's shortcuts reach the player", await pg2.evaluate("Music._state().playing")!=before)
    check("music (real Chrome): play/pause, next and previous shortcuts are offered", sorted(c['name'] for c in await sw.evaluate("chrome.commands.getAll()") if c['name'].startswith('music-'))==["music-next","music-play-pause","music-previous"])
    check("no page errors (music)", not errs, errs)
    await ctx.close()

async def main():
    async with async_playwright() as p:
        ctx=await p.chromium.launch_persistent_context(tempfile.mkdtemp(prefix="metro-start-test-"), **LAUNCH,
            headless=True, viewport={"width":1440,"height":860}, args=["--headless=new",f"--disable-extensions-except={EXT}",f"--load-extension={EXT}"])
        await ctx.route("**/*", lambda r: r.abort() if r.request.url.startswith('http') else r.continue_())
        pg=await ctx.new_page(); errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.goto("chrome://newtab/"); await asyncio.sleep(1.5)
        check("welcome: a new install gets a welcome once", await pg.evaluate("!document.querySelector('#wn-overlay').hidden && document.querySelector('#wn-title').textContent.includes('Welcome')"))
        # a fixed, flat layout so these checks don't depend on the default tiles
        await pg.evaluate("""chrome.storage.local.set({tiles: [link('Google','https://www.google.com','#2d89ef','wide'), link('YouTube','https://www.youtube.com','#ee1111'),
          link('Gmail','https://mail.google.com','#b91d47'), link('Maps','https://maps.google.com','#1e7145','small'), link('Drive','https://drive.google.com','#e3a21a','small'),
          link('Calendar','https://calendar.google.com','#2b5797','small'), link('Photos','https://photos.google.com','#da532c','small'),
          {id: uid(), type:'folder', title:'Social', color:'#603cba', size:'medium', children:[link('Reddit','https://www.reddit.com','#da532c')]},
          link('Wikipedia','https://www.wikipedia.org','#1d1d1d'), link('Amazon','https://www.amazon.com','#e3a21a','wide'), link('Netflix','https://www.netflix.com','#b91d47'),
          link('News','https://news.google.com','#00aba9'), gamesFolder()]})""")
        await pg.reload(); await asyncio.sleep(2)
        p0=await pg.evaluate(POS)
        gx,gy=p0['Google'][0],p0['Google'][1]   # top-left square of group 1
        # 1. drag Netflix into the empty bottom row of the first group (row 5, column 0)
        await pg.drag_and_drop("#grid [title^='Maps']", "#grid", source_position={"x":20,"y":20}, target_position={"x": gx - (await pg.evaluate("document.querySelector('#grid').getBoundingClientRect().left")) + 20, "y": gy + 5*80 + 20 - (await pg.evaluate("document.querySelector('#grid').getBoundingClientRect().top"))})
        await asyncio.sleep(1.2)
        p1=await pg.evaluate(POS)
        check("dragged tile stays on the empty square", p1['Maps'][:2]==[gx, gy+400], p1['Maps'])
        check("nothing overlaps", not overlaps(p1), overlaps(p1))
        others_same = all(p1[k]==p0[k] for k in p0 if k!='Maps')
        check("other tiles didn't move", others_same)
        # 2. drag Wikipedia onto Google's top-left square: Google gets nudged, Wikipedia stays
        g_box=await pg.evaluate("document.querySelector('#grid').getBoundingClientRect().toJSON()")
        await pg.drag_and_drop("#grid [title^='Wikipedia']", "#grid", source_position={"x":10,"y":10}, target_position={"x": gx-g_box['x']+10, "y": gy-g_box['y']+10})
        await asyncio.sleep(1.2)
        p2=await pg.evaluate(POS)
        check("dropped onto a tile: it takes the square", p2['Wikipedia'][:2]==[gx,gy], p2['Wikipedia'])
        check("the tile in the way moved aside, no overlap", not overlaps(p2) and p2['Google']!=p0['Google'], p2['Google'])
        # 3. resize YouTube to large, then quickly to small, then wide: stays at its top-left square
        yt=p2['YouTube'][:2]
        for size in ['Large','Small','Wide']:
            await pg.click("#grid [title^='YouTube']", button="right"); await pg.click(f"#ctx .ctx-size[title={size}]"); await asyncio.sleep(0.05)
        await asyncio.sleep(1.5)
        p3=await pg.evaluate(POS)
        check("resize keeps the tile's spot (after quick changes)", p3['YouTube'][:2]==yt and p3['YouTube'][2]>300, p3['YouTube'])
        check("nothing overlaps after resizing", not overlaps(p3), overlaps(p3))
        # 4. reload: everything is where it was
        await pg.reload(); await asyncio.sleep(1.5)
        p4=await pg.evaluate(POS)
        check("layout survives reload", p4==p3, [k for k in p3 if p4.get(k)!=p3[k]])
        # 5. a second open tab shows the same layout
        pg2=await ctx.new_page(); await pg2.goto("chrome://newtab/"); await asyncio.sleep(1.5)
        check("other tab matches", await pg2.evaluate(POS)==p4)
        # 6. drop in the empty space to the right of the last group (outside the tile area itself)
        sc=await pg.evaluate("document.querySelector('#grid-scroller').getBoundingClientRect().toJSON()")
        gr=await pg.evaluate("document.querySelector('#grid').getBoundingClientRect().toJSON()")
        last_right = max(v[0] + v[2] for v in p4.values())
        right_x = min(last_right + 160, sc['x'] + sc['width'] - 40)   # past the last group, still in the window
        check("test drop point is outside the tile area", right_x > gr['x'] + gr['width'] - 1 or right_x > last_right + 80, (right_x, gr['x'] + gr['width'], last_right))
        await pg.drag_and_drop("#grid [title^='News']", "#grid-scroller", source_position={"x":10,"y":10}, target_position={"x": right_x - sc['x'], "y": gy - sc['y'] + 10})
        await asyncio.sleep(1.2)
        p5=await pg.evaluate(POS)
        check("drop in empty space right of the tiles stays there", p5['News'][0] > max(v[0] for k,v in p4.items()), p5['News'])
        check("nothing overlaps after dropping in empty space", not overlaps(p5), overlaps(p5))
        # 7. drop below the tiles (outside the tile area): lands in the bottom row of that column
        below_y = gr['y'] + gr['height'] + 40
        await pg.drag_and_drop("#grid [title^='Gmail']", "#grid-scroller", source_position={"x":10,"y":10}, target_position={"x": gx - sc['x'] + 10, "y": below_y - sc['y']})
        await asyncio.sleep(1.2)
        p5b=await pg.evaluate(POS)
        check("drop below the tiles lands in the bottom rows", p5b['Gmail'][0]==gx and p5b['Gmail'][1] > p4['Gmail'][1], p5b['Gmail'])
        check("nothing overlaps after dropping below", not overlaps(p5b), overlaps(p5b))
        await pg.reload(); await asyncio.sleep(1.5)
        p4=await pg.evaluate(POS)
        check("those drops survive a reload", p4==p5b)
        # 8. a new tile goes after the existing ones, nothing moves
        await pg.click("#btn-add"); await pg.click("#ctx .ctx-item >> nth=0"); await pg.fill("#ed-url","github.com"); await pg.click("#ed-save"); await asyncio.sleep(1)
        p6=await pg.evaluate(POS)
        check("new tile added without moving others", all(p6[k]==p4[k] for k in p4) and 'Github' in p6, p6.get('Github'))
        # 9. folders: like the user's folder of two subfolders and three wide tiles
        await pg.evaluate("""(()=>{ const sub=(t,c)=>({id:'s'+t,type:'folder',title:t,color:c,size:'medium',children:[link(t+' 1','https://'+t.toLowerCase()+'1.example','#9f00a7')]});
          tiles.push({id:'fun',type:'folder',title:'Fun',color:'#da532c',size:'medium',children:[sub('Instagram','#00a300'), sub('Clash','#2d89ef'),
            link('A very long bookmark name that needs a wide tile','https://a.example','#da532c','wide'),
            link('Another long bookmark name for a wide tile','https://b.example','#ee1111','wide'),
            link('Third long bookmark name for a wide tile','https://c.example','#00a300','wide')]}); commit(); })()""")
        await asyncio.sleep(0.8)
        await pg.click("#grid [title^='Fun']"); await asyncio.sleep(2); await pg.evaluate("Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>0)))")
        FP="""(()=>{const g=document.querySelector('#folder-grid').getBoundingClientRect();return Object.fromEntries([...document.querySelectorAll('#folder-grid .tile')].map(e=>{const r=e.getBoundingClientRect();return [(e.title||'').split('\\n')[0].replace(/ \\(\\d+\\)$/,''), [Math.round(r.left-g.left), Math.round(r.top-g.top), Math.round(r.width), Math.round(r.height)]]}))})()"""
        f0=await pg.evaluate(FP)
        tops=sorted(set(v[1] for v in f0.values()))
        check("folder uses the band's width (not one narrow column)", len(tops) <= 2 and await pg.evaluate("folderCols") > 4, (await pg.evaluate("folderCols"), f0))
        await pg.screenshot(path="/tmp/claude-0/bug/folder1.png") if os.path.isdir("/tmp/claude-0/bug") else None
        # drag a wide tile to an empty spot further down and to the right inside the band
        fg=await pg.evaluate("document.querySelector('#folder-grid').getBoundingClientRect().toJSON()")
        band=await pg.evaluate("document.querySelector('#folder-band').getBoundingClientRect().toJSON()")
        step=80
        tx = fg['x'] + 4 + 6*step + 10; ty = fg['y'] + 4 + 3*step + 10
        name='Third long bookmark name for a wide tile'
        # drag with real mouse steps (Playwright's one-shot drag_and_drop sometimes loses the drop)
        src=await pg.evaluate(f"(()=>{{const r=document.querySelector(\"#folder-grid [title^='{name}']\").getBoundingClientRect();return [r.left+10,r.top+10]}})()")
        await pg.mouse.move(*src); await pg.mouse.down()
        await pg.mouse.move(src[0]+12, src[1]+12, steps=3)
        await pg.mouse.move(tx, ty, steps=10); await asyncio.sleep(0.15)
        await pg.mouse.move(tx+1, ty); await pg.mouse.up()
        await asyncio.sleep(1.5); await pg.evaluate("Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>0)))")
        f1=await pg.evaluate(FP)
        check("folder: dropped tile stays where it was dropped", f1[name][:2]==[4+6*step, 4+3*step], f1[name])
        check("folder: nothing overlaps", not overlaps(f1), overlaps(f1))
        # resize the first wide tile to medium: it keeps its corner
        first='A very long bookmark name that needs a wide tile'
        before=f1[first][:2]
        await pg.click(f"#folder-grid [title^='{first}']", button="right"); await pg.click("#ctx .ctx-size[title=Medium]"); await asyncio.sleep(1); await pg.evaluate("Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>0)))")
        f2=await pg.evaluate(FP)
        check("folder: resized tile keeps its spot", f2[first][:2]==before and f2[first][2]<200, f2[first])
        await pg.click("#folder-close"); await pg.reload(); await asyncio.sleep(1.5)
        await pg.click("#grid [title^='Fun']"); await asyncio.sleep(2)
        # let the folder's opening animation finish first (it scales the tiles for a moment)
        await pg.evaluate("Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>0)))")
        f3=await pg.evaluate(FP)
        check("folder layout survives reload", f3==f2, [k for k in f2 if f3.get(k)!=f2[k]])
        if await pg.is_visible("#folder-overlay"): await pg.click("#folder-close"); await asyncio.sleep(0.4)
        # 1.14: a feed tile without site access yet says so (real Chrome permissions), and the clock switches on scroll
        await pg.evaluate("(async()=>{tiles.push({id:'feedx',type:'feed',title:'Some News',url:'https://feeds.test.example/rss',site:'',color:'#b91d47',size:'wide'});commit();await refreshFeeds(true)})()")
        await asyncio.sleep(1)
        check("feed tile without access asks to allow", "Select to let Metro Start read" in await pg.inner_text("#grid [data-id=feedx]"))
        await pg.hover("#clock-widget"); await pg.mouse.wheel(0,100); await asyncio.sleep(0.4)
        check("clock switches on scroll", await pg.evaluate("clockWidget.classList.contains('remote')"))
        # 1.17.1: typing a note at a normal pace keeps focus (Chrome reports our own saves back; they mustn't redraw Start)
        await pg.evaluate("closeSettings && closeSettings()")
        await pg.click("#btn-add"); await pg.click("#ctx .ctx-item >> text=Add a note"); await asyncio.sleep(0.5)
        for ch in "hello world":
            await pg.keyboard.type(ch); await asyncio.sleep(0.2)
        await asyncio.sleep(1)
        check("note: focus stays while typing", await pg.evaluate("document.activeElement.classList.contains('note-input')"))
        check("note: everything typed is saved", await pg.evaluate("chrome.storage.local.get('tiles').then(r=>r.tiles.find(t=>t.type==='note').text)")=="hello world")
        await pg.keyboard.press("Escape"); await asyncio.sleep(0.3)
        rer=await pg.evaluate("(()=>{let n=0;const o=window.renderGrid;window.renderGrid=(...a)=>{n++;return o(...a)};window.__rg=()=>n;return 0})()")
        await pg.evaluate("(()=>{const t=tiles.find(t=>t.type==='link');t.title=t.title+' x';commit()})()"); await asyncio.sleep(1)
        check("our own saves don't redraw Start again", await pg.evaluate("__rg()")==1, await pg.evaluate("__rg()"))
        # 1.17: sync through chrome.storage.sync (works without a signed-in account; it just stays on this computer)
        await pg.evaluate("openSettings()"); await asyncio.sleep(0.4)
        await pg.click("#set-sync"); await asyncio.sleep(4.5)
        meta=await pg.evaluate("chrome.storage.sync.get('ms:meta').then(r=>r['ms:meta'])")
        check("sync: turning it on saves a copy to Chrome sync", bool(meta) and meta['n']>=1 and meta['size']<100000, meta)
        check("sync: status says synced", "Synced" in await pg.inner_text("#sync-status"), await pg.inner_text("#sync-status"))
        # uploaded pictures don't go to sync
        await pg.evaluate("(()=>{const t=tiles.find(t=>t.type==='link');t.icon={mode:'image',src:'data:image/png;base64,'+'A'.repeat(4000),fill:true};commit()})()"); await asyncio.sleep(4.5)
        payload=await pg.evaluate("(async()=>{const m=(await chrome.storage.sync.get('ms:meta'))['ms:meta'];const keys=[...Array(m.n).keys()].map(i=>'ms:'+i);const g=await chrome.storage.sync.get(keys);return Sync._unpack(keys.map(k=>g[k]).join(''))})()")
        check("sync: uploaded tile pictures stay on this computer", "data:image/png" not in payload and '"localPic":true' in payload)
        # another computer saves a newer copy: this one picks it up
        await pg.evaluate("""(async()=>{const d={v:1,tiles:[{id:'other1',type:'link',title:'From the other computer',url:'https://other.example/',color:'#00a300',size:'wide',icon:{mode:'favicon'}}],settings:{...JSON.parse(JSON.stringify(settings)),groupNames:{0:'Synced group'}}};
          const packed=await Sync._pack(JSON.stringify(d));const items={'ms:meta':{v:1,n:1,size:packed.length,at:Date.now()+1000,device:'otherpc'},'ms:0':packed};await chrome.storage.sync.set(items)})()""")
        await asyncio.sleep(1.5)
        got=await pg.evaluate("[tiles.map(t=>t.title), settings.groupNames[0]]")
        check("sync: a newer copy from another computer is used", got==[["From the other computer"],"Synced group"], got)
        check("sync: and saved on this computer", await pg.evaluate("chrome.storage.local.get('tiles').then(r=>r.tiles.map(t=>t.title))")==["From the other computer"])
        # an older copy from another computer doesn't overwrite newer changes made here
        await pg.evaluate("(()=>{tiles.push({id:'mine1',type:'link',title:'Made here',url:'https://mine.example/',color:'#2b5797',size:'medium',icon:{mode:'favicon'}});commit()})()"); await asyncio.sleep(0.3)
        await pg.evaluate("""(async()=>{const d={v:1,tiles:[],settings:JSON.parse(JSON.stringify(settings))};const packed=await Sync._pack(JSON.stringify(d));
          await chrome.storage.sync.set({'ms:meta':{v:1,n:1,size:packed.length,at:Date.now()-60000,device:'otherpc2'},'ms:0':packed})})()""")
        await asyncio.sleep(1.5)
        check("sync: an older copy doesn't erase newer changes", "Made here" in await pg.evaluate("tiles.map(t=>t.title)"))
        await pg.click("#set-sync"); await asyncio.sleep(0.3)
        check("sync: can be turned off", await pg.evaluate("chrome.storage.local.get('syncOn').then(r=>r.syncOn)")==False)
        check("what's new: not shown again", await pg.evaluate("document.querySelector('#wn-overlay').hidden"))
        check("no page errors", not errs, errs)
        await ctx.close()
        await alarm_tests(p)
        await music_tests(p)
    print(f"{sum(res)}/{len(res)} passed")
asyncio.run(main())
sys.exit(0 if all(res) else 1)
