(function(g){'use strict';
const G=g.ADekoGeometry;
function pose(room,modules=[]){const poly=room?.netPolygon;if(!poly||poly.length<3)throw Error('Net sınırı doğrulanmış mahal seçin');const xs=poly.map(p=>p.x),ys=poly.map(p=>p.y),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys),height=room.ceilingHeightMm||2700;if(height<1750)throw Error('Mahal yüksekliği yetersiz');
const z=Math.min(1600,height-150),blocked=modules.filter(m=>(m.z||0)<=z+100&&(m.z||0)+m.h>=z-100).map(m=>G.getModuleFootprintPoly(m)),pts=[];
for(let i=1;i<13;i++)for(let j=1;j<13;j++){const p={x:minX+(maxX-minX)*i/13,y:minY+(maxY-minY)*j/13};if(!G.pointInPolygon(p,poly)||blocked.some(b=>G.pointInPolygon(p,b)))continue;const clear=Math.min(...poly.map((a,k)=>{const b=poly[(k+1)%poly.length];return G.pointToSegmentDist(p.x,p.y,a.x,a.y,b.x,b.y).dist;}));if(clear>=160)pts.push({...p,clear});}
let best=null;for(const a of pts)for(const b of pts){const len=Math.hypot(a.x-b.x,a.y-b.y);if(len<650)continue;let visible=true;for(let t=1;t<12;t++)if(!G.pointInPolygon({x:a.x+(b.x-a.x)*t/12,y:a.y+(b.y-a.y)*t/12},poly)){visible=false;break;}if(!visible)continue;const score=len+.3*Math.min(a.clear,650);if(!best||score>best.score)best={a,b,score};}
if(!best)throw Error('Mahal içinde kamera konumu bulunamadı');return {position:[best.a.x/1000,z/1000,best.a.y/1000],target:[best.b.x/1000,Math.min(1350,z)/1000,best.b.y/1000]};}
function build(view,project,room,width,height,keepCamera=false){const T=g.THREE,scene=new T.Scene(),geos=[],mats=[];view.scene.updateMatrixWorld(true);const walls=new Set((view.wallEntries||[]).map(e=>e.group));let skipped=0;
if(room&&keepCamera){const {x,y,z}=view.camera.position;const inside=g.ADekoGeometry.pointInPolygon({x:x*1000,y:z*1000},room.netPolygon);if(!inside||y<=0||y*1000>=(room.ceilingHeightMm||2700))throw Error('Mevcut kamerayı seçilen mahal içine ve tavan kotunun altına alın.');}
view.rootGroup.traverse(o=>{if(!o.isMesh||!o.visible||o===view.selectionBox)return;let p=o.parent;while(p&&p!==view.rootGroup){if(!p.visible&&!(room&&walls.has(p)))return;p=p.parent;}const original=Array.isArray(o.material)?o.material:[o.material];if(original.some(m=>!m?.isMeshStandardMaterial)){skipped++;return;}const material=original.map(m=>{const c=m.clone();c.wireframe=false;mats.push(c);return c;}),geo=o.geometry.clone();geos.push(geo);const mesh=new T.Mesh(geo,Array.isArray(o.material)?material:material[0]);o.matrixWorld.decompose(mesh.position,mesh.quaternion,mesh.scale);mesh.updateMatrix();mesh.name=o.name||'BUDEKA mesh';scene.add(mesh);});
if(!geos.length)throw Error('Render sahnesinde geometri yok');
view.scene.traverse(o=>{if(!o.visible||!(o.isDirectionalLight||o.isSpotLight||o.isPointLight))return;const l=o.clone();l.position.setFromMatrixPosition(o.matrixWorld);if(l.target){l.target.position.setFromMatrixPosition(o.target.matrixWorld);scene.add(l.target);}scene.add(l);});
const camera=view.camera.clone();camera.aspect=width/height;if(room){if(!keepCamera){const p=pose(room,project.modules||[]);camera.position.set(...p.position);camera.fov=60;camera.lookAt(...p.target);}const shape=new T.Shape();room.netPolygon.forEach((v,i)=>i?shape.lineTo(v.x/1000,-v.y/1000):shape.moveTo(v.x/1000,-v.y/1000));shape.closePath();const geo=new T.ShapeGeometry(shape);geo.rotateX(-Math.PI/2);const mat=new T.MeshStandardMaterial({color:0xf5f3ee,roughness:.85,side:T.DoubleSide});const mesh=new T.Mesh(geo,mat);mesh.position.y=(room.ceilingHeightMm||2700)/1000;mesh.name='BUDEKA_RENDER_CEILING';scene.add(mesh);geos.push(geo);mats.push(mat);}
camera.updateProjectionMatrix();camera.name='BUDEKA_RenderCamera';scene.add(camera);scene.updateMatrixWorld(true);
return {scene,camera,skipped,dispose(){for(const geo of geos)geo.dispose();for(const m of mats)m.dispose();}};}
async function render(view,project,{room=null,keepCamera=false,width=1920,height=1080,samples=128,onStatus=()=>{}}={}){onStatus('Model ve dokular doğrulanıyor');await g.BudekaPro.waitForAssets(view,project,null,onStatus);const b=build(view,project,room,width,height,keepCamera);try{onStatus('Gerçek 3D sahne Blender için hazırlanıyor');const raw=await new g.ThreeExporters.GLTFExporter().parseAsync(b.scene,{binary:true,maxTextureSize:2048,onlyVisible:true,trs:false});if(!(raw instanceof ArrayBuffer)||raw.byteLength>64*1024*1024)throw Error('Render sahnesi 64 MB sınırını aşıyor');onStatus('Blender Cycles ışık hesaplaması · '+samples+' örnek');const r=await fetch('/api/render/cycles?width='+width+'&height='+height+'&samples='+samples,{method:'POST',headers:{...g.BUDEKAAppInstance?.teamUI?.authHeaders(),'Content-Type':'model/gltf-binary'},body:raw});if(!r.ok){if(r.status===401)g.BUDEKAAppInstance?.teamUI?.clearSession();const e=await r.json().catch(()=>({}));throw Error(e.error||'Cycles HTTP '+r.status);}const blob=await r.blob(),uri=URL.createObjectURL(blob);try{const image=new Image();image.src=uri;await image.decode();if(image.naturalWidth!==width||image.naturalHeight!==height)throw Error('Cycles PNG ölçüsü hatalı');const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(image,0,0,32,32);const data=x.getImageData(0,0,32,32).data;let lo=255,hi=0;for(let i=0;i<data.length;i+=4){const v=(data[i]+data[i+1]+data[i+2])/3;lo=Math.min(lo,v);hi=Math.max(hi,v);}if(hi-lo<2)throw Error('Cycles çıktısı boş veya tek renk');return{uri,width,height,samples,skipped:b.skipped,contrast:hi-lo};}catch(e){URL.revokeObjectURL(uri);throw e;}}finally{b.dispose();}}
async function renderHybrid(view,project,{room=null,keepCamera=false,width=1920,height=1080,samples=128,onStatus=()=>{}}={}){
  const hasAuth=!!(g.BUDEKAAppInstance?.teamUI?.authHeaders?.()?.Authorization);
  if(navigator.onLine!==false&&hasAuth){
    try{
      const res=await render(view,project,{room,keepCamera,width,height,samples,onStatus});
      return {...res,engine:'cycles-server'};
    }catch(e){
      onStatus('Sunucu Cycles yerine yerel GPU Pathtracer başlatılıyor...');
    }
  }else{
    onStatus('Çevrimdışı / yerel GPU Pathtracer başlatılıyor...');
  }
  if(!g.BudekaPro?.trace)throw Error('Yerel GPU Pathtracer modülü hazır değil');
  const gw=Math.min(width,1280),gh=Math.min(height,720),gs=Math.min(samples,32);
  const res=await g.BudekaPro.trace(view,{width:gw,height:gh,samples:gs,onProgress:(cur,tot)=>onStatus(`Yerel GPU Pathtracer · ${cur}/${tot} örnek`)});
  return {...res,engine:'gpu-pathtracer'};
}
g.BudekaCycles=Object.freeze({pose,build,render,renderHybrid});
})(window);
