"""Real provider model -> local GLB -> actual project -> native Cycles PNG.
No synthetic replacement if the provider or render is unavailable."""
import functools,threading,socketserver,sys,json,hashlib,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT))
import studio_assets
from serve_budeka import StudioHandler
rows=studio_assets.catalogue(refresh=True)
candidates=[r for r in rows if r['id'].lower() in ('armchair_01','sofa_02','wooden_chair','wooden_chair_01')]
assert candidates,'No expected genuine furniture asset in provider catalogue'
errors=[]
with socketserver.TCPServer(('127.0.0.1',0),functools.partial(StudioHandler,directory=str(ROOT))) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':1280,'height':800})
        page.set_default_timeout(120000)
        page.goto(f'http://127.0.0.1:{server.server_address[1]}/index.html')
        page.wait_for_selector('.studio-nav')
        result=None
        for candidate in candidates:
            try:
                row=studio_assets.install(candidate['id'])
                path=studio_assets.model_path(row['hash'])
                assert hashlib.sha256(path.read_bytes()).hexdigest()==row['hash']
                result=page.evaluate("""async r=>{const a=BUDEKAAppInstance,p=ADekoWizards.buildEmptyRoomProject({name:'Real model acceptance',width:5000,depth:4000,height:2700,thickness:150});a.store.loadProjectObject(p);const m=await BudekaPro.importReference(r,a.store);if(!m.assetRef||m.assetGLB)throw Error('Model not referenced');a.setViewMode('3d');a.setRenderMode('render');await BudekaPro.waitForAssets(a.scene3d,a.store.project);let vertices=0;const mesh=a.scene3d.moduleMeshes.get(m.id);mesh.traverse(o=>{if(o.isMesh)vertices+=o.geometry.attributes.position.count;});if(vertices<100)throw Error('Model has insufficient real geometry');const render=await BudekaCycles.render(a.scene3d,a.store.project,{room:a.store.rooms[0],width:320,height:180,samples:8});const png=await fetch(render.uri).then(r=>r.blob());const data=await new Promise((res,rej)=>{const f=new FileReader();f.onload=()=>res(f.result);f.onerror=rej;f.readAsDataURL(png);});return {name:m.name,hash:m.assetRef,vertices,width:m.w,depth:m.d,height:m.h,contrast:render.contrast,png:data.split(',')[1]};}""",row)
                break
            except Exception as e:errors.append(candidate['id']+': '+str(e))
        assert result,errors
        out=ROOT/'acceptance-output';out.mkdir(exist_ok=True)
        (out/'cycles-real-interior.png').write_bytes(base64.b64decode(result.pop('png')))
        (out/'evidence.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
        print('PASS: REAL SOURCE ASSET, GEOMETRY AND CYCLES PNG',result)
        browser.close()
    server.shutdown()
