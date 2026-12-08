(function(g){'use strict';
const copy=x=>JSON.parse(JSON.stringify(x));
const number=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
const round=(x,n=6)=>Math.round(x*10**n)/10**n;
const cents=x=>{if(number(x)===null||x>1000000000)throw new RangeError('Geçersiz parasal değer');return Math.round(x*100);};
const array=x=>Array.isArray(x)?x:[];
function ensure(p){if(!p.commercial||typeof p.commercial!=='object'||Array.isArray(p.commercial))p.commercial={};const c=p.commercial;for(const k of ['quotes','payments'])if(!Array.isArray(c[k]))c[k]=[];if(!p.meta)p.meta={};return c;}
function area(poly){let s=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];s+=a.x*b.y-b.x*a.y;}return Math.abs(s)/2;}
function bounds(poly){return {x0:Math.min(...poly.map(x=>x.x)),x1:Math.max(...poly.map(x=>x.x)),y0:Math.min(...poly.map(x=>x.y)),y1:Math.max(...poly.map(x=>x.y))};}
function columnTouches(p,poly){const b=bounds(poly);return array(p.columns).some(c=>{if(![c.x,c.y,c.w,c.d].every(Number.isFinite))return true;return c.x<b.x1&&c.x+c.w>b.x0&&c.y<b.y1&&c.y+c.d>b.y0;});}
function takeoff(p){const rows=[];
  const add=(key,category,name,room,unit,qty,detail,basis)=>rows.push({key,category,name,room,unit,qty:number(qty),detail,basis});
  for(const r of array(p.rooms)){
    const id=r.boundaryKey;if(!id)continue;
    const poly=r.netPolygon,valid=Array.isArray(poly)&&poly.length>=3;
    const floor=valid?round(area(poly)/1e6):null,obstacle=valid&&columnTouches(p,poly);
    const key='room:'+id;
    const geometry=JSON.stringify([poly,r.ceilingHeightMm]);
    const caution=!valid?'Net geometri doğrulanmadı':obstacle?'Kolon / engel kesintisi saha ölçüsüyle doğrulanmalı':'İç duvar yüzleri arasında';
    add(key+':floor','Kaplama','Zemin kaplama işçiliği',r.name,'m²',obstacle?null:floor,caution,geometry);
    add(key+':ceiling','Boya','Tavan boya işçiliği',r.name,'m²',obstacle?null:floor,caution,geometry);
    const cfg=p.roomMeta?.[r.id]?.tile;
    if(cfg){let qty=null,detail='Geometri veya karo ayarı doğrulanamadı';try{if(valid&&!obstacle&&g.BudekaTiles){const t=g.BudekaTiles.layout(poly,cfg);qty=t.boxes;detail=t.full+' tam + '+t.cut+' kesim; '+t.buy+' karo, fire dahil';}}catch(e){detail=e.message;}add(key+':tiles','Kaplama','Zemin seramiği malzemesi',r.name,'kutu',qty,detail,JSON.stringify([geometry,cfg]));}
  }
  if(g.BudekaWallFinish)for(const f of g.BudekaWallFinish.faces(p)){const cfg=p.wallFinishes?.[f.key],basis=JSON.stringify([f.start,f.end,f.height,f.openings,cfg]);if(!cfg)continue;let r=null,detail='Duvar kaplama geometrisi doğrulanamadı';try{r=g.BudekaWallFinish.layout(f,cfg);detail=f.wallName+' · açıklıklar düşüldü · '+r.buy+' karo';}catch(e){detail=e.message;}add('wall:'+f.key+':labor','Kaplama','Duvar seramiği işçiliği — '+f.wallName,f.room,'m²',r?.netM2??null,detail,basis);add('wall:'+f.key+':tiles','Kaplama','Duvar seramiği malzemesi — '+f.wallName,f.room,'kutu',r?.boxes??null,detail,basis);}
  for(const m of array(p.modules)){if(!m.id)continue;const valid=[m.w,m.h,m.d].every(x=>number(x)!==null&&x>0);
    const type=m.isStandaloneAppliance||m.isDecor?'Ürün':'Mobilya';
    const room=array(p.rooms).find(r=>r.netPolygon&&g.ADekoGeometry?.pointInPolygon({x:m.x,y:m.y},r.netPolygon));
    add('module:'+m.id,type,m.name||m.code||'Modül',room?.name||'Atanmamış','adet',valid?1:null,valid?m.w+' × '+m.d+' × '+m.h+' mm':'Geçersiz boyut',JSON.stringify([m.w,m.h,m.d,m.x,m.y,m.z,m.rotDeg,m.doorCount,m.drawerCount,m.shelfCount,m.dividerCount,m.notches,m.slopeCut,m.panelConfig,m.customColors,p.globalStyle]));
  }
  return rows;
}
function sync(p){const linked=array(p.workItems).filter(x=>x.sourceKey);if(!linked.length)return;const map=new Map(takeoff(p).map(r=>[r.key,r]));for(const item of linked){const row=map.get(item.sourceKey);if(!row){item.qty=null;item.sourceIssue='Tasarım kaynağı silindi veya değişti';item.sourceBasis=null;continue;}const changed=item.sourceBasis!==undefined&&item.sourceBasis!==row.basis;if(changed){item.sourceReview=true;if(item.status==='Tamamlandı')item.status='Kontrol bekliyor';}Object.assign(item,{qty:row.qty,room:row.room,name:row.name,unit:row.unit,sourceBasis:row.basis,sourceIssue:row.qty===null?row.detail:null});}}
function link(p,keys,uid){const selected=new Set(keys);for(const row of takeoff(p)){if(!selected.has(row.key)||array(p.workItems).some(x=>x.sourceKey===row.key))continue;p.workItems.push({id:uid(),category:row.category,name:row.name,room:row.room,unit:row.unit,qty:row.qty,cost:null,price:null,status:'Planlandı',owner:'',due:'',note:'Tasarım bağlantılı metraj',sourceKey:row.key,sourceBasis:row.basis,sourceIssue:row.qty===null?row.detail:null});}}
function lines(p){const ids=new Set();return array(p.workItems).map(r=>{
  if(!r.id||ids.has(r.id))throw Error('Tekrarlı veya geçersiz iş kalemi');ids.add(r.id);
  if(!r.name?.trim()||number(r.qty)===null||number(r.cost)===null||number(r.price)===null||r.sourceIssue||r.sourceReview)throw Error('Eksik veya revizyon onayı bekleyen kalem: '+(r.name||r.id));
  return {id:r.id,category:r.category,name:r.name,room:r.room,unit:r.unit,qty:r.qty,unitPriceCents:cents(r.price),unitCostCents:cents(r.cost),totalCents:cents(r.qty*r.price),costCents:cents(r.qty*r.cost),sourceKey:r.sourceKey||null,sourceBasis:r.sourceBasis||null};
});}
function basis(p){return JSON.stringify({walls:p.walls,openings:p.openings,columns:p.columns,modules:array(p.modules).map(m=>{const {assetGLB,...rest}=m;return assetGLB?{...rest,assetSignature:m.assetFingerprint||assetGLB}:rest;}),solids:p.solids,roomMeta:p.roomMeta,wallFinishes:p.wallFinishes,surfaceMaterials:p.surfaceMaterials,materialSignatures:array(p.materialLibrary).map(m=>[m.id,m.signature]),globalStyle:p.globalStyle,mepPoints:p.mepPoints,items:lines(p),customer:p.meta?.customer||'',vat:p.meta?.vatRate??20});}
function createQuote(p,id,now){const c=ensure(p);if(!p.meta.customer?.trim())throw Error('Müşteri adı zorunlu');if(c.quotes.some(q=>q.id===id))throw Error('Tekrarlı teklif');const rows=lines(p);if(!rows.length)throw Error('Teklif için iş kalemi gerekli');const vat=Number(p.meta.vatRate??20);if(!Number.isFinite(vat)||vat<0||vat>100)throw Error('KDV oranı geçersiz');const net=rows.reduce((a,r)=>a+r.totalCents,0),cost=rows.reduce((a,r)=>a+r.costCents,0),tax=Math.round(net*vat/100);if(!Number.isSafeInteger(net+tax)||!Number.isSafeInteger(cost))throw Error('Tutar sınırı aşıldı');const quote={id,number:c.quotes.length+1,created:now,customer:p.meta.customer,project:p.meta.name||'Proje',rows,net,cost,vat,tax,total:net+tax,basis:basis(p),status:'Taslak'};c.quotes.push(quote);return quote;}
function current(p,q){try{return basis(p)===q.basis;}catch{return false;}}
function approve(p,id,now){const c=ensure(p),q=c.quotes.find(x=>x.id===id);if(!q||q.status!=='Taslak'||!current(p,q))throw Error('Güncel ve eksiksiz bir taslak teklif gerekli');if(c.quotes.some(x=>x.status==='Onaylandı'))throw Error('Onaylı teklif mevcut; ek iş / sözleşme değişikliği ayrı işlem gerektirir');q.status='Onaylandı';q.approved=now;return q;}
function paid(p,id){return array(p.commercial?.payments).filter(x=>x.quoteId===id).reduce((a,x)=>a+x.cents,0);}
function payment(p,id,quoteId,amount,date,note){const c=ensure(p),q=c.quotes.find(x=>x.id===quoteId);if(!q||q.status!=='Onaylandı')throw Error('Onaylı teklif gerekli');const value=cents(amount);if(value<=0||value>q.total-paid(p,quoteId))throw Error('Tahsilat tutarı kalan bakiyeyi aşıyor veya sıfır');if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||c.payments.some(x=>x.id===id))throw Error('Geçersiz tarih veya tekrarlı kayıt');c.payments.push({id,quoteId,cents:value,date,note:String(note||'')});}
function customerHtml(q){const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const fmt=c=>esc((c/100).toLocaleString('tr-TR',{style:'currency',currency:'TRY'}));return '<!doctype html><html lang="tr"><meta charset="utf-8"><title>Teklif '+esc(q.number)+'</title><style>body{font:14px system-ui;color:#263831;margin:42px}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:10px;border-bottom:1px solid #dce3e1}h1{color:#28695b}footer{text-align:right;margin-top:22px}</style><h1>İç mimari ve tadilat teklifi</h1><p>Teklif '+esc(q.number)+' · '+esc(q.created)+' · '+esc(q.status)+'</p><p>Müşteri: '+esc(q.customer)+'<br>Proje: '+esc(q.project)+'</p><table><thead><tr><th>İş kalemi</th><th>Mahal</th><th>Miktar</th><th>Birim fiyat</th><th>Tutar</th></tr></thead><tbody>'+q.rows.map(r=>'<tr><td>'+esc(r.name)+'</td><td>'+esc(r.room)+'</td><td>'+esc(r.qty)+' '+esc(r.unit)+'</td><td>'+fmt(r.unitPriceCents)+'</td><td>'+fmt(r.totalCents)+'</td></tr>').join('')+'</tbody></table><footer>Ara toplam: '+fmt(q.net)+'<br>KDV (%'+esc(q.vat)+'): '+fmt(q.tax)+'<h2>Genel toplam: '+fmt(q.total)+'</h2></footer><p>Bu belge teklif özetidir; imzalı sözleşme yerine geçmez.</p></html>';}
g.BudekaProject=Object.freeze({ensure,takeoff,sync,link,createQuote,current,approve,paid,payment,customerHtml});
})(typeof window!=='undefined'?window:globalThis);