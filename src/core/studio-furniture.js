(function(g){'use strict';
const r=x=>Math.round(x*10)/10;
function supports(m){return !!m&&!m.isDecor&&!m.isStandaloneAppliance&&!m.appliance&&!m.corner&&!m.topRailOnly&&!m.sliding&&!m.liftDoor&&!m.glass&&!m.mirrorFront&&!m.slopeCut&&!(m.notches||[]).length&&!(m.drawerCount&&(m.doorCount||m.dividerCount||m.shelfCount||m.openShelf));}
function defaults(m,style,M){const body=M.byId(M.BODY_MATERIALS,style.bodyMaterialId),door=M.byId(M.DOOR_COLORS,style.doorColorId),dc=m.drawerCount||0,div=m.dividerCount||0,net=m.h-3*(dc+1);const heights=[];for(let i=0;i<dc;i++)heights.push(i===dc-1?r(net-heights.reduce((s,x)=>s+x,0)):r(net/dc));const dd=[650,600,550,500,450,400,350,300,270,250,200,150,100].find(x=>x<=m.d-18-(m.hasBack===false?0:8)-10)||100;return {bodyT:18,doorT:18,bodyId:body.id,doorId:door.id,bodyPrice:body.platePrice,doorPrice:door.m2Price,shelves:Array.from({length:m.shelfCount||0},(_,i)=>r(m.h*(i+1)/((m.shelfCount||0)+1))),dividers:Array.from({length:div},(_,i)=>r(18+(m.w-36)*(i+1)/(div+1))),drawerHeights:heights,drawerBoxHeights:heights.map(h=>Math.min(180,Math.max(45,h-40))),drawerDepth:dd,runnerClearance:12.5};}
function panels(m,style,M){if(!supports(m))throw Error('Bu dolap geometrisi desteklenmiyor');const c=m.panelConfig;if(!c)throw Error('Panel ayarı yok');const W=m.w,H=m.h,D=m.d,t=c.bodyT,dt=c.doorT,back=m.hasBack!==false?8:0,doors=m.openShelf?0:(m.doorCount||0),drawers=m.drawerCount||0,dividers=m.dividerCount||0,bd=D-((doors||drawers)?dt:0),iw=W-2*t,ih=H-2*t;
 if(![W,H,D,t,dt,c.bodyPrice,c.doorPrice].every(Number.isFinite)||t<12||t>30||dt<12||dt>30||c.bodyPrice<=0||c.doorPrice<=0||iw<80||ih<80||bd-back<100||!Number.isInteger(doors)||doors<0||doors>6||!Number.isInteger(drawers)||drawers<0||drawers>8||!Number.isInteger(dividers)||dividers<0||dividers>4)throw Error('Dolap ölçüleri, panel kalınlığı veya fiyat geçersiz');
 if(!Array.isArray(c.shelves)||c.shelves.length>10||c.shelves.length!==(m.shelfCount||0)||c.shelves.some(x=>!Number.isFinite(x)||x-t/2<t+10||x+t/2>H-t-10)||c.shelves.some((x,i)=>i&&x-c.shelves[i-1]<t+20))throw Error('Raf kotu veya raflar arası boşluk geçersiz');
 const ds=c.dividers||[];if(!Array.isArray(ds)||ds.length!==dividers||ds.some(x=>!Number.isFinite(x)||x<t+t/2+80||x>W-t-t/2-80)||ds.some((x,i)=>i&&x-ds[i-1]<t+80))throw Error('Ara bölme kotu veya net bölme genişliği geçersiz');
 const body=M.BODY_MATERIALS.find(v=>v.id===c.bodyId),door=M.DOOR_COLORS.find(v=>v.id===c.doorId);if(!body||!door)throw Error('Malzeme geçersiz');
 const bodyName=body.name.replace(/\s*\(18mm\)/,'')+' ('+t+'mm)',doorName=door.name+' (Düz · '+dt+'mm)',out=[];
 function part(name,group,material,thickness,L,B,sx,sy,sz,x,y,z,edges,grain,price,extra={}){if([L,B,sx,sy,sz].some(v=>!Number.isFinite(v)||v<=0)||![x,y,z].every(Number.isFinite))throw Error('Geçersiz panel: '+name);out.push({name,group,material,thickness,lengthMm:r(L),widthMm:r(B),sx:r(sx),sy:r(sy),sz:r(sz),x,y,z,edges,grainLock:!!grain,unitMaterialPrice:price,...extra});}
 const b=(name,L,B,sx,sy,sz,x,y,z,edges,extra)=>part(name,'body',bodyName,t,L,B,sx,sy,sz,x,y,z,edges,body.grain,c.bodyPrice,extra);
 for(const sign of [-1,1])b(sign<0?'Sol yan':'Sağ yan',H,bd,t,H,bd,sign*(W-t)/2,H/2,bd/2,['0.8','0.8','0.8','-']);
 for(const [name,y]of [['Alt tabla',t/2],['Üst tabla',H-t/2]])b(name,iw,bd,iw,t,bd,0,y,bd/2,['0.8','-','-','-']);
 if(back)part('Arkalık','back','Beyaz MDF Arkalık (8mm)',8,ih,iw,iw,ih,8,0,H/2,4,['-','-','-','-'],false,720);
 const sd=bd-back-20;
 ds.forEach((x,i)=>b('Dikey ara bölme '+(i+1),ih,bd-back, t,ih,bd-back,x-W/2,H/2,back+(bd-back)/2,['0.8','-','-','-']));
 const bays=[];let left=t;for(const x of [...ds,W-t+t/2]){const right=x-t/2;bays.push({left,right});left=x+t/2;}
 c.shelves.forEach((y,i)=>bays.forEach((bay,j)=>{const sw=bay.right-bay.left-2;b('Raf '+(i+1)+(bays.length>1?' / Bölme '+(j+1):''),sw,sd,sw,t,sd,(bay.left+bay.right)/2-W/2,y,back+sd/2,['0.8','-','-','-']);}));
 const dw=doors?(W-3*(doors+1))/doors:0,dh=H-6;
 for(let i=0;i<doors;i++)part('Kapak '+(i+1),'door',doorName,dt,dh,dw,dw,dh,dt,-W/2+3+dw/2+i*(dw+3),H/2,bd+dt/2,['2','2','2','2'],door.grain,c.doorPrice,{kind:'door'});
 if(drawers){
 const fronts=c.drawerHeights,boxes=c.drawerBoxHeights,depth=c.drawerDepth,clear=c.runnerClearance;
 if(!Array.isArray(fronts)||!Array.isArray(boxes)||fronts.length!==drawers||boxes.length!==drawers||fronts.some(x=>!Number.isFinite(x)||x<65)||Math.abs(fronts.reduce((s,x)=>s+x,0)+3*(drawers+1)-H)>0.051)throw Error('Çekmece önleri toplamı + 3 mm aralıklar = gövde yüksekliği olmalı');
 if(![depth,clear].every(Number.isFinite)||depth<100||depth>bd-back-5||clear<5||clear>30)throw Error('Ray boşluğu veya çekmece kutusu derinliği geçersiz');
 const bw=iw-2*clear,innerBW=bw-2*t,innerBD=depth-2*t;if(innerBW<40||innerBD<40)throw Error('Çekmece kutusu net ölçüsü yetersiz');
 let y=3;for(let i=0;i<drawers;i++){const fh=fronts[i],bh=boxes[i],lower=y+18;if(!Number.isFinite(bh)||bh<35||bh>fh-30||lower<t+1||lower+bh>H-t-1)throw Error('Çekmece '+(i+1)+' kutu yüksekliği gövdeye sığmıyor');
 const e={drawerIndex:i,kind:'drawerBox'},prefix='Çekmece '+(i+1)+' ',z0=bd-depth;
 part(prefix+'ön klapa','door',doorName,dt,fh,W-6,W-6,fh,dt,0,y+fh/2,bd+dt/2,['2','2','2','2'],door.grain,c.doorPrice,{drawerIndex:i,kind:'drawerFront'});
 for(const sign of [-1,1])b(prefix+(sign<0?'sol yan':'sağ yan'),depth,bh,t,bh,depth,sign*(bw-t)/2,lower+bh/2,z0+depth/2,['0.8','-','-','-'],e);
 for(const [name,z]of [['ön kayıt',bd-t/2],['arka kayıt',z0+t/2]])b(prefix+name,innerBW,bh,innerBW,bh,t,0,lower+bh/2,z,['0.8','-','-','-'],e);
 part(prefix+'taban','back','Beyaz MDF Arkalık (8mm)',8,innerBW,innerBD,innerBW,8,innerBD,0,lower+4,z0+depth/2,['-','-','-','-'],false,720,e);y+=fh+3;
 }
 }
 return out;
}
g.BudekaFurniture=Object.freeze({supports,defaults,panels});
})(typeof window!=='undefined'?window:globalThis);