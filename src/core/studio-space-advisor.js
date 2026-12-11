/**
 * BUDEKA Spatial AI — Yaşayan Köşe & Ölü Boşluk Değerlendirme Zekâsı
 * Martinez 2D Poligon Farkı + Kiwi (Cassowary) Kısıt Çözücü + Pareto Skorlama
 * Store, 2D Tuval, 3D Sahne, İş Akışı Çubuğu ve Kapama Aracı ile tam senkron çalışır.
 */
(function (global) {
  'use strict';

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
                  key: 'storage',
                  badge: 'Köşe Kurtarma ★',
                  title: 'LeMans / L-Köşe Dolabı (90×90 cm)',
                  desc: 'Ölü L-köşe hacmini döner mekanizma ile tamamen erişilebilir hale getirir.',
                  gainLiters: 145,
                  estPriceTl: 6500,
                  score: 97,
                  recommended: true,
                  action: { type: 'corner_catalog', catalogId: 'base_corner_l90', cornerPt: { x: p1.x, y: p1.y }, wallId: w1.id }
                },
                {
                  key: 'aesthetic',
                  badge: 'Kör Köşe',
                  title: 'Kör Köşe + Çekmece (105 cm)',
                  desc: 'Düz kapak düzenini bozmadan köşe derinliğini değerlendirir.',
                  gainLiters: 95,
                  estPriceTl: 4400,
                  score: 88,
                  action: { type: 'corner_catalog', catalogId: 'base_blind_105', cornerPt: { x: p1.x, y: p1.y }, wallId: w1.id }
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
    const scenarios = [];

    // 1. Ekonomik Kapama
    scenarios.push({
      key: 'eco',
      badge: 'Ekonomik',
      title: `${(w / 10).toFixed(1)} cm Kör Kapama`,
      desc: 'Mevcut dolaplara dokunmadan tam ölçülü bitiş parçası yerleştirir.',
      gainLiters: 0,
      estPriceTl: Math.round(180 + (w * h) / 1200),
      score: w < 140 ? 96 : 72,
      action: { type: 'filler', gap }
    });

    // 2. Maksimum Depolama (AI + Cassowary)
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

    if (gap.tier === 'base' && (w >= 200 || kiwiFlex)) {
      const targetW = kiwiFlex ? 200 : Math.min(300, w);
      scenarios.push({
        key: 'storage',
        badge: kiwiFlex ? 'AI + Kiwi Çözdü ★' : 'Maks. Depolama ★',
        title: kiwiFlex
          ? `Raylı Şişelik (20 cm) · ${kiwiFlex.neighborCode} -${(kiwiFlex.shrinkMm / 10).toFixed(1)} cm`
          : `Raylı Şişelik / Baharatlık (${(targetW / 10).toFixed(0)} cm)`,
        desc: (kiwiFlex
          ? `Cassowary kısıt çözücü komşu ${kiwiFlex.neighborCode} modülünü ${(kiwiFlex.shrinkMm / 10).toFixed(1)} cm daraltıp 20 cm raylı şişelik kazandırır.`
          : 'Kör kapama yerine tam çekilebilir raylı şişelik/yağlık ile ölü alanı aktif depolamaya çevirir.') + (ergo.tightPassage ? ' (Not: Karşı geçiş dar)' : ''),
        gainLiters: liters(targetW, d, h),
        estPriceTl: 1850,
        score: ergo.tightPassage ? 84 : 98,
        recommended: !ergo.mepHit && !ergo.tightPassage,
        action: { type: 'catalog', catalogId: 'base_bottle_20', customW: targetW, gap, kiwiFlex }
      });
    } else if (w >= 300 && w < 450) {
      const catId = gap.tier === 'upper' ? 'wall_open_30' : 'base_1d_45';
      scenarios.push({
        key: 'storage',
        badge: 'Maks. Depolama ★',
        title: `${gap.tier === 'upper' ? 'Açık Raf / Baharatlık' : 'Dar Kapaklı Dolap'} (${(w / 10).toFixed(0)} cm)`,
        desc: 'Boşluğu özel ölçülü kullanılabilir kapaklı/raflı modül ile değerlendirir.' + (ergo.mepHit ? ` (Tesisat: ${ergo.mepHit} uyarısı)` : ''),
        gainLiters: liters(w, d, h),
        estPriceTl: 2650,
        score: ergo.mepHit ? 78 : 94,
        recommended: !ergo.mepHit && !ergo.tightPassage,
        action: { type: 'catalog', catalogId: catId, customW: w, gap }
      });
    } else if (w >= 450) {
      const catId = gap.tier === 'upper' ? 'wall_1d_45' : (gap.tier === 'tall' ? 'tall_pantry_60' : 'base_1d_45');
      scenarios.push({
        key: 'storage',
        badge: 'Maks. Depolama ★',
        title: `Tam Modül Yerleştir (${(Math.min(600, w) / 10).toFixed(0)} cm)`,
        desc: 'Standart modül sığacak kadar geniş alan mevcut; doğrudan tam dolap ekler.',
        gainLiters: liters(Math.min(600, w), d, h),
        estPriceTl: 4100,
        score: ergo.mepHit ? 80 : 97,
        recommended: !ergo.mepHit && !ergo.tightPassage,
        action: { type: 'catalog', catalogId: catId, customW: Math.min(600, w), gap }
      });
    }

    // 3. Mimari / Dik Tepsi veya Açık Niş (MEP veya dar geçişte otomatik öne çıkar)
    const preferOpen = !!ergo.mepHit || ergo.tightPassage || scenarios.length === 1;
    scenarios.push({
      key: 'aesthetic',
      badge: ergo.mepHit ? 'Tesisat Dostu ★' : (ergo.tightPassage ? 'Dar Geçiş Uygun ★' : 'Mimari'),
      title: w < 180 ? `Dik Tepsi / Havlu Nişi (${(w / 10).toFixed(1)} cm)` : `Açık Dekoratif Raf (${(w / 10).toFixed(1)} cm)`,
      desc: (ergo.mepHit ? `Bu bölgede ${ergo.mepHit} tesisatı var; ` : '') + 'Kapak çarpma riski sıfırdır; fırın tepsisi, kesme tahtası veya dekoratif niş olarak kullanılır.',
      gainLiters: Math.round(liters(w, d, h) * 0.7),
      estPriceTl: Math.round(750 + w * 2),
      score: preferOpen ? 95 : 85,
      recommended: preferOpen,
      action: { type: 'shelf_niche', gap }
    });

    return scenarios;
  }

  function analyze(project) {
    const p = project || {};
    const S = global.BudekaProSuite;
    const walls = p.walls || [];
    const findings = [];

    if (S && typeof S.findWallGaps === 'function') {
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
    }

    for (const c of detectCornerOpportunities(p)) findings.push(c);

    const freeAreaM2 = computeRoomFreeArea(p);
    const totalRecoverableLiters = findings.reduce((s, f) => s + (f.maxGainLiters || 0), 0);
    return {
      findings,
      count: findings.length,
      totalRecoverableLiters,
      freeAreaM2
    };
  }

  function applyScenario(store, app, finding, scenarioKey) {
    if (!store || !finding) return false;
    const sc = (finding.scenarios || []).find((x) => x.key === scenarioKey);
    if (!sc) return false;
    const act = sc.action;
    const S = global.BudekaProSuite;

    if (act.type === 'filler' && S?.fillWallGapWithPanel) {
      const placed = S.fillWallGapWithPanel(store, act.gap);
      if (placed) {
        app?.toast?.(`${finding.wallName}: ${sc.title} yerleştirildi`);
        return true;
      }
      return false;
    }

    if (act.type === 'shelf_niche' && S?.fillWallGapWithPanel) {
      const placed = S.fillWallGapWithPanel(store, act.gap);
      if (placed) {
        store.mutate((proj) => {
          const m = (proj.modules || []).find((x) => x.id === placed.id);
          if (m) {
            m.name = sc.title;
            m.openShelf = true;
          }
        });
        app?.toast?.(`${finding.wallName}: ${sc.title} eklendi`);
        return true;
      }
      return false;
    }

    if (act.type === 'corner_catalog') {
      const placed = store.addModuleFromCatalog(act.catalogId, act.cornerPt.x, act.cornerPt.y);
      if (placed) {
        store.mutate((proj) => {
          const m = (proj.modules || []).find((x) => x.id === placed.id);
          if (m) global.ADekoGeometry?.snapModule?.(m, proj, { wallThreshold: 400, moduleThreshold: 150 });
        });
        app?.toast?.(`${sc.title} köşe noktasına yerleştirildi!`);
        return true;
      }
      return false;
    }

    if (act.type === 'catalog') {
      const wall = (store.project.walls || []).find((w) => w.id === act.gap.wallId);
      if (!wall || !global.ADekoGeometry) return false;
      const wm = global.ADekoGeometry.wallMetrics(wall);
      const halfT = (wall.thickness || 150) / 2;
      const ix1 = wall.x1 + wm.nx * halfT;
      const iy1 = wall.y1 + wm.ny * halfT;

      if (act.kiwiFlex) {
        store.mutate((proj) => {
          const nm = (proj.modules || []).find((x) => x.id === act.kiwiFlex.neighborId);
          if (nm) {
            const oldW = nm.w;
            nm.w = act.kiwiFlex.newNeighborW;
            const along = (nm.x - ix1) * wm.tx + (nm.y - iy1) * wm.ty;
            const shift = (oldW - nm.w) / 2;
            const gapCenter = (act.gap.startMm + act.gap.endMm) / 2;
            const dir = gapCenter > along ? -1 : 1;
            nm.x = Math.round(nm.x + wm.tx * shift * dir);
            nm.y = Math.round(nm.y + wm.ty * shift * dir);
          }
        });
      }

      const centerAlong = (act.gap.startMm + act.gap.endMm) / 2;
      const px = ix1 + wm.tx * centerAlong;
      const py = iy1 + wm.ty * centerAlong;
      const placed = store.addModuleFromCatalog(act.catalogId, px, py);
      if (placed) {
        store.mutate((proj) => {
          const m = (proj.modules || []).find((x) => x.id === placed.id);
          if (m) {
            m.w = act.customW;
            m.z = act.gap.zMm;
            m.h = act.gap.hMm;
            m.d = act.gap.dMm;
            m.wallId = wall.id;
            m.rotDeg = wm.angleDeg;
            global.ADekoGeometry.snapModule(m, proj, { wallThreshold: 360, moduleThreshold: 150 });
          }
        });
        app?.toast?.(`${sc.title} (${sc.gainLiters} L kazanım) uygulandı!`);
        return true;
      }
    }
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

    function render() {
      const report = analyze(store.project);
      dlg.replaceChildren();

      const head = document.createElement('div');
      head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:10px;';
      const title = document.createElement('h2');
      title.style.cssText = 'margin:0;color:#0f172a;font-size:17px;';
      title.textContent = 'Mekân Zekâsı — Köşe & Ölü Boşluk Değerlendirme';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'studio-btn';
      closeBtn.textContent = 'Kapat';
      closeBtn.onclick = () => dlg.close();
      head.append(title, closeBtn);

      const summary = document.createElement('div');
      summary.style.cssText = 'display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-bottom:12px;';
      const metrics = [
        ['Tespit Edilen Fırsat', `${report.count} adet`],
        ['Kurtarılabilir Depolama', `+${report.totalRecoverableLiters} Litre`],
        ['Serbest Zemin (Martinez)', report.freeAreaM2 != null ? `${report.freeAreaM2} m²` : 'Hesaplanıyor']
      ];
      for (const [lbl, val] of metrics) {
        const card = document.createElement('div');
        card.style.cssText = 'background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:8px 10px;';
        card.innerHTML = `<div style="font-size:11px;color:#475569;font-weight:700;">${lbl}</div><div style="font-size:15px;color:#0f172a;font-weight:800;margin-top:2px;">${val}</div>`;
        summary.appendChild(card);
      }

      const list = document.createElement('div');
      list.style.cssText = 'display:flex;flex-direction:column;gap:10px;';

      if (!report.findings.length) {
        const empty = document.createElement('div');
        empty.className = 'pro-callout-card';
        empty.textContent = 'Harika! Duvarlar üzerinde ≥3 cm değerlendirilmemiş boşluk tespit edilmedi.';
        list.appendChild(empty);
      } else {
        for (const f of report.findings.slice(0, 12)) {
          const box = document.createElement('div');
          box.style.cssText = 'border:1px solid #cbd5e1;border-radius:8px;padding:10px;background:#ffffff;';
          const fHead = document.createElement('div');
          fHead.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:12.5px;font-weight:800;color:#0f172a;';
          fHead.textContent = `${f.wallName} · ${(f.widthMm / 10).toFixed(1)} cm Boşluk (${f.tier === 'upper' ? 'Üst' : f.tier === 'tall' ? 'Boy' : 'Alt'} Kot)`;
          box.appendChild(fHead);

          const grid = document.createElement('div');
          grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:8px;';
          for (const sc of f.scenarios) {
            const card = document.createElement('div');
            card.style.cssText = `border:1px solid ${sc.recommended ? '#0284c7' : '#cbd5e1'};background:${sc.recommended ? '#f0f9ff' : '#f8fafc'};border-radius:7px;padding:8px;display:flex;flex-direction:column;justify-content:space-between;gap:6px;`;
            card.innerHTML = `
              <div>
                <span style="display:inline-block;font-size:10px;font-weight:800;padding:2px 6px;border-radius:4px;background:${sc.recommended ? '#0284c7' : '#e2e8f0'};color:${sc.recommended ? '#fff' : '#0f172a'};">${sc.badge}</span>
                <div style="font-size:12px;font-weight:800;color:#0f172a;margin-top:4px;">${sc.title}</div>
                <div style="font-size:11px;color:#475569;line-height:1.35;margin-top:2px;">${sc.desc}</div>
              </div>
              <div style="font-size:11px;font-weight:700;color:#0f172a;">+${sc.gainLiters} L · ~${sc.estPriceTl.toLocaleString('tr-TR')} TL</div>
            `;
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = sc.recommended ? 'studio-primary' : 'studio-btn';
            btn.style.cssText = 'width:100%;font-size:11.5px;padding:5px 8px;';
            btn.textContent = 'Tek Tıkla Uygula';
            btn.onclick = () => {
              if (applyScenario(store, app, f, sc.key)) render();
            };
            card.appendChild(btn);
            grid.appendChild(card);
          }
          box.appendChild(grid);
          list.appendChild(box);
        }
      }

      dlg.append(head, summary, list);
    }

    render();
    if (!dlg.open) dlg.showModal();
  }

  function attachLive(store, app, onUpdate) {
    if (!store || store._spaceAdvisorAttached) return;
    store._spaceAdvisorAttached = true;
    let timer = null;
    const run = () => {
      const report = analyze(store.project);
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
    solveCassowaryFlex
  };
})(window);
