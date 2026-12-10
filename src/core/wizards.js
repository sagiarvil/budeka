/**
 * ADeko Studio — Oda Sihirbazı, Sihirli Otomatik Mutfak Yerleşimi ve Hazır Şablon Projeler
 */
(function (global) {
  'use strict';

  let _uidSeq = 100;
  function uid(prefix) {
    _uidSeq += 1;
    return (prefix || 'id') + '_' + _uidSeq + '_' + Math.random().toString(36).slice(2, 6);
  }

  function createModuleFromCatalog(catalogId, overrides) {
    const cat = global.ADekoCatalog.getById(catalogId);
    if (!cat) return null;
    return Object.assign({
      id: uid('mod'),
      catalogId: cat.id,
      code: cat.code,
      category: cat.category,
      name: cat.name,
      w: cat.w,
      d: cat.d,
      h: cat.h,
      z: cat.z,
      minW: cat.minW,
      maxW: cat.maxW,
      minD: cat.minD,
      maxD: cat.maxD,
      minH: cat.minH,
      maxH: cat.maxH,
      rotDeg: 0,
      x: 1500,
      y: 1200,
      wallId: null,
      doorCount: cat.doorCount,
      drawerCount: cat.drawerCount,
      shelfCount: cat.shelfCount,
      dividerCount: cat.dividerCount || 0,
      hasPlinth: !!cat.hasPlinth,
      countertopEligible: !!cat.countertopEligible,
      hasCrown: !!cat.hasCrown,
      topRailOnly: !!cat.topRailOnly,
      hasBack: cat.hasBack !== false,
      corner: cat.corner || null,
      armDepth: cat.armDepth || null,
      blindCorner: !!cat.blindCorner,
      liftDoor: !!cat.liftDoor,
      glass: !!cat.glass,
      openShelf: !!cat.openShelf,
      sliding: !!cat.sliding,
      mirrorFront: !!cat.mirrorFront,
      pullOut: !!cat.pullOut,
      isApplianceSlot: !!cat.isApplianceSlot,
      isStandaloneAppliance: !!cat.isStandaloneAppliance,
      isDecor: !!cat.isDecor,
      isFiller: !!cat.isFiller,
      decorType: cat.decorType || null,
      islandBarOverhang: cat.islandBarOverhang || 0,
      appliance: cat.appliance || null,
      hingeSide: 'L',
      openAngle: 0,
      doorStyleOverride: null,
      doorColorOverride: null,
      bodyColorOverride: null,
      handleOverride: null,
      notches: [],
      slopeCut: null
    }, overrides || {});
  }

  function defaultGlobalStyle() {
    return {
      bodyMaterialId: 'mdf_white',
      doorStyleId: 'flat',
      doorColorId: 'silk_cashmere',
      handleStyleId: 'bar_black',
      hardwareBrandId: 'blum',
      countertopMaterialId: 'calacatta',
      countertopProfileId: 'bevel',
      countertopThickness: 38,
      crownProfileId: 'modern_flat',
      backsplashMaterialId: 'marble_slab',
      floorMaterialId: 'oak_parquet',
      renderPresetId: 'daylight',
      wallColor: '#F3F4F6',
      plinthHeight: 100,
      underCabinetLed: true,
      autoCountertop: true,
      autoPlinth: true,
      autoCrown: true,
      autoBacksplash: true,
      autoColumnNotch: true
    };
  }

  /**
   * Oda Duvarları Üretici: shape = 'L' | 'U' | 'I' | 'O'
   * Saat yönünde duvar zinciri kurar; bu sayede iç normal (-ty, tx) daima odanın içine bakar.
   */
  function buildRoomWalls(shape, widthMm, depthMm, heightMm, thicknessMm) {
    const W = Math.max(1800, Math.round(widthMm || 3600));
    const D = Math.max(1800, Math.round(depthMm || 2800));
    const H = Math.max(2200, Math.round(heightMm || 2700));
    const T = Math.max(100, Math.round(thicknessMm || 150));
    const halfT = T / 2;

    // Saat yönü köşeler: Sol-Üst (0,0) -> Sağ-Üst (W,0) -> Sağ-Alt (W,D) -> Sol-Alt (0,D)
    // Duvar kalınlığının iç yüzü tam 0..W, 0..D sınırında olsun diye merkez hattı halfT dışa koyuyoruz!
    const walls = [];
    if (shape === 'I') {
      walls.push({ id: 'w_d1', name: 'D1 (Ana Duvar)', x1: -halfT, y1: -halfT, x2: W + halfT, y2: -halfT, thickness: T, height: H });
    } else if (shape === 'L') {
      walls.push({ id: 'w_d1', name: 'D1 (Kuzey Duvarı)', x1: -halfT, y1: -halfT, x2: W + halfT, y2: -halfT, thickness: T, height: H });
      walls.push({ id: 'w_d2', name: 'D2 (Sağ Duvar)', x1: W + halfT, y1: -halfT, x2: W + halfT, y2: D + halfT, thickness: T, height: H });
    } else if (shape === 'U') {
      walls.push({ id: 'w_d4', name: 'D4 (Sol Duvar)', x1: -halfT, y1: D + halfT, x2: -halfT, y2: -halfT, thickness: T, height: H });
      walls.push({ id: 'w_d1', name: 'D1 (Ana Duvar)', x1: -halfT, y1: -halfT, x2: W + halfT, y2: -halfT, thickness: T, height: H });
      walls.push({ id: 'w_d2', name: 'D2 (Sağ Duvar)', x1: W + halfT, y1: -halfT, x2: W + halfT, y2: D + halfT, thickness: T, height: H });
    } else {
      // 'O' Tam kapalı 4 duvarlı oda
      walls.push({ id: 'w_d1', name: 'D1 (Ana Duvar)', x1: -halfT, y1: -halfT, x2: W + halfT, y2: -halfT, thickness: T, height: H });
      walls.push({ id: 'w_d2', name: 'D2 (Sağ Duvar)', x1: W + halfT, y1: -halfT, x2: W + halfT, y2: D + halfT, thickness: T, height: H });
      walls.push({ id: 'w_d3', name: 'D3 (Güney Duvarı)', x1: W + halfT, y1: D + halfT, x2: -halfT, y2: D + halfT, thickness: T, height: H });
      walls.push({ id: 'w_d4', name: 'D4 (Sol Duvar)', x1: -halfT, y1: D + halfT, x2: -halfT, y2: -halfT, thickness: T, height: H });
    }
    return walls;
  }

  /**
   * Bir duvara modül dizisi yerleştir (duvarın iç başlangıcından `startMm` ofset ile ardışık).
   */
  function placeSequenceAlongWall(wall, startMm, catalogItems, extraPropsMap) {
    const wm = global.ADekoGeometry.wallMetrics(wall);
    const halfT = (wall.thickness || 150) / 2;
    const ix1 = wall.x1 + wm.nx * halfT;
    const iy1 = wall.y1 + wm.ny * halfT;
    // Oda içi başlangıç (sol köşedeki bitişik duvar kalınlığını da hesaba katabilmek için)
    let cursor = startMm;
    const placed = [];
    for (const spec of catalogItems) {
      const catId = typeof spec === 'string' ? spec : spec.catalogId;
      const ov = typeof spec === 'string' ? {} : Object.assign({}, spec);
      delete ov.catalogId;
      const mod = createModuleFromCatalog(catId, ov);
      if (!mod) continue;
      const centerAlong = cursor + mod.w / 2;
      mod.x = Math.round(ix1 + wm.tx * centerAlong);
      mod.y = Math.round(iy1 + wm.ty * centerAlong);
      mod.rotDeg = wm.angleDeg;
      mod.wallId = wall.id;
      if (extraPropsMap && extraPropsMap[catId]) {
        Object.assign(mod, extraPropsMap[catId]);
      }
      placed.push(mod);
      cursor += mod.w;
    }
    return { placed, endAlong: cursor };
  }

  /**
   * Sihirli Otomatik Mutfak Yerleşimi (ADeko Auto-Designer)
   */
  function generateAutoKitchenProject(opts) {
    const shape = (opts && opts.shape) || 'L';
    const roomW = Number((opts && opts.roomW) || 3600);
    const roomD = Number((opts && opts.roomD) || 2800);
    const roomH = Number((opts && opts.roomH) || 2700);
    const walls = buildRoomWalls(shape === 'I' ? 'I' : 'O', roomW, roomD, roomH, 150);
    const d1 = walls.find((w) => w.id === 'w_d1');
    const d2 = walls.find((w) => w.id === 'w_d2');
    const d4 = walls.find((w) => w.id === 'w_d4');
    const T = 150;
    const cornerOff = T; // Duvar merkezinden oda iç köşesi mesafesi (walls built with -halfT..W+halfT, so ix1 = -halfT..+halfT -> inner corner is at along = halfT!)
    // Düzeltme: buildRoomWalls'ta x1=-halfT, x2=W+halfT olduğundan wallMetrics len = W+T.
    // ix1 = -halfT, oda içi x=0 noktası along = halfT + 0 = 75 mm!
    const innerStart = 75;
    const innerEnd = innerStart + roomW;

    const modules = [];
    const openings = [];
    const columns = [];
    const mepPoints = [];

    if (shape === 'I') {
      // Düz mutfak: Buzdolabı 800 + Evye 800 + BM 600 + Fırın/Ocak 600 + Kalan çekmece
      const seqBase = [
        { catalogId: 'tall_fridge_80', w: 750 },
        { catalogId: 'base_sink_80', w: Math.min(800, Math.max(600, roomW - 2200)) },
        { catalogId: 'base_dw_60', w: 600 },
        { catalogId: 'base_oven_60', w: 600 }
      ];
      let used = seqBase.reduce((s, x) => s + x.w, 0);
      if (roomW - used >= 300) {
        seqBase.push({ catalogId: 'base_3dr_60', w: Math.min(900, roomW - used) });
      }
      const resBase = placeSequenceAlongWall(d1, innerStart, seqBase);
      modules.push(...resBase.placed);

      // Üst dolaplar (buzdolabı hariç geri kalanın üstü)
      let uCursor = innerStart + 750;
      for (const item of seqBase.slice(1)) {
        if (item.catalogId === 'base_oven_60') {
          modules.push(...placeSequenceAlongWall(d1, uCursor, [{ catalogId: 'wall_hood_60', w: item.w }]).placed);
        } else if (item.w >= 700) {
          modules.push(...placeSequenceAlongWall(d1, uCursor, [{ catalogId: 'wall_lift_80', w: item.w }]).placed);
        } else {
          modules.push(...placeSequenceAlongWall(d1, uCursor, [{ catalogId: 'wall_1d_45', w: item.w }]).placed);
        }
        uCursor += item.w;
      }
    } else if (shape === 'L') {
      // D1 üzerinde: Buzdolabı 800 -> (varsa Çekmece) -> Evye 800 -> BM 600 -> Sağ köşe L90 (D2 başında)
      const cornerW = 900;
      const remD1 = roomW - cornerW;
      const fixedD1 = 800 + 800 + 600; // Fridge + Sink + DW = 2200
      const d1Seq = [{ catalogId: 'tall_fridge_80', w: 800 }];
      if (remD1 - fixedD1 >= 400) {
        d1Seq.push({ catalogId: 'base_3dr_60', w: Math.min(900, remD1 - fixedD1) });
      }
      d1Seq.push({ catalogId: 'base_sink_80', w: 800 });
      d1Seq.push({ catalogId: 'base_dw_60', w: 600 });

      const d1Placed = placeSequenceAlongWall(d1, innerStart, d1Seq);
      modules.push(...d1Placed.placed);

      const gapD1 = (innerStart + remD1) - d1Placed.endAlong;
      if (gapD1 >= 150) {
        modules.push(...placeSequenceAlongWall(d1, d1Placed.endAlong, [{ catalogId: 'base_bottle_20', w: gapD1 }]).placed);
      }

      const d2Seq = [
        { catalogId: 'base_corner_l90', w: 900, d: 900 },
        { catalogId: 'base_oven_60', w: 600 },
        { catalogId: 'base_3dr_60', w: Math.min(800, Math.max(450, roomD - 1500)) }
      ];
      modules.push(...placeSequenceAlongWall(d2, innerStart, d2Seq).placed);

      // Üst dolaplar
      const u1Start = innerStart + 800;
      const u1Span = (innerStart + roomW - 600) - u1Start;
      if (u1Span >= 600) {
        const half = Math.round(u1Span / 2);
        modules.push(...placeSequenceAlongWall(d1, u1Start, [
          { catalogId: 'wall_lift_80', w: half },
          { catalogId: 'wall_glass_60', w: u1Span - half }
        ]).placed);
      }
      modules.push(...placeSequenceAlongWall(d2, innerStart, [
        { catalogId: 'wall_corner_60', w: 600, d: 600 },
        { catalogId: 'wall_1d_45', w: 300 },
        { catalogId: 'wall_hood_60', w: 600 },
        { catalogId: 'wall_1d_45', w: Math.min(600, Math.max(400, roomD - 1500)) }
      ]).placed);

      openings.push({
        id: uid('op'), wallId: 'w_d3', type: 'door',
        offsetMm: 450, widthMm: 900, heightMm: 2100, sillMm: 0, label: 'Mutfak Kapısı'
      });
      openings.push({
        id: uid('op'), wallId: 'w_d4', type: 'window',
        offsetMm: Math.round(roomD * 0.25), widthMm: 1200, heightMm: 1300, sillMm: 950, label: 'Pencere'
      });
      mepPoints.push(
        { id: uid('mep'), wallId: 'w_d1', type: 'water', offsetMm: 1700, zMm: 520, label: 'Sıcak/Soğuk Su & Gider' },
        { id: uid('mep'), wallId: 'w_d2', type: 'gas', offsetMm: 1250, zMm: 620, label: 'Doğalgaz & Ocak Prizi' },
        { id: uid('mep'), wallId: 'w_d1', type: 'socket', offsetMm: 1100, zMm: 1150, label: 'Tezgah Üstü Priz' }
      );
    } else {
      // U tipi + Ada Mutfağı
      const d1StartOff = 650; // D4 üzerindeki boy dolap derinliği kadar boşluk
      const availD1 = roomW - d1StartOff - 900;
      const d1Seq = [
        { catalogId: 'base_1d_45', w: 450 },
        { catalogId: 'base_sink_80', w: 800 },
        { catalogId: 'base_dw_60', w: 600 }
      ];
      const remU = availD1 - (450 + 800 + 600);
      if (remU >= 300) {
        d1Seq.push({ catalogId: 'base_3dr_60', w: Math.min(900, remU) });
      }
      modules.push(...placeSequenceAlongWall(d1, innerStart + d1StartOff, d1Seq).placed);
      modules.push(...placeSequenceAlongWall(d1, innerStart + d1StartOff, [
        { catalogId: 'wall_1d_45', w: 450 },
        { catalogId: 'wall_lift_80', w: 800 },
        { catalogId: 'wall_glass_60', w: 600 },
        ...(remU >= 300 ? [{ catalogId: 'wall_1d_45', w: Math.min(600, remU) }] : [])
      ]).placed);

      modules.push(...placeSequenceAlongWall(d2, innerStart, [
        { catalogId: 'base_corner_l90', w: 900, d: 900 },
        { catalogId: 'base_oven_60', w: 600 },
        { catalogId: 'base_3dr_90', w: Math.min(900, Math.max(450, roomD - 1500)) }
      ]).placed);
      modules.push(...placeSequenceAlongWall(d2, innerStart, [
        { catalogId: 'wall_corner_60', w: 600, d: 600 },
        { catalogId: 'wall_1d_45', w: 300 },
        { catalogId: 'wall_hood_60', w: 600 },
        { catalogId: 'wall_1d_45', w: Math.min(600, Math.max(450, roomD - 1500)) }
      ]).placed);

      modules.push(...placeSequenceAlongWall(d4, innerStart + Math.max(200, roomD - 2000), [
        { catalogId: 'tall_fridge_80', w: 800 },
        { catalogId: 'tall_oven_60', w: 600 },
        { catalogId: 'tall_pantry_60', w: 600 }
      ]).placed);
      if (roomW >= 3600 && roomD >= 3000) {
        modules.push(createModuleFromCatalog('island_180', {
          x: Math.round(roomW * 0.50),
          y: Math.round(roomD * 0.62),
          rotDeg: 0,
          w: 1600,
          d: 900
        }));
      }
      openings.push({
        id: uid('op'), wallId: 'w_d3', type: 'door',
        offsetMm: Math.round(roomW * 0.38), widthMm: 950, heightMm: 2100, sillMm: 0, label: 'Giriş Kapısı'
      });
    }

    return {
      meta: {
        name: (opts && opts.name) || 'Otomatik Mutfak Projesi',
        customer: 'Örnek Müşteri — İzmir',
        designer: 'BUDEKA CAD/CAM',
        date: new Date().toISOString().slice(0, 10),
        currency: 'TRY',
        vatRate: 20,
        profitMargin: 35,
        plateW: 2100,
        plateH: 2800,
        kerfMm: 4
      },
      globalStyle: defaultGlobalStyle(),
      walls,
      openings,
      columns,
      mepPoints,
      modules,
      dimensions: []
    };
  }

  // Daire örneği: ortak duvarlar tek kayıt, her birleşim düğümü açıkça tanımlı.
  function buildHomeDemo() {
    const p = generateAutoKitchenProject({shape:'L',name:'BUDEKA Studio — 3+1 Daire'});
    p.meta.customer=''; p.walls=[]; p.openings=[]; p.modules=[]; p.columns=[]; p.mepPoints=[]; p.dimensions=[]; p.roomMeta={};
    const xs=[0,3600,6600,10400], ys=[0,3400,7800];
    function wall(x1,y1,x2,y2,t){const id=uid('wall');p.walls.push({id,name:'D'+(p.walls.length+1),x1,y1,x2,y2,thickness:t,height:2700});return id;}
    for(let j=0;j<ys.length;j++)for(let i=0;i<xs.length-1;i++)wall(xs[i],ys[j],xs[i+1],ys[j],j===1?120:200);
    for(let i=0;i<xs.length;i++)for(let j=0;j<ys.length-1;j++)wall(xs[i],ys[j],xs[i],ys[j+1],i===0||i===3?200:120);
    // Koridor ve kapılar: örnek şematik yerleşim, gerçek keşif ölçüsü değildir.
    for(const a of p.walls.filter(a=>a.y1===3400&&a.y2===3400))p.openings.push({id:uid('op'),wallId:a.id,type:'door',offsetMm:Math.abs(a.x2-a.x1)-1050,widthMm:900,heightMm:2100,sillMm:0,label:'Oda kapısı'});
    for(const a of p.walls.filter(a=>a.x1===a.x2&&(a.x1===3600||a.x1===6600)&&a.y1===3400))p.openings.push({id:uid('op'),wallId:a.id,type:'door',offsetMm:600,widthMm:900,heightMm:2100,sillMm:0,label:'Geçiş'});
    const entrance=p.walls.find(a=>a.y1===7800&&a.x1===0&&a.y2===7800);
    if(entrance)p.openings.push({id:uid('op'),wallId:entrance.id,type:'door',offsetMm:400,widthMm:1000,heightMm:2100,sillMm:0,label:'Daire girişi'});
    for(const a of p.walls.filter(a=>a.y1===0&&a.y2===0))p.openings.push({id:uid('op'),wallId:a.id,type:'window',offsetMm:500,widthMm:1400,heightMm:1200,sillMm:900,label:'Pencere'});
    for(const [id,x,y] of [['base_sink_80',850,100],['base_3dr_60',1550,100],['base_oven_60',2150,100],['bath_vanity_100',4500,100],['wardrobe_hinged_100',7800,100],['tv_console_200',1800,7600],['wardrobe_slide_180',5100,7600]]){
      const m=createModuleFromCatalog(id,{x,y,rotDeg:y===7600?180:0});if(m)p.modules.push(m);
    }
    const names=['Mutfak','Banyo','Yatak odası','Salon','Çalışma odası','Çocuk odası'];
    for(const room of global.ADekoGeometry.detectClosedRooms(p.walls)){
      const i=xs.findIndex((v,i)=>i<3&&room.centroid.x>=v&&room.centroid.x<xs[i+1]);
      const j=room.centroid.y<ys[1]?0:1;
      if(i>=0)p.roomMeta[room.id]={name:names[j*3+i]};
    }
    return p;
  }

  function buildEmptyRoomProject({name='Mahal',width,depth,height,thickness}) {
    for(const [value,min,max] of [[width,300,30000],[depth,300,30000],[height,300,10000],[thickness,30,1000]])if(!Number.isFinite(value)||value<min||value>max)throw new RangeError('Geçersiz oda ölçüsü');
    const t=thickness/2, left=-t,right=width+t,top=-t,bottom=depth+t;
    const walls=[[left,top,right,top],[right,top,right,bottom],[right,bottom,left,bottom],[left,bottom,left,top]].map(([x1,y1,x2,y2],i)=>({id:uid('wall'),name:'D'+(i+1),x1,y1,x2,y2,thickness,height}));
    const rooms=global.ADekoGeometry.detectClosedRooms(walls);
    const roomMeta={};if(rooms.length===1)roomMeta[rooms[0].id]={name};
    return {meta:{name,customer:'',designer:'',date:new Date().toISOString().slice(0,10),currency:'TRY',vatRate:20,profitMargin:35,plateW:2100,plateH:2800,kerfMm:4},globalStyle:defaultGlobalStyle(),walls,roomMeta,openings:[],columns:[],mepPoints:[],modules:[],dimensions:[],cadEntities:[],solids:[],lights:[],workItems:[]};
  }

  // Four clear wall lengths and diagonal AC uniquely determine a convex quadrilateral
  // up to rigid motion/reflection. Reject ambiguous, impossible and near-degenerate geometry.
  function buildSurveyRoom({name='Mahal',a,b,c,d,diagonal,height,thickness}) {
    for(const v of [a,b,c,d,diagonal])if(!Number.isFinite(v)||v<300||v>50000)throw new RangeError('Geçersiz kenar veya köşegen');
    const project=buildEmptyRoomProject({name,width:a,depth:b,height,thickness});
    function triangle(x,y,z){if(x+y<=z||x+z<=y||y+z<=x)throw new RangeError('Ölçüler üçgen oluşturmuyor; köşegeni kontrol edin.');}
    triangle(a,b,diagonal);triangle(c,d,diagonal);
    const A={x:0,y:0},B={x:a,y:0};
    const cx=(a*a+diagonal*diagonal-b*b)/(2*a),cy=Math.sqrt(diagonal*diagonal-cx*cx);
    const C={x:cx,y:cy};const dx=(d*d+diagonal*diagonal-c*c)/(2*diagonal),dy=Math.sqrt(d*d-dx*dx);
    const D={x:dx*cx/diagonal-dy*cy/diagonal,y:dx*cy/diagonal+dy*cx/diagonal};
    const pts=[A,B,C,D];
    if(!pts.every((p,i)=>{const q=pts[(i+1)%4],r=pts[(i+2)%4];return Number.isFinite(p.x)&&Number.isFinite(p.y)&&(q.x-p.x)*(r.y-q.y)-(q.y-p.y)*(r.x-q.x)>1;}))throw new RangeError('Bu ölçüler dışbükey dört köşe oluşturmuyor.');
    const G=global.ADekoGeometry,t=thickness/2;
    const edges=pts.map((p,i)=>{const q=pts[(i+1)%4],len=Math.hypot(q.x-p.x,q.y-p.y),ox=(q.y-p.y)/len*t,oy=-(q.x-p.x)/len*t;return [{x:p.x+ox,y:p.y+oy},{x:q.x+ox,y:q.y+oy}];});
    const outer=edges.map((e,i)=>{const prev=edges[(i+3)%4];const p=G.lineIntersection(prev[0],prev[1],e[0],e[1],true,true);if(!p||Math.hypot(p.x-pts[i].x,p.y-pts[i].y)>10*thickness)throw new RangeError('Köşe çok dar; ölçüleri kontrol edin.');return p;});
    project.walls=outer.map((p,i)=>({id:uid('wall'),name:'D'+(i+1),x1:p.x,y1:p.y,x2:outer[(i+1)%4].x,y2:outer[(i+1)%4].y,thickness,height}));
    const rooms=G.detectClosedRooms(project.walls);
    if(rooms.length!==1||!rooms[0].netPolygon)throw new RangeError('Net mahal doğrulanamadı.');
    const r=rooms[0],actual=r.netPolygon.map((p,i)=>Math.hypot(p.x-r.netPolygon[(i+1)%4].x,p.y-r.netPolygon[(i+1)%4].y)).sort((a,b)=>a-b);
    if([a,b,c,d].sort((a,b)=>a-b).some((v,i)=>Math.abs(v-actual[i])>0.1))throw new RangeError('Duvar ölçüleri doğrulanamadı.');
    project.roomMeta={[r.id]:{name}};return project;
  }

  function getPresetProjects() {
    return [
      {
        id: 'preset_l_kitchen',
        name: 'Modern L-Tipi Mutfak (360×280)',
        build: () => {
          const proj = generateAutoKitchenProject({ shape: 'L', roomW: 3600, roomD: 2800, roomH: 2700, name: 'Modern L-Tipi Mutfak (360×280)' });
          // ADeko Kolon Kertme demosunu göstermek için sağ-alt köşeye yakın 1 kolon ekleyelim (duvar dışı boş köşede, kullanıcı modül yaklaştırınca kertme görebilsin)
          proj.columns.push({ id: 'col_1', x: 0, y: 2450, w: 350, d: 350, h: 2700, elevationMm: 0, label: 'K1 Kolon' });
          return proj;
        }
      },
      {
        id: 'preset_u_island',
        name: 'Adalı Lüks U-Mutfak (420×340)',
        build: () => {
          const proj = generateAutoKitchenProject({ shape: 'U', roomW: 4200, roomD: 3400, roomH: 2800, name: 'Adalı Lüks U-Mutfak (420×340)' });
          proj.globalStyle.doorStyleId = 'shaker';
          proj.globalStyle.doorColorId = 'sage_green';
          proj.globalStyle.handleStyleId = 'gold_edge';
          proj.globalStyle.countertopMaterialId = 'calacatta';
          return proj;
        }
      },
      {
        id: 'preset_i_studio',
        name: 'Kompakt Düz Stüdyo Mutfak (300)',
        build: () => {
          const proj = generateAutoKitchenProject({ shape: 'I', roomW: 3000, roomD: 2400, roomH: 2650, name: 'Kompakt Düz Mutfak (300)' });
          proj.globalStyle.doorStyleId = 'jpull';
          proj.globalStyle.doorColorId = 'lake_white';
          proj.globalStyle.countertopMaterialId = 'oak_butcher';
          return proj;
        }
      },
      {
        id: 'preset_wardrobe',
        name: 'Sürgü Kapaklı Giyinme Odası (320×240)',
        build: () => {
          const walls = buildRoomWalls('O', 3200, 2400, 2700, 150);
          const d1 = walls[0];
          const d2 = walls[1];
          const modules = [
            ...placeSequenceAlongWall(d1, 75, [
              { catalogId: 'wardrobe_slide_180', w: 2000, h: 2400 },
              { catalogId: 'wardrobe_hinged_100', w: 1200, h: 2400 }
            ]).placed,
            ...placeSequenceAlongWall(d2, 75 + 650, [
              { catalogId: 'wardrobe_hinged_100', w: 1100, h: 2400 }
            ]).placed
          ];
          return {
            meta: {
              name: 'Sürgü Kapaklı Giyinme Odası',
              customer: 'Konut Projesi',
              designer: 'BUDEKA CAD/CAM',
              date: new Date().toISOString().slice(0, 10),
              currency: 'TRY',
              vatRate: 20,
              profitMargin: 35,
              plateW: 2100,
              plateH: 2800,
              kerfMm: 4
            },
            globalStyle: Object.assign(defaultGlobalStyle(), {
              bodyMaterialId: 'mdf_oak',
              doorStyleId: 'grooved',
              doorColorId: 'silk_cashmere',
              floorMaterialId: 'oak_parquet',
              underCabinetLed: false
            }),
            walls,
            openings: [{ id: 'op_gd_1', wallId: 'w_d3', type: 'door', offsetMm: 1100, widthMm: 900, heightMm: 2100, sillMm: 0, label: 'Oda Kapısı' }],
            columns: [],
            mepPoints: [],
            modules,
            dimensions: []
          };
        }
      },
      {
        id: 'preset_bath',
        name: 'Modern Banyo Tasarımı (240×200)',
        build: () => {
          const walls = buildRoomWalls('O', 2400, 2000, 2650, 150);
          const d1 = walls[0];
          const modules = [
            ...placeSequenceAlongWall(d1, 75 + 200, [
              { catalogId: 'bath_vanity_100', w: 1200 },
              { catalogId: 'tall_pantry_60', w: 450, h: 1750, z: 300, name: 'Banyo Boy Dolabı', code: 'BB45' }
            ]).placed,
            ...placeSequenceAlongWall(d1, 75 + 200, [
              { catalogId: 'bath_mirror_100', w: 1200 }
            ]).placed
          ];
          return {
            meta: {
              name: 'Modern Banyo Tasarımı',
              customer: 'Örnek Banyo',
              designer: 'BUDEKA CAD/CAM',
              date: new Date().toISOString().slice(0, 10),
              currency: 'TRY',
              vatRate: 20,
              profitMargin: 35,
              plateW: 2100,
              plateH: 2800,
              kerfMm: 4
            },
            globalStyle: Object.assign(defaultGlobalStyle(), {
              bodyMaterialId: 'mdf_anthracite',
              doorStyleId: 'grooved',
              doorColorId: 'natural_oak',
              floorMaterialId: 'marble_tile',
              backsplashMaterialId: 'marble_slab'
            }),
            walls,
            openings: [{ id: 'op_bn_1', wallId: 'w_d3', type: 'door', offsetMm: 750, widthMm: 800, heightMm: 2100, sillMm: 0, label: 'Banyo Kapısı' }],
            columns: [],
            mepPoints: [{ id: 'mep_bn_1', wallId: 'w_d1', type: 'water', offsetMm: 800, zMm: 520, label: 'Lavabo Su & Gider' }],
            modules,
            dimensions: []
          };
        }
      },
      {
        id: 'preset_mansard',
        name: 'Çatı Katı Eğimli Oda & Dolap (340×240)',
        build: () => {
          const walls = buildRoomWalls('O', 3400, 2400, 2800, 150);
          walls[0].heightStartMm = 2800;
          walls[0].heightEndMm = 1650;
          const d1 = walls[0];
          const modules = placeSequenceAlongWall(d1, 75, [
            { catalogId: 'tall_pantry_60', w: 600, h: 2450, z: 100, code: 'B60' },
            { catalogId: 'wardrobe_hinged_100', w: 1100, h: 2350, z: 100, code: 'GD110' },
            { catalogId: 'wardrobe_hinged_100', w: 1100, h: 2050, z: 100, code: 'GD-EĞİM' }
          ]).placed;
          return {
            meta: {
              name: 'Çatı Katı Eğimli Oda & Dolap',
              customer: 'Çatı Dubleks',
              designer: 'BUDEKA CAD/CAM',
              date: new Date().toISOString().slice(0, 10),
              currency: 'TRY',
              vatRate: 20,
              profitMargin: 35,
              plateW: 2100,
              plateH: 2800,
              kerfMm: 4
            },
            globalStyle: Object.assign(defaultGlobalStyle(), {
              doorStyleId: 'shaker',
              doorColorId: 'lake_white',
              underCabinetLed: false
            }),
            walls,
            openings: [{ id: 'op_mn_1', wallId: 'w_d3', type: 'door', offsetMm: 1100, widthMm: 900, heightMm: 2100, sillMm: 0, label: 'Oda Kapısı' }],
            columns: [],
            mepPoints: [],
            modules,
            dimensions: []
          };
        }
      }
    ];
  }

  /**
   * Mevcut kullanıcının çizdiği duvar, kapı, pencere ve kolonlara dokunmadan
   * açık duvar aralıklarını analiz edip akıllı mutfak veya gardırop yerleşimi kurar.
   */
  function autoPopulateExistingRoom(proj, mode) {
    const walls = proj.walls || [];
    if (!walls.length) return 0;
    const openings = proj.openings || [];
    const kind = mode === 'wardrobe' ? 'wardrobe' : 'kitchen';
    const nextModules = [];

    const wallSpans = walls.map((w) => {
      const wm = global.ADekoGeometry.wallMetrics(w);
      const halfT = (w.thickness || 150) / 2;
      const blocked = openings
        .filter((o) => o.wallId === w.id && o.type === 'door')
        .map((o) => ({ s: o.offsetMm - 100, e: o.offsetMm + o.widthMm + 100 }));
      // Köşe payları (75mm + komşu dolap derinliği için baştan 620mm güvenlik eğer bitişik duvar varsa)
      let s0 = halfT + 20;
      let s1 = wm.len - halfT - 20;
      // Serbest aralıkları çıkar
      let spans = [{ s: s0, e: s1 }];
      for (const b of blocked) {
        const next = [];
        for (const sp of spans) {
          if (b.e <= sp.s || b.s >= sp.e) next.push(sp);
          else {
            if (b.s - sp.s >= 450) next.push({ s: sp.s, e: b.s });
            if (sp.e - b.e >= 450) next.push({ s: b.e, e: sp.e });
          }
        }
        spans = next;
      }
      const bestSpan = spans.sort((a, b) => (b.e - b.s) - (a.e - a.s))[0];
      const hasWindow = openings.find((o) => o.wallId === w.id && o.type === 'window');
      return { wall: w, wm, bestSpan, len: bestSpan ? bestSpan.e - bestSpan.s : 0, hasWindow };
    }).filter((x) => x.len >= 600).sort((a, b) => b.len - a.len);

    if (!wallSpans.length) return 0;

    if (kind === 'wardrobe') {
      const target = wallSpans[0];
      let rem = target.len;
      let cursor = target.bestSpan.s;
      while (rem >= 900) {
        const w = rem >= 2000 ? 1800 : Math.min(1800, rem);
        nextModules.push(...placeSequenceAlongWall(target.wall, cursor, [{ catalogId: 'wardrobe_slide_180', w, h: 2400 }]).placed);
        cursor += w;
        rem -= w;
      }
      if (rem >= 450) {
        nextModules.push(...placeSequenceAlongWall(target.wall, cursor, [{ catalogId: 'wardrobe_hinged_100', w: rem, h: 2400 }]).placed);
      }
      proj.modules = nextModules;
      return nextModules.length;
    }

    // Akıllı Mutfak Yerleşimi: En uzun duvara ana hat (Buzdolabı + Evye + BM + Ocak + Çekmece), ikinci duvara ek hat
    const primary = wallSpans[0];
    let pCursor = primary.bestSpan.s;
    let pRem = primary.len;
    const baseSeq = [];
    const upperSeq = [];

    if (pRem >= 2400) {
      baseSeq.push({ catalogId: 'tall_fridge_80', w: 750 });
      upperSeq.push({ skip: true, w: 750 });
      pRem -= 750;
    }
    if (pRem >= 800) {
      baseSeq.push({ catalogId: 'base_sink_80', w: 800 });
      upperSeq.push({ catalogId: 'wall_lift_80', w: 800 });
      pRem -= 800;
    }
    if (pRem >= 600) {
      baseSeq.push({ catalogId: 'base_dw_60', w: 600 });
      upperSeq.push({ catalogId: 'wall_glass_60', w: 600 });
      pRem -= 600;
    }
    if (pRem >= 600) {
      baseSeq.push({ catalogId: 'base_oven_60', w: 600 });
      upperSeq.push({ catalogId: 'wall_hood_60', w: 600 });
      pRem -= 600;
    }
    while (pRem >= 400) {
      const cw = pRem >= 900 ? 800 : (pRem >= 600 ? 600 : pRem);
      baseSeq.push({ catalogId: cw >= 600 ? 'base_3dr_60' : 'base_1d_45', w: cw });
      upperSeq.push({ catalogId: 'wall_1d_45', w: cw });
      pRem -= cw;
    }
    nextModules.push(...placeSequenceAlongWall(primary.wall, pCursor, baseSeq).placed);

    let uCursor = pCursor;
    for (const u of upperSeq) {
      if (!u.skip) {
        // Pencere çakışması varsa üst dolap koyma
        const win = primary.hasWindow;
        const hitsWin = win && Math.min(uCursor + u.w, win.offsetMm + win.widthMm) - Math.max(uCursor, win.offsetMm) > 80;
        if (!hitsWin) {
          nextModules.push(...placeSequenceAlongWall(primary.wall, uCursor, [u]).placed);
        }
      }
      uCursor += u.w;
    }

    // İkinci duvar uygunsa L ek tezgah & boy kiler koy
    if (wallSpans.length >= 2 && wallSpans[1].len >= 1300) {
      const sec = wallSpans[1];
      const secStart = sec.bestSpan.s + 620;
      const secAvail = sec.bestSpan.e - secStart;
      if (secAvail >= 600) {
        const sw = Math.min(900, secAvail);
        nextModules.push(...placeSequenceAlongWall(sec.wall, secStart, [{ catalogId: 'base_3dr_60', w: sw }]).placed);
        nextModules.push(...placeSequenceAlongWall(sec.wall, secStart, [{ catalogId: 'wall_1d_45', w: sw }]).placed);
      }
    }

    proj.modules = nextModules;
    return nextModules.length;
  }

  global.ADekoWizards = { buildHomeDemo, buildEmptyRoomProject, buildSurveyRoom,
    uid,
    createModuleFromCatalog,
    defaultGlobalStyle,
    buildRoomWalls,
    placeSequenceAlongWall,
    generateAutoKitchenProject,
    autoPopulateExistingRoom,
    getPresetProjects
  };
})(window);
