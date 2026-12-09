(function(g){'use strict';
const MAX_ENCODED=1800000;
const MAX_FILE_TRIANGLES=500_000,MAX_REFERENCE_TRIANGLES=1_000_000;
const cache=new Map(),pending=new Map(),failed=new Map();
const api=()=>{if(!g.BudekaProVendor)throw Error('Pro GPU paketi kurulu değil. Terminal: python3 serve_budeka.py --prepare-pro');return g.BudekaProVendor;};
const decode=s=>{const b=atob(s),a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a.buffer;};
function validateGLB(buffer){
  if(!(buffer instanceof ArrayBuffer)||buffer.byteLength<20||buffer.byteLength>32*1024*1024)throw Error('GLB dosyası 32 MB sınırını aşıyor veya geçersiz');
  const d=new DataView(buffer);if(d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2||d.getUint32(8,true)!==buffer.byteLength)throw Error('Geçersiz GLB 2.0');
  const len=d.getUint32(12,true);if(d.getUint32(16,true)!==0x4e4f534a||len<2||20+len>buffer.byteLength)throw Error('Geçersiz GLB JSON bölümü');
  const doc=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,20,len)));
  if((doc.extensionsRequired||[]).some(x=>['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(x)))throw Error('Sıkıştırılmış GLB desteklenmiyor; standart GLB dışa aktarın');
  if([...(doc.buffers||[]),...(doc.images||[])].some(x=>x.uri))throw Error('Yalnızca dış dosya bağımlılığı olmayan GLB kabul edilir');
  if((doc.nodes||[]).length>3000)throw Error('Model düğüm sınırı aşıldı');return doc;
}
function bakeReferenceSkin(mesh){
  const geometry=mesh.geometry.clone(),positions=geometry.getAttribute('position');
  const vertex=new g.THREE.Vector3();
  for(let i=0;i<positions.count;i++){
    mesh.getVertexPosition(i,vertex);
    positions.setXYZ(i,vertex.x,vertex.y,vertex.z);
  }
  geometry.deleteAttribute('skinIndex');
  geometry.deleteAttribute('skinWeight');
  geometry.deleteAttribute('tangent');
  geometry.morphAttributes={};
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const baked=new g.THREE.Mesh(geometry,mesh.material);
  baked.name=mesh.name;
  baked.position.copy(mesh.position);
  baked.quaternion.copy(mesh.quaternion);
  baked.scale.copy(mesh.scale);
  for(const child of [...mesh.children])baked.add(child);
  mesh.parent.add(baked);
  mesh.removeFromParent();
}
async function load(buffer,reference=false){
  const {GLTFLoader}=api();validateGLB(buffer);
  const manager=new g.THREE.LoadingManager();manager.setURLModifier(url=>{if(!/^(blob:|data:)/.test(url))throw Error('Harici model kaynağı engellendi');return url;});
  const model=(await new GLTFLoader(manager).parseAsync(buffer,'')).scene;model.updateMatrixWorld(true);
  const maxTriangles=reference?MAX_REFERENCE_TRIANGLES:MAX_FILE_TRIANGLES,skinned=[];
  let triangles=0;model.traverse(o=>{if(o.isInstancedMesh||(!reference&&o.isSkinnedMesh))throw Error('Animasyonlu / instanced model desteklenmiyor');if(o.isSkinnedMesh)skinned.push(o);if(o.isMesh){const a=o.geometry.index?.count||o.geometry.attributes.position?.count||0;triangles+=a/3;}});
  if(!triangles||triangles>maxTriangles)throw Error('Model üçgen sınırı: '+maxTriangles.toLocaleString('tr-TR'));
  for(const mesh of skinned)bakeReferenceSkin(mesh);
  model.updateMatrixWorld(true);
  const box=new g.THREE.Box3().setFromObject(model),size=box.getSize(new g.THREE.Vector3());
  const minimum=reference?0.00005:0.001;
  if(![size.x,size.y,size.z].every(x=>Number.isFinite(x)&&x>minimum&&x<100))throw Error('Geçersiz GLB boyutu; model metre biriminde olmalı');
  const normalized=new g.THREE.Group();normalized.add(model);model.position.x-=box.min.x+size.x/2;model.position.y-=box.min.y;model.position.z-=box.min.z;
  return {root:normalized,size};
}
function disposeModel(m){const gs=new Set(),ms=new Set(),ts=new Set();m.root.traverse(o=>{if(o.geometry)gs.add(o.geometry);for(const mat of (Array.isArray(o.material)?o.material:[o.material]))if(mat){ms.add(mat);for(const v of Object.values(mat))if(v?.isTexture)ts.add(v);}});for(const x of gs)x.dispose();for(const x of ms)x.dispose();for(const x of ts)x.dispose();}
function remember(key,model){if(cache.size>=96){disposeModel(model);throw Error('96 farklı aktif model sınırı; projeyi kaydedip yeniden açın');}cache.set(key,model);}
async function inspectFile(file){api();if(!file||file.size>1350000)throw Error('GLB en fazla 1,35 MB');const buffer=await file.arrayBuffer(),model=await load(buffer);let renderer;try{const T=g.THREE,scene=new T.Scene(),cam=new T.PerspectiveCamera(35,1.5,.001,200),radius=model.size.length()/2;scene.background=new T.Color('#f4f6f5');scene.add(model.root);const center=new T.Vector3(0,model.size.y/2,model.size.z/2);cam.position.copy(center).add(new T.Vector3(1,.8,1.4).normalize().multiplyScalar(Math.max(.1,radius*4)));cam.lookAt(center);scene.add(new T.HemisphereLight(0xffffff,0xbab8b2,2));const light=new T.DirectionalLight(0xffffff,2);light.position.set(2,4,3);scene.add(light);renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(240,160,false);renderer.render(scene,cam);const preview=renderer.domElement.toDataURL('image/png');const fingerprint=Array.from(new Uint8Array(await g.crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('');return {fingerprint,w:Math.round(model.size.x*10000)/10,d:Math.round(model.size.z*10000)/10,h:Math.round(model.size.y*10000)/10,preview};}finally{renderer?.dispose();renderer?.forceContextLoss();disposeModel(model);}}
async function importFile(file,store,metadata=null){
  api();if(!file||file.size>1350000)throw Error('GLB dosyası en fazla 1,35 MB olmalı');
  const buffer=await file.arrayBuffer();validateGLB(buffer);
  const bytes=new Uint8Array(buffer);let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  const encoded=btoa(binary);
  const existing=new Set((store.project.modules||[]).map(m=>m.assetGLB).filter(Boolean));existing.add(encoded);if(existing.size>12)throw Error('En fazla 12 farklı gömülü model destekleniyor');if([...existing].reduce((s,v)=>s+v.length,0)>MAX_ENCODED)throw Error('Yerel gömülü model kapasitesi doldu; daha küçük GLB kullanın');
  let model=cache.get(encoded);if(!model){model=await load(buffer);remember(encoded,model);}
  const w=Math.round(model.size.x*10000)/10,d=Math.round(model.size.z*10000)/10,h=Math.round(model.size.y*10000)/10;
  const candidates=(store.rooms||[]).filter(r=>r.netPolygon);
  let pos=null;
  for(const r of candidates){const poly=r.netPolygon;const x=r.centroid.x,y=r.centroid.y-d/2;
    if([{x:x-w/2,y},{x:x+w/2,y},{x:x-w/2,y:y+d},{x:x+w/2,y:y+d}].every(p=>g.ADekoGeometry.pointInPolygon(p,poly))){pos={x,y};break;}}
  if(!pos)throw Error('Model doğrulanmış bir mahale sığmıyor. Önce yeterli büyüklükte bir oda oluşturun.');
  const fingerprint=Array.from(new Uint8Array(await g.crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('');
  const m={id:g.ADekoWizards.uid('mod'),assetFingerprint:fingerprint,catalogId:'external_glb',code:'GLB',name:file.name.replace(/\.glb$/i,'').slice(0,100),category:'decor',isDecor:true,assetGLB:encoded,w,d,h,z:0,rotDeg:0,wallId:null,...pos,minW:1,minD:1,minH:1,maxW:20000,maxD:20000,maxH:20000,doorCount:0,drawerCount:0,shelfCount:0,dividerCount:0,notches:[]};
  // Keep project JSON portable; prevent localStorage silently overflowing on first import.
  if(metadata){m.name=metadata.name;m.assetMetadata=metadata;m.code=metadata.sku;m.isDecor=false;m.isStandaloneAppliance=true;const place=g.BudekaPlacement?.find(m,store.project);if(!place)throw Error('Ürün için çakışmasız mahal bulunamadı');Object.assign(m,place);}
  const next=JSON.stringify({...store.project,modules:[...store.project.modules,m]});if(next.length>2200000)throw Error('Proje yerel kayıt sınırına yaklaştı; daha küçük model kullanın');
  store.mutate(p=>p.modules.push(m),{reason:'asset_import'});store.select('module',m.id);return m;
}
async function referenceBuffer(hash){if(!/^[a-f0-9]{64}$/.test(hash))throw Error('Geçersiz model kimliği');const res=await fetch('/api/assets/model/'+hash);if(!res.ok)throw Error('Yerel gerçek model dosyası eksik: '+hash);const buffer=await res.arrayBuffer();if(buffer.byteLength>32*1024*1024)throw Error('Model boyutu sınırı');const actual=Array.from(new Uint8Array(await g.crypto.subtle.digest('SHA-256',buffer)),b=>b.toString(16).padStart(2,'0')).join('');if(actual!==hash)throw Error('Yerel model özeti uyuşmuyor');return buffer;}
async function loadReference(hash){return load(await referenceBuffer(hash),true);}
async function importReference(r,store){api();const key='ref:'+r.hash;let model=cache.get(key);if(!model){model=await loadReference(r.hash);remember(key,model);}const w=Math.round(model.size.x*10000)/10,d=Math.round(model.size.z*10000)/10,h=Math.round(model.size.y*10000)/10;
const m={id:g.ADekoWizards.uid('mod'),assetRef:r.hash,assetFingerprint:r.hash,assetMetadata:{source:r.source,license:r.license||'CC0',provider:r.provider||'Poly Haven',sku:r.id,name:r.name,author:r.author},catalogId:'external_glb',code:r.id,name:r.name,category:'decor',isDecor:false,isStandaloneAppliance:true,w,d,h,z:0,rotDeg:0,wallId:null,minW:1,minD:1,minH:1,maxW:20000,maxD:20000,maxH:20000,doorCount:0,drawerCount:0,shelfCount:0,dividerCount:0,notches:[]};
const room=store.rooms.find(r=>r.boundaryKey===store.ui.activeRoomKey);const place=g.BudekaPlacement?.find(m,room?{...store.project,rooms:[room]}:store.project);if(!place)throw Error('Model için çakışmasız yer bulunamadı');Object.assign(m,place);store.mutate(p=>p.modules.push(m),{reason:'asset_import'});store.select('module',m.id);return m;}
function mount(grp,mod,refresh){
  const key=mod.assetRef?'ref:'+mod.assetRef:mod.assetGLB,model=cache.get(key);
  if(model){const clone=model.root.clone(true);clone.scale.set(mod.w/1000/model.size.x,mod.h/1000/model.size.y,mod.d/1000/model.size.z);clone.traverse(o=>{if(o.isMesh){o.geometry=o.geometry.clone();o.material=Array.isArray(o.material)?o.material.map(m=>m.clone()):o.material.clone();o.castShadow=true;o.receiveShadow=true;}});grp.add(clone);return;}
  if(!g.BudekaProVendor||pending.has(key)||failed.has(key))return;
  const job=Promise.resolve().then(()=>mod.assetRef?loadReference(mod.assetRef):load(decode(key))).then(m=>{remember(key,m);refresh();}).catch(e=>{failed.set(key,e.message);console.warn('GLB yüklenemedi:',e.message);}).finally(()=>pending.delete(key));pending.set(key,job);
}
function availability(){return !!g.BudekaProVendor;}
function missingModels(project){return (project.modules||[]).filter(m=>(m.assetGLB||m.assetRef)&&!cache.has(m.assetRef?'ref:'+m.assetRef:m.assetGLB)).map(m=>m.name||m.code);}
async function waitForAssets(view,project,signal,onStatus=()=>{}){const start=performance.now();for(const m of project.modules||[]){if(m.assetRef)failed.delete('ref:'+m.assetRef);else if(m.assetGLB)failed.delete(m.assetGLB);}view.rebuildScene();while(true){if(signal?.aborted)throw Error('Render iptal edildi');const missing=[...missingModels(project),...(g.BudekaPBR?.missing(project)||[])];if(!missing.length){view.rebuildScene();return;}const error=(project.modules||[]).map(m=>failed.get(m.assetRef?'ref:'+m.assetRef:m.assetGLB)).find(Boolean);if(error)throw Error('Model yüklenemedi: '+error);if(performance.now()-start>30000)throw Error('Yüklenemeyen model/doku: '+missing.join(', '));onStatus('Model ve dokular yükleniyor: '+missing.length);await new Promise(r=>setTimeout(r,100));}}
async function trace(view,{width=1280,height=720,samples=32,onProgress=()=>{},signal}={}){
  const {WebGLPathTracer,GradientEquirectTexture}=api(),T=g.THREE;
  if(![width,height,samples].every(Number.isInteger)||width<32||height<32||width*height>2100000||samples<1||samples>128)throw Error('Geçersiz render boyutu / örnek sayısı');
  const scene=new T.Scene();scene.background=new T.Color('#e8edf0');
  const env=new GradientEquirectTexture(256);env.topColor.set('#f3f6ff');env.bottomColor.set('#645e55');env.exponent=1;env.update();scene.environment=env;scene.environmentIntensity=0.7;
  // Only real, visible model meshes and supported lights; exclude selection and editor helpers.
  view.scene.updateMatrixWorld(true);
  const mats=[],geos=[];
  view.rootGroup.traverse(o=>{if(!o.isMesh||!o.visible)return;let p=o.parent;while(p&&p!==view.rootGroup){if(!p.visible)return;p=p.parent;}
    const material=Array.isArray(o.material)?o.material:[o.material];
    if(material.some(m=>!m||!m.isMeshStandardMaterial))return;
    const cloned=material.map(m=>{const c=m.clone();c.wireframe=false;mats.push(c);return c;});const geo=o.geometry.clone();geos.push(geo);
    const m=new T.Mesh(geo,Array.isArray(o.material)?cloned:cloned[0]);m.matrix.copy(o.matrixWorld);m.matrixAutoUpdate=false;scene.add(m);
  });
  view.scene.traverse(o=>{if(o.visible&&(o.isDirectionalLight||o.isSpotLight||o.isPointLight||o.isRectAreaLight)){const l=o.clone();l.position.setFromMatrixPosition(o.matrixWorld);if(l.target&&o.target){l.target.position.setFromMatrixPosition(o.target.matrixWorld);scene.add(l.target);}scene.add(l);}});
  if(!geos.length){env.dispose();throw Error('Render için görünür 3D geometri yok');}
  const camera=view.camera.clone();camera.aspect=width/height;camera.updateProjectionMatrix();scene.updateMatrixWorld(true);
  let renderer,tracer,shaderError=null;
  try{
    renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=view.renderer.toneMappingExposure||1;renderer.debug.onShaderError=()=>{shaderError='GPU shader derleme hatası';};
    tracer=new WebGLPathTracer(renderer);tracer.renderDelay=0;tracer.fadeDuration=0;tracer.minSamples=1;tracer.rasterizeScene=false;tracer.dynamicLowRes=false;tracer.tiles.set(1,1);tracer.setScene(scene,camera);
    let last=performance.now(),prev=-1;
    while(tracer.samples<samples){
      if(signal?.aborted)throw Error('Render iptal edildi');if(renderer.getContext().isContextLost())throw Error('GPU bağlamı kaybedildi');
      tracer.renderSample();if(shaderError)throw Error(shaderError);
      if(tracer.samples!==prev){prev=tracer.samples;last=performance.now();onProgress(Math.floor(prev),samples);}
      if(performance.now()-last>120000)throw Error('GPU örnek üretmedi; donanım / sürücü kontrolü gerekli');
      await new Promise(resolve=>requestAnimationFrame(resolve));
    }
    const uri=renderer.domElement.toDataURL('image/png');if(!uri.startsWith('data:image/png;base64,'))throw Error('Render PNG alınamadı');
    const image=new Image();image.src=uri;await image.decode();const check=document.createElement('canvas');check.width=check.height=32;const ctx=check.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,0,0,32,32);const data=ctx.getImageData(0,0,32,32).data;let min=255,max=0;for(let i=0;i<data.length;i+=4){const v=(data[i]+data[i+1]+data[i+2])/3;min=Math.min(min,v);max=Math.max(max,v);}if(max-min<2)throw Error('Render boş veya tek renk çıktı; kamera ve ışıkları kontrol edin');return {uri,samples:tracer.samples,width,height,contrast:max-min};
  }finally{try{tracer?.dispose();}finally{renderer?.dispose();renderer?.forceContextLoss();env.dispose();for(const m of mats)m.dispose();for(const geo of geos)geo.dispose();}}
}
g.BudekaPro=Object.freeze({availability,validateGLB,inspectFile,importFile,importReference,mount,missingModels,waitForAssets,trace});
})(window);
