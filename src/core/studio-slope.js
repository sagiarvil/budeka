(function(g){'use strict';
const EPS=1e-7;
function layout(m){const sc=m.slopeCut;if(!sc||m.corner||m.drawerCount||m.dividerCount||m.appliance||m.isDecor||m.isStandaloneAppliance||m.sliding||m.liftDoor||m.topRailOnly||m.panelConfig||(m.notches||[]).length||sc.nonParallel)throw Error('Bu birleşik eğimli modül için panel geometrisi doğrulanmadı');const W=m.w,H=m.h,D=m.d,L=sc.leftMaxH,R=sc.rightMaxH,t=18,dt=18,doors=m.openShelf?0:(m.doorCount||0),back=m.hasBack===false?0:8,bd=D-(doors?dt:0),x0=-W/2,x1=W/2,k=(R-L)/W;
if(![W,H,D,L,R,k].every(Number.isFinite)||W<180||D<140||H<=0||Math.min(L,R,H)<120||Math.abs(k)>2||!Number.isInteger(doors)||doors<0||doors>6||!Number.isInteger(m.shelfCount||0)||(m.shelfCount||0)<0||(m.shelfCount||0)>10)throw Error('Eğimli gövde sınırları geçersiz');
const cap=(x,offset=0)=>Math.min(H-offset,L+k*(x-x0)-offset*Math.sqrt(1+k*k));
function line(a,b,offset=0){const pts=[[a,cap(a,offset)]];if(Math.abs(k)>EPS){const ix=x0+(H-offset-L+offset*Math.sqrt(1+k*k))/k;if(ix>a+EPS&&ix<b-EPS)pts.push([ix,cap(ix,offset)]);}pts.push([b,cap(b,offset)]);return pts;}
const parts=[];
function add(name,group,poly,z0,z1,thickness){if(poly.length<3||z1<=z0||!poly.flat().every(Number.isFinite))throw Error('Geçersiz panel: '+name);parts.push({name,group,profileXY:poly,z0,z1,thicknessMm:thickness});}
function fill(a,b,bottom,offset=0){const top=line(a,b,offset);if(top.some(p=>p[1]<=bottom))throw Error('Eğimli panel tabana sığmıyor');return [[a,bottom],[b,bottom],...top.reverse()];}
const a=x0+t,b=x1-t;
add('Sol yan','body',fill(x0,a,0),0,bd,t);add('Sağ yan','body',fill(b,x1,0),0,bd,t);
add('Alt tabla','body',[[a,0],[b,0],[b,t],[a,t]],0,bd,t);
add('Eğimli üst tabla / birleşim','body',[...line(a,b,t),...line(a,b).reverse()],0,bd,t);
if(back)add('Arkalık','back',fill(a,b,t,t),0,back,back);
const low=Math.min(cap(a,t),cap(b,t)),count=m.shelfCount||0,clear=(low-t)/(count+1);if(count&&clear<t+25)throw Error('Raf aralıkları eğimli gövdeye sığmıyor');
for(let i=0;i<count;i++){const y=t+clear*(i+1)-t/2;add('Raf '+(i+1),'body',[[a+1,y],[b-1,y],[b-1,y+t],[a+1,y+t]],back,bd-20,t);}
for(let i=0;i<doors;i++){const w=(W-3*(doors+1))/doors,l=x0+3+i*(w+3),r=l+w;add('Kapak '+(i+1),'door',fill(l,r,3,3),bd,D,dt);}
return {status:'DESIGN_GEOMETRY_ONLY',machineReady:false,units:'mm',parts,warning:'Eğimli üst birleşim, bevel, kenar bandı ve bağlantı delikleri operatör tarafından doğrulanmalıdır; bu rapor CNC veya kesim listesi değildir.'};}
g.BudekaSlope=Object.freeze({layout});
})(typeof window!=='undefined'?window:globalThis);