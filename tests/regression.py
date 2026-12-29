"""Metro Start regression tests.

Drives newtab.html in Chromium with Playwright. Every network call is answered with simulated data,
so the suite runs offline and gives the same results every time.

    pip install -r tests/requirements.txt
    python -m playwright install chromium
    python tests/regression.py

Set CHROME_PATH to use a specific Chromium or Chrome binary instead of Playwright's.
"""
import asyncio, base64, json, os, pathlib, sys
from playwright.async_api import async_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
FIX = pathlib.Path(__file__).resolve().parent / "fixtures"
URL = (ROOT / "newtab.html").as_uri()
LAUNCH = {"executable_path": os.environ["CHROME_PATH"]} if os.environ.get("CHROME_PATH") else {}
CORS={'access-control-allow-origin':'*'}
TREE={"id":"0","children":[{"id":"1","title":"Bookmarks bar","children":[
  {"id":"10","title":"GitHub","url":"https://github.com/"},{"id":"11","title":"YouTube","url":"https://www.youtube.com/"},
  {"id":"12","title":"Bookmarklet","url":"javascript:alert(1)"},
  {"id":"13","title":"Work","children":[{"id":"14","title":"Jira","url":"https://jira.example.com/"},
     {"id":"16","title":"Dev tools","children":[{"id":"17","title":"MDN","url":"https://developer.mozilla.org/"}]}]}]}]}
INIT="""if(!localStorage.getItem('metro:seenVersion'))localStorage.setItem('metro:seenVersion','"99.0.0"'); window.__perm=[]; window.chrome={runtime:{id:'t',getURL:p=>'chrome-extension://t'+p,getManifest:()=>({version:'test'})},
 permissions:{request:async p=>{__perm.push(p);return true},remove:async()=>true,contains:async()=>true},
 bookmarks:{getTree:async()=>["""+json.dumps(TREE)+"""]}};"""
WX=json.dumps({"current":{"temperature_2m":66.2,"weather_code":1,"is_day":1},"daily":{"temperature_2m_max":[71],"temperature_2m_min":[56]}})
RSS='<?xml version="1.0"?><rss><channel><item><title>Headline one - Source</title><link>https://n.example/1</link></item></channel></rss>'
# news feed tiles: an RSS feed with media:thumbnail pictures, a site whose page points to an Atom feed
# (pictures inside the story HTML), and a feed with no pictures at all
FEED_RSS='''<?xml version="1.0"?><rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>Test News</title><atom:link href="https://feeds.test.example/rss" rel="self" type="application/rss+xml"/><link>https://news.test.example/</link>
<item><title>Sunset crowds gather on the coast as the heat wave finally breaks</title><link>https://news.test.example/a1</link><pubDate>{d0}</pubDate>
<media:thumbnail width="240" height="150" url="https://img.test.example/small1.jpg"/><media:thumbnail width="960" height="600" url="https://img.test.example/story1.jpg"/></item>
<item><title>Night sky event draws stargazers to the desert</title><link>https://news.test.example/a2</link><pubDate>{d1}</pubDate>
<media:content medium="image" url="https://img.test.example/story2.jpg" width="960"/></item>
<item><title>Spring arrives early in the valley</title><link>https://news.test.example/a3</link><pubDate>{d2}</pubDate>
<enclosure url="https://img.test.example/story3.jpg" type="image/jpeg" length="1"/></item>
<item><title>A story with no picture</title><link>https://news.test.example/a4</link><pubDate>{d2}</pubDate></item>
</channel></rss>'''
SITE_HTML='<html><head><title>Atom Site</title><link rel="alternate" type="application/atom+xml" href="/atom.xml"></head><body>hi</body></html>'
FEED_ATOM='''<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Atom Site Blog</title><link rel="alternate" href="https://site.test.example/"/>
<entry><title>Atom story with an inline picture</title><link rel="alternate" href="https://site.test.example/p1"/><updated>{d0}</updated>
<content type="html">&lt;p&gt;&lt;img src="https://img.test.example/pixel.gif" width="1" height="1"&gt;&lt;img src="/images/story3.jpg"&gt;Text&lt;/p&gt;</content></entry></feed>'''
FEED_NOPIC='<?xml version="1.0"?><rss><channel><title>Plain</title><link>https://plain.test.example/</link><item><title>Plain headline without a photo for this tile</title><link>https://plain.test.example/1</link></item></channel></rss>'
def feed_dates():
    import email.utils, time
    now=time.time()
    return dict(d0=email.utils.formatdate(now-600), d1=email.utils.formatdate(now-7200), d2=email.utils.formatdate(now-90000))
CHART=json.dumps({"chart":{"result":[{"meta":{"regularMarketPrice":100,"chartPreviousClose":99,"currency":"USD"}}]}})
RB_CALLS=[]
def rb_mock(u):
    from urllib.parse import urlparse, parse_qs
    q=parse_qs(urlparse(u).query); path=urlparse(u).path
    RB_CALLS.append(u)
    st=lambda name,url,fav='',**k: {"stationuuid":"u-"+name.lower().replace(' ','-'),"name":name,"url":url,"url_resolved":k.get('res',url),"favicon":fav,"tags":k.get('tags',''),"state":k.get('state',''),"countrycode":k.get('cc','US'),"codec":k.get('codec','AAC'),"bitrate":k.get('br',128),"hls":k.get('hls',0)}
    if path.startswith('/json/url/'): return {"ok":True}
    if path=='/json/stations/byurl':
        if q.get('url',[''])[0]=='https://found.test.example/live': return [st('Found FM','https://found.test.example/live','https://img.test.example/found.png',tags='rock',state='Texas')]
        if q.get('url',[''])[0]=='https://stream.revma.ihrhls.com/zc177': return [st('KFI','https://stream.revma.ihrhls.com/zc177','https://img.test.example/kfi.png',tags='news,talk',state='California')]
        return []
    name=q.get('name',[''])[0]; tag=q.get('tag',[''])[0]
    if name=='102.7 KIIS FM': return [st('KIIS FM 102.7','https://stream.revma.ihrhls.com/zc185?listeningSessionID=x','https://img.test.example/kiis.png',tags='pop'),
                                       st('Kiss Memphis','https://stream.revma.ihrhls.com/zc2133','https://img.test.example/other.png')]
    if name=='failme': raise RuntimeError('down')
    if name.lower()=='jazz' or tag=='jazz':
        return [st('Smooth Jazz Test','https://jazz.test.example/live.aac','https://img.test.example/sj.png',tags='jazz,smooth jazz',state='Seattle'),
                st('Old Jazz HTTP','http://plain.test.example/jazz',tags='jazz'),
                st('Jazz HLS','https://hls.test.example/jazz.m3u8',tags='jazz',hls=1),
                st('Smooth Jazz Test','https://jazz.test.example/live.aac','https://img.test.example/sj.png',tags='jazz'),
                st('Night Jazz','https://night.test.example/stream',tags='jazz',state='Paris',cc='FR',codec='MP3')]
    return []
ONLINE_CALLS=[]
LRC="\n".join(f"[00:{i*2:02d}.00] Line {i}" for i in range(30))
def online_mock(u):
    from urllib.parse import urlparse, parse_qs, unquote
    ONLINE_CALLS.append(u)
    pr=urlparse(u); q=parse_qs(pr.query)
    if pr.netloc=='lrclib.net':
        name=q.get('track_name',[''])[0]
        if pr.path=='/api/get':
            if name=='Song 7': return None
            if name=='Song 8': return {"id":8,"trackName":name,"instrumental":True,"plainLyrics":None,"syncedLyrics":None,"duration":125}
            if name.startswith('Song'): return {"id":1,"trackName":name,"artistName":"x","duration":125,"instrumental":False,"plainLyrics":"Line 0\nLine 1","syncedLyrics":LRC}
            return None
        if pr.path=='/api/search': return []
    if pr.netloc=='musicbrainz.org':
        if pr.path.startswith('/ws/2/release-group/rg-1'): return {"id":"rg-1","genres":[{"name":"rock","count":2},{"name":"indie folk","count":5}]}
        if pr.path=='/ws/2/release/':
            qq=unquote(q.get('query',[''])[0])
            if 'Copper Sky' in qq: return {"releases":[{"id":"rel-1","score":100,"title":"Copper Sky","date":"2019-05-01","artist-credit":[{"name":"Westbound","artist":{"name":"Westbound"}}],"release-group":{"id":"rg-1"}},
                                                      {"id":"rel-2","score":96,"title":"Copper Sky","date":"2018","artist-credit":[{"name":"Westbound"}],"release-group":{"id":"rg-1"}},
                                                      {"id":"rel-3","score":99,"title":"Copper Sky","date":"2001","artist-credit":[{"name":"Someone Else"}],"release-group":{"id":"rg-9"}}]}
            return {"releases":[]}
    return None
async def route(r):
    u=r.request.url
    if 'coverartarchive.org/release-group/rg-1/' in u: return await r.fulfill(path=str(FIX / 'story1.jpg'), content_type='image/jpeg', headers=CORS)
    if 'coverartarchive.org' in u: return await r.fulfill(status=404, body='', headers=CORS)
    if 'lrclib.net' in u or 'musicbrainz.org' in u:
        res=online_mock(u)
        if res is None: return await r.fulfill(status=404, body='{}', content_type='application/json', headers=CORS)
        return await r.fulfill(body=json.dumps(res), content_type='application/json', headers=CORS)
    if 'radio-browser.info' in u:
        try: return await r.fulfill(body=json.dumps(rb_mock(u)),content_type='application/json',headers=CORS)
        except RuntimeError: return await r.fulfill(status=503,body='down',headers=CORS)
    if 'bigdatacloud' in u: return await r.fulfill(body=json.dumps({"latitude":33.1,"longitude":-117.3,"city":"Carlsbad"}),content_type='application/json',headers=CORS)
    if 'open-meteo' in u: return await r.fulfill(body=WX,content_type='application/json',headers=CORS)
    if 'news.google.com' in u: return await r.fulfill(body=RSS,content_type='application/rss+xml',headers=CORS)
    if u.startswith('https://feeds.test.example/rss') or u.startswith('https://feeds.bbci.co.uk/'): return await r.fulfill(body=FEED_RSS.format(**feed_dates()),content_type='application/rss+xml',headers=CORS)
    if u.startswith('https://site.test.example/atom.xml'): return await r.fulfill(body=FEED_ATOM.replace('{d0}','2026-11-24T10:00:00Z'),content_type='application/atom+xml',headers=CORS)
    if u.startswith('https://site.test.example/images/'): return await r.fulfill(path=str(FIX / 'story3.jpg'))
    if u.startswith('https://site.test.example/'): return await r.fulfill(body=SITE_HTML,content_type='text/html',headers=CORS)
    if u.startswith('https://plain.test.example/feed'): return await r.fulfill(body=FEED_NOPIC,content_type='application/rss+xml',headers=CORS)
    if u.startswith('https://img.test.example/'):
        name=u.rsplit('/',1)[-1]
        return await r.fulfill(path=str(FIX / (name if (FIX / name).exists() else 'story1.jpg')))
    if 'finance.yahoo.com/v8' in u: return await r.fulfill(body=CHART,content_type='application/json',headers=CORS)
    if u.startswith('https://github.com/apple'): return await r.fulfill(path=str(FIX / 'icon.png'))
    if u.startswith('https://github.com/'): return await r.fulfill(body='<html><head><link rel="apple-touch-icon" href="/apple.png"></head></html>',content_type='text/html',headers=CORS)
    if u.startswith('https://www.wikipedia.org'): return await r.fulfill(body='ok',content_type='text/html')
    if u.startswith('http'): return await r.abort()
    return await r.continue_()
SHAPE="(()=>{const f=l=>l.map(t=>t.type==='folder'?t.title+'['+f(t.children).join(',')+']':(t.game||t.title));return f(JSON.parse(localStorage.getItem('metro:tiles'))).join(' | ')})()"
TREE2={"id":"0","children":[{"id":"1","title":"Bookmarks bar","children":[
  {"id":"10","title":"Zebra Bank","url":"https://zebra.example/"},
  {"id":"11","title":"Apple","url":"https://apple.example/"},
  {"id":"12","title":"Work","children":[{"id":"13","title":"Jira","url":"https://jira.example/"}]},
  {"id":"14","title":"Inbox (3) - alireza.farmad@example.com - Gmail","url":"https://mail.example/"},
  {"id":"15","title":"Moon","url":"https://moon.example/"},
  {"id":"16","title":"Banana","url":"https://banana.example/"}]}]}
INIT2="""if(!localStorage.getItem('metro:seenVersion'))localStorage.setItem('metro:seenVersion','"99.0.0"'); window.chrome={runtime:{id:'t',getURL:p=>'chrome-extension://t'+p,getManifest:()=>({version:'test'})},
 permissions:{request:async()=>true,remove:async()=>true,contains:async()=>true},
 bookmarks:{getTree:async()=>["""+json.dumps(TREE2)+"""]}};"""
results=[]
def check(name, ok, extra=''): results.append((name, ok)); print(('PASS' if ok else 'FAIL'), name, extra)
async def fresh(b):
    pg=await b.new_page(viewport={"width":1440,"height":860}); errs=[]
    pg.on("pageerror", lambda e: errs.append(str(e)))
    await pg.add_init_script(INIT); await pg.route("**/*", route)
    await pg.goto(URL); await pg.wait_for_timeout(1200)
    return pg, errs
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(**LAUNCH)
        pg,errs=await fresh(b)
        # basics
        check("default tiles + Games folder", "Games[solitaire,minesweeper,sudoku,catnap,2048,words,pairs,snake,blocks,bricks]" in await pg.evaluate(SHAPE))
        check("weather shows", "66°" in await pg.inner_text("#weather-widget"))
        check("news widget", "Headline one" in await pg.inner_text("#news-widget"))
        check("markets widget", "+1.01%" in await pg.inner_text("#stocks-widget"))
        check("flip off by default", await pg.evaluate("settings.flipOpen") is False)
        # drag a tile into Social
        before=await pg.evaluate("JSON.parse(localStorage.getItem('metro:tiles')).find(t=>t.title==='Social').children.length")
        await pg.drag_and_drop("[title^='Amazon']","[title^='Social']"); await pg.wait_for_timeout(300)
        check("drag into folder", await pg.evaluate("JSON.parse(localStorage.getItem('metro:tiles')).find(t=>t.title==='Social').children.length")==before+1)
        # nested folder + Esc goes up
        await pg.click("[title^='Social']"); await pg.wait_for_timeout(300)
        await pg.click("#folder-add"); await pg.click("#ctx .ctx-item >> text=Add a folder")
        await pg.fill("#ed-title","Friends"); await pg.click("#ed-save"); await pg.wait_for_timeout(400)
        check("nested folder opens with path", "Social" in await pg.inner_text("#folder-crumbs"))
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        check("Esc goes up a level", await pg.input_value("#folder-title")=="Social")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        # editor icon modes
        await pg.click("[title^='Wikipedia']", button="right"); await pg.click("#ctx .ctx-item >> text=Edit…")
        await pg.click("#ed-icon-mode button[data-value=letter]"); await pg.click("#ed-save"); await pg.wait_for_timeout(300)
        check("icon mode Letter saves", await pg.evaluate("JSON.parse(localStorage.getItem('metro:tiles')).find(t=>t.title==='Wikipedia').icon.mode")=="letter")
        # bookmark import with icons, then replace + undo
        await pg.click("#btn-add"); await pg.click("#ctx .ctx-item >> text=Import bookmarks…"); await pg.wait_for_timeout(400)
        await pg.click("#bm-import"); await pg.wait_for_function("document.querySelector('#bm-overlay').hidden", timeout=30000)
        shape=await pg.evaluate(SHAPE)
        check("import keeps nesting, skips dupes/bookmarklet", "Work[Jira,Dev tools[MDN]]" in shape and "Bookmarklet" not in shape, await pg.text_content("#toast"))
        check("import fetched sharp icon", await pg.evaluate("JSON.parse(localStorage.getItem('metro:tiles')).find(t=>t.title==='GitHub').icon.siteIcon")=="https://github.com/apple.png")
        n_before=await pg.evaluate("JSON.parse(localStorage.getItem('metro:tiles')).length")
        await pg.click("#btn-add"); await pg.click("#ctx .ctx-item >> text=Import bookmarks…"); await pg.wait_for_timeout(400)
        await pg.click("label:has(#bm-replace)"); await pg.click("#bm-import"); await pg.wait_for_function("document.querySelector('#bm-overlay').hidden", timeout=30000)
        check("erase-and-import", "Replaced Start" in await pg.text_content("#toast"))
        await pg.click("#toast button"); await pg.wait_for_timeout(300)
        check("undo restores Start", await pg.evaluate("JSON.parse(localStorage.getItem('metro:tiles')).length")==n_before)
        # search finds nested tile
        await pg.keyboard.type("mdn"); await pg.wait_for_timeout(200)
        check("search finds deep tile", "MDN" in await pg.inner_text("#grid")); await pg.keyboard.press("Escape")
        # games
        await pg.evaluate("openGame('2048')"); await pg.wait_for_timeout(400)
        for k in ["ArrowLeft","ArrowUp","ArrowRight"]: await pg.keyboard.press(k)
        board=await pg.evaluate("[...document.querySelectorAll('.g2048-cell')].map(c=>c.textContent).join()")
        await pg.click("#game-back"); await pg.wait_for_timeout(500)
        await pg.evaluate("openGame('2048')"); await pg.wait_for_timeout(400)
        check("2048 resumes", board==await pg.evaluate("[...document.querySelectorAll('.g2048-cell')].map(c=>c.textContent).join()")); await pg.click("#game-back")
        await pg.evaluate("""(()=>{const found=[0,1,2,3].map(s=>Array.from({length:12},(_,k)=>({id:s*13+k,s,r:k+1,up:true})));
          const tab=[0,1,2,3].map(s=>[{id:s*13+12,s,r:13,up:true}]).concat([[],[],[]]);
          gameData.saves.solitaire={draw:1,stock:[],waste:[],found,tab,moves:9,time:30,started:true,over:false};})()""")
        await pg.evaluate("openGame('solitaire')"); await pg.wait_for_timeout(500)
        await pg.click(".card[data-id='12']"); await pg.wait_for_timeout(1500)
        check("solitaire auto-finish win", "You won" in await pg.inner_text("#game-banner")); await pg.click("#game-back")
        await pg.evaluate("openGame('minesweeper')"); await pg.wait_for_timeout(400)
        await pg.click(".ms-cell >> nth=40"); await pg.wait_for_timeout(200)
        check("minesweeper first click safe", await pg.evaluate("!document.querySelector('.ms-cell.boom') && document.querySelectorAll('.ms-cell.open').length>0")); await pg.click("#game-back")
        await pg.evaluate("openGame('words')"); await pg.wait_for_timeout(400)
        ans=await pg.evaluate("gameData.saves.words.answer"); await pg.keyboard.type(ans); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(1300)
        check("five letters solve", ans.upper() in await pg.inner_text("#game-banner")); await pg.click("#game-back")
        await pg.evaluate("openGame('snake')"); await pg.wait_for_timeout(300); await pg.keyboard.press("ArrowUp"); await pg.wait_for_timeout(2500)
        check("snake game over", "Game over" in await pg.inner_text("#game-banner")); await pg.click("#game-back")
        await pg.evaluate("openGame('sudoku')"); await pg.wait_for_timeout(500)
        check("sudoku loads", await pg.evaluate("document.querySelectorAll('.sd-cell').length")==81); await pg.click("#game-back")
        # backup round trip
        rt=await pg.evaluate("(()=>{const c=v=>Array.isArray(v)?v.map(c):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,c(v[k])])):v;const a=JSON.parse(localStorage.getItem('metro:tiles'));return JSON.stringify(c(sanitizeTiles(a)))===JSON.stringify(c(a))})()")
        check("backup round-trip", rt)
        # flip on → link flips then navigates
        await pg.evaluate("settings.flipOpen=true"); await pg.click("#grid [title^='Wikipedia']"); await pg.wait_for_timeout(80)
        flipping=await pg.evaluate("!!document.querySelector('.tile.flipping')")
        await pg.wait_for_url("https://www.wikipedia.org/**", timeout=5000)
        check("flip then open", flipping)
        check("no page errors", not errs, str(errs))

        # ---- parallax
        IMG="data:image/jpeg;base64,"+base64.b64encode((FIX / "photo.jpg").read_bytes()).decode()
        pg=await b.new_page(viewport={"width":1280,"height":760}); errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.route("**/*", lambda r: r.abort() if r.request.url.startswith('http') else r.continue_())
        await pg.goto(URL); await pg.wait_for_timeout(700)
        await pg.evaluate(f"""(()=>{{ for (let i=0;i<30;i++) tiles.push(link('Site '+i,'https://s'+i+'.example','#2d89ef','wide'));
          settings.bg.image={IMG!r}; applySettings(); commit(); }})()""")
        await pg.wait_for_timeout(400)
        info = "(()=>{const r=document.querySelector('#bg').getBoundingClientRect();return {left:Math.round(r.left),right:Math.round(r.right),sl:Math.round(scroller.scrollLeft)}})()"
        a=await pg.evaluate(info)
        await pg.evaluate("scroller.scrollLeft = (scroller.scrollWidth - scroller.clientWidth) / 2"); await pg.wait_for_timeout(150)
        m=await pg.evaluate(info)
        await pg.evaluate("scroller.scrollLeft = scroller.scrollWidth"); await pg.wait_for_timeout(150)
        e=await pg.evaluate(info)
        check("parallax moves slower than tiles", 0 < -e['left'] < e['sl'])
        check("parallax picture always covers window", a['left'] <= 0 and e['right'] >= 1280 and m['right'] >= 1280)
        await pg.emulate_media(reduced_motion="reduce"); await pg.evaluate("applySettings()")
        check("parallax off with reduced motion", await pg.evaluate("document.querySelector('#bg').className") == '')
        check("no page errors (parallax)", not errs, str(errs))
        await pg.close()

        # ---- wallpaper gallery
        CORS2={'access-control-allow-origin':'*'}
        async def wroute(r):
            u=r.request.url
            if u.startswith('https://commons.wikimedia.org/w/api.php'):
                pages=[{"title":f"File:Lake {i:03d}.jpg","imageinfo":[{"width":1200 if i%7==0 else 4000,"height":5000 if i%5==0 else 2600,"mime":"image/jpeg",
                  "url":f"https://upload.wikimedia.org/o{i}.jpg","descriptionurl":f"https://commons.wikimedia.org/wiki/File:Lake_{i:03d}.jpg",
                  "thumburl":f"https://upload.wikimedia.org/thumb/{i}.jpg/500px-{i}.jpg",
                  "extmetadata":{"Artist":{"value":"A. Photographer"},"LicenseShortName":{"value":"CC BY 4.0"},"ObjectName":{"value":f"Lake {i}"}}}]} for i in range(60)]
                return await r.fulfill(body=json.dumps({"query":{"pages":pages}}),content_type='application/json',headers=CORS2)
            if 'upload.wikimedia.org' in u: return await r.fulfill(path=str(FIX / 'photo.jpg'),headers=CORS2)
            if u.startswith('http'): return await r.abort()
            return await r.continue_()
        pg=await b.new_page(viewport={"width":1440,"height":860}); errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.route("**/*", wroute)
        await pg.goto(URL); await pg.wait_for_timeout(700)
        await pg.click("#btn-settings"); await pg.wait_for_timeout(300); await pg.click("#set-bg-gallery"); await pg.wait_for_timeout(1000)
        ids=await pg.evaluate("Wallpapers.load('landscapes').then(r => r.items.map(i => +i.id.match(/(\\d+)\\.jpg/)[1]))")
        check("gallery shows only wide, sharp photos", len(ids) == 24 and all(i % 7 and i % 5 for i in ids))
        await pg.locator("#wp-grid .wp-item").first.click(); await pg.wait_for_timeout(1000)
        check("gallery pick saved locally", (await pg.evaluate("JSON.parse(localStorage.getItem('metro:settings')).bg.image")).startswith("data:image/jpeg"))
        await pg.click("#wp-close"); await pg.wait_for_timeout(300)
        check("gallery credit shown", "A. Photographer" in await pg.inner_text("#bg-credit"))
        check("no page errors (gallery)", not errs, str(errs))
        # ---- 1.12: order-keeping import, long names, keep games, restore, Cat Nap, Pairs
        pg=await b.new_page(viewport={"width":1440,"height":860}); errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.add_init_script(INIT2)
        await pg.route("**/*", lambda r: r.abort() if r.request.url.startswith('http') else r.continue_())
        await pg.goto(URL); await pg.wait_for_timeout(900)
        check("Games folder has 10 games incl. Cat Nap and Pairs", await pg.evaluate("JSON.parse(localStorage.getItem('metro:tiles')).find(t=>t.title==='Games').children.map(c=>c.game).join()") == "solitaire,minesweeper,sudoku,catnap,2048,words,pairs,snake,blocks,bricks")
        # ---- erase + import, keep games, order, widen
        await pg.click("#btn-add"); await pg.click("#ctx .ctx-item >> text=Import bookmarks…"); await pg.wait_for_timeout(400)
        await pg.click("label:has(#bm-replace)")
        check("button says games are kept", "except games" in await pg.text_content("#bm-import"), await pg.text_content("#bm-import"))
        await pg.click("#bm-import"); await pg.wait_for_function("document.querySelector('#bm-overlay').hidden", timeout=20000)
        shape=await pg.evaluate("JSON.parse(localStorage.getItem('metro:tiles')).map(t=>t.title+(t.size==='wide'?'(wide)':''))")
        check("games kept, bookmarks in order", shape == ['Games','Zebra Bank','Apple','Work','Inbox (3) - alireza.farmad@example.com - Gmail(wide)','Moon','Banana'], shape)
        # visual order: element positions follow list order (reading order within groups)
        pos=await pg.evaluate("""[...document.querySelectorAll('#grid .tile')].map(e=>{const r=e.getBoundingClientRect();return [e.title.split('\\n')[0].replace(/ \\(\\d+\\)$/,''), Math.round(r.left), Math.round(r.top)]})""")
        check("on-screen order matches list", [x[0] for x in pos] == ['Games','Zebra Bank','Apple','Work','Inbox (3) - alireza.farmad@example.com - Gmail','Moon','Banana'])
        # ---- erase without keeping games, then restore
        await pg.click("#btn-add"); await pg.click("#ctx .ctx-item >> text=Import bookmarks…"); await pg.wait_for_timeout(400)
        await pg.click("label:has(#bm-replace)"); await pg.click("label:has(#bm-keep-games)")
        await pg.click("#bm-import"); await pg.wait_for_function("document.querySelector('#bm-overlay').hidden", timeout=20000)
        check("erase without keeping removes games", await pg.evaluate("everyTile().filter(x=>x.tile.type==='game').length") == 0)
        await pg.click("#btn-settings"); await pg.wait_for_timeout(300); await pg.click("#set-restore-games"); await pg.wait_for_timeout(300)
        check("Restore brings Games folder back", await pg.evaluate("everyTile().filter(x=>x.tile.type==='game').length") == 10, await pg.text_content("#toast"))
        await pg.evaluate("(()=>{const f=tiles.find(t=>t.title==='Games'); f.children.splice(2,3); commit();})()")
        await pg.click("#btn-add"); await pg.click("#ctx .ctx-item >> text=Add a game"); await pg.click("#ctx .ctx-item >> text=All games (Games folder)"); await pg.wait_for_timeout(200)
        check("All games refills missing ones", await pg.evaluate("tiles.find(t=>t.title==='Games').children.length") == 10, await pg.text_content("#toast"))
        # ---- Cat Nap
        await pg.evaluate("openGame('catnap')"); await pg.wait_for_timeout(500)
        st=await pg.evaluate("gameData.saves.catnap"); n=st['n']
        wrong=[i for i in range(n*n) if st['cats'][i//n] != i%n][0]
        await pg.click(f".cn-cell[data-i='{wrong}']", button="right"); await pg.wait_for_timeout(200)
        check("wrong cat costs a heart and is crossed out", await pg.evaluate("gameData.saves.catnap.hearts")==2 and await pg.evaluate(f"gameData.saves.catnap.marks[{wrong}]")==1)
        # drag-cross a row
        rr = 1 if wrong // n == 0 else 0
        a=await pg.locator(f".cn-cell >> nth={rr*n}").bounding_box(); z=await pg.locator(f".cn-cell >> nth={rr*n+n-1}").bounding_box()
        await pg.mouse.move(a['x']+5,a['y']+5); await pg.mouse.down(); await pg.mouse.move(z['x']+5,z['y']+5, steps=10); await pg.mouse.up(); await pg.wait_for_timeout(150)
        row0=await pg.evaluate(f"gameData.saves.catnap.marks.slice({rr*n},{rr*n+n})")
        check("drag crosses out a row", all(m==1 for m in row0), row0)
        # clicking a crossed square clears it, without costing a heart (even where no cat can go)
        await pg.wait_for_timeout(450)
        await pg.click(f".cn-cell[data-i='{wrong}']"); await pg.wait_for_timeout(450)
        check("click clears a cross (no heart lost)", await pg.evaluate(f"gameData.saves.catnap.marks[{wrong}]")==0 and await pg.evaluate("gameData.saves.catnap.hearts")==2)
        await pg.click(f".cn-cell[data-i='{wrong}']"); await pg.wait_for_timeout(450)
        check("click crosses it out again", await pg.evaluate(f"gameData.saves.catnap.marks[{wrong}]")==1)
        # double-click puts a cat down (on a crossed square too): correct square of row rr
        c0=rr*n+st['cats'][rr]
        await pg.dblclick(f".cn-cell[data-i='{c0}']"); await pg.wait_for_timeout(100)
        check("double-click on a crossed square places a cat", await pg.evaluate(f"gameData.saves.catnap.marks[{c0}]")==2)
        await pg.wait_for_timeout(450)
        await pg.click(f".cn-cell[data-i='{c0}']"); await pg.wait_for_timeout(450)
        check("clicking a cat takes it away", await pg.evaluate(f"gameData.saves.catnap.marks[{c0}]")==0)
        await pg.click(f".cn-cell[data-i='{c0}']", button="right"); await pg.wait_for_timeout(100)
        check("auto-cross marks blocked squares faintly", await pg.evaluate("document.querySelectorAll('.cn-cell.faint').length") > 0)
        for r in [x for x in range(n) if x != rr][:-1]:
            await pg.click(f".cn-cell[data-i='{r*n+st['cats'][r]}']", button="right"); await pg.wait_for_timeout(40)
        await pg.click("#game-tools button:has-text('Hint')"); await pg.wait_for_timeout(1300)
        check("Cat Nap win", "napping" in await pg.inner_text("#game-banner"), (await pg.inner_text("#game-status")).replace("\n"," "))
        await pg.click("#game-banner .btn:not(.primary)"); await pg.wait_for_timeout(200)
        await pg.click("#game-back")
        # out of hearts
        await pg.evaluate("openGame('catnap')"); await pg.wait_for_timeout(300)
        await pg.click("#game-tools button:has-text('New puzzle')"); await pg.wait_for_timeout(300)
        st=await pg.evaluate("gameData.saves.catnap"); n=st['n']
        wrongs=[i for i in range(n*n) if st['cats'][i//n] != i%n][:3]
        for w in wrongs: await pg.click(f".cn-cell[data-i='{w}']", button="right"); await pg.wait_for_timeout(80)
        check("three wrong cats → out of hearts", "Out of hearts" in await pg.inner_text("#game-banner"))
        await pg.click("#game-banner .btn.primary"); await pg.wait_for_timeout(200)
        check("Try again resets same puzzle", await pg.evaluate("gameData.saves.catnap.hearts")==3 and await pg.evaluate("JSON.stringify(gameData.saves.catnap.cats)")==json.dumps(st['cats']).replace(' ',''))
        for lv,size in [('medium',8),('hard',10),('daily',8)]:
            await pg.click(f"#game-tools button[data-value={lv}]"); await pg.wait_for_timeout(200)
            if await pg.is_visible("#game-banner"): await pg.click("#game-banner .btn.primary"); await pg.wait_for_timeout(200)
            check(f"Cat Nap {lv} is {size}x{size}", await pg.evaluate("document.querySelectorAll('.cn-cell').length")==size*size)
        await pg.click("#game-back")
        # ---- Pairs
        await pg.evaluate("openGame('pairs')"); await pg.wait_for_timeout(500)
        deck=await pg.evaluate("gameData.saves.pairs.deck")
        await pg.click(".pr-card >> nth=0"); await pg.click(".pr-card >> nth=1"); await pg.wait_for_timeout(200)
        mism = deck[0]!=deck[1]
        await pg.wait_for_timeout(1000)
        if mism: check("mismatched cards turn back over", await pg.evaluate("document.querySelectorAll('.pr-card.up').length")==0)
        seen=set()
        for i,k in enumerate(deck):
            if k in seen: continue
            j=[x for x in range(len(deck)) if deck[x]==k and x!=i][0]; seen.add(k)
            await pg.click(f".pr-card >> nth={i}"); await pg.click(f".pr-card >> nth={j}"); await pg.wait_for_timeout(60)
        await pg.wait_for_timeout(900)
        check("Pairs win", "All pairs found" in await pg.inner_text("#game-banner"), (await pg.inner_text("#game-status")).replace("\n"," "))
        await pg.click("#game-tools button[data-value=hard]"); await pg.wait_for_timeout(300)
        check("Pairs hard has 24 cards", await pg.evaluate("document.querySelectorAll('.pr-card').length")==24)
        await pg.evaluate("document.querySelectorAll('.pr-card').forEach(e=>e.classList.add('up'))"); await pg.wait_for_timeout(500)
        check("no page errors (1.12 features)", not errs, str(errs))

        # ---- 1.13: default folders and the hierarchical tile menu (short viewport, deep folders)
        pg,errs=await fresh(b)
        shape=await pg.evaluate(SHAPE)
        check("defaults: Google folder", shape.startswith("Google[Google,Gmail,Maps,Drive,Calendar,Photos,News]"), shape)
        check("defaults: Entertainment folder", "Entertainment[Netflix,YouTube,Hulu,Max,Disney+,Prime Video,Apple TV+,Spotify,Twitch]" in shape, shape)
        # lots of folders, some nested, so the old flat "Move to folder" list would run off the screen
        await pg.evaluate("""(()=>{const kids=[];for(let i=1;i<=14;i++)kids.push({id:'nf'+i,type:'folder',title:'Sub '+i,color:'#2b5797',size:'small',children:[]});
          kids[0].children.push({id:'deep',type:'folder',title:'Deep',color:'#2b5797',size:'small',children:[]});
          tiles.push({id:'many',type:'folder',title:'Many',color:'#2b5797',size:'medium',children:kids});
          for(let i=1;i<=10;i++)tiles.push({id:'top'+i,type:'folder',title:'Top '+i,color:'#00a300',size:'small',children:[]}); commit();})()""")
        await pg.set_viewport_size({"width":1280,"height":560}); await pg.wait_for_timeout(300)
        await pg.click("#grid [title^='Wikipedia']", button="right"); await pg.wait_for_timeout(150)
        dele=await pg.evaluate("(()=>{const d=[...document.querySelectorAll('#ctx .ctx-panel[data-level=\"0\"] .ctx-item')].find(e=>e.textContent==='Delete');const r=d&&d.getBoundingClientRect();return r?[r.top,r.bottom,innerHeight]:null})()")
        check("menu: Delete is on screen", bool(dele) and dele[0]>=0 and dele[1]<=dele[2], dele)
        check("menu: top level is short", await pg.evaluate("document.querySelectorAll('#ctx .ctx-panel[data-level=\"0\"] > *').length") <= 8)
        await pg.hover("#ctx .ctx-item >> text=Move to folder"); await pg.wait_for_timeout(400)
        check("menu: hovering opens the Move submenu", await pg.evaluate("!!document.querySelector('#ctx .ctx-panel[data-level=\"1\"]')"))
        sub=await pg.evaluate("(()=>{const p=document.querySelector('#ctx .ctx-panel[data-level=\"1\"]').getBoundingClientRect();return [p.top,p.bottom,p.left,p.right,innerWidth,innerHeight]})()")
        check("menu: submenu fits in the window", sub[0]>=0 and sub[1]<=sub[5] and sub[2]>=0 and sub[3]<=sub[4], sub)
        await pg.click("#ctx .ctx-panel[data-level='1'] .ctx-item.has-sub >> text=Many"); await pg.wait_for_timeout(200)
        lvl2=await pg.evaluate("[...document.querySelectorAll('#ctx .ctx-panel[data-level=\"2\"] .ctx-item')].map(e=>e.textContent)")
        check("menu: nested folders open as a deeper submenu", lvl2[:1]==["Into “Many”"] and any("Sub 1" in x for x in lvl2), lvl2)
        await pg.click("#ctx .ctx-panel[data-level='2'] .ctx-item.has-sub >> text=Sub 1"); await pg.wait_for_timeout(200)
        await pg.click("#ctx .ctx-panel[data-level='3'] .ctx-item >> text=Deep"); await pg.wait_for_timeout(300)
        moved=await pg.evaluate("findTile(tiles.find(t=>t.title==='Wikipedia')?.id||'x')")
        where=await pg.evaluate("(()=>{const x=everyTile().find(e=>e.tile.title==='Wikipedia');return x?x.path.map(p=>p.title).join('/'):null})()")
        check("menu: picking a deep folder moves the tile there", where=="Many/Sub 1/Deep" and await pg.evaluate("document.querySelector('#ctx').hidden"), where)
        # keyboard: → opens a submenu, ← closes it, Esc closes the menu
        await pg.click("#grid [title^='Amazon']", button="right"); await pg.wait_for_timeout(100)
        await pg.focus("#ctx .ctx-panel[data-level='0'] .has-sub"); await pg.keyboard.press("ArrowRight"); await pg.wait_for_timeout(100)
        k1=await pg.evaluate("document.activeElement.closest('.ctx-panel')?.dataset.level")
        await pg.keyboard.press("ArrowLeft"); await pg.wait_for_timeout(100)
        k2=await pg.evaluate("[document.activeElement.textContent, document.querySelectorAll('#ctx .ctx-panel').length]")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(100)
        check("menu: keyboard → / ← / Esc", k1=="1" and k2[0].startswith("Move to folder") and k2[1]==1 and await pg.evaluate("document.querySelector('#ctx').hidden"), (k1,k2))
        # a folder can't be moved into itself or its own subfolders
        await pg.click("#grid [title^='Many']", button="right"); await pg.hover("#ctx .ctx-item >> text=Move to folder"); await pg.wait_for_timeout(400)
        l1=await pg.evaluate("[...document.querySelectorAll('#ctx .ctx-panel[data-level=\"1\"] .ctx-item')].map(e=>e.textContent)")
        check("menu: a folder isn't offered as its own target", not any(x.startswith("Many") for x in l1), l1)
        await pg.keyboard.press("Escape")
        check("no page errors (1.13 menu)", not errs, str(errs))

        # ---- 1.14: news feed tiles
        pg,errs=await fresh(b)
        parsed=await pg.evaluate("""(async()=>{const r=await fetch('https://feeds.test.example/rss');const f=Feeds.parse(await r.text(),'https://feeds.test.example/rss');
          return {title:f.title, site:f.site, n:f.items.length, imgs:f.items.map(i=>i.image), links:f.items.map(i=>i.link)}})()""")
        check("feed: RSS parsed (title, site link, 4 stories)", parsed['title']=="Test News" and parsed['site']=="https://news.test.example/" and parsed['n']==4, parsed)
        check("feed: pictures from media:thumbnail (largest), media:content, enclosure; none when missing",
              parsed['imgs']==["https://img.test.example/story1.jpg","https://img.test.example/story2.jpg","https://img.test.example/story3.jpg",""], parsed['imgs'])
        check("feed: story links (not the feed's own atom:link)", parsed['links'][0]=="https://news.test.example/a1", parsed['links'])
        found=await pg.evaluate("Feeds.discover('https://site.test.example/').then(f=>({feed:f.feed,title:f.title,img:f.items[0].image,link:f.items[0].link}))")
        check("feed: found from a site's page (Atom, inline picture, tracking pixel skipped)",
              found=={"feed":"https://site.test.example/atom.xml","title":"Atom Site Blog","img":"https://site.test.example/images/story3.jpg","link":"https://site.test.example/p1"}, found)
        # add with the editor: News feed type, a site address
        await pg.click("#btn-add"); await pg.click("#ctx .ctx-item >> text=Add a tile")
        await pg.click("#ed-type button[data-value=feed]")
        check("editor: feed presets shown", await pg.is_visible("#ed-feed-presets .chip >> text=BBC News"))
        await pg.fill("#ed-url","site.test.example"); await pg.click("#ed-save"); await pg.wait_for_timeout(800)
        t=await pg.evaluate("tiles.find(t=>t.type==='feed')")
        check("editor: feed tile saved with the discovered feed", bool(t) and t['url']=="https://site.test.example/atom.xml" and t['title']=="Atom Site Blog" and t['size']=="large" and t['style']=="list", t)
        check("new feed tile: Headlines style with the story and its picture", await pg.evaluate("(()=>{const e=document.querySelector('#grid .tile.feed');return !!e && e.classList.contains('feed-list-style') && e.querySelector('.feed-row-title').textContent==='Atom story with an inline picture' && !!e.querySelector('.feed-row-thumb img') && e.querySelector('.feed-row').dataset.link==='https://site.test.example/p1'})()"))
        # add a ready-made feed from the + menu (permission asked for its site)
        await pg.evaluate("__perm.length=0")
        await pg.click("#btn-add"); await pg.hover("#ctx .ctx-item >> text=Add a news feed"); await pg.wait_for_timeout(350)
        await pg.click("#ctx .ctx-panel[data-level='1'] .ctx-item >> text=BBC News"); await pg.wait_for_timeout(800)
        perm=await pg.evaluate("__perm")
        check("preset: asks Chrome for the feed's site only", perm==[{"origins":["https://feeds.bbci.co.uk/*","http://feeds.bbci.co.uk/*"]}], perm)
        bbc=await pg.evaluate("(()=>{const t=tiles.find(t=>t.title==='BBC News');const e=t&&document.querySelector(`#grid [data-id='${t.id}']`);return e?[t.size,t.style,[...e.querySelectorAll('.feed-row-title')].map(x=>x.textContent),e.querySelectorAll('.feed-row-thumb img').length]:null})()")
        check("preset: BBC tile added as large Headlines (3 stories, 3 pictures)", bbc==["large","list",["Sunset crowds gather on the coast as the heat wave finally breaks","Night sky event draws stargazers to the desert","Spring arrives early in the valley"],3], bbc)
        # Headlines style per size: wide 2 with pictures, medium 2 titles only
        for size,exp in [("wide",(2,2)),("medium",(2,0))]:
            await pg.evaluate(f"(()=>{{const t=tiles.find(t=>t.title==='BBC News');t.size='{size}';commit()}})()"); await pg.wait_for_timeout(150)
            got=await pg.evaluate("(()=>{const t=tiles.find(t=>t.title==='BBC News');const e=document.querySelector(`#grid [data-id='${t.id}']`);return [e.querySelectorAll('.feed-row').length,e.querySelectorAll('.feed-row-thumb').length]})()")
            check(f"Headlines style {size}: rows and pictures", tuple(got)==exp, got)
        # each headline opens its own story
        await pg.evaluate("(()=>{const t=tiles.find(t=>t.title==='BBC News');t.size='large';commit();window.__opened=[];window.openUrl=(u,n)=>__opened.push([u,!!n])})()"); await pg.wait_for_timeout(150)
        bid=await pg.evaluate("tiles.find(t=>t.title==='BBC News').id")
        await pg.click(f"#grid [data-id='{bid}'] .feed-row >> nth=1"); await pg.wait_for_timeout(500)
        await pg.click(f"#grid [data-id='{bid}'] .feed-row >> nth=2", modifiers=["Control"]); await pg.wait_for_timeout(200)
        await pg.click(f"#grid [data-id='{bid}'] .feed-row >> nth=0", button="middle"); await pg.wait_for_timeout(200)
        opened=await pg.evaluate("__opened")
        check("Headlines style: each headline opens its own story (click, Ctrl+click, middle-click)", opened==[["https://news.test.example/a2",False],["https://news.test.example/a3",True],["https://news.test.example/a1",True]], opened)
        # switch style from the right-click menu
        await pg.click(f"#grid [data-id='{bid}']", button="right"); await pg.hover("#ctx .ctx-item >> text=Style"); await pg.wait_for_timeout(350)
        await pg.click("#ctx .ctx-panel[data-level='1'] .ctx-item >> text=Top story"); await pg.wait_for_timeout(200)
        check("menu: Style switches to Top story", await pg.evaluate("tiles.find(t=>t.title==='BBC News').style")=="top")
        # editor shows the style choice for feeds
        await pg.evaluate("openEditor({tile:tiles.find(t=>t.title==='BBC News')})"); await pg.wait_for_timeout(200)
        check("editor: Style field for feed tiles", await pg.is_visible("#ed-feed-style") and await pg.evaluate("document.querySelector('#ed-feed-style [aria-pressed=true]').dataset.value")=="top")
        await pg.click("#ed-feed-style button[data-value=list]"); await pg.click("#ed-save"); await pg.wait_for_timeout(200)
        check("editor: style saved", await pg.evaluate("tiles.find(t=>t.title==='BBC News').style")=="list")
        await pg.evaluate("tiles.find(t=>t.title==='BBC News').style='top';commit()")
        # Top story style sizes: large (photo + headline overlay), medium, small (icon, no headline)
        for size in ["large","medium","small"]:
            await pg.evaluate(f"(()=>{{const t=tiles.find(t=>t.title==='BBC News');t.size='{size}';commit()}})()"); await pg.wait_for_timeout(150)
            info=await pg.evaluate("(()=>{const t=tiles.find(t=>t.title==='BBC News');const e=document.querySelector(`#grid [data-id='${t.id}']`);const r=e.getBoundingClientRect();return {w:Math.round(r.width),h:Math.round(r.height),photo:!!e.querySelector('.feed-photo img'),head:!!e.querySelector('.feed-headline')}})()")
            exp={"large":(True,True),"medium":(True,True),"small":(False,False)}[size]
            check(f"feed tile {size}", (info['photo'],info['head'])==exp, info)
        # all headlines
        await pg.evaluate("(()=>{const t=tiles.find(t=>t.title==='BBC News');t.size='wide';commit()})()"); await pg.wait_for_timeout(100)
        await pg.click("#grid .tile.feed >> nth=1", button="right"); await pg.click("#ctx .ctx-item >> text=All headlines"); await pg.wait_for_timeout(400)
        check("all headlines: list with thumbnails", await pg.evaluate("[document.querySelectorAll('#feed-list .feed-item').length, document.querySelectorAll('#feed-list .feed-thumb').length]")==[4,3])
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
        check("all headlines: Esc closes", await pg.evaluate("document.querySelector('#feed-overlay').hidden"))
        # a feed with no pictures still makes a readable tile
        await pg.evaluate("(async()=>{tiles.push({id:'plain',type:'feed',title:'Plain',url:'https://plain.test.example/feed',site:'',color:'#da532c',size:'wide'});commit();await refreshFeeds(true)})()"); await pg.wait_for_timeout(400)
        check("feed without pictures: headline on the tile color", await pg.evaluate("(()=>{const e=document.querySelector('#grid [data-id=plain]');return !e.classList.contains('has-photo') && e.querySelector('.feed-headline').textContent.startsWith('Plain headline')})()"))
        await pg.evaluate("(()=>{const t=tiles.find(t=>t.id==='plain');t.style='list';t.size='large';commit()})()"); await pg.wait_for_timeout(150)
        check("Headlines style without pictures: no empty picture boxes", await pg.evaluate("(()=>{const e=document.querySelector('#grid [data-id=plain]');return [e.querySelectorAll('.feed-row').length,e.querySelectorAll('.feed-row-thumb').length]})()")==[1,0])
        # feed with no site access yet: asks on click
        await pg.evaluate("chrome.permissions.contains=async()=>false; (async()=>{tiles.push({id:'locked',type:'feed',title:'Locked',url:'https://locked.test.example/feed',site:'',color:'#2b5797',size:'medium'});commit();await refreshFeeds(true)})()"); await pg.wait_for_timeout(400)
        check("feed without access: tile asks to allow", "Select to let Metro Start read" in await pg.inner_text("#grid [data-id=locked]"))
        await pg.evaluate("chrome.permissions.contains=async()=>true")
        check("feed tiles survive a backup round-trip", await pg.evaluate("sanitizeTiles(JSON.parse(JSON.stringify(tiles))).filter(t=>t.type==='feed').length")==4)
        typed=await pg.evaluate("(()=>{searchInput.value='bbc';searchInput.dispatchEvent(new Event('input'));return [...document.querySelectorAll('#grid .tile')].map(e=>e.classList.contains('feed'))})()")
        check("search finds feed tiles", typed==[True], typed)
        await pg.evaluate("clearSearch()")
        # 1.14.1: Start fills the screen's height, so a large tile fits under another large tile
        await pg.set_viewport_size({"width":1440,"height":1100}); await pg.wait_for_timeout(300)
        rows=await pg.evaluate("startRows")
        check("Start uses the screen's height (more than 6 rows)", rows>6, rows)
        await pg.evaluate("""(()=>{tiles.length=0;tiles.push(
          {id:'npr',type:'feed',title:'NPR',url:'https://feeds.test.example/rss?npr',site:'',color:'#2b5797',size:'large',pos:{g:0,c:0,r:0}},
          {id:'bbc',type:'feed',title:'BBC',url:'https://feeds.test.example/rss?bbc',site:'',color:'#b91d47',size:'large',pos:{g:1,c:0,r:0}});commit()})()""")
        await pg.wait_for_timeout(300)
        box=await pg.evaluate("(()=>{const r=document.querySelector('#grid [data-id=npr]').getBoundingClientRect();const u=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--unit'));const g=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gap'));return {x:r.left+r.width/2,y:r.top+r.height/2+4*(u+g)}})()")
        await pg.drag_and_drop("#grid [data-id=bbc]","#grid-scroller",target_position=await pg.evaluate(f"(()=>{{const s=document.querySelector('#grid-scroller').getBoundingClientRect();return {{x:{box['x']}-s.left,y:{box['y']}-s.top}}}})()"))
        await pg.wait_for_timeout(400)
        pos=await pg.evaluate("tiles.find(t=>t.id==='bbc').pos")
        check("large tile drops under another large tile", pos=={"g":0,"c":0,"r":4}, pos)
        check("no page errors (feed tiles)", not errs, str(errs))

        # ---- 1.15: hold a tile over another to make a folder of the two
        pg,errs=await fresh(b)
        await pg.evaluate("""(()=>{tiles.length=0;tiles.push(
          {id:'ta',type:'link',title:'Alpha',url:'https://alpha.example/',color:'#2b5797',size:'medium',icon:{mode:'favicon'},pos:{g:0,c:0,r:0}},
          {id:'tb',type:'link',title:'Beta',url:'https://beta.example/',color:'#00a300',size:'medium',icon:{mode:'favicon'},pos:{g:0,c:2,r:0}},
          {id:'tc',type:'link',title:'Gamma',url:'https://gamma.example/',color:'#da532c',size:'wide',icon:{mode:'favicon'},pos:{g:0,c:0,r:2}},
          {id:'fz',type:'folder',title:'Zed',color:'#603cba',size:'medium',children:[{id:'in1',type:'link',title:'Inner One',url:'https://one.example/',color:'#2b5797',size:'medium',icon:{mode:'favicon'}},{id:'in2',type:'link',title:'Inner Two',url:'https://two.example/',color:'#00a300',size:'medium',icon:{mode:'favicon'}}],pos:{g:0,c:0,r:4}});commit()})()""")
        await pg.wait_for_timeout(600)
        center=lambda sel: pg.evaluate(f"(()=>{{const r=document.querySelector(\"{sel}\").getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2,r.width,r.height]}})()")
        async def drag_hold(src, dst, hold_ms, dx=0, dy=0, peek=False):
            sx,sy,_,_=await center(src); tx,ty,_,_=await center(dst)
            await pg.mouse.move(sx,sy); await pg.mouse.down()
            await pg.mouse.move(sx+12,sy+12,steps=3)
            await pg.mouse.move(tx+dx,ty+dy,steps=8)
            seen=False; waited=0
            while waited<hold_ms:
                await pg.wait_for_timeout(120); waited+=120
                await pg.mouse.move(tx+dx+(waited//120)%2,ty+dy)
                seen=seen or await pg.evaluate(f"!!document.querySelector(\"{dst}.drop-combine\")")
            await pg.mouse.up(); await pg.wait_for_timeout(400)
            return seen
        # a quick drop on the middle just moves (no folder)
        seen=await drag_hold("#grid [data-id=tb]","#grid [data-id=ta]",0)
        check("combine: a quick drop doesn't make a folder", not seen and await pg.evaluate("tiles.every(t=>t.id!=='ta'||t.type==='link') && tiles.length===4"), await pg.evaluate("tiles.map(t=>t.id)"))
        await pg.evaluate("""(()=>{const p={ta:{g:0,c:0,r:0},tb:{g:0,c:2,r:0},tc:{g:0,c:0,r:2},fz:{g:0,c:0,r:4}};tiles.forEach(t=>t.pos=p[t.id]);commit()})()"""); await pg.wait_for_timeout(300)
        # holding near the edge doesn't either
        _,_,w,hgt=await center("#grid [data-id=ta]")
        seen=await drag_hold("#grid [data-id=tb]","#grid [data-id=ta]",900,dx=-w*0.42)
        check("combine: holding near the edge just moves", not seen and await pg.evaluate("!tiles.some(t=>t.type==='folder'&&t.id!=='fz')"))
        await pg.evaluate("""(()=>{const p={ta:{g:0,c:0,r:0},tb:{g:0,c:2,r:0},tc:{g:0,c:0,r:2},fz:{g:0,c:0,r:4}};tiles.forEach(t=>t.pos=p[t.id]);commit()})()"""); await pg.wait_for_timeout(300)
        before=await pg.evaluate("Object.fromEntries([...lastSpots].map(([k,v])=>[k,[v.group,v.col,v.row]]))")
        # hold over the middle: outline shows, then a folder "Alpha + Beta" replaces Alpha
        seen=await drag_hold("#grid [data-id=tb]","#grid [data-id=ta]",900)
        check("combine: holding shows the Make a folder outline", seen)
        f=await pg.evaluate("(()=>{const f=tiles.find(t=>t.type==='folder'&&t.id!=='fz');return f&&{title:f.title,kids:f.children.map(c=>c.id),size:f.size,color:f.color,pos:f.pos}})()")
        check("combine: folder named Alpha + Beta with both inside", bool(f) and f['title']=="Alpha + Beta" and f['kids']==["ta","tb"], f)
        check("combine: folder takes the target's spot, size and color", bool(f) and f['size']=="medium" and f['color']=="#2b5797" and f['pos']=={"g":0,"c":0,"r":0}, f)
        after=await pg.evaluate("Object.fromEntries([...lastSpots].map(([k,v])=>[k,[v.group,v.col,v.row]]))")
        check("combine: other tiles don't move", after.get('tc')==before['tc'] and after.get('fz')==before['fz'], (before,after))
        check("combine: toast offers Undo", await pg.is_visible("#toast button >> text=Undo"))
        await pg.click("#toast button >> text=Undo"); await pg.wait_for_timeout(300)
        check("combine: Undo splits them again", await pg.evaluate("tiles.map(t=>t.id).sort().join()")=="fz,ta,tb,tc")
        # a folder dragged onto a tile never combines
        seen=await drag_hold("#grid [data-id=fz]","#grid [data-id=tc]",900)
        check("combine: folders don't combine", not seen and await pg.evaluate("tiles.filter(t=>t.type==='folder').length")==1)
        # inside a folder: makes a subfolder
        await pg.evaluate("openFolder('fz')"); await pg.wait_for_timeout(900)
        await pg.evaluate("Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>0)))")
        seen=await drag_hold("#folder-grid [data-id=in2]","#folder-grid [data-id=in1]",900)
        sub=await pg.evaluate("(()=>{const z=tiles.find(t=>t.id==='fz');return z.children.map(c=>c.type==='folder'?c.title+':'+c.children.map(k=>k.id).join('/'):c.id)})()")
        check("combine: inside a folder makes a subfolder", seen and sub==["Inner One + Inner Two:in1/in2"], sub)
        check("no page errors (combine)", not errs, str(errs))

        # ---- 1.17: group names and the zoomed-out view
        pg,errs=await fresh(b)
        await pg.evaluate("""(()=>{tiles.length=0;const c=['#2b5797','#00a300','#da532c'];for(let g=0;g<3;g++)for(let k=0;k<3;k++)tiles.push({id:`g${g}t${k}`,type:'link',title:`G${g} T${k}`,url:`https://g${g}t${k}.example/`,color:c[g],size:'medium',icon:{mode:'favicon'},pos:{g,c:(k%2)*2,r:Math.floor(k/2)*2}});commit()})()""")
        await pg.wait_for_timeout(500)
        check("group names: a heading spot for each group", await pg.evaluate("document.querySelectorAll('#grid .group-title').length")==3)
        await pg.hover("#grid [data-id=g0t0]"); await pg.click("#grid .group-title[data-group='0']")
        await pg.keyboard.type("Everyday"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(200)
        check("group names: type a name and press Enter", await pg.evaluate("settings.groupNames['0']")=="Everyday" and await pg.inner_text("#grid .group-title[data-group='0']")=="Everyday")
        check("group names: typing the name didn't start a tile search", await pg.evaluate("searchQuery")=="")
        await pg.click("#grid .group-title[data-group='0']"); await pg.keyboard.press("Control+a"); await pg.keyboard.type("Nope"); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(150)
        check("group names: Esc keeps the old name", await pg.evaluate("settings.groupNames['0']")=="Everyday")
        await pg.click("#grid .group-title[data-group='2']"); await pg.keyboard.type("Work"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(150)
        await pg.click("#grid .group-title[data-group='1']"); await pg.keyboard.type("Temp"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(150)
        await pg.click("#grid .group-title[data-group='1']"); await pg.keyboard.press("Control+a"); await pg.keyboard.press("Backspace"); await pg.keyboard.press("Enter"); await pg.wait_for_timeout(150)
        check("group names: clearing a name removes it", await pg.evaluate("settings.groupNames")=={"0":"Everyday","2":"Work"}, await pg.evaluate("settings.groupNames"))
        check("group names: kept in backups", await pg.evaluate("mergeSettings(JSON.parse(JSON.stringify(settings))).groupNames")=={"0":"Everyday","2":"Work"})
        # zoomed-out view
        await pg.click("#btn-zoom"); await pg.wait_for_timeout(400)
        z=await pg.evaluate("[document.body.classList.contains('zoomed'), parseFloat(grid.style.zoom), document.querySelectorAll('#grid .group-block').length]")
        check("zoom: the button zooms out to see all groups", z[0] and 0<z[1]<1 and z[2]==3, z)
        check("zoom: tiles can't be clicked while zoomed out", await pg.evaluate("getComputedStyle(document.querySelector('#grid .tile')).pointerEvents")=="none")
        # drag Work (group 2) onto Everyday (group 0): Work becomes the first group, names follow
        a=await pg.locator("#grid .group-block[data-group='2']").bounding_box(); t=await pg.locator("#grid .group-block[data-group='0']").bounding_box()
        await pg.mouse.move(a['x']+a['width']/2,a['y']+a['height']/2); await pg.mouse.down()
        await pg.mouse.move(t['x']+t['width']/2,t['y']+t['height']/2,steps=10); await pg.mouse.up(); await pg.wait_for_timeout(300)
        order=await pg.evaluate("[0,1,2].map(g=>tiles.filter(t=>t.pos&&t.pos.g===g).map(t=>t.id[1]).join(''))")
        check("zoom: dragging a group moves it", order==["222","000","111"], order)
        check("zoom: group names move with their groups", await pg.evaluate("settings.groupNames")=={"0":"Work","1":"Everyday"}, await pg.evaluate("settings.groupNames"))
        check("zoom: tiles keep their places inside the group", await pg.evaluate("JSON.stringify(tiles.find(t=>t.id==='g2t2').pos)")=='{"g":0,"c":0,"r":2}')
        # click a group: back to full size
        await pg.click("#grid .group-block[data-group='1']"); await pg.wait_for_timeout(500)
        check("zoom: clicking a group zooms back in", await pg.evaluate("!document.body.classList.contains('zoomed') && !grid.style.zoom"))
        # Ctrl+scroll out and in
        await pg.mouse.move(400,300); await pg.keyboard.down("Control"); await pg.mouse.wheel(0,120); await pg.wait_for_timeout(300)
        zo=await pg.evaluate("document.body.classList.contains('zoomed')")
        await pg.mouse.wheel(0,-120); await pg.keyboard.up("Control"); await pg.wait_for_timeout(300)
        check("zoom: Ctrl+scroll zooms out and back in", zo and not await pg.evaluate("document.body.classList.contains('zoomed')"))
        await pg.click("#btn-zoom"); await pg.wait_for_timeout(300); await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        check("zoom: Esc zooms back in", not await pg.evaluate("document.body.classList.contains('zoomed')"))
        await pg.click("#btn-zoom"); await pg.wait_for_timeout(300)
        await pg.evaluate("(()=>{searchInput.value='G1';searchInput.dispatchEvent(new Event('input'))})()"); await pg.wait_for_timeout(200)
        check("zoom: searching brings Start back to full size", not await pg.evaluate("document.body.classList.contains('zoomed')") and await pg.evaluate("document.querySelectorAll('#grid .tile').length")==3)
        await pg.evaluate("clearSearch()")
        check("no page errors (groups and zoom)", not errs, str(errs))

        # ---- 1.17: notes
        pg,errs=await fresh(b)
        await pg.click("#btn-add"); await pg.click("#ctx .ctx-item >> text=Add a note"); await pg.wait_for_timeout(300)
        check("note: + menu adds a note and starts editing", await pg.evaluate("document.activeElement.classList.contains('note-input')"))
        await pg.keyboard.type("Buy milk"); await pg.keyboard.press("Enter"); await pg.keyboard.type("Call Sam")
        check("note: typing doesn't start a tile search", await pg.evaluate("searchQuery")=="")
        await pg.wait_for_timeout(800)
        check("note: saved as you type", await pg.evaluate("JSON.parse(localStorage.getItem('metro:tiles')).find(t=>t.type==='note').text")=="Buy milk\nCall Sam")
        # Start redrawn while typing (another tab, a news tile updating): the note stays open with its text and cursor
        await pg.evaluate("renderGrid()"); await pg.wait_for_timeout(100)
        await pg.keyboard.type(" soon")
        await pg.wait_for_timeout(100)
        check("note: survives a redraw mid-typing", await pg.evaluate("document.activeElement.classList.contains('note-input') && document.activeElement.value")=="Buy milk\nCall Sam soon")
        for _ in range(5): await pg.keyboard.press("Backspace")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(200)
        nid=await pg.evaluate("tiles.find(t=>t.type==='note').id")
        check("note: shows the text on the tile", await pg.inner_text(f"#grid [data-id='{nid}'] .note-text")=="Buy milk\nCall Sam")
        check("note: yellow note gets dark text", await pg.evaluate(f"getComputedStyle(document.querySelector(\"#grid [data-id='{nid}']\")).color")=="rgb(29, 29, 29)")
        await pg.click(f"#grid [data-id='{nid}']"); await pg.wait_for_timeout(150)
        await pg.keyboard.press("End"); await pg.keyboard.type("!"); await pg.mouse.click(1300,300); await pg.wait_for_timeout(300)
        ntext=await pg.evaluate(f"tiles.find(t=>t.id==='{nid}').text")
        check("note: click to edit again, click away to save", ntext=="Buy milk\nCall Sam!", repr(ntext))
        typed=await pg.evaluate("(()=>{searchInput.value='milk';searchInput.dispatchEvent(new Event('input'));return [...document.querySelectorAll('#grid .tile')].map(e=>e.classList.contains('note'))})()")
        check("note: search finds notes by their text", typed==[True], typed)
        await pg.evaluate("clearSearch()")
        check("note: kept in backups", await pg.evaluate("sanitizeTiles(JSON.parse(JSON.stringify(tiles))).find(t=>t.type==='note').text")=="Buy milk\nCall Sam!")
        check("sync: explains it needs the installed extension here", "installed in Chrome" in await pg.evaluate("(openSettings(), document.querySelector('#sync-status').textContent)"))
        await pg.evaluate("closeSettings()")
        check("no page errors (notes)", not errs, str(errs))

        # ---- 1.18: links and times in notes
        pg,errs=await fresh(b)
        await pg.evaluate("""(()=>{window.__opened=[];window.openUrl=(u,n)=>__opened.push([u,!!n]);tiles.length=0;
          tiles.push({id:'nl',type:'note',title:'Note',color:'#ffc40d',size:'large',text:'Read https://example.com/a, then www.test.org.\\nMail sam@example.com',pos:{g:0,c:0,r:0}});commit()})()""")
        await pg.wait_for_timeout(300)
        links=await pg.evaluate("[...document.querySelectorAll('#grid [data-id=nl] a.note-link')].map(a=>[a.textContent,a.getAttribute('href')])")
        check("note links: web and email addresses become links", links==[["example.com/a","https://example.com/a"],["www.test.org","https://www.test.org"],["sam@example.com","mailto:sam@example.com"]], links)
        await pg.click("#grid [data-id=nl] a.note-link >> nth=0"); await pg.wait_for_timeout(200)
        check("note links: clicking a link opens it (and doesn't start editing)", await pg.evaluate("__opened")==[["https://example.com/a",False]] and not await pg.evaluate("!!document.querySelector('.note-input')"))
        await pg.click("#grid [data-id=nl] a.note-link >> nth=1", modifiers=["Control"]); await pg.wait_for_timeout(100)
        check("note links: Ctrl+click opens in a new tab", await pg.evaluate("__opened[1]")==["https://www.test.org",True])
        # finding a time while typing
        found=await pg.evaluate("""(()=>{const now=new Date(2026,11,4,16,30);const f=s=>{const r=Notes.find(s,now);return r?[new Date(r.at).toString().slice(0,21),r.allDay]:null};
          return [f('Dentist Friday 3pm'),f('call mom tomorrow at 10:30'),f('Pay rent Dec 15'),f('meeting at 3'),f('money talks')]})()""")
        check("note times: found in the text", found==[["Fri Dec 11 2026 15:00",False],["Sat Dec 05 2026 10:30",False],["Tue Dec 15 2026 00:00",True],["Sat Dec 05 2026 15:00",False],None], found)
        await pg.click("#btn-add"); await pg.click("#ctx .ctx-item >> text=Add a note"); await pg.wait_for_timeout(300)
        await pg.keyboard.type("Lunch with Ana tomorrow at noon"); await pg.wait_for_timeout(500)
        check("note times: offered while typing", "Tomorrow" in await pg.inner_text(".tile.note.editing .note-suggest-btn"))
        await pg.click(".tile.note.editing .note-suggest-btn"); await pg.wait_for_timeout(200)
        w=await pg.evaluate("(()=>{const t=tiles.find(t=>t.type==='note'&&t.text.startsWith('Lunch'));const d=new Date(t.when.at);return [d.getHours(),d.getMinutes(),t.when.allDay,document.activeElement.classList.contains('note-input')]})()")
        check("note times: one click adds it, and typing carries on", w==[12,0,False,True], w)
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(250)
        lid=await pg.evaluate("tiles.find(t=>t.type==='note'&&t.text.startsWith('Lunch')).id")
        strip=await pg.inner_text(f"#grid [data-id='{lid}'] .note-when")
        check("note times: shown on the tile", "Tomorrow" in strip and "12:00" in strip and "in " in strip, strip)
        # the editor's time box
        await pg.click(f"#grid [data-id='{lid}']", button="right"); await pg.click("#ctx .ctx-item >> text=Change the time…"); await pg.wait_for_timeout(200)
        check("editor: time box shows the note's time", (await pg.input_value("#ed-when")).endswith("T12:00") and await pg.evaluate("document.activeElement.id")=="ed-when")
        await pg.fill("#ed-when","2027-01-20T09:30"); await pg.click("#ed-save"); await pg.wait_for_timeout(200)
        check("editor: a new time is saved", await pg.evaluate(f"(()=>{{const d=new Date(tiles.find(t=>t.id==='{lid}').when.at);return [d.getFullYear(),d.getMonth(),d.getDate(),d.getHours(),d.getMinutes()]}})()")==[2027,0,20,9,30])
        await pg.evaluate(f"openEditor({{tile:tiles.find(t=>t.id==='{lid}'),focus:'when'}})"); await pg.check("#ed-when-allday"); await pg.click("#ed-save"); await pg.wait_for_timeout(200)
        ad=await pg.evaluate(f"(()=>{{const w=tiles.find(t=>t.id==='{lid}').when;const d=new Date(w.at);return [w.allDay,d.getHours(),d.getMinutes(),d.getDate()]}})()")
        check("editor: all day keeps the date, without a time", ad==[True,0,0,20], ad)
        # add to calendar
        await pg.evaluate(f"(()=>{{const t=tiles.find(t=>t.id==='{lid}');t.when={{at:new Date(2027,0,20,9,30).getTime(),allDay:false}};commit()}})()")
        await pg.click(f"#grid [data-id='{lid}']", button="right"); await pg.hover("#ctx .ctx-item >> text=Add to calendar"); await pg.wait_for_timeout(350)
        await pg.click("#ctx .ctx-panel[data-level='1'] .ctx-item >> text=Google Calendar"); await pg.wait_for_timeout(100)
        g=await pg.evaluate("__opened[__opened.length-1]")
        check("calendar: Google Calendar link with the title and time", g[0].startswith("https://calendar.google.com/calendar/render?") and "text=Lunch+with+Ana" in g[0] and "dates=" in g[0] and g[1], g)
        ics=await pg.evaluate(f"Notes.ics(tiles.find(t=>t.id==='{lid}'))")
        check("calendar: .ics file for other calendars", "BEGIN:VEVENT" in ics and "SUMMARY:Lunch with Ana tomorrow at noon" in ics and "DTSTART:2027" in ics and "BEGIN:VALARM" in ics, ics[:200])
        # reminders: when the time comes, once, with Snooze and Done
        await pg.evaluate(f"(()=>{{const t=tiles.find(t=>t.id==='{lid}');t.when={{at:Date.now()-60e3,allDay:false}};delete t.reminded;commit();checkNoteTimes()}})()"); await pg.wait_for_timeout(150)
        tst=await pg.inner_text("#toast")
        check("reminder: shown when the time comes", "⏰ Lunch with Ana" in tst and "Snooze 10 min" in tst and "Done" in tst, tst)
        check("reminder: the tile rings", await pg.evaluate(f"document.querySelector(\"#grid [data-id='{lid}']\").classList.contains('when-now')"))
        await pg.click("#toast button >> text=Snooze 10 min"); await pg.wait_for_timeout(150)
        ra=await pg.evaluate(f"(tiles.find(t=>t.id==='{lid}').remindAt-Date.now())/60e3")
        check("reminder: Snooze 10 min", 9 < ra <= 10.1, ra)
        await pg.evaluate("document.querySelector('#toast').classList.remove('show');checkNoteTimes()"); await pg.wait_for_timeout(100)
        check("reminder: not repeated before the snooze ends", not await pg.evaluate("document.querySelector('#toast').classList.contains('show')"))
        await pg.click(f"#grid [data-id='{lid}']", button="right"); await pg.click("#ctx .ctx-item >> text=Mark as done"); await pg.wait_for_timeout(150)
        check("note times: mark as done", await pg.evaluate(f"document.querySelector(\"#grid [data-id='{lid}']\").classList.contains('when-done')"))
        check("note times: kept in backups and sync", await pg.evaluate(f"JSON.stringify(sanitizeTiles(JSON.parse(JSON.stringify(tiles))).find(t=>t.id==='{lid}').done)")=="true")
        await pg.click(f"#grid [data-id='{lid}']", button="right"); await pg.click("#ctx .ctx-item >> text=Remove the time"); await pg.wait_for_timeout(150)
        check("note times: remove the time", await pg.evaluate(f"!tiles.find(t=>t.id==='{lid}').when && !document.querySelector(\"#grid [data-id='{lid}'] .note-when\")"))
        check("no page errors (note links and times)", not errs, str(errs))

        # ---- 1.19: importing calendar events (.ics), repeats, and the "Coming up" widget
        import datetime as _dt
        def ics_file():
            today=_dt.date.today()
            d=lambda n: (today+_dt.timedelta(days=n))
            past=(today-_dt.timedelta(days=40)).strftime('%Y%m%d')
            return "\r\n".join(["BEGIN:VCALENDAR","VERSION:2.0","X-WR-CALNAME:Family",
              "BEGIN:VEVENT","UID:dentist-1",f"DTSTART;TZID=America/New_York:{d(3).strftime('%Y%m%d')}T150000","SUMMARY:Dentist\\, checkup","LOCATION:12 Main St","DESCRIPTION:Bring the card.\\nhttps://smiles.example.com/x","END:VEVENT",
              "BEGIN:VEVENT","UID:bday-1",f"DTSTART;VALUE=DATE:{d(9).strftime('%Y%m%d')}","SUMMARY:Mom's birthday","RRULE:FREQ=YEARLY","END:VEVENT",
              "BEGIN:VEVENT","UID:standup-1",f"DTSTART;TZID=America/Los_Angeles:{(today-_dt.timedelta(days=14)).strftime('%Y%m%d')}T090000","SUMMARY:Team standup","RRULE:FREQ=WEEKLY","END:VEVENT",
              "BEGIN:VEVENT","UID:old-1",f"DTSTART:{past}T100000Z","SUMMARY:Old meeting","END:VEVENT",
              "BEGIN:VEVENT","UID:cancel-1",f"DTSTART:{d(5).strftime('%Y%m%d')}T100000Z","SUMMARY:Cancelled","STATUS:CANCELLED","END:VEVENT",
              "BEGIN:VTODO","UID:todo-1",f"DUE;VALUE=DATE:{d(12).strftime('%Y%m%d')}","SUMMARY:Renew registration","END:VTODO",
              "END:VCALENDAR"]).encode()
        pgc=await b.new_page(viewport={"width":1440,"height":860}, timezone_id="America/Los_Angeles"); errsc=[]
        pgc.on("pageerror", lambda e: errsc.append(str(e)))
        await pgc.add_init_script(INIT); await pgc.route("**/*", route)
        await pgc.goto(URL); await pgc.wait_for_timeout(1200)
        check("Coming up: hidden while no note has a time", await pgc.evaluate("document.querySelector('#upcoming-widget').hidden"))
        await pgc.click("#btn-add"); await pgc.click("#ctx .ctx-item >> text=Import calendar events")
        await pgc.set_input_files("#cal-file", files=[{"name":"family.ics","mimeType":"text/calendar","buffer":ics_file()}]); await pgc.wait_for_timeout(400)
        rows=await pgc.evaluate("[...document.querySelectorAll('#cal-list .cal-item-title')].map(e=>e.textContent)")
        order=await pgc.evaluate("(()=>{const ts=cal.items.filter(it=>it.picked).map(it=>it.next);return ts.every((t,i)=>!i||ts[i-1]<=t)})()")
        check("calendar import: upcoming events listed by time (past and cancelled left out)", sorted(rows)==sorted(["Team standup ↻","Dentist, checkup","Mom's birthday ↻","Renew registration"]) and order, rows)
        await pgc.click("#cal-upcoming"); await pgc.wait_for_timeout(100)
        check("calendar import: past events too, when asked", await pgc.evaluate("document.querySelectorAll('#cal-list .cal-item').length")==5)
        await pgc.click("#cal-upcoming"); await pgc.wait_for_timeout(100)
        check("calendar import: folder named after the calendar", await pgc.input_value("#cal-folder-name")=="Family")
        await pgc.click("#cal-add"); await pgc.wait_for_timeout(400)
        fam=await pgc.evaluate("(()=>{const f=tiles.find(t=>t.title==='Family'&&t.type==='folder');return f&&f.children.map(c=>[c.text.split('\\n')[0],!!c.when,!!c.repeat,c.icsUid])})()")
        check("calendar import: notes with times in the folder", fam is not None and len(fam)==4 and all(x[1] for x in fam), fam)
        dent=await pgc.evaluate("(()=>{const n=everyTile().map(x=>x.tile).find(t=>t.icsUid==='dentist-1');const d=new Date(n.when.at);return [d.getHours(),d.getMinutes(),n.text]})()")
        check("calendar import: time zones (3 PM New York = 12 PM here), place and links kept", dent[0]==12 and dent[1]==0 and "[place: 12 Main St]" in dent[2] and "https://smiles.example.com/x" in dent[2], dent)
        sd=await pgc.evaluate("(()=>{const n=everyTile().map(x=>x.tile).find(t=>t.icsUid==='standup-1');return [n.when.at>=Date.now()-3600e3, new Date(n.when.at).getHours(), n.repeat.freq]})()")
        check("calendar import: a weekly repeat starts at its next time", sd==[True,9,"weekly"], sd)
        # importing the same file again updates instead of duplicating
        await pgc.click("#btn-add"); await pgc.click("#ctx .ctx-item >> text=Import calendar events")
        await pgc.set_input_files("#cal-file", files=[{"name":"family.ics","mimeType":"text/calendar","buffer":ics_file()}]); await pgc.wait_for_timeout(300)
        check("calendar import: marks events you already have", await pgc.evaluate("document.querySelectorAll('#cal-list .cal-item-tag').length")==4)
        await pgc.click("#cal-add"); await pgc.wait_for_timeout(300)
        check("calendar import: same file again updates the notes", "updated 4" in await pgc.inner_text("#toast") and await pgc.evaluate("everyTile().filter(x=>x.tile.icsUid).length")==4)
        await pgc.click("#btn-add"); await pgc.click("#ctx .ctx-item >> text=Import calendar events")
        await pgc.set_input_files("#cal-file", files=[{"name":"nothing.ics","mimeType":"text/calendar","buffer":b"BEGIN:VCALENDAR\r\nEND:VCALENDAR"}]); await pgc.wait_for_timeout(300)
        check("calendar import: a file without events says so", "no calendar events" in await pgc.inner_text("#toast"))
        # Coming up
        await pgc.wait_for_timeout(200)
        up=await pgc.evaluate("[...document.querySelectorAll('#upcoming-list .up-title')].map(e=>e.textContent)")
        upo=await pgc.evaluate("(()=>{const ts=upcomingNotes().slice(0,3).map(t=>t.when.at);return ts.every((t,i)=>!i||ts[i-1]<=t)})()")
        check("Coming up: the next 3, in order", not await pgc.evaluate("document.querySelector('#upcoming-widget').hidden") and len(up)==3 and "Dentist, checkup" in up and upo, up)
        await pgc.evaluate("openSettings()"); await pgc.click("#set-upcoming-count button[data-value='5']"); await pgc.evaluate("closeSettings()"); await pgc.wait_for_timeout(200)
        check("Coming up: show 5", await pgc.evaluate("document.querySelectorAll('#upcoming-list .up-item').length")==4 and "more" not in await pgc.inner_text("#upcoming-sub"))
        await pgc.click("#upcoming-list .up-item >> nth=1"); await pgc.wait_for_timeout(700)
        check("Coming up: selecting one opens its folder and points to the note", await pgc.evaluate("!!openFolderId && !!document.querySelector('#folder-grid .tile.blink')"))
        await pgc.keyboard.press("Escape"); await pgc.wait_for_timeout(300)
        # repeats move on
        rolled=await pgc.evaluate("""(()=>{const n=everyTile().map(x=>x.tile).find(t=>t.icsUid==='standup-1');const before=n.when.at;n.when.at=before-7*864e5;n.repeat.from=n.when.at-7*864e5;rollNotes();return (n.when.at-Date.now())/864e5})()""")
        check("repeats: a passed repeating note moves on to its next time", -0.05 < rolled <= 7.01, rolled)
        nx=await pgc.evaluate("""(()=>{const n=everyTile().map(x=>x.tile).find(t=>t.icsUid==='standup-1');const a=n.when.at;n.done=true;Notes.roll(n);return [Math.round((n.when.at-a)/864e5), !!n.done]})()""")
        check("repeats: marking it done moves it to the next time", nx==[7,False], nx)
        await pgc.evaluate("(()=>{const f=tiles.find(t=>t.title==='Family');openEditor({tile:f.children[0],focus:'when'})})()")
        await pgc.select_option("#ed-repeat","monthly"); await pgc.click("#ed-save"); await pgc.wait_for_timeout(200)
        check("editor: Repeat every month", await pgc.evaluate("tiles.find(t=>t.title==='Family').children[0].repeat.freq")=="monthly")
        check("no page errors (calendar import, Coming up)", not errsc, str(errsc))

        # ---- 1.17: Persian
        pgf=await b.new_page(viewport={"width":1366,"height":768}, timezone_id="America/Los_Angeles"); errsf=[]
        pgf.on("pageerror", lambda e: errsf.append(str(e)))
        await pgf.add_init_script(INIT+";if(!localStorage.getItem('metro:settings'))localStorage.setItem('metro:settings',JSON.stringify({lang:'fa'}))"); await pgf.route("**/*", route)
        await pgf.goto(URL); await pgf.wait_for_timeout(1300)
        check("Persian: page is right to left", await pgf.evaluate("[document.documentElement.lang, document.documentElement.dir]")==["fa","rtl"])
        check("Persian: heading and search box", await pgf.inner_text("#start-title")=="شروع" and "جستجوی" in await pgf.get_attribute("#search","placeholder"))
        check("Persian: tile names stay as they are", "Wikipedia" in await pgf.evaluate("document.querySelector(\"#grid [title^='Wikipedia']\").textContent"))
        check("Persian: the built-in Games folder is shown in Persian", "بازی‌ها" in await pgf.evaluate("[...document.querySelectorAll('#grid .tile.folder .label-text')].map(e=>e.textContent).join()"))
        fdate=await pgf.inner_text("#date")
        check("Persian: the date uses the Persian calendar and digits", any(ch in fdate for ch in "۰۱۲۳۴۵۶۷۸۹"), fdate)
        check("Persian: the tile grid keeps its layout", await pgf.evaluate("getComputedStyle(document.querySelector('#grid-scroller')).direction")=="ltr")
        await pgf.click("#grid [title^='Wikipedia']", button="right"); await pgf.wait_for_timeout(150)
        items=await pgf.evaluate("[...document.querySelectorAll('#ctx .ctx-panel[data-level=\"0\"] .ctx-item')].map(e=>e.textContent)")
        check("Persian: right-click menu", items[0]=="باز کردن در زبانه جدید" and items[-1]=="حذف", items)
        await pgf.click("#ctx .ctx-item >> text=حذف"); await pgf.wait_for_timeout(300)
        check("Persian: messages with names (Deleted “X”)", "«Wikipedia» حذف شد" in await pgf.inner_text("#toast"), await pgf.inner_text("#toast"))
        await pgf.evaluate("openSettings()"); await pgf.wait_for_timeout(300)
        check("Persian: Personalize", "شخصی‌سازی" in await pgf.inner_text('#settings .set-head'))
        await pgf.select_option("#set-lang","en")
        try: await pgf.wait_for_function("document.documentElement.dir==='ltr' && document.querySelector('#start-title').textContent==='Start'", timeout=8000)
        except Exception:
            # on a file:// page the reload can beat localStorage's write (the extension uses chrome.storage); try once more
            await pgf.evaluate("openSettings()"); await pgf.wait_for_timeout(300)
            await pgf.select_option("#set-lang","en")
            try: await pgf.wait_for_function("document.documentElement.dir==='ltr'", timeout=8000)
            except Exception: pass
        got=await pgf.evaluate("[document.documentElement.dir, document.querySelector('#start-title').textContent, localStorage.getItem('metro:settings').slice(0,60)]")
        check("language: switching to English reloads in English", got[:2]==["ltr","Start"], got)
        check("no page errors (Persian)", not errsf, str(errsf))

        # ---- 1.14: more clocks and weather places, scroll to switch
        pg2=await b.new_page(viewport={"width":1440,"height":860}, timezone_id="America/Los_Angeles"); errs2=[]
        pg2.on("pageerror", lambda e: errs2.append(str(e)))
        await pg2.add_init_script(INIT); await pg2.route("**/*", route)
        await pg2.goto(URL); await pg2.wait_for_timeout(1200)
        check("clocks: default extra clocks", await pg2.evaluate("settings.clocks.map(c=>c.name)")==["Los Angeles","New York","UTC","New Delhi"])
        check("clocks: your own time zone isn't repeated", await pg2.evaluate("clockList().map(c=>c.name||'local')")==["local","New York","UTC","New Delhi"])
        check("clocks: dots show 4", await pg2.evaluate("document.querySelectorAll('#clock-dots .cycle-dot').length")==4)
        BAR="(()=>{const r=document.querySelector('#info-bar').getBoundingClientRect();const c=document.querySelector('#clock-widget').getBoundingClientRect();return [Math.round(r.height),Math.round(r.top),Math.round(c.height)]})()"
        bar0=await pg2.evaluate(BAR)
        check("clocks: your own time has no city tag", await pg2.evaluate("document.querySelector('#clock-tag').hidden"))
        await pg2.hover("#clock-widget"); await pg2.mouse.wheel(0,100); await pg2.wait_for_timeout(400)
        d1=await pg2.text_content("#clock-tag")
        check("clocks: scroll down shows New York, 3 hours ahead", d1.replace("\n"," ").startswith("New York") and "+3 h" in d1, d1)
        bar1=await pg2.evaluate(BAR)
        check("clocks: the bottom bar keeps its size and place", bar1==bar0, (bar0,bar1))
        dl=await pg2.inner_text("#date")
        check("clocks: the date line is just the date", not any(x in dl for x in ["New York","("]), dl)
        for _ in range(2): await pg2.mouse.wheel(0,100); await pg2.wait_for_timeout(300)
        d3=(await pg2.text_content("#clock-tag")).replace("\n"," "); t3=await pg2.inner_text("#time")
        ist=await pg2.evaluate("new Intl.DateTimeFormat(undefined,{hour:'numeric',minute:'2-digit',hourCycle:'h12',timeZone:'Asia/Kolkata'}).formatToParts(new Date()).filter(p=>p.type!=='dayPeriod').map(p=>p.value).join('').trim()")
        diff=await pg2.evaluate("tzDiff('Asia/Kolkata',new Date())")
        check("clocks: India shows IST, how far ahead, and its own time", d3.startswith("New Delhi") and "IST" in d3 and "½ h" in diff and diff in d3 and t3.replace("\n","").startswith(ist), (d3,diff,t3,ist))
        utc=await pg2.evaluate("(()=>{clockIndex=2;tickClock(true);const t=document.querySelector('#clock-tag').textContent;clockIndex=3;tickClock(true);return t})()")
        check("clocks: UTC needs no second label", utc.count("UTC")==1, utc)
        await pg2.mouse.wheel(0,100); await pg2.wait_for_timeout(300)
        check("clocks: wraps back to your time", not await pg2.evaluate("clockWidget.classList.contains('remote')"))
        await pg2.mouse.wheel(0,-100); await pg2.wait_for_timeout(300)
        check("clocks: scroll up goes back", (await pg2.text_content("#clock-tag")).startswith("New Delhi"))
        # trackpad: tiny deltas add up, and one gesture doesn't skip several clocks
        await pg2.evaluate("clockIndex=0;tickClock(true)")
        for _ in range(12): await pg2.mouse.wheel(0,8)
        await pg2.wait_for_timeout(100)
        check("clocks: a trackpad flick moves one step", await pg2.evaluate("clockIndex")==1, await pg2.evaluate("clockIndex"))
        await pg2.focus("#clock-widget"); await pg2.keyboard.press("ArrowRight"); await pg2.wait_for_timeout(100)
        check("clocks: arrow keys switch too", await pg2.evaluate("clockIndex")==2)
        check("clocks: page didn't scroll sideways", await pg2.evaluate("document.querySelector('#grid-scroller').scrollLeft")==0)
        # settings: remove a clock, add it back from the quick-add buttons
        await pg2.evaluate("openSettings()"); await pg2.wait_for_timeout(300)
        await pg2.click("#set-clock-list li >> nth=2 >> button[title=Remove]"); await pg2.wait_for_timeout(100)
        check("settings: clock removed", await pg2.evaluate("settings.clocks.map(c=>c.name)")==["Los Angeles","New York","New Delhi"])
        await pg2.click("#set-clock-presets .chip >> text=+ UTC"); await pg2.wait_for_timeout(100)
        check("settings: quick-add puts it back", await pg2.evaluate("settings.clocks.map(c=>c.name)")==["Los Angeles","New York","New Delhi","UTC"])
        await pg2.click("#set-clock-list li >> nth=3 >> button[title='Move up']"); await pg2.wait_for_timeout(100)
        check("settings: move up", await pg2.evaluate("settings.clocks.map(c=>c.name)")==["Los Angeles","New York","UTC","New Delhi"])
        await pg2.evaluate("closeSettings()")
        # weather places
        await pg2.evaluate("updateSetting(s=>{s.places=[{name:'Tehran',lat:35.7,lon:51.4},{name:'London',lat:51.5,lon:-0.12}]},{weather:true})"); await pg2.wait_for_timeout(400)
        check("weather: dots show 3", await pg2.evaluate("document.querySelectorAll('#weather-dots .cycle-dot').length")==3)
        await pg2.hover("#weather-widget"); await pg2.mouse.wheel(0,100); await pg2.wait_for_timeout(400)
        check("weather: scroll shows the next place", await pg2.inner_text("#w-place")=="Tehran")
        await pg2.mouse.wheel(0,100); await pg2.wait_for_timeout(400)
        check("weather: and the next", await pg2.inner_text("#w-place")=="London")
        await pg2.mouse.wheel(0,100); await pg2.wait_for_timeout(400)
        check("weather: back to your location", await pg2.inner_text("#w-place")=="Carlsbad")
        cache=await pg2.evaluate("Store.get('weatherCache',null).then(c=>Object.keys(c.entries||{}).length)")
        check("weather: each place cached separately", cache==3, cache)
        check("settings: bad clocks from a backup are dropped", await pg2.evaluate("mergeSettings({clocks:[{tz:'Not/AZone',name:'x'},{tz:'Europe/Paris',name:'Paris'}]}).clocks.map(c=>c.name)")==["Paris"])
        check("no page errors (clocks and weather)", not errs2, str(errs2))

        # ---- 1.20: trash while dragging
        pg3, errs3 = await fresh(b)
        check("trash: hidden until a drag starts", not await pg3.evaluate("document.querySelector('#trash').classList.contains('show')"))
        n0=await pg3.evaluate("tiles.length")
        box=await pg3.locator("#grid [title^='Wikipedia']").bounding_box()
        await pg3.mouse.move(box['x']+20,box['y']+20); await pg3.mouse.down()
        await pg3.mouse.move(box['x']+40,box['y']+40,steps=4); await pg3.wait_for_timeout(250)
        check("trash: shows while dragging", await pg3.evaluate("document.querySelector('#trash').classList.contains('show')"))
        tb=await pg3.locator("#trash").bounding_box()
        await pg3.mouse.move(tb['x']+tb['width']/2,tb['y']+tb['height']/2,steps=8); await pg3.wait_for_timeout(250)
        check("trash: turns red with the tile's name", await pg3.evaluate("document.querySelector('#trash').classList.contains('hot')") and 'Wikipedia' in await pg3.text_content("#trash-label"), await pg3.text_content("#trash-label"))
        await pg3.mouse.up(); await pg3.wait_for_timeout(350)
        check("trash: dropping deletes the tile", await pg3.evaluate("tiles.length")==n0-1 and not await pg3.evaluate("everyTile().some(x=>x.tile.title==='Wikipedia')"))
        check("trash: hides again after the drop", not await pg3.evaluate("document.querySelector('#trash').classList.contains('show')"))
        await pg3.click("#toast button >> text=Undo"); await pg3.wait_for_timeout(250)
        check("trash: Undo brings it back", await pg3.evaluate("everyTile().some(x=>x.tile.title==='Wikipedia')"))
        check("menu: shorter calendar item", await pg3.evaluate("(()=>{addMenu(100,100,null);const r=[...document.querySelectorAll('#ctx .ctx-item')].map(e=>e.textContent);hideMenu();return r.includes('Import calendar events')})()"))

        # ---- 1.20: alarms
        await pg3.evaluate("tiles.push({id:'al1',type:'note',title:'Note',text:'Dentist',color:'#fff',size:'medium',when:{at:Date.now()+3*3600e3,allDay:false}});commit()"); await pg3.wait_for_timeout(200)
        await pg3.evaluate("openEditor({tile:findTile('al1').tile})"); await pg3.wait_for_timeout(250)
        check("alarm: editor has the Alarm field (None for an old note)", await pg3.evaluate("document.querySelector('#ed-alarm').value")=="")
        await pg3.evaluate("alarmsOn=false")
        await pg3.select_option("#ed-alarm","10"); await pg3.wait_for_timeout(100)
        check("alarm: picking one asks Chrome for alarms and notifications", await pg3.evaluate("__perm.some(p=>p.permissions&&p.permissions.includes('alarms')&&p.permissions.includes('notifications'))"))
        await pg3.click("#ed-save"); await pg3.wait_for_timeout(250)
        check("alarm: saved with the note", await pg3.evaluate("findTile('al1').tile.alarm")==10)
        await pg3.click("#grid .tile[data-id='al1']", button="right"); await pg3.wait_for_timeout(150)
        await pg3.hover("#ctx .ctx-item >> text=Alarm"); await pg3.wait_for_timeout(400)
        on=await pg3.evaluate("[...document.querySelectorAll('#ctx .ctx-item.on')].map(e=>e.textContent)")
        check("alarm: menu shows the current choice", on==["10 minutes before"], on)
        await pg3.click("#ctx .ctx-item >> text=1 day before"); await pg3.wait_for_timeout(150)
        check("alarm: menu changes it", await pg3.evaluate("findTile('al1').tile.alarm")==1440)
        # without Chrome's notifications the page rings it itself, at the alarm's time
        await pg3.evaluate("alarmsOn=false; const t=findTile('al1').tile; t.alarm=5; t.when.at=Date.now()+4*60e3; commit(); checkNoteTimes()"); await pg3.wait_for_timeout(200)
        check("alarm: rings on the page when Chrome can't", 'Dentist' in await pg3.text_content("#toast"), await pg3.text_content("#toast"))
        await pg3.evaluate("tiles.push({id:'al2',type:'note',title:'Note',text:'Quiet',color:'#fff',size:'medium',alarm:5,when:{at:Date.now()+4*60e3,allDay:false}});alarmsOn=true;document.querySelector('#toast').textContent='';checkNoteTimes()")
        check("alarm: no double ring on the page when Chrome rings it", 'Quiet' not in await pg3.text_content("#toast"))
        check("alarm: all-day notes ring at 9 AM", await pg3.evaluate("(()=>{const d=new Date(2027,0,5).getTime();return alarmDue({alarm:60,when:{at:d,allDay:true}})===d+8*3600e3})()"))
        leads=await pg3.evaluate(r"""Notes.parseIcs('BEGIN:VCALENDAR\nBEGIN:VEVENT\nUID:x\nSUMMARY:Dentist\nDESCRIPTION:Bring card\nDTSTART:20270110T170000Z\nBEGIN:VALARM\nACTION:DISPLAY\nDESCRIPTION:Reminder\nTRIGGER:-PT15M\nEND:VALARM\nEND:VEVENT\nBEGIN:VEVENT\nUID:y\nSUMMARY:Trip\nDTSTART;VALUE=DATE:20270112\nBEGIN:VALARM\nTRIGGER:-PT15H\nEND:VALARM\nEND:VEVENT\nBEGIN:VEVENT\nUID:z\nSUMMARY:Plain\nDTSTART:20270110T170000Z\nEND:VEVENT\nEND:VCALENDAR').items.map(i=>[i.alarm,i.text])""")
        check("alarm: calendar files bring their alarms", [l[0] for l in leads]==[15,1440,None], leads)
        check("alarm: an alarm's text isn't mixed into the event", leads[0][1]=="Dentist\nBring card", leads[0][1])
        await pg3.evaluate("document.querySelectorAll('#toast button').forEach(b=>b.remove())")
        await pg3.click("#grid .tile[data-id='al1']", button="right"); await pg3.wait_for_timeout(150)
        await pg3.click("#ctx .ctx-item >> text=Remove the time"); await pg3.wait_for_timeout(150)
        check("alarm: Remove the time removes the alarm too", await pg3.evaluate("(()=>{const t=findTile('al1').tile;return !t.when && t.alarm==null})()"))

        # ---- 1.20: past events
        await pg3.evaluate("""(()=>{const now=Date.now();tiles=tiles.filter(t=>t.type!=='note');
          tiles.push({id:'p1',type:'note',title:'Note',text:'Done meeting',color:'#fff',size:'medium',done:true,when:{at:now-3600e3,allDay:false}});
          tiles.push({id:'p2',type:'note',title:'Note',text:'My overdue to-do',color:'#fff',size:'medium',when:{at:now-3*864e5,allDay:false}});
          tiles.push({id:'p3',type:'note',title:'Note',text:'Imported old',color:'#fff',size:'medium',icsUid:'u3',when:{at:now-2*864e5,allDay:false}});
          tiles.push({id:'p4',type:'note',title:'Note',text:'Weekly',color:'#fff',size:'medium',done:true,repeat:{freq:'weekly',interval:1,from:now-864e5},when:{at:now-864e5,allDay:false}});
          tiles.push({id:'p5',type:'note',title:'Note',text:'Imported yesterday-ish',color:'#fff',size:'medium',icsUid:'u5',when:{at:now-3*3600e3,allDay:false}});
          tiles.push({id:'p6',type:'note',title:'Note',text:'Done early',color:'#fff',size:'medium',done:true,when:{at:now+3600e3,allDay:false}});
          tiles.push({id:'p7',type:'note',title:'Note',text:'No time',color:'#fff',size:'medium',done:true});commit()})()""")
        await pg3.evaluate("tidyPastEvents()"); await pg3.wait_for_timeout(200)
        inside=await pg3.evaluate("(tiles.find(t=>t.pastEvents)||{children:[]}).children.map(t=>t.id).sort()")
        check("past events: done and old imported events move to Past events", inside==["p1","p3"], inside)
        check("past events: the folder is called Past events", await pg3.evaluate("tiles.find(t=>t.pastEvents).title")=="Past events")
        check("past events: toast with Undo", "Moved 2 past events" in await pg3.text_content("#toast"), await pg3.text_content("#toast"))
        await pg3.click("#toast button >> text=Undo"); await pg3.wait_for_timeout(200)
        check("past events: Undo puts them back", await pg3.evaluate("['p1','p3'].every(id=>tiles.some(t=>t.id===id))"))
        await pg3.evaluate("tidyPastEvents()"); await pg3.wait_for_timeout(100)
        check("past events: after Undo they stay put", await pg3.evaluate("['p1','p3'].every(id=>tiles.some(t=>t.id===id))"))
        await pg3.evaluate("tiles.push({id:'p8',type:'note',title:'Note',text:'Gone',color:'#fff',size:'medium',done:true,when:{at:Date.now()-60e3,allDay:false}});updateSetting(s=>{s.pastEvents='delete'});commit();tidyPastEvents()"); await pg3.wait_for_timeout(150)
        check("past events: Delete mode deletes", not await pg3.evaluate("!!findTile('p8')"))
        await pg3.evaluate("tiles.push({id:'p9',type:'note',title:'Note',text:'Kept',color:'#fff',size:'medium',done:true,when:{at:Date.now()-60e3,allDay:false}});updateSetting(s=>{s.pastEvents='keep'});commit();tidyPastEvents()")
        check("past events: Keep mode keeps", await pg3.evaluate("!!findTile('p9') && !findTile('p9').parent"))
        await pg3.evaluate("openSettings()"); await pg3.wait_for_timeout(250)
        check("past events: setting in Personalize", await pg3.evaluate("document.querySelector('#set-past [data-value=keep]').getAttribute('aria-pressed')==='true'"))
        await pg3.click("#set-past button >> text=Move to Past events"); await pg3.wait_for_timeout(150)
        check("past events: setting changes", await pg3.evaluate("settings.pastEvents")=="move")
        await pg3.evaluate("closeSettings()")
        kept=await pg3.evaluate("sanitizeTiles([{id:'k',type:'note',text:'x',when:{at:5e12,allDay:false},alarm:15,alarmSnooze:5e12,alarmFired:4e12,pastMoved:true},{id:'f',type:'folder',title:'Past events',pastEvents:true,children:[]},{id:'bad',type:'note',text:'y',when:{at:5e12},alarm:7}])")
        check("saved alarms and Past events survive loading", kept[0].get('alarm')==15 and kept[0].get('alarmSnooze')==5e12 and kept[0].get('pastMoved') and kept[1].get('pastEvents') and 'alarm' not in kept[2], kept)
        check("no page errors (1.20)", not errs3, str(errs3))

        # ---- 1.22: open all, Markdown notes, date and place tags, expanded notes, recently closed, keyboard
        STUB22="""window.__opened=[];window.__windows=[];window.__restored=[];
          chrome.tabs={create:async o=>{__opened.push(o.url)},remove:async()=>{}};
          chrome.windows={create:async o=>{__windows.push(o.url)}};
          chrome.sessions={getRecentlyClosed:async()=>[{tab:{sessionId:'s1',url:'https://closed.example.com/a',title:'Closed page'}},{tab:{sessionId:'s0',url:'chrome://newtab/',title:'New Tab'}},{window:{sessionId:'s2',tabs:[{},{},{}]}},{tab:{sessionId:'s3',url:'https://other.example.org/',title:'Other'}}],restore:async id=>{__restored.push(id)},onChanged:{addListener(){}}};"""
        pm=await b.new_page(viewport={"width":1440,"height":860}); errsm=[]
        pm.on("pageerror", lambda e: errsm.append(str(e)))
        await pm.add_init_script(INIT+STUB22); await pm.route("**/*", route); await pm.goto(URL); await pm.wait_for_timeout(1200)
        # open all
        await pm.evaluate("""tiles.push({id:'oa',type:'folder',title:'Work',color:'#2d89ef',size:'medium',children:[
          {id:'oa1',type:'link',title:'A',url:'https://a.example/',color:'#111',size:'medium',icon:{mode:'favicon'}},
          {id:'oa2',type:'link',title:'B',url:'https://b.example/',color:'#111',size:'medium',icon:{mode:'favicon'}},
          {id:'oa3',type:'note',title:'Note',text:'x',color:'#111',size:'medium'},
          {id:'oas',type:'folder',title:'Sub',color:'#111',size:'medium',children:[{id:'oa4',type:'link',title:'C',url:'https://c.example/',color:'#111',size:'medium',icon:{mode:'favicon'}},{id:'oa5',type:'link',title:'A again',url:'https://a.example/',color:'#111',size:'medium',icon:{mode:'favicon'}}]}]});commit()""")
        await pm.wait_for_timeout(200)
        await pm.click("#grid .tile[data-id='oa']", button="right"); await pm.wait_for_timeout(150)
        items=await pm.evaluate("[...document.querySelectorAll('#ctx .ctx-item')].map(e=>e.textContent)")
        check("open all: in the folder's menu with a count (subfolders in, repeats out)", "Open all (3)" in items and "Open all in a new window" in items, items)
        await pm.click("#ctx .ctx-item >> text=Open all (3)"); await pm.wait_for_timeout(200)
        check("open all: opens each site as a tab", await pm.evaluate("__opened")==["https://a.example/","https://b.example/","https://c.example/"], await pm.evaluate("__opened"))
        await pm.click("#grid .tile[data-id='oa']", button="right"); await pm.click("#ctx .ctx-item >> text=Open all in a new window"); await pm.wait_for_timeout(200)
        check("open all: or in a new window", await pm.evaluate("__windows")==[["https://a.example/","https://b.example/","https://c.example/"]])
        await pm.evaluate("const f=findTile('oa').tile;for(let i=0;i<25;i++)f.children.push({id:'m'+i,type:'link',title:'M'+i,url:'https://m'+i+'.example/',color:'#111',size:'medium',icon:{mode:'favicon'}});commit();__opened.length=0;openAll(findTile('oa').tile,false)")
        await pm.wait_for_timeout(150)
        check("open all: asks first when it's a lot of tabs", await pm.evaluate("__opened.length")==0 and "Open 28 tabs?" in await pm.text_content("#toast"), await pm.text_content("#toast"))
        await pm.click("#toast button >> text=Open them"); await pm.wait_for_timeout(200)
        check("open all: and opens them when you say so", await pm.evaluate("__opened.length")==28)
        # Markdown
        await pm.evaluate(r"""tiles.push({id:'md',type:'note',title:'Note',color:'#e3a21a',size:'large',text:'# Groceries\n- [ ] **Milk** and *eggs*\n- [x] Bread\n- [ ] Pick up [date: 2020-01-01 10:00] at [place: Costco, Tustin]\n> bags\n---\n1. one\n[site](https://example.com) [bad](javascript:alert(1)) <img src=x onerror=alert(1)> `code` ~~old~~\nlater [date: 2099-06-01]'});commit()""")
        await pm.wait_for_timeout(250)
        T="#grid .tile[data-id='md']"
        check("markdown: heading", await pm.text_content(T+" .md-h1")=="Groceries")
        check("markdown: bold and italic", await pm.text_content(T+" strong")=="Milk" and await pm.text_content(T+" em")=="eggs")
        check("markdown: checklist with progress", await pm.evaluate(f"document.querySelectorAll(\"{T} .md-check\").length")==3 and await pm.text_content(T+" .note-progress")=="1 of 3 done")
        check("markdown: quote, line, numbered list, code, struck out", await pm.evaluate(f"['.md-quote','.md-hr','ol.md-list','.md-code','s'].every(q=>document.querySelector(\"{T} \"+q))"))
        check("markdown: links made safe (only web links)", await pm.evaluate(f"[...document.querySelectorAll(\"{T} a.note-link:not(.md-chip)\")].map(a=>a.getAttribute('href'))")==["https://example.com"])
        check("markdown: HTML stays text", await pm.evaluate(f"!document.querySelector(\"{T} img\") && document.querySelector(\"{T}\").textContent.includes('<img src=x')"))
        place=await pm.evaluate(f"document.querySelector(\"{T} .md-place\").getAttribute('href')")
        check("place: a chip linking to the map", place=="https://www.google.com/maps/search/?api=1&query=Costco%2C%20Tustin", place)
        check("date: overdue chip is red, a later one isn't", await pm.evaluate(f"(()=>{{const d=[...document.querySelectorAll(\"{T} .md-date\")];return d[0].classList.contains('overdue')&&!d[1].classList.contains('overdue')}})()"))
        await pm.click(T+" .md-check >> nth=0"); await pm.wait_for_timeout(200)
        check("checklist: tick it right on the tile", await pm.evaluate("findTile('md').tile.text.split('\\n')[1]")=="- [x] **Milk** and *eggs*" and await pm.text_content(T+" .note-progress")=="2 of 3 done")
        check("checklist: ticking doesn't open the note for typing", not await pm.evaluate(f"document.querySelector(\"{T}\").classList.contains('editing')"))
        await pm.evaluate("window.__popups=[];window.open=(u,t)=>{__popups.push([u,t])}")
        await pm.click(T+" .md-place"); await pm.wait_for_timeout(150)
        pop=await pm.evaluate("__popups.filter(p=>p[0])")
        check("place: opens the map in a new tab", len(pop)==1 and pop[0][0].startswith("https://www.google.com/maps/search/") and pop[0][1]=="_blank", pop)
        # calendar exports carry the place and plain text
        g=await pm.evaluate("(()=>{const t=findTile('md').tile;t.when={at:Date.now()+864e5,allDay:false};return Notes.googleUrl(t)})()")
        check("add to calendar: place goes as the location, text without Markdown", "location=Costco%2C+Tustin" in g and "details=Groceries" in g and "**" not in g.replace('%2A','*'), g[:300])
        check("first line without Markdown (names, notifications)", await pm.evaluate("Notes.firstLine(findTile('md').tile)")=="Groceries")
        # new notes, typing, Ctrl+B, freezing relative dates
        await pm.evaluate("addNote(null)"); await pm.wait_for_timeout(300)
        check("new notes start wide", await pm.evaluate("tiles[tiles.length-1].size")=="wide")
        nid=await pm.evaluate("tiles[tiles.length-1].id")
        await pm.keyboard.type("Buy "); await pm.keyboard.press("Control+b"); await pm.keyboard.type("milk"); await pm.keyboard.press("End"); await pm.keyboard.type(" [date: tomorrow 9am]")
        await pm.wait_for_timeout(300)
        check("typing: no time suggestion for a [date: …] tag", not await pm.evaluate(f"document.querySelector('.tile[data-id=\"{nid}\"]').classList.contains('suggesting')"))
        await pm.evaluate("document.activeElement.blur()"); await pm.wait_for_timeout(300)
        txt=await pm.evaluate(f"findTile('{nid}').tile.text")
        import datetime as _d
        tm=(_d.date.today()+_d.timedelta(days=1)).isoformat()
        check("typing: Ctrl+B makes bold; 'tomorrow' is saved as the real date", txt==f"Buy **milk** [date: {tm} 09:00]", txt)
        # expanded note
        await pm.hover(f".tile[data-id='{nid}']"); await pm.click(f".tile[data-id='{nid}'] .note-expand"); await pm.wait_for_timeout(300)
        check("expand: opens the big editor with the note", await pm.evaluate("!document.querySelector('#nx-overlay').hidden") and await pm.input_value("#nx-text")==txt)
        await pm.click("#nx-text"); await pm.keyboard.press("Control+End"); await pm.keyboard.press("Enter")
        await pm.click(".nx-tool[data-md=check]"); await pm.keyboard.type("Call mom ")
        await pm.click(".nx-tool[data-md=place]"); await pm.keyboard.type("Home")
        await pm.wait_for_timeout(200)
        check("expand: buttons add a checklist item and a place", (await pm.input_value("#nx-text")).endswith("- [ ] Call mom [place: Home]"), await pm.input_value("#nx-text"))
        check("expand: the formatted note shows beside it", await pm.evaluate("document.querySelectorAll('#nx-preview .md-check').length")==1 and await pm.evaluate("!!document.querySelector('#nx-preview .md-place')"))
        await pm.click("#nx-help-btn")
        check("expand: Formatting help", await pm.evaluate("!document.querySelector('#nx-help').hidden"))
        await pm.keyboard.press("Escape"); await pm.wait_for_timeout(300)
        check("expand: Esc saves and closes", await pm.evaluate("document.querySelector('#nx-overlay').hidden") and (await pm.evaluate(f"findTile('{nid}').tile.text")).endswith("[place: Home]"))
        # Expand works with one click, even while typing in the note
        await pm.click(f".tile[data-id='{nid}'] .note-text"); await pm.wait_for_timeout(250)
        await pm.keyboard.press("Control+End"); await pm.keyboard.type(" extra")
        check("expand: the note was open for typing", await pm.evaluate(f"document.querySelector('.tile[data-id=\"{nid}\"]').classList.contains('editing')"))
        await pm.click(f".tile[data-id='{nid}'] .note-expand"); await pm.wait_for_timeout(350)
        check("expand: one click while typing opens it, with what was typed", await pm.evaluate("!document.querySelector('#nx-overlay').hidden") and (await pm.input_value("#nx-text")).endswith(" extra"), await pm.input_value("#nx-text"))
        # lock
        await pm.click("#nx-lock"); await pm.wait_for_timeout(100)
        check("lock: from the expanded note", await pm.evaluate(f"findTile('{nid}').tile.locked===true") and await pm.get_attribute("#nx-lock","aria-pressed")=="true")
        await pm.keyboard.press("Escape"); await pm.wait_for_timeout(300)
        L=f".tile[data-id='{nid}']"
        check("lock: the tile shows a lock", await pm.evaluate(f"document.querySelector(\"{L}\").classList.contains('locked')"))
        await pm.click(L+" .md-task-text", position={"x":6,"y":8}); await pm.wait_for_timeout(250)
        check("lock: clicking the item's words ticks it", "- [x] Call mom" in await pm.evaluate(f"findTile('{nid}').tile.text"))
        check("lock: and doesn't start typing", not await pm.evaluate(f"document.querySelector(\"{L}\").classList.contains('editing')"))
        await pm.click(L+" .md-p >> nth=0"); await pm.wait_for_timeout(250)
        check("lock: clicking elsewhere doesn't start typing either, and says why", not await pm.evaluate(f"document.querySelector(\"{L}\").classList.contains('editing')") and "locked" in await pm.text_content("#toast"))
        await pm.click(L, button="right"); await pm.wait_for_timeout(150)
        await pm.click("#ctx .ctx-item >> text=Unlock note"); await pm.wait_for_timeout(250)
        check("lock: Unlock from the menu", not await pm.evaluate(f"!!findTile('{nid}').tile.locked"))
        await pm.click(L+" .md-task-text", position={"x":6,"y":8}); await pm.wait_for_timeout(250)
        check("unlocked: clicking the words starts typing again", await pm.evaluate(f"document.querySelector(\"{L}\").classList.contains('editing')"))
        await pm.evaluate("document.activeElement.blur()"); await pm.wait_for_timeout(250)
        check("lock is kept when Start loads", await pm.evaluate("sanitizeTiles([{id:'q',type:'note',text:'x',locked:true}])[0].locked===true"))
        # recently closed
        check("recently closed: off until turned on", await pm.evaluate("document.querySelector('#closed-widget').hidden"))
        await pm.evaluate("openSettings()"); await pm.wait_for_timeout(250)
        await pm.click("#set-closed"); await pm.wait_for_timeout(400)
        await pm.evaluate("closeSettings()")
        check("recently closed: asks Chrome for the sessions permission", await pm.evaluate("__perm.some(p=>p.permissions&&p.permissions.includes('sessions'))"))
        rows=await pm.evaluate("[...document.querySelectorAll('#closed-list .up-title')].map(e=>e.textContent)")
        check("recently closed: tabs and windows, without new tab pages", rows==["Closed page","Window with 3 tabs","Other"], rows)
        await pm.click("#closed-list .closed-item >> nth=0"); await pm.wait_for_timeout(150)
        check("recently closed: one click brings it back", await pm.evaluate("__restored")==["s1"])
        # keyboard
        await pm.evaluate("document.activeElement.blur(); window.scrollTo(0,0)")
        await pm.keyboard.press("ArrowRight"); await pm.wait_for_timeout(100)
        first=await pm.evaluate("document.activeElement.dataset.id")
        check("keyboard: an arrow key goes to the first tile", first==await pm.evaluate("navTiles()[0].dataset.id"))
        await pm.keyboard.press("ArrowRight"); await pm.wait_for_timeout(150)
        check("keyboard: arrows move between tiles", await pm.evaluate("document.activeElement.dataset.id")!=first and await pm.evaluate("!!document.activeElement.closest('.tile')"))
        await pm.keyboard.down("Alt"); await pm.wait_for_timeout(100)
        check("keyboard: hold Alt to see numbers", await pm.evaluate("document.querySelectorAll('.tile[data-key]').length")==9 and await pm.evaluate("navTiles()[0].dataset.key")=="1")
        await pm.keyboard.press("Digit1"); await pm.keyboard.up("Alt"); await pm.wait_for_timeout(500)
        check("keyboard: Alt+1 opens the first tile", await pm.evaluate("openFolderId")==await pm.evaluate("findTile(document.querySelector('#grid .tile[data-id]').dataset.id).tile.type==='folder' ? document.querySelector('#grid .tile[data-id]').dataset.id : null") or await pm.evaluate("__opened.length")>28)
        check("keyboard: numbers hide when Alt is let go", await pm.evaluate("document.querySelectorAll('.tile[data-key]').length")==0)
        await pm.keyboard.press("Escape"); await pm.wait_for_timeout(300)
        await pm.keyboard.type("2048"); await pm.wait_for_timeout(200)
        check("keyboard: typing still searches (digits too)", await pm.input_value("#search")=="2048")
        check("no page errors (1.22)", not errsm, str(errsm))

        # ---- 1.24: music
        import base64 as _b64
        FX={p.name:_b64.b64encode(p.read_bytes()).decode() for p in sorted((FIX/'music').iterdir())}
        COVER=_b64.b64encode((FIX/'icon.png').read_bytes()).decode()
        pz=await b.new_page(viewport={"width":1440,"height":860}); errsz=[]
        pz.on("pageerror", lambda e: errsz.append(str(e)))
        await pz.add_init_script(INIT+"window.__opened=[];chrome.tabs={create:async o=>{__opened.push(o.url)}};"); await pz.route("**/*", route); await pz.goto(URL); await pz.wait_for_timeout(1300)
        check("music: the Music tile is added once", await pz.evaluate("tiles.filter(t=>t.type==='music').length")==1 and await pz.evaluate("tiles.find(t=>t.type==='music').size")=="large")
        check("music: the tile invites you in when there's nothing yet", "Your music and radio" in await pz.text_content(".tile.music-tile"))
        await pz.click(".tile.music-tile", position={"x":40,"y":40}); await pz.wait_for_timeout(400)
        check("music: with no folder it opens on radio", await pz.evaluate("Music.isOpen() && Music._view().pivot==='radio'"))
        st=await pz.evaluate("[...document.querySelectorAll('.mu-station-name')].map(e=>e.textContent)")
        check("radio: twelve stations to start with, the Los Angeles ones included, and Add a station", len(st)==12 and st[0]=="Radio Paradise" and "Add a station" in await pz.text_content(".mu-stations .mu-add-tile") and {"102.7 KIIS FM","ALT 98.7","KFI AM 640"}<=set(st), st)
        check("radio: filters for the styles there are stations for", await pz.evaluate("[...document.querySelectorAll('.mu-filter')].map(e=>e.textContent)")==["all","pop","rock","chill","eclectic","jazz","classical","talk"])
        await pz.wait_for_timeout(600)
        logos=await pz.evaluate("Object.fromEntries([...document.querySelectorAll('.mu-station')].filter(e=>e.querySelector('.mu-station-logo')).map(e=>[e.querySelector('.mu-station-name').textContent,e.querySelector('.mu-station-logo').getAttribute('src')]))")
        check("radio: logos found by the stream address, or by name when the address matches", logos=={"KFI AM 640":"https://img.test.example/kfi.png","102.7 KIIS FM":"https://img.test.example/kiis.png"}, logos)
        check("radio: logos are kept, and a station not in the list isn't looked up again", await pz.evaluate("Music._info()['https://stream.radioparadise.com/aac-320'].none===true && !!Music._info()['https://stream.revma.ihrhls.com/zc185'].logo"))
        n_rb=len(RB_CALLS); await pz.click(".mu-filter >> text=talk"); await pz.wait_for_timeout(300); await pz.click(".mu-filter >> text=all"); await pz.wait_for_timeout(300)
        check("radio: no new lookups on repaint", len(RB_CALLS)==n_rb, RB_CALLS[n_rb:])
        check("radio: every preset is https", await pz.evaluate("Music.STATIONS.every(s=>s.url.startsWith('https://'))"))
        await pz.click(".mu-filter >> text=jazz"); await pz.wait_for_timeout(200)
        check("radio: filters", await pz.evaluate("[...document.querySelectorAll('.mu-station-name')].map(e=>e.textContent)")==["Jazz24"] and await pz.evaluate("!!document.querySelector('.mu-add-tile')"))
        await pz.click(".mu-pivot >> text=albums"); await pz.wait_for_timeout(250)
        check("music: no folder yet: a clear way to choose one", "Choose your music folder" in await pz.text_content(".mu-empty"))
        # reading a folder: Artist/Album/song in five formats, plus a cover.jpg for the ones without a picture
        await pz.evaluate("""async ([fx, cover])=>{
          const file=(n,b64,t)=>new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],n,{type:t||'',lastModified:1700000000000});
          const dir=(entries)=>({kind:'directory',async *entries(){for(const e of entries)yield e;}});
          const fh=f=>({kind:'file',getFile:async()=>f});
          const songs=Object.entries(fx).map(([n,b])=>[n,fh(file(n,b))]);
          const ogg=songs.filter(([n])=>/ogg|opus/.test(n)), rest=songs.filter(([n])=>!/ogg|opus/.test(n));
          window.__root=dir([['Aurora Fields',{kind:'directory',async *entries(){ yield ['Quiet Harbors',dir(rest)]; yield ['Night Sessions',dir([...ogg.map(([n,h])=>['0'+n.length+' '+n,h]),['cover.jpg',fh(file('cover.jpg',cover,'image/png'))]])]; }}],['notes.txt',fh(file('notes.txt','aGk='))],['.hidden',dir([['x.mp3',fh(file('x.mp3',fx['song.mp3']))]])]]);
          await Music._scan(window.__root);}""", [FX, COVER])
        await pz.wait_for_timeout(500)
        lib=await pz.evaluate("(l=>({n:l.tracks.length,titles:[...new Set(l.tracks.map(t=>t.title))],albums:l.albums.map(a=>[a.title,a.artist,a.tracks.length,!!a.art]),genres:[...new Set(l.tracks.map(t=>t.genre))]}))(Music._lib())")
        check("scan: every format read (MP3, M4A, FLAC, OGG, Opus); other files and hidden folders skipped", lib['n']==5, lib)
        check("scan: titles, artists and albums from the tags", lib['titles']==["Northern Lights"] and lib['genres']==["Ambient"], lib)
        check("scan: covers from the files, or a cover.jpg in the folder", all(a[3] for a in lib['albums']), lib['albums'])
        check("scan: says how many songs it found", "5 songs" in await pz.text_content("#toast"))
        n1=await pz.evaluate("MusicDB.all('tracks').then(t=>t.length)")
        await pz.evaluate("Music._scan(window.__root)"); await pz.wait_for_timeout(300)
        check("scan again: no duplicates", await pz.evaluate("MusicDB.all('tracks').then(t=>t.length)")==n1)
        # a bigger library from saved records, and the screens
        LONG=_b64.b64encode((FIX/'long-song.mp3').read_bytes()).decode()
        await pz.evaluate("""async ([mp3])=>{
          const T=(i,al,ar,tr,d)=>({id:'t'+i,path:ar+'/'+al+'/'+tr+'.mp3',title:'Song '+i,artist:ar,albumArtist:ar,album:al,track:tr,disc:1,genre:'',year:2020,duration:d,size:1,mtime:1,art:''});
          const recs=[];let i=0;
          for(const [al,ar,n] of [['Blue Hour','Aurora Fields',3],['Afterglow','Mira & the Tides',4],['Copper Sky','Westbound',2]]) for(let k=1;k<=n;k++) recs.push(T(i++,al,ar,k,120+k));
          await MusicDB.clear('tracks'); await MusicDB.put('kv','fake','root'); await Music._addTracksForTest(recs,{});
          window.__song=new Blob([Uint8Array.from(atob(mp3),c=>c.charCodeAt(0))],{type:'audio/mpeg'});
          MusicDB.file=async p=>{if(p.endsWith('.lrc'))return null;(window.__asked=window.__asked||[]).push(p);return window.__song};}""", [LONG])
        await pz.wait_for_timeout(400)
        check("albums: sorted by name with artist", await pz.evaluate("[...document.querySelectorAll('.mu-album-title')].map(e=>e.textContent)")==["Afterglow","Blue Hour","Copper Sky"])
        check("shuffle all shows the song count", "9 songs" in await pz.text_content(".mu-shuffle"))
        await pz.click(".mu-pivot >> text=artists"); await pz.wait_for_timeout(200)
        check("artists", await pz.evaluate("[...document.querySelectorAll('.mu-artist-name')].map(e=>e.textContent)")==["Aurora Fields","Mira & the Tides","Westbound"])
        await pz.click(".mu-artist >> text=Westbound"); await pz.wait_for_timeout(200)
        check("artist: their albums", await pz.evaluate("[...document.querySelectorAll('.mu-album-title')].map(e=>e.textContent)")==["Copper Sky"] and "artists" in await pz.text_content(".mu-back"))
        await pz.click(".mu-album >> text=Copper Sky"); await pz.wait_for_timeout(200)
        check("album from an artist: back goes to the artist", "Westbound" in await pz.text_content(".mu-back"))
        await pz.keyboard.press("Escape"); await pz.wait_for_timeout(150)
        check("Esc goes back a step", await pz.evaluate("!!Music._view().artist && !Music._view().album"))
        await pz.click(".mu-pivot >> text=songs"); await pz.wait_for_timeout(200)
        check("songs: all of them, by title", await pz.evaluate("document.querySelectorAll('.mu-song').length")==9)
        await pz.click(".mu-pivot >> text=albums"); await pz.click(".mu-album >> text=Afterglow"); await pz.wait_for_timeout(200)
        check("album: songs in track order, with the length", await pz.evaluate("[...document.querySelectorAll('.mu-song-title')].map(e=>e.textContent)")==["Song 3","Song 4","Song 5","Song 6"] and "Mira & the Tides · 2020 · 4 songs · 8:10" in await pz.text_content(".mu-detail-sub"))
        await pz.click(".mu-detail-actions .mu-btn >> nth=0"); await pz.wait_for_timeout(1300)
        stt=await pz.evaluate("(s=>s&&[s.kind,s.playing,s.current.title,s.queueLength,s.index])(Music._state())")
        check("play an album: plays its first song, the album is the queue", stt==["library",True,"Song 3",4,0], stt)
        check("the song comes from your folder", await pz.evaluate("window.__asked[0]")=="Mira & the Tides/Afterglow/1.mp3")
        check("the playing song is marked", "Song 3" in await pz.text_content(".mu-song.now"))
        check("playing bar at the bottom of the library", "Song 3" in await pz.text_content(".mu-bar"))
        await pz.click(".mb-open"); await pz.wait_for_timeout(400)
        check("now playing: title, artist · album, and up next", (await pz.text_content(".mn-title"))=="Song 3" and "Mira & the Tides · Afterglow" in await pz.text_content(".mn-sub") and await pz.evaluate("[...document.querySelectorAll('.mn-next-title')].map(e=>e.textContent)")==["Song 4","Song 5","Song 6"])
        check("now playing: the artist's name, huge", (await pz.text_content(".mn-big"))=="mira & the tides")
        await pz.click(".mn-controls .mu-icon >> nth=3"); await pz.wait_for_timeout(700)
        check("next", await pz.evaluate("Music._state().current.title")=="Song 4")
        await pz.click(".mn-next-item >> nth=1"); await pz.wait_for_timeout(700)
        check("up next: pick one to jump to it", await pz.evaluate("Music._state().current.title")=="Song 6")
        await pz.click(".mn-controls .mu-icon >> nth=1"); await pz.wait_for_timeout(700)
        check("previous", await pz.evaluate("Music._state().current.title")=="Song 5")
        await pz.click(".mn-controls .mu-icon >> nth=4"); await pz.wait_for_timeout(300)
        check("repeat: all, then one, then off", await pz.evaluate("Music._state().repeat")=="all")
        await pz.click(".mn-controls .mu-icon >> nth=4"); await pz.wait_for_timeout(300)
        check("repeat one", await pz.evaluate("Music._state().repeat")=="one")
        await pz.click(".mn-controls .mu-icon >> nth=4"); await pz.click(".mn-controls .mu-icon >> nth=0"); await pz.wait_for_timeout(300)
        check("shuffle on", await pz.evaluate("Music._state().shuffle===true && Music._state().repeat==='off'"))
        await pz.click(".mn-controls .mu-icon >> nth=0"); await pz.wait_for_timeout(200)
        await pz.click(".mn-toggle"); await pz.wait_for_timeout(400)
        check("pause", await pz.evaluate("Music._state().playing===false"))
        await pz.click(".mn-toggle"); await pz.wait_for_timeout(500)
        check("play again", await pz.evaluate("Music._state().playing===true"))
        # the song menu: play next, add to queue
        await pz.keyboard.press("Escape"); await pz.wait_for_timeout(200)
        await pz.click(".mu-pivot >> text=songs"); await pz.wait_for_timeout(200)
        await pz.click(".mu-song:has-text('Song 0') .mu-song-more"); await pz.click("#ctx .ctx-item >> text=Play next"); await pz.wait_for_timeout(400)
        check("play next", await pz.evaluate("Music._state().upNext[0].title")=="Song 0", await pz.evaluate("Music._state().upNext.map(u=>u.title)"))
        await pz.click(".mu-song:has-text('Song 8') .mu-song-more"); await pz.click("#ctx .ctx-item >> text=Add to queue"); await pz.wait_for_timeout(400)
        check("add to queue", await pz.evaluate("Music._state().queueLength")==6)
        # Start: the tile and the mini player
        await pz.keyboard.press("Escape"); await pz.keyboard.press("Escape"); await pz.wait_for_timeout(400)
        check("closed the player", not await pz.evaluate("Music.isOpen()"))
        check("the Music tile shows what's playing", "Now playing" in await pz.text_content(".tile.music-tile") and "Song 5" in await pz.text_content(".tile.music-tile"))
        check("the mini player in the bottom bar", await pz.evaluate("!document.querySelector('#music-mini').hidden") and "Song 5" in await pz.text_content("#music-mini"))
        await pz.click(".tile.music-tile .mt-play"); await pz.wait_for_timeout(400)
        check("the tile's button pauses", await pz.evaluate("Music._state().playing===false") and "Paused" in await pz.text_content(".tile.music-tile"))
        await pz.click("#music-mini .mm-toggle"); await pz.wait_for_timeout(500)
        check("the mini player plays", await pz.evaluate("Music._state().playing===true"))
        await pz.click("#music-mini .mm-open"); await pz.wait_for_timeout(300)
        check("the mini player opens now playing", await pz.evaluate("Music.isOpen() && Music._view().now"))
        await pz.keyboard.press(" "); await pz.wait_for_timeout(400)
        check("Space pauses", await pz.evaluate("Music._state().playing===false"))
        # lyrics, when you ask: L or the lyrics button
        await pz.evaluate("(()=>{const b=Music._lib().albums.find(x=>x.title==='Afterglow');Music._cmd('play',{queue:b.tracks.map(t=>({id:t.id,path:t.path,title:t.title,artist:t.artist,album:t.album,art:t.art,duration:t.duration})),index:2,kind:'library'})})()"); await pz.wait_for_timeout(1200)
        await pz.evaluate("Music.openPlayer('now')"); await pz.wait_for_timeout(400)
        n_on=len(ONLINE_CALLS)
        check("lyrics: nothing is looked up until you ask", not [c for c in ONLINE_CALLS if 'lrclib' in c])
        await pz.keyboard.press("l"); await pz.wait_for_timeout(900)
        ly=await pz.evaluate("(l=>[l.status,l.lines.length,l.source])(Music._lyr())")
        check("lyrics: L opens synced lyrics for the song", ly==["synced",30,"lrclib"], ly)
        check("lyrics: the song, art and controls move left; lyrics take the place of up next", await pz.evaluate("document.querySelector('.mu-now').classList.contains('lyrics-on') && !document.querySelector('.mn-next') && document.querySelectorAll('.mn-ly-line').length===30"))
        check("lyrics: only the title, artist, album and length are sent", any('track_name=Song+5' in c and 'artist_name=' in c and 'album_name=' in c and 'duration=' in c for c in ONLINE_CALLS if 'lrclib' in c))
        await pz.wait_for_timeout(600)
        idx=await pz.evaluate("[...document.querySelectorAll('.mn-ly-line')].findIndex(e=>e.classList.contains('now'))")
        pos=await pz.evaluate("Music._nowPos()")
        check("lyrics: the line being sung is highlighted", idx>=0 and idx==int(pos//2), [idx,pos])
        await pz.click(".mn-ly-line >> nth=12"); await pz.wait_for_timeout(900)
        pos=await pz.evaluate("Music._state().position")
        check("lyrics: select a line to jump there", 24<=pos<=26.5, pos)
        idx=await pz.evaluate("[...document.querySelectorAll('.mn-ly-line')].findIndex(e=>e.classList.contains('now'))")
        check("lyrics: …and it's the highlighted line", idx==12, idx)
        await pz.click(".mn-ly-nudge .mu-icon >> nth=0"); await pz.wait_for_timeout(200)
        check("lyrics: words early or late? nudge them", (await pz.text_content(".mn-ly-off"))=="+0.5s" and await pz.evaluate("MusicDB.get('kv','lyroff:'+Music._state().current.id)")==0.5)
        check("lyrics: source shown", "Lyrics from LRCLIB" in await pz.text_content(".mn-ly-foot"))
        await pz.click(".mn-ly-tools .mu-link"); await pz.wait_for_timeout(200)
        check("lyrics: bigger text", await pz.evaluate("document.querySelector('.mn-lyrics').classList.contains('big') && localStorage.getItem('metro:lyricsBig')==='1'"))
        await pz.click(".mn-ly-tools .mu-link"); await pz.wait_for_timeout(100)
        n_l=len([c for c in ONLINE_CALLS if 'lrclib' in c])
        await pz.click(".mn-lyrics-btn"); await pz.wait_for_timeout(200)
        check("lyrics button turns them off, and up next is back", await pz.evaluate("!document.querySelector('.mu-now').classList.contains('lyrics-on') && !!document.querySelector('.mn-next')"))
        await pz.click(".mn-lyrics-btn"); await pz.wait_for_timeout(600)
        check("lyrics: kept, not looked up again", len([c for c in ONLINE_CALLS if 'lrclib' in c])==n_l and await pz.evaluate("Music._lyr().status")=="synced")
        check("lyrics stay on for the next songs (remembered)", await pz.evaluate("localStorage.getItem('metro:lyricsOn')")=="1")
        await pz.evaluate("chrome.permissions.contains=async()=>false; MusicOnline.check()"); await pz.wait_for_timeout(200)
        await pz.evaluate("(()=>{const a=Music._lib().albums.find(x=>x.title==='Copper Sky');const b=Music._lib().albums.find(x=>x.title==='Afterglow');window.__q=[...b.tracks,...a.tracks]})()")
        await pz.evaluate("Music._cmd('play',{queue:__q.map(t=>({id:t.id,path:t.path,title:t.title,artist:t.artist,album:t.album,art:t.art,duration:t.duration})),index:4,kind:'library'})"); await pz.wait_for_timeout(900)
        check("lyrics: before your OK nothing is sent, and it says why", "LRCLIB" in await pz.text_content(".mn-ly-msg") and not [c for c in ONLINE_CALLS[n_l:] if 'Song+7' in c], await pz.evaluate("Music._state().current.title"))
        await pz.evaluate("chrome.permissions.request=async()=>{chrome.permissions.contains=async()=>true;return true}")
        await pz.click(".mn-ly-msg .mu-btn"); await pz.wait_for_timeout(900)
        check("lyrics: Allow asks Chrome, then looks; none found says so", "No lyrics found" in await pz.text_content(".mn-ly-msg"), await pz.text_content(".mn-lyrics"))
        await pz.evaluate("Music._cmd('next')"); await pz.wait_for_timeout(900)
        check("lyrics: an instrumental says so", "Instrumental" in await pz.text_content(".mn-lyrics"))
        await pz.keyboard.press("l"); await pz.wait_for_timeout(200)
        # covers and details from MusicBrainz
        n_mb=len([c for c in ONLINE_CALLS if 'musicbrainz' in c])
        await pz.evaluate("Music._findInfo()"); await pz.wait_for_timeout(5200)
        alb=await pz.evaluate("Music._lib().albums.map(a=>[a.title,!!a.art,a.year,a.genre||''])")
        check("covers: an album without one gets its cover and missing genre from MusicBrainz (the year your files give is kept)", ["Copper Sky",True,2020,"Indie Folk"] in alb and ["Blue Hour",False,2020,""] in alb, alb)
        check("covers: matched by album and artist, never someone else's", not any('rg-9' in c for c in ONLINE_CALLS))
        LYR=_b64.b64encode((FIX/'lyrics.mp3').read_bytes()).decode()
        tl=await pz.evaluate("async b=>{const f=new Blob([Uint8Array.from(atob(b),c=>c.charCodeAt(0))]);const t=await MusicTags.read(f,'A/B/x.mp3');return [t.title,MusicOnline.isSynced(t.lyrics),MusicOnline.parseLrc(t.lyrics).length]}", LYR)
        check("lyrics: read from inside the song file (ID3 USLT)", tl==["Lyric Song",True,3], tl)
        yr=await pz.evaluate("MusicOnline.album('Copper Sky','Westbound').then(r=>[r.year,r.genre,!!r.cover])")
        check("covers: the year is the album's first release by that artist", yr==[2018,"Indie Folk",True], yr)
        lrc=await pz.evaluate("MusicOnline.parseLrc('[ti:x]\\n[offset:+500]\\n[00:01.50][00:03.00]Twice\\n[00:02.25] <00:02.25>Word <00:02.60>by word\\n[01:00.0]').map(l=>[l.t,l.text])")
        check("lyrics: .lrc lines with several times, an offset and word timings", lrc==[[1,"Twice"],[1.75,"Word by word"],[2.5,"Twice"],[59.5,""]], lrc)
        check("covers: found as soon as you said OK (it runs in the background)", any('Copper%20Sky' in c or 'Copper+Sky' in c for c in ONLINE_CALLS))
        check("covers: the songs' files keep theirs; details kept in this browser", await pz.evaluate("MusicDB.all('tracks').then(t=>t.filter(x=>x.album==='Copper Sky').every(x=>x.art&&x.genre==='Indie Folk'))"))
        n_mb2=len([c for c in ONLINE_CALLS if 'musicbrainz' in c])
        await pz.evaluate("Music._findInfo()"); await pz.wait_for_timeout(600)
        check("covers: albums looked up once (not again for a month)", len([c for c in ONLINE_CALLS if 'musicbrainz' in c])==n_mb2)
        await pz.keyboard.press("Escape"); await pz.wait_for_timeout(200)
        await pz.click(".mu-pivot >> text=albums"); await pz.click(".mu-album >> text=Copper Sky"); await pz.wait_for_timeout(300)
        check("covers: the album page shows the year and genre", "Westbound · 2020 · Indie Folk · 2 songs" in await pz.text_content(".mu-detail-sub"))
        await pz.keyboard.press("Escape"); await pz.click(".mu-album >> text=Blue Hour"); await pz.wait_for_timeout(300)
        async with pz.expect_file_chooser() as fc: await pz.click(".mu-change-cover")
        await (await fc.value).set_files(str(FIX/'story1.jpg')); await pz.wait_for_timeout(800)
        check("change cover: pick your own picture", await pz.evaluate("!!Music._lib().albums.find(a=>a.title==='Blue Hour').art && !!document.querySelector('.mu-detail-art img')") and "New cover for Blue Hour" in await pz.text_content("#toast"))
        await pz.evaluate("chrome.permissions.contains=async()=>false; MusicOnline.check()"); await pz.keyboard.press("Escape"); await pz.wait_for_timeout(300)
        await pz.evaluate("(async()=>{const a=Music._lib().albums.find(x=>x.title==='Afterglow');await MusicDB.putMany('tracks',a.tracks.map(t=>({...t,art:''})));})()"); await pz.wait_for_timeout(200)
        await pz.click(".mu-pivot >> text=artists"); await pz.click(".mu-pivot >> text=albums"); await pz.wait_for_timeout(300)
        check("covers: before your OK, a one-line offer (when albums have no cover)", "MusicBrainz" in await pz.text_content(".mu-find-offer"))
        await pz.click(".mu-find-offer .mu-btn.ghost"); await pz.wait_for_timeout(200)
        check("covers: Not now turns it off", await pz.evaluate("settings.musicFindInfo===false && !document.querySelector('.mu-find-offer')"))
        await pz.evaluate("updateSetting(s=>{s.musicFindInfo=true}); chrome.permissions.contains=async()=>true; MusicOnline.check()"); await pz.wait_for_timeout(300)
        await pz.click(".mu-pivot >> text=albums"); await pz.wait_for_timeout(200)
        await pz.evaluate("Music.openPlayer('now')"); await pz.wait_for_timeout(300)
        # radio
        await pz.keyboard.press("Escape"); await pz.click(".mu-pivot >> text=radio"); await pz.wait_for_timeout(200)
        check("radio remembers the filter you picked", await pz.evaluate("document.querySelector('.mu-filter.on').textContent")=="jazz")
        await pz.click(".mu-filter >> text=all"); await pz.wait_for_timeout(200)
        await pz.click(".mu-station-main:has-text('Groove Salad')"); await pz.wait_for_timeout(800)
        rs=await pz.evaluate("(s=>[s.kind,s.current.name,s.current.url])(Music._state())")
        check("radio: a station plays (straight from its stream)", rs==["radio","Groove Salad","https://ice2.somafm.com/groovesalad-128-mp3"], rs)
        check("radio: the playing station is big and marked", "Groove Salad" in await pz.text_content(".mu-station.on"))
        logs=[]; pz.on("console", lambda m: logs.append((m.type, m.text)))
        await pz.evaluate("(()=>{const b=[...document.querySelectorAll('.mu-station-main')];b.find(x=>x.textContent.includes('Drone Zone')).click();Music._cmd('play',{queue:[{id:'soma-groove',name:'Groove Salad',url:'https://ice2.somafm.com/groovesalad-128-mp3'}],index:0,kind:'radio'})})()")
        await pz.wait_for_timeout(900)
        check("radio: switching stations quickly: the interrupted one isn't reported, and nothing is logged as a warning", await pz.evaluate("Music._state().current.name==='Groove Salad'") and not [t for k,t in logs if 'AbortError' in t or (k in ('warning','error') and 'Metro Start music' in t)], logs)
        check("add a station: a tile the same size as the stations", await pz.evaluate("(()=>{const a=document.querySelector('.mu-add-tile').getBoundingClientRect(),b=document.querySelector('.mu-station:not(.on):not(.mu-add-tile)').getBoundingClientRect();return Math.abs(a.height-b.height)<2&&Math.abs(a.width-b.width)<2})()"))
        await pz.click(".mu-add-tile"); await pz.wait_for_timeout(300)
        check("add a station: the tile opens a panel, ready to paste", await pz.evaluate("!!document.querySelector('.mu-addpanel') && document.activeElement.dataset.field==='url'"))
        await pz.fill("[data-field=url]", "http://example.com/live"); await pz.wait_for_timeout(200)
        check("add a station: plain http is explained, and there's nothing to add", "https://" in await pz.text_content(".mu-ap-status .warn") and not await pz.query_selector(".mu-preview"))
        await pz.fill("[data-field=url]", "https://example.com/list.pls"); await pz.wait_for_timeout(200)
        check("add a station: a playlist file is explained", "playlist" in await pz.text_content(".mu-ap-status .warn"))
        await pz.fill("[data-field=url]", "https://found.test.example/live"); await pz.wait_for_timeout(900)
        check("add a station: a known stream is found, with its name filled in", "Found it: Found FM" in await pz.text_content(".mu-ap-status") and await pz.evaluate("document.querySelector('[data-field=name]').value")=="Found FM")
        check("add a station: a preview card with its logo", await pz.evaluate("document.querySelector('.mu-preview .mu-pv-logo').getAttribute('src')")=="https://img.test.example/found.png" and "Found FM" in await pz.text_content(".mu-pv-name"))
        check("add a station: typing keeps the cursor in the box", await pz.evaluate("document.activeElement.dataset.field==='url'"))
        await pz.click(".mu-preview .mu-keep >> nth=0"); await pz.wait_for_timeout(600)
        check("add a station: Listen plays it before you keep it", await pz.evaluate("Music._state().current.url==='https://found.test.example/live' && !(settings.radioStations||[]).length") and "Stop" in await pz.text_content(".mu-preview .mu-keep >> nth=0"))
        await pz.fill("[data-field=url]", "https://example.com/live.mp3"); await pz.wait_for_timeout(900)
        check("add a station: not in the list: name it yourself", "Not in the station list" in await pz.text_content(".mu-ap-status") and await pz.evaluate("document.querySelector('[data-field=name]').value")=="")
        await pz.fill("[data-field=name]", "My Station"); await pz.wait_for_timeout(100)
        check("add a station: the card follows the name you type", (await pz.text_content(".mu-pv-name")).strip()=="My Station")
        await pz.press("[data-field=name]", "Enter"); await pz.wait_for_timeout(500)
        check("add a station: saved (and synced with your settings) and playing", await pz.evaluate("settings.radioStations.length===1 && settings.radioStations[0].name==='My Station' && Music._state().current.name==='My Station'"))
        check("add a station: the panel closes and your stations show", await pz.evaluate("!document.querySelector('.mu-addpanel') && document.querySelector('.mu-filter.on').textContent==='my stations'"))
        await pz.click(".mu-add-tile"); await pz.wait_for_timeout(200); await pz.fill("[data-field=url]", "https://stream.revma.ihrhls.com/zc177"); await pz.wait_for_timeout(900)
        check("add a station: one you already have says so", await pz.evaluate("document.querySelector('.mu-preview [type=submit]').disabled") and "In my stations" in await pz.text_content(".mu-preview"))
        await pz.press("[data-field=url]", "Escape"); await pz.wait_for_timeout(200)
        check("add a station: Esc closes the panel", await pz.evaluate("!document.querySelector('.mu-addpanel') && Music.isOpen()"))
        await pz.fill(".mu-find-input", "https://found.test.example/live"); await pz.press(".mu-find-input", "Enter"); await pz.wait_for_timeout(900)
        check("pasting a stream address into the search box opens Add a station with it", await pz.evaluate("!!document.querySelector('.mu-addpanel') && document.querySelector('[data-field=url]').value==='https://found.test.example/live'") and "Found FM" in await pz.text_content(".mu-pv-name"))
        await pz.click(".mu-ap-close"); await pz.wait_for_timeout(200)
        await pz.click(".mu-station-x"); await pz.wait_for_timeout(200)
        check("remove a station, with Undo", not await pz.evaluate("settings.radioStations.length") and "Removed My Station" in await pz.text_content("#toast"))
        await pz.click("#toast button >> text=Undo"); await pz.wait_for_timeout(200)
        check("undo brings it back", await pz.evaluate("settings.radioStations.length")==1)
        col=await pz.evaluate("settings.radioStations[0].color")
        check("a station you add gets a colour of its own, not grey", col and col.lower()!="#455a64" and await pz.evaluate("getComputedStyle([...document.querySelectorAll('.mu-station')].find(e=>e.textContent.includes('My Station'))).backgroundColor")!="rgb(69, 90, 100)", col)
        await pz.fill(".mu-find-input", "jazz"); await pz.press(".mu-find-input", "Enter"); await pz.wait_for_timeout(500)
        found=await pz.evaluate("[...document.querySelectorAll('.mu-stations.found .mu-station-name')].map(e=>e.textContent)")
        check("find a station: results, without plain-http, HLS or duplicate streams", found==["Smooth Jazz Test","Night Jazz"], found)
        check("find a station: place, style and quality shown", "Seattle, US · jazz, smooth jazz · AAC 128 kbps" in await pz.text_content(".mu-stations.found .mu-station"))
        check("find a station: the search box keeps what you typed", await pz.evaluate("document.querySelector('.mu-find-input').value")=="jazz")
        await pz.click(".mu-stations.found .mu-station-main >> nth=0"); await pz.wait_for_timeout(600)
        cur=await pz.evaluate("(c=>[c.name,c.url,c.logo])(Music._state().current)")
        check("find a station: select to listen, with its logo", cur==["Smooth Jazz Test","https://jazz.test.example/live.aac","https://img.test.example/sj.png"], cur)
        check("find a station: plays are counted for the list's ranking", any('/json/url/u-smooth-jazz-test' in c for c in RB_CALLS))
        check("the station logo shows in the playing bar", await pz.evaluate("!!document.querySelector('.mu-bar .mb-art.has-logo img')"))
        check("find a station: the playing one says Add to my stations", (await pz.text_content(".mu-station.on .mu-station-keep")).strip()=="Add to my stations")
        check("the playing bar offers Add to my stations too", await pz.evaluate("!!document.querySelector('.mu-bar .mb-keep')"))
        await pz.click(".mu-bar .mb-open"); await pz.wait_for_timeout(400)
        check("Now playing offers Add to my stations for a station you found", (await pz.text_content(".mn-keep")).strip()=="Add to my stations")
        await pz.click(".mn-keep"); await pz.wait_for_timeout(300)
        check("Add to my stations keeps it, logo and all", await pz.evaluate("settings.radioStations.length===2 && settings.radioStations[1].name==='Smooth Jazz Test' && settings.radioStations[1].logo==='https://img.test.example/sj.png'") and "Added Smooth Jazz Test" in await pz.text_content("#toast"))
        check("…and then says In my stations", (await pz.text_content(".mn-keep")).strip()=="In my stations" and await pz.evaluate("document.querySelector('.mn-keep').disabled"))
        await pz.keyboard.press("Escape"); await pz.wait_for_timeout(400)
        check("the search results show it's kept, and the bar stops offering", await pz.evaluate("document.querySelector('.mu-station.on .mu-station-keep').classList.contains('done') && !document.querySelector('.mu-bar .mb-keep')"))
        await pz.click(".mu-stations.found .mu-station-add >> nth=0"); await pz.wait_for_timeout(300)
        check("find a station: + on any result keeps it too", await pz.evaluate("settings.radioStations.length===3 && settings.radioStations[2].name==='Night Jazz'"))
        check("find a station: added ones are marked", await pz.evaluate("[...document.querySelectorAll('.mu-station-add')].every(b=>b.disabled && b.classList.contains('done'))"))
        await pz.press(".mu-find-input", "Escape"); await pz.wait_for_timeout(300)
        check("Esc in a search goes back to your stations", await pz.evaluate("Music.isOpen() && !document.querySelector('.mu-stations.found') && !!document.querySelector('.mu-filters')"))
        await pz.fill(".mu-find-input", "failme"); await pz.press(".mu-find-input", "Enter"); await pz.wait_for_timeout(600)
        check("find a station: when the list can't be reached it says so", "Couldn’t reach the station list" in await pz.text_content(".mu-found"))
        await pz.click(".mu-find-clear"); await pz.wait_for_timeout(200)
        await pz.click(".mu-filter >> text=my stations"); await pz.wait_for_timeout(200)
        await pz.click(".mu-station-main:has-text('My Station')"); await pz.wait_for_timeout(500)
        await pz.keyboard.press("Escape"); await pz.wait_for_timeout(300)
        check("radio on the tile", "My Station" in await pz.text_content(".tile.music-tile"))
        # without Chrome's OK for radio-browser.info nothing is sent; Find asks for it
        pq=await b.new_page(viewport={"width":1440,"height":860}); errsq=[]
        pq.on("pageerror", lambda e: errsq.append(str(e)))
        await pq.add_init_script(INIT+"""window.__rbOK=false;window.__rbAsk=0;
          chrome.permissions.contains=async p=>p.origins&&p.origins.some(o=>o.includes('radio-browser'))?__rbOK:true;
          chrome.permissions.request=async p=>{if(p.origins&&p.origins.some(o=>o.includes('radio-browser'))){__rbAsk++;__rbOK=true}return true};""")
        await pq.route("**/*", route); await pq.goto(URL); await pq.wait_for_timeout(1300)
        n_rb=len(RB_CALLS)
        await pq.evaluate("Music.openPlayer('radio')"); await pq.wait_for_timeout(800)
        check("station list: nothing is sent before you say OK", len(RB_CALLS)==n_rb, RB_CALLS[n_rb:])
        check("station list: a one-line offer to turn logos and search on", "radio-browser.info" in await pq.text_content(".mu-rb-offer"))
        await pq.fill(".mu-find-input", "jazz"); await pq.press(".mu-find-input", "Enter"); await pq.wait_for_timeout(900)
        check("station list: Find asks Chrome, then searches", await pq.evaluate("__rbAsk")==1 and await pq.evaluate("document.querySelectorAll('.mu-stations.found .mu-station').length")==2)
        await pq.press(".mu-find-input", "Escape"); await pq.wait_for_timeout(900)
        check("station list: after the OK the offer goes and logos fill in", not await pq.query_selector(".mu-rb-offer") and await pq.evaluate("!!document.querySelector('.mu-station-logo')"))
        check("station list: no page errors", not errsq, errsq)
        await pq.close()
        # picking up where it left off (the player saved its queue; a new Start shows it before anything plays)
        pr=await b.new_page(viewport={"width":1440,"height":860})
        await pr.add_init_script(INIT+"""localStorage.setItem('metro:musicState',JSON.stringify({queue:[{id:'t0',path:'a/b/1.mp3',title:'Song 0',artist:'Aurora Fields',album:'Blue Hour',art:'',duration:121}],index:0,kind:'library',position:42,shuffle:false,repeat:'off',volume:1}));""")
        await pr.route("**/*", route); await pr.goto(URL); await pr.wait_for_timeout(1500)
        check("a new Start: the last song waits in the mini player and on the tile", "Song 0" in await pr.text_content("#music-mini") and "Paused" in await pr.text_content(".tile.music-tile"))
        await pr.close()
        await pz.evaluate("(()=>{const m=tiles.find(t=>t.type==='music');tiles=tiles.filter(t=>t!==m);commit()})()"); await pz.wait_for_timeout(600)
        await pz.reload(); await pz.wait_for_timeout(1300)
        check("delete the Music tile and it stays deleted", await pz.evaluate("!tiles.some(t=>t.type==='music')"))
        items=await pz.evaluate("(()=>{addMenu(100,100,null);const r=[...document.querySelectorAll('#ctx .ctx-item')].map(e=>e.textContent);hideMenu();return r})()")
        check("+ → Music brings it back", "Music" in items, items)
        await pz.evaluate("[...document.querySelectorAll('#ctx .ctx-item')]"); 
        await pz.evaluate("(()=>{addMenu(100,100,null);[...document.querySelectorAll('#ctx .ctx-item')].find(e=>e.textContent==='Music').click()})()"); await pz.wait_for_timeout(500)
        check("…and opens the player", await pz.evaluate("tiles.some(t=>t.type==='music') && Music.isOpen()"))
        check("no page errors (music)", not errsz, str(errsz))

        # ---- 1.23: terminal
        STUB23="""window.__opened=[];window.__windows=[];window.__bmAllowed=false;
          chrome.tabs={create:async o=>{__opened.push(o.url)},remove:async()=>{}};
          chrome.windows={create:async o=>{__windows.push(o.url)}};
          chrome.permissions.contains=async p=>p.permissions&&p.permissions.includes('bookmarks')?__bmAllowed:true;
          const _req=chrome.permissions.request;chrome.permissions.request=async p=>{if(p.permissions&&p.permissions.includes('bookmarks'))__bmAllowed=true;return _req(p)};
          chrome.bookmarks={getTree:async()=>[{id:'0',title:'',children:[
            {id:'1',title:'Bookmarks bar',children:[{id:'11',title:'Dev',children:[{id:'111',url:'https://github.com/',title:'GitHub'},{id:'112',url:'https://developer.mozilla.org/',title:'MDN Web Docs'}]},{id:'12',url:'https://news.ycombinator.com/',title:'Hacker News'}]},
            {id:'2',title:'Other bookmarks',children:[{id:'21',url:'https://example.org/recipes',title:'Recipes'}]}]}]};"""
        pq=await b.new_page(viewport={"width":1440,"height":860}); errsq=[]
        pq.on("pageerror", lambda e: errsq.append(str(e)))
        await pq.add_init_script(INIT+STUB23); await pq.route("**/*", route); await pq.goto(URL); await pq.wait_for_timeout(1200)
        async def term(cmd, wait=250):
            n=await pq.evaluate("document.querySelectorAll('#term-out .term-line').length")
            await pq.fill("#term-in", cmd); await pq.press("#term-in","Enter"); await pq.wait_for_timeout(wait)
            return await pq.evaluate(f"[...document.querySelectorAll('#term-out .term-line')].slice({n}+1).map(e=>e.textContent)")
        await pq.evaluate("document.activeElement.blur()")
        await pq.keyboard.press("Backquote"); await pq.wait_for_timeout(350)
        check("terminal: ` opens it, ready to type", await pq.evaluate("!document.querySelector('#term').hidden && document.activeElement.id==='term-in'"))
        check("terminal: the prompt starts at ~ (Start)", (await pq.text_content("#term-prompt")).strip()=="~ $")
        out=await term("ls")
        check("ls: lists Start's tiles and folders", any("Games/" in o and "Wikipedia" in o for o in out), out)
        out=await term("cd games")
        check("cd: any case works", (await pq.text_content("#term-prompt")).strip()=="~/Games $", await pq.text_content("#term-prompt"))
        out=await term("ls -l")
        check("ls -l: numbered", out[0].strip().startswith("1") and "Solitaire" in out[0], out[:2])
        await term("cd ..")
        await pq.fill("#term-in","cd ga"); await pq.press("#term-in","Tab"); await pq.wait_for_timeout(200)
        check("Tab completes a folder name", await pq.input_value("#term-in")=="cd Games/", await pq.input_value("#term-in"))
        await pq.fill("#term-in","")
        await pq.fill("#term-in","l"); await pq.press("#term-in","Tab"); await pq.wait_for_timeout(150)
        check("Tab completes a command", await pq.input_value("#term-in")=="ls ")
        await pq.fill("#term-in","")
        out=await term("cd Nope")
        check("cd: a clear message when there's no such folder", "No such folder or item: Nope" in out[0], out)
        out=await term("cd Wikipedia")
        check("cd: a site isn't a folder, with a hint", "Not a folder: Wikipedia" in out[0] and "open Wikipedia" in out[0], out)
        await pq.evaluate("window.__popups=[];window.open=(u,t)=>{__popups.push(u)}")
        out=await term("open wiki")
        check("open: opens a site by part of its name, in a new tab so the terminal stays", "Opening Wikipedia" in out[0] and (await pq.evaluate("location.href")).startswith("file:") and any(u and u.startswith("https://www.wikipedia.org") for u in await pq.evaluate("__popups")), (out, await pq.evaluate("__popups")))
        await pq.evaluate("""tiles.push({id:'tf',type:'folder',title:'Work Stuff',color:'#2d89ef',size:'medium',children:[
          {id:'tf1',type:'link',title:'Jira',url:'https://jira.example/',color:'#111',size:'medium',icon:{mode:'favicon'}},
          {id:'tf2',type:'link',title:'Wiki',url:'https://wiki.example/',color:'#111',size:'medium',icon:{mode:'favicon'}},
          {id:'tf3',type:'note',title:'Note',text:'# Plan\\n- [ ] **ship** it',color:'#e3a21a',size:'wide'}]});commit()""")
        await pq.wait_for_timeout(200)
        out=await term('cd "Work Stuff"')
        check("cd: quoted names with spaces", (await pq.text_content("#term-prompt")).strip()=="~/Work Stuff $")
        await term("cd ~"); out=await term("cd Work\\ Stuff")
        check("cd: backslash-space works too", (await pq.text_content("#term-prompt")).strip()=="~/Work Stuff $")
        out=await term("open 1")
        check("open: by number", "https://jira.example/" in await pq.evaluate("__popups"), out)
        await pq.evaluate("__opened.length=0")
        out=await term("open .")
        check("open .: every site in the folder", await pq.evaluate("__opened")==["https://jira.example/","https://wiki.example/"] and "Opening 2 sites" in out[0], (out, await pq.evaluate("__opened")))
        out=await term("open -w .")
        check("open -w .: in a new window", await pq.evaluate("__windows")==[["https://jira.example/","https://wiki.example/"]])
        out=await term("cat plan")
        check("cat: shows a note's text without the Markdown", out[:2]==["Plan","☐ ship it"], out)
        out=await term("pwd")
        check("pwd", out==["~/Work Stuff"], out)
        await term("cd ~"); out=await term("find jira")
        check("find: searches inside folders", any("Work Stuff/Jira" in o for o in out), out)
        out=await term("tree")
        check("tree: draws the folders", any("└──" in o or "├──" in o for o in out) and any("Jira" in o for o in out), out[:4])
        # Tab with names that have spaces; long listings scroll to the end
        await term("cd ~")
        for typed, want in [("cd Work S", "cd Work Stuff/"), ('cd "Work S', "cd Work Stuff/"), ("cat work stuff/pl", "cat work stuff/Plan")]:
            await pq.fill("#term-in", typed); await pq.press("#term-in", "Tab"); await pq.wait_for_timeout(150)
            got=await pq.input_value("#term-in")
            check(f"Tab with spaces: {typed!r}", got==want, got)
        await pq.fill("#term-in", "cd Work S"); await pq.press("#term-in", "Tab"); await pq.press("#term-in", "Enter"); await pq.wait_for_timeout(250)
        check("Tab then Enter goes into a folder with a space in its name", (await pq.text_content("#term-prompt")).strip()=="~/Work Stuff $")
        await pq.evaluate("const f=findTile('tf').tile;for(let i=0;i<70;i++)f.children.push({id:'lk'+i,type:'link',title:'Long list '+i,url:'https://l'+i+'.example/',color:'#111',size:'medium',icon:{mode:'favicon'}});commit()")
        for cmd in ["ls -l", "ls"]:
            await term(cmd, 400)
            check(f"long listing ({cmd}) scrolls to the end, inside the panel", await pq.evaluate("(()=>{const o=document.querySelector('#term-out');return o.scrollHeight>o.clientHeight && Math.abs(o.scrollTop+o.clientHeight-o.scrollHeight)<4 && o.getBoundingClientRect().bottom<=document.querySelector('#term').getBoundingClientRect().bottom+1})()"))
        await pq.evaluate("const f=findTile('tf').tile;f.children=f.children.filter(c=>!c.id.startsWith('lk'));commit()")
        await term("cd ~")
        out=await term("cd -")
        check("cd -: back to the last folder", (await pq.text_content("#term-prompt")).strip()=="~/Work Stuff $", out)
        # bookmarks
        out=await term("cd /bookmarks", 400)
        check("bookmarks: asks Chrome for permission the first time", await pq.evaluate("__bmAllowed===true"))
        check("bookmarks: then goes in", (await pq.text_content("#term-prompt")).strip()=="/bookmarks $", await pq.text_content("#term-prompt"))
        out=await term("ls")
        check("bookmarks: lists Chrome's bookmark folders", any("Bookmarks bar/" in o and "Other bookmarks/" in o for o in out), out)
        out=await term('cd "bookmarks bar/dev"')
        check("bookmarks: a path through folders", (await pq.text_content("#term-prompt")).strip()=="/bookmarks/Bookmarks bar/Dev $")
        await pq.evaluate("__opened.length=0")
        out=await term("open mdn")
        check("bookmarks: open a bookmark", "https://developer.mozilla.org/" in await pq.evaluate("__popups") and "Opening MDN Web Docs" in out[0], out)
        out=await term("cd ../../..")
        check("cd ..: past the top goes to /, which holds Start and bookmarks", (await pq.text_content("#term-prompt")).strip()=="/ $")
        out=await term("ls")
        check("/: start and bookmarks", any("start/" in o and "bookmarks/" in o for o in out), out)
        await term("cd ~")
        # read-only and unknown commands
        out=await term("rm -r Games")
        check("read-only: rm doesn't change anything", "only looks and opens" in out[0] and await pq.evaluate("tiles.some(t=>t.type==='folder'&&t.title==='Games')"), out)
        out=await term("lss")
        check("unknown command: did you mean", "command not found" in out[0] and "did you mean ls" in out[0], out)
        # history
        await pq.press("#term-in","ArrowUp")
        check("history: ↑ brings back the last command", await pq.input_value("#term-in")=="lss")
        await pq.press("#term-in","ArrowUp")
        check("history: and the one before", await pq.input_value("#term-in")=="rm -r Games")
        await pq.press("#term-in","ArrowDown"); await pq.press("#term-in","ArrowDown")
        check("history: ↓ back to an empty line", await pq.input_value("#term-in")=="")
        check("history: kept for next time", "lss" in await pq.evaluate("JSON.parse(localStorage.getItem('metro:termHistory'))"))
        # holiday extras
        out=await term("snow")
        check("snow: snow falls over Start", await pq.evaluate("!!document.querySelector('#snow')"))
        out=await term("snow")
        check("snow: again to stop it", not await pq.evaluate("!!document.querySelector('#snow')"))
        out=await term("countdown", 1300)
        check("countdown: to the New Year", ("until" in out[0] and ":" in out[0]) or "Happy New Year" in out[0], out)
        out=await term("fortune")
        check("fortune: a tip", out[0].startswith("🥠 "), out)
        out=await term("help")
        check("help: lists the commands", any(o.startswith("ls [-l]") for o in out) and any("snow, countdown, fortune" in o for o in out), out[:3])
        # opening and closing
        await pq.press("#term-in","Escape"); await pq.wait_for_timeout(350)
        check("Esc closes the terminal", await pq.evaluate("document.querySelector('#term').hidden"))
        await pq.click("#search"); await pq.keyboard.type(">"); await pq.wait_for_timeout(350)
        check("> in the search box opens it", await pq.evaluate("!document.querySelector('#term').hidden") and await pq.input_value("#search")=="")
        await term("exit", 350)
        check("exit closes it", await pq.evaluate("document.querySelector('#term').hidden"))
        items=await pq.evaluate("(()=>{addMenu(100,100,null);const r=[...document.querySelectorAll('#ctx .ctx-item')].map(e=>e.textContent);hideMenu();return r})()")
        check("terminal: in the + menu", "Terminal" in items, items)
        await pq.evaluate("document.activeElement.blur()"); await pq.keyboard.type("wiki"); await pq.wait_for_timeout(200)
        check("terminal: closed, typing still searches", await pq.input_value("#search")=="wiki")
        check("no page errors (terminal)", not errsq, str(errsq))

        # ---- 1.21: save open tabs
        TABS_STUB="""window.__removed=[];window.__permRemoved=[];chrome.permissions.remove=async p=>{__permRemoved.push(p);return true};
          chrome.windows={getCurrent:async()=>({id:1}),getAll:async()=>[
            {id:2,incognito:false,tabs:[{id:21,url:'https://news.example.org/a',title:'Story A',groupId:-1},{id:22,url:'chrome://settings/',title:'Settings',groupId:-1}]},
            {id:1,incognito:false,tabs:[{id:11,url:'https://www.wikipedia.org/',title:'Wikipedia',groupId:-1},{id:12,url:'https://docs.example.com/spec',title:'Spec doc',groupId:5},{id:13,url:'https://docs.example.com/plan',title:'Plan',groupId:5},
              {id:14,url:'https://mail.example.com/',title:'Mail',groupId:-1},{id:15,url:'https://mail.example.com/',title:'Mail again',groupId:-1},{id:16,url:'chrome://newtab/',title:'New Tab',groupId:-1}]},
            {id:3,incognito:true,tabs:[{id:31,url:'https://secret.example.com/',title:'Secret',groupId:-1}]}]};
          chrome.tabGroups={query:async()=>[{id:5,title:'Work',color:'green'}]};
          chrome.tabs={remove:async ids=>{__removed.push(...ids)}};"""
        pt=await b.new_page(viewport={"width":1440,"height":860}); errst=[]
        pt.on("pageerror", lambda e: errst.append(str(e)))
        await pt.add_init_script(INIT+TABS_STUB); await pt.route("**/*", route); await pt.goto(URL); await pt.wait_for_timeout(1200)
        items=await pt.evaluate("(()=>{addMenu(100,100,null);const r=[...document.querySelectorAll('#ctx .ctx-item')].map(e=>e.textContent);hideMenu();return r})()")
        check("tabs: Save open tabs in the + menu", "Save open tabs" in items, items)
        await pt.evaluate("openTabsImport(null)"); await pt.wait_for_timeout(400)
        check("tabs: asks for the tabs and tab groups permissions", await pt.evaluate("__perm.some(p=>p.permissions&&p.permissions.includes('tabs')&&p.permissions.includes('tabGroups'))"))
        check("tabs: gives them back right after reading", await pt.evaluate("__permRemoved.some(p=>p.permissions&&p.permissions.includes('tabs'))"))
        check("tabs: the band opens", await pt.evaluate("!document.querySelector('#tabs-overlay').hidden"))
        titles=await pt.evaluate("[...document.querySelectorAll('#tabs-tree .bm-title')].map(e=>e.textContent)")
        check("tabs: this window first, groups kept, Chrome pages, private windows and repeats left out", titles==["This window","Wikipedia","Work","Spec doc","Plan","Mail","Window 1","Story A"], titles)
        check("tabs: a tab already on Start is unticked and marked", await pt.evaluate("tabsState.selected.has('t11')")==False and "already on Start" in await pt.text_content("#tabs-tree"))
        check("tabs: folder named after the date", (await pt.input_value("#tabs-name")).startswith("Tabs · "), await pt.input_value("#tabs-name"))
        check("tabs: close tabs is off by default", not await pt.is_checked("#tabs-close"))
        check("tabs: button counts the tabs", await pt.text_content("#tabs-save")=="Save 4 tabs", await pt.text_content("#tabs-save"))
        n0=await pt.evaluate("tiles.length")
        await pt.click("#tabs-save"); await pt.wait_for_timeout(300)
        f=await pt.evaluate("(()=>{const f=tiles[tiles.length-1];const s=x=>({t:x.title,type:x.type,c:x.color,k:(x.children||[]).map(s)});return s(f)})()")
        check("tabs: one folder with a folder per window", await pt.evaluate("tiles.length")==n0+1 and [k['t'] for k in f['k']]==["This window","Window 1"], f)
        check("tabs: the tab group is a folder with its name and color", f['k'][0]['k'][0]['t']=="Work" and f['k'][0]['k'][0]['c']=="#00a300" and [x['t'] for x in f['k'][0]['k'][0]['k']]==["Spec doc","Plan"], f['k'][0])
        check("tabs: tiles in tab order", [x['t'] for x in f['k'][0]['k']]==["Work","Mail"] and [x['t'] for x in f['k'][1]['k']]==["Story A"], f)
        check("tabs: tabs left open unless asked", await pt.evaluate("__removed.length")==0)
        check("tabs: toast with Undo", "Saved 4 tabs" in await pt.text_content("#toast"), await pt.text_content("#toast"))
        await pt.click("#toast button >> text=Undo"); await pt.wait_for_timeout(200)
        check("tabs: Undo removes the folder", await pt.evaluate("tiles.length")==n0)
        await pt.evaluate("openTabsImport(null)"); await pt.wait_for_timeout(400)
        await pt.click("#tabs-tree .bm-folder >> nth=-1 >> input"); await pt.wait_for_timeout(100)
        await pt.fill("#tabs-name","Research"); await pt.check("#tabs-close")
        await pt.click("#tabs-save"); await pt.wait_for_timeout(300)
        f=await pt.evaluate("(()=>{const f=tiles[tiles.length-1];return [f.title,f.children.map(c=>c.title)]})()")
        check("tabs: one window's tabs go straight in the folder, with your name", f==["Research",["Work","Mail"]], f)
        check("tabs: Close these tabs closes just the saved ones", sorted(await pt.evaluate("__removed"))==[12,13,14], await pt.evaluate("__removed"))
        await pt.evaluate("tiles.push({id:'fx',type:'folder',title:'Inbox',color:'#2d89ef',size:'medium',children:[]});commit();openTabsImport('fx')"); await pt.wait_for_timeout(400)
        await pt.click("#tabs-save"); await pt.wait_for_timeout(300)
        check("tabs: from inside a folder, saved there", await pt.evaluate("findTile('fx').tile.children.length")==1)
        check("no page errors (save open tabs)", not errst, str(errst))

        # ---- 1.20: What's new, once per update, and a welcome on a new install
        async def news_page(seen, tiles_saved, version="1.20.0"):
            pg=await b.new_page(viewport={"width":1440,"height":860}); errs=[]
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pre="if(!sessionStorage.getItem('once')){sessionStorage.setItem('once','1');"
            pre+=("localStorage.setItem('metro:seenVersion',JSON.stringify(%s));" % json.dumps(seen)) if seen else "localStorage.removeItem('metro:seenVersion');"
            pre+=("localStorage.setItem('metro:tiles','[]');" if tiles_saved else "")+"}"
            await pg.add_init_script(INIT.replace("version:'test'",f"version:'{version}'").replace("if(!localStorage.getItem('metro:seenVersion'))","if(false)")+pre)
            await pg.route("**/*", route); await pg.goto(URL); await pg.wait_for_timeout(1300)
            return pg, errs
        pn, errsn = await news_page("1.19.0", True)
        check("what's new: shows after an update", await pn.evaluate("!document.querySelector('#wn-overlay').hidden"))
        check("what's new: lists this version's news", await pn.evaluate("document.querySelectorAll('#wn-list .wn-item').length")==4)
        check("what's new: title", "What’s new" in await pn.text_content("#wn-title"))
        await pn.click("#wn-ok"); await pn.wait_for_timeout(200)
        check("what's new: Got it closes it", await pn.evaluate("document.querySelector('#wn-overlay').hidden"))
        await pn.wait_for_timeout(1500) # let the file:// page's localStorage write land before reloading (the extension uses chrome.storage)
        await pn.reload(); await pn.wait_for_timeout(1300)
        check("what's new: only once", await pn.evaluate("document.querySelector('#wn-overlay').hidden"))
        await pn.evaluate("openSettings()"); await pn.wait_for_timeout(250)
        await pn.click("#set-whatsnew"); await pn.wait_for_timeout(250)
        check("what's new: link in Personalize", await pn.evaluate("!document.querySelector('#wn-overlay').hidden"))
        await pn.click("#wn-list .wn-item >> nth=2 >> .link-btn"); await pn.wait_for_timeout(500)
        check("what's new: Show me opens the right place", await pn.evaluate("document.querySelector('#settings').classList.contains('open')"))
        check("no page errors (what's new)", not errsn, str(errsn))
        pw, errsw = await news_page(None, False)
        check("welcome: a new install gets a welcome", "Welcome" in await pw.text_content("#wn-title") and await pw.evaluate("!document.querySelector('#wn-overlay').hidden"))
        pu, errsu = await news_page("1.20.0", True)
        check("what's new: nothing new, nothing shown", await pu.evaluate("document.querySelector('#wn-overlay').hidden"))
        pk, errsk = await news_page("1.18.0", True)
        check("what's new: skipped versions merge (no older news, still this one's)", await pk.evaluate("document.querySelectorAll('#wn-list .wn-item').length")==4)
        p21, e21 = await news_page("1.20.0", True, "1.21.0")
        check("what's new 1.21: just this version's news", await p21.evaluate("[...document.querySelectorAll('#wn-list .wn-item strong')].map(e=>e.textContent)")==["Save your open tabs","Windows and tab groups come along","Close them in one go"])
        p22, e22 = await news_page("1.19.0", True, "1.21.0")
        check("what's new: skipped 1.20 is merged in, newest first, at most 6", (await p22.evaluate("[...document.querySelectorAll('#wn-list .wn-item strong')].map(e=>e.textContent)"))[:4]==["Save your open tabs","Windows and tab groups come along","Close them in one go","Alarms for your notes"] and await p22.evaluate("document.querySelectorAll('#wn-list .wn-item').length")==6)
        p23, e23 = await news_page("1.21.0", True, "1.22.1")
        check("what's new 1.22: all six new things", await p23.evaluate("[...document.querySelectorAll('#wn-list .wn-item strong')].map(e=>e.textContent)")==["Format your notes","Dates and places in notes","More room to write","Open a whole folder","Recently closed tabs","Keyboard shortcuts"])
        await p23.click("#wn-list .wn-item >> nth=0 >> .link-btn"); await p23.wait_for_timeout(600)
        check("what's new 1.22: Show me opens a sample note, big, with the formatting help", await p23.evaluate("!document.querySelector('#nx-overlay').hidden && !document.querySelector('#nx-help').hidden && document.querySelectorAll('#nx-preview .md-check').length===3"))
        p24, e24 = await news_page("1.22.1", True, "1.23.0")
        check("what's new 1.23: the terminal and the holiday extras", await p24.evaluate("[...document.querySelectorAll('#wn-list .wn-item strong')].map(e=>e.textContent)")==["Type commands for your tiles and bookmarks","Holiday extras in the terminal"])
        await p24.click("#wn-list .wn-item >> nth=0 >> .link-btn"); await p24.wait_for_timeout(700)
        check("what's new 1.23: Show me opens the terminal with help", await p24.evaluate("!document.querySelector('#term').hidden && document.querySelector('#term-out').textContent.includes('ls [-l]')"))
        p25, e25 = await news_page("1.23.1", True, "1.24.0")
        p27, e27 = await news_page("1.24.1", True, "1.25.0")
        check("what's new 1.25: lyrics, covers and Add a station", await p27.evaluate("[...document.querySelectorAll('#wn-list .wn-item strong')].map(e=>e.textContent)")==["Synced lyrics","Covers for every album","A new Add a station"])
        p26, e26 = await news_page("1.24.0", True, "1.24.1")
        check("what's new 1.24.1: station search and logos", await p26.evaluate("[...document.querySelectorAll('#wn-list .wn-item strong')].map(e=>e.textContent)")==["Find any station","Logos and colours for your stations"])
        check("what's new 1.24: the music player", await p25.evaluate("[...document.querySelectorAll('#wn-list .wn-item strong')].map(e=>e.textContent)")==["Your music, Zune style","Keeps playing when you leave Start","Internet radio"])
        check("no page errors (welcome)", not (errsw or errsu or errsk or e21 or e22 or e23 or e24 or e25 or e26 or e27), str(errsw+errsu+errsk+e21+e22+e23+e24+e25+e26+e27))

        await b.close()
    print(f"\n{sum(ok for _,ok in results)}/{len(results)} passed")
asyncio.run(main())
sys.exit(0 if all(ok for _, ok in results) else 1)
