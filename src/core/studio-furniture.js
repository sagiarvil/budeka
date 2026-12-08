(function(g){'use strict';
const r=x=>Math.round(x*10)/10;
function supports(m){return !!m&&!m.isDecor&&!m.isStandaloneAppliance&&!m.appliance&&!m.corner&&!m.topRailOnly&&!m.sliding&&!m.liftDoor&&!m.glass&&!m.mirrorFront&&!m.drawerCount&&!m.dividerCount&&!m.slopeCut&&!(m.notches||[]).length;}
function defaults(m,style,M){const body=M.byId(M.BODY_MATERIALS,style.bodyMaterialId),door=M.byId(M.DOOR_COLORS,style.doorColorId);return {bodyT:18,doorT:18,bodyId:body.id,doorId:door.id,bodyPrice:body.platePrice,doorPrice:door.m2Price,shelves:Array.from({length:m.shelfCount||0},(_,i)=>r(m.h*(i+1)/((m.shelfCount||0)+1)))};}
function panels(m,style,M){const c=m.panelConfig;if(!c)throw Error('Panel ayarı yok');const W=m.w,H=m.h,D=m.d,t=c.bodyT,dt=c.doorT,back=m.hasBack!==false?8:0,doors=m.openShelf?0:(m.doorCount||0),bd=D-(doors?dt:0),iw=W-2*t,ih=H-2*t;
 if(![W,H,D,t,dt,c.bodyPrice,c.doorPrice].every(Number.isFinite)||t<12||t>30||dt<12||dt>30||c.bodyPrice<=0||c.doorPrice<=0||iw<80||ih<80||bd-back<100||!Number.isInteger(doors)||doors<0||doors>6)throw Error('Dolap ölçüleri, panel kalınlığı veya fiyat geçersiz');
 if(!Array.isArray(c.shelves)||c.shelves.length>10||c.shelves.length!==(m.shelfCount||0)||c.shelves.some(x=>!Number.isFinite(x)||x-t/2<t+10||x+t/2>H-t-10)||c.shelves.some((x,i)=>i&&x-c.shelves[i-1]<t+20))throw Error('Raf kotu veya raflar arası boşluk geçersiz');
 const body=M.BODY_MATERIALS.find(v=>v.id===c.bodyId),door=M.DOOR_COLORS.find(v=>v.id===c.doorId);if(!body||!door)throw Error('Malzeme geçersiz');
 const bodyName=body.name.replace(/\s*\(18mm\)/,'')+' ('+t+'mm)',out=[];
 function part(name,group,material,thickness,L,B,sx,sy,sz,x,y,z,edges,grain,price){if([L,B,sx,sy,sz].some(v=>!Number.isFinite(v)||v<=0))throw Error('Geçersiz panel: '+name);out.push({name,group,material,thickness,lengthMm:r(L),widthMm:r(B),sx:r(sx),sy:r(sy),sz:r(sz),x,y,z,edges,grainLock:!!grain,unitMaterialPrice:price});}
 const b=(name,L,B,sx,sy,sz,x,y,z,edges)=>part(name,'body',bodyName,t,L,B,sx,sy,sz,x,y,z,edges,body.grain,c.bodyPrice);
 for(const sign of [-1,1])b(sign<0?'Sol yan':'Sağ yan',H,bd,t,H,bd,sign*(W-t)/2,H/2,bd/2,['0.8','0.8','0.8','-']);
 for(const [name,y]of [['Alt tabla',t/2],['Üst tabla',H-t/2]])b(name,iw,bd,iw,t,bd,0,y,bd/2,['0.8','-','-','-']);
 if(back)part('Arkalık','back','Beyaz MDF Arkalık (8mm)',8,ih,iw,iw,ih,8,0,H/2,4,['-','-','-','-'],false,720);
 const sd=bd-back-20,sw=iw-2;
 c.shelves.forEach((y,i)=>b('Raf '+(i+1),sw,sd,sw,t,sd,0,y,back+sd/2,['0.8','-','-','-']));
 const dw=doors?(W-3*(doors+1))/doors:0,dh=H-6;
 for(let i=0;i<doors;i++)part('Kapak '+(i+1),'door',door.name+' (Düz · '+dt+'mm)',dt,dh,dw,dw,dh,dt,-W/2+3+dw/2+i*(dw+3),H/2,bd+dt/2,['2','2','2','2'],door.grain,c.doorPrice);
 return out;
}
g.BudekaFurniture=Object.freeze({supports,defaults,panels});
})(typeof window!=='undefined'?window:globalThis);