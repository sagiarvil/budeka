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
        page.set_viewport_size({'width':1440,'height':900})
        page.evaluate("""()=>{
          const a=BUDEKAAppInstance;
          const project=ADekoWizards.buildEmptyRoomProject({name:'Ölçüm kontrolü',width:4500,depth:3800,height:2700,thickness:150});
          project.columns.push({id:'test-column',x:1200,y:900,w:1000,d:800,h:1100});
          a.store.loadProjectObject(project);
          a.store.setUI({snapEnabled:true,orthoEnabled:false});
          a.setViewMode('2d');
        }""")
        page.locator('#cad-canvas-2d').wait_for()
        page.evaluate('()=>BUDEKAAppInstance.canvas2d.fitView()')
        measure=page.locator('.studio-actionbar [data-tool="measure"]')
        measure.click()
        points=page.evaluate("""()=>[1000,2000].map(x=>{
          const c=BUDEKAAppInstance.canvas2d,p=c.worldToScreen(x,2300),r=c.canvas.getBoundingClientRect();
          return [r.left+p.x,r.top+p.y];
        })""")
        page.mouse.click(*points[0])
        page.mouse.move(*points[1])
        page.keyboard.type('1000')
        page.keyboard.press('Enter')
        measured=page.evaluate("""()=>{
          const d=BUDEKAAppInstance.store.project.dimensions[0];
          return d && Math.hypot(d.x2-d.x1,d.y2-d.y1);
        }""")
        assert measured is not None and abs(measured-1000)<0.01, measured
        page.get_by_role('button',name='Gelişmiş araçlar',exact=True).click()
        page.locator('.studio-actionbar [data-view="3d"]').click()
        page.locator('#scene-3d-mount canvas').wait_for()
        page.wait_for_function('()=>!BUDEKAAppInstance.scene3d._needsRender')
        idle=page.evaluate("""()=>new Promise(resolve=>{
          const renderer=BUDEKAAppInstance.scene3d.renderer;
          const frame=renderer.info.render.frame;
          requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(renderer.info.render.frame===frame)));
        })""")
        assert idle, 'Static 3D scenes should not render continuously'
        before=page.locator('.center-stage').bounding_box()
        page.locator('#studio-fullscreen').click()
        assert page.locator('body.studio-focus.studio-advanced').count()==1
        after=page.locator('.center-stage').bounding_box()
        assert after['width']>before['width'] and after['width']>=page.viewport_size['width']*0.95,(before,after)
        page.get_by_role('button',name='Model özellikleri',exact=True).click()
        assert page.locator('#right-panel').is_visible()
        page.get_by_role('button',name='Model özellikleri',exact=True).click()
        assert not page.locator('#right-panel').is_visible()
        measure.click()
        assert page.evaluate('()=>BUDEKAAppInstance.store.ui.viewMode')=='3d'
        points=page.evaluate("""()=>{
          const s=BUDEKAAppInstance.scene3d;
          s.autoCutawayWalls=false;
          s.controls.target.set(1.7,.55,1.3);
          s.camera.position.set(1.7,3.4,3.3);
          s.controls.update();
          s.camera.updateMatrixWorld();
          const r=s.renderer.domElement.getBoundingClientRect();
          return [1.204,2.196].map(x=>{
            const p=new THREE.Vector3(x,1.1,1.696).project(s.camera);
            return [r.left+(p.x+1)*r.width/2,r.top+(1-p.y)*r.height/2];
          });
        }""")
        page.mouse.click(*points[0])
        page.mouse.click(*points[1])
        readout=page.locator('.studio-measure-3d').inner_text()
        assert readout=='1.000 mm (100 cm)', readout
        page.mouse.wheel(0,-120)
        assert page.locator('.studio-measure-3d').inner_text()==readout
        page.keyboard.press('Escape')
        page.wait_for_function("()=>!document.body.classList.contains('studio-focus')")
        assert page.locator('.studio-nav').is_visible()
        print('PASS: 2D plan dimension and 3D snapped dimension are both 1000 mm; advanced fullscreen and inspector verified')
        browser.close()
    server.shutdown()
print('PASS: five viewport sizes, dock separation, no document overflow')
