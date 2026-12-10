const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const ctx = { localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); } } };
ctx.window = ctx;
ctx.globalThis = ctx;
vm.createContext(ctx);

const files = [
  'src/core/materials.js',
  'src/catalog/moduleCatalog.js',
  'src/core/cadGeometry.js',
  'src/core/wizards.js',
  'src/core/studio-adeko-sketchup.js',
  'src/core/studio-furniture.js',
  'src/core/store.js',
  'src/cam/cutlistEngine.js',
  'src/cam/cncEngine.js'
];
for (const f of files) {
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
}

const S = ctx.BudekaProSuite;
const CAM = ctx.ADekoCAM;
const CNC = ctx.BUDEKA_CNC;
const plain = (x) => JSON.parse(JSON.stringify(x));

// 1. ADeko 22 Gövde & Arkalık Ayarları (Kanallı, Faturalı, Çakma)
{
  const baseMod = ctx.ADekoWizards.createModuleFromCatalog('base_2d_80', { w: 1000, h: 2290, d: 550 });
  baseMod.carcassConfig = S.normalizeCarcassConfig({
    ...baseMod,
    carcassConfig: { backType: 'kanalli', backInsetMm: 16, backGrooveMm: 8, boardThickMm: 18, doorThickMm: 18, topJoinery: 'SIDE_OVER_TOP', bottomJoinery: 'SIDE_OVER_TOP', hasLegs: true }
  });
  const cgKanalli = S.computeCarcassGeometry(baseMod);
  assert.equal(cgKanalli.innerW, 964);
  assert.equal(cgKanalli.backW, 978);
  assert.equal(cgKanalli.backZ0, 16);
  assert.equal(cgKanalli.planSection.legs.length, 4);

  const partsKanalli = CAM.generateCutlist({ modules: [baseMod], globalStyle: {} });
  const sideK = partsKanalli.find((p) => p.partName === 'Yan Dikme');
  const cncK = CNC.generateBoardCNC(sideK);
  assert.equal(cncK.grooves.length, 1);
  assert.equal(cncK.grooves[0].y1, 20);

  baseMod.carcassConfig.backType = 'faturali';
  const partsFaturali = CAM.generateCutlist({ modules: [baseMod], globalStyle: {} });
  const sideF = partsFaturali.find((p) => p.partName === 'Yan Dikme');
  const cncF = CNC.generateBoardCNC(sideF);
  assert.equal(cncF.grooves.length, 1);
  assert.equal(cncF.grooves[0].y1, 5);

  baseMod.carcassConfig.backType = 'cakma';
  const cgCakma = S.computeCarcassGeometry(baseMod);
  assert.equal(cgCakma.backW, 998);
  assert.equal(cgCakma.bodyD, 550 - 18 - 8);
  const partsCakma = CAM.generateCutlist({ modules: [baseMod], globalStyle: {} });
  const sideC = partsCakma.find((p) => p.partName === 'Yan Dikme');
  const cncC = CNC.generateBoardCNC(sideC);
  assert.equal(cncC.grooves.length, 0);
  console.log('PASS: ADeko 22 Kanallı, Faturalı ve Çakma arkalık + kesim/CNC kanal geometrisi doğrulandı');
}

// 2. adekoCAM Ürün Arayüzü (Tip doğrulama + e parametresi delik artışı) & Parça Arayüzü (KB'siz kopya) & Barkod SVG
{
  assert.ok(S.resolveAdekoType('A2K'));
  assert.ok(S.resolveAdekoType('aecd'));
  assert.equal(S.resolveAdekoType('TANIMSIZ_KOD_999'), null);

  const mod150 = ctx.ADekoWizards.createModuleFromCatalog('base_2d_80', { w: 800, h: 720, d: 600 });
  mod150.carcassConfig = S.normalizeCarcassConfig({ ...mod150, carcassConfig: { cncVars: { c: 50, e: 250 } } });
  const side150 = CAM.generateCutlist({ modules: [mod150], globalStyle: {} }).find((p) => p.partName === 'Yan Dikme');
  const holesE250 = CNC.generateBoardCNC(side150).holes.filter((h) => h.kind === 'Minifiks Eksantrik').length;

  mod150.carcassConfig.cncVars.e = 100;
  const side100 = CAM.generateCutlist({ modules: [mod150], globalStyle: {} }).find((p) => p.partName === 'Yan Dikme');
  const holesE100 = CNC.generateBoardCNC(side100).holes.filter((h) => h.kind === 'Minifiks Eksantrik').length;
  assert.ok(holesE100 > holesE250, `e=100mm (${holesE100}) > e=250mm (${holesE250}) olmalı`);

  const origPart = { moduleCode: 'A2K', partName: 'Raf', lengthMm: 764, widthMm: 530, qty: 2, material: 'Meşe', thickness: 18, edges: ['2', '0.8', '0.4', '1.0'], grainLock: true };
  const cloned = plain(S.clonePartWithoutEdgeBanding(origPart));
  assert.equal(cloned.lengthMm, 764);
  assert.equal(cloned.widthMm, 530);
  assert.deepEqual(cloned.edges, ['-', '-', '-', '-']);

  const labelSvg = S.renderOperatorLabelSVG(origPart);
  assert.ok(labelSvg.includes('stroke-dasharray="8,4"') && labelSvg.includes('stroke-dasharray="3,3"') && labelSvg.includes('#DC2626'));
  console.log('PASS: adekoCAM Ürün e-delik adımı, Parça KB’siz satır çoğaltma ve çizgi desenli Barkod SVG doğrulandı');
}

// 3. ADeko 17 Tesisat (Atık Su & Baca) Referanslı Otomatik Mutfak Alternatifleri
{
  const roomProj = ctx.ADekoWizards.buildEmptyRoomProject({ name: 'Test Mutfak', width: 3800, depth: 3000, height: 2700, thickness: 150 });
  roomProj.openings.push({ id: 'op_win', wallId: roomProj.walls[0].id, type: 'window', offsetMm: 1400, widthMm: 1100, heightMm: 1200, sillMm: 950 });
  roomProj.mepPoints.push(
    { id: 'm_w', wallId: roomProj.walls[0].id, type: 'water', offsetMm: 1950, zMm: 520 },
    { id: 'm_f', wallId: roomProj.walls[1].id, type: 'flue', offsetMm: 1500, zMm: 2150 }
  );
  const alts = S.generateAutoKitchenAlternatives(roomProj, { includeFridge: true, fridgeWidthMm: 800 });
  assert.ok(alts.length >= 3, `En az 3 yerleşim alternatifi bekleniyordu, üretilen: ${alts.length}`);
  assert.ok(alts[0].modules.some((m) => m.appliance === 'sink') && alts[0].modules.some((m) => m.appliance === 'oven_hob'));
  console.log(`PASS: ADeko 17 Tesisat referanslı ${alts.length} otomatik mutfak alternatifi doğrulandı`);
}

// 4. SketchUp 2023 VCB (cm/mm/m, *N, /N), Push/Pull (3D Katı + Duvar Pencere Kesimi), Rehber Çizgileri & Purge
{
  assert.deepEqual(plain(S.parseVCB('380;300', 'cm')), { kind: 'pair', aMm: 3800, bMm: 3000 });
  assert.deepEqual(plain(S.parseVCB('2.4m', 'cm')), { kind: 'single', mm: 2400 });
  assert.deepEqual(plain(S.parseVCB('*4', 'cm')), { kind: 'array_mul', count: 4 });
  assert.deepEqual(plain(S.parseVCB('/3', 'cm')), { kind: 'array_div', count: 3 });

  const store = new ctx.ADekoStore();
  const empty = ctx.ADekoWizards.buildEmptyRoomProject({ name: 'SketchUp Test', width: 4000, depth: 3200, height: 2700, thickness: 150 });
  store.loadProjectObject(empty);

  const rect = store.addCadEntity({ type: 'rect', x1: 1200, y1: 1200, x2: 2400, y2: 2000 });
  const pp1 = S.applyPushPull(store, { type: 'cad', entity: rect }, 900);
  assert.equal(pp1.ok, true);
  assert.equal(store.project.solids.length, 1);
  assert.equal(store.project.solids[0].heightMm, 900);

  const wall0 = store.project.walls[0];
  const pp2 = S.applyPushPull(store, { type: 'wall', entity: wall0 }, 1200, { x: 2000, y: 0 });
  assert.equal(pp2.ok, true);
  assert.equal(store.project.openings.length, 1);
  assert.equal(store.project.openings[0].wallId, wall0.id);

  const m1 = store.addModuleFromCatalog('base_1d_45', 800, 300);
  m1.x = 1250;
  const added = S.applyLinearArray(store, { moduleId: m1.id, dx: 450, dy: 0 }, 'array_mul', 3);
  assert.equal(added, 2);
  assert.equal(store.project.modules.length, 3);

  store.addGuideLine({ x1: 0, y1: 750, x2: 4000, y2: 750 });
  store.addGuideLine({ x1: 0, y1: 0, x2: 2, y2: 0 });
  const purged = S.purgeUnusedProjectData(store);
  assert.equal(purged.purgedGuides, 1);
  assert.equal(store.project.guides.length, 1);
  assert.equal(store.clearGuides(), 1);
  console.log('PASS: SketchUp VCB, Push/Pull (3D Katı + Duvar Boşluk Kesimi), *3 Dizi Kopyalama, Rehber ve Purge doğrulandı');
}
// 5. Mimarın Günlük İş Akışı: Köşe Korumalı Duvar Ölçülendirme, L-Tipi 6-Duvar Rölöve, Kapı Açılım Yönü, Kiriş/Niş, Güneş/Gölge & Ergonomi Denetimi
{
  const store = new ctx.ADekoStore();
  const rectRoom = ctx.ADekoWizards.buildEmptyRoomProject({ name: 'Rölöve Oda', width: 4000, depth: 3000, height: 2700, thickness: 150 });
  store.loadProjectObject(rectRoom);
  assert.equal(store.project.rooms.length, 1);
  const initialArea = store.project.rooms[0].netAreaM2;
  assert.ok(Math.abs(initialArea - 12.0) < 0.05, `İlk net alan 12.0 m² olmalı: ${initialArea}`);

  // Üst yatay duvarın aks boyunu 4150 -> 5150 mm (net genişlik 5000 mm) yap; oda kapalı kalmalı ve net alan ~15.0 m² olmalı!
  const topWall = store.project.walls[0];
  const resized = S.resizeWallSmart(store, topWall.id, 5150, 150, 2850);
  assert.equal(resized, true);
  assert.equal(store.project.rooms.length, 1, 'Köşe korumalı duvar değişimi sonrası oda kapalı kalmalı');
  assert.ok(Math.abs(store.project.rooms[0].netAreaM2 - 15.0) < 0.1, `Yeni net alan ~15.0 m² olmalı: ${store.project.rooms[0].netAreaM2}`);

  // L-Tipi / Şaft Kesintili 6-Duvar Rölöve Odası
  const lProj = S.buildLShapedRoomProject({ name: 'L Mutfak', w1Mm: 4600, d1Mm: 3600, cutWMm: 1400, cutDMm: 1200, heightMm: 2700, thicknessMm: 150 });
  assert.equal(lProj.walls.length, 6);
  assert.equal(lProj.rooms.length, 1, 'L-tipi 6 duvar kapalı tek mahal olarak algılanmalı');
  assert.ok(lProj.rooms[0].netAreaM2 > 13.0 && lProj.rooms[0].netAreaM2 < 16.0);

  // Kapı Açılım Yönü Çevirme (L/R + İç/Dış)
  store.loadProjectObject(lProj);
  store.mutate((p) => {
    p.openings.push({ id: 'op_door_1', wallId: p.walls[0].id, type: 'door', offsetMm: 600, widthMm: 900, heightMm: 2100, sillMm: 0 });
  });
  const s1 = plain(S.flipOpeningSwing(store, 'op_door_1'));
  const s2 = plain(S.flipOpeningSwing(store, 'op_door_1'));
  assert.deepEqual(s1, { hingeSide: 'R', swingOut: false });
  assert.deepEqual(s2, { hingeSide: 'L', swingOut: true });

  // Tavan Kirişi ve Yarım Duvar / Niş Ekleme
  const beam = S.addArchitecturalElement(store, 'beam', { wMm: 3200, dMm: 250, hMm: 300 });
  const niche = S.addArchitecturalElement(store, 'niche', { wMm: 1200, dMm: 150, hMm: 1150 });
  assert.ok(beam && beam.elevationMm === 2400);
  assert.ok(niche && niche.heightMm === 1150);
  assert.equal(store.project.solids.length, 2);

  // Güneş / Gölge Hesabı & Ergonomi (Mutfak Çalışma Üçgeni) Denetimi
  const sunNoon = S.computeSolarDirection(12.5, 6, 0);
  const sunLate = S.computeSolarDirection(18, 12, 45);
  assert.ok(sunNoon.altitudeDeg > sunLate.altitudeDeg, 'Haziran öğle güneşi Aralık akşam güneşinden yüksek olmalı');

  const sink = store.addModuleFromCatalog('base_sink_80', 1200, 300);
  const stove = store.addModuleFromCatalog('base_oven_60', 2600, 300);
  const fridge = store.addModuleFromCatalog('tall_fridge_80', 400, 1800);
  assert.ok(sink && stove && fridge);
  const ergo = S.auditArchitecturalErgonomics(store.project);
  assert.ok(Number.isFinite(ergo.trianglePerimeterCm) && ergo.trianglePerimeterCm > 300);
  assert.ok(ergo.checks.some((c) => c.id === 'work_triangle') && ergo.checks.some((c) => c.id === 'walkway'));
  console.log('PASS: Mimarın günlük iş akışı (Köşe korumalı duvar, L-tipi 6-duvar rölöve, Kapı yönü, Kiriş/Niş, Güneş/Gölge ve Ergonomi) doğrulandı');
}

// 6. Günlük 4 Ana Uzmanlık: Mutfak, Banyo (Oto. Banyo + Çamaşır Kulesi + Walk-in Duş), Sabit Mobilya (Duvardan Duvara Gardırop / Vestiyer / TV) ve Ev Tadilatı (Yıkım / Yeni Duvar + Teklif Metrajı)
{
  const store = new ctx.ADekoStore();
  const bathRoom = ctx.ADekoWizards.buildEmptyRoomProject({ name: 'Banyo', width: 2600, depth: 2200, height: 2700, thickness: 150 });
  store.loadProjectObject(bathRoom);

  const bRes = S.applyAutoBathroomLayout(store, 'family_laundry');
  assert.equal(bRes.ok, true);
  assert.ok(bRes.count >= 5, `Aile banyosunda en az 5 modül yerleşmeli: ${bRes.count}`);
  assert.ok(store.project.modules.some((m) => m.id && m.code === 'ÇM-K68'), 'Çamaşır + kurutma kulesi eklenmiş olmalı');
  assert.ok(store.project.mepPoints.some((mp) => mp.type === 'water'), 'Banyo otomatik su/gider tesisatı eklenmiş olmalı');

  // Duvardan duvara tam sığan gardırop + Salon TV Ünitesi
  const bedRoom = ctx.ADekoWizards.buildEmptyRoomProject({ name: 'Yatak Odası', width: 3400, depth: 3000, height: 2700, thickness: 150 });
  store.loadProjectObject(bedRoom);
  const wRes = S.applyAutoFurnitureLayout(store, 'wardrobe_wall');
  assert.equal(wRes.ok, true);
  const totalWardrobeW = store.project.modules.reduce((acc, m) => acc + m.w, 0);
  assert.ok(totalWardrobeW >= 3200 && totalWardrobeW <= 3450, `Gardırop duvar net genişliğine tam sığmalı: ${totalWardrobeW} mm`);

  const tvRes = S.applyAutoFurnitureLayout(store, 'tv_wall');
  assert.equal(tvRes.ok, true);
  assert.ok(store.project.modules.some((m) => m.code === 'TV200') && store.project.modules.some((m) => m.code === 'TV-Ü200'));

  // Ev Tadilatı: Yıkılacak Duvar / Yeni Duvar ve İş Takibi Teklif Aktarımı
  const w0 = store.project.walls[0].id;
  const w1 = store.project.walls[1].id;
  assert.equal(S.setWallRenovationStatus(store, w0, 'demolish'), 'demolish');
  assert.equal(S.setWallRenovationStatus(store, w1, 'new_wall'), 'new_wall');
  const renoSum = S.computeRenovationSummary(store.project);
  assert.equal(renoSum.demolishCount, 1);
  assert.ok(renoSum.demolishWallM2 > 8.5);
  assert.equal(renoSum.newWallCount, 1);
  assert.ok(renoSum.floorWithWasteM2 > renoSum.netFloorM2);
  assert.ok(renoSum.estPlates18mm >= 2);

  const transferred = S.transferRenovationToWorkItems(store);
  assert.ok(transferred >= 4 && store.project.workItems.length >= 4);
  console.log('PASS: Oto. Banyo, Duvardan Duvara Gardırop/TV ve Ev Tadilatı (Yıkım/Yeni Duvar + Metraj Aktarımı) doğrulandı');
}

// 7. 100/100 ADeko 22 + adekoCAM 7 Endüstriyel Madde Doğrulaması (Kolon/Kiriş Karkas Kertme, Hücre Ağacı, Yekpare Tezgâh & Yan Panel, 3-Zincir Usta Cephe, Hırdavat BOM, CNC .xxl/Trim/Ray Deliği, Türkiye Kartelası)
{
  const store = new ctx.ADekoStore();
  const room = ctx.ADekoWizards.buildEmptyRoomProject({ name: 'ADeko 100 Test', width: 4200, depth: 3200, height: 2700, thickness: 150 });
  store.loadProjectObject(room);

  // Madde 1: Gerçek Kolon + Tavan Kirişi Karkas Kertme -> Fiziksel Daraltılmış Dikme/Tabla + Kör Dikme
  store.mutate((p) => {
    p.columns.push({ id: 'col_k1', label: 'K1', x: 0, y: 0, w: 220, d: 200, h: 2700 });
    p.solids.push({
      id: 'beam_b1', name: 'Tavan Kirişi B1',
      profile: [{ x: 0, y: 0 }, { x: 1200, y: 0 }, { x: 1200, y: 180 }, { x: 0, y: 180 }],
      elevationMm: 1950, heightMm: 250
    });
  });
  const baseNotched = store.addModuleFromCatalog('base_2d_80', 400, 75);
  baseNotched.wallId = store.project.walls[0].id;
  baseNotched.x = 400; baseNotched.y = 0; baseNotched.rotDeg = 0;
  const upperBeamNotched = store.addModuleFromCatalog('wall_2d_80', 500, 75);
  upperBeamNotched.wallId = store.project.walls[0].id;
  upperBeamNotched.x = 500; upperBeamNotched.y = 0; upperBeamNotched.rotDeg = 0; upperBeamNotched.z = 1450;
  store.mutate(() => {});

  assert.ok(baseNotched.notches.length >= 1 && baseNotched.notches[0].kind === 'column', 'Alt dolap kolon kertmesini algılamalı');
  assert.ok(upperBeamNotched.notches.some((n) => n.kind === 'beam'), 'Üst dolap tavan kirişi kertmesini algılamalı');

  const cutNotched = CAM.generateCutlist(store.project);
  const leftNotchedSide = cutNotched.find((pt) => pt.moduleId === baseNotched.id && pt.partName.includes('Sol Yan Dikme (Kertmeli)'));
  const blindFiller = cutNotched.find((pt) => pt.moduleId === baseNotched.id && pt.partName.includes('Kertme İç Kör Dikme'));
  assert.ok(leftNotchedSide && leftNotchedSide.widthMm < 562, `Kertmeli sol dikme daraltılmış olmalı: ${leftNotchedSide?.widthMm}`);
  assert.ok(blindFiller, 'Kertme iç kör kapama dikmesi kesim listesine otomatik eklenmeli');

  // Madde 2: Hücre Bazlı Serbest Dolap İçi Bölme (CellTree -> 3D + Kesim + Hırdavat)
  const wardrobe = store.addModuleFromCatalog('wardrobe_hinged_100', 2200, 0);
  wardrobe.w = 1600; wardrobe.h = 2300; wardrobe.d = 600;
  wardrobe.wallId = store.project.walls[0].id;
  const tree = S.createCellPreset('wardrobe_hybrid');
  const firstLeafId = tree.children[0].children[1].id;
  assert.equal(S.splitCabinetCell(tree, firstLeafId, 'H', 0.45), true);
  wardrobe.cellTree = tree;
  store.mutate(() => {});
  const compiledCells = S.compileCellTree(wardrobe, store.project);
  assert.ok(compiledCells.boxes3d.some((b) => b.kind === 'rod') && compiledCells.boxes3d.some((b) => b.kind === 'inner_drawer'));
  const cutWithCells = CAM.generateCutlist(store.project);
  assert.ok(cutWithCells.some((pt) => pt.moduleId === wardrobe.id && pt.partName.includes('Hücre Dikey Bölme Dikmesi')));
  assert.ok(cutWithCells.some((pt) => pt.moduleId === wardrobe.id && pt.partName.includes('Hücre İç Çekmece Klapa')));

  // Madde 3: Yekpare Tezgâh (Çimstone 3050mm Plaka Ek Yeri + 90° Kurt Ağzı + Görünen Yan Bitiş Paneli)
  store.mutate((p) => {
    p.globalStyle.countertopMaterialId = 'quartz_white'; // Çimstone 3050 mm
    p.globalStyle.countertopJointType = 'butt_mason';
  });
  const s1 = store.addModuleFromCatalog('base_sink_80', 1300, 0); s1.wallId = store.project.walls[0].id; s1.x = 1300; s1.y = 0; s1.w = 1200;
  const s2 = store.addModuleFromCatalog('base_3dr_90', 2500, 0); s2.wallId = store.project.walls[0].id; s2.x = 2500; s2.y = 0; s2.w = 1200;
  const s3 = store.addModuleFromCatalog('base_oven_60', 3600, 0); s3.wallId = store.project.walls[0].id; s3.x = 3600; s3.y = 0; s3.w = 1000;
  store.mutate(() => {});
  assert.ok(store.assemblies.slabPieces.length >= 2, '3050 mm Çimstone boyunu aşan tezgâh güvenli ek yerinden 2 parçaya bölünmeli');
  assert.ok(store.assemblies.endPanels.length >= 1, 'Açıkta kalan dolap bitişine 18mm kapak rengi görünen yan panel eklenmeli');
  const cutWithEndPanels = CAM.generateCutlist(store.project);
  assert.ok(cutWithEndPanels.some((pt) => pt.partName.includes('Görünen Yan Bitiş Paneli') && pt.edges[0] === '2'));

  // Madde 4: 3-Kademeli Zincir Ölçülü, Menteşe Üçgenli & Tesisat Kot Balonlu Usta Cephe SVG
  store.mutate((p) => {
    p.mepPoints.push({ id: 'mep_s1', wallId: p.walls[0].id, type: 'water', offsetMm: 1300, zMm: 520 });
  });
  const masterSvg = S.buildMasterElevationSVG(store.project, store.project.walls[0].id, 'cm');
  assert.ok(masterSvg.includes('stroke-dasharray="3.5 2.5"') && masterSvg.includes('Tam Duvar:') && masterSvg.includes('X:130 Z:52'));

  // Madde 5: Tam Detaylı Satın Alma Hırdavat & Aksesuar Reçetesi (BOM)
  const hw = CAM.generateHardwareList(store.project);
  assert.ok(Array.isArray(hw.bomItems) && hw.bomItems.length >= 6);
  assert.ok(hw.bomItems.some((x) => x.sku === 'HWR-MNT-110') && hw.bomItems.some((x) => x.sku === 'HWR-ASK-OVL') && hw.bomTotalCost > 1000);

  // Madde 6: adekoCAM CNC Tandem Ray Deliği, Kapak Göbek Frezesi, Trim=10mm Giyotin Kesim & SCM .xxl + Doğrulanmış Makine Profili
  store.mutate((p) => { p.globalStyle.doorStyleId = 'shaker'; });
  const shakerParts = CAM.generateCutlist(store.project);
  const drawerSidePart = shakerParts.find((pt) => pt.moduleId === s2.id && pt.partName.includes('Yan Dikme'));
  const shakerDoorPart = shakerParts.find((pt) => pt.partName === 'Dolap Kapağı');
  const cncDrawerSide = CNC.generateBoardCNC(drawerSidePart);
  const cncShakerDoor = CNC.generateBoardCNC(shakerDoorPart);
  assert.ok(cncDrawerSide.holes.some((h) => h.kind.includes('Tandem Ray Kılavuzu')), 'Çekmeceli modül yan dikmesinde Tandem ray kılavuz delikleri olmalı');
  assert.ok(cncShakerDoor.holes.some((h) => h.kind === '35mm Tas Menteşe') && cncShakerDoor.grooves.length === 4, 'Shaker kapakta Ø35mm menteşe tası ve 4 kenar göbek freze kanalı olmalı');

  const trimmedPlates = CAM.optimizePlates(shakerParts.slice(0, 6), 2100, 2800, 3.2, { trimMm: 10 });
  assert.equal(trimmedPlates[0].trimMm, 10);
  const gSteps = CNC.buildGuillotineSteps(trimmedPlates[0]);
  assert.ok(gSteps[0].includes('Trim = 10 mm'));
  const xxlCode = CNC.exportSCMXXL(shakerDoorPart);
  assert.ok(xxlCode.includes('H DX=') && xxlCode.includes('XB X=') && xxlCode.includes('XG0 X='));
  const verifiedHomag = CNC.verifyMachineProfile(shakerDoorPart, 'homag_mpr');
  assert.equal(verifiedHomag.machineReady, true);

  // Madde 7: Türkiye Gerçek Üretici Kartelası (Kastamonu, Yıldız, AGT 1220×2800, Çamsan 1830×3660, Çimstone 3050, Belenco 3200)
  const M = ctx.ADekoMaterials;
  assert.ok(M.BODY_MATERIALS.some((x) => x.sku === 'KE-D109' && x.plateW === 2100));
  assert.ok(M.BODY_MATERIALS.some((x) => x.brand === 'Çamsan' && x.plateH === 3660));
  assert.ok(M.DOOR_COLORS.some((x) => x.sku === 'AGT-3025' && x.plateW === 1220));
  assert.ok(M.COUNTERTOP_MATERIALS.some((x) => x.brand === 'Belenco' && x.maxSlabLengthMm === 3200));
  console.log('PASS: 100/100 ADeko 22 + adekoCAM 7 Endüstriyel Maddenin Tamamı Matematiksel Olarak Doğrulandı!');

  // 16. Kapı açılım çakışma & ıslak hacim IP44 priz ergonomi denetimi
  store.mutate((p) => {
    p.openings = [{ id: 'op_door_test', wallId: p.walls[0].id, type: 'door', offsetMm: 1050, widthMm: 900, swingIn: true }];
    p.mepPoints.push({ id: 'mep_sock_wet', wallId: p.walls[0].id, type: 'socket', offsetMm: 2200, zMm: 1100 });
  });
  const showerMod = store.addModuleFromCatalog('shower_90', 2250, 200);
  showerMod.wallId = store.project.walls[0].id;
  showerMod.x = 2250; showerMod.y = 200; showerMod.category = 'bath';
  store.mutate(() => {});
  const ergoRes = S.auditArchitecturalErgonomics(store.project);
  const doorCheck = ergoRes.checks.find((c) => c.id === 'door_swing_clearance');
  const wetCheck = ergoRes.checks.find((c) => c.id === 'wet_zone_ip44');
  assert.ok(doorCheck && doorCheck.ok === false, 'Kapı açılımı ile çakışan dolap uyarısı verilmeli');
  assert.ok(wetCheck && wetCheck.ok === false, 'Duş alanına <60 cm priz için IP44 uyarısı verilmeli');
  console.log('PASS: Kapı açılım mesafesi & ıslak hacim IP44 priz denetimi doğrulandı');

  // 17. DXF $INSUNITS & INSERT blok genişletme
  try {
    const dp = require('dxf-parser');
    ctx.DxfParser = dp.default || dp;
  } catch (_) {
    ctx.DxfParser = class MockDxfParser {
      parseSync() {
        return {
          header: { $INSUNITS: 5 },
          blocks: { WALL_SEG: { entities: [{ type: 'LINE', layer: 'DUVAR', vertices: [{ x: 0, y: 0 }, { x: 400, y: 0 }] }] } },
          entities: [{ type: 'INSERT', name: 'WALL_SEG', position: { x: 0, y: 0 }, xScale: 1, yScale: 1, rotation: 0 }]
        };
      }
    };
  }
  const dxfSample = [
    '0', 'SECTION', '2', 'HEADER',
    '9', '$INSUNITS', '70', '5',
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'BLOCKS',
    '0', 'BLOCK', '2', 'WALL_SEG', '10', '0', '20', '0', '30', '0',
    '0', 'LINE', '8', 'DUVAR', '10', '0', '20', '0', '11', '400', '21', '0',
    '0', 'ENDBLK',
    '0', 'ENDSEC',
    '0', 'SECTION', '2', 'ENTITIES',
    '0', 'INSERT', '2', 'WALL_SEG', '10', '0', '20', '0', '41', '1', '42', '1', '50', '0',
    '0', 'ENDSEC',
    '0', 'EOF'
  ].join('\n');
  const dxfRes = CAM.importDXF(dxfSample);
  assert.equal(dxfRes.scale, 10, '$INSUNITS=5 (cm) için ölçek 10 olmalı');
  assert.equal(dxfRes.walls.length, 1, 'INSERT bloğu içindeki 400 cm duvar 4000 mm duvar olarak içe aktarılmalı');
  assert.equal(dxfRes.walls[0].x2 - dxfRes.walls[0].x1, 4000);
  console.log('PASS: DXF $INSUNITS ve INSERT blok genişletme doğrulandı');

  // 18. Duvar ofset yerleştirme (90 cm = 900 mm) & Kalan boşluğu kör kapama (filler) ile kapatma
  const gapStore = new ctx.ADekoStore();
  gapStore.loadProjectObject({
    meta: { title: 'Gap Filler Test' },
    walls: [
      { id: 'w1', name: 'D1', x1: 0, y1: 0, x2: 4000, y2: 0, thickness: 150, height: 2700 },
      { id: 'w2', name: 'D2', x1: 4000, y1: 0, x2: 4000, y2: 3000, thickness: 150, height: 2700 }
    ],
    openings: [], columns: [], modules: [], mepPoints: [], guides: [], solids: [], lights: [],
    globalStyle: { bodyMaterialId: 'mdf_white', doorMaterialId: 'matt_cashmere', doorStyleId: 'flat', handleId: 'bar_black', countertopMaterialId: 'quartz_white' }
  });
  const mA60 = gapStore.addModuleFromCatalog('base_1d_60', 600, 75);
  assert.equal(S.placeModuleAtWallOffset(gapStore, mA60.id, 'w1', 900, false), true);
  assert.equal(mA60.x, 900 + mA60.w / 2, 'Modül duvar başından 900 mm (90 cm) sonrasına yerleşmeli');
  const mRight = gapStore.addModuleFromCatalog('base_1d_60', 3000, 75);
  assert.equal(S.placeModuleAtWallOffset(gapStore, mRight.id, 'w1', 250, true), true); // Sağdan 250 mm boşluk bırak (D2 75mm kalınlık + 175mm net açıklık)

  const gaps = S.findWallGaps(gapStore.project, 'w1', { tier: 'base' });
  const cornerGap = gaps.find((g) => g.endMm >= 3900);
  assert.ok(cornerGap && cornerGap.widthMm === 175, `Sağ köşe net boşluğu 175 mm algılanmalı, bulunan: ${cornerGap?.widthMm}`);

  const fillerMod = S.fillWallGapWithPanel(gapStore, cornerGap);
  assert.ok(fillerMod && fillerMod.isFiller === true && fillerMod.w === 175);
  const fillerCut = CAM.generateCutlist(gapStore.project).filter((pt) => pt.moduleId === fillerMod.id);
  assert.ok(fillerCut.length >= 1 && fillerCut[0].widthMm === 175, 'Kapama parçası kesim listesine 175 mm ön panel olarak geçmeli');

  // 18 mm ince kapama levhası (PNL-18) kesim listesi hatasız üretilmeli
  const slimPanel = gapStore.addModuleFromCatalog('filler_panel', 500, 75);
  assert.ok(slimPanel && slimPanel.isFiller && slimPanel.d === 18);
  const slimCut = CAM.generateCutlist(gapStore.project).filter((pt) => pt.moduleId === slimPanel.id);
  assert.equal(slimCut.length, 1);
  assert.equal(slimCut[0].thickness, 18);
  console.log('PASS: 90cm duvar ofset yerleşimi, köşe boşluğu algılama ve 18mm/175mm kapama parçası doğrulandı');

  // 19. İç cephe duvar çizimi (500 cm net duvar = 492.5 cm kaybı yok), gönyeli köşe birleşimi & İÇ KÖŞE yakalama
  vm.runInContext(fs.readFileSync('src/views/canvas2d.js', 'utf8'), ctx, { filename: 'src/views/canvas2d.js' });
  const c2 = Object.create(ctx.ADekoCanvas2D.prototype);
  c2.cam = { x: 2500, y: 2100, scale: 0.2 };
  c2.store = new ctx.ADekoStore();
  c2.store.loadProjectObject({ meta: {}, walls: [], openings: [], columns: [], modules: [], mepPoints: [], guides: [], dimensions: [] });
  c2.store.ui.snapEnabled = true;

  c2._commitWall(0, 0, 5000, 0);
  c2._commitWall(5000, 0, 5000, 4200);
  c2._commitWall(5000, 4200, 0, 4200);
  c2._commitWall(0, 4200, 0, 0);

  const wallsDraw = c2.store.project.walls;
  const polyD1 = ctx.ADekoGeometry.computeWallPolygon(wallsDraw[0], wallsDraw);
  const polyD2 = ctx.ADekoGeometry.computeWallPolygon(wallsDraw[1], wallsDraw);
  assert.equal(polyD1.inLen, 5000, '5000 mm çizilen duvarın net iç uzunluğu 5000 mm kalmalı (75 mm kayıp olmamalı)');
  assert.equal(polyD2.inLen, 4200, '4200 mm çizilen dik duvarın net iç uzunluğu 4200 mm kalmalı');
  assert.equal(c2.store.rooms.length, 1);
  assert.equal(Math.round(c2.store.rooms[0].netAreaM2 * 100) / 100, 21, '500×420 cm kapalı odanın net alanı tam 21.00 m² olmalı');

  const innerSnap = c2._snapPoint(4992, 8, null);
  assert.equal(innerSnap.x, 5000);
  assert.equal(innerSnap.y, 0);
  assert.equal(c2.activeSnapMarker?.kind, 'corner_inner', 'Ölçüm aracı tam iç köşeyi (5000, 0) İÇ KÖŞE olarak yakalamalı');

  // 20. Ters saat yönü (CCW: Aşağı 4000 -> Sağa 5000) duvar çiziminde de iç köşe kaybı & üst üste binme olmamalı
  const c3 = Object.create(ctx.ADekoCanvas2D.prototype);
  c3.cam = { x: 2500, y: 2000, scale: 0.2 };
  c3.store = new ctx.ADekoStore();
  c3.store.loadProjectObject({ meta: {}, walls: [], openings: [], columns: [], modules: [], mepPoints: [], guides: [], dimensions: [] });
  const rev1 = c3._commitWall(0, 0, 0, 4000, false);
  const rev2 = c3._commitWall(0, 4000, 5000, 4000, rev1);
  assert.equal(rev2, true, 'Ters saat yönü dönüş algılanmalı ve dışa yönlendirilmeli');
  const ccwWalls = c3.store.project.walls;
  const pCcw0 = ctx.ADekoGeometry.computeWallPolygon(ccwWalls[0], ccwWalls);
  const pCcw1 = ctx.ADekoGeometry.computeWallPolygon(ccwWalls[1], ccwWalls);
  assert.equal(pCcw0.inLen, 4000, 'CCW ilk duvar net iç cephesi tam 4000 mm kalmalı');
  assert.equal(pCcw1.inLen, 5000, 'CCW ikinci duvar net iç cephesi tam 5000 mm kalmalı');
  assert.ok(ccwWalls[0].x1 < 0 && ccwWalls[1].y1 > 4000, 'CCW duvarların et kalınlığı odanın dışına taşmalı');
  console.log('PASS: 500cm net iç cephe duvar çizimi, CCW dışa sarım, gönyeli birleşim ve İÇ KÖŞE yakalama doğrulandı');
}
