(function(g){'use strict';
g.addEventListener('DOMContentLoaded',()=>{
const app=g.BUDEKAAppInstance;if(!app)return;
const store=app.store,W=g.BudekaWork,D=document;
const el=(tag,cls,text)=>{const n=D.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const q=s=>D.querySelector(s);
const button=(text,fn,cls='studio-btn')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
const tool=(text,id)=>{const b=button(text,()=>app.setActiveTool(id));b.dataset.tool=id;return b;};
const view=(text,id)=>{const b=button(text,()=>{if(stage==='work')activate('space');app.setViewMode(id);});b.dataset.view=id;return b;};
const section=(title,...children)=>{const s=el('section','studio-group');s.append(el('h3','',title),...children);return s;};
const grid=(...nodes)=>{const n=el('div','studio-tool-grid');n.append(...nodes);return n;};
const note=t=>el('p','studio-note',t);
const legacy=['.menu-bar','.top-icon-toolbar','.rail-left','.rail-right','.sheet-tab-strip','.cmd-console'];legacy.forEach(s=>q(s)?.classList.add('studio-legacy'));
const header=q('.win-titlebar'),right=q('.win-title-right');
const title=q('.win-title-left');title.querySelector('.budeka-icon-17').textContent='B';title.classList.add('studio-brand');
const preset=q('#preset-select'),status=q('#studio-save-state');
const projectMenu=el('details','studio-project-menu');projectMenu.append(el('summary','','Projeler'));const pop=el('div','studio-popover');projectMenu.append(pop);
function newProject(){if(!g.confirm('Yeni boş proje açılacak. Önce mevcut projeyi JSON olarak kaydedin. Devam?'))return;const p=g.ADekoWizards.buildHomeDemo();for(const k of ['walls','openings','columns','mepPoints','modules','dimensions','cadEntities','solids','lights','workItems'])p[k]=[];p.roomMeta={};p.meta.name='Yeni proje';store.loadProjectObject(p);activate('space');app.canvas2d.fitView();}
pop.append(button('Proje arşivi',showArchive),button('Arşive anlık yedek',async()=>{try{await g.BudekaArchive.save(store.project);app.toast('Arşiv yedeği kaydedildi');}catch(e){app.toast('Arşiv hatası: '+e.message);}}),button('Yeni boş proje',newProject),button('Örnek daire',()=>{app.openHomeDemo();activate('space');}),button('Dosya aç',()=>q('#open-project-input').click()),button('DXF içe aktar',()=>q('#import-dxf-input').click()),preset);
right.replaceChildren(status,projectMenu,button('Özellikler',()=>app.toggleRightPanel('properties')),button('Kısayollar',showHelp),button('Kaydet / indir',()=>app.saveProjectJSON(),'studio-primary'));
const nav=el('nav','studio-nav');nav.setAttribute('aria-label','Çalışma alanları');header.after(nav);
const bar=el('div','studio-actionbar');nav.after(bar);
const group1=el('div','studio-inline'),group2=el('div','studio-inline');
group1.append(tool('Seç / taşı','select'),button('Geri al',()=>store.undo()),button('Yinele',()=>store.redo()),button('Kopyala',()=>store.duplicateSelected()),button('Döndür',()=>store.rotateSelected(90)),button('Sil',()=>app.deleteSelectedOrMulti()));
group2.append(view('2D plan','2d'),view('2D + 3D','split'),view('3D','3d'),view('Cephe','elevation'),q('#elevation-wall-select'),button('Sığdır',()=>{app.canvas2d.fitView();app.canvas2d.requestDraw();app.scene3d?.setCameraPreset('iso');}));bar.append(group1,group2);
const sidebar=el('aside','studio-sidebar');q('.workspace-body').prepend(sidebar);
const work=el('section','studio-workspace');work.hidden=true;q('.center-stage').prepend(work);
const tabs=[['space','Mekân'],['furniture','Mobilya'],['materials','Malzeme'],['presentation','Sunum'],['delivery','Teknik teslim'],['work','İş takibi']];
let stage='space',category='all',search='',workDirty=true;
const tabNodes=new Map();for(const [id,label] of tabs){const b=button(label,()=>activate(id),'studio-stage');tabNodes.set(id,b);nav.append(b);}
const advanced=button('Gelişmiş araçlar',()=>{const on=D.body.classList.toggle('studio-advanced');advanced.setAttribute('aria-pressed',String(on));advanced.textContent=on?'Gelişmişi kapat':'Gelişmiş araçlar';resize();},'studio-advanced-btn');advanced.setAttribute('aria-pressed','false');nav.append(advanced);
function resize(){requestAnimationFrame(()=>{app.canvas2d?.requestDraw();app.scene3d?.resize();});}
function activate(id){if(!tabNodes.has(id))return;stage=id;D.body.dataset.studioStage=id;for(const [k,b]of tabNodes){b.classList.toggle('active',k===id);b.setAttribute('aria-pressed',String(k===id));}work.hidden=id!=='work';sidebar.replaceChildren(el('h2','',tabs.find(t=>t[0]===id)[1]));if(id==='space')space();if(id==='furniture')furniture();if(id==='materials')materials();if(id==='presentation')presentation();if(id==='delivery')delivery();if(id==='work'){D.body.classList.remove('studio-advanced');advanced.setAttribute('aria-pressed','false');advanced.textContent='Gelişmiş araçlar';workSidebar();renderWork();}if(id!=='work'&&['layout','cutlist'].includes(store.ui.viewMode)&&id!=='delivery')app.setViewMode('2d');if(id==='presentation'&&store.ui.viewMode!=='3d'&&store.ui.viewMode!=='split')app.setViewMode('3d');if(id==='materials')app.toggleRightPanel('style',true);else if(id==='work')q('#right-panel').classList.add('collapsed');app._renderToolbarState();resize();}
function space(){sidebar.append(note('Ölçüler mm. İlk noktayı seçin, yönü belirleyin ve sayısal değer girin.'),section('Mimari çizim',grid(button('4 duvar / yeni oda',()=>app.openRoomWizard()),tool('Duvar','wall'),tool('Kapı','door'),tool('Pencere','window'),tool('Kolon','column'),tool('Ölçü çiz','measure'),button('Seçiliye bağlı ölçü',()=>{if(!store.addLinkedDimensions())app.toast('Önce duvar veya mobilya seçin');}))),section('Tesisat',grid(tool('Su / gider','mep_water'),tool('Priz','mep_socket'),tool('Doğalgaz','mep_gas'))),section('Detay',grid(tool('Çizgi','line'),tool('Dikdörtgen','rect'),tool('Daire','circle'),button('3D yükselt',()=>app.openExtrudeModal()),button('Asma tavan',()=>app.addDropCeilingToActiveRoom()),button('Mahaller / m²',()=>app.showRoomReport()))));}
function thumb(m){const s=D.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 100 68');s.setAttribute('aria-hidden','true');const R=(x,y,w,h,fill)=>{const r=D.createElementNS(s.namespaceURI,'rect');for(const [k,v] of Object.entries({x,y,width:w,height:h,fill,stroke:'#9a9286','stroke-width':.7,rx:1}))r.setAttribute(k,v);s.append(r);};const tall=m.h>1200;const H=tall?49:33,Y=59-H;R(25,Y,48,H,'#e4d9c7');R(73,Y+2,9,H-2,'#c6b6a0');if(m.drawerCount&&!m.doorCount){const count=Math.min(m.drawerCount,6);for(let i=0;i<count;i++){R(27,Y+2+i*(H-4)/count,44,(H-4)/count-1,'#f2e9db');R(43,Y+5+i*(H-4)/count,12,1.5,'#857b6e');}}else{const count=Math.max(1,Math.min(4,m.doorCount||1));for(let i=0;i<count;i++){R(27+i*44/count,Y+2,44/count-1,H-4,'#f1e8db');R(27+(i+1)*44/count-5,Y+H/2,2,7,'#857b6e');}}return s;}
function furniture(){const input=el('input','studio-search');input.type='search';input.placeholder='Ürün veya kod ara';input.value=search;input.setAttribute('aria-label','Ürün ara');const select=el('select','studio-search');select.setAttribute('aria-label','Ürün grubu');for(const c of g.ADekoCatalog.MODULE_CATEGORIES){const o=el('option','',c.name);o.value=c.id;select.append(o);}select.value=category;const list=el('div','studio-catalog');function fill(){list.replaceChildren();const items=g.ADekoCatalog.getAllModules().filter(m=>(category==='all'||m.category===category)&&(!search||(m.name+' '+m.code).toLocaleLowerCase('tr').includes(search.toLocaleLowerCase('tr'))));if(!items.length)list.append(note('Eşleşen ürün yok.'));for(const m of items){const card=button('',()=>{const placed=store.addModuleFromCatalog(m.id);if(placed)app.toast(m.name+' yerleştirildi');},'studio-product');card.draggable=true;card.addEventListener('dragstart',e=>e.dataTransfer.setData('text/adeko-module',m.id));card.append(thumb(m),el('strong','',m.name),el('small','',m.w+' × '+m.d+' × '+m.h+' mm'));card.title='Tıkla veya tasarım alanına sürükle';list.append(card);}}input.addEventListener('input',()=>{search=input.value;fill();});select.addEventListener('change',()=>{category=select.value;fill();});sidebar.append(note('Karta tıklayın veya sahneye sürükleyin. Görseller şematik modül önizlemeleridir.'),input,select,grid(button('Özel modül',()=>app.openModuleBuilder()),button('Otomatik mutfak',()=>app.runMagicAutoKitchen()),button('Duvara yasla',()=>app.contextAction('snap')),button('Bağlı ölçü',()=>{if(!store.addLinkedDimensions())app.toast('Önce mobilya seçin');}),button('Kapaklar',()=>store.toggleDoorsGlobal())),list);fill();}
function materials(){sidebar.append(note('Proje genelinde malzeme, mahal bazında zemin seramiği.'),grid(button('Renk / kapak / zemin',()=>app.toggleRightPanel('style',true)),button('Mahal seramiği',showTiles),tool('Kaplama taraması','hatch')),note('Duvar karosu ve gerçek üretici dokuları ayrı geliştirme kapsamındadır.'));}
function showTiles(){
  let d=q('#studio-tiles');if(!d){d=el('dialog','studio-help');d.id='studio-tiles';D.body.append(d);}
  d.replaceChildren(el('h2','','Mahal zemin seramiği'),note('Doğrulanmış net mahal geometrisi. Kolon, niş ve gider kesimleri ayrı saha kontrolü gerektirir. Kesim artıkları tekrar kullanılmaz; hesap ihtiyatlıdır.'));
  const rooms=(store.rooms||[]).filter(r=>r.netPolygon);const room=el('select','studio-search');for(const r of rooms){const o=el('option','',r.name);o.value=r.id;room.append(o);}d.append(room);
  const form=el('div','studio-tool-grid'),fields={};const defs=[['w','Karo eni (mm)','number',600],['h','Karo boyu (mm)','number',600],['grout','Derz (mm)','number',2],['fire','Ek fire (%)','number',10],['box','Kutu adedi','number',4],['color','Karo rengi','color','#d8d4cb'],['groutColor','Derz rengi','color','#a5a19a']];
  for(const [k,label,type,value]of defs){const holder=el('label','prop-field',label),input=el('input','studio-search');input.type=type;input.value=value;input.step='any';fields[k]=input;holder.append(input);form.append(holder);}
  const pattern=el('select','studio-search');for(const [v,n]of [['straight','Düz'],['stagger','Yarım şaşırtma']]){const o=el('option','',n);o.value=v;pattern.append(o);}const label=el('label','prop-field','Döşeme yönü');label.append(pattern);form.append(label);d.append(form);
  const result=el('p','studio-note');result.setAttribute('role','status');d.append(result);
  const calc=()=>{const r=rooms.find(r=>r.id===room.value);if(!r)throw Error('Net mahal yok');const cfg={pattern:pattern.value};for(const [k,,type]of defs){if(fields[k].value==='')throw Error('Boş ölçü');cfg[k]=type==='number'?Number(fields[k].value):fields[k].value;}const plan=g.BudekaTiles.layout(r.netPolygon,cfg);result.textContent=plan.netM2.toFixed(2)+' m² · '+plan.full+' tam + '+plan.cut+' kesilecek · '+plan.needed+' karo · '+plan.boxes+' kutu / '+plan.buy+' adet';return {r,cfg,plan};};
  const refresh=()=>{try{calc();}catch(e){result.textContent=e.message;}};
  const load=()=>{const cfg=store.project.roomMeta[room.value]?.tile;for(const [k,,,value]of defs)fields[k].value=cfg?.[k]??value;pattern.value=cfg?.pattern||'straight';refresh();};room.addEventListener('change',load);form.addEventListener('input',refresh);
  d.append(grid(button('Hesapla',refresh),button('Zemine uygula',()=>{try{const {r,cfg}=calc();store.mutate(p=>{p.roomMeta[r.id]={...(p.roomMeta[r.id]||{}),tile:cfg};});d.close();app.toast('Seramik yerleşimi uygulandı');}catch(e){result.textContent=e.message;}},'studio-primary'),button('Kaplamayı kaldır',()=>{const id=room.value;if(!id)return;store.mutate(p=>{if(p.roomMeta[id])delete p.roomMeta[id].tile;});d.close();}),button('Kapat',()=>d.close())));load();if(!d.open)d.showModal();
}
function presentation(){
  const cam=(id)=>{if(!app.scene3d){app.toast('WebGL 3D kullanılamıyor');return;}app.setViewMode('3d');app.scene3d.setCameraPreset(id);};
  sidebar.append(section('1. Kamera',grid(button('Perspektif',()=>cam('iso')),button('Göz hizası',()=>cam('eye')),button('Üstten',()=>cam('top')),button('Karşıdan',()=>cam('front')))),note('Fare ile kadrajı düzenleyin.'),section('2. Görünüm',grid(button('Katı',()=>app.setRenderMode('shaded')),button('İç görünüm',()=>app.setRenderMode('inside')),button('Işıklı görünüm',()=>app.setRenderMode('render')),tool('Spot ışık','light')),button('Işık ve malzeme ayarları',()=>app.toggleRightPanel('style',true))),section('3. Görsel çıktı',button('Görsel oluştur',showRender,'studio-primary studio-full'),note('Gerçek zamanlı WebGL görüntüsü. Fiziksel path tracing değildir.')));
}
function showRender(){
  let d=q('#studio-render');if(!d){d=el('dialog','studio-help studio-render-dialog');d.id='studio-render';D.body.append(d);}
  d.replaceChildren(el('h2','','Müşteri sunumu'),note('Mevcut kamera kadrajından ışıklı 3D görüntü üretir. Fotogerçekçi ray/path tracing değildir.'));
  const size=el('select','studio-search');size.setAttribute('aria-label','Görsel çözünürlüğü');for(const [v,t]of [['1920','Full HD · 1920 × 1080'],['3840','4K · 3840 × 2160']]){const o=el('option','',t);o.value=v;size.append(o);}
  const status=note('Çözünürlüğü seçin ve görüntüyü oluşturun.');status.setAttribute('role','status');
  const preview=el('img','studio-render-preview');preview.alt='Oluşturulan proje görseli';preview.hidden=true;
  let uri=null,filename='';
  const save=button('PNG indir',()=>{if(!uri)return;const a=el('a');a.href=uri;a.download=filename;a.click();},'studio-primary');save.disabled=true;
  const create=button('Oluştur',async()=>{
    if(!app.scene3d){status.textContent='WebGL 3D kullanılamıyor.';return;}
    create.disabled=true;save.disabled=true;size.disabled=true;uri=null;preview.hidden=true;status.textContent='Görüntü hazırlanıyor…';
    try{
      const width=Number(size.value),height=width===3840?2160:1080;
      app.setViewMode('3d');app.setRenderMode('render');
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      app.scene3d.rebuildScene();
      const data=app.scene3d.captureSnapshotPNG(1,width,height);
      if(!data.startsWith('data:image/png;base64,'))throw Error('PNG oluşturulamadı');
      preview.src=data;await preview.decode();
      if(preview.naturalWidth!==width||preview.naturalHeight!==height)throw Error('Görüntü boyutu doğrulanamadı');
      uri=data;filename='budeka-'+width+'x'+height+'.png';preview.hidden=false;save.disabled=false;status.textContent=width+' × '+height+' px · Görüntüyü kontrol edip indirin.';
    }catch(e){status.textContent='Görsel oluşturulamadı: '+e.message;}
    finally{create.disabled=false;size.disabled=false;}
  },'studio-primary');
  size.addEventListener('change',()=>{uri=null;save.disabled=true;preview.hidden=true;status.textContent='Yeni çözünürlük seçildi. Oluştur düğmesine basın.';});
  d.append(size,grid(create,save,button('Kapat',()=>d.close())),status,preview);if(!d.open)d.showModal();
}
function delivery(){sidebar.append(section('Pafta ve metraj',grid(button('A3 plan PDF',()=>app.exportLayoutPDF()),button('DXF',()=>app.exportDXF()),button('Mahaller / m²',()=>app.showRoomReport()))),section('Ticari / üretim',grid(button('Teklif',()=>app.openBTOOL('quote')),button('Kesim listesi',()=>app.openBTOOL('cutlist')),button('Aksesuarlar',()=>app.openBTOOL('hardware')),button('Kesim CSV',()=>app.exportCutlistCSV()))),note('CNC ve üretim çıktıları operatör doğrulaması gerektirir.'));}
function uid(){return g.ADekoWizards.uid('work');}
function jobs(){return store.project.workItems||[];}
function mutateJobs(fn){store.mutate(p=>{if(!Array.isArray(p.workItems))p.workItems=[];fn(p.workItems);},{reason:'work_edit'});workDirty=true;if(stage==='work')renderWork();}
function addTemplates(){mutateJobs(rows=>{for(const [category,name,unit]of W.templates)if(!rows.some(r=>r.category===category&&r.name===name))rows.push(W.item(uid(),{category,name,unit}));});}
function importAreas(){
  const rooms=(store.rooms||[]).filter(r=>r.netAreaM2!=null);
  if(!rooms.length){app.toast('Doğrulanmış kapalı mahal yok');return;}
  mutateJobs(rows=>{for(const r of rooms){const old=rows.find(x=>x.sourceRoom===r.id&&x.category==='Metraj');if(old){old.qty=r.netAreaM2;old.room=r.name;old.name='Zemin alanı — '+r.name;}else rows.push(W.item(uid(),{category:'Metraj',name:'Zemin alanı — '+r.name,room:r.name,unit:'m²',qty:r.netAreaM2,sourceRoom:r.id,note:'Metraj aktarımı; teklif öncesi sahada doğrulayın.'}));}});
}
function downloadWork(){const a=el('a'),url=URL.createObjectURL(new Blob([W.csv(jobs())],{type:'text/csv;charset=utf-8'}));a.href=url;a.download='budeka-is-kalemleri.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function workSidebar(){sidebar.append(note('Bu projeye ait iş ve maliyet planı.'),section('Hazırlık',button('Standart tadilat kalemleri',addTemplates),button('Mahal metrajlarını aktar',importAreas)),section('İşlemler',button('Yeni iş kalemi',()=>editWork(null),'studio-primary studio-full'),button('Excel uyumlu CSV indir',downloadWork)),note('Maliyetler ve satış fiyatları KDV hariç. Eksik veri varsa kâr hesaplanmaz.'));}
let workQuery='',workFilter='all';
function editWork(existing){
  let d=q('#studio-work-editor');if(!d){d=el('dialog','studio-help studio-edit-dialog');d.id='studio-work-editor';D.body.append(d);}
  const r=existing?{...existing}:W.item(uid());
  d.replaceChildren(el('h2','',existing?'İş kalemini düzenle':'Yeni iş kalemi'));
  const form=el('form','studio-edit-grid'),fields={};
  const defs=[['category','İş grubu','text'],['name','İş tanımı','text'],['room','Mahal','text'],['unit','Ölçü birimi','select'],['qty','Miktar','number'],['cost','Birim maliyet (TL)','number'],['price','Birim satış (TL)','number'],['status','İş durumu','select'],['owner','Sorumlu kişi / firma','text'],['due','Termin','date'],['note','Uygulama / teslim notu','textarea']];
  for(const [key,label,type]of defs){const holder=el('label','prop-field',label);let input;
    if(type==='select'){input=el('select','studio-search');for(const value of key==='unit'?W.units:W.stages){const o=el('option','',value);o.value=value;input.append(o);}}
    else if(type==='textarea'){input=el('textarea','studio-search');input.rows=3;holder.classList.add('studio-span-two');}
    else{input=el('input','studio-search');input.type=type;if(type==='number'){input.min='0';input.step='any';}}
    input.value=r[key]??'';input.name=key;input.setAttribute('aria-label',label);if(key==='name'||key==='category')input.required=true;fields[key]=input;holder.append(input);form.append(holder);
  }
  const total=note(''),err=note('');err.setAttribute('role','alert');
  const currency=v=>v.toLocaleString('tr-TR',{style:'currency',currency:'TRY'});
  function calc(){const qty=W.num(fields.qty.value),cost=W.num(fields.cost.value),price=W.num(fields.price.value);total.textContent='Toplam maliyet: '+(qty===null||cost===null?'—':currency(qty*cost))+' · Toplam satış: '+(qty===null||price===null?'—':currency(qty*price));}
  form.addEventListener('input',calc);calc();
  const save=button('Kaydet',()=>{},'studio-primary');save.type='submit';
  const actions=grid(save,button('Vazgeç',()=>d.close()));actions.classList.add('studio-span-two');
  if(existing)actions.append(button('Kalemi sil',()=>{if(g.confirm('Bu iş kalemi silinsin mi?')){d.close();mutateJobs(rows=>{const i=rows.findIndex(x=>x.id===r.id);if(i>=0)rows.splice(i,1);});}}));
  form.append(total,err,actions);form.addEventListener('submit',e=>{e.preventDefault();try{
    for(const [key,,type]of defs){const raw=fields[key].value;r[key]=type==='number'?W.num(raw):raw.trim();if(type==='number'&&raw!==''&&r[key]===null)throw Error('Geçersiz sayısal değer');}
    if(!r.name||!r.category)throw Error('İş grubu ve iş tanımı zorunludur.');
    d.close();mutateJobs(rows=>{const i=rows.findIndex(x=>x.id===r.id);if(i>=0)rows[i]=r;else rows.push(r);});
  }catch(e){err.textContent=e.message;}});
  d.append(form);if(!d.open)d.showModal();
}
function renderWork(){
  workDirty=false;const rows=jobs(),tot=W.summary(rows);work.replaceChildren();
  const head=el('div','studio-work-head');const left=el('div');left.append(el('h2','','İş ve uygulama planı'),note(store.project.meta?.name||'Proje'));head.append(left,button('Yeni iş kalemi',()=>editWork(null),'studio-primary'));work.append(head);
  const money=v=>v.toLocaleString('tr-TR',{style:'currency',currency:'TRY'});
  const metrics=el('div','studio-metrics');
  const known=rows.length>0&&!tot.missing;
  for(const [label,value]of [['Maliyet'+(tot.missing?' (kısmi)':''),rows.length?money(tot.cost):'—'],['Satış'+(tot.missing?' (kısmi)':''),rows.length?money(tot.revenue):'—'],['Planlanan brüt fark',known?money(tot.margin):'—'],['Tamamlanan iş',tot.done+' / '+tot.count]]){const card=el('div','studio-metric');card.append(el('small','',label),el('strong','',value));metrics.append(card);}work.append(metrics);
  if(tot.missing)work.append(note(tot.missing+' iş kaleminde miktar veya fiyat eksik. Bu tutarlar kesin teklif veya gerçekleşen kâr değildir.'));
  if(!rows.length){const empty=el('section','studio-work-empty');empty.append(el('h3','','İş planınızı oluşturun'),note('Standart tadilat kalemleriyle başlayabilir veya yalnızca projenize uygun işleri ekleyebilirsiniz.'),grid(button('Standart kalemlerle başla',addTemplates,'studio-primary'),button('İlk iş kalemini ekle',()=>editWork(null))));work.append(empty);return;}
  const filters=el('div','studio-work-filters'),search=el('input','studio-search'),filter=el('select','studio-search');search.type='search';search.placeholder='İş, mahal veya sorumlu ara';search.setAttribute('aria-label','İş ara');search.value=workQuery;
  for(const [value,label]of [['all','Tüm durumlar'],...W.stages.map(s=>[s,s])]){const o=el('option','',label);o.value=value;filter.append(o);}filter.value=workFilter;filter.setAttribute('aria-label','İş durumu filtresi');filters.append(search,filter,button('CSV indir',downloadWork));work.append(filters);
  const wrap=el('div','studio-table-wrap'),table=el('table','studio-table studio-work-table'),thead=el('thead'),tr=el('tr');
  for(const label of ['İş / mahal','Miktar','Maliyet','Satış','Durum','Sorumlu / termin',''])tr.append(el('th','',label));thead.append(tr);table.append(thead);const tb=el('tbody');table.append(tb);wrap.append(table);work.append(wrap);
  function fill(){tb.replaceChildren();const needle=workQuery.trim().toLocaleLowerCase('tr');const filtered=rows.filter(r=>(workFilter==='all'||r.status===workFilter)&&(!needle||[r.name,r.category,r.room,r.owner].join(' ').toLocaleLowerCase('tr').includes(needle)));
    for(const r of filtered){const row=el('tr'),desc=el('td'),owner=el('td'),action=el('td');desc.append(el('strong','',r.name),el('small','studio-secondary-line',[r.category,r.room].filter(Boolean).join(' · ')));owner.append(el('span','',r.owner||'Atanmadı'),el('small','studio-secondary-line',r.due||'Termin yok'));
      const qty=W.num(r.qty),cost=W.num(r.cost),price=W.num(r.price);
      action.append(button('Düzenle',()=>editWork(r)));row.append(desc,el('td','',qty===null?'—':qty.toLocaleString('tr-TR')+' '+r.unit),el('td','',qty===null||cost===null?'—':money(qty*cost)),el('td','',qty===null||price===null?'—':money(qty*price)),el('td','',r.status),owner,action);tb.append(row);}
    if(!filtered.length){const row=el('tr'),cell=el('td','','Eşleşen iş kalemi yok.');cell.colSpan=7;row.append(cell);tb.append(row);}
  }
  search.addEventListener('input',()=>{workQuery=search.value;fill();});filter.addEventListener('change',()=>{workFilter=filter.value;fill();});fill();
}
const keys=[['Kaydet / JSON','Ctrl + S','⌘ + S'],['Proje aç','Ctrl + O','⌘ + O'],['Yeni proje','Ctrl + N','⌘ + N'],['Geri al','Ctrl + Z','⌘ + Z'],['Yinele','Ctrl + Y / Ctrl + Shift + Z','⌘ + Shift + Z'],['Seç / taşı','V','V'],['Duvar','W','W'],['Ölçü çiz','M','M'],['Döndür 90°','R','R'],['Seçiliyi sil','Delete','Delete / Backspace'],['Dik çizim','F8','F8 (Fn gerekebilir)'],['Yakalama','F3 / F9','F3 / F9 (Fn gerekebilir)'],['Ölçü yönü','↑ ↓ ← →','↑ ↓ ← →'],['Sayısal ölçü','Rakamlar + Enter','Rakamlar + Return'],['İptal','Esc','Esc']];
async function showArchive(){
  let d=q('#studio-archive');if(!d){d=el('dialog','studio-help');d.id='studio-archive';D.body.append(d);}
  d.replaceChildren(el('h2','','Yerel proje arşivi'),note('Anlık yedekler bu tarayıcı ve sabit yerel adreste tutulur. Ayrıca JSON dosyası indirin.'),button('Kapat',()=>d.close(),'studio-primary'));if(!d.open)d.showModal();
  try{const rows=await g.BudekaArchive.list();if(!rows.length)d.append(note('Henüz arşiv yedeği yok.'));for(const row of rows){const line=el('div','studio-room-row');line.append(el('span','',row.name+' · '+new Date(row.created).toLocaleString('tr-TR')),button('Aç',async()=>{if(!g.confirm('Mevcut projeyi yedekledikten sonra arşiv kopyası açılsın mı?'))return;try{const doc=await g.BudekaArchive.get(row.id);store.loadProjectObject(doc);d.close();activate('space');app.canvas2d.fitView();}catch(e){app.toast(e.message);}}),button('JSON',async()=>{try{const doc=await g.BudekaArchive.get(row.id);const a=el('a'),url=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));a.href=url;a.download='budeka-arsiv-'+row.id+'.bdk.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){app.toast(e.message);}}));d.append(line);}}catch(e){d.append(note('Arşiv okunamadı: '+e.message));}
}
function showHelp(){let d=q('#studio-shortcuts');if(!d){d=el('dialog','studio-help');d.id='studio-shortcuts';d.append(el('h2','','Klavye kısayolları'),note('Ölçü veya duvar çiziminde ilk noktayı seçin. Fare yönü belirler; yön tuşları ekseni kilitler. 1250,5 yazıp Enter ile onaylayın.'));const t=el('table','studio-table'),head=el('tr');for(const v of ['İşlem','Windows','Mac'])head.append(el('th','',v));t.append(head);for(const values of keys){const r=el('tr');for(const v of values)r.append(el('td','',v));t.append(r);}d.append(t,button('Kapat',()=>d.close(),'studio-primary'));D.body.append(d);}if(!d.open)d.showModal();}
g.addEventListener('keydown',e=>{if(e.defaultPrevented||e.isComposing||D.querySelector('dialog[open]')||D.querySelector('.modal-backdrop:not(.hidden)'))return;const target=e.target;if(target?.closest?.('input,textarea,select,[contenteditable=true]'))return;const k=e.key.toLowerCase();if(e.ctrlKey||e.metaKey){const fn={s:()=>app.saveProjectJSON(),o:()=>q('#open-project-input').click(),n:newProject}[k];if(fn){e.preventDefault();e.stopImmediatePropagation();fn();}return;}if(e.altKey||stage==='work')return;if(k==='escape'){app.setActiveTool('select');return;}if(app.canvas2d.wallDraft||app.canvas2d.measureDraft||app.canvas2d.cadDraft)return;const id={v:'select',w:'wall',m:'measure'}[k];if(id){e.preventDefault();e.stopImmediatePropagation();activate('space');app.setActiveTool(id);}},true);
store.subscribe((_s,reason)=>{if(reason==='selection'&&store.ui.selectedId&&stage!=='work'){const rp=q('#right-panel');if(g.innerWidth>960){rp.classList.remove('collapsed');app.setRightTab('properties');resize();}}if(['project_loaded','undo','redo'].includes(reason)&&stage==='work')renderWork();});
D.body.classList.add('studio-modern');activate('space');
});
})(window);