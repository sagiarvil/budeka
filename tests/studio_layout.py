import functools,http.server,threading,socketserver
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent
with socketserver.TCPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(ROOT))) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=['--use-gl=angle','--use-angle=swiftshader'])
        page=browser.new_page()
        page.goto(f'http://127.0.0.1:{server.server_address[1]}/index.html')
        page.wait_for_selector('.studio-nav')
        for w,h in [(1440,900),(1280,720),(1024,768),(800,600),(390,844)]:
            page.set_viewport_size({'width':w,'height':h})
            page.evaluate("()=>BUDEKAAppInstance.toggleRightPanel('properties',true)")
            page.wait_for_timeout(200)
            result=page.evaluate("""()=>{const box=s=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return {x:r.x,y:r.y,r:r.right,b:r.bottom,w:r.width,h:r.height,visible:r.width>0&&r.height>0&&getComputedStyle(e).display!=='none'}};const a=box('.center-stage'),b=box('.right-panel'),c=box('.studio-sidebar');const overlap=(a,b)=>a.visible&&b.visible&&Math.min(a.r,b.r)-Math.max(a.x,b.x)>1&&Math.min(a.b,b.b)-Math.max(a.y,b.y)>1;return {overlap:overlap(a,b)||overlap(a,c)||overlap(b,c),width:a.w,height:a.h,scroll:document.documentElement.scrollWidth>innerWidth+1}}""")
            assert not result['overlap'] and not result['scroll'] and result['width']>100 and result['height']>80,(w,h,result)
        browser.close()
    server.shutdown()
print('PASS: five viewport sizes, dock separation, no document overflow')
