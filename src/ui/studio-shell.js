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
preset?.classList.remove('studio-legacy');
const projectMenu=el('details','studio-project-menu');projectMenu.append(el('summary','','Projeler'));const pop=el('div','studio-popover');projectMenu.append(pop);
function newProject(){if(!g.confirm('Yeni boş proje açılacak. Önce mevcut projeyi JSON olarak kaydedin. Devam?'))return;const p=g.ADekoWizards.buildHomeDemo();for(const k of ['walls','openings','columns','mepPoints','modules','dimensions','cadEntities','solids','lights','workItems'])p[k]=[];p.roomMeta={};delete p.commercial;delete p.operations;delete p.detachedRoomMeta;p.meta.name='Yeni proje';store.loadProjectObject(p);activate('space');app.canvas2d.fitView();}
const proUI=g.BudekaProUI?g.BudekaProUI(app,store):null;
app.proUI=proUI;
const openEasyBlank=()=>{projectMenu.open=false;if(proUI)proUI.openQuickBlankPage();else newProject();};
const teamUI=g.BudekaTeamUI(app,store);
app.teamUI=teamUI;
pop.append(button('Yeni boş sayfa & hızlı ölçü',openEasyBlank,'studio-btn studio-btn-featured'),button('Merkezi proje arşivi',()=>{projectMenu.open=false;teamUI.open();}),button('Proje arşivi',()=>{projectMenu.open=false;showArchive();}),button('Arşive anlık yedek',async()=>{projectMenu.open=false;try{await g.BudekaArchive.save(store.project);app.toast('Arşiv yedeği kaydedildi');}catch(e){app.toast('Arşiv hatası: '+e.message);}}),button('Örnek daire',()=>{projectMenu.open=false;app.openHomeDemo();activate('space');}),button('Dosya aç',()=>{projectMenu.open=false;q('#open-project-input').click();}),button('DXF içe aktar',()=>{projectMenu.open=false;q('#import-dxf-input').click();}),preset);
D.addEventListener('click',e=>{if(projectMenu.open&&!projectMenu.contains(e.target))projectMenu.open=false;});
right.replaceChildren(status,button('+ Yeni Boş Sayfa',openEasyBlank,'studio-btn studio-btn-newblank'),projectMenu,button('Özellikler',()=>app.toggleRightPanel('properties')),button('SketchUp Tepsi',()=>app.toggleRightPanel('tray')),button('Kısayollar',showHelp),button('Kaydet / indir',()=>app.saveProjectJSON(),'studio-primary'));
const nav=el('nav','studio-nav');nav.setAttribute('aria-label','Çalışma alanları');header.after(nav);
const bar=el('div','studio-actionbar');nav.after(bar);
const group1=el('div','studio-inline'),group2=el('div','studio-inline');
const focusButton = button('Tam ekran', toggleFocus);
focusButton.id = 'studio-fullscreen';
focusButton.setAttribute('aria-pressed', 'false');
const focusProperties = button('Model özellikleri', () => {
  const open = D.body.classList.toggle('studio-focus-inspector');
  focusProperties.setAttribute('aria-expanded', String(open));
  if (open) app.toggleRightPanel('properties', true);
  resize();
});
focusProperties.hidden = true;
focusProperties.setAttribute('aria-controls', 'right-panel');
let panelWasCollapsed = false;
function setFocus(active) {
  if (active === D.body.classList.contains('studio-focus')) return;
  const panel = q('#right-panel');
  if (active) panelWasCollapsed = panel.classList.contains('collapsed');
  else panel.classList.toggle('collapsed', panelWasCollapsed);
  D.body.classList.toggle('studio-focus', active);
  D.body.classList.remove('studio-focus-inspector');
  focusProperties.hidden = !active;
  focusProperties.setAttribute('aria-expanded', 'false');
  focusButton.setAttribute('aria-pressed', String(active));
  focusButton.textContent = active ? 'Tam ekrandan çık' : 'Tam ekran';
  resize();
}
function toggleFocus() {
  const active = !D.body.classList.contains('studio-focus');
  setFocus(active);
  if (active && !D.fullscreenElement && D.documentElement.requestFullscreen) {
    D.documentElement.requestFullscreen().catch(() => {});
  } else if (!active && D.fullscreenElement === D.documentElement) {
    D.exitFullscreen().catch(() => {});
  }
}
D.addEventListener('fullscreenchange', () => {
  if (!D.fullscreenElement) setFocus(false);
});
g.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !D.body.classList.contains('studio-focus') ||
      D.querySelector('dialog[open], .modal-backdrop:not(.hidden)')) return;
  e.preventDefault();
  e.stopImmediatePropagation();
  toggleFocus();
}, true);
group1.append(focusButton,tool('Seç / taşı','select'),tool('Ölç','measure'),tool('İt / Çek (P)','pushpull'),tool('Rehber (T)','tape_guide'),focusProperties,button('Geri al',()=>store.undo()),button('Yinele',()=>store.redo()),button('Kopyala',()=>store.duplicateSelected()),button('Döndür',()=>store.rotateSelected(90)),button('Sil',()=>app.deleteSelectedOrMulti(),'studio-btn studio-btn-danger'));
group2.append(view('2D plan','2d'),view('2D + 3D','split'),view('3D','3d'),view('Cephe','elevation'),q('#elevation-wall-select'),button('Sığdır',()=>{app.canvas2d.fitView();app.canvas2d.requestDraw();app.scene3d?.setCameraPreset('iso');},'studio-btn studio-btn-accent'));bar.append(group1,group2);

// Simetrik Hızlı Ölçü (CM/MM/M) & SketchUp Sahne Şeridi
const quickBar=el('div','studio-quickbar');bar.after(quickBar);
const qbLeft=el('div','studio-qb-left'),qbRight=el('div','studio-qb-right');quickBar.append(qbLeft,qbRight);
const unitWrap=el('div','studio-unit-pills');
for(const u of ['cm','mm','m']){const ub=button(u.toUpperCase(),()=>{store.setUI({displayUnit:u},'unit_changed');syncQuickBar();},'studio-unit-pill');ub.dataset.unit=u;unitWrap.append(ub);}
const qbTargetLabel=el('span','studio-qb-label','Oda Ölçüsü:');
const qbW=el('input','studio-qb-input'),qbD=el('input','studio-qb-input'),qbH=el('input','studio-qb-input');
for(const [inp,ph,al] of [[qbW,'En','Hızlı genişlik'],[qbD,'Boy/Der.','Hızlı derinlik'],[qbH,'Yükseklik','Hızlı yükseklik']]){inp.type='number';inp.step='any';inp.placeholder=ph;inp.setAttribute('aria-label',al);}
const applyQuickDims=()=>{
  const S=g.BudekaProSuite;if(!S)return;
  const u=store.ui.displayUnit||'cm';
  const v1=S.fromDisplayUnit(qbW.value,u),v2=S.fromDisplayUnit(qbD.value,u),v3=S.fromDisplayUnit(qbH.value,u);
  const sel=store.getSelectedEntity(),st=store.ui.selectedType;
  if(sel&&st==='module'){
    store.mutate(p=>{const m=p.modules.find(x=>x.id===sel.id);if(!m)return;if(Number.isFinite(v1)&&v1>=120)m.w=v1;if(Number.isFinite(v2)&&v2>=100)m.d=v2;if(Number.isFinite(v3)&&v3>=180)m.h=v3;},{reason:'quick_dim_module'});
    app.toast(`${sel.code} ölçüleri güncellendi`);
  }else if(sel&&st==='wall'){
    store.mutate(p=>{const w=p.walls.find(x=>x.id===sel.id);if(!w)return;if(Number.isFinite(v1)&&v1>=300){const wm=g.ADekoGeometry.wallMetrics(w);w.x2=Math.round(w.x1+wm.tx*v1);w.y2=Math.round(w.y1+wm.ty*v1);}if(Number.isFinite(v2)&&v2>=30)w.thickness=v2;if(Number.isFinite(v3)&&v3>=500)w.height=v3;},{reason:'quick_dim_wall'});
    app.toast('Duvar ölçüleri güncellendi');
  }else if(sel&&st==='opening'){
    store.mutate(p=>{const o=p.openings.find(x=>x.id===sel.id);if(!o)return;if(Number.isFinite(v1)&&v1>=200)o.widthMm=v1;if(Number.isFinite(v2)&&v2>=0)o.sillMm=v2;if(Number.isFinite(v3)&&v3>=200)o.heightMm=v3;},{reason:'quick_dim_opening'});
    app.toast('Kapı/pencere ölçüleri güncellendi');
  }else if(Number.isFinite(v1)&&Number.isFinite(v2)&&v1>=300&&v2>=300){
    const hVal=Number.isFinite(v3)&&v3>=1000?v3:2700;
    const proj=g.ADekoWizards.buildEmptyRoomProject({name:store.project.meta?.name||'Yeni Oda',width:v1,depth:v2,height:hVal,thickness:150});
    store.loadProjectObject(proj);app.setViewMode('2d');app.canvas2d?.fitView();
    app.toast(`Oda ${S.formatLength(v1,u)} × ${S.formatLength(v2,u)} ölçüsünde oluşturuldu`);
  }
};
for(const inp of [qbW,qbD,qbH])inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();applyQuickDims();}});
const qbApplyBtn=button('Ölçüyü uygula',applyQuickDims,'studio-btn studio-btn-featured');
qbLeft.append(unitWrap,qbTargetLabel,qbW,el('span','studio-qb-x','×'),qbD,el('span','studio-qb-x','×'),qbH,qbApplyBtn);

const scenePills=el('div','studio-scene-pills');
const btnOrtho=button('Paralel',()=>{const next=store.ui.cameraProjection==='orthographic'?'perspective':'orthographic';app.setViewMode('3d');app.scene3d?.setProjectionMode(next);syncQuickBar();},'studio-btn studio-qb-toggle');
const btnHuman=button('180cm İnsan',()=>{store.setUI({showHumanScale:!store.ui.showHumanScale},'human_scale');app.scene3d?.requestRebuild();syncQuickBar();},'studio-btn studio-qb-toggle');
qbRight.append(scenePills,btnOrtho,btnHuman);

function syncQuickBar(){
  const S=g.BudekaProSuite;if(!S)return;
  const u=store.ui.displayUnit||'cm';
  unitWrap.querySelectorAll('.studio-unit-pill').forEach(b=>b.classList.toggle('active',b.dataset.unit===u));
  const activeInp=D.activeElement;
  if(![qbW,qbD,qbH].includes(activeInp)){
    const sel=store.getSelectedEntity(),st=store.ui.selectedType;
    if(sel&&st==='module'){qbTargetLabel.textContent=`${sel.code} (${u}):`;qbW.value=S.toDisplayUnit(sel.w,u);qbD.value=S.toDisplayUnit(sel.d,u);qbH.value=S.toDisplayUnit(sel.h,u);}
    else if(sel&&st==='wall'){const wm=g.ADekoGeometry.wallMetrics(sel);qbTargetLabel.textContent=`${sel.name||'Duvar'} (${u}):`;qbW.value=S.toDisplayUnit(wm.len,u);qbD.value=S.toDisplayUnit(sel.thickness||150,u);qbH.value=S.toDisplayUnit(sel.height||2700,u);}
    else if(sel&&st==='opening'){qbTargetLabel.textContent=`${sel.type==='door'?'Kapı':'Pencere'} (${u}):`;qbW.value=S.toDisplayUnit(sel.widthMm,u);qbD.value=S.toDisplayUnit(sel.sillMm||0,u);qbH.value=S.toDisplayUnit(sel.heightMm,u);}
    else{
      qbTargetLabel.textContent=`Yeni Oda (${u}):`;
      let rw=3800,rd=3000,rh=2700;
      if(store.project.walls?.length){
        const xs=store.project.walls.flatMap(w=>[w.x1,w.x2]),ys=store.project.walls.flatMap(w=>[w.y1,w.y2]);
        rw=Math.max(300,Math.round(Math.max(...xs)-Math.min(...xs)-150));
        rd=Math.max(300,Math.round(Math.max(...ys)-Math.min(...ys)-150));
        rh=store.project.walls[0].height||2700;
      }
      qbW.value=S.toDisplayUnit(rw,u);qbD.value=S.toDisplayUnit(rd,u);qbH.value=S.toDisplayUnit(rh,u);
    }
  }
  btnOrtho.classList.toggle('active',store.ui.cameraProjection==='orthographic');
  btnHuman.classList.toggle('active',!!store.ui.showHumanScale);
  const scenes=S.ensureDefaultScenes(store.project);
  scenePills.replaceChildren();
  for(const sc of scenes.slice(0,4)){
    const sb=button(sc.name.replace(/^Sahne \d+ · /,''),()=>proUI?.activateScene(sc),'studio-scene-tab');
    scenePills.append(sb);
  }
}
const roomSelect=el('select','studio-search studio-room-select');roomSelect.setAttribute('aria-label','Aktif mahal');group2.append(roomSelect);roomSelect.onchange=()=>store.setUI({activeRoomKey:roomSelect.value||null},'active_room');
function refreshRooms(){const rooms=store.rooms||[],key=store.ui.activeRoomKey,signature=JSON.stringify(rooms.map(r=>[r.boundaryKey,r.name]));if(roomSelect.dataset.signature!==signature){roomSelect.dataset.signature=signature;roomSelect.replaceChildren();const all=el('option','','Tüm mahaller');all.value='';roomSelect.append(all);for(const r of rooms){const o=el('option','',r.name);o.value=r.boundaryKey;roomSelect.append(o);}}roomSelect.value=rooms.some(r=>r.boundaryKey===key)?key:'';}
const sidebar=el('aside','studio-sidebar');q('.workspace-body').prepend(sidebar);
const work=el('section','studio-workspace');work.hidden=true;q('.center-stage').prepend(work);
const tabs=[['space','Mekân'],['furniture','Mobilya'],['materials','Malzeme'],['presentation','Sunum'],['delivery','Teknik teslim'],['work','İş takibi']];
let stage='space',category='all',search='',workDirty=true;
const tabNodes=new Map();for(const [id,label] of tabs){const b=button(label,()=>activate(id),'studio-stage');b.dataset.stage=id;const symbol=D.createElementNS('http://www.w3.org/2000/svg','svg');symbol.setAttribute('viewBox','0 0 24 24');symbol.setAttribute('class','stage-symbol');symbol.setAttribute('aria-hidden','true');const path=D.createElementNS(symbol.namespaceURI,'path');path.setAttribute('d',({space:'M3 3h18v18H3z M3 12h9v9 M12 3v5',furniture:'M3 5h18v14H3z M12 5v14 M9 11v2 M15 11v2',materials:'M3 3h8v8H3z M13 3h8v8h-8z M3 13h8v8H3z M13 13h8v8h-8z',presentation:'M3 5h18v14H3z M7 15l4-5 3 3 3-4 3 6',delivery:'M6 3h9l3 3v15H6z M9 10h6 M9 14h6 M9 17h4',work:'M5 5h14v16H5z M9 3h6v4H9z M8 12l2 2 5-5 M8 18h8'})[id]);path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.65');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');symbol.append(path);b.prepend(symbol);tabNodes.set(id,b);nav.append(b);}
const advanced=button('Gelişmiş araçlar',()=>{const on=D.body.classList.toggle('studio-advanced');advanced.setAttribute('aria-pressed',String(on));advanced.textContent=on?'Gelişmişi kapat':'Gelişmiş araçlar';resize();},'studio-advanced-btn');advanced.setAttribute('aria-pressed','false');nav.append(advanced);
function resize(){requestAnimationFrame(()=>{app.canvas2d?.requestDraw();app.scene3d?.resize();});}
if(g.ResizeObserver){const ro=new ResizeObserver(resize);ro.observe(q('.center-stage'));}
function activate(id){if(!tabNodes.has(id))return;if(stage!==id)app.setActiveTool('select');stage=id;D.body.dataset.studioStage=id;for(const [k,b]of tabNodes){b.classList.toggle('active',k===id);b.setAttribute('aria-pressed',String(k===id));}work.hidden=id!=='work';sidebar.replaceChildren(el('h2','',tabs.find(t=>t[0]===id)[1]));if(id==='space')space();if(id==='furniture')furniture();if(id==='materials')materials();if(id==='presentation')presentation();if(id==='delivery')delivery();if(id==='work'){D.body.classList.remove('studio-advanced');advanced.setAttribute('aria-pressed','false');advanced.textContent='Gelişmiş araçlar';workSidebar();renderWork();}if(id!=='work'&&['layout','cutlist'].includes(store.ui.viewMode)&&id!=='delivery')app.setViewMode('2d');if(id==='presentation'&&store.ui.viewMode!=='3d'&&store.ui.viewMode!=='split')app.setViewMode('3d');if(id==='materials'&&g.innerWidth>1100)app.toggleRightPanel('style',true);else q('#right-panel').classList.add('collapsed');app._renderToolbarState();resize();}
function space(){
  const arch=section('Mimari çizim',grid(button('+ Yeni boş sayfa / ölçü',openEasyBlank,'studio-btn studio-btn-newblank studio-full'),button('4 duvar / yeni oda',()=>app.openRoomWizard(),'studio-btn studio-btn-featured'),tool('Duvar','wall'),tool('Kapı','door'),tool('Pencere','window'),tool('Kolon','column'),tool('Ölçü çiz','measure'),button('Seçiliye bağlı ölçü',()=>{if(!store.addLinkedDimensions())app.toast('Önce duvar veya mobilya seçin');},'studio-btn studio-full')));
  arch.classList.add('studio-group-arch');
  const mep=section('Tesisat (ADeko MEP)',grid(tool('Su / gider','mep_water'),tool('Baca (davlumbaz)','mep_flue'),tool('Priz','mep_socket'),tool('Doğalgaz','mep_gas')));
  mep.classList.add('studio-group-mep');
  const detail=section('SketchUp & 2D/3D Detay',grid(tool('İt / Çek (Push/Pull)','pushpull'),tool('Şerit metre (Rehber)','tape_guide'),tool('Çizgi','line'),tool('Dikdörtgen','rect'),tool('Daire','circle'),button('3D yükselt',()=>app.openExtrudeModal()),button('Asma tavan',()=>app.addDropCeilingToActiveRoom()),button('Mahaller / m²',()=>app.showRoomReport()),button('Model Info & Kısayollar',()=>proUI?.openModelInfoModal(),'studio-btn studio-full')));
  detail.classList.add('studio-group-detail');
  sidebar.append(note('Birim çubuğundan cm / mm / m seçin veya sağ alttaki Ölçüler (VCB) kutusuna 380;300 yazıp Enter tuşuna basın.'),arch,mep,detail);
}
function thumb(m){const s=D.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 100 68');s.setAttribute('aria-hidden','true');const R=(x,y,w,h,fill)=>{const r=D.createElementNS(s.namespaceURI,'rect');for(const [k,v] of Object.entries({x,y,width:w,height:h,fill,stroke:'#9a9286','stroke-width':.7,rx:1}))r.setAttribute(k,v);s.append(r);};if(m.appliance?.startsWith('fixture_')){const a=m.appliance;const path=D.createElementNS(s.namespaceURI,'path');path.setAttribute('d',a.includes('wc')?'M35 13 Q65 4 65 23 L65 30 Q83 53 50 60 Q17 53 35 30 Z M40 40 Q50 27 60 40 Q70 52 50 53 Q30 52 40 40':a.includes('shower')?'M25 8 H75 V60 H25 Z M25 8 L75 60 M62 36 h5 v12 h-5':a.includes('bath')?'M12 22 Q12 12 24 12 H76 Q88 12 88 22 V48 Q88 58 76 58 H24 Q12 58 12 48 Z M22 25 Q22 20 30 20 H70 Q78 20 78 25 V45 Q78 50 70 50 H30 Q22 50 22 45 Z':'M17 26 Q17 12 50 12 Q83 12 83 26 Q83 54 50 58 Q17 54 17 26 Z M27 28 Q50 14 73 28 Q73 45 50 48 Q27 45 27 28 Z');path.setAttribute('fill','#e8ebe8');path.setAttribute('fill-rule','evenodd');path.setAttribute('stroke','#72857e');path.setAttribute('stroke-width','1.5');s.append(path);return s;}const tall=m.h>1200;const H=tall?49:33,Y=59-H;R(25,Y,48,H,'#e4d9c7');R(73,Y+2,9,H-2,'#c6b6a0');if(m.drawerCount&&!m.doorCount){const count=Math.min(m.drawerCount,6);for(let i=0;i<count;i++){R(27,Y+2+i*(H-4)/count,44,(H-4)/count-1,'#f2e9db');R(43,Y+5+i*(H-4)/count,12,1.5,'#857b6e');}}else{const count=Math.max(1,Math.min(4,m.doorCount||1));for(let i=0;i<count;i++){R(27+i*44/count,Y+2,44/count-1,H-4,'#f1e8db');R(27+(i+1)*44/count-5,Y+H/2,2,7,'#857b6e');}}return s;}
const catalogPreview=g.BudekaCatalogPreview(app),assetUI=g.BudekaAssetUI(app,store),realLibraryUI=g.BudekaRealLibraryUI(app,store);
function furniture(){const input=el('input','studio-search');input.type='search';input.placeholder='Ürün veya kod ara';input.value=search;input.setAttribute('aria-label','Ürün ara');const select=el('select','studio-search');select.setAttribute('aria-label','Ürün grubu');for(const c of g.ADekoCatalog.MODULE_CATEGORIES){const o=el('option','',c.name);o.value=c.id;select.append(o);}select.value=category;const list=el('div','studio-catalog');function fill(){list.replaceChildren();const items=g.ADekoCatalog.getAllModules().filter(m=>(category==='all'||m.category===category)&&(!search||(m.name+' '+m.code).toLocaleLowerCase('tr').includes(search.toLocaleLowerCase('tr'))));if(!items.length)list.append(note('Eşleşen ürün yok.'));for(const m of items){const card=button('',()=>{const placed=store.addModuleFromCatalog(m.id);if(placed)app.toast(m.name+' yerleştirildi');else app.toast('Uygun yer bulunamadı; sahneye sürükleyerek yerleştirin');},'studio-product');card.draggable=true;card.addEventListener('dragstart',e=>e.dataTransfer.setData('text/adeko-module',m.id));card.append(thumb(m),el('strong','',m.name),el('small','',m.w+' × '+m.d+' × '+m.h+' mm'));card.title='Tıkla veya tasarım alanına sürükle';list.append(card);catalogPreview.observe(card,m);}}input.addEventListener('input',()=>{search=input.value;fill();});select.addEventListener('change',()=>{category=select.value;fill();});sidebar.append(note('Karta tıklayın veya sahneye sürükleyin. Görseller tasarım motorunun 3D ürün önizlemeleridir; yüklenene kadar çizim simgesi gösterilir.'),input,select,grid(button('Özel modül',()=>app.openModuleBuilder()),button('GLB model ekle',importModel),button('Gerçek 3D kütüphane',()=>realLibraryUI.open(),'studio-primary studio-full'),button('ADeko 22 Gövde & Arkalık',()=>proUI?.openCarcassConfigurator(),'studio-btn studio-btn-featured'),button('ADeko 17 Otomatik Mutfak',()=>proUI?.openAutoKitchenDialog(),'studio-btn studio-btn-featured'),button('Üretici kütüphanesi',()=>assetUI.open()),button('Panel ve raf düzenle',showPanels),button('Seçili dolap rengi',()=>colorUI.open('module')),button('Otomatik mutfak',()=>app.runMagicAutoKitchen()),button('Duvara yasla',()=>app.contextAction('snap')),button('Bağlı ölçü',()=>{if(!store.addLinkedDimensions())app.toast('Önce mobilya seçin');}),button('Kapaklar (_LOPEN)',()=>store.toggleDoorsGlobal(),'studio-btn studio-full')),list);fill();}
function showPanels(){
  const m=store.getSelectedEntity(),F=g.BudekaFurniture,M=g.ADekoMaterials;
  if(!m||store.ui.selectedType!=='module'||!F.supports(m)){app.toast('Önce engelsiz düz kapaklı veya yalnız çekmeceli dolap seçin');return;}
  const d=projectDialog('studio-panels','Panel ve raf düzenleyici');d.append(note(m.name+' · Ölçüler mm. Raf kotları gövde tabanından raf merkezine ölçülür. Düz kapaklı, bölmeli veya yalnız çekmeceli dolaplar. Ray ve CNC montaj ölçüleri üreticiye göre doğrulanır.'));
  const c=m.panelConfig||F.defaults(m,store.project.globalStyle||{},M),form=el('div','studio-edit-grid'),fields={};
  function field(key,label,type,value,options){const holder=el('label','prop-field',label),input=el(type==='select'?'select':'input','studio-search');if(type==='select'){for(const x of options){const o=el('option','',x.name);o.value=x.id;input.append(o);}}else{input.type=type;if(type==='number')input.step='0.1';}input.value=value;input.setAttribute('aria-label',label);fields[key]=input;holder.append(input);form.append(holder);}
  field('bodyId','Gövde malzemesi','select',c.bodyId,M.BODY_MATERIALS);field('doorId','Kapak malzemesi','select',c.doorId,M.DOOR_COLORS);field('bodyT','Gövde kalınlığı (mm)','number',c.bodyT);field('doorT','Kapak kalınlığı (mm)','number',c.doorT);field('bodyPrice','Plaka fiyatı (TL)','number',c.bodyPrice);field('doorPrice','Kapak m² fiyatı (TL)','number',c.doorPrice);if(!m.drawerCount){field('shelves','Raf merkez kotları (mm; noktalı virgülle ayırın)','text',c.shelves.join('; '));field('dividers','Ara bölme merkezleri soldan (mm; noktalı virgülle)','text',(c.dividers||[]).join('; '));}else{field('drawerHeights','Ön klapa yükseklikleri alttan üste (mm; noktalı virgülle)','text',(c.drawerHeights||[]).join('; '));field('drawerBoxHeights','Çekmece kutusu yükseklikleri (mm; noktalı virgülle)','text',(c.drawerBoxHeights||[]).join('; '));field('drawerDepth','Çekmece kutusu derinliği (mm)','number',c.drawerDepth);field('runnerClearance','Ray boşluğu / yan (mm)','number',c.runnerClearance);form.append(note('Ön klapalar toplamı + 3 mm × (çekmece adedi + 1) = '+m.h+' mm.'));}
  fields.bodyId.onchange=()=>{if(Number(fields.bodyT.value)===18)fields.bodyPrice.value=M.byId(M.BODY_MATERIALS,fields.bodyId.value).platePrice;};fields.doorId.onchange=()=>{if(Number(fields.doorT.value)===18)fields.doorPrice.value=M.byId(M.DOOR_COLORS,fields.doorId.value).m2Price;};
  const result=note(''),table=el('table','studio-table');let latest;
  function read(){const next={};for(const key of ['bodyId','doorId'])next[key]=fields[key].value;for(const key of ['bodyT','doorT','bodyPrice','doorPrice']){if(!fields[key].value.trim())throw Error('Boş sayısal alan');next[key]=Number(fields[key].value);}const list=k=>{const raw=fields[k]?.value.trim();if(!raw)return [];const values=raw.split(';').map(x=>{if(!x.trim())throw Error('Boş liste ölçüsü');return Number(x.trim().replace(',','.'));});if(values.some(x=>!Number.isFinite(x)))throw Error('Geçersiz liste ölçüsü');return values;};next.shelves=list('shelves').sort((a,b)=>a-b);next.dividers=list('dividers').sort((a,b)=>a-b);next.drawerHeights=list('drawerHeights');next.drawerBoxHeights=list('drawerBoxHeights');if(m.drawerCount){next.drawerDepth=Number(fields.drawerDepth.value);next.runnerClearance=Number(fields.runnerClearance.value);}return next;}
  function refresh(){try{const config=read(),candidate={...m,panelConfig:config,shelfCount:config.shelves.length,dividerCount:config.dividers.length,drawerCount:m.drawerCount?config.drawerHeights.length:0},parts=F.panels(candidate,store.project.globalStyle||{},M);table.replaceChildren();const tr=el('tr');for(const v of ['Parça','Boy × en × kalınlık'])tr.append(el('th','',v));table.append(tr);for(const p of parts){const row=el('tr');row.append(el('td','',p.name),el('td','',p.lengthMm+' × '+p.widthMm+' × '+p.thickness));table.append(row);}latest=config;result.textContent=parts.length+' panel · 3D ve kesim aynı ölçülerden üretilir.';}catch(e){latest=null;table.replaceChildren();result.textContent=e.message;}}
  form.addEventListener('input',refresh);form.addEventListener('change',refresh);d.append(form,result,table,grid(button('Uygula',()=>{refresh();if(!latest)return;store.mutate(p=>{const target=p.modules.find(x=>x.id===m.id);if(target){target.panelConfig=latest;target.shelfCount=latest.shelves.length;target.dividerCount=latest.dividers.length;if(target.drawerCount)target.drawerCount=latest.drawerHeights.length;}},{reason:'panel_config'});d.close();app.setViewMode('3d');app.toast('Panel geometrisi ve kesim listesi güncellendi');},'studio-primary'),button('Kapat',()=>d.close())));refresh();if(!d.open)d.showModal();
}
async function importModel(){
  if(!g.BudekaPro?.availability()){app.toast('GLB için: python3 serve_budeka.py --prepare-pro');return;}
  const input=el('input');input.type='file';input.accept='.glb';input.onchange=async()=>{if(!input.files?.length)return;try{const m=await g.BudekaPro.importFile(input.files[0],store);app.setViewMode('3d');app.toast(m.name+' gerçek 3D model olarak eklendi');}catch(e){app.toast(e.message);}};input.click();
}
const colorUI=g.BudekaColorUI(app,store),wallFinishUI=g.BudekaWallFinishUI(app,store),pbrUI=g.BudekaPBRUI(app,store),sectionUI=g.BudekaSectionUI(app,store);
function materials(){sidebar.append(note('ADeko Katmana Ata / Nesneye Ata / Sahneden Seç ve PBR malzeme stüdyosu.'),grid(button('ADeko Malzeme & Kapak Yöneticisi',()=>proUI?.openMaterialManager(),'studio-btn studio-btn-featured studio-full'),button('Renk stüdyosu · HEX / RGB',()=>colorUI.open(),'studio-primary studio-full'),button('Renk / kapak / zemin',()=>app.toggleRightPanel('style',true)),button('Mahal seramiği',showTiles),button('Duvar seramiği',()=>wallFinishUI.open()),button('Dolap yüzeyleri',showPanels),button('PBR doku kütüphanesi',()=>pbrUI.open()),tool('Kaplama taraması','hatch')),note('Gerçek üretici doku ve montaj ölçüleri ayrıca doğrulanmalıdır.'));}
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
  sidebar.append(section('1. Kamera',grid(button('Perspektif',()=>cam('iso')),button('Göz hizası',()=>cam('eye')),button('Üstten',()=>cam('top')),button('Karşıdan',()=>cam('front')))),note('Fare ile kadrajı düzenleyin.'),section('2. Görünüm',grid(button('Katı',()=>app.setRenderMode('shaded')),button('İç görünüm',()=>app.setRenderMode('inside')),button('Işıklı görünüm',()=>app.setRenderMode('render')),tool('Spot ışık','light')),button('Işık ve malzeme ayarları',()=>app.toggleRightPanel('style',true))),section('3. Görsel çıktı',button('Profesyonel render · Cycles',showCycles,'studio-primary studio-full'),button('GPU path tracing',showPhysical,'studio-btn studio-full'),button('3D ekran görüntüsü',showRender,'studio-btn studio-full'),note(g.BudekaPro?.availability()?'GPU path tracing hazır. Görsel kalite modele ve malzemeye bağlıdır.':'Fiziksel render için Pro GPU paketi kurulmalıdır.')));
}
function showCycles(){
  const d=projectDialog('studio-cycles','Blender Cycles · Fiziksel render');
  d.append(note('Sahne geometrisi, kamera, PBR malzemeler ve ışıklar Blender Cycles motorunda hesaplanır.'));
  const room=el('select','studio-search');
  room.setAttribute('aria-label','Render mahali');
  const editor=el('option','','Mevcut kamera');
  editor.value='';
  room.append(editor);
  for(const r of store.rooms||[]){
    if(!r.netPolygon)continue;
    const option=el('option','',r.name);
    option.value=r.boundaryKey;
    room.append(option);
  }
  if(room.options.length===2)room.selectedIndex=1;
  const keepCamera=el('input');
  keepCamera.type='checkbox';
  keepCamera.disabled=!room.value;
  const cameraLabel=el('label','studio-cycle-camera',' Mahal içinde 3D kadrajı koru');
  cameraLabel.prepend(keepCamera);
  room.addEventListener('change',()=>{keepCamera.disabled=!room.value;});
  const size=el('select','studio-search');
  size.setAttribute('aria-label','Cycles çözünürlük');
  for(const [v,t]of [['320','Test · 320 × 180'],['1280','HD'],['1920','Full HD'],['3840','4K']]){
    const option=el('option','',t);
    option.value=v;
    size.append(option);
  }
  size.value='1920';
  const quality=el('select','studio-search');
  quality.setAttribute('aria-label','Cycles örnek sayısı');
  for(const v of [8,32,64,128,256]){
    const option=el('option','',v+' örnek');
    option.value=v;
    quality.append(option);
  }
  quality.value='128';
  const status=note('Blender kurulumu kontrol ediliyor…');
  status.setAttribute('role','status');
  const img=el('img','studio-render-preview');
  img.alt='Blender Cycles render sonucu';
  img.hidden=true;
  let result=null,busy=false,serverReady=false,loginRequired=false;
  const save=button('PNG indir',()=>{
    if(!result)return;
    const link=el('a');
    link.href=result.uri;
    link.download='budeka-cycles-'+result.width+'x'+result.height+'.png';
    link.click();
  });
  save.disabled=true;
  const close=button('Kapat',()=>{if(!busy)d.close();});
  const signIn=button('Merkezi oturum aç',()=>{d.close();teamUI.open();},'studio-primary');
  signIn.hidden=true;
  d.onclose=()=>{if(result)URL.revokeObjectURL(result.uri);};
  d.oncancel=e=>{if(busy)e.preventDefault();};
  const needsLogin=()=>loginRequired&&!teamUI.authHeaders().Authorization;
  const start=button('Cycles render başlat',async()=>{
    if(busy||needsLogin())return;
    busy=true;
    for(const field of [room,keepCamera,size,quality,start,close])field.disabled=true;
    save.disabled=true;
    img.hidden=true;
    if(result)URL.revokeObjectURL(result.uri);
    result=null;
    try{
      app.setViewMode('3d');
      app.setRenderMode('render');
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const selected=store.rooms.find(r=>r.boundaryKey===room.value);
      const width=Number(size.value);
      result=await g.BudekaCycles.render(app.scene3d,store.project,{
        room:selected||null,keepCamera:keepCamera.checked,width,height:Math.round(width*9/16),
        samples:Number(quality.value),onStatus:text=>status.textContent=text
      });
      img.src=result.uri;
      await img.decode();
      img.hidden=false;
      save.disabled=false;
      status.textContent='Cycles PNG · '+width+' × '+result.height+' · '+result.samples+' örnek';
    }catch(error){
      status.textContent=error.message;
    }finally{
      busy=false;
      for(const field of [room,size,quality,close])field.disabled=false;
      keepCamera.disabled=!room.value;
      start.disabled=!serverReady||needsLogin();
      signIn.hidden=!needsLogin();
    }
  },'studio-primary');
  start.disabled=true;
  d.append(room,cameraLabel,size,quality,grid(start,save,close),signIn,status,img);
  if(!d.open)d.showModal();
  fetch('/api/render/status').then(r=>r.json()).then(info=>{
    serverReady=info.cycles===true;
    loginRequired=info.loginRequired===true;
    signIn.hidden=!serverReady||!needsLogin();
    start.disabled=!serverReady||needsLogin();
    if(!serverReady)status.textContent='Blender Cycles sunucuda kullanılamıyor.';
    else status.textContent=needsLogin()?'Sunucu renderı için merkezi oturum açın.':'Blender Cycles hazır';
  }).catch(()=>status.textContent='BUDEKA render sunucusuna erişilemedi.');
}
function showPhysical(){
  const d=projectDialog('studio-physical','Fiziksel GPU render');
  d.append(note('Gerçek path tracing: çoklu ışık sıçraması ve örnek biriktirme. Önce kamera kadrajını ayarlayın. Görsel kalite kaynak model ve malzemelere bağlıdır.'));
  if(!g.BudekaPro?.availability()){d.append(note('Kurulum: python3 serve_budeka.py --prepare-pro'),button('Kapat',()=>d.close()));if(!d.open)d.showModal();return;}
  const quality=el('select','studio-search');for(const [v,t]of [['16','Hızlı · 16 örnek'],['32','Standart · 32 örnek'],['64','Kaliteli · 64 örnek'],['128','Yüksek kalite · 128 örnek']]){const o=el('option','',t);o.value=v;quality.append(o);}quality.value='64';
  const size=el('select','studio-search');for(const [v,t]of [['1280','HD · 1280 × 720'],['1920','Full HD · 1920 × 1080']]){const o=el('option','',t);o.value=v;size.append(o);}
  const status=note('Hazır');status.setAttribute('role','status');const preview=el('img','studio-render-preview');preview.alt='Fiziksel render';preview.hidden=true;let result,controller=null;
  const save=button('PNG indir',()=>{if(!result)return;const a=el('a');a.href=result.uri;a.download='budeka-pathtrace-'+result.width+'x'+result.height+'.png';a.click();});save.disabled=true;
  const start=button('Render başlat',async()=>{if(controller)return;start.disabled=true;quality.disabled=true;size.disabled=true;save.disabled=true;preview.hidden=true;result=null;controller=new AbortController();const signal=controller.signal;try{if(!app.scene3d)throw Error('3D motor yok');app.setViewMode('3d');app.setRenderMode('render');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));await g.BudekaPro.waitForAssets(app.scene3d,store.project,signal,s=>status.textContent=s);const width=Number(size.value);result=await g.BudekaPro.trace(app.scene3d,{width,height:width===1920?1080:720,samples:Number(quality.value),signal,onProgress:(n,max)=>status.textContent=n+' / '+max+' fiziksel örnek'});preview.src=result.uri;await preview.decode();if(preview.naturalWidth!==result.width||preview.naturalHeight!==result.height)throw Error('PNG boyut hatası');preview.hidden=false;save.disabled=false;status.textContent=result.samples+' fiziksel örnek tamamlandı';}catch(e){status.textContent=e.message;}finally{controller=null;start.disabled=false;quality.disabled=false;size.disabled=false;}},'studio-primary');
  const close=button('İptal / kapat',()=>{if(controller)controller.abort();d.close();});d.oncancel=()=>controller?.abort();
  d.append(size,quality,grid(start,save,close),status,preview);if(!d.open)d.showModal();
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
function slopeReport(){try{const modules=store.project.modules.filter(m=>m.slopeCut&&!m.isDecor&&!m.isStandaloneAppliance);if(!modules.length)throw Error('Eğimli modül yok');const result=modules.map(m=>{try{return {id:m.id,name:m.name,...g.BudekaSlope.layout(m)};}catch(e){return {id:m.id,name:m.name,machineReady:false,error:e.message};}});const a=el('a'),url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));a.href=url;a.download='budeka-egimli-panel-geometrisi.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){app.toast(e.message);}}
function delivery(){sidebar.append(section('adekoCAM Üretim Hattı',grid(button('adekoCAM Stüdyo (Ürün · Parça · Kapak)',()=>proUI?.openAdekoCamStudio('urun'),'studio-primary studio-full'),button('Parça & Hafızalı 4-Kenar KB',()=>proUI?.openAdekoCamStudio('parca'),'studio-btn studio-btn-featured'),button('Barkod Etiket & G-Code',()=>proUI?.openAdekoCamStudio('kesim_etiket'),'studio-btn studio-btn-featured'))),section('Pafta ve metraj',grid(button('A3 plan PDF',()=>app.exportLayoutPDF()),button('Ölçekli duvar cephesi',()=>wallFinishUI.open()),button('Düşey kesit PDF',()=>sectionUI.open()),button('DXF',()=>app.exportDXF()),button('Mahaller / m²',()=>app.showRoomReport()),button('Bağlı tasarım metrajı',showTakeoff))),section('Ticari / üretim',grid(button('Teklif',()=>app.openBTOOL('quote')),button('Kesim listesi',()=>app.openBTOOL('cutlist')),button('Plaka optimizasyonu',()=>app.openBTOOL('plates')),button('Aksesuarlar',()=>app.openBTOOL('hardware')),button('Kesim CSV',()=>app.exportCutlistCSV()),button('Eğimli panel geometrisi',slopeReport))),note('CNC ve üretim çıktıları operatör doğrulaması gerektirir.'));}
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
const operationsUI=g.BudekaOperationsUI(app,store,uid);
function workSidebar(){sidebar.append(section('Proje ve teklif',button('Anahtar teslim yönetimi',()=>operationsUI.open(),'studio-primary studio-full'),button('Müşteri / teklif / tahsilat',showCommercial,'studio-primary studio-full'),button('Tasarım metrajı bağla',showTakeoff)),note('Bu projeye ait iş ve maliyet planı.'),section('Hazırlık',button('Standart tadilat kalemleri',addTemplates),button('Mahal metrajı seç',showTakeoff)),section('İşlemler',button('Yeni iş kalemi',()=>editWork(null),'studio-primary studio-full'),button('Excel uyumlu CSV indir',downloadWork)),note('Maliyetler ve satış fiyatları KDV hariç. Eksik veri varsa kâr hesaplanmaz.'));}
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
    input.value=r[key]??'';if(r.sourceKey&&['name','room','unit','qty'].includes(key))input.disabled=true;input.name=key;input.setAttribute('aria-label',label);if(key==='name'||key==='category')input.required=true;fields[key]=input;holder.append(input);form.append(holder);
  }
  if(r.sourceKey)form.append(note('Miktar tasarımdan otomatik gelir. '+(r.sourceIssue||'Ölçü veya tasarım revizyonunda fiyatı yeniden kontrol edin.')));
  const review=el('input');review.type='checkbox';const reviewLabel=el('label','prop-field','Revize tasarımı ve fiyatları kontrol ettim');reviewLabel.prepend(review);if(r.sourceReview)form.append(reviewLabel);
  const total=note(''),err=note('');err.setAttribute('role','alert');
  const currency=v=>v.toLocaleString('tr-TR',{style:'currency',currency:'TRY'});
  function calc(){const qty=W.num(fields.qty.value),cost=W.num(fields.cost.value),price=W.num(fields.price.value);total.textContent='Toplam maliyet: '+(qty===null||cost===null?'—':currency(qty*cost))+' · Toplam satış: '+(qty===null||price===null?'—':currency(qty*price));}
  form.addEventListener('input',calc);calc();
  const save=button('Kaydet',()=>{},'studio-primary');save.type='submit';
  const actions=grid(save,button('Vazgeç',()=>d.close()));actions.classList.add('studio-span-two');
  if(existing)actions.append(button('Kalemi sil',()=>{if(g.confirm('Bu iş kalemi silinsin mi?')){d.close();mutateJobs(rows=>{const i=rows.findIndex(x=>x.id===r.id);if(i>=0)rows.splice(i,1);});}}));
  form.append(total,err,actions);form.addEventListener('submit',e=>{e.preventDefault();try{
    for(const [key,,type]of defs){const raw=fields[key].value;r[key]=type==='number'?W.num(raw):raw.trim();if(type==='number'&&raw!==''&&r[key]===null)throw Error('Geçersiz sayısal değer');}
    if(!r.name||!r.category)throw Error('İş grubu ve iş tanımı zorunludur.');if(r.sourceReview&&review.checked)r.sourceReview=false;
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
    for(const r of filtered){const row=el('tr'),desc=el('td'),owner=el('td'),action=el('td');desc.append(el('strong','',r.name),el('small','studio-secondary-line',[r.category,r.room,r.sourceKey?'Tasarım bağlantılı':'',r.sourceIssue||'',r.sourceReview?'Revizyon kontrolü gerekli':''].filter(Boolean).join(' · ')));owner.append(el('span','',r.owner||'Atanmadı'),el('small','studio-secondary-line',r.due||'Termin yok'));
      const qty=W.num(r.qty),cost=W.num(r.cost),price=W.num(r.price);
      action.append(button('Düzenle',()=>editWork(r)));row.append(desc,el('td','',qty===null?'—':qty.toLocaleString('tr-TR')+' '+r.unit),el('td','',qty===null||cost===null?'—':money(qty*cost)),el('td','',qty===null||price===null?'—':money(qty*price)),el('td','',r.status),owner,action);tb.append(row);}
    if(!filtered.length){const row=el('tr'),cell=el('td','','Eşleşen iş kalemi yok.');cell.colSpan=7;row.append(cell);tb.append(row);}
  }
  search.addEventListener('input',()=>{workQuery=search.value;fill();});filter.addEventListener('change',()=>{workFilter=filter.value;fill();});fill();
}
const moneyCents=c=>(c/100).toLocaleString('tr-TR',{style:'currency',currency:'TRY'});
function projectDialog(id,title){let d=q('#'+id);if(!d){d=el('dialog','studio-help studio-render-dialog');d.id=id;D.body.append(d);}d.replaceChildren(el('h2','',title));return d;}
function showTakeoff(){const E=g.BudekaProject,d=projectDialog('studio-takeoff','Tasarım bağlantılı metraj');d.append(note('Yalnızca teklifinize dahil olacak kalemleri seçin. Bağlanan miktarlar çizim değiştiğinde otomatik güncellenir. Aynı işi manuel kalem olarak ikinci kez eklemeyin.'));const selected=new Set(),linked=new Set(jobs().map(r=>r.sourceKey));const wrap=el('div','studio-table-wrap'),table=el('table','studio-table');const head=el('tr');for(const name of ['Seç','İş / ürün','Mahal','Miktar','Açıklama'])head.append(el('th','',name));table.append(head);for(const r of E.takeoff(store.project)){const tr=el('tr'),td=el('td'),check=el('input');check.type='checkbox';check.checked=linked.has(r.key);check.disabled=linked.has(r.key)||r.qty===null;check.setAttribute('aria-label',r.name+' '+r.room);check.onchange=()=>{if(check.checked)selected.add(r.key);else selected.delete(r.key);};td.append(check);tr.append(td,el('td','',r.name),el('td','',r.room),el('td','',r.qty===null?'Doğrulanmadı':r.qty+' '+r.unit),el('td','',r.detail));table.append(tr);}wrap.append(table);d.append(wrap,grid(button('Seçilenleri bağla',()=>{if(!selected.size){app.toast('Yeni kalem seçin');return;}store.mutate(p=>E.link(p,[...selected],uid),{reason:'takeoff_link'});d.close();activate('work');},'studio-primary'),button('Kapat',()=>d.close())));if(!d.open)d.showModal();}
function showCommercial(){const E=g.BudekaProject,d=projectDialog('studio-commercial','Müşteri, teklif ve tahsilat');const p=store.project,c=E.ensure(p);const error=note('');error.setAttribute('role','alert');const action=(fn)=>{try{const result=JSON.parse(JSON.stringify(store.project));fn(result);store.mutate(proj=>{proj.meta=result.meta;proj.commercial=result.commercial;},{history:false,reason:'commercial'});store.undoStack=[];store.redoStack=[];if(stage==='work')renderWork();showCommercial();}catch(e){error.textContent=e.message;}};const customer=el('input','studio-search');customer.placeholder='Müşteri / firma adı';customer.value=p.meta.customer||'';customer.setAttribute('aria-label','Müşteri adı');const vat=el('input','studio-search');vat.type='number';vat.min='0';vat.max='100';vat.step='0.1';vat.value=p.meta.vatRate??20;vat.setAttribute('aria-label','KDV oranı');const saveMeta=proj=>{if(!customer.value.trim()||vat.value===''||!vat.validity.valid)throw Error('Müşteri adı ve geçerli KDV oranı gerekli');proj.meta.customer=customer.value.trim();proj.meta.vatRate=Number(vat.value);};d.append(note('Müşteri ve KDV oranını girin. Tam fiyatlandırılmış iş kalemleri teklifin sabit kopyasına alınır.'),customer,vat,grid(button('Müşteri bilgilerini kaydet',()=>action(saveMeta)),button('Yeni teklif oluştur',()=>action(proj=>{saveMeta(proj);E.createQuote(proj,uid(),new Date().toISOString().slice(0,10));}),'studio-primary')),error);
for(const quote of c.quotes.slice().reverse()){const current=E.current(p,quote),paid=E.paid(p,quote.id);const item=section('Teklif '+quote.number+' — '+quote.status,el('strong','',moneyCents(quote.total)+' KDV dahil'),note(current?'Tasarım ve fiyatlar güncel.':'Tasarım veya fiyat değişti; bu teklif tarihi kopyadır.'));item.append(button('Müşteri teklifini indir',()=>{const a=el('a'),url=URL.createObjectURL(new Blob([E.customerHtml(quote)],{type:'text/html;charset=utf-8'}));a.href=url;a.download='budeka-teklif-'+quote.number+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}));if(quote.status==='Taslak'&&current)item.append(button('Müşteri onayını kaydet',()=>{if(g.confirm('Müşterinin yazılı onayını aldınız mı?'))action(proj=>E.approve(proj,quote.id,new Date().toISOString()));}));if(quote.status==='Onaylandı'){item.append(note('Tahsilat: '+moneyCents(paid)+' · Kalan: '+moneyCents(quote.total-paid)));for(const pay of c.payments.filter(x=>x.quoteId===quote.id))item.append(note(pay.date+' · '+moneyCents(pay.cents)+' · '+pay.note));const amount=el('input','studio-search');amount.type='number';amount.min='0.01';amount.step='0.01';amount.placeholder='Tahsilat TL';amount.setAttribute('aria-label','Tahsilat TL');const date=el('input','studio-search');date.type='date';date.value=new Date().toLocaleDateString('sv-SE');date.setAttribute('aria-label','Tahsilat tarihi');const memo=el('input','studio-search');memo.placeholder='Dekont / açıklama';item.append(amount,date,memo,button('Tahsilatı kaydet',()=>action(proj=>E.payment(proj,uid(),quote.id,Number(amount.value),date.value,memo.value))));}d.append(item);}d.append(button('Kapat',()=>d.close(),'studio-primary'));if(!d.open)d.showModal();}
const keys=[['Kaydet / JSON','Ctrl + S','⌘ + S'],['Proje aç','Ctrl + O','⌘ + O'],['Yeni proje','Ctrl + N','⌘ + N'],['Geri al','Ctrl + Z','⌘ + Z'],['Yinele','Ctrl + Y / Ctrl + Shift + Z','⌘ + Shift + Z'],['Seç / taşı','V','V'],['Duvar','W','W'],['Ölçü çiz','M','M'],['Döndür 90°','R','R'],['Seçiliyi sil','Delete','Delete / Backspace'],['Dik çizim','F8','F8 (Fn gerekebilir)'],['Yakalama','F3 / F9','F3 / F9 (Fn gerekebilir)'],['Ölçü yönü','↑ ↓ ← →','↑ ↓ ← →'],['Sayısal ölçü','Rakamlar + Enter','Rakamlar + Return'],['İptal','Esc','Esc']];
async function showArchive(){
  let d=q('#studio-archive');if(!d){d=el('dialog','studio-help');d.id='studio-archive';D.body.append(d);}
  d.replaceChildren(el('h2','','Yerel proje arşivi'),note('Anlık yedekler bu tarayıcı ve sabit yerel adreste tutulur. Ayrıca JSON dosyası indirin.'),button('Kapat',()=>d.close(),'studio-primary'));if(!d.open)d.showModal();
  try{const rows=await g.BudekaArchive.list();if(!rows.length)d.append(note('Henüz arşiv yedeği yok.'));for(const row of rows){const line=el('div','studio-room-row');line.append(el('span','',row.name+' · '+new Date(row.created).toLocaleString('tr-TR')),button('Aç',async()=>{if(!g.confirm('Mevcut projeyi yedekledikten sonra arşiv kopyası açılsın mı?'))return;try{const doc=await g.BudekaArchive.get(row.id);store.loadProjectObject(doc);d.close();activate('space');app.canvas2d.fitView();}catch(e){app.toast(e.message);}}),button('JSON',async()=>{try{const doc=await g.BudekaArchive.get(row.id);const a=el('a'),url=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));a.href=url;a.download='budeka-arsiv-'+row.id+'.bdk.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){app.toast(e.message);}}));d.append(line);}}catch(e){d.append(note('Arşiv okunamadı: '+e.message));}
}
function showHelp(){let d=q('#studio-shortcuts');if(!d){d=el('dialog','studio-help');d.id='studio-shortcuts';d.append(el('h2','','Klavye kısayolları'),note('Ölçü veya duvar çiziminde ilk noktayı seçin. Fare yönü belirler; yön tuşları ekseni kilitler. 1250,5 yazıp Enter ile onaylayın.'));const t=el('table','studio-table'),head=el('tr');for(const v of ['İşlem','Windows','Mac'])head.append(el('th','',v));t.append(head);for(const values of keys){const r=el('tr');for(const v of values)r.append(el('td','',v));t.append(r);}d.append(t,button('Kapat',()=>d.close(),'studio-primary'));D.body.append(d);}if(!d.open)d.showModal();}
g.addEventListener('keydown',e=>{if(e.defaultPrevented||e.isComposing||D.querySelector('dialog[open]')||D.querySelector('.modal-backdrop:not(.hidden)'))return;const target=e.target;if(target?.closest?.('input,textarea,select,[contenteditable=true]'))return;const k=e.key.toLowerCase();if(e.ctrlKey||e.metaKey){const fn={s:()=>app.saveProjectJSON(),o:()=>q('#open-project-input').click(),n:newProject}[k];if(fn){e.preventDefault();e.stopImmediatePropagation();fn();}return;}if(e.altKey||stage==='work')return;if(k==='escape'){app.setActiveTool('select');return;}if(app.canvas2d.wallDraft||app.canvas2d.measureDraft||app.canvas2d.cadDraft)return;const scMap=g.BudekaProSuite?g.BudekaProSuite.loadShortcuts():{select:'v',wall:'w',measure:'m',pushpull:'p',tape_guide:'t',line:'l',rect:'k',circle:'c'};const toolEntry=Object.entries(scMap).find(([act,keyCh])=>keyCh===k&&['select','wall','measure','pushpull','tape_guide','line','rect','circle'].includes(act));if(toolEntry){e.preventDefault();e.stopImmediatePropagation();if(!['space','furniture','materials'].includes(stage))activate('space');app.setActiveTool(toolEntry[0]);}},true);
store.subscribe((_s,reason)=>{refreshRooms();syncQuickBar();if(store.ui.activeRightTab==='tray'){const ib=q('#inspector-body');if(ib)proUI?.renderSketchUpTray(ib);}if(reason==='custom_catalog'&&stage==='furniture'){category='custom';sidebar.replaceChildren(el('h2','','Mobilya'));furniture();}if(reason==='selection'&&store.ui.selectedId&&stage!=='work'){const rp=q('#right-panel');if(g.innerWidth>960){rp.classList.remove('collapsed');app.setRightTab('properties');resize();}}if(['project_loaded','undo','redo'].includes(reason)&&stage==='work')renderWork();});
D.body.classList.add('studio-modern');refreshRooms();syncQuickBar();activate('space');
});
})(window);
