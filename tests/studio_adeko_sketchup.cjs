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
