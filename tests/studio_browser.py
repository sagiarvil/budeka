import functools,http.server,threading,socketserver
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent
handler=functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(ROOT))
with socketserver.TCPServer(('127.0.0.1',0),handler) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=['--use-gl=angle','--use-angle=swiftshader'])
        page=browser.new_page(viewport={'width':1440,'height':900},accept_downloads=True)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('dialog',lambda d:d.accept())
        page.goto(f'http://127.0.0.1:{server.server_address[1]}/index.html')
        page.wait_for_selector('.studio-nav')
        page.get_by_role('button',name='4 duvar / yeni oda').click()
        page.locator('#wiz-w').fill('1400.5')
        page.locator('#wiz-d').fill('1850.5')
        page.locator('#wiz-t').fill('80.5')
        page.get_by_role('button',name='Odayı Oluştur').click()
        assert page.evaluate('()=>BUDEKAAppInstance.store.project.walls.length===4 && BUDEKAAppInstance.store.project.modules.length===0')
        page.get_by_role('button',name='Kısayollar',exact=True).click()
        assert page.locator('#studio-shortcuts').is_visible()
        page.locator('#studio-shortcuts').get_by_role('button',name='Kapat').click()
        page.evaluate("""async()=>{const a=BUDEKAAppInstance;const id=await BudekaArchive.save(a.store.project);const backup=await BudekaArchive.get(id);if(backup.walls.length!==4)throw Error('Archive');a.store.select('wall',a.store.project.walls[0].id);a.store.addLinkedDimensions();if(!a.store.project.dimensions[0].link)throw Error('Dimension');a.setViewMode('3d');}""")
        page.wait_for_timeout(250)
        png=page.evaluate("""()=>{const a=BUDEKAAppInstance;if(!a.scene3d)throw Error('WebGL missing');const uri=a.scene3d.captureSnapshotPNG(1,1920,1080);const b=atob(uri.split(',')[1]);const n=i=>((b.charCodeAt(i)<<24)>>>0)+(b.charCodeAt(i+1)<<16)+(b.charCodeAt(i+2)<<8)+b.charCodeAt(i+3);return [n(16),n(20)];}""")
        assert png==[1920,1080],png
        assert not errors,errors
        browser.close()
    server.shutdown()
print('PASS: actual browser room wizard, shortcut dialog, archive, linked dimension, WebGL PNG')
