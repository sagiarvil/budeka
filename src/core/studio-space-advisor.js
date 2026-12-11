/**
 * BUDEKA Spatial AI — Yaşayan Köşe & Ölü Boşluk Değerlendirme Zekâsı
 * Martinez 2D Poligon Farkı + Kiwi (Cassowary) Kısıt Çözücü + Pareto Skorlama
 * Store, 2D Tuval, 3D Sahne, İş Akışı Çubuğu ve Kapama Aracı ile tam senkron çalışır.
 */
(function (global) {
  'use strict';

  const AI_PREF_KEY = 'BUDEKA_AI_ENABLED_V1';
  const OFFICE_PREF_KEY = 'BUDEKA_OFFICE_PREFS_V1';

  function getOfficePrefs() {
    try {
      const raw = global.localStorage.getItem(OFFICE_PREF_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_e) {
      return {};
    }
  }

  function recordOfficePreference(key) {
    if (!key) return;
    try {
      const prefs = getOfficePrefs();
      prefs[key] = (Number(prefs[key]) || 0) + 1;
      global.localStorage.setItem(OFFICE_PREF_KEY, JSON.stringify(prefs));
    } catch (_e) {}
  }

  function getOfficeBoost(key) {
    if (!key) return 0;
    const count = Number(getOfficePrefs()[key]) || 0;
    return Math.min(12, count * 2);
  }

  function resetOfficePrefs() {
    try { global.localStorage.removeItem(OFFICE_PREF_KEY); } catch (_e) {}
  }

  function isAiEnabled() {
    try {
      return global.localStorage.getItem(AI_PREF_KEY) !== '0';
    } catch (_e) {
      return true;
    }
  }

  function setAiEnabled(store, app, enabled) {
    try {
      global.localStorage.setItem(AI_PREF_KEY, enabled ? '1' : '0');
    } catch (_e) {}
    if (store?.ui) store.ui.aiEnabled = !!enabled;
    if (!enabled) {
      if (store?.ui) store.ui.spaceAdvisorReport = null;
      app?.canvas2d?.requestDraw?.();
      store?.emit?.('ui');
    } else {
      const report = analyze(store?.project);
      if (store?.ui) store.ui.spaceAdvisorReport = report;
      app?.canvas2d?.requestDraw?.();
      store?.emit?.('ui');
    }
  }

  function solveCassowaryFlex(neighborW, neighborMinW, gapW, targetModuleW) {
    if (!global.Kiwi || !neighborW || gapW >= targetModuleW) return null;
    const deficit = targetModuleW - gapW;
    if (deficit <= 0 || deficit > 80) return null;
    try {
      const solver = new global.Kiwi.Solver();
      const vAdj = new global.Kiwi.Variable('adjW');
      const vGap = new global.Kiwi.Variable('gapW');
      const total = neighborW + gapW;
      solver.addConstraint(new global.Kiwi.Constraint(new global.Kiwi.Expression(vAdj, vGap), global.Kiwi.Operator.Eq, total, global.Kiwi.Strength.required));
      solver.addConstraint(new global.Kiwi.Constraint(new global.Kiwi.Expression(vAdj), global.Kiwi.Operator.Ge, neighborMinW, global.Kiwi.Strength.required));
      solver.addConstraint(new global.Kiwi.Constraint(new global.Kiwi.Expression(vGap), global.Kiwi.Operator.Eq, targetModuleW, global.Kiwi.Strength.strong));
      solver.addConstraint(new global.Kiwi.Constraint(new global.Kiwi.Expression(vAdj), global.Kiwi.Operator.Eq, neighborW, global.Kiwi.Strength.medium));
      solver.updateVariables();
      const solvedAdj = Math.round(vAdj.value());
      const solvedGap = Math.round(vGap.value());
      if (solvedGap >= targetModuleW && solvedAdj >= neighborMinW && solvedAdj < neighborW) {
        return { newNeighborW: solvedAdj, newGapW: solvedGap, shrinkMm: neighborW - solvedAdj };
      }
    } catch (_e) {
      return null;
    }
    return null;
  }

  function solveCassowaryExpand(neighborW, neighborMaxW, gapW) {
    if (!global.Kiwi || !neighborW || gapW <= 0) return null;
    const maxW = neighborMaxW || 1200;
    if (neighborW >= maxW || gapW > 220) return null;
    try {
      const solver = new global.Kiwi.Solver();
      const vAdj = new global.Kiwi.Variable('adjW');
      const vGap = new global.Kiwi.Variable('gapW');
      const total = neighborW + gapW;
      solver.addConstraint(new global.Kiwi.Constraint(new global.Kiwi.Expression(vAdj, vGap), global.Kiwi.Operator.Eq, total, global.Kiwi.Strength.required));
      solver.addConstraint(new global.Kiwi.Constraint(new global.Kiwi.Expression(vAdj), global.Kiwi.Operator.Le, maxW, global.Kiwi.Strength.required));
      solver.addConstraint(new global.Kiwi.Constraint(new global.Kiwi.Expression(vGap), global.Kiwi.Operator.Eq, 0, global.Kiwi.Strength.strong));
      solver.addConstraint(new global.Kiwi.Constraint(new global.Kiwi.Expression(vAdj), global.Kiwi.Operator.Eq, neighborW, global.Kiwi.Strength.medium));
      solver.updateVariables();
      const solvedAdj = Math.round(vAdj.value());
      if (solvedAdj > neighborW && solvedAdj <= maxW) {
        return { newNeighborW: solvedAdj, expandMm: solvedAdj - neighborW, remainingGapW: Math.max(0, total - solvedAdj) };
      }
    } catch (_e) {
      return null;
    }
    return null;
  }

  function toClosedRing(pts) {
    const ring = pts.map((p) => [p.x, p.y]);
    if (ring.length >= 3) {
      const f = ring[0], l = ring[ring.length - 1];
      if (f[0] !== l[0] || f[1] !== l[1]) ring.push([f[0], f[1]]);
    }
    return ring;
  }

  function computeRoomFreeArea(project) {
    if (!global.Martinez || !global.ADekoGeometry) return null;
    try {
      const rooms = (project.rooms && project.rooms.length)
        ? project.rooms
        : (global.ADekoGeometry.detectRooms ? global.ADekoGeometry.detectRooms(project.walls || []) : []);
      const r0 = rooms && rooms[0];
      const rPoly = r0 && (r0.innerPolygon || r0.polygon || r0.poly || r0.points);
      if (!rPoly || rPoly.length < 3) return null;
      let poly = [[toClosedRing(rPoly)]];
      for (const m of project.modules || []) {
        if (m.isDecor) continue;
        const fp = global.ADekoGeometry.getModuleFootprintPoly(m);
        if (!fp || fp.length < 3) continue;
        const sub = [[toClosedRing(fp)]];
        const next = global.Martinez.diff(poly, sub);
        if (next && next.length) poly = next;
      }
      let areaMm2 = 0;
      for (const multi of poly) {
        const ring = multi[0];
        if (!ring || ring.length < 3) continue;
        let a = 0;
        for (let i = 0; i < ring.length; i++) {
          const [x1, y1] = ring[i];
          const [x2, y2] = ring[(i + 1) % ring.length];
          a += x1 * y2 - x2 * y1;
        }
        areaMm2 += Math.abs(a) / 2;
      }
      return Math.round((areaMm2 / 1e6) * 100) / 100;
    } catch (_e) {
      return null;
    }
  }

  function checkErgonomics(project, wall, gap) {
    if (!wall || !global.ADekoGeometry) return { mepHit: null, tightPassage: false, swingOk: true };
    const wm = global.ADekoGeometry.wallMetrics(wall);
    const halfT = (wall.thickness || 150) / 2;
    const ix1 = wall.x1 + wm.nx * halfT;
    const iy1 = wall.y1 + wm.ny * halfT;

    // 1. MEP / Tesisat çakışma kontrolü
    let mepHit = null;
    for (const pt of project.mepPoints || []) {
      const dist = global.ADekoGeometry.pointToSegmentDist(pt.x, pt.y, wall.x1, wall.y1, wall.x2, wall.y2).dist;
      if (dist > 350) continue;
      const along = (pt.x - ix1) * wm.tx + (pt.y - iy1) * wm.ty;
      if (along >= gap.startMm - 40 && along <= gap.endMm + 40) {
        mepHit = pt.type || 'tesisat';
        break;
      }
    }

    // 2. Karşı modül / kapak açılma & geçiş koridoru (<800 mm) kontrolü
    const midAlong = (gap.startMm + gap.endMm) / 2;
    const frontX = ix1 + wm.tx * midAlong + wm.nx * (gap.dMm + 450);
    const frontY = iy1 + wm.ty * midAlong + wm.ny * (gap.dMm + 450);
    let tightPassage = false;
    for (const other of project.modules || []) {
      if (other.wallId === wall.id || other.isDecor) continue;
      const dFront = Math.hypot(other.x - frontX, other.y - frontY);
      if (dFront < (other.d || 600) / 2 + 350) {
        tightPassage = true;
        break;
      }
    }

    return { mepHit, tightPassage, swingOk: !tightPassage };
  }

  function detectCornerOpportunities(project) {
    const walls = project.walls || [];
    const mods = project.modules || [];
    if (walls.length < 2 || !global.ADekoGeometry) return [];
    const corners = [];
    const seen = new Set();

    const ends = (w) => [{ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }];
    for (let i = 0; i < walls.length; i++) {
      for (let j = i + 1; j < walls.length; j++) {
        const w1 = walls[i], w2 = walls[j];
        for (const p1 of ends(w1)) {
          for (const p2 of ends(w2)) {
            if (Math.hypot(p1.x - p2.x, p1.y - p2.y) > 30) continue;
            const key = `${Math.round(p1.x / 10)}_${Math.round(p1.y / 10)}`;
            if (seen.has(key)) continue;
            const m1 = global.ADekoGeometry.wallMetrics(w1);
            const m2 = global.ADekoGeometry.wallMetrics(w2);
            const dot = Math.abs(m1.tx * m2.tx + m1.ty * m2.ty);
            if (dot > 0.35) continue; // ~70-110 deg L-corner
            seen.add(key);

            const hasCornerMod = mods.some((m) =>
              !m.isDecor &&
              (m.z || 0) < 400 &&
              (m.corner || String(m.id).includes('corner') || String(m.code || '').startsWith('K')) &&
              Math.hypot(m.x - p1.x, m.y - p1.y) < 950
            );
            if (hasCornerMod) continue;

            // Check if there are base modules near this corner on either wall
            const nearBase = mods.some((m) => !m.isDecor && (m.z || 0) < 400 && Math.hypot(m.x - p1.x, m.y - p1.y) < 1200);
            if (!nearBase) continue;

            corners.push({
              id: `corner_${key}`,
              tier: 'base',
              isCorner: true,
              wallId: w1.id,
              wallName: `${w1.name || w1.id} ∩ ${w2.name || w2.id} Köşesi`,
              startMm: 0,
              endMm: 900,
              widthMm: 900,
              cornerPt: { x: p1.x, y: p1.y },
              gap: { wallId: w1.id, wallName: w1.name || w1.id, tier: 'base', startMm: 0, endMm: 900, widthMm: 900, dMm: 580, hMm: 720, zMm: 100 },
              maxGainLiters: 145,
              scenarios: [
                {
                  key: 'lemans',
                  badge: 'Köşe Kurtarma ★',
                  title: '1. LeMans Fasulye Mekanizma (90×90)',
                  desc: 'Ölü L-köşeden dışarı tam açılan 2 katlı döner raf; erişim %100.',
                  gainLiters: 145,
                  estPriceTl: 6800,
                  score: 98,
                  recommended: true,
                  action: { type: 'corner_catalog', catalogId: 'base_corner_l90', cornerPt: { x: p1.x, y: p1.y }, wallId: w1.id, label: 'LeMans L-Köşe (90×90)' }
                },
                {
                  key: 'magic_corner',
                  badge: 'Tam Çekilir',
                  title: '2. Sihirli Köşe / Magic Corner (105)',
                  desc: 'Ön kapakla birlikte arka sepetleri öne çeken raylı sistem.',
                  gainLiters: 135,
                  estPriceTl: 6200,
                  score: 96,
                  action: { type: 'corner_catalog', catalogId: 'base_blind_105', cornerPt: { x: p1.x, y: p1.y }, wallId: w1.id, label: 'Sihirli Köşe (105 cm)' }
                },
                {
                  key: 'diag_corner',
                  badge: '45° Çapraz',
                  title: '3. 45° Çapraz Köşe Dolabı (90×90)',
                  desc: 'Evye veya ocak yerleşimine uygun geniş köşe tezgâhı sağlar.',
                  gainLiters: 130,
                  estPriceTl: 5100,
                  score: 93,
                  action: { type: 'corner_catalog', catalogId: 'base_corner_l90', cornerPt: { x: p1.x, y: p1.y }, wallId: w1.id, label: '45° Çapraz Köşe (90×90)' }
                },
                {
                  key: 'lazy_susan',
                  badge: '360° Döner',
                  title: '4. 360° Döner Sepetli Köşe (Lazy Susan)',
                  desc: 'Tencere ve küçük ev aletleri için 2 katlı 360° döner mekanizma.',
                  gainLiters: 125,
                  estPriceTl: 4600,
                  score: 91,
                  action: { type: 'corner_catalog', catalogId: 'base_corner_l90', cornerPt: { x: p1.x, y: p1.y }, wallId: w1.id, label: '360° Döner Köşe (90×90)' }
                },
                {
                  key: 'space_corner',
                  badge: 'Ergonomi',
                  title: '5. Space Corner Köşe Çekmece Kulesi',
                  desc: 'Eğilmeden tam açılır 3 katlı V-profil köşe çekmeceleri.',
                  gainLiters: 120,
                  estPriceTl: 7400,
                  score: 94,
                  action: { type: 'corner_catalog', catalogId: 'base_corner_l90', cornerPt: { x: p1.x, y: p1.y }, wallId: w1.id, drawers: 3, label: 'Space Corner Çekmece (90×90)' }
                },
                {
                  key: 'blind_drawer',
                  badge: 'Kör Köşe',
                  title: '6. Kör Köşe + Çekmeceli Modül (105)',
                  desc: 'Düz kapak çizgisini bozmadan yan çekmeceli derin köşe çözümü.',
                  gainLiters: 95,
                  estPriceTl: 4400,
                  score: 88,
                  action: { type: 'corner_catalog', catalogId: 'base_blind_105', cornerPt: { x: p1.x, y: p1.y }, wallId: w1.id, drawers: 1, label: 'Kör Köşe + Çekmece (105)' }
                },
                {
                  key: 'appliance_garage',
                  badge: 'Tezgâh Üstü',
                  title: '7. Köşe Kahve & Cihaz Garajı (Z:85)',
                  desc: 'Köşe tezgâh üstünde kahve makinesi/tost gizleyen kepenkli niş.',
                  gainLiters: 85,
                  estPriceTl: 3900,
                  score: 89,
                  action: { type: 'corner_catalog', catalogId: 'wall_corner_60', cornerPt: { x: p1.x, y: p1.y }, wallId: w1.id, zMm: 850, hMm: 600, label: 'Köşe Cihaz Garajı (60×60)' }
                },
                {
                  key: 'corner_open_shelf',
                  badge: 'Mimari',
                  title: '8. Köşe LED Açık Vitrin / Kitaplık',
                  desc: 'Köşeyi hafifleten açık dekoratif raf ve sıcak LED aydınlatma.',
                  gainLiters: 75,
                  estPriceTl: 2800,
                  score: 86,
                  action: { type: 'corner_catalog', catalogId: 'base_corner_l90', cornerPt: { x: p1.x, y: p1.y }, wallId: w1.id, openShelf: true, doors: 0, shelves: 2, label: 'Köşe Açık Vitrin (90×90)' }
                },
                {
                  key: 'corner_mep_shaft',
                  badge: 'Tesisat Dostu',
                  title: '9. Köşe Tesisat / Kolon Servis Şaftı',
                  desc: 'Köşedeki boru ve vanaları gizleyen arkalıksız müdahale kapağı.',
                  gainLiters: 40,
                  estPriceTl: 1650,
                  score: 84,
                  action: { type: 'corner_catalog', catalogId: 'base_blind_105', cornerPt: { x: p1.x, y: p1.y }, wallId: w1.id, label: 'Köşe Tesisat Servis Kabini' }
                },
                {
                  key: 'eco_corner_filler',
                  badge: 'Ekonomik',
                  title: '10. Köşe Kör Kapama + Kulp Payı (5 cm)',
                  desc: 'İki duvar dolabının kulplarının çarpmasını önleyen hemzemin bitiş.',
                  gainLiters: 0,
                  estPriceTl: 420,
                  score: 75,
                  action: { type: 'filler', gap: { wallId: w1.id, wallName: w1.name || w1.id, tier: 'base', startMm: 0, endMm: 100, widthMm: 100, dMm: 580, hMm: 720, zMm: 100 } }
                }
              ]
            });
          }
        }
      }
    }
    return corners;
  }

  function buildScenariosForGap(project, gap) {
    const w = gap.widthMm;
    const d = gap.dMm;
    const h = gap.hMm;
    const wall = (project.walls || []).find((x) => x.id === gap.wallId);
    const ergo = checkErgonomics(project, wall, gap);
    const liters = (ww, dd, hh) => Math.max(0, Math.round((ww * dd * hh) / 1e6));
    const wallMods = (project.modules || []).filter((m) => m.wallId === gap.wallId && !m.isFiller && !m.isDecor);
    let kiwiFlex = null;
    if (gap.tier === 'base' && w >= 140 && w < 200) {
      for (const nm of wallMods) {
        const flex = solveCassowaryFlex(nm.w, nm.minW || 300, w, 200);
        if (flex) {
          kiwiFlex = { neighborId: nm.id, neighborCode: nm.code, ...flex };
          break;
        }
      }
    }

    let kiwiExpand = null;
    if (w >= 25 && w <= 180) {
      const wall = (project.walls || []).find((wl) => wl.id === gap.wallId);
      const G = global.ADekoGeometry;
      if (wall && G && typeof G.wallMetrics === 'function') {
        const wm = G.wallMetrics(wall);
        const halfT = (wall.thickness || 150) / 2;
        const ix1 = wall.x1 + wm.nx * halfT;
        const iy1 = wall.y1 + wm.ny * halfT;
        const tierMods = wallMods.filter((nm) => {
          if (G.getModuleTier && G.getModuleTier(nm) !== gap.tier) return false;
          if (/oven|fridge|hood|sink|hob|dw|wash|app_/i.test(nm.code || '')) return false;
          const along = (nm.x - ix1) * wm.tx + (nm.y - iy1) * wm.ty;
          const nStart = along - (nm.w || 0) / 2;
          const nEnd = along + (nm.w || 0) / 2;
          return Math.abs(nEnd - gap.startMm) <= 30 || Math.abs(gap.endMm - nStart) <= 30;
        });
        for (const nm of tierMods) {
          const exp = solveCassowaryExpand(nm.w, nm.maxW || 1200, w);
          if (exp && exp.expandMm >= 20) {
            kiwiExpand = { neighborId: nm.id, neighborCode: nm.code, ...exp };
            break;
          }
        }
      }
    }

    const cmStr = (w / 10).toFixed(1).replace(/\.0$/, '');
    const bottleW = kiwiFlex ? 200 : Math.min(300, Math.max(150, w));
    const baseCat = gap.tier === 'upper' ? 'wall_1d_45' : (gap.tier === 'tall' ? 'tall_pantry_60' : 'base_1d_45');

    const scenarios = [
      {
        key: 'bottle_pullout',
        badge: kiwiFlex ? 'AI + Kiwi Çözdü ★' : (w >= 150 ? 'Maks. Depolama ★' : 'Dar Raylı'),
        title: kiwiFlex
          ? `1. Raylı Şişelik (20 cm) · ${kiwiFlex.neighborCode} -${(kiwiFlex.shrinkMm / 10).toFixed(1)} cm`
          : `1. Raylı Şişelik / Baharatlık (${(bottleW / 10).toFixed(0)} cm)`,
        desc: kiwiFlex
          ? `Kiwi Cassowary çözücü komşu ${kiwiFlex.neighborCode} dolabını ${(kiwiFlex.shrinkMm / 10).toFixed(1)} cm daraltıp 20 cm raylı şişelik kazandırır.`
          : 'Tam çekilebilir raylı yağlık, sosluk ve baharatlık ile ölü aralığı aktif depolamaya çevirir.',
        gainLiters: liters(bottleW, d, h),
        estPriceTl: 1850,
        score: w >= 150 || kiwiFlex ? 98 : 80,
        recommended: !ergo.mepHit && !ergo.tightPassage && (w >= 150 || !!kiwiFlex),
        action: { type: 'catalog', catalogId: 'base_bottle_20', customW: bottleW, gap, kiwiFlex }
      },
      {
        key: 'tray_divider',
        badge: 'Sıfır Çarpma ★',
        title: `2. Dik Tepsi & Kesme Tahtası Bölmesi (${cmStr} cm)`,
        desc: 'Fırın tepsileri, ızgaralar ve kesme tahtaları için dikey bölmeli kapaklı/açık niş.',
        gainLiters: Math.round(liters(w, d, h) * 0.85),
        estPriceTl: Math.round(890 + w * 2.2),
        score: w < 180 ? 95 : 88,
        recommended: !ergo.mepHit && w < 150 && !kiwiFlex,
        action: { type: 'catalog', catalogId: baseCat, customW: Math.max(80, w), gap, dividers: 2, shelves: 0, doors: w >= 120 ? 1 : 0, label: `Dik Tepsi Bölmesi (${cmStr} cm)` }
      },
      {
        key: 'towel_pullout',
        badge: 'Evye Yanı',
        title: `3. Çekilir Havlu & Deterjan Askılığı (${cmStr} cm)`,
        desc: 'Teleskopik raylı krom askılık ile el havlusu ve temizlik spreylerini gizler.',
        gainLiters: Math.round(liters(w, d, h) * 0.75),
        estPriceTl: 1450,
        score: 90,
        action: { type: 'catalog', catalogId: 'base_bottle_20', customW: Math.max(120, w), gap, label: `Çekilir Havlu Askılığı (${cmStr} cm)` }
      },
      {
        key: 'led_niche',
        badge: 'Mimari LED',
        title: `4. LED Aydınlatmalı Açık Niş / Şaraplık (${cmStr} cm)`,
        desc: 'Kapak çarpma riski sıfırdır; sıcak LED şeritli dekoratif raf veya şarap gözü.',
        gainLiters: Math.round(liters(w, d, h) * 0.7),
        estPriceTl: Math.round(1150 + w * 2.5),
        score: ergo.tightPassage ? 96 : 87,
        recommended: ergo.tightPassage && !ergo.mepHit,
        action: { type: 'shelf_niche', gap, label: `LED Açık Niş / Şaraplık (${cmStr} cm)` }
      },
      {
        key: 'slim_cabinet',
        badge: 'Kapaklı',
        title: `5. Dar Kapaklı & 3 Raflı Dolap (${cmStr} cm)`,
        desc: 'Boşluğu özel ölçülü menteşeli kapak ve ayarlanabilir 3 iç rafla değerlendirir.',
        gainLiters: liters(w, d, h),
        estPriceTl: Math.round(1950 + w * 3),
        score: w >= 250 ? 94 : 78,
        action: { type: 'catalog', catalogId: baseCat, customW: Math.max(180, w), gap, doors: 1, shelves: 3, label: `Dar Kapaklı Dolap (${cmStr} cm)` }
      },
      {
        key: 'drawer_bank',
        badge: 'Ergonomi',
        title: `6. Frenli 3 Çekmeceli Dar Kule (${cmStr} cm)`,
        desc: 'Eğilmeden erişilen tam açılır tandem raylı dar çekmece bloğu.',
        gainLiters: Math.round(liters(w, d, h) * 0.92),
        estPriceTl: Math.round(2850 + w * 3.5),
        score: w >= 300 ? 96 : 74,
        action: { type: 'catalog', catalogId: 'base_3dr_60', customW: Math.max(250, w), gap, drawers: 3, doors: 0, label: `Dar Çekmece Kulesi (${cmStr} cm)` }
      },
      {
        key: 'appliance_niche',
        badge: 'Cihaz Nişi',
        title: `7. Şarap Soğutucu / Kahve / Mikrodalga Nişi`,
        desc: 'Tezgâh altı veya üstü elektrik beslemeli özel cihaz veya kahve istasyonu yuvası.',
        gainLiters: Math.round(liters(w, d, h) * 0.8),
        estPriceTl: 2400,
        score: w >= 300 ? 91 : 70,
        action: { type: 'catalog', catalogId: baseCat, customW: Math.max(300, Math.min(600, w)), gap, openShelf: true, doors: 0, shelves: 1, label: `Cihaz & Kahve Nişi (${cmStr} cm)` }
      },
      {
        key: 'waste_pullout',
        badge: 'Hijyen',
        title: `8. Ayrıştırılmış Atık & Geri Dönüşüm Ünitesi`,
        desc: 'Raylı çift kovalı çöp + temizlik tableti organizatörü.',
        gainLiters: Math.round(liters(w, d, h) * 0.88),
        estPriceTl: 2350,
        score: w >= 280 ? 92 : 72,
        action: { type: 'catalog', catalogId: 'base_1d_45', customW: Math.max(250, w), gap, doors: 1, shelves: 0, label: `Atık & Geri Dönüşüm (${cmStr} cm)` }
      },
      {
        key: 'mep_service',
        badge: ergo.mepHit ? 'Tesisat Dostu ★' : 'Servis Erişim',
        title: `9. Tesisat & Vana Müdahale Kabini (Arkalıksız)`,
        desc: (ergo.mepHit ? `Bölgede ${ergo.mepHit} tespit edildi; ` : '') + 'Vana, priz ve borulara kolay erişim sağlayan sökülebilir servis kabini.',
        gainLiters: Math.round(liters(w, d, h) * 0.5),
        estPriceTl: 1250,
        score: ergo.mepHit ? 99 : 81,
        recommended: !!ergo.mepHit,
        action: { type: 'shelf_niche', gap, label: `Tesisat Servis Kabini (${cmStr} cm)` }
      },
      {
        key: 'eco',
        badge: kiwiExpand ? 'Sıfır Kör Kapama ★' : 'Ekonomik',
        title: kiwiExpand
          ? `10. Sıfır Kör Kapama · ${kiwiExpand.neighborCode} +${(kiwiExpand.expandMm / 10).toFixed(1)} cm Esnet`
          : `10. Hemzemin Kör Kapama / Gölge Derzli Bitiş (${cmStr} cm)`,
        desc: kiwiExpand
          ? `Kiwi.js kısıt çözücü komşu ${kiwiExpand.neighborCode} dolabını ${(kiwiExpand.expandMm / 10).toFixed(1)} cm genişleterek kör kapamasız sıfır boşluk sağlar.`
          : 'Mevcut dolaplara dokunmadan baza ve tezgâhla sıfır toleranslı bitiş parçası.',
        gainLiters: kiwiExpand ? liters(kiwiExpand.expandMm, d, h) : 0,
        estPriceTl: kiwiExpand ? Math.round(kiwiExpand.expandMm * 2.5) : Math.round(180 + (w * h) / 1200),
        score: kiwiExpand && w < 120 ? 99 : (w < 80 ? 97 : 72),
        recommended: !!kiwiExpand && w < 120 && !ergo.mepHit,
        action: kiwiExpand
          ? { type: 'kiwi_expand', neighborId: kiwiExpand.neighborId, expandMm: kiwiExpand.expandMm, gap }
          : { type: 'filler', gap }
      }
    ];

    scenarios.forEach((s) => {
      const boost = getOfficeBoost(s.key);
      if (boost > 0) s.score = Math.min(100, s.score + boost);
    });

    return scenarios;
  }

  function analyze(project) {
    const p = project || {};
    const S = global.BudekaProSuite;
    const walls = p.walls || [];
    const nonDecorMods = (p.modules || []).filter((m) => !m.isDecor);
    const findings = [];

    if (nonDecorMods.length > 0 && S && typeof S.findWallGaps === 'function') {
      for (const w of walls) {
        for (const tier of ['base', 'upper', 'tall']) {
          const gaps = S.findWallGaps(p, w.id, { tier, minWidthMm: 30, maxWidthMm: 750 });
          for (const g of gaps) {
            const scenarios = buildScenariosForGap(p, g);
            const best = scenarios.reduce((a, b) => (b.gainLiters > a.gainLiters ? b : a), scenarios[0]);
            findings.push({
              id: `${g.wallId}_${g.tier}_${g.startMm}`,
              tier: g.tier,
              wallId: g.wallId,
              wallName: g.wallName,
              startMm: g.startMm,
              endMm: g.endMm,
              widthMm: g.widthMm,
              gap: g,
              maxGainLiters: best.gainLiters,
              scenarios
            });
          }
        }
      }
      for (const c of detectCornerOpportunities(p)) findings.push(c);
    }

    const freeAreaM2 = computeRoomFreeArea(p);
    const totalRecoverableLiters = findings.reduce((s, f) => s + (f.maxGainLiters || 0), 0);
    return {
      findings,
      count: findings.length,
      totalRecoverableLiters,
      freeAreaM2
    };
  }

  function wouldCollide(proj, candidate, ignoreIds) {
    const G = global.ADekoGeometry;
    if (!G || !candidate) return false;
    const ca = G.getModuleAABB(candidate);
    const cz0 = candidate.z || 0, cz1 = cz0 + (candidate.h || 720);
    for (const other of proj.modules || []) {
      if (other.id === candidate.id || other.isDecor) continue;
      if (ignoreIds && ignoreIds.has(other.id)) continue;
      if (global.BudekaPlacement) {
        if (global.BudekaPlacement.overlap(candidate, other)) return true;
      } else {
        const oz0 = other.z || 0, oz1 = oz0 + (other.h || 720);
        if (Math.min(cz1, oz1) - Math.max(cz0, oz0) <= 25) continue;
        const oa = G.getModuleAABB(other);
        const ox = Math.min(ca.maxX, oa.maxX) - Math.max(ca.minX, oa.minX);
        const oy = Math.min(ca.maxY, oa.maxY) - Math.max(ca.minY, oa.minY);
        if (ox > 15 && oy > 15) return true;
      }
    }
    return false;
  }

  function trimModuleToFit(proj, m, wm, ix1, iy1, gap, minW) {
    if (!wouldCollide(proj, m)) return true;
    const origW = gap.widthMm;
    const floorW = Math.max(18, minW || 18);
    if (origW <= floorW) return false;
    const tryInterval = (s, e) => {
      const nw = Math.round(e - s);
      if (nw < floorW) return false;
      const c = (s + e) / 2;
      m.w = nw;
      m.x = Math.round(ix1 + wm.tx * c);
      m.y = Math.round(iy1 + wm.ty * c);
      return !wouldCollide(proj, m);
    };
    const maxTrim = Math.min(140, Math.floor(origW - floorW));
    for (let t = 2; t <= maxTrim; t += (t < 20 ? 2 : 6)) {
      if (tryInterval(gap.startMm + t, gap.endMm)) return true;
      if (tryInterval(gap.startMm, gap.endMm - t)) return true;
      if (tryInterval(gap.startMm + t / 2, gap.endMm - t / 2)) return true;
    }
    return false;
  }

  function applyScenarioIntoProject(proj, finding, scenarioKey) {
    if (!proj || !finding) return null;
    const sc = (finding.scenarios || []).find((x) => x.key === scenarioKey);
    if (!sc) return null;
    const act = sc.action;
    const G = global.ADekoGeometry;
    const W = global.ADekoWizards;
    if (!G || !W) return null;

    if (act.type === 'kiwi_expand') {
      const gap = act.gap;
      const wall = (proj.walls || []).find((w) => w.id === gap.wallId);
      const nm = (proj.modules || []).find((x) => x.id === act.neighborId);
      if (!wall || !nm) return null;
      const wm = G.wallMetrics(wall);
      const halfT = (wall.thickness || 150) / 2;
      const ix1 = wall.x1 + wm.nx * halfT;
      const iy1 = wall.y1 + wm.ny * halfT;
      const oldW = nm.w;
      const oldX = nm.x;
      const oldY = nm.y;
      const along = (oldX - ix1) * wm.tx + (oldY - iy1) * wm.ty;
      const gapCenter = (gap.startMm + gap.endMm) / 2;
      const dir = gapCenter > along ? 1 : -1;
      for (let exp = act.expandMm; exp >= 15; exp -= 5) {
        nm.w = oldW + exp;
        nm.x = Math.round(oldX + wm.tx * (exp / 2) * dir);
        nm.y = Math.round(oldY + wm.ty * (exp / 2) * dir);
        if (!wouldCollide(proj, nm, [nm.id])) {
          return { mod: nm, sc };
        }
      }
      nm.w = oldW; nm.x = oldX; nm.y = oldY;
      return null;
    }

    if (act.type === 'filler' || act.type === 'shelf_niche') {
      const gap = act.gap;
      const wall = (proj.walls || []).find((w) => w.id === gap.wallId);
      if (!wall) return null;
      const wm = G.wallMetrics(wall);
      const halfT = (wall.thickness || 150) / 2;
      const ix1 = wall.x1 + wm.nx * halfT;
      const iy1 = wall.y1 + wm.ny * halfT;
      const center = (gap.startMm + gap.endMm) / 2;
      const catId = gap.tier === 'upper' ? 'filler_wall' : (gap.tier === 'tall' ? 'filler_tall' : 'filler_base');
      const m = W.createModuleFromCatalog(catId, { x: Math.round(ix1 + wm.tx * center), y: Math.round(iy1 + wm.ty * center) });
      if (!m) return null;
      m.w = Math.max(18, Math.round(gap.widthMm));
      m.d = gap.dMm;
      m.h = gap.hMm;
      m.z = gap.zMm;
      m.wallId = wall.id;
      m.rotDeg = wm.angleDeg;
      if (act.type === 'shelf_niche') {
        m.name = act.label || sc.title;
        m.openShelf = true;
      }
      if (!trimModuleToFit(proj, m, wm, ix1, iy1, gap, act.type === 'shelf_niche' ? 60 : 18)) return null;
      proj.modules.push(m);
      return { mod: m, sc };
    }

    if (act.type === 'corner_catalog') {
      const m = W.createModuleFromCatalog(act.catalogId, { x: act.cornerPt.x, y: act.cornerPt.y });
      if (!m) return null;
      if (act.label) m.name = act.label;
      if (act.zMm !== undefined) m.z = act.zMm;
      if (act.hMm !== undefined) m.h = act.hMm;
      if (act.drawers !== undefined) m.drawerCount = act.drawers;
      if (act.doors !== undefined) m.doorCount = act.doors;
      if (act.shelves !== undefined) m.shelfCount = act.shelves;
      if (act.openShelf !== undefined) m.openShelf = act.openShelf;
      G.snapModule(m, proj, { wallThreshold: 400, moduleThreshold: 150 });
      if (wouldCollide(proj, m)) return null;
      proj.modules.push(m);
      return { mod: m, sc };
    }

    if (act.type === 'catalog') {
      const wall = (proj.walls || []).find((w) => w.id === act.gap.wallId);
      if (!wall) return null;
      const wm = G.wallMetrics(wall);
      const halfT = (wall.thickness || 150) / 2;
      const ix1 = wall.x1 + wm.nx * halfT;
      const iy1 = wall.y1 + wm.ny * halfT;
      const centerAlong = (act.gap.startMm + act.gap.endMm) / 2;
      const m = W.createModuleFromCatalog(act.catalogId, {
        x: Math.round(ix1 + wm.tx * centerAlong),
        y: Math.round(iy1 + wm.ty * centerAlong)
      });
      if (!m) return null;
      m.w = Math.min(act.customW, act.kiwiFlex ? act.customW : act.gap.widthMm);
      m.z = act.gap.zMm;
      m.h = act.gap.hMm;
      m.d = act.gap.dMm;
      if (act.label) m.name = act.label;
      if (act.dividers !== undefined) m.dividerCount = act.dividers;
      if (act.shelves !== undefined) m.shelfCount = act.shelves;
      if (act.doors !== undefined) m.doorCount = act.doors;
      if (act.drawers !== undefined) m.drawerCount = act.drawers;
      if (act.openShelf !== undefined) m.openShelf = act.openShelf;
      m.wallId = wall.id;
      m.rotDeg = wm.angleDeg;

      if (act.kiwiFlex) {
        const nm = (proj.modules || []).find((x) => x.id === act.kiwiFlex.neighborId);
        if (nm) {
          const oldW = nm.w;
          const oldX = nm.x;
          const oldY = nm.y;
          nm.w = act.kiwiFlex.newNeighborW;
          const along = (nm.x - ix1) * wm.tx + (nm.y - iy1) * wm.ty;
          const shift = (oldW - nm.w) / 2;
          const dir = centerAlong > along ? -1 : 1;
          nm.x = Math.round(nm.x + wm.tx * shift * dir);
          nm.y = Math.round(nm.y + wm.ty * shift * dir);
          G.snapModule(m, proj, { wallThreshold: 360, moduleThreshold: 150 });
          if (wouldCollide(proj, m)) {
            nm.w = oldW; nm.x = oldX; nm.y = oldY;
            return null;
          }
          proj.modules.push(m);
          return { mod: m, sc };
        }
      }

      if (!trimModuleToFit(proj, m, wm, ix1, iy1, act.gap, Math.min(m.w, 120))) return null;
      proj.modules.push(m);
      return { mod: m, sc };
    }
    return null;
  }

  function applyScenario(store, app, finding, scenarioKey) {
    if (!store || !finding) return false;
    let applied = null;
    store.mutate((proj) => {
      applied = applyScenarioIntoProject(proj, finding, scenarioKey);
    }, { reason: 'space_advisor_apply' });
    if (applied) {
      recordOfficePreference(scenarioKey);
      store.select?.('module', applied.mod.id);
      app?.toast?.(`${finding.wallName}: ${applied.sc.title} uygulandı`);
      return true;
    }
    app?.toast?.('Bu seçenek komşu dolapla çakışacağı için uygulanmadı — başka bir alternatif seçin.');
    return false;
  }

  function openAdvisorDialog(app, store) {
    let dlg = document.getElementById('budeka-space-advisor-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'budeka-space-advisor-dialog';
      dlg.className = 'studio-help studio-pro-wide-dialog';
      document.body.appendChild(dlg);
    }

    let selectedIdx = 0;
    let showAll10 = false;
    let showGuide = true;

    function render() {
      const enabled = isAiEnabled();
      const report = enabled ? analyze(store.project) : { findings: [], count: 0, totalRecoverableLiters: 0, freeAreaM2: null };
      if (selectedIdx >= report.findings.length) selectedIdx = 0;
      dlg.replaceChildren();

      const head = document.createElement('div');
      head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px;';
      const title = document.createElement('h2');
      title.style.cssText = 'margin:0;color:#0f172a;font-size:16px;';
      title.textContent = 'Mekân Zekâsı — Boşluk & Köşe Yardımcınız';

      const headBtns = document.createElement('div');
      headBtns.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';

      const toggleAiBtn = document.createElement('button');
      toggleAiBtn.type = 'button';
      toggleAiBtn.className = 'studio-btn';
      toggleAiBtn.style.cssText = enabled
        ? 'background:#dcfce7;border-color:#16a34a;color:#14532d;font-weight:700;'
        : 'background:#fee2e2;border-color:#dc2626;color:#7f1d1d;font-weight:700;';
      toggleAiBtn.textContent = enabled ? 'Zekâ: AÇIK (Kapat)' : 'Zekâ: KAPALI (Aç)';
      toggleAiBtn.onclick = () => {
        setAiEnabled(store, app, !enabled);
        render();
      };

      const guideBtn = document.createElement('button');
      guideBtn.type = 'button';
      guideBtn.className = 'studio-btn';
      guideBtn.textContent = showGuide ? 'Kılavuzu Gizle' : '? Nasıl Kullanılır?';
      guideBtn.onclick = () => { showGuide = !showGuide; render(); };

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'studio-btn';
      closeBtn.textContent = 'Kapat';
      closeBtn.onclick = () => dlg.close();
      headBtns.append(toggleAiBtn, guideBtn, closeBtn);
      head.append(title, headBtns);
      dlg.appendChild(head);

      if (showGuide) {
        const guideBox = document.createElement('div');
        guideBox.style.cssText = 'background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:10px 12px;margin-bottom:10px;font-size:12px;color:#1e3a8a;line-height:1.5;';
        guideBox.innerHTML = [
          '<strong>3 Basit Adımda Nasıl Kullanılır?</strong>',
          '<div>1. Yukarıdan bir boşluk seçin (ör. <em>Arka Duvar</em> veya <em>Köşe</em>).</div>',
          '<div>2. Sizin için seçtiğimiz <strong>En İyi 3 Öneriden</strong> birine tıklayın — ya da hepsini tek seferde çözmek için <strong>"Hepsini Otomatik Çöz"</strong>e basın.</div>',
          '<div>3. Beğenmezseniz üstten <strong>Geri Al (Ctrl+Z)</strong> yapabilirsiniz. İstemiyorsanız sağ üstten <strong>Zekâyı Kapat</strong>abilirsiniz.</div>'
        ].join('');
        dlg.appendChild(guideBox);
      }

      if (!enabled) {
        const offBox = document.createElement('div');
        offBox.className = 'pro-callout-card';
        offBox.textContent = 'Mekân Zekâsı şu an kapalı. İsterseniz yukarıdaki "Zekâ: KAPALI (Aç)" butonuna basarak istediğiniz zaman tekrar açabilirsiniz.';
        dlg.appendChild(offBox);
        return;
      }

      const summary = document.createElement('div');
      summary.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:10px;';
      const metrics = [
        ['Bulunan Boşluk / Köşe', `${report.count} adet`],
        ['Kazanılacak Depolama', `+${report.totalRecoverableLiters} Litre`],
        ['Boş Zemin Alanı', report.freeAreaM2 != null ? `${report.freeAreaM2} m²` : '—']
      ];
      for (const [lbl, val] of metrics) {
        const card = document.createElement('div');
        card.style.cssText = 'background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:7px 10px;';
        card.innerHTML = `<div style="font-size:11px;color:#475569;font-weight:700;">${lbl}</div><div style="font-size:15px;color:#0f172a;font-weight:800;margin-top:2px;">${val}</div>`;
        summary.appendChild(card);
      }
      dlg.appendChild(summary);

      if (!report.findings.length) {
        const empty = document.createElement('div');
        empty.className = 'pro-callout-card';
        empty.textContent = 'Tebrikler! Odada boş kalmış bir alan veya köşe görünmüyor.';
        dlg.appendChild(empty);
        return;
      }

      // Tek Tıkla Hepsini Çöz + Boşluk Seçici Hapları (70 kart yığını yerine tek odak!)
      const topActions = document.createElement('div');
      topActions.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;';
      const solveAllBtn = document.createElement('button');
      solveAllBtn.type = 'button';
      solveAllBtn.className = 'studio-primary';
      solveAllBtn.textContent = 'Hepsini Tek Tıkla En İyi Seçimle Çöz';
      solveAllBtn.onclick = () => {
        let solved = 0;
        store.mutate((proj) => {
          const snapshot = analyze(proj).findings;
          for (const f of snapshot) {
            const ordered = [...f.scenarios].sort((a, b) => (b.recommended ? 1 : 0) - (a.recommended ? 1 : 0) || b.score - a.score);
            for (const cand of ordered) {
              if (applyScenarioIntoProject(proj, f, cand.key)) {
                solved++;
                break;
              }
            }
          }
        }, { reason: 'space_advisor_solve_all' });
        app?.toast?.(solved ? `${solved} boşluk/köşe çakışmasız çözüldü (Geri Al: Ctrl+Z)` : 'Uygulanacak yeni çözüm bulunamadı');
        render();
      };
      topActions.appendChild(solveAllBtn);
      dlg.appendChild(topActions);

      const tabs = document.createElement('div');
      tabs.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;';
      report.findings.forEach((f, idx) => {
        const tb = document.createElement('button');
        tb.type = 'button';
        tb.className = idx === selectedIdx ? 'studio-primary' : 'studio-btn';
        tb.style.cssText = 'font-size:11.5px;padding:5px 10px;';
        tb.textContent = f.isCorner
          ? `${idx + 1}. Köşe`
          : `${idx + 1}. ${f.wallName} (${(f.widthMm / 10).toFixed(0)} cm)`;
        tb.onclick = () => { selectedIdx = idx; showAll10 = false; render(); };
        tabs.appendChild(tb);
      });
      dlg.appendChild(tabs);

      const f = report.findings[selectedIdx];
      const box = document.createElement('div');
      box.style.cssText = 'border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#ffffff;';
      const fHead = document.createElement('div');
      fHead.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:13px;font-weight:800;color:#0f172a;';
      fHead.textContent = f.isCorner
        ? `${f.wallName} — Ölü Köşe Alanı`
        : `${f.wallName} · ${(f.widthMm / 10).toFixed(1)} cm Boşluk (${f.tier === 'upper' ? 'Üst' : f.tier === 'tall' ? 'Boy' : 'Alt'} Sıra)`;
      box.appendChild(fHead);

      // İlk bakışta en iyi 3 seçenek; isteyen "Diğer 7 Çözümü Gör" ile 10'unu birden açar!
      const sorted = [...f.scenarios].sort((a, b) => (b.recommended ? 1 : 0) - (a.recommended ? 1 : 0) || b.score - a.score);
      const visible = showAll10 ? f.scenarios : sorted.slice(0, 3);

      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(195px,1fr));gap:8px;';
      for (const sc of visible) {
        const card = document.createElement('div');
        card.style.cssText = `border:1.5px solid ${sc.recommended ? '#0284c7' : '#cbd5e1'};background:${sc.recommended ? '#f0f9ff' : '#f8fafc'};border-radius:8px;padding:10px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;`;
        card.innerHTML = `
          <div>
            <span style="display:inline-block;font-size:10px;font-weight:800;padding:2px 6px;border-radius:4px;background:${sc.recommended ? '#0284c7' : '#e2e8f0'};color:${sc.recommended ? '#fff' : '#0f172a'};">${sc.badge}</span>
            <div style="font-size:12.5px;font-weight:800;color:#0f172a;margin-top:5px;">${sc.title}</div>
            <div style="font-size:11.5px;color:#475569;line-height:1.4;margin-top:3px;">${sc.desc}</div>
          </div>
          <div style="font-size:11.5px;font-weight:700;color:#0f172a;">+${sc.gainLiters} Litre · ~${sc.estPriceTl.toLocaleString('tr-TR')} TL</div>
        `;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = sc.recommended ? 'studio-primary' : 'studio-btn';
        btn.style.cssText = 'width:100%;font-size:12px;padding:6px 10px;';
        btn.textContent = 'Uygula';
        btn.onclick = () => {
          if (applyScenario(store, app, f, sc.key)) render();
        };
        card.appendChild(btn);
        grid.appendChild(card);
      }
      box.appendChild(grid);

      if (f.scenarios.length > 3) {
        const moreWrap = document.createElement('div');
        moreWrap.style.cssText = 'margin-top:10px;text-align:center;';
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'studio-btn';
        moreBtn.textContent = showAll10
          ? 'Sade Görünüme Dön (İlk 3 Öneri)'
          : `+ Diğer ${f.scenarios.length - 3} Mimari Çözümü de Göster (Toplam ${f.scenarios.length})`;
        moreBtn.onclick = () => { showAll10 = !showAll10; render(); };
        moreWrap.appendChild(moreBtn);
        box.appendChild(moreWrap);
      }

      dlg.appendChild(box);
    }

    render();
    if (!dlg.open) dlg.showModal();
  }

  function attachLive(store, app, onUpdate) {
    if (!store || store._spaceAdvisorAttached) return;
    store._spaceAdvisorAttached = true;
    if (store.ui) store.ui.aiEnabled = isAiEnabled();
    let timer = null;
    const run = () => {
      const enabled = isAiEnabled();
      if (store.ui) store.ui.aiEnabled = enabled;
      const report = enabled ? analyze(store.project) : null;
      if (store.ui) store.ui.spaceAdvisorReport = report;
      if (typeof onUpdate === 'function') onUpdate(report);
    };
    store.subscribe((_s, reason) => {
      const r = String(reason || '');
      if (r === 'selection' || r === 'ui' || r.startsWith('drag_')) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(run, 220);
    });
    run();
  }

  global.BudekaSpaceAdvisor = {
    analyze,
    applyScenario,
    openAdvisorDialog,
    attachLive,
    solveCassowaryFlex,
    solveCassowaryExpand,
    isAiEnabled,
    setAiEnabled,
    getOfficePrefs,
    resetOfficePrefs
  };
})(window);
