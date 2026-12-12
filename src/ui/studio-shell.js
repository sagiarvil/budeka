(function(g){'use strict';
g.addEventListener('DOMContentLoaded',()=>{
const app=g.BUDEKAAppInstance;if(!app)return;
const store=app.store,W=g.BudekaWork,D=document;
const el=(tag,cls,text)=>{const n=D.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
const q=s=>D.querySelector(s);

/* Crisp Architectural & SketchUp/ADeko Vector Icon Registry */
const ICONS={
  newPage:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M12 11v6 M9 14h6',
  folder:'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z',
  sheet:'M3 4h18v16H3z M3 15h18 M13 15v5 M7 8h6 M7 11h4',
  tray:'M3 4h18v16H3z M15 4v16 M17 8h2 M17 12h2 M17 16h2',
  sliders:'M4 6h16 M4 12h16 M4 18h16 M8 4v4 M15 10v4 M10 16v4',
  kbd:'M3 6h18v12H3z M7 10h.01 M11 10h.01 M15 10h.01 M7 14h10',
  save:'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z M17 21v-8H7v8 M7 3v5h8',
  full:'M8 3H5a2 2 0 0 0-2 2v3 M16 3h3a2 2 0 0 1 2 2v3 M8 21H5a2 2 0 0 1-2-2v-3 M16 21h3a2 2 0 0 0 2-2v-3',
  select:'M5 3l14 8-6.5 2L9 19.5z',
  wall:'M3 6h18v5H3z M3 13h18v5H3z M9 6v5 M15 13v5',
  room4:'M4 4h16v16H4z M4 9h3 M17 15h3',
  lroom:'M4 4h10v6h6v10H4z',
  door:'M5 20V4h11v16 M5 20a11 11 0 0 1 11-11',
  window:'M3 6h18v12H3z M12 6v12 M3 12h18',
  column:'M6 6h12v12H6z M6 6l12 12 M18 6L6 18',
  beam:'M3 5h18v4H3z M6 9v10 M18 9v10',
  measure:'M3 12h18 M3 8v8 M21 8v8 M8 10v4 M16 10v4',
  linkDim:'M4 15h16 M4 12v6 M20 12v6 M9 8h6',
  pushpull:'M12 3v9 M8.5 6.5L12 3l3.5 3.5 M5 13h14v8H5z',
  guide:'M4 20L20 4 M6 14l4 4 M11 9l4 4',
  line:'M4 19L20 5 M4 19h.01 M20 5h.01',
  rect:'M4 6h16v12H4z',
  circle:'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0 -16 0',
  arc:'M4 18A11 11 0 0 1 20 18 M12 7v2',
  offset:'M5 5h14v14H5z M8.5 8.5h7v7h-7z',
  extrude:'M12 3l8 4.5v9L12 21l-8-4.5v-9z M12 12l8-4.5 M12 12v9 M12 12L4 7.5',
  water:'M12 3s6 7 6 11a6 6 0 1 1-12 0c0-4 6-11 6-11z',
  flue:'M7 20V9h10v11 M5 9l7-6 7 6',
  socket:'M12 12m-8 0a8 8 0 1 0 16 0a8 8 0 1 0 -16 0 M9.5 12h.01 M14.5 12h.01',
  gas:'M12 3c3 4 5 6.5 5 10a5 5 0 0 1-10 0c0-2.5 1.5-5 3-7 0 2 1 3 2 3 0-2 0-4 0-6z',
  ceiling:'M3 5h18v4H3z M6 13h12v3H6z',
  area:'M4 4h7v7H4z M13 4h7v7h-7z M4 13h16v7H4z',
  undo:'M9 14L4 9l5-5 M4 9h10.5a5.5 5.5 0 0 1 0 11H12',
  redo:'M15 14l5-5-5-5 M20 9H9.5a5.5 5.5 0 0 0 0 11H12',
  copy:'M9 9h11v11H9z M4 15V4h11',
  rotate:'M20 11A8 8 0 1 0 18 16.5 M20 6v5h-5',
  trash:'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13',
  v2d:'M4 4h16v16H4z M4 12h10 M14 4v16',
  vsplit:'M3 4h18v16H3z M12 4v16',
  v3d:'M12 3l8 4.5v9L12 21l-8-4.5v-9z M12 12l8-4.5 M12 12v9 M12 12L4 7.5',
  velev:'M3 19h18 M5 19V7h14v12 M9 19v-7h6v7',
  fit:'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5 M9 9l6 6 M15 9l-6 6',
  cut:'M3 12h18 M8 5l4 4 4-4 M8 19l4-4 4 4',
  sun:'M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0 M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2',
  magic:'M15 4l5 5L8 21H3v-5z M12 7l5 5 M5 4v3 M3.5 5.5h3',
  carcass:'M4 4h16v16H4z M7 4v16 M17 4v16 M7 12h10',
  panels:'M4 4h16v16H4z M4 9h16 M4 15h16 M12 9v6',
  palette:'M12 3a9 9 0 1 0 0 18c1.5 0 2.5-1 2.5-2.2 0-.6-.2-1.1-.6-1.5-.4-.4-.6-.9-.6-1.5 0-1.2 1-2.2 2.2-2.2H17a4 4 0 0 0 4-4C21 5.9 17 3 12 3z',
  cubePlus:'M4 4h16v16H4z M12 8v8 M8 12h8',
  library:'M4 19V5h4v14z M10 19V5h4v14z M16 7l4 1-2 11-4-1z',
  snap:'M6 4v7a6 6 0 0 0 12 0V4 M4 4h4 M16 4h4',
  doors:'M5 3h14v18H5z M12 3v18 M9.5 12h.01 M14.5 12h.01',
  texture:'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  tile:'M3 3h18v18H3z M3 9h18 M3 15h18 M9 3v18 M15 3v18',
  hatch:'M4 4h16v16H4z M4 10l6-6 M4 16l12-12 M8 20l12-12 M14 20l6-6',
  cam:'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z M12 13m-3.5 0a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0 -7 0',
  eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z M12 12m-3 0a3 3 0 1 0 6 0a3.5 3.5 0 1 0 -6 0',
  light:'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-4 10.5V16h8v-2.5A6 6 0 0 0 12 3z',
  cnc:'M4 5h16v14H4z M8 9h8 M8 13h5 M17 13v3',
  barcode:'M4 6v12 M7 6v12 M10 6v12 M14 6v12 M17 6v12 M20 6v12',
  pdf:'M6 3h9l4 4v14H6z M15 3v4h4 M9 13h6 M9 17h4',
  check:'M5 12.5l4.5 4.5L19 7.5',
  reno:'M14 4l6 6-2 2-6-6z M11 7L4 14v6h6l7-7 M15 16h6 M18 13v6',
  calc:'M5 3h14v18H5z M8 7h8v3H8z M8 14h2 M11 14h2 M14 14h2 M8 17h2 M11 17h2 M14 17h2',
  whatsapp:'M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.6-5.1A8.5 8.5 0 1 1 21 11.5z M9.5 8.5c.3-.6.7-.6 1-.6h.7c.2 0 .5.1.6.4l.8 1.9c.1.2 0 .5-.1.7l-.5.6c.5.9 1.3 1.7 2.2 2.2l.6-.5c.2-.1.5-.2.7-.1l1.9.8c.3.1.4.4.4.6v.7c0 .3 0 .7-.6 1-.6.3-1.9.4-3.7-.4-1.8-.8-3.4-2.4-4.2-4.2-.8-1.8-.7-3.1-.4-3.7z'
};

function svgIcon(name,size=17){
  const s=D.createElementNS('http://www.w3.org/2000/svg','svg');
  s.setAttribute('viewBox','0 0 24 24');
  s.setAttribute('width',String(size));
  s.setAttribute('height',String(size));
  s.setAttribute('class','studio-svg-ico');
  s.setAttribute('aria-hidden','true');
  const p=D.createElementNS(s.namespaceURI,'path');
  p.setAttribute('d',ICONS[name]||ICONS.cubePlus);
  p.setAttribute('fill','none');
  p.setAttribute('stroke','currentColor');
  p.setAttribute('stroke-width','1.85');
  p.setAttribute('stroke-linecap','round');
  p.setAttribute('stroke-linejoin','round');
  s.append(p);
  return s;
}

const button=(text,fn,cls='studio-btn')=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',fn);return b;};
const iconAction=(iconName,ariaLabel,fn,cls='studio-btn studio-ico-only',shortText=null)=>{
  const b=el('button',cls);
  b.type='button';
  b.setAttribute('aria-label',ariaLabel);
  b.title=ariaLabel;
  b.append(svgIcon(iconName,16));
  if(shortText)b.append(el('span','',shortText));
  b.addEventListener('click',fn);
  return b;
};
const tileBtn=(iconName,shortLabel,fn,opts={})=>{
  const b=el('button',opts.cls||'studio-btn studio-icon-tile');
  b.type='button';
  if(opts.aria)b.setAttribute('aria-label',opts.aria);
  b.title=opts.title||opts.aria||shortLabel;
  b.append(svgIcon(iconName,19),el('span','studio-tile-lbl',shortLabel));
  b.addEventListener('click',fn);
  return b;
};
const tileTool=(iconName,shortLabel,id,aria)=>{
  const b=tileBtn(iconName,shortLabel,()=>app.setActiveTool(id),{aria:aria||shortLabel});
  b.dataset.tool=id;
  return b;
};
const barTool=(iconName,shortLabel,id,aria)=>{
  const b=iconAction(iconName,aria||shortLabel,()=>app.setActiveTool(id),'studio-btn studio-bar-tool',shortLabel);
  b.dataset.tool=id;
  return b;
};
const barView=(iconName,shortLabel,id,aria)=>{
  const b=iconAction(iconName,aria||shortLabel,()=>{if(stage==='work')activate('space');
q('.budeka-icon-17')?.addEventListener('click',()=>g.BudekaWelcome?.openWelcomeHub?.(app,store,{force:true}));
g.BudekaWelcome?.openWelcomeHub?.(app,store);app.setViewMode(id);},'studio-btn studio-bar-view',shortLabel);
  b.dataset.view=id;
  return b;
};
const section=(title,...children)=>{const s=el('section','studio-group');s.append(el('h3','',title),...children);return s;};
const grid=(...nodes)=>{const n=el('div','studio-tool-grid');n.append(...nodes);return n;};
const note=t=>el('p','studio-note',t);

const legacy=['.menu-bar','.top-icon-toolbar','.rail-left','.rail-right','.sheet-tab-strip','.cmd-console'];
legacy.forEach(s=>q(s)?.classList.add('studio-legacy'));
const header=q('.win-titlebar'),right=q('.win-title-right');
const title=q('.win-title-left');title.querySelector('.budeka-icon-17').textContent='B';title.classList.add('studio-brand');
const preset=q('#preset-select'),status=q('#studio-save-state');
preset?.classList.remove('studio-legacy');

const projectMenu=el('details','studio-project-menu');
const projSum=el('summary','');
projSum.append(svgIcon('folder',15),el('span','','Projeler'));
projectMenu.append(projSum);
const pop=el('div','studio-popover');
projectMenu.append(pop);

function newProject(){
  if(proUI){proUI.openQuickBlankPage();return;}
  if(!g.confirm('Yeni boş proje açılacak. Önce mevcut projeyi JSON olarak kaydedin. Devam?'))return;
  const p=g.ADekoWizards.buildHomeDemo();
  for(const k of ['walls','openings','columns','mepPoints','modules','dimensions','cadEntities','solids','lights','workItems'])p[k]=[];
  p.roomMeta={};delete p.commercial;delete p.operations;delete p.detachedRoomMeta;p.meta.name='Yeni proje';
  store.loadProjectObject(p);activate('space');
q('.budeka-icon-17')?.addEventListener('click',()=>g.BudekaWelcome?.openWelcomeHub?.(app,store,{force:true}));
g.BudekaWelcome?.openWelcomeHub?.(app,store);app.canvas2d.fitView();
}
const proUI=g.BudekaProUI?g.BudekaProUI(app,store):null;
app.proUI=proUI;
const openEasyBlank=()=>{projectMenu.open=false;if(proUI)proUI.openQuickBlankPage();else newProject();};
const teamUI=g.BudekaTeamUI(app,store);
app.teamUI=teamUI;
if(preset)preset.addEventListener('change',()=>{projectMenu.open=false;});

pop.append(
  button('Başlangıç ekranı',()=>{projectMenu.open=false;g.BudekaWelcome?.openWelcomeHub?.(app,store,{force:true});},'studio-btn studio-btn-featured'),
  button('Yeni boş sayfa & ölçü',openEasyBlank,'studio-btn studio-btn-featured'),
  button('L-Tipi / nişli oda kur',()=>{projectMenu.open=false;proUI?.openQuickBlankPage('l_room');}),
  button('Antetli mimari pafta',()=>{projectMenu.open=false;proUI?.openArchitecturalSheetModal?.();}),
  button('Merkezi proje arşivi',()=>{projectMenu.open=false;teamUI.open();}),
  button('Proje arşivi',()=>{projectMenu.open=false;showArchive();}),
  button('Arşive anlık yedek',async()=>{projectMenu.open=false;try{await g.BudekaArchive.save(store.project);app.toast('Arşiv yedeği kaydedildi');}catch(e){app.toast('Arşiv hatası: '+e.message);}}),
  button('Örnek daire',()=>{projectMenu.open=false;app.openHomeDemo();activate('space');}),
  button('Dosya aç',()=>{projectMenu.open=false;q('#open-project-input').click();}),
  button('DWG / DXF içe aktar',()=>{projectMenu.open=false;q('#import-dxf-input').click();}),
  preset
);
D.addEventListener('click',e=>{if(projectMenu.open&&!projectMenu.contains(e.target))projectMenu.open=false;});

right.replaceChildren(
  status,
  iconAction('newPage','+ Yeni Boş Sayfa',openEasyBlank,'studio-btn studio-btn-newblank','Yeni Oda'),
  projectMenu,
  iconAction('sliders','Özellikler',()=>app.toggleRightPanel('tray'),'studio-btn','Özellikler'),
  iconAction('kbd','Kısayollar',showHelp,'studio-btn studio-ico-only'),
  iconAction('whatsapp','WhatsApp ile Final Çıktı Gönder',()=>g.BudekaWhatsApp?.openDialog?.(app,store),'studio-btn studio-btn-wp','WhatsApp'),
  iconAction('save','Kaydet / indir',()=>app.saveProjectJSON(),'studio-primary','Kaydet')
);

const nav=el('nav','studio-nav');nav.setAttribute('aria-label','Çalışma alanları');header.after(nav);
const flowBar=el('div','studio-flow-bar');flowBar.setAttribute('aria-label','Önerilen iş akışı');nav.after(flowBar);
const bar=el('div','studio-actionbar');flowBar.after(bar);
const group1=el('div','studio-inline'),groupMid=el('div','studio-dim-capsule'),group2=el('div','studio-inline');

const focusButton=iconAction('full','Tam ekran',toggleFocus,'studio-btn studio-ico-only');
focusButton.id='studio-fullscreen';
focusButton.setAttribute('aria-pressed','false');
const focusProperties=button('Model özellikleri',()=>{
  const open=D.body.classList.toggle('studio-focus-inspector');
  focusProperties.setAttribute('aria-expanded',String(open));
  if(open)app.toggleRightPanel('properties',true);
  resize();
});
focusProperties.hidden=true;
focusProperties.setAttribute('aria-controls','right-panel');

let panelWasCollapsed=false;
function setFocus(active){
  if(active===D.body.classList.contains('studio-focus'))return;
  const panel=q('#right-panel');
  if(active)panelWasCollapsed=panel.classList.contains('collapsed');
  else panel.classList.toggle('collapsed',panelWasCollapsed);
  D.body.classList.toggle('studio-focus',active);
  D.body.classList.remove('studio-focus-inspector');
  focusProperties.hidden=!active;
  focusProperties.setAttribute('aria-expanded','false');
  focusButton.setAttribute('aria-pressed',String(active));
  focusButton.title=active?'Tam ekrandan çık (Esc)':'Tam ekran';
  resize();
}
function toggleFocus(){
  const active=!D.body.classList.contains('studio-focus');
  setFocus(active);
  if(active&&!D.fullscreenElement&&D.documentElement.requestFullscreen){
    D.documentElement.requestFullscreen().catch(()=>{});
  }else if(!active&&D.fullscreenElement===D.documentElement){
    D.exitFullscreen().catch(()=>{});
  }
}
D.addEventListener('fullscreenchange',()=>{if(!D.fullscreenElement)setFocus(false);});
g.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!D.body.classList.contains('studio-focus')||
     D.querySelector('dialog[open], .modal-backdrop:not(.hidden)'))return;
  e.preventDefault();e.stopImmediatePropagation();toggleFocus();
},true);

const stageHistory=[];
const goBack=()=>{
  const prev=stageHistory.pop();
  if(prev){activate(prev.stage,true);app.setViewMode(prev.view);}
  else if(stage!=='space'){activate('space',true);app.setViewMode('2d');}
  else{g.BudekaWelcome?.openWelcomeHub?.(app,store,{force:true});}
};
const backBtn=button('← Geri',goBack,'studio-btn studio-btn-back');
backBtn.id='studio-back-btn';
backBtn.title='Önceki çalışma alanına dön';
backBtn.disabled=false;

const undoBtn=iconAction('undo','Geri Al (Ctrl+Z)',()=>store.undo(),'studio-btn');
undoBtn.textContent='';undoBtn.append(svgIcon('undo',14),el('span','','Geri Al'));
const redoBtn=iconAction('redo','Yinele (Ctrl+Y)',()=>store.redo(),'studio-btn');
redoBtn.textContent='';redoBtn.append(svgIcon('redo',14),el('span','','Yinele'));
const fitBtn=iconAction('v2d','Ekrana Sığdır',()=>{app.canvas2d?.fitView();app.toast('Görünüm sığdırıldı');},'studio-btn');

const syncHistoryButtons=()=>{
  undoBtn.disabled=!(store.undoStack&&store.undoStack.length);
  redoBtn.disabled=!(store.redoStack&&store.redoStack.length);
  backBtn.disabled=false;
};
store.subscribe(syncHistoryButtons);
syncHistoryButtons();

const sep1=el('span','studio-vsep');
function buildSingleWallCoffeeProject(widthCm=320,heightCm=270,name){
  const wMm=Math.max(800,Math.round(Number(widthCm)||320)*10);
  const hMm=Math.max(2200,Math.round(Number(heightCm)||270)*10);
  const p=g.ADekoWizards?.buildEmptyRoomProject?.({name:name||`Kahve Köşesi (${widthCm} cm Tek Duvar)`,width:wMm,depth:2200,height:hMm,thickness:150});
  if(!p)return null;
  const backWall=(p.walls||[]).reduce((best,w)=>{
    const midY=(w.y1+w.y2)/2;
    const isH=Math.abs(w.y1-w.y2)<5;
    if(!isH)return best;
    if(!best||midY<(best.y1+best.y2)/2)return w;
    return best;
  },null);
  p.walls=backWall?[backWall]:(p.walls||[]).slice(0,1);
  p.openings=[];p.columns=[];p.mepPoints=[];p.modules=[];
  p.globalStyle={...(p.globalStyle||{}),customColors:{...(p.globalStyle?.customColors||{}),wall:'#F5F4F0',floor:'#E5DCCF',counter:'#D6D2CA'}};
  return p;
}

function resetCanvasForStage(targetStage){
  const ok=g.confirm(targetStage==='coffee'
    ?'Mevcut tuval temizlenip temiz Tek Duvar (320 cm) Kahve Köşesi açılacak. Devam?'
    :'Mevcut tuvaldeki tüm duvar ve modüller temizlenecek. Devam?');
  if(!ok)return;
  if(targetStage==='coffee'){
    const p=buildSingleWallCoffeeProject(320,270);
    if(p){
      store.loadProjectObject(p);
      app.setViewMode('split');
      setTimeout(()=>{app.canvas2d?.fitView?.();app.scene3d?.setCameraPreset?.('front');},80);
      app.toast('Temiz Kahve Köşesi duvarı (320 cm) hazır — model seçin');
      return;
    }
  }
  const p=g.ADekoWizards?.buildEmptyRoomProject?.({name:'Yeni Temiz Sayfa',width:3600,depth:2800,height:2700,thickness:150});
  if(p){
    p.walls=[];p.openings=[];p.columns=[];p.mepPoints=[];p.modules=[];p.dimensions=[];p.cadEntities=[];
    store.loadProjectObject(p);
    app.setViewMode('2d');
    app.toast('Tuval sıfırlandı');
  }
}

const resetCanvasBtn=button('Sıfırla',()=>resetCanvasForStage(stage),'studio-btn studio-btn-danger');
resetCanvasBtn.title='Tuvali temizle ve aktif sekmenin başlangıç yapısını aç';
resetCanvasBtn.setAttribute('aria-label','Tuvali sıfırla');

group1.append(
  backBtn,
  focusButton,
  barTool('select','Seç','select','Seç / taşı (Esc)'),
  barTool('wall','Duvar','wall','Duvar çiz (W)'),
  barTool('measure','Ölç','measure','Ölç (DI)'),
  barTool('pushpull','İt/Çek','pushpull','İt / Çek (P)'),
  focusProperties,
  sep1,
  undoBtn,
  redoBtn,
  iconAction('copy','Kopyala',()=>store.duplicateSelected()),
  iconAction('rotate','Döndür',()=>store.rotateSelected(90)),
  fitBtn,
  iconAction('trash','Sil (Del)',()=>app.deleteSelectedOrMulti(),'studio-btn studio-ico-only studio-btn-danger'),
  resetCanvasBtn
);

/* Compact Inline Dimension Capsule (Replaces whole noisy 2nd toolbar row!) */
const unitWrap=el('div','studio-unit-pills');
for(const u of ['cm','mm','m']){
  const ub=button(u.toUpperCase(),()=>{store.setUI({displayUnit:u},'unit_changed');syncQuickBar();},'studio-unit-pill');
  ub.dataset.unit=u;
  unitWrap.append(ub);
}
const qbBadge=el('span','studio-qb-badge','Oda');
const qbW=el('input','studio-qb-input'),qbD=el('input','studio-qb-input'),qbH=el('input','studio-qb-input');
for(const [inp,ph,al] of [[qbW,'En','Hızlı genişlik'],[qbD,'Boy','Hızlı derinlik'],[qbH,'Yük.','Hızlı yükseklik']]){
  inp.type='number';inp.step='any';inp.placeholder=ph;inp.setAttribute('aria-label',al);
}
const applyQuickDims=()=>{
  const S=g.BudekaProSuite;if(!S)return;
  const u=store.ui.displayUnit||'cm';
  const v1=S.fromDisplayUnit(qbW.value,u),v2=S.fromDisplayUnit(qbD.value,u),v3=S.fromDisplayUnit(qbH.value,u);
  const sel=store.getSelectedEntity(),st=store.ui.selectedType;
  if(sel&&st==='module'){
    store.mutate(p=>{const m=p.modules.find(x=>x.id===sel.id);if(!m)return;if(Number.isFinite(v1)&&v1>=120)m.w=v1;if(Number.isFinite(v2)&&v2>=100)m.d=v2;if(Number.isFinite(v3)&&v3>=180)m.h=v3;},{reason:'quick_dim_module'});
    app.toast(`${sel.code} güncellendi`);
  }else if(sel&&st==='wall'){
    if(S.resizeWallSmart)S.resizeWallSmart(store,sel.id,v1,v2,v3);
    app.canvas2d?.requestDraw();
    app.toast(`${sel.name||'Duvar'} güncellendi`);
  }else if(sel&&st==='opening'){
    store.mutate(p=>{const o=p.openings.find(x=>x.id===sel.id);if(!o)return;if(Number.isFinite(v1)&&v1>=200)o.widthMm=v1;if(Number.isFinite(v2)&&v2>=0)o.sillMm=v2;if(Number.isFinite(v3)&&v3>=200)o.heightMm=v3;},{reason:'quick_dim_opening'});
    app.toast('Açıklık güncellendi');
  }else if(Number.isFinite(v1)&&Number.isFinite(v2)&&v1>=300&&v2>=300){
    const hVal=Number.isFinite(v3)&&v3>=1000?v3:2700;
    const proj=g.ADekoWizards.buildEmptyRoomProject({name:store.project.meta?.name||'Yeni Oda',width:v1,depth:v2,height:hVal,thickness:150});
    store.loadProjectObject(proj);app.setViewMode('2d');app.canvas2d?.fitView();
    app.toast(`${S.formatLength(v1,u)} × ${S.formatLength(v2,u)} oda kuruldu`);
  }
};
for(const inp of [qbW,qbD,qbH])inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();applyQuickDims();}});
const qbApplyBtn=iconAction('check','Ölçüyü uygula',applyQuickDims,'studio-btn studio-ico-only studio-btn-featured');
groupMid.append(unitWrap,qbBadge,qbW,el('span','studio-qb-x','×'),qbD,el('span','studio-qb-x','×'),qbH,qbApplyBtn);

const btnSection3D=iconAction('cut','Canlı 3D Kesit Düzlemi',()=>{
  const cur=app.scene3d?.sectionPlaneState||{enabled:false,axis:'y',ratio:0.52,flip:false};
  const next={...cur,enabled:!cur.enabled};
  if(next.enabled&&store.ui.viewMode==='2d')app.setViewMode('3d');
  app.scene3d?.setSectionPlane?.(next);
  btnSection3D.classList.toggle('active',next.enabled);
  app.toast(next.enabled?'Canlı 3D Kesit aktif (Tepsiden kaydırabilirsiniz)':'3D Kesit kapatıldı');
},'studio-btn studio-ico-only');

let sunIdx=1;
const sunHours=[9.5,13.5,17.5];
const btnSun3D=iconAction('sun','Güneş & Saat Gölgesi',()=>{
  sunIdx=(sunIdx+1)%sunHours.length;
  const h=sunHours[sunIdx];
  if(store.ui.viewMode==='2d')app.setViewMode('3d');
  const res=app.scene3d?.setSolarTime?.({hour:h,month:6,northDeg:0});
  app.toast(`Güneş saati: ${res?res.label:h+':00'}`);
},'studio-btn studio-ico-only');

const roomSelect=el('select','studio-search studio-room-select');
roomSelect.setAttribute('aria-label','Aktif mahal');
roomSelect.onchange=()=>store.setUI({activeRoomKey:roomSelect.value||null},'active_room');

group2.append(
  barView('v2d','2D','2d','2D plan'),
  barView('vsplit','2D+3D','split','2D + 3D'),
  barView('v3d','3D','3d','3D'),
  barView('velev','Cephe','elevation','Cephe'),
  q('#elevation-wall-select'),
  iconAction('fit','Sığdır',()=>{app.canvas2d.fitView();app.canvas2d.requestDraw();app.scene3d?.setCameraPreset('iso');},'studio-btn studio-ico-only studio-btn-accent'),
  roomSelect
);
bar.append(group1,groupMid,group2);

function syncQuickBar(){
  const S=g.BudekaProSuite;if(!S)return;
  const u=store.ui.displayUnit||'cm';
  unitWrap.querySelectorAll('.studio-unit-pill').forEach(b=>b.classList.toggle('active',b.dataset.unit===u));
  const activeInp=D.activeElement;
  if(![qbW,qbD,qbH].includes(activeInp)){
    const sel=store.getSelectedEntity(),st=store.ui.selectedType;
    qbBadge.classList.toggle('is-sel',!!sel);
    if(sel&&st==='module'){qbBadge.textContent=sel.code||'Modül';qbW.value=S.toDisplayUnit(sel.w,u);qbD.value=S.toDisplayUnit(sel.d,u);qbH.value=S.toDisplayUnit(sel.h,u);}
    else if(sel&&st==='wall'){const p=g.ADekoGeometry.computeWallPolygon?.(sel,store.project.walls||[]);const wlen=p?p.inLen:g.ADekoGeometry.wallMetrics(sel).len;qbBadge.textContent=sel.name||'Duvar';qbW.value=S.toDisplayUnit(wlen,u);qbD.value=S.toDisplayUnit(sel.thickness||150,u);qbH.value=S.toDisplayUnit(sel.height||2700,u);}
    else if(sel&&st==='opening'){qbBadge.textContent=sel.type==='door'?'Kapı':'Pencere';qbW.value=S.toDisplayUnit(sel.widthMm,u);qbD.value=S.toDisplayUnit(sel.sillMm||0,u);qbH.value=S.toDisplayUnit(sel.heightMm,u);}
    else{
      qbBadge.textContent='Oda';
      let rw=3800,rd=3000,rh=2700;
      if(store.project.walls?.length){
        const polys=g.ADekoGeometry.computeWallPolygon?store.project.walls.map(w=>g.ADekoGeometry.computeWallPolygon(w,store.project.walls)):null;
        const pts=polys?polys.flatMap(p=>[p.in1,p.in2]):store.project.walls.flatMap(w=>[{x:w.x1,y:w.y1},{x:w.x2,y:w.y2}]);
        const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
        rw=Math.max(300,Math.round(polys?Math.max(...xs)-Math.min(...xs):Math.max(...xs)-Math.min(...xs)-150));
        rd=Math.max(300,Math.round(polys?Math.max(...ys)-Math.min(...ys):Math.max(...ys)-Math.min(...ys)-150));
        rh=store.project.walls[0].height||2700;
      }
      qbW.value=S.toDisplayUnit(rw,u);qbD.value=S.toDisplayUnit(rd,u);qbH.value=S.toDisplayUnit(rh,u);
    }
  }
  btnSection3D.classList.toggle('active',!!app.scene3d?.sectionPlaneState?.enabled);
}

function refreshRooms(){
  const rooms=store.rooms||[],key=store.ui.activeRoomKey,signature=JSON.stringify(rooms.map(r=>[r.boundaryKey,r.name]));
  if(roomSelect.dataset.signature!==signature){
    roomSelect.dataset.signature=signature;
    roomSelect.replaceChildren();
    const all=el('option','','Tüm mahaller');all.value='';roomSelect.append(all);
    for(const r of rooms){const o=el('option','',r.name);o.value=r.boundaryKey;roomSelect.append(o);}
  }
  roomSelect.value=rooms.some(r=>r.boundaryKey===key)?key:'';
}

const sidebar=el('aside','studio-sidebar');q('.workspace-body').prepend(sidebar);
const work=el('section','studio-workspace');work.hidden=true;q('.center-stage').prepend(work);
const tabs=[['space','Mekân'],['furniture','Mobilya'],['coffee','Kahve Köşesi'],['materials','Malzeme'],['presentation','Sunum'],['delivery','Teknik teslim'],['work','İş takibi']];
let stage='space',category='all',search='',workDirty=true;
const tabNodes=new Map();
for(const [id,label] of tabs){
  const b=button(label,()=>activate(id),'studio-stage');
  b.dataset.stage=id;
  const symbol=D.createElementNS('http://www.w3.org/2000/svg','svg');
  symbol.setAttribute('viewBox','0 0 24 24');
  symbol.setAttribute('class','stage-symbol');
  symbol.setAttribute('aria-hidden','true');
  const path=D.createElementNS(symbol.namespaceURI,'path');
  path.setAttribute('d',({
    space:'M3 3h18v18H3z M3 12h9v9 M12 3v5',
    furniture:'M3 5h18v14H3z M12 5v14 M9 11v2 M15 11v2',
    coffee:'M4 8h12v7a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8z M16 9h2a2 2 0 0 1 0 4h-2 M6 4v2 M10 4v2',
    materials:'M3 3h8v8H3z M13 3h8v8h-8z M3 13h8v8H3z M13 13h8v8h-8z',
    presentation:'M3 5h18v14H3z M7 15l4-5 3 3 3-4 3 6',
    delivery:'M6 3h9l3 3v15H6z M9 10h6 M9 14h6 M9 17h4',
    work:'M5 5h14v16H5z M9 3h6v4H9z M8 12l2 2 5-5 M8 18h8'
  })[id]);
  path.setAttribute('fill','none');
  path.setAttribute('stroke','currentColor');
  path.setAttribute('stroke-width','1.7');
  path.setAttribute('stroke-linecap','round');
  path.setAttribute('stroke-linejoin','round');
  symbol.append(path);
  b.prepend(symbol);
  tabNodes.set(id,b);
  nav.append(b);
}
const advanced=button('Gelişmiş araçlar',()=>{
  const on=D.body.classList.toggle('studio-advanced');
  advanced.setAttribute('aria-pressed',String(on));
  advanced.textContent=on?'Gelişmişi kapat':'Gelişmiş araçlar';
  resize();
},'studio-advanced-btn');
advanced.setAttribute('aria-pressed','false');
nav.append(advanced);

function resize(){requestAnimationFrame(()=>{app.canvas2d?.requestDraw();app.scene3d?.resize();});}
if(g.ResizeObserver){const ro=new ResizeObserver(resize);ro.observe(q('.center-stage'));}

function activate(id,fromBack){
  if(!tabNodes.has(id))return;
  if(!fromBack&&stage&&stage!==id){
    stageHistory.push({stage,view:store.ui.viewMode||'2d'});
    if(stageHistory.length>15)stageHistory.shift();
    backBtn.disabled=false;
  }
  if(stage!==id)app.setActiveTool('select');
  stage=id;
  D.body.dataset.studioStage=id;
  for(const [k,b] of tabNodes){
    b.classList.toggle('active',k===id);
    b.setAttribute('aria-pressed',String(k===id));
  }
  work.hidden=id!=='work';
  sidebar.replaceChildren();
  if(id==='space')space();
  if(id==='furniture')furniture();
  if(id==='coffee'){
    domainFilter='coffee';category='coffee';coffeeSegment='all';
    furniture();
    if(store.ui.viewMode==='2d')app.setViewMode('split');
    setTimeout(()=>{app.scene3d?.setCameraPreset?.('front');},90);
    renderFlowBar();
    return;
  }
  if(id==='materials')materials();
  if(id==='presentation')presentation();
  if(id==='delivery')delivery();
  if(id==='work'){
    D.body.classList.remove('studio-advanced');
    advanced.setAttribute('aria-pressed','false');
    advanced.textContent='Gelişmiş araçlar';
    sidebar.append(el('h2','','İş takibi'));
    workSidebar();
    renderWork();
  }
  if(id!=='work'&&['layout','cutlist'].includes(store.ui.viewMode)&&id!=='delivery')app.setViewMode('2d');
  if(id==='presentation'&&store.ui.viewMode!=='3d'&&store.ui.viewMode!=='split')app.setViewMode('3d');
  if(id==='materials'&&g.innerWidth>1100)app.toggleRightPanel('style',true);
  else q('#right-panel').classList.add('collapsed');
  app._renderToolbarState();
  renderFlowBar();
  resize();
}

/* 1. MEKÂN — Clean SketchUp Large Tool Set + ADeko Visual Icon Palette (ZERO prose walls!) */
function space(){
  const S=g.BudekaProSuite;
  const arch=section('Oda & Mimari',grid(
    tileBtn('newPage','Yeni Oda',openEasyBlank,{cls:'studio-btn studio-icon-tile studio-btn-newblank',aria:'Yeni boş sayfa'}),
    tileBtn('room4','4 Duvar',()=>app.openRoomWizard(),{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'4 duvar / yeni oda'}),
    tileTool('wall','Duvar Çiz','wall'),
    tileTool('door','Kapı','door'),
    tileTool('window','Pencere','window'),
    tileTool('column','Kolon','column')
  ));
  arch.classList.add('studio-group-arch');

  const toggleWallReno=()=>{
    if(store.ui.selectedType==='wall'&&store.ui.selectedId&&S?.setWallRenovationStatus){
      const next=S.setWallRenovationStatus(store,store.ui.selectedId,'cycle');
      app.canvas2d?.requestDraw();
      const map={existing:'Mevcut duvar',demolish:'Yıkılacak duvar (Kırmızı)',new_wall:'Yeni örülecek duvar (Yeşil)'};
      app.toast(map[next]||'Güncellendi');
    }else{
      proUI?.openRenovationDialog?.();
    }
  };

  const reno=section('Ev Tadilatı & Tesisat',grid(
    tileBtn('reno','Yıkım / Yeni',toggleWallReno,{cls:'studio-btn studio-icon-tile studio-btn-reno',aria:'Duvar yıkım / yeni durumu'}),
    tileBtn('calc','Tadilat Özeti',()=>proUI?.openRenovationDialog?.(),{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'Ev tadilatı metraj özeti'}),
    tileTool('water','Su / Gider','mep_water'),
    tileTool('socket','Priz','mep_socket'),
    tileTool('flue','Baca / Gaz','mep_flue'),
    tileBtn('ceiling','Asma Tavan',()=>app.addDropCeilingToActiveRoom(),{aria:'Asma tavan'})
  ));
  reno.classList.add('studio-group-mep');

  const cadQuick=section('AutoCAD 2D & Çizim',grid(
    tileBtn('sliders','AutoCAD 2D',()=>{store.setUI({autocadMode:true});app.setViewMode('2d');g.BudekaAutoCAD?.openAutoCadDialog?.(app,store);},{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'AutoCAD 2D Stüdyosu, Model Space ve NKBA Denetimi'}),
    tileBtn('library','2D Bloklar',()=>{app.setViewMode('2d');g.BudekaCadBlocks?.openBlockLibraryDialog?.(app,store);},{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'2D Teknik Blok & Sembol Kütüphanesi (32 Blok)'}),
    tileBtn('v2d','Model Space',()=>{const next=!store.ui.autocadMode;store.setUI({autocadMode:next});app.setViewMode('2d');app.toast(next?'AutoCAD Model Space (#212830) aktif':'Klasik Beyaz Pafta aktif');},{aria:'AutoCAD Koyu Model Space / Beyaz Pafta Geçişi'}),
    tileTool('line','Çizgi','line','2D Çizgi (L)'),
    tileTool('rect','Dikdörtgen','rect','Dikdörtgen (REC)'),
    tileTool('circle','Daire','circle','Daire (C)'),
    tileBtn('offset','Ofset',()=>{if(store.ui.selectedType==='wall')app.runWallOffset();else app.runCadOffset();},{aria:'Ofset (O)'}),
    tileTool('measure','Ölçü','measure','Ölçü Çizgisi (DI)')
  ));
  cadQuick.classList.add('studio-group-cad','studio-adv-only');

  const advCad=section('Gelişmiş CAD Araçları',grid(
    tileBtn('lroom','L-Oda / Niş',()=>proUI?.openQuickBlankPage('l_room'),{aria:'L-Tipi nişli oda'}),
    tileBtn('beam','Kiriş Ekle',()=>{if(S?.addArchitecturalElement){S.addArchitecturalElement(store,'beam');app.setViewMode('split');app.toast('Tavan kirişi eklendi');}},{aria:'Tavan kirişi ekle'}),
    tileTool('line','Çoklu Çizgi','polyline','Çoklu Çizgi (PL)'),
    tileTool('arc','Yay','arc','Yay (A)'),
    tileTool('offset','Buda (Trim)','trim','Çizgi Buda (TR)'),
    tileTool('offset','Uzat (Extend)','extend','Çizgi Uzat (EX)'),
    tileTool('guide','Rehber','tape_guide','Şerit metre (Rehber)'),
    tileTool('gas','Doğalgaz','mep_gas'),
    tileBtn('kbd','Röleve Klavyesi',()=>g.BudekaCadPro?.openTouchMeasureKeypad?.(app),{aria:'Şantiye dokunmatik ölçü klavyesi'}),
    tileBtn('extrude','3D Katı',()=>app.openExtrudeModal(),{aria:'3D yükselt'})
  ));
  advCad.classList.add('studio-group-detail','studio-adv-only');

  sidebar.append(arch,cadQuick,reno,advCad);
}

function thumb(m){
  const s=D.createElementNS('http://www.w3.org/2000/svg','svg');
  s.setAttribute('viewBox','0 0 100 68');s.setAttribute('aria-hidden','true');
  const R=(x,y,w,h,fill)=>{const r=D.createElementNS(s.namespaceURI,'rect');for(const [k,v] of Object.entries({x,y,width:w,height:h,fill,stroke:'#9a9286','stroke-width':.7,rx:1}))r.setAttribute(k,v);s.append(r);};
  if(m.appliance?.startsWith('fixture_')){
    const a=m.appliance;const path=D.createElementNS(s.namespaceURI,'path');
    path.setAttribute('d',a.includes('wc')?'M35 13 Q65 4 65 23 L65 30 Q83 53 50 60 Q17 53 35 30 Z M40 40 Q50 27 60 40 Q70 52 50 53 Q30 52 40 40':a.includes('shower')?'M25 8 H75 V60 H25 Z M25 8 L75 60 M62 36 h5 v12 h-5':a.includes('bath')?'M12 22 Q12 12 24 12 H76 Q88 12 88 22 V48 Q88 58 76 58 H24 Q12 58 12 48 Z M22 25 Q22 20 30 20 H70 Q78 20 78 25 V45 Q78 50 70 50 H30 Q22 50 22 45 Z':'M17 26 Q17 12 50 12 Q83 12 83 26 Q83 54 50 58 Q17 54 17 26 Z M27 28 Q50 14 73 28 Q73 45 50 48 Q27 45 27 28 Z');
    path.setAttribute('fill','#e8ebe8');path.setAttribute('fill-rule','evenodd');path.setAttribute('stroke','#72857e');path.setAttribute('stroke-width','1.5');
    s.append(path);return s;
  }
  const tall=m.h>1200;const H=tall?49:33,Y=59-H;
  R(25,Y,48,H,'#e4d9c7');R(73,Y+2,9,H-2,'#c6b6a0');
  if(m.drawerCount&&!m.doorCount){
    const count=Math.min(m.drawerCount,6);
    for(let i=0;i<count;i++){R(27,Y+2+i*(H-4)/count,44,(H-4)/count-1,'#f2e9db');R(43,Y+5+i*(H-4)/count,12,1.5,'#857b6e');}
  }else{
    const count=Math.max(1,Math.min(4,m.doorCount||1));
    for(let i=0;i<count;i++){R(27+i*44/count,Y+2,44/count-1,H-4,'#f1e8db');R(27+(i+1)*44/count-5,Y+H/2,2,7,'#857b6e');}
  }
  return s;
}

const catalogPreview=g.BudekaCatalogPreview(app),assetUI=g.BudekaAssetUI(app,store),realLibraryUI=g.BudekaRealLibraryUI(app,store);

/* 2. MOBİLYA — Kategorize Edilmiş Kütüphane (Alt, Üst, Boy, Beyaz Eşya…) + Arama Butonu + Kesintisiz Akış */
let domainFilter='all';
let coffeeSegment='all';
const FURNITURE_GROUPS=[
  {id:'all',label:'Tümü',cats:null},
  {id:'base',label:'Alt Dolaplar',cats:['base']},
  {id:'wall',label:'Üst Dolaplar',cats:['wall']},
  {id:'tall',label:'Boy & Kiler',cats:['tall']},
  {id:'appliance',label:'Beyaz Eşya',cats:['appliance']},
  {id:'island',label:'Ada & Bar',cats:['island']},
  {id:'bath',label:'Banyo',cats:['bath']},
  {id:'coffee',label:'Kahve Köşesi',cats:['coffee']},
  {id:'wardrobe_living',label:'Gardırop & Ev',cats:['wardrobe','living','decor']},
  {id:'custom',label:'Özel',cats:['custom']}
];
const CAT_TITLES={
  base:'Alt Dolaplar',
  wall:'Üst Dolaplar',
  tall:'Boy & Kiler Dolapları',
  appliance:'Beyaz Eşya & Ankastre',
  island:'Ada & Bar Modülleri',
  bath:'Banyo & Vitrifiye',
  wardrobe:'Gardırop & Giyinme',
  coffee:'Kahve Köşesi & İstasyon',
  living:'Vestiyer & Yaşam',
  decor:'Dekor & Aksesuar',
  custom:'Özel Modüller'
};

function furniture(){
  const domainBar=el('div','studio-domain-pills');
  const coffeeSegBar=el('div','studio-cat-pills');
  coffeeSegBar.style.marginTop='4px';
  const coffeeSegs=[['all','Tümü'],['ev','Ev (90–170)'],['ofis','Ofis & Klinik (80–180)'],['kurumsal','Kurumsal (140–260)']];
  const domains=[['all','Tümü'],['kitchen','Mutfak'],['bath','Banyo'],['furniture','Dolap'],['coffee','Kahve Köşesi']];
  const domainCats={kitchen:['base','wall','tall','island','appliance'],bath:['bath'],furniture:['wardrobe','living','decor','custom'],coffee:['coffee']};

  const searchRow=el('div','studio-search-row');
  const input=el('input','studio-search');
  input.type='search';input.placeholder='Modül ara (Alt, Üst, Boy, Fırın, EV80…)';input.value=search;input.setAttribute('aria-label','Ürün ara');
  const searchBtn=button('Ara',()=>{search=input.value;fill();},'studio-search-btn');
  searchRow.append(input,searchBtn);

  const catPills=el('div','studio-cat-pills');
  const countNote=el('div','studio-cat-count','');

  const select=el('select','studio-search');
  select.setAttribute('aria-label','Ürün grubu');
  for(const c of g.ADekoCatalog.MODULE_CATEGORIES){const o=el('option','',c.name);o.value=c.id;select.append(o);}
  select.value=category;

  const listWrap=el('div');
  function syncDomainPills(){
    domainBar.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.dom===domainFilter));
    catPills.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.cat===category));
    const showCoffeeSeg=domainFilter==='coffee'||category==='coffee';
    coffeeSegBar.hidden=!showCoffeeSeg;
    coffeeSegBar.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.seg===coffeeSegment));
  }
  function makeCard(m){
    const card=button('',()=>{
      const placed=store.addModuleFromCatalog(m.id);
      if(placed){
        if(m.defaultColors){
          store.mutate(p=>{
            const t=p.modules.find(x=>x.id===placed.id);
            if(t)t.customColors={...(t.customColors||{}),...m.defaultColors};
          },{reason:'coffee_model_color'});
        }
        app.toast(m.name+' yerleştirildi');
      }else{
        app.toast('Sahneye sürükleyerek yerleştirin');
      }
    },'studio-product');
    card.draggable=true;
    card.addEventListener('dragstart',e=>e.dataTransfer.setData('text/adeko-module',m.id));
    card.append(thumb(m),el('strong','',m.code||m.name),el('small','',(m.w/10)+'×'+(m.d/10)+'×'+(m.h/10)+' cm'));
    card.title=m.name+' ('+m.w+'×'+m.d+'×'+m.h+' mm)';
    catalogPreview.observe(card,m);
    return card;
  }
  function fill(){
    listWrap.replaceChildren();
    const grp=FURNITURE_GROUPS.find(x=>x.id===category);
    const needle=search.trim().toLocaleLowerCase('tr');
    const items=g.ADekoCatalog.getAllModules().filter(m=>{
      const catOk=category==='all'
        ?(domainFilter==='all'||(domainCats[domainFilter]||[]).includes(m.category))
        :(grp?.cats?grp.cats.includes(m.category):m.category===category);
      const segOk=!(domainFilter==='coffee'||category==='coffee')||coffeeSegment==='all'||m.segment===coffeeSegment||(!m.segment&&coffeeSegment==='all');
      const catLabel=(CAT_TITLES[m.category]||'').toLocaleLowerCase('tr');
      const srchOk=!needle||(m.name+' '+m.code+' '+(m.desc||'')+' '+(m.segment||'')+' '+(m.family||'')+' '+catLabel).toLocaleLowerCase('tr').includes(needle);
      return catOk&&segOk&&srchOk;
    });
    countNote.textContent=items.length+' modül listeleniyor';
    if(!items.length){listWrap.append(note('Aramaya uygun modül bulunamadı'));return;}

    if(category==='all'&&!needle){
      const order=['base','wall','tall','appliance','island','bath','coffee','wardrobe','living','decor','custom'];
      for(const cid of order){
        const groupItems=items.filter(m=>m.category===cid);
        if(!groupItems.length)continue;
        const head=el('div','studio-cat-head');
        head.append(el('span','',CAT_TITLES[cid]||cid),el('span','',groupItems.length+' adet'));
        const gridEl=el('div','studio-catalog');
        for(const m of groupItems)gridEl.append(makeCard(m));
        listWrap.append(head,gridEl);
      }
    }else{
      const gridEl=el('div','studio-catalog');
      for(const m of items)gridEl.append(makeCard(m));
      listWrap.append(gridEl);
    }
  }
  for(const [sid,slbl] of coffeeSegs){
    const sb=button(slbl,()=>{coffeeSegment=sid;syncDomainPills();fill();},'studio-cat-pill');
    sb.dataset.seg=sid;
    coffeeSegBar.append(sb);
  }
  for(const [did,dlbl] of domains){
    const db=button(dlbl,()=>{domainFilter=did;category=did==='coffee'?'coffee':'all';if(did!=='coffee')coffeeSegment='all';select.value=category;syncDomainPills();fill();},'studio-domain-pill');
    db.dataset.dom=did;
    domainBar.append(db);
  }
  for(const fg of FURNITURE_GROUPS){
    const pb=button(fg.label,()=>{category=fg.id;if(fg.id!=='all')domainFilter='all';if([...select.options].some(o=>o.value===fg.id))select.value=fg.id;syncDomainPills();fill();},'studio-cat-pill');
    pb.dataset.cat=fg.id;
    catPills.append(pb);
  }
  syncDomainPills();

  input.addEventListener('input',()=>{search=input.value;fill();});
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search=input.value;fill();}});
  select.addEventListener('change',()=>{category=select.value;if(category!=='all')domainFilter='all';syncDomainPills();fill();});

  const openSmartForCurrentDomain=()=>{
    if(domainFilter==='coffee'){
      const p=buildSingleWallCoffeeProject(320,270,'Kahve Köşesi (320 cm Tek Duvar)');
      if(p){
        const all=g.ADekoCatalog?.getAllModules?.()||[];
        const mk=(id,x,y,z,rot=0,cols={})=>{const b=all.find(m=>m.id===id);if(!b)return null;return {...b,id:g.ADekoWizards.uid('mod'),catalogId:b.id,x,y,z:z??b.z??0,rotDeg:rot,wallId:null,customColors:cols};};
        p.modules=[
          mk('coffee_station_320',0,120,120,0,{door:'#374151',body:'#2F3437'}),
          mk('coffee_panel_320',0,120,900,0,{door:'#24292E',body:'#24292E'}),
          mk('decor_coffee',1100,260,900,0),
          mk('acc_glasses_set',1650,240,900,0),
          mk('acc_spice_jars',520,240,900,0)
        ].filter(Boolean);
        store.loadProjectObject(p);app.setViewMode('split');setTimeout(()=>{app.canvas2d?.fitView?.();app.scene3d?.setCameraPreset?.('front');},90);
        app.toast('Kahve Köşesi (320 cm Tek Duvar) otomatik oluşturuldu');
      }
      return;
    }
    const initTab=domainFilter==='bath'?'bath':(domainFilter==='furniture'?'furniture':'kitchen');
    if(proUI?.openSmartSetupHub)proUI.openSmartSetupHub(initTab);
    else if(proUI)proUI.openAutoKitchenDialog();
    else app.runMagicAutoKitchen();
  };

  const actions=grid(
    tileBtn('magic','Oto. Kurulum',openSmartForCurrentDomain,{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'Otomatik Mutfak, Banyo ve Dolap Kurulumu'}),
    tileBtn('spark','Mekân Zekâsı',()=>g.BudekaSpaceAdvisor?.openAdvisorDialog?.(app,store),{cls:'studio-btn studio-icon-tile studio-btn-advisor',aria:'Akıllı Köşe ve Ölü Boşluk Değerlendirme Zekâsı'}),
    tileBtn('magic','Mimar Aklı',()=>g.BudekaArchitectCopilot?.openCopilotDialog?.(app,store),{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'Mimar Aklı — Üst Dolap, Davlumbaz & MEP Otomasyonu'}),
    tileBtn('spark','Komutla Tasarla',()=>g.BudekaCommandAI?.openCommandDialog?.(app,store),{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'Türkçe doğal dil ile oda ve dolap oluştur'}),
    tileBtn('wall','Krokiden Oda',()=>g.BudekaCommandAI?.openPlanFromImageDialog?.(app,store),{aria:'Kroki veya şantiye fotoğrafından oda çıkar'}),
    tileBtn('hatch','Kapama Ekle',()=>proUI?.openFillerGapModal?.(),{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'Duvar ve köşe boşluklarına otomatik veya özel kapama ekle'}),
    tileBtn('panels','Hücre İçi Böl',()=>proUI?.openCellSplitterModal?.(),{cls:'studio-btn studio-icon-tile studio-adv-only',aria:'ADeko Hücre Bazlı Dolap İçi Bölücü'}),
    tileBtn('carcass','Gövde/Arkalık',()=>proUI?.openCarcassConfigurator(),{cls:'studio-btn studio-icon-tile studio-adv-only',aria:'ADeko 22 Gövde & Arkalık'}),
    tileBtn('sliders','Panel / Raf',showPanels,{cls:'studio-btn studio-icon-tile studio-adv-only',aria:'Panel ve raf düzenle'}),
    tileBtn('cubePlus','Özel Parça',()=>app.openModuleBuilder(),{aria:'Özel modül veya serbest ölçülü kapama parçası tanımla'}),
    tileBtn('door','Kapı/Pencere',()=>{app.setActiveTool('door');app.toast('Duvar üzerine tıklayarak kapı ekleyin');},{aria:'Sayfa değiştirmeden kapı ekle'}),
    tileBtn('palette','Renk/Kapak',()=>colorUI.open(),{aria:'Sayfa değiştirmeden renk & malzeme değiştir'}),
    tileBtn('library','3D Kütüphane',()=>realLibraryUI.open(),{cls:'studio-primary studio-icon-tile',aria:'Gerçek 3D kütüphane'})
  );

  const coffeeStartBar=el('div','studio-cat-pills');
  coffeeStartBar.style.marginTop='4px';
  if(domainFilter==='coffee'||category==='coffee'){
    const presets=[['130','Niş 130 cm'],['180','Duvar 180 cm'],['240','Duvar 240 cm'],['320','Duvar 320 cm']];
    for(const [wCm,lbl] of presets){
      const pb=button('Temiz '+lbl,()=>{
        const p=buildSingleWallCoffeeProject(Number(wCm),270,`Kahve Köşesi (${wCm} cm Tek Duvar)`);
        if(p){store.loadProjectObject(p);app.setViewMode('split');setTimeout(()=>{app.canvas2d?.fitView?.();app.scene3d?.setCameraPreset?.('front');},80);app.toast(`Temiz ${wCm} cm duvar hazır — model seçin`);}
      },'studio-cat-pill');
      coffeeStartBar.append(pb);
    }
  }else{
    coffeeStartBar.hidden=true;
  }

  sidebar.append(domainBar,coffeeSegBar,coffeeStartBar,searchRow,catPills,countNote,actions,listWrap);
  fill();
}

function showPanels(){
  const m=store.getSelectedEntity(),F=g.BudekaFurniture,M=g.ADekoMaterials;
  if(!m||store.ui.selectedType!=='module'||!F.supports(m)){app.toast('Önce engelsiz düz kapaklı veya yalnız çekmeceli dolap seçin');return;}
  const d=projectDialog('studio-panels','Panel ve raf düzenleyici');
  const c=m.panelConfig||F.defaults(m,store.project.globalStyle||{},M),form=el('div','studio-edit-grid'),fields={};
  function field(key,label,type,value,options){const holder=el('label','prop-field',label),input=el(type==='select'?'select':'input','studio-search');if(type==='select'){for(const x of options){const o=el('option','',x.name);o.value=x.id;input.append(o);}}else{input.type=type;if(type==='number')input.step='0.1';}input.value=value;input.setAttribute('aria-label',label);fields[key]=input;holder.append(input);form.append(holder);}
  field('bodyId','Gövde malzemesi','select',c.bodyId,M.BODY_MATERIALS);field('doorId','Kapak malzemesi','select',c.doorId,M.DOOR_COLORS);field('bodyT','Gövde kalınlığı (mm)','number',c.bodyT);field('doorT','Kapak kalınlığı (mm)','number',c.doorT);field('bodyPrice','Plaka fiyatı (TL)','number',c.bodyPrice);field('doorPrice','Kapak m² fiyatı (TL)','number',c.doorPrice);
  if(!m.drawerCount){field('shelves','Raf merkez kotları (mm; noktalı virgülle ayırın)','text',c.shelves.join('; '));field('dividers','Ara bölme merkezleri soldan (mm; noktalı virgülle)','text',(c.dividers||[]).join('; '));}
  else{field('drawerHeights','Ön klapa yükseklikleri alttan üste (mm; noktalı virgülle)','text',(c.drawerHeights||[]).join('; '));field('drawerBoxHeights','Çekmece kutusu yükseklikleri (mm; noktalı virgülle)','text',(c.drawerBoxHeights||[]).join('; '));field('drawerDepth','Çekmece kutusu derinliği (mm)','number',c.drawerDepth);field('runnerClearance','Ray boşluğu / yan (mm)','number',c.runnerClearance);}
  fields.bodyId.onchange=()=>{if(Number(fields.bodyT.value)===18)fields.bodyPrice.value=M.byId(M.BODY_MATERIALS,fields.bodyId.value).platePrice;};
  fields.doorId.onchange=()=>{if(Number(fields.doorT.value)===18)fields.doorPrice.value=M.byId(M.DOOR_COLORS,fields.doorId.value).m2Price;};
  const result=note(''),table=el('table','studio-table');let latest;
  function read(){const next={};for(const key of ['bodyId','doorId'])next[key]=fields[key].value;for(const key of ['bodyT','doorT','bodyPrice','doorPrice']){if(!fields[key].value.trim())throw Error('Boş sayısal alan');next[key]=Number(fields[key].value);}const list=k=>{const raw=fields[k]?.value.trim();if(!raw)return [];const values=raw.split(';').map(x=>{if(!x.trim())throw Error('Boş liste ölçüsü');return Number(x.trim().replace(',','.'));});if(values.some(x=>!Number.isFinite(x)))throw Error('Geçersiz liste ölçüsü');return values;};next.shelves=list('shelves').sort((a,b)=>a-b);next.dividers=list('dividers').sort((a,b)=>a-b);next.drawerHeights=list('drawerHeights');next.drawerBoxHeights=list('drawerBoxHeights');if(m.drawerCount){next.drawerDepth=Number(fields.drawerDepth.value);next.runnerClearance=Number(fields.runnerClearance.value);}return next;}
  function refresh(){try{const config=read(),candidate={...m,panelConfig:config,shelfCount:config.shelves.length,dividerCount:config.dividers.length,drawerCount:m.drawerCount?config.drawerHeights.length:0},parts=F.panels(candidate,store.project.globalStyle||{},M);table.replaceChildren();const tr=el('tr');for(const v of ['Parça','Boy × en × kalınlık'])tr.append(el('th','',v));table.append(tr);for(const p of parts){const row=el('tr');row.append(el('td','',p.name),el('td','',p.lengthMm+' × '+p.widthMm+' × '+p.thickness));table.append(row);}latest=config;result.textContent=parts.length+' panel';}catch(e){latest=null;table.replaceChildren();result.textContent=e.message;}}
  form.addEventListener('input',refresh);form.addEventListener('change',refresh);
  d.append(form,result,table,grid(button('Uygula',()=>{refresh();if(!latest)return;store.mutate(p=>{const target=p.modules.find(x=>x.id===m.id);if(target){target.panelConfig=latest;target.shelfCount=latest.shelves.length;target.dividerCount=latest.dividers.length;if(target.drawerCount)target.drawerCount=latest.drawerHeights.length;}},{reason:'panel_config'});d.close();app.setViewMode('3d');app.toast('Panel geometrisi güncellendi');},'studio-primary'),button('Kapat',()=>d.close())));
  refresh();if(!d.open)d.showModal();
}

async function importModel(){
  if(!g.BudekaPro?.availability()){app.toast('GLB için: python3 serve_budeka.py --prepare-pro');return;}
  const input=el('input');input.type='file';input.accept='.glb';
  input.onchange=async()=>{if(!input.files?.length)return;try{const m=await g.BudekaPro.importFile(input.files[0],store);app.setViewMode('3d');app.toast(m.name+' eklendi');}catch(e){app.toast(e.message);}};
  input.click();
}

const colorUI=g.BudekaColorUI(app,store),wallFinishUI=g.BudekaWallFinishUI(app,store),pbrUI=g.BudekaPBRUI(app,store),sectionUI=g.BudekaSectionUI(app,store);

/* 3. MALZEME — Visual Icon Grid */
function materials(){
  const sec=section('Malzeme & Yüzey',grid(
    tileBtn('palette','Kartela',()=>proUI?.openMaterialManager(),{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'ADeko Malzeme & Kapak Yöneticisi'}),
    tileBtn('palette','HEX / RGB',()=>colorUI.open(),{cls:'studio-primary studio-icon-tile',aria:'Renk stüdyosu · HEX / RGB'}),
    tileBtn('texture','PBR Doku',()=>pbrUI.open(),{aria:'PBR doku kütüphanesi'}),
    tileBtn('tile','Duvar Karo',()=>wallFinishUI.open(),{aria:'Duvar seramiği'}),
    tileBtn('tile','Zemin Karo',showTiles,{aria:'Mahal seramiği'}),
    tileBtn('panels','Dolap Yüzey',showPanels,{aria:'Dolap yüzeyleri'}),
    tileBtn('sliders','Giydirme',()=>app.toggleRightPanel('style',true),{aria:'Renk / kapak / zemin'}),
    tileTool('hatch','Tarama','hatch','Kaplama taraması')
  ));
  sec.classList.add('studio-group-detail');
  sidebar.append(sec);
}

function showTiles(){
  let d=q('#studio-tiles');if(!d){d=el('dialog','studio-help');d.id='studio-tiles';D.body.append(d);}
  d.replaceChildren(el('h2','','Mahal zemin seramiği'));
  const rooms=(store.rooms||[]).filter(r=>r.netPolygon);const room=el('select','studio-search');for(const r of rooms){const o=el('option','',r.name);o.value=r.id;room.append(o);}d.append(room);
  const form=el('div','studio-tool-grid'),fields={};const defs=[['w','Karo eni (mm)','number',600],['h','Karo boyu (mm)','number',600],['grout','Derz (mm)','number',2],['fire','Ek fire (%)','number',10],['box','Kutu adedi','number',4],['color','Karo rengi','color','#d8d4cb'],['groutColor','Derz rengi','color','#a5a19a']];
  for(const [k,label,type,value] of defs){const holder=el('label','prop-field',label),input=el('input','studio-search');input.type=type;input.value=value;input.step='any';fields[k]=input;holder.append(input);form.append(holder);}
  const pattern=el('select','studio-search');for(const [v,n] of [['straight','Düz'],['stagger','Yarım şaşırtma']]){const o=el('option','',n);o.value=v;pattern.append(o);}const label=el('label','prop-field','Döşeme yönü');label.append(pattern);form.append(label);d.append(form);
  const result=el('p','studio-note');result.setAttribute('role','status');d.append(result);
  const calc=()=>{const r=rooms.find(r=>r.id===room.value);if(!r)throw Error('Net mahal yok');const cfg={pattern:pattern.value};for(const [k,,type] of defs){if(fields[k].value==='')throw Error('Boş ölçü');cfg[k]=type==='number'?Number(fields[k].value):fields[k].value;}const plan=g.BudekaTiles.layout(r.netPolygon,cfg);result.textContent=plan.netM2.toFixed(2)+' m² · '+plan.full+' tam + '+plan.cut+' kesim · '+plan.boxes+' kutu';return {r,cfg,plan};};
  const refresh=()=>{try{calc();}catch(e){result.textContent=e.message;}};
  const load=()=>{const cfg=store.project.roomMeta[room.value]?.tile;for(const [k,,,value] of defs)fields[k].value=cfg?.[k]??value;pattern.value=cfg?.pattern||'straight';refresh();};room.addEventListener('change',load);form.addEventListener('input',refresh);
  d.append(grid(button('Hesapla',refresh),button('Zemine uygula',()=>{try{const {r,cfg}=calc();store.mutate(p=>{p.roomMeta[r.id]={...(p.roomMeta[r.id]||{}),tile:cfg};});d.close();app.toast('Seramik uygulandı');}catch(e){result.textContent=e.message;}},'studio-primary'),button('Kaplamayı kaldır',()=>{const id=room.value;if(!id)return;store.mutate(p=>{if(p.roomMeta[id])delete p.roomMeta[id].tile;});d.close();}),button('Kapat',()=>d.close())));load();if(!d.open)d.showModal();
}

/* 4. SUNUM — Visual Camera, Shading & Render Tiles */
function presentation(){
  const cam=(id)=>{if(!app.scene3d){app.toast('WebGL 3D kullanılamıyor');return;}app.setViewMode('3d');app.scene3d.setCameraPreset(id);};
  const rTile=(ico,lbl,mode)=>{const b=tileBtn(ico,lbl,()=>app.setRenderMode(mode));b.dataset.render=mode;return b;};
  sidebar.append(
    section('Kamera',grid(
      tileBtn('v3d','Perspektif',()=>cam('iso')),
      tileBtn('eye','Göz Hizası',()=>cam('eye')),
      tileBtn('v2d','Üstten',()=>cam('top')),
      tileBtn('velev','Karşıdan',()=>cam('front'))
    )),
    section('Gösterim, Kesit & Gölge',grid(
      rTile('rect','Katı','shaded'),
      rTile('doors','İç Görünüm','inside'),
      tileBtn('cut','3D Kesit',()=>btnSection3D.click(),{aria:'Canlı 3D Kesit Düzlemi'}),
      tileBtn('sun','Güneş Saati',()=>btnSun3D.click(),{aria:'Güneş & Saat Gölgesi'}),
      rTile('sun','Işıklı','render'),
      tileTool('light','Spot Işık','light')
    )),
    section('Foto-Render',grid(
      tileBtn('cam','Cycles Render',showCycles,{cls:'studio-primary studio-icon-tile',aria:'Profesyonel render · Cycles'}),
      tileBtn('sun','GPU Render',showPhysical,{aria:'GPU path tracing'}),
      tileBtn('eye','360° Tur & QR',()=>g.BudekaShowroom360?.openShowroom360Dialog?.(app,store),{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'Showroom 360° Sanal Tur & QR Paylaşım'}),
      tileBtn('cam','3D Görüntü',showRender,{aria:'3D ekran görüntüsü'}),
      tileBtn('cut','Kesit & Gölge',()=>app.toggleRightPanel('tray',true),{aria:'3D Kesit ve Gölge'})
    ))
  );
}

function showCycles(){
  const d=projectDialog('studio-cycles','Blender Cycles · Fiziksel render');
  const room=el('select','studio-search');room.setAttribute('aria-label','Render mahali');
  const editor=el('option','','Mevcut kamera');editor.value='';room.append(editor);
  for(const r of store.rooms||[]){if(!r.netPolygon)continue;const option=el('option','',r.name);option.value=r.boundaryKey;room.append(option);}
  if(room.options.length===2)room.selectedIndex=1;
  const keepCamera=el('input');keepCamera.type='checkbox';keepCamera.disabled=!room.value;
  const cameraLabel=el('label','studio-cycle-camera',' Mahal kadrajını koru');cameraLabel.prepend(keepCamera);
  room.addEventListener('change',()=>{keepCamera.disabled=!room.value;});
  const size=el('select','studio-search');size.setAttribute('aria-label','Cycles çözünürlük');
  for(const [v,t] of [['320','Test · 320 × 180'],['1280','HD'],['1920','Full HD'],['3840','4K']]){const option=el('option','',t);option.value=v;size.append(option);}
  size.value='1920';
  const quality=el('select','studio-search');quality.setAttribute('aria-label','Cycles örnek sayısı');
  for(const v of [8,32,64,128,256]){const option=el('option','',v+' örnek');option.value=v;quality.append(option);}
  quality.value='128';
  const statusEl=note('Kontrol ediliyor…');statusEl.setAttribute('role','status');
  const img=el('img','studio-render-preview');img.alt='Blender Cycles render sonucu';img.hidden=true;
  let result=null,busy=false,serverReady=false,loginRequired=false;
  const save=button('PNG indir',()=>{if(!result)return;const link=el('a');link.href=result.uri;link.download='budeka-cycles-'+result.width+'x'+result.height+'.png';link.click();});
  save.disabled=true;
  const close=button('Kapat',()=>{if(!busy)d.close();});
  const signIn=button('Merkezi oturum aç',()=>{d.close();teamUI.open();},'studio-primary');signIn.hidden=true;
  d.onclose=()=>{if(result)URL.revokeObjectURL(result.uri);};
  d.oncancel=e=>{if(busy)e.preventDefault();};
  const needsLogin=()=>loginRequired&&!teamUI.authHeaders().Authorization;
  const start=button('Cycles render başlat',async()=>{
    if(busy||needsLogin())return;
    busy=true;for(const field of [room,keepCamera,size,quality,start,close])field.disabled=true;
    save.disabled=true;img.hidden=true;if(result)URL.revokeObjectURL(result.uri);result=null;
    try{
      app.setViewMode('3d');app.setRenderMode('render');
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const selected=store.rooms.find(r=>r.boundaryKey===room.value);
      const width=Number(size.value);
      result=await g.BudekaCycles.render(app.scene3d,store.project,{room:selected||null,keepCamera:keepCamera.checked,width,height:Math.round(width*9/16),samples:Number(quality.value),onStatus:text=>statusEl.textContent=text});
      img.src=result.uri;await img.decode();img.hidden=false;save.disabled=false;
      statusEl.textContent='Cycles PNG · '+width+' × '+result.height;
    }catch(error){statusEl.textContent=error.message;}
    finally{busy=false;for(const field of [room,size,quality,close])field.disabled=false;keepCamera.disabled=!room.value;start.disabled=!serverReady||needsLogin();signIn.hidden=!needsLogin();}
  },'studio-primary');
  start.disabled=true;
  d.append(room,cameraLabel,size,quality,grid(start,save,close),signIn,statusEl,img);
  if(!d.open)d.showModal();
  fetch('/api/render/status').then(r=>r.json()).then(info=>{
    serverReady=info.cycles===true;loginRequired=info.loginRequired===true;
    signIn.hidden=!serverReady||!needsLogin();start.disabled=!serverReady||needsLogin();
    statusEl.textContent=!serverReady?'Cycles sunucuda kapalı':needsLogin()?'Merkezi oturum açın':'Cycles hazır';
  }).catch(()=>statusEl.textContent='Render sunucusuna erişilemedi.');
}

function showPhysical(){
  const d=projectDialog('studio-physical','Fiziksel GPU render');
  if(!g.BudekaPro?.availability()){d.append(note('Kurulum: python3 serve_budeka.py --prepare-pro'),button('Kapat',()=>d.close()));if(!d.open)d.showModal();return;}
  const quality=el('select','studio-search');for(const [v,t] of [['16','Hızlı · 16 örnek'],['32','Standart · 32 örnek'],['64','Kaliteli · 64 örnek'],['128','Yüksek · 128 örnek']]){const o=el('option','',t);o.value=v;quality.append(o);}quality.value='64';
  const size=el('select','studio-search');for(const [v,t] of [['1280','HD · 1280 × 720'],['1920','Full HD · 1920 × 1080']]){const o=el('option','',t);o.value=v;size.append(o);}
  const statusEl=note('Hazır');statusEl.setAttribute('role','status');const preview=el('img','studio-render-preview');preview.alt='Fiziksel render';preview.hidden=true;let result,controller=null;
  const save=button('PNG indir',()=>{if(!result)return;const a=el('a');a.href=result.uri;a.download='budeka-pathtrace-'+result.width+'x'+result.height+'.png';a.click();});save.disabled=true;
  const start=button('Render başlat',async()=>{if(controller)return;start.disabled=true;quality.disabled=true;size.disabled=true;save.disabled=true;preview.hidden=true;result=null;controller=new AbortController();const signal=controller.signal;try{if(!app.scene3d)throw Error('3D motor yok');app.setViewMode('3d');app.setRenderMode('render');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));await g.BudekaPro.waitForAssets(app.scene3d,store.project,signal,s=>statusEl.textContent=s);const width=Number(size.value);result=await g.BudekaPro.trace(app.scene3d,{width,height:width===1920?1080:720,samples:Number(quality.value),signal,onProgress:(n,max)=>statusEl.textContent=n+' / '+max});preview.src=result.uri;await preview.decode();if(preview.naturalWidth!==result.width||preview.naturalHeight!==result.height)throw Error('PNG boyut hatası');preview.hidden=false;save.disabled=false;statusEl.textContent=result.samples+' örnek tamamlandı';}catch(e){statusEl.textContent=e.message;}finally{controller=null;start.disabled=false;quality.disabled=false;size.disabled=false;}},'studio-primary');
  const close=button('İptal / kapat',()=>{if(controller)controller.abort();d.close();});d.oncancel=()=>controller?.abort();
  d.append(size,quality,grid(start,save,close),statusEl,preview);if(!d.open)d.showModal();
}

function showRender(){
  let d=q('#studio-render');if(!d){d=el('dialog','studio-help studio-render-dialog');d.id='studio-render';D.body.append(d);}
  d.replaceChildren(el('h2','','3D Görüntü Çıktısı'));
  const size=el('select','studio-search');size.setAttribute('aria-label','Görsel çözünürlüğü');for(const [v,t] of [['1920','Full HD · 1920 × 1080'],['3840','4K · 3840 × 2160']]){const o=el('option','',t);o.value=v;size.append(o);}
  const statusEl=note('Hazır');statusEl.setAttribute('role','status');
  const preview=el('img','studio-render-preview');preview.alt='Oluşturulan proje görseli';preview.hidden=true;
  let uri=null,filename='';
  const save=button('PNG indir',()=>{if(!uri)return;const a=el('a');a.href=uri;a.download=filename;a.click();},'studio-primary');save.disabled=true;
  const create=button('Oluştur',async()=>{
    if(!app.scene3d){statusEl.textContent='WebGL 3D kullanılamıyor.';return;}
    create.disabled=true;save.disabled=true;size.disabled=true;uri=null;preview.hidden=true;statusEl.textContent='Hazırlanıyor…';
    try{
      const width=Number(size.value),height=width===3840?2160:1080;
      app.setViewMode('3d');app.setRenderMode('render');
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      app.scene3d.rebuildScene();
      const data=app.scene3d.captureSnapshotPNG(1,width,height);
      if(!data.startsWith('data:image/png;base64,'))throw Error('PNG oluşturulamadı');
      preview.src=data;await preview.decode();
      if(preview.naturalWidth!==width||preview.naturalHeight!==height)throw Error('Görüntü boyutu doğrulanamadı');
      uri=data;filename='budeka-'+width+'x'+height+'.png';preview.hidden=false;save.disabled=false;statusEl.textContent=width+' × '+height+' px';
    }catch(e){statusEl.textContent='Hata: '+e.message;}
    finally{create.disabled=false;size.disabled=false;}
  },'studio-primary');
  size.addEventListener('change',()=>{uri=null;save.disabled=true;preview.hidden=true;});
  d.append(size,grid(create,save,button('Kapat',()=>d.close())),statusEl,preview);if(!d.open)d.showModal();
}

function slopeReport(){
  try{
    const modules=store.project.modules.filter(m=>m.slopeCut&&!m.isDecor&&!m.isStandaloneAppliance);
    if(!modules.length)throw Error('Eğimli modül yok');
    const result=modules.map(m=>{try{return {id:m.id,name:m.name,...g.BudekaSlope.layout(m)};}catch(e){return {id:m.id,name:m.name,machineReady:false,error:e.message};}});
    const a=el('a'),url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
    a.href=url;a.download='budeka-egimli-panel-geometrisi.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }catch(e){app.toast(e.message);}
}

/* 5. TEKNİK TESLİM — Visual Architectural Pafta + adekoCAM + BTOOL Tiles */
function delivery(){
  sidebar.append(
    section('Mimari Pafta & CAM',grid(
      tileBtn('sheet','Antetli Pafta',()=>proUI?.openArchitecturalSheetModal?.(),{cls:'studio-btn studio-icon-tile studio-btn-newblank',aria:'A3 Antetli Mimari Pafta'}),
      tileBtn('cnc','adekoCAM',()=>proUI?.openAdekoCamStudio('urun'),{cls:'studio-primary studio-icon-tile studio-adv-only',aria:'adekoCAM Stüdyo'}),
      tileBtn('panels','4-Kenar KB',()=>proUI?.openAdekoCamStudio('parca'),{cls:'studio-btn studio-icon-tile studio-btn-featured studio-adv-only',aria:'Parça & Hafızalı 4-Kenar KB'}),
      tileBtn('barcode','Barkod / CNC',()=>proUI?.openAdekoCamStudio('kesim_etiket'),{cls:'studio-btn studio-icon-tile studio-btn-featured studio-adv-only',aria:'Barkod Etiket & G-Code'}),
      tileBtn('pdf','A3 Plan PDF',()=>app.exportLayoutPDF(),{aria:'A3 plan PDF'}),
      tileBtn('pdf','MEP Usta PDF',()=>{try{const cnt=g.BudekaCadPro.generateMepElevationPDF(store.project);app.toast(cnt+' duvarlı MEP Cephe Paftası indirildi');}catch(e){app.toast(e.message);}},{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'Usta İçin MEP Kotlu Cephe Paftası PDF'}),
      tileBtn('velev','Cephe PDF',()=>wallFinishUI.open(),{aria:'Ölçekli duvar cephesi'}),
      tileBtn('cut','Kesit PDF',()=>sectionUI.open(),{aria:'Düşey kesit PDF'}),
      tileBtn('v2d','AutoCAD DXF',()=>app.exportDXF(),{cls:'studio-btn studio-icon-tile studio-adv-only',aria:'DXF'}),
      tileBtn('whatsapp','WhatsApp Gönder',()=>g.BudekaWhatsApp?.openDialog?.(app,store),{cls:'studio-btn studio-icon-tile studio-btn-wp',aria:'Final çıktıları WhatsApp ile gönder'})
    )),
    section('Metraj & Üretim',grid(
      tileBtn('panels','Kesim Listesi',()=>app.openBTOOL('cutlist'),{aria:'Kesim listesi'}),
      tileBtn('tile','Plaka Opt.',()=>app.openBTOOL('plates'),{aria:'Plaka optimizasyonu'}),
      tileBtn('sliders','Hırdavat BOM',()=>proUI?proUI.openHardwareBomModal():app.openBTOOL('hardware'),{cls:'studio-btn studio-icon-tile studio-btn-featured',aria:'Hırdavat Satın Alma BOM & Tezgâh İmalat'}),
      tileBtn('pdf','Teklif',()=>app.openBTOOL('quote'),{aria:'Teklif'}),
      tileBtn('save','Kesim CSV',()=>app.exportCutlistCSV(),{aria:'Kesim CSV'}),
      tileBtn('linkDim','Metraj Bağla',showTakeoff,{aria:'Bağlı tasarım metrajı'}),
      tileBtn('area','Mahaller m²',()=>app.showRoomReport(),{aria:'Mahaller / m²'}),
      tileBtn('extrude','Eğimli Panel',slopeReport,{cls:'studio-btn studio-icon-tile studio-adv-only',aria:'Eğimli panel geometrisi'})
    ))
  );
}

function uid(){return g.ADekoWizards.uid('work');}
function jobs(){return store.project.workItems||[];}
function mutateJobs(fn){store.mutate(p=>{if(!Array.isArray(p.workItems))p.workItems=[];fn(p.workItems);},{reason:'work_edit'});workDirty=true;if(stage==='work')renderWork();}
function addTemplates(){mutateJobs(rows=>{for(const [cat,name,unit] of W.templates)if(!rows.some(r=>r.category===cat&&r.name===name))rows.push(W.item(uid(),{category:cat,name,unit}));});}
function downloadWork(){const a=el('a'),url=URL.createObjectURL(new Blob([W.csv(jobs())],{type:'text/csv;charset=utf-8'}));a.href=url;a.download='budeka-is-kalemleri.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
const operationsUI=g.BudekaOperationsUI(app,store,uid);

function workSidebar(){
  sidebar.append(
    section('Gezinme',
      button('← Geri Dön',goBack,'studio-btn studio-btn-back studio-full')
    ),
    section('Proje ve teklif',
      button('Anahtar teslim yönetimi',()=>operationsUI.open(),'studio-primary studio-full'),
      button('Müşteri / teklif / tahsilat',showCommercial,'studio-primary studio-full'),
      button('Tasarım metrajı bağla',showTakeoff)
    ),
    section('Hazırlık',
      button('Standart tadilat kalemleri',addTemplates),
      button('Mahal metrajı seç',showTakeoff)
    ),
    section('İşlemler',
      button('Yeni iş kalemi',()=>editWork(null),'studio-primary studio-full'),
      button('Excel uyumlu CSV indir',downloadWork)
    )
  );
}

let workQuery='',workFilter='all';
function editWork(existing){
  let d=q('#studio-work-editor');if(!d){d=el('dialog','studio-help studio-edit-dialog');d.id='studio-work-editor';D.body.append(d);}
  const r=existing?{...existing}:W.item(uid());
  d.replaceChildren(el('h2','',existing?'İş kalemini düzenle':'Yeni iş kalemi'));
  const form=el('form','studio-edit-grid'),fields={};
  const defs=[['category','İş grubu','text'],['name','İş tanımı','text'],['room','Mahal','text'],['unit','Ölçü birimi','select'],['qty','Miktar','number'],['cost','Birim maliyet (TL)','number'],['price','Birim satış (TL)','number'],['status','İş durumu','select'],['owner','Sorumlu kişi / firma','text'],['due','Termin','date'],['note','Uygulama / teslim notu','textarea']];
  for(const [key,label,type] of defs){
    const holder=el('label','prop-field',label);let input;
    if(type==='select'){input=el('select','studio-search');for(const value of key==='unit'?W.units:W.stages){const o=el('option','',value);o.value=value;input.append(o);}}
    else if(type==='textarea'){input=el('textarea','studio-search');input.rows=3;holder.classList.add('studio-span-two');}
    else{input=el('input','studio-search');input.type=type;if(type==='number'){input.min='0';input.step='any';}}
    input.value=r[key]??'';if(r.sourceKey&&['name','room','unit','qty'].includes(key))input.disabled=true;input.name=key;input.setAttribute('aria-label',label);if(key==='name'||key==='category')input.required=true;fields[key]=input;holder.append(input);form.append(holder);
  }
  const review=el('input');review.type='checkbox';const reviewLabel=el('label','prop-field','Revize tasarımı kontrol ettim');reviewLabel.prepend(review);if(r.sourceReview)form.append(reviewLabel);
  const total=note(''),err=note('');err.setAttribute('role','alert');
  const currency=v=>v.toLocaleString('tr-TR',{style:'currency',currency:'TRY'});
  function calc(){const qty=W.num(fields.qty.value),cost=W.num(fields.cost.value),price=W.num(fields.price.value);total.textContent='Maliyet: '+(qty===null||cost===null?'—':currency(qty*cost))+' · Satış: '+(qty===null||price===null?'—':currency(qty*price));}
  form.addEventListener('input',calc);calc();
  const save=button('Kaydet',()=>{},'studio-primary');save.type='submit';
  const actions=grid(save,button('Vazgeç',()=>d.close()));actions.classList.add('studio-span-two');
  if(existing)actions.append(button('Kalemi sil',()=>{if(g.confirm('Bu iş kalemi silinsin mi?')){d.close();mutateJobs(rows=>{const i=rows.findIndex(x=>x.id===r.id);if(i>=0)rows.splice(i,1);});}}));
  form.append(total,err,actions);
  form.addEventListener('submit',e=>{e.preventDefault();try{
    for(const [key,,type] of defs){const raw=fields[key].value;r[key]=type==='number'?W.num(raw):raw.trim();if(type==='number'&&raw!==''&&r[key]===null)throw Error('Geçersiz sayısal değer');}
    if(!r.name||!r.category)throw Error('İş grubu ve iş tanımı zorunludur.');if(r.sourceReview&&review.checked)r.sourceReview=false;
    d.close();mutateJobs(rows=>{const i=rows.findIndex(x=>x.id===r.id);if(i>=0)rows[i]=r;else rows.push(r);});
  }catch(ex){err.textContent=ex.message;}});
  d.append(form);if(!d.open)d.showModal();
}

function renderWork(){
  workDirty=false;const rows=jobs(),tot=W.summary(rows);work.replaceChildren();
  const head=el('div','studio-work-head');const left=el('div');left.append(el('h2','','İş ve uygulama planı'),note(store.project.meta?.name||'Proje'));const headBtns=el('div','studio-inline');headBtns.append(button('← Geri',goBack,'studio-btn studio-btn-back'),button('Yeni iş kalemi',()=>editWork(null),'studio-primary'));head.append(left,headBtns);work.append(head);
  const money=v=>v.toLocaleString('tr-TR',{style:'currency',currency:'TRY'});
  const metrics=el('div','studio-metrics');
  const known=rows.length>0&&!tot.missing;
  for(const [label,value] of [['Maliyet'+(tot.missing?' (kısmi)':''),rows.length?money(tot.cost):'—'],['Satış'+(tot.missing?' (kısmi)':''),rows.length?money(tot.revenue):'—'],['Planlanan brüt fark',known?money(tot.margin):'—'],['Tamamlanan iş',tot.done+' / '+tot.count]]){const card=el('div','studio-metric');card.append(el('small','',label),el('strong','',value));metrics.append(card);}work.append(metrics);
  if(!rows.length){const empty=el('section','studio-work-empty');empty.append(el('h3','','İş planınızı oluşturun'),grid(button('Standart kalemlerle başla',addTemplates,'studio-primary'),button('İlk iş kalemini ekle',()=>editWork(null))));work.append(empty);return;}
  const filters=el('div','studio-work-filters'),searchIn=el('input','studio-search'),filter=el('select','studio-search');searchIn.type='search';searchIn.placeholder='İş, mahal veya sorumlu ara';searchIn.setAttribute('aria-label','İş ara');searchIn.value=workQuery;
  for(const [value,label] of [['all','Tüm durumlar'],...W.stages.map(s=>[s,s])]){const o=el('option','',label);o.value=value;filter.append(o);}filter.value=workFilter;filter.setAttribute('aria-label','İş durumu filtresi');filters.append(searchIn,filter,button('CSV indir',downloadWork));work.append(filters);
  const wrap=el('div','studio-table-wrap'),table=el('table','studio-table studio-work-table'),thead=el('thead'),tr=el('tr');
  for(const label of ['İş / mahal','Miktar','Maliyet','Satış','Durum','Sorumlu / termin',''])tr.append(el('th','',label));thead.append(tr);table.append(thead);const tb=el('tbody');table.append(tb);wrap.append(table);work.append(wrap);
  function fill(){tb.replaceChildren();const needle=workQuery.trim().toLocaleLowerCase('tr');const filtered=rows.filter(r=>(workFilter==='all'||r.status===workFilter)&&(!needle||[r.name,r.category,r.room,r.owner].join(' ').toLocaleLowerCase('tr').includes(needle)));
    for(const r of filtered){const row=el('tr'),desc=el('td'),owner=el('td'),action=el('td');desc.append(el('strong','',r.name),el('small','studio-secondary-line',[r.category,r.room,r.sourceKey?'Tasarım bağlantılı':'',r.sourceIssue||'',r.sourceReview?'Revizyon kontrolü gerekli':''].filter(Boolean).join(' · ')));owner.append(el('span','',r.owner||'Atanmadı'),el('small','studio-secondary-line',r.due||'Termin yok'));
      const qty=W.num(r.qty),cost=W.num(r.cost),price=W.num(r.price);
      action.append(button('Düzenle',()=>editWork(r)));row.append(desc,el('td','',qty===null?'—':qty.toLocaleString('tr-TR')+' '+r.unit),el('td','',qty===null||cost===null?'—':money(qty*cost)),el('td','',qty===null||price===null?'—':money(qty*price)),el('td','',r.status),owner,action);tb.append(row);}
    if(!filtered.length){const row=el('tr'),cell=el('td','','Eşleşen iş kalemi yok.');cell.colSpan=7;row.append(cell);tb.append(row);}
  }
  searchIn.addEventListener('input',()=>{workQuery=searchIn.value;fill();});filter.addEventListener('change',()=>{workFilter=filter.value;fill();});fill();
}

const moneyCents=c=>(c/100).toLocaleString('tr-TR',{style:'currency',currency:'TRY'});
function projectDialog(id,titleText){let d=q('#'+id);if(!d){d=el('dialog','studio-help studio-render-dialog');d.id=id;D.body.append(d);}d.replaceChildren(el('h2','',titleText));return d;}

function showTakeoff(){
  const E=g.BudekaProject,d=projectDialog('studio-takeoff','Tasarım bağlantılı metraj');
  const selected=new Set(),linked=new Set(jobs().map(r=>r.sourceKey));const wrap=el('div','studio-table-wrap'),table=el('table','studio-table');const head=el('tr');
  for(const name of ['Seç','İş / ürün','Mahal','Miktar','Açıklama'])head.append(el('th','',name));table.append(head);
  for(const r of E.takeoff(store.project)){const tr=el('tr'),td=el('td'),check=el('input');check.type='checkbox';check.checked=linked.has(r.key);check.disabled=linked.has(r.key)||r.qty===null;check.setAttribute('aria-label',r.name+' '+r.room);check.onchange=()=>{if(check.checked)selected.add(r.key);else selected.delete(r.key);};td.append(check);tr.append(td,el('td','',r.name),el('td','',r.room),el('td','',r.qty===null?'Doğrulanmadı':r.qty+' '+r.unit),el('td','',r.detail));table.append(tr);}
  wrap.append(table);d.append(wrap,grid(button('Seçilenleri bağla',()=>{if(!selected.size){app.toast('Yeni kalem seçin');return;}store.mutate(p=>E.link(p,[...selected],uid),{reason:'takeoff_link'});d.close();activate('work');},'studio-primary'),button('Kapat',()=>d.close())));if(!d.open)d.showModal();
}

function showCommercial(){
  const E=g.BudekaProject,d=projectDialog('studio-commercial','Müşteri, teklif ve tahsilat');const p=store.project,c=E.ensure(p);const error=note('');error.setAttribute('role','alert');
  const action=(fn)=>{try{const result=JSON.parse(JSON.stringify(store.project));fn(result);store.mutate(proj=>{proj.meta=result.meta;proj.commercial=result.commercial;},{history:false,reason:'commercial'});store.undoStack=[];store.redoStack=[];if(stage==='work')renderWork();showCommercial();}catch(e){error.textContent=e.message;}};
  const customer=el('input','studio-search');customer.placeholder='Müşteri / firma adı';customer.value=p.meta.customer||'';customer.setAttribute('aria-label','Müşteri adı');
  const vat=el('input','studio-search');vat.type='number';vat.min='0';vat.max='100';vat.step='0.1';vat.value=p.meta.vatRate??20;vat.setAttribute('aria-label','KDV oranı');
  const saveMeta=proj=>{if(!customer.value.trim()||vat.value===''||!vat.validity.valid)throw Error('Müşteri adı ve KDV oranı gerekli');proj.meta.customer=customer.value.trim();proj.meta.vatRate=Number(vat.value);};
  d.append(customer,vat,grid(button('Müşteri bilgilerini kaydet',()=>action(saveMeta)),button('Yeni teklif oluştur',()=>action(proj=>{saveMeta(proj);E.createQuote(proj,uid(),new Date().toISOString().slice(0,10));}),'studio-primary')),error);
  for(const quote of c.quotes.slice().reverse()){const current=E.current(p,quote),paid=E.paid(p,quote.id);const item=section('Teklif '+quote.number+' — '+quote.status,el('strong','',moneyCents(quote.total)+' KDV dahil'),note(current?'Güncel':'Tarihi kopya'));item.append(button('Müşteri teklifini indir',()=>{const a=el('a'),url=URL.createObjectURL(new Blob([E.customerHtml(quote)],{type:'text/html;charset=utf-8'}));a.href=url;a.download='budeka-teklif-'+quote.number+'.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}));if(quote.status==='Taslak'&&current)item.append(button('Müşteri onayını kaydet',()=>{if(g.confirm('Müşterinin yazılı onayını aldınız mı?'))action(proj=>E.approve(proj,quote.id,new Date().toISOString()));}));if(quote.status==='Onaylandı'){item.append(note('Tahsilat: '+moneyCents(paid)+' · Kalan: '+moneyCents(quote.total-paid)));for(const pay of c.payments.filter(x=>x.quoteId===quote.id))item.append(note(pay.date+' · '+moneyCents(pay.cents)+' · '+pay.note));const amount=el('input','studio-search');amount.type='number';amount.min='0.01';amount.step='0.01';amount.placeholder='Tahsilat TL';amount.setAttribute('aria-label','Tahsilat TL');const date=el('input','studio-search');date.type='date';date.value=new Date().toLocaleDateString('sv-SE');date.setAttribute('aria-label','Tahsilat tarihi');const memo=el('input','studio-search');memo.placeholder='Dekont / açıklama';item.append(amount,date,memo,button('Tahsilatı kaydet',()=>action(proj=>E.payment(proj,uid(),quote.id,Number(amount.value),date.value,memo.value))));}d.append(item);}
  d.append(button('Kapat',()=>d.close(),'studio-primary'));if(!d.open)d.showModal();
}

const keys=[
  ['Yeni sayfa & ölçü','Ctrl + N','⌘ + N'],
  ['Kaydet / JSON','Ctrl + S','⌘ + S'],
  ['Proje aç','Ctrl + O','⌘ + O'],
  ['Geri al / Yinele','Ctrl + Z / Y','⌘ + Z / ⇧⌘Z'],
  ['Seç / Duvar / Ölçü','V · W · M','V · W · M'],
  ['İt/Çek · Rehber · Çizgi','P · T · L','P · T · L'],
  ['Dikdörtgen · Daire · Döndür','K · C · R','K · C · R'],
  ['Dik çizim · Yakalama','F8 · F3/F9','F8 · F3/F9'],
  ['VCB Ölçü Kutusu','380;300 · *3 · /3 ↵','380;300 · *3 · /3 ↵']
];

async function showArchive(){
  let d=q('#studio-archive');if(!d){d=el('dialog','studio-help');d.id='studio-archive';D.body.append(d);}
  d.replaceChildren(el('h2','','Yerel proje arşivi'),button('Kapat',()=>d.close(),'studio-primary'));if(!d.open)d.showModal();
  try{const rows=await g.BudekaArchive.list();if(!rows.length)d.append(note('Henüz arşiv yedeği yok.'));for(const row of rows){const line=el('div','studio-room-row');line.append(el('span','',row.name+' · '+new Date(row.created).toLocaleString('tr-TR')),button('Aç',async()=>{if(!g.confirm('Arşiv kopyası açılsın mı?'))return;try{const doc=await g.BudekaArchive.get(row.id);store.loadProjectObject(doc);d.close();activate('space');
q('.budeka-icon-17')?.addEventListener('click',()=>g.BudekaWelcome?.openWelcomeHub?.(app,store,{force:true}));
g.BudekaWelcome?.openWelcomeHub?.(app,store);app.canvas2d.fitView();}catch(e){app.toast(e.message);}}),button('JSON',async()=>{try{const doc=await g.BudekaArchive.get(row.id);const a=el('a'),url=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));a.href=url;a.download='budeka-arsiv-'+row.id+'.bdk.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(e){app.toast(e.message);}}));d.append(line);}}catch(e){d.append(note('Arşiv okunamadı: '+e.message));}
}

function showHelp(){
  let d=q('#studio-shortcuts');
  if(!d){
    d=el('dialog','studio-help studio-pro-wide-dialog');d.id='studio-shortcuts';
    d.append(el('h2','','BUDEKA Kullanım Kılavuzu, Yenilikler & Kısayollar'));

    const guide=el('div','pro-callout-card');
    guide.style.marginBottom='12px';
    guide.innerHTML=[
      '<strong style="font-size:13px;color:#0f172a;">5 Adımda Basit Kullanım Kılavuzu (Her Güncellemede Güncellenir)</strong>',
      '<div style="margin-top:6px;line-height:1.55;font-size:12px;color:#1e293b;">',
      '<b>1. Oda & Ölçü:</b> Sol menüden <i>Yeni Oda</i> veya <i>4 Duvar</i> seçin, ölçüleri yazın.<br>',
      '<b>2. Mobilya & CM Kapama:</b> <i>Mobilya</i> sekmesinde Alt / Üst / Boy / Beyaz Eşya butonlarıyla dolapları seçin veya arayın. Kapamaları <b>En / Boy (cm)</b> kutusundan santimle ayarlayın; diğer dolaplara mıknatıs gibi yapışır.<br>',
      '<b>3. Mimar Aklı (İsteğe Bağlı):</b> Alt dolapları dizdikten sonra <i>Mimar Aklı</i> ile üst dolapları ve su/priz/baca noktalarını tek tıkla çıkarın.<br>',
      '<b>4. Mekân Zekâsı (İsteğe Bağlı):</b> Kalan boşluk ve köşeler için <b>En İyi 3 Öneri</b> veya <b>10 Mimari Çözüm</b> arasından seçip <i>Uygula</i> deyin. İstemiyorsanız üst çubuktan <b>Zekâ: Kapalı</b> yapabilirsiniz.<br>',
      '<b>5. Final Çıktı & WhatsApp:</b> Sağ üstteki yeşil <b>WhatsApp</b> butonuyla planı, teklifi ve 3D görseli müşterinize veya ustanıza gönderin.',
      '</div>'
    ].join('');

    const t=el('table','studio-table'),head=el('tr');
    for(const v of ['İşlem','Windows','Mac'])head.append(el('th','',v));
    t.append(head);
    for(const values of keys){const r=el('tr');for(const v of values)r.append(el('td','',v));t.append(r);}
    d.append(guide,t,button('Kapat',()=>d.close(),'studio-primary'));
    D.body.append(d);
  }
  if(!d.open)d.showModal();
}

g.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||D.querySelector('dialog[open]')||D.querySelector('.modal-backdrop:not(.hidden)'))return;
  const target=e.target;
  if(target?.closest?.('input,textarea,select,[contenteditable=true]'))return;
  const k=e.key.toLowerCase();
  if(e.ctrlKey||e.metaKey){
    const fn={s:()=>app.saveProjectJSON(),o:()=>q('#open-project-input').click(),n:openEasyBlank}[k];
    if(fn){e.preventDefault();e.stopImmediatePropagation();fn();}
    return;
  }
  if(e.altKey||stage==='work')return;
  if(k==='escape'){app.setActiveTool('select');return;}
  if(k===' '){e.preventDefault();app.setActiveTool('select');return;}
  if(app.canvas2d.wallDraft||app.canvas2d.measureDraft||app.canvas2d.cadDraft)return;
  const scMap=g.BudekaProSuite?g.BudekaProSuite.loadShortcuts():{select:'v',wall:'w',measure:'m',pushpull:'p',tape_guide:'t',line:'l',rect:'k',circle:'c'};
  const toolEntry=Object.entries(scMap).find(([act,keyCh])=>keyCh===k&&['select','wall','measure','pushpull','tape_guide','line','rect','circle'].includes(act));
  if(toolEntry){e.preventDefault();e.stopImmediatePropagation();if(!['space','furniture','materials'].includes(stage))activate('space');
  app.setActiveTool(toolEntry[0]);}
},true);

function renderFlowBar(){
  const p=store.project||{};
  const walls=(p.walls||[]).length;
  const openings=(p.openings||[]).length+(p.mepPoints||[]).length;
  const mods=p.modules||[];
  const hasBase=mods.some(m=>m.category==='base');
  const hasWallOrTall=mods.some(m=>m.category==='wall'||m.category==='tall'||m.category==='appliance');
  const hasQuotes=(p.commercial?.quotes||[]).length>0;

  let nextAction={label:'Sıradaki: Alt Dolap Yerleştir →',fn:()=>{category='base';activate('furniture');}};
  let steps=[];
  if(stage==='coffee'){
    const hasWall=walls>=1;
    const hasCoffee=mods.some(m=>m.category==='coffee'||String(m.id||'').startsWith('kk_')||String(m.catalogId||'').startsWith('kk_'));
    if(!hasWall){
      nextAction={label:'Sıradaki: Temiz Duvar (320 cm) Aç →',fn:()=>resetCanvasForStage('coffee')};
    }else if(!hasCoffee){
      nextAction={label:'Sıradaki: Ev / Ofis / Kurumsal Model Seç →',fn:()=>resetCanvasForStage('coffee')};
    }else{
      nextAction={label:'Sıradaki: A3 Plan PDF & WP Gönder →',fn:()=>g.BudekaWhatsApp?.openDialog?.(app,store)};
    }
    steps=[
      {id:'c1',label:'1. Tek Duvar / Niş',done:hasWall,current:!hasWall,fn:()=>resetCanvasForStage('coffee')},
      {id:'c2',label:'2. Segment & Model',done:hasCoffee,current:hasWall&&!hasCoffee,fn:()=>{domainFilter='coffee';category='coffee';}},
      {id:'c3',label:'3. Renk & Aksesuar',done:false,current:hasCoffee&&stage==='materials',fn:()=>activate('materials')},
      {id:'c4',label:'4. A3 Plan PDF & WP',done:hasQuotes,current:hasCoffee,fn:()=>g.BudekaWhatsApp?.openDialog?.(app,store)}
    ];
  }else{
    if(walls<3){
      nextAction={label:'Sıradaki: Oda / Şablon Kur →',fn:()=>openEasyBlank()};
    }else if(mods.length===0){
      nextAction={label:'Sıradaki: Alt Dolap & Oto. Kurulum →',fn:()=>{category='base';activate('furniture');}};
    }else if(hasBase&&!hasWallOrTall){
      nextAction={label:'Sıradaki: Üst Dolap & Beyaz Eşya →',fn:()=>{category='wall';activate('furniture');}};
    }else if(stage==='furniture'){
      nextAction={label:'Sıradaki: Malzeme & 3D Kontrol →',fn:()=>{app.setViewMode('3d');activate('materials');}};
    }else if(stage==='materials'){
      nextAction={label:'Sıradaki: 3D Sunum & 360° Tur →',fn:()=>{app.setViewMode('3d');activate('presentation');}};
    }else if(stage==='presentation'||!hasQuotes){
      nextAction={label:'Sıradaki: Teklif & WhatsApp Gönder →',fn:()=>g.BudekaWhatsApp?.openDialog?.(app,store)};
    }
    steps=[
      {id:'s1',label:'1. Oda & Ölçü',done:walls>=3,current:walls<3,fn:()=>activate('space')},
      {id:'s2',label:'2. Kapı & Tesisat',done:openings>0,current:walls>=3&&openings===0&&mods.length===0,fn:()=>{activate('space');app.setActiveTool('door');}},
      {id:'s3',label:'3. Alt/Üst/Boy/Eşya',done:mods.length>0,current:walls>=3&&mods.length===0||stage==='furniture',fn:()=>activate('furniture')},
      {id:'s4',label:'4. Malzeme & Renk',done:false,current:stage==='materials',fn:()=>activate('materials')},
      {id:'s5',label:'5. 3D & 360°',done:false,current:stage==='presentation',fn:()=>{app.setViewMode('3d');activate('presentation');}},
      {id:'s6',label:'6. Teklif & WP',done:hasQuotes,current:stage==='delivery'||stage==='work',fn:()=>g.BudekaWhatsApp?.openDialog?.(app,store)}
    ];
  }

  const stepsWrap=el('div','studio-flow-steps');
  steps.forEach((st,idx)=>{
    if(idx>0)stepsWrap.append(el('span','studio-flow-arrow','›'));
    const b=button((st.done?'✓ ':'')+st.label,st.fn,'studio-flow-step'+(st.done?' done':'')+(st.current?' current':''));
    stepsWrap.append(b);
  });
  const aiOn=g.BudekaSpaceAdvisor?g.BudekaSpaceAdvisor.isAiEnabled():true;
  const rightFlow=el('div','studio-inline');
  const aiToggle=button(aiOn?'Zekâ: Açık':'Zekâ: Kapalı',()=>{
    g.BudekaSpaceAdvisor?.setAiEnabled?.(store,app,!aiOn);
    renderFlowBar();
  },'studio-flow-step');
  aiToggle.title='Mekân Zekâsı ve Mimar Aklını açıp kapatın';
  const cmdBtn=button('Komut',()=>g.BudekaCommandAI?.openCommandDialog?.(app,store),'studio-btn');
  cmdBtn.title='Türkçe komutla tasarla veya krokiden oda çıkar';
  rightFlow.append(cmdBtn,aiToggle);
  if(aiOn){
    const adv=store.ui?.spaceAdvisorReport;
    const advLabel=adv&&adv.count>0?`Boşluk Çöz: ${adv.count}`:'Tam Uyum ✓';
    const advBtn=button(advLabel,()=>g.BudekaSpaceAdvisor?.openAdvisorDialog?.(app,store),'studio-advisor-pill'+(adv&&adv.count>0?' has-tips':''));
    const pred=g.BudekaArchitectCopilot?.detectNextPrediction?.(p);
    const copilotBtn=button(pred?pred.btnText:'Mimar Aklı',()=>pred?pred.run(app,store):g.BudekaArchitectCopilot?.openCopilotDialog?.(app,store),'studio-btn-wp');
    if(pred)copilotBtn.title=pred.label;
    rightFlow.append(copilotBtn,advBtn);
  }
  const nextBtn=button(nextAction.label,nextAction.fn,'studio-flow-next');
  rightFlow.append(nextBtn);
  flowBar.replaceChildren(stepsWrap,rightFlow);
}

store.subscribe((_s,reason)=>{
  const r=String(reason||'');
  const lightweight=r==='selection'||r==='ui'||r.startsWith('drag_');
  if(!lightweight){refreshRooms();renderFlowBar();}
  syncQuickBar();
  if(!lightweight&&store.ui.activeRightTab==='tray'){const ib=q('#inspector-body');if(ib)proUI?.renderSketchUpTray(ib);}
  if(reason==='custom_catalog'&&stage==='furniture'){category='custom';furniture();}
  if(reason==='selection'&&store.ui.selectedId&&stage!=='work'){
    const rp=q('#right-panel');
    if(g.innerWidth>1120){rp.classList.remove('collapsed');app.setRightTab('properties');resize();}
  }
  if(['project_loaded','undo','redo'].includes(reason)&&stage==='work')renderWork();
});

D.body.classList.add('studio-modern');
refreshRooms();
syncQuickBar();
g.BudekaSpaceAdvisor?.attachLive?.(store,app,()=>{renderFlowBar();app.canvas2d?.requestDraw?.();});
g.BudekaOfflineCache?.attach?.(store);
renderFlowBar();
activate('space');
q('.budeka-icon-17')?.addEventListener('click',()=>g.BudekaWelcome?.openWelcomeHub?.(app,store,{force:true}));

// Guarantee an eye-catching yellow Back button inside EVERY dialog & modal module
(function installUniversalBackButtons(){
  function ensureBackInDialog(dlg){
    if(!dlg||dlg.id==='budeka-welcome-dlg'||dlg.querySelector('.studio-btn-back'))return;
    const bar=el('div','studio-dlg-back-bar');
    const b=button('← Geri',()=>{try{dlg.close();}catch(_e){}},'studio-btn studio-btn-back');
    bar.append(b);
    dlg.prepend(bar);
  }
  if(g.HTMLDialogElement&&!g.HTMLDialogElement.prototype._budekaBackHooked){
    g.HTMLDialogElement.prototype._budekaBackHooked=true;
    const origShowModal=g.HTMLDialogElement.prototype.showModal;
    g.HTMLDialogElement.prototype.showModal=function(){
      ensureBackInDialog(this);
      return origShowModal.apply(this,arguments);
    };
  }
  for(const mh of D.querySelectorAll('.modal-card > .modal-head')){
    if(mh.querySelector('.studio-btn-back'))continue;
    const backdrop=mh.closest('.modal-backdrop');
    const b=button('← Geri',()=>{
      if(backdrop){
        const closeBtn=backdrop.querySelector('.modal-head button[aria-label], .modal-head button');
        if(closeBtn&&closeBtn!==b)closeBtn.click();
        else backdrop.classList.add('hidden');
      }
    },'studio-btn studio-btn-back');
    mh.prepend(b);
  }
})();
g.BudekaWelcome?.openWelcomeHub?.(app,store);
});
})(window);
