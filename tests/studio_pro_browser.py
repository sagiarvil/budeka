import functools,threading,socketserver,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent
sys.path.insert(0,str(ROOT))
from serve_budeka import StudioHandler
with socketserver.TCPServer(('127.0.0.1',0),functools.partial(StudioHandler,directory=str(ROOT))) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        browser=p.chromium.launch(headless=True,args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':1200,'height':800})
        page.goto(f'http://127.0.0.1:{server.server_address[1]}/index.html')
        page.wait_for_selector('.studio-nav')
        assert page.evaluate('()=>BudekaPro.availability()')
        info=page.evaluate("""async()=>{const T=THREE,a=BUDEKAAppInstance;const root=new T.Group();root.add(new T.Mesh(new T.BoxGeometry(.5,.5,.5),new T.MeshStandardMaterial({color:0xe0b890})));const bytes=await new Promise((res,rej)=>new ThreeExporters.GLTFExporter().parse(root,res,rej,{binary:true}));const file=new File([bytes],'test.glb',{type:'model/gltf-binary'});const m=await BudekaPro.importFile(file,a.store);if(m.w!==500||m.h!==500||m.d!==500||!m.assetGLB)throw Error('GLB dimensions');a.scene3d.rebuildScene();const mesh=a.scene3d.moduleMeshes.get(m.id);if(!mesh.children.length)throw Error('GLB not mounted');const scene=new T.Scene();scene.add(root);const light=new T.DirectionalLight(0xffffff,3);light.position.set(2,4,3);scene.add(light);const camera=new T.PerspectiveCamera(45,1,.1,20);camera.position.set(1,1,2);camera.lookAt(0,0,0);const r=await BudekaPro.trace({scene,rootGroup:root,camera,renderer:{toneMappingExposure:1}},{width:64,height:64,samples:2});const image=new Image();image.src=r.uri;await image.decode();const c=document.createElement('canvas');c.width=64;c.height=64;const ctx=c.getContext('2d');ctx.drawImage(image,0,0);const data=ctx.getImageData(0,0,64,64).data;let min=255,max=0;for(let i=0;i<data.length;i+=4){min=Math.min(min,data[i]);max=Math.max(max,data[i]);}return {samples:r.samples,width:image.naturalWidth,range:max-min};}""")
        room_render=page.evaluate("""async()=>{const a=BUDEKAAppInstance,p=ADekoWizards.buildEmptyRoomProject({name:'Render acceptance',width:3600,depth:3000,height:2700,thickness:150});const m=ADekoWizards.createModuleFromCatalog('base_2d_80',{x:1500,y:150,wallId:p.walls[0].id});p.modules.push(m);a.store.loadProjectObject(p);a.setViewMode('3d');a.scene3d.rebuildScene();a.scene3d.setCameraPreset('iso');a.scene3d._updateWallCutaways();const r=await BudekaPro.trace(a.scene3d,{width:128,height:72,samples:2});return {samples:r.samples,contrast:r.contrast,width:r.width,height:r.height};}""")
        assert room_render['samples']>=2 and room_render['contrast']>2 and room_render['width']==128,room_render
        print('PASS: actual room with cabinet physical render',room_render)
        scene_data=page.evaluate("""async()=>{const a=BUDEKAAppInstance,room=a.store.rooms[0],b=BudekaCycles.build(a.scene3d,a.store.project,room,320,180);try{const raw=await new ThreeExporters.GLTFExporter().parseAsync(b.scene,{binary:true,trs:true});const d=new DataView(raw),n=d.getUint32(12,true),j=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,20,n)));return {meshes:j.meshes.length,cameras:j.cameras.length,bytes:raw.byteLength,ceiling:j.nodes.some(n=>n.name==='BUDEKA_RENDER_CEILING'),transformed:j.nodes.some(n=>n.mesh!==undefined&&n.translation?.some(v=>Math.abs(v)>.01))};}finally{b.dispose();}}""")
        assert scene_data['meshes']>5 and scene_data['cameras']==1 and scene_data['ceiling'] and scene_data['transformed'],scene_data
        print('PASS: real interior GLB scene and camera exported for Cycles',scene_data)
        library=page.evaluate("""async()=>{const T=THREE,root=new T.Group();root.add(new T.Mesh(new T.BoxGeometry(.3,.3,.3),new T.MeshStandardMaterial({color:0xeeeeee})));const bytes=await new Promise((res,rej)=>new ThreeExporters.GLTFExporter().parse(root,res,rej,{binary:true}));const file=new File([bytes],'sample.glb',{type:'model/gltf-binary'});const v={file:'sample.glb',manufacturer:'Test fixture only',sku:'TEST',name:'Test model',category:'Test',source:'https://example.com/test',license:'Synthetic test asset',permissionConfirmed:true};const a=await BudekaAssetLibrary.importBatch([file],[v]);const b=await BudekaAssetLibrary.importBatch([file],[v]);const rows=await BudekaAssetLibrary.list();return {added:a.added,duplicates:b.duplicates,w:rows[0].w,preview:rows[0].preview.startsWith('data:image/png;base64,')};}""")
        assert library=={'added':1,'duplicates':1,'w':300,'preview':True},library
        assert info['samples']>=2 and info['width']==64 and info['range']>10,info
        print('PASS: real GLB parse/mount and non-uniform physical GPU samples',info)
        browser.close()
    server.shutdown()
