/**
 * ADeko Studio — 2D Kuşbakışı CAD Plan & Duvar Cephe (Elevation) Etkileşimli Editörü
 */
(function (global) {
  'use strict';

  class ADekoCanvas2D {
    constructor(canvas, store, mode) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.store = store;
      this.mode = mode || 'plan'; // 'plan' | 'elevation'
      this.cam = { x: 1800, y: 1400, scale: 0.16 }; // scale: px / mm
      this.dragState = null;
      this.wallDraft = null; // { x1, y1, x2, y2, typedDigits }
      this.measureDraft = null;
      this.guideDraft = null; // SketchUp Tape Measure Guide Line draft
      this.cadDraft = null; // { tool, x1, y1, x2, y2, points, typedDigits }
      this.marqueeRect = null;
      this.multiSelectedIds = [];
      this.activeSnapMarker = null;
      this.alignGuides = [];
      this.trackingGuides = [];
      this.modNumericDraft = '';
      this.hoverWorld = { x: 0, y: 0 };
      this.hoverHit = null;
      this._rafPending = false;
      this._onContextMenu = null;

      this._bindEvents();
      this.fitView();
    }

    setMode(mode) {
      this.mode = mode;
      this.wallDraft = null;
      this.measureDraft = null;
      this.guideDraft = null;
      this.cadDraft = null;
      this.fitView();
      this.requestDraw();
    }

    fitView() {
      const rect = this.canvas.getBoundingClientRect();
      const cw = Math.max(200, rect.width || this.canvas.width || 800);
      const ch = Math.max(200, rect.height || this.canvas.height || 600);
      if (this.mode === 'elevation') {
        const wall = this._getElevationWall();
        const len = wall ? global.ADekoGeometry.wallMetrics(wall).len : 3600;
        const h = wall ? (wall.height || 2700) : 2700;
        const sx = (cw - 140) / (len + 400);
        const sy = (ch - 140) / (h + 400);
        this.cam.scale = Math.max(0.05, Math.min(0.45, Math.min(sx, sy)));
        this.cam.x = len / 2;
        this.cam.y = h / 2;
        return;
      }

      // Plan bounding box
      const proj = this.store.project;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const w of proj.walls || []) {
        minX = Math.min(minX, w.x1, w.x2);
        minY = Math.min(minY, w.y1, w.y2);
        maxX = Math.max(maxX, w.x1, w.x2);
        maxY = Math.max(maxY, w.y1, w.y2);
      }
      for (const m of proj.modules || []) {
        const bb = global.ADekoGeometry.getModuleAABB(m);
        minX = Math.min(minX, bb.minX);
        minY = Math.min(minY, bb.minY);
        maxX = Math.max(maxX, bb.maxX);
        maxY = Math.max(maxY, bb.maxY);
      }
      if (!isFinite(minX)) {
        minX = 0; minY = 0; maxX = 3600; maxY = 2800;
      }
      const spanW = Math.max(1200, maxX - minX + 700);
      const spanH = Math.max(1200, maxY - minY + 700);
      this.cam.scale = Math.max(0.04, Math.min(0.35, Math.min((cw - 80) / spanW, (ch - 80) / spanH)));
      this.cam.x = (minX + maxX) / 2;
      this.cam.y = (minY + maxY) / 2;
    }

    _getElevationWall() {
      const walls = this.store.project.walls || [];
      return walls.find((w) => w.id === this.store.ui.elevationWallId) || walls[0] || null;
    }

    screenToWorld(sx, sy) {
      const rect = this.canvas.getBoundingClientRect();
      const cw = rect.width || this.canvas.width;
      const ch = rect.height || this.canvas.height;
      return {
        x: (sx - cw / 2) / this.cam.scale + this.cam.x,
        y: (sy - ch / 2) / this.cam.scale + this.cam.y
      };
    }

    worldToScreen(wx, wy) {
      const rect = this.canvas.getBoundingClientRect();
      const cw = rect.width || this.canvas.width;
      const ch = rect.height || this.canvas.height;
      return {
        x: (wx - this.cam.x) * this.cam.scale + cw / 2,
        y: (wy - this.cam.y) * this.cam.scale + ch / 2
      };
    }

    _snapPoint(wx, wy, anchor) {
      const ui = this.store.ui;
      let x = wx;
      let y = wy;
      if (anchor && ui.orthoEnabled) {
        const dx = x - anchor.x;
        const dy = y - anchor.y;
        if (Math.abs(dx) > Math.abs(dy) * 1.8) {
          y = anchor.y;
        } else if (Math.abs(dy) > Math.abs(dx) * 1.8) {
          x = anchor.x;
        }
      }
      this.activeSnapMarker = null;
      this.trackingGuides = [];
      if (ui.snapEnabled) {
        const sc = Math.max(0.05, this.cam?.scale || 0.2);
        const snapR = Math.max(75, 13 / sc);
        const trackTol = Math.max(40, 7 / sc);
        const walls = this.store.project.walls || [];
        const allPts = [];
        const candidates = [];
        const pushCand = (cx, cy, kind, prio) => {
          if (!Number.isFinite(cx) || !Number.isFinite(cy)) return;
          const pt = { x: Math.round(cx * 10) / 10, y: Math.round(cy * 10) / 10, kind, prio };
          candidates.push(pt);
          allPts.push(pt);
        };

        // 1. Duvar gönyeli iç/dış köşeleri (İÇ KÖŞE en yüksek öncelikli), duvar uçları & orta noktaları
        for (const w of walls) {
          const wm = global.ADekoGeometry.wallMetrics(w);
          const ht = (w.thickness || 150) / 2;
          const poly = global.ADekoGeometry.computeWallPolygon ? global.ADekoGeometry.computeWallPolygon(w, walls) : null;
          if (poly) {
            pushCand(poly.in1.x, poly.in1.y, 'corner_inner', 0);
            pushCand(poly.in2.x, poly.in2.y, 'corner_inner', 0);
            pushCand(poly.out1.x, poly.out1.y, 'endpoint', 1);
            pushCand(poly.out2.x, poly.out2.y, 'endpoint', 1);
          } else {
            pushCand(w.x1 + wm.nx * ht, w.y1 + wm.ny * ht, 'corner_inner', 0);
            pushCand(w.x2 + wm.nx * ht, w.y2 + wm.ny * ht, 'corner_inner', 0);
            pushCand(w.x1 - wm.nx * ht, w.y1 - wm.ny * ht, 'endpoint', 1);
            pushCand(w.x2 - wm.nx * ht, w.y2 - wm.ny * ht, 'endpoint', 1);
          }
          pushCand(w.x1, w.y1, 'endpoint', 1);
          pushCand(w.x2, w.y2, 'endpoint', 1);
          pushCand((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, 'midpoint', 2);
        }

        // 2. Modül, Kolon, Rehber ve Ölçü Çizgisi noktaları
        for (const m of this.store.project.modules || []) {
          for (const pt of global.ADekoGeometry.getModuleFootprintPoly(m)) {
            pushCand(pt.x, pt.y, 'endpoint', 1);
          }
        }
        for (const c of this.store.project.columns || []) {
          pushCand(c.x, c.y, 'endpoint', 1);
          pushCand(c.x + c.w, c.y, 'endpoint', 1);
          pushCand(c.x + c.w, c.y + c.d, 'endpoint', 1);
          pushCand(c.x, c.y + c.d, 'endpoint', 1);
        }
        for (const gLine of this.store.project.guides || []) {
          const gRes = global.ADekoGeometry.pointToSegmentDist(x, y, gLine.x1, gLine.y1, gLine.x2, gLine.y2);
          if (gRes.dist < snapR * 0.85) {
            pushCand(gLine.x1 + (gLine.x2 - gLine.x1) * gRes.t, gLine.y1 + (gLine.y2 - gLine.y1) * gRes.t, 'midpoint', 2);
          }
        }
        for (const dim of this.store.project.dimensions || []) {
          pushCand(dim.x1, dim.y1, 'endpoint', 1);
          pushCand(dim.x2, dim.y2, 'endpoint', 1);
          pushCand((dim.x1 + dim.x2) / 2, (dim.y1 + dim.y2) / 2, 'midpoint', 2);
        }
        if (global.BudekaAutoCAD?.collectCadSnapCandidates) {
          for (const scPt of global.BudekaAutoCAD.collectCadSnapCandidates(this.store.project, ui.osnapModes)) {
            pushCand(scPt.x, scPt.y, scPt.kind, scPt.prio);
          }
        }

        // 3. Duvar yüzleri & aksları arası kesişimler
        if (walls.length >= 2 && walls.length <= 24) {
          for (let i = 0; i < walls.length; i++) {
            const wi = walls[i];
            const wmi = global.ADekoGeometry.wallMetrics(wi);
            const hti = (wi.thickness || 150) / 2;
            const iIn1 = { x: wi.x1 + wmi.nx * hti, y: wi.y1 + wmi.ny * hti };
            const iIn2 = { x: wi.x2 + wmi.nx * hti, y: wi.y2 + wmi.ny * hti };
            for (let j = i + 1; j < walls.length; j++) {
              const wj = walls[j];
              const wmj = global.ADekoGeometry.wallMetrics(wj);
              const htj = (wj.thickness || 150) / 2;
              const axHit = global.ADekoGeometry.lineIntersection({ x: wi.x1, y: wi.y1 }, { x: wi.x2, y: wi.y2 }, { x: wj.x1, y: wj.y1 }, { x: wj.x2, y: wj.y2 }, false, false);
              if (axHit) pushCand(axHit.x, axHit.y, 'intersection', 1);
              const jIn1 = { x: wj.x1 + wmj.nx * htj, y: wj.y1 + wmj.ny * htj };
              const jIn2 = { x: wj.x2 + wmj.nx * htj, y: wj.y2 + wmj.ny * htj };
              const inHit = global.ADekoGeometry.lineIntersection(iIn1, iIn2, jIn1, jIn2, false, false);
              if (inHit) pushCand(inHit.x, inHit.y, 'corner_inner', 0);
            }
          }
        }

        // En yakın adayı seç (aynı noktada çakışma varsa prio=0 İÇ KÖŞE öncelikli)
        let best = null;
        let bestDist = snapR;
        for (const c of candidates) {
          const d = Math.hypot(x - c.x, y - c.y);
          if (d >= snapR) continue;
          if (!best || d < bestDist - 6 || (Math.abs(d - bestDist) <= 6 && c.prio < best.prio)) {
            best = c;
            bestDist = d;
          }
        }
        if (best) {
          this.activeSnapMarker = best;
          this.trackingGuides.push(
            { x1: best.x - 900, y1: best.y, x2: best.x + 900, y2: best.y, ref: best },
            { x1: best.x, y1: best.y - 900, x2: best.x, y2: best.y + 900, ref: best }
          );
          return { x: best.x, y: best.y };
        }

        // 4. Yapışkan Hizalama Kılavuz Çizgileri (Object Snap Tracking X/Y)
        if (anchor) allPts.unshift({ x: anchor.x, y: anchor.y, kind: 'anchor' });
        let lockedX = false;
        let lockedY = false;
        for (const pt of allPts) {
          if (!lockedX && Math.abs(x - pt.x) <= trackTol) {
            x = pt.x;
            lockedX = true;
            this.trackingGuides.push({ x1: pt.x, y1: pt.y, x2: pt.x, y2: y, ref: pt });
          }
          if (!lockedY && Math.abs(y - pt.y) <= trackTol) {
            y = pt.y;
            lockedY = true;
            this.trackingGuides.push({ x1: pt.x, y1: pt.y, x2: x, y2: pt.y, ref: pt });
          }
          if (lockedX && lockedY) break;
        }
        if (!lockedX) x = Math.round(x * 10) / 10;
        if (!lockedY) y = Math.round(y * 10) / 10;
      }
      return { x, y };
    }

    _hitTestPlan(wx, wy) {
      const proj = this.store.project;
      const vis = (l) => this.store.isLayerVisible(l) && !this.store.isLayerLocked(l);
      // 1. Önce üst/alt/boy modülleri (en küçük alan veya üstte olan öncelikli)
      if (vis('modules')) {
        const mods = [...(proj.modules || [])].sort((a, b) => (b.z || 0) - (a.z || 0));
        for (const m of mods) {
          const loc = global.ADekoGeometry.worldToModuleLocal(m, wx, wy);
          if (loc.u >= -m.w / 2 && loc.u <= m.w / 2 && loc.v >= 0 && loc.v <= m.d) {
            return { type: 'module', entity: m };
          }
        }
      }
      // 1.2 Aydınlatma Noktaları
      if (vis('lights')) {
        for (const l of proj.lights || []) {
          if (Math.hypot(wx - l.x, wy - l.y) <= 130) {
            return { type: 'light', selectType: 'light', entity: l };
          }
        }
      }
      // 1.5 3D Mimari Katılar (Extrude / Asma Tavan / Niş)
      for (const s of [...(proj.solids || [])].reverse()) {
        if (!vis(s.layer || 'solids')) continue;
        if (s.polygon && global.ADekoGeometry.pointInPolygon({ x: wx, y: wy }, s.polygon)) {
          return { type: 'solid', selectType: 'solid', entity: s };
        }
      }
      // 1.7 2D CAD Çizim Elemanları (Bloklar dahil)
      const cadHitR = Math.max(85, 14 / Math.max(0.05, this.cam.scale));
      for (const ent of [...(proj.cadEntities || [])].reverse()) {
        if (!vis(ent.layer || 'cad2d')) continue;
        if (ent.type === 'block') {
          if (Math.hypot(wx - ent.x, wy - ent.y) <= Math.max(240, cadHitR)) {
            return { type: 'cad', selectType: 'cad', entity: ent };
          }
        } else if (ent.type === 'line') {
            if (global.ADekoGeometry.pointToSegmentDist(wx, wy, ent.x1, ent.y1, ent.x2, ent.y2).dist <= cadHitR) {
              return { type: 'cad', selectType: 'cad', entity: ent };
            }
          } else if (ent.type === 'rect') {
            const rx0 = Math.min(ent.x1, ent.x2), rx1 = Math.max(ent.x1, ent.x2);
            const ry0 = Math.min(ent.y1, ent.y2), ry1 = Math.max(ent.y1, ent.y2);
            const onEdge = Math.min(
              global.ADekoGeometry.pointToSegmentDist(wx, wy, rx0, ry0, rx1, ry0).dist,
              global.ADekoGeometry.pointToSegmentDist(wx, wy, rx1, ry0, rx1, ry1).dist,
              global.ADekoGeometry.pointToSegmentDist(wx, wy, rx1, ry1, rx0, ry1).dist,
              global.ADekoGeometry.pointToSegmentDist(wx, wy, rx0, ry1, rx0, ry0).dist
            );
            if (onEdge <= cadHitR || (wx >= rx0 && wx <= rx1 && wy >= ry0 && wy <= ry1)) {
              return { type: 'cad', selectType: 'cad', entity: ent };
            }
          } else if (ent.type === 'circle') {
            const dist = Math.hypot(wx - ent.cx, wy - ent.cy);
            if (Math.abs(dist - ent.r) <= cadHitR || dist <= ent.r) {
              return { type: 'cad', selectType: 'cad', entity: ent };
            }
          } else if (ent.type === 'arc') {
            const dist = Math.hypot(wx - ent.cx, wy - ent.cy);
            if (Math.abs(dist - ent.r) <= cadHitR) {
              return { type: 'cad', selectType: 'cad', entity: ent };
            }
          } else if (ent.type === 'polyline' && Array.isArray(ent.points)) {
            for (let i = 0; i < ent.points.length - 1; i++) {
              const a = ent.points[i], b = ent.points[i + 1];
              if (global.ADekoGeometry.pointToSegmentDist(wx, wy, a.x, a.y, b.x, b.y).dist <= cadHitR) {
                return { type: 'cad', selectType: 'cad', entity: ent };
              }
            }
            if (ent.closed && global.ADekoGeometry.pointInPolygon({ x: wx, y: wy }, ent.points)) {
              return { type: 'cad', selectType: 'cad', entity: ent };
            }
          } else if (ent.type === 'hatch' && Array.isArray(ent.polygon)) {
            if (global.ADekoGeometry.pointInPolygon({ x: wx, y: wy }, ent.polygon)) {
              return { type: 'cad', selectType: 'cad', entity: ent };
            }
          } else if (ent.type === 'text') {
            if (Math.hypot(wx - ent.x, wy - ent.y) <= 220) {
              return { type: 'cad', selectType: 'cad', entity: ent };
            }
          }
      }
      // 2. Kolonlar
      for (const c of proj.columns || []) {
        if (wx >= c.x && wx <= c.x + c.w && wy >= c.y && wy <= c.y + c.d) {
          return { type: 'column', entity: c };
        }
      }
      // 3. Kapı/Pencere açıklıkları
      for (const op of proj.openings || []) {
        const wall = (proj.walls || []).find((w) => w.id === op.wallId);
        if (!wall) continue;
        const wm = global.ADekoGeometry.wallMetrics(wall);
        const halfT = (wall.thickness || 150) / 2;
        const ix1 = wall.x1 + wm.nx * halfT;
        const iy1 = wall.y1 + wm.ny * halfT;
        const sx = ix1 + wm.tx * (op.offsetMm + op.widthMm / 2);
        const sy = iy1 + wm.ty * (op.offsetMm + op.widthMm / 2);
        if (Math.hypot(wx - sx, wy - sy) <= Math.max(op.widthMm / 2, 200)) {
          const dWall = global.ADekoGeometry.pointToSegmentDist(wx, wy, wall.x1, wall.y1, wall.x2, wall.y2).dist;
          if (dWall < (wall.thickness || 150) + 120) {
            return { type: 'opening', entity: op };
          }
        }
      }
      // 3.5 Ölçü Çizgileri ve Uç Noktaları (Tutma / Uzatma / Taşıma)
      const dimHitR = Math.max(85, 14 / Math.max(0.05, this.cam.scale));
      for (const dim of proj.dimensions || []) {
        if (Math.hypot(wx - dim.x1, wy - dim.y1) <= dimHitR) {
          return { type: 'dim_grip_1', selectType: 'dimension', entity: dim };
        }
        if (Math.hypot(wx - dim.x2, wy - dim.y2) <= dimHitR) {
          return { type: 'dim_grip_2', selectType: 'dimension', entity: dim };
        }
        const dRes = global.ADekoGeometry.pointToSegmentDist(wx, wy, dim.x1, dim.y1, dim.x2, dim.y2);
        if (dRes.dist <= dimHitR) {
          return { type: 'dimension', selectType: 'dimension', entity: dim };
        }
      }
      // 4. Duvarlar ve Uç Noktaları
      for (const w of proj.walls || []) {
        if (Math.hypot(wx - w.x1, wy - w.y1) <= dimHitR) {
          return { type: 'wall_grip_1', selectType: 'wall', entity: w };
        }
        if (Math.hypot(wx - w.x2, wy - w.y2) <= dimHitR) {
          return { type: 'wall_grip_2', selectType: 'wall', entity: w };
        }
        const res = global.ADekoGeometry.pointToSegmentDist(wx, wy, w.x1, w.y1, w.x2, w.y2);
        if (res.dist <= (w.thickness || 150) / 2 + 80) {
          return { type: 'wall', selectType: 'wall', entity: w };
        }
      }
      return null;
    }

    _hitTestElevation(wx, wy) {
      // Cephe modunda wx = duvar boyunca (0..len), wy = dikey kot (z = height - wy, çünkü ekran Y aşağı!)
      const wall = this._getElevationWall();
      if (!wall) return null;
      const wm = global.ADekoGeometry.wallMetrics(wall);
      const halfT = (wall.thickness || 150) / 2;
      const ix1 = wall.x1 + wm.nx * halfT;
      const iy1 = wall.y1 + wm.ny * halfT;
      const zClick = (wall.height || 2700) - wy;
      const mods = (this.store.project.modules || []).filter((m) => m.wallId === wall.id);
      for (const m of mods) {
        const along = (m.x - ix1) * wm.tx + (m.y - iy1) * wm.ty;
        if (wx >= along - m.w / 2 && wx <= along + m.w / 2 && zClick >= (m.z || 0) && zClick <= (m.z || 0) + m.h) {
          return { type: 'module', entity: m, along };
        }
      }
      return null;
    }

    _bindEvents() {
      const c = this.canvas;
      if (typeof ResizeObserver === 'function') {
        this._ro2d = new ResizeObserver((entries) => {
          const r = entries[0]?.contentRect;
          if (r && r.width > 0 && r.height > 0) {
            this._viewW = Math.floor(r.width);
            this._viewH = Math.floor(r.height);
          }
        });
        this._ro2d.observe(c);
      }
      c.addEventListener('pointerdown', (e) => this._onPointerDown(e));
      window.addEventListener('pointermove', (e) => this._onPointerMove(e));
      window.addEventListener('pointerup', (e) => this._onPointerUp(e));
      c.addEventListener('pointercancel', (e) => this._onPointerUp(e));
      window.addEventListener('blur', () => this._onPointerUp());
      c.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
      c.addEventListener('dblclick', (e) => this._onDblClick(e));
      c.addEventListener('contextmenu', (e) => this._onRightClick(e));

      // Katalogtan Sürükle-Bırak
      c.addEventListener('dragover', (e) => {
        e.preventDefault();
        const rect = c.getBoundingClientRect();
        this.hoverWorld = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        this.requestDraw();
      });
      c.addEventListener('drop', (e) => {
        e.preventDefault();
        const catalogId = e.dataTransfer && e.dataTransfer.getData('text/adeko-module');
        if (!catalogId) return;
        const rect = c.getBoundingClientRect();
        const wp = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        if (this.mode === 'plan') {
          this.store.addModuleFromCatalog(catalogId, wp.x, wp.y);
        } else {
          const wall = this._getElevationWall();
          if (wall) {
            const wm = global.ADekoGeometry.wallMetrics(wall);
            const halfT = (wall.thickness || 150) / 2;
            const ix1 = wall.x1 + wm.nx * halfT;
            const iy1 = wall.y1 + wm.ny * halfT;
            const along = Math.max(250, Math.min(wm.len - 250, wp.x));
            this.store.addModuleFromCatalog(catalogId, ix1 + wm.tx * along, iy1 + wm.ty * along);
          }
        }
      });
    }

    _applyTypedDraftLength(draft, lenMm) {
      if (!draft || !Number.isFinite(lenMm) || lenMm <= 0 || lenMm > 1e7) return false;
      const dx = draft.dirX ?? (draft.x2-draft.x1), dy = draft.dirY ?? (draft.y2-draft.y1);
      const n = Math.hypot(dx,dy);
      const tx = n>1e-9?dx/n:1, ty=n>1e-9?dy/n:0;
      draft.dirX=tx; draft.dirY=ty;
      draft.x2=draft.x1+tx*lenMm;draft.y2=draft.y1+ty*lenMm;
      return true;
    }

    _updateLinearDraft(draft, wp) {
      const dx=wp.x-draft.x1,dy=wp.y-draft.y1;
      if(Math.hypot(dx,dy)>1e-6&&!draft.directionLocked){
        if(this.store.ui.orthoEnabled){draft.dirX=Math.abs(dx)>=Math.abs(dy)?Math.sign(dx):0;draft.dirY=Math.abs(dx)<Math.abs(dy)?Math.sign(dy):0;}
        else {draft.dirX=dx;draft.dirY=dy;}
      }
      if(draft.typedDigits){this._applyTypedDraftLength(draft,Number(draft.typedDigits));}
      else {
        const sp=this._snapPoint(wp.x,wp.y,{x:draft.x1,y:draft.y1});
        if(this.store.ui.orthoEnabled||draft.directionLocked){
          const x=draft.dirX??1,y=draft.dirY??0,n=Math.hypot(x,y)||1;
          const distance=Math.max(0,((sp.x-draft.x1)*x+(sp.y-draft.y1)*y)/n);
          draft.x2=draft.x1+x/n*distance;draft.y2=draft.y1+y/n*distance;
        }else{draft.x2=sp.x;draft.y2=sp.y;}
      }
    }

    _finishLinearDraft(kind) {
      const d=kind==='wall'?this.wallDraft:(kind==='tape_guide'?this.guideDraft:this.measureDraft);
      if(!d)return false;
      if(d.typedDigits&&!this._applyTypedDraftLength(d,Number(d.typedDigits)))return false;
      const len=Math.hypot(d.x2-d.x1,d.y2-d.y1);
      if(!Number.isFinite(len)||len<(kind==='wall'?200:0.1))return false;
      if(kind==='wall'){
        const rev=this._commitWall(d.x1,d.y1,d.x2,d.y2,!!d.reverseWinding);
        this.wallDraft={x1:d.x2,y1:d.y2,x2:d.x2,y2:d.y2,typedDigits:'',dirX:d.dirX,dirY:d.dirY,reverseWinding:rev};
      }else if(kind==='tape_guide'){
        // SketchUp Tape Measure: hedef noktadan dik doğrultuda sonsuz hissi veren (±12000 mm) kesikli rehber çizgisi üretir
        const dx = d.x2 - d.x1, dy = d.y2 - d.y1;
        const n = Math.hypot(dx, dy) || 1;
        const px = -dy / n, py = dx / n;
        const span = 12000;
        this.guideDraft = null;
        this.store.addGuideLine({
          x1: Math.round(d.x2 - px * span),
          y1: Math.round(d.y2 - py * span),
          x2: Math.round(d.x2 + px * span),
          y2: Math.round(d.y2 + py * span),
          offsetMm: Math.round(len * 10) / 10
        });
        this.store.setUI({activeTool:'tape_guide'});
      }else{
        const dim={id:global.ADekoWizards.uid('dim'),x1:d.x1,y1:d.y1,x2:d.x2,y2:d.y2};
        this.measureDraft=null;
        this.store.mutate(p=>{(p.dimensions||(p.dimensions=[])).push(dim);},{reason:'dimension_added'});
        this.store.setUI({activeTool:'measure'});
      }
      this.requestDraw();return true;
    }

    handleKeyDown(e) {
      const kind=this.store.ui.activeTool;
      const draft=kind==='wall'?this.wallDraft:(kind==='tape_guide'?this.guideDraft:kind==='measure'?this.measureDraft:null);
      if(draft&&this.mode==='plan'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
        const key=e.key;
        if(/^[0-9.,]$/.test(key)){
          const k=key===','?'.':key;
          const next=(draft.typedDigits||'')+k;
          if(/^(?:\d{0,8})(?:\.\d{0,3})?$/.test(next)){draft.typedDigits=next;this._applyTypedDraftLength(draft,Number(next));}
          this.requestDraw();return true;
        }
        if(key==='Backspace'){draft.typedDigits=(draft.typedDigits||'').slice(0,-1);this._updateLinearDraft(draft,this.hoverWorld);this.requestDraw();return true;}
        const directions={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
        if(directions[key]){[draft.dirX,draft.dirY]=directions[key];draft.directionLocked=true;this._applyTypedDraftLength(draft,Number(draft.typedDigits)||Math.hypot(draft.x2-draft.x1,draft.y2-draft.y1));this.requestDraw();return true;}
        if(key==='Enter'){this._finishLinearDraft(kind);return true;}
        if(key==='Escape'){this.wallDraft=null;this.measureDraft=null;this.store.setUI({activeTool:'select'});this.requestDraw();return true;}
      }

      // 2D CAD çizim taslağında sayısal uzunluk/yarıçap veya polyline bitirme (Enter / C / Esc)
      if (this.cadTransformDraft && this.mode === 'plan') {
        const sp = this._snapPoint(wp.x, wp.y, this.cadTransformDraft.basePt);
        this.cadTransformDraft.curPt = sp;
        this.requestDraw();
      }
      if (this.cadDraft && this.mode === 'plan') {
        if (/^[0-9]$/.test(e.key)) {
          this.cadDraft.typedDigits = (this.cadDraft.typedDigits || '') + e.key;
          if (this.cadDraft.tool === 'line' || this.cadDraft.tool === 'polyline') {
            this._applyTypedDraftLength(this.cadDraft, parseInt(this.cadDraft.typedDigits, 10));
          }
          this.requestDraw();
          return true;
        }
        if (e.key === 'Backspace' && this.cadDraft.typedDigits) {
          this.cadDraft.typedDigits = this.cadDraft.typedDigits.slice(0, -1);
          if (this.cadDraft.typedDigits && (this.cadDraft.tool === 'line' || this.cadDraft.tool === 'polyline')) {
            this._applyTypedDraftLength(this.cadDraft, parseInt(this.cadDraft.typedDigits, 10));
          }
          this.requestDraw();
          return true;
        }
        if ((e.key === 'c' || e.key === 'C') && this.cadDraft.tool === 'polyline' && this.cadDraft.points.length >= 3) {
          this.store.addCadEntity({ type: 'polyline', points: this.cadDraft.points.slice(), closed: true });
          this.cadDraft = null;
          this.store.setUI({ activeTool: 'select' });
          this.requestDraw();
          return true;
        }
        if (e.key === 'Enter') {
          if (this.cadDraft.tool === 'line' && this.cadDraft.typedDigits) {
            const len = Math.max(10, parseInt(this.cadDraft.typedDigits, 10));
            this._applyTypedDraftLength(this.cadDraft, len);
            this.store.addCadEntity({ type: 'line', x1: this.cadDraft.x1, y1: this.cadDraft.y1, x2: this.cadDraft.x2, y2: this.cadDraft.y2 });
            this.cadDraft = { tool: 'line', x1: this.cadDraft.x2, y1: this.cadDraft.y2, x2: this.cadDraft.x2, y2: this.cadDraft.y2, typedDigits: '' };
          } else if (this.cadDraft.tool === 'polyline') {
            if (this.cadDraft.typedDigits) {
              const len = Math.max(10, parseInt(this.cadDraft.typedDigits, 10));
              this._applyTypedDraftLength(this.cadDraft, len);
              const nx = this.cadDraft.x2, ny = this.cadDraft.y2;
              this.cadDraft.points.push({ x: nx, y: ny });
              this.cadDraft.x1 = nx; this.cadDraft.y1 = ny; this.cadDraft.typedDigits = '';
            } else if (this.cadDraft.points.length >= 2) {
              this.store.addCadEntity({ type: 'polyline', points: this.cadDraft.points.slice(), closed: false });
              this.cadDraft = null;
              this.store.setUI({ activeTool: 'select' });
            }
          } else if (this.cadDraft.tool === 'circle' && this.cadDraft.typedDigits) {
            const r = Math.max(20, parseInt(this.cadDraft.typedDigits, 10));
            this.store.addCadEntity({ type: 'circle', cx: this.cadDraft.x1, cy: this.cadDraft.y1, r });
            this.cadDraft = null;
            this.store.setUI({ activeTool: 'select' });
          }
          this.requestDraw();
          return true;
        }
        if (e.key === 'Escape') {
          if (this.cadDraft.tool === 'polyline' && this.cadDraft.points.length >= 2) {
            this.store.addCadEntity({ type: 'polyline', points: this.cadDraft.points.slice(), closed: false });
          }
          this.cadDraft = null;
          this.store.setUI({ activeTool: 'select' });
          this.requestDraw();
          return true;
        }
      }

      // Seçili modül veya duvar varken klavyeden doğrudan sayısal ölçü / kaydırma girişi
      const selType = this.store.ui.selectedType;
      const selId = this.store.ui.selectedId;
      // AutoCAD F3 (OSNAP), F7 (Grid), F8 (Ortho) & Space/Enter Repeat Last Command
      if (e.key === 'F8') {
        e.preventDefault();
        this.store.setUI({ orthoEnabled: !this.store.ui.orthoEnabled });
        global.BUDEKAAppInstance?.toast(this.store.ui.orthoEnabled ? 'Ortho: AÇIK (F8)' : 'Ortho: KAPALI (F8)');
        this.requestDraw();
        return true;
      }
      if (e.key === 'F3') {
        e.preventDefault();
        this.store.setUI({ snapEnabled: !this.store.ui.snapEnabled });
        global.BUDEKAAppInstance?.toast(this.store.ui.snapEnabled ? 'OSNAP: AÇIK (F3)' : 'OSNAP: KAPALI (F3)');
        this.requestDraw();
        return true;
      }
      if (e.key === 'F7') {
        e.preventDefault();
        this.store.setUI({ showGrid: !this.store.ui.showGrid });
        global.BUDEKAAppInstance?.toast(this.store.ui.showGrid ? 'Izgara: AÇIK (F7)' : 'Izgara: KAPALI (F7)');
        this.requestDraw();
        return true;
      }
      if ((e.key === 'r' || e.key === 'R') && this.mode === 'plan' && this.store.ui.activeTool === 'place_block') {
        e.preventDefault();
        const nextRot = ((this.store.ui.activeBlockRotDeg || 0) + 90) % 360;
        this.store.setUI({ activeBlockRotDeg: nextRot });
        global.BUDEKAAppInstance?.toast(`Blok açısı: ${nextRot}°`);
        this.requestDraw();
        return true;
      }
      if ((e.key === ' ' || e.key === 'Enter') && !draft && !this.cadDraft && this.mode === 'plan' && this.store.ui.activeTool === 'select' && this._lastCadTool) {
        e.preventDefault();
        this.store.setUI({ activeTool: this._lastCadTool });
        global.BUDEKAAppInstance?.toast(`Son komut tekrarlandı: ${this._lastCadTool}`);
        this.requestDraw();
        return true;
      }
      if (this.mode === 'plan' && selId && (selType === 'module' || selType === 'wall')) {
        if (/^[0-9wW+\-]$/.test(e.key)) {
          this.modNumericDraft = (this.modNumericDraft || '') + e.key.toLowerCase();
          this.requestDraw();
          return true;
        }
        if (e.key === 'Backspace' && this.modNumericDraft) {
          this.modNumericDraft = this.modNumericDraft.slice(0, -1);
          this.requestDraw();
          return true;
        }
        if (e.key === 'Enter' && this.modNumericDraft) {
          const raw = this.modNumericDraft;
          this.modNumericDraft = '';
          this.store.mutate((proj) => {
            if (selType === 'module') {
              const m = proj.modules.find((x) => x.id === selId);
              if (!m) return;
              if (raw.startsWith('w')) {
                const nw = Math.max(150, Math.min(2400, parseInt(raw.slice(1), 10) || m.w));
                m.w = nw;
              } else {
                const delta = parseInt(raw, 10);
                if (!Number.isNaN(delta)) {
                  const rad = (m.rotDeg || 0) * Math.PI / 180;
                  m.x = Math.round(m.x + Math.cos(rad) * delta);
                  m.y = Math.round(m.y + Math.sin(rad) * delta);
                  if (this.store.ui.snapEnabled) global.ADekoGeometry.snapModule(m, proj);
                }
              }
            } else if (selType === 'wall') {
              const w = proj.walls.find((x) => x.id === selId);
              const newLen = Math.max(300, parseInt(raw, 10) || 0);
              if (w && newLen >= 300) {
                const wm = global.ADekoGeometry.wallMetrics(w);
                w.x2 = Math.round(w.x1 + wm.tx * newLen);
                w.y2 = Math.round(w.y1 + wm.ty * newLen);
              }
            }
          }, { reason: 'numeric_direct_edit' });
          this.requestDraw();
          return true;
        }
        if (selType === 'module' && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
          const step = e.shiftKey ? 10 : 50;
          const dx = e.key === 'ArrowLeft' ? -step : (e.key === 'ArrowRight' ? step : 0);
          const dy = e.key === 'ArrowUp' ? -step : (e.key === 'ArrowDown' ? step : 0);
          this.store.mutate((proj) => {
            const m = proj.modules.find((x) => x.id === selId);
            if (!m) return;
            m.x += dx;
            m.y += dy;
          }, { reason: 'arrow_nudge' });
          this.requestDraw();
          return true;
        }
      }

      if (e.key === 'Escape') {
        this.wallDraft = null;
        this.measureDraft = null;
        this.cadDraft = null;
        this.modNumericDraft = '';
        this.alignGuides = [];
        this.store.setUI({ activeTool: 'select' });
        this.requestDraw();
        return true;
      }
      return false;
    }

    _commitWall(x1, y1, x2, y2, reverseWinding) {
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 200) return !!reverseWinding;
      const G = global.ADekoGeometry;
      const thickness = 150;
      const halfT = thickness / 2;
      let rev = !!reverseWinding;

      // Eğer kullanıcı başlangıçta ters saat yönünde (CCW: ör. aşağı -> sağa) döndüyse,
      // duvar kalınlığının odanın içine taşmaması ve 75mm köşe çakışması olmaması için sarımı CW'ye normalize et.
      const existingWalls = this.store.project.walls || [];
      if (!rev && existingWalls.length === 1) {
        const w0 = existingWalls[0];
        const m0 = G.wallMetrics(w0);
        const h0 = (w0.thickness || 150) / 2;
        const w0In2 = { x: w0.x2 + m0.nx * h0, y: w0.y2 + m0.ny * h0 };
        if (Math.hypot(w0In2.x - x1, w0In2.y - y1) < 35) {
          const txRaw = (x2 - x1) / len;
          const tyRaw = (y2 - y1) / len;
          const cross = m0.tx * tyRaw - m0.ty * txRaw;
          if (cross < -0.1) {
            rev = true;
            this.store.mutate((proj) => {
              const p0 = proj.walls[0];
              if (!p0) return;
              const pm = G.wallMetrics(p0);
              const ph = (p0.thickness || 150) / 2;
              const inStart = { x: p0.x1 + pm.nx * ph, y: p0.y1 + pm.ny * ph };
              const inEnd = { x: p0.x2 + pm.nx * ph, y: p0.y2 + pm.ny * ph };
              // İç cepheyi koruyarak duvarı dış tarafa al ve yönünü (end -> start) çevir
              p0.x1 = Math.round((inEnd.x + pm.nx * ph) * 10) / 10;
              p0.y1 = Math.round((inEnd.y + pm.ny * ph) * 10) / 10;
              p0.x2 = Math.round((inStart.x + pm.nx * ph) * 10) / 10;
              p0.y2 = Math.round((inStart.y + pm.ny * ph) * 10) / 10;
            }, { reason: 'wall_normalize_winding', history: false });
          }
        }
      }

      const sx1 = rev ? x2 : x1;
      const sy1 = rev ? y2 : y1;
      const sx2 = rev ? x1 : x2;
      const sy2 = rev ? y1 : y2;
      const tx = (sx2 - sx1) / len;
      const ty = (sy2 - sy1) / len;
      const nx = -ty;
      const ny = tx;
      // Çizilen hattı net İÇ CEPHE alıp duvar kalınlığını dışa (-n) ofsetle
      let wx1 = Math.round((sx1 - nx * halfT) * 10) / 10;
      let wy1 = Math.round((sy1 - ny * halfT) * 10) / 10;
      let wx2 = Math.round((sx2 - nx * halfT) * 10) / 10;
      let wy2 = Math.round((sy2 - ny * halfT) * 10) / 10;

      this.store.mutate((proj) => {
        const idx = proj.walls.length + 1;
        const miterJoin = (ptInner, isNewEnd) => {
          for (const ow of proj.walls) {
            if (Math.abs(ow.curveMm || 0) >= 20) continue;
            const om = G.wallMetrics(ow);
            if (Math.abs(tx * om.ty - ty * om.tx) < 0.08) continue;
            const oht = (ow.thickness || 150) / 2;
            const oIn1 = { x: ow.x1 + om.nx * oht, y: ow.y1 + om.ny * oht };
            const oIn2 = { x: ow.x2 + om.nx * oht, y: ow.y2 + om.ny * oht };
            const dIn1 = Math.hypot(oIn1.x - ptInner.x, oIn1.y - ptInner.y);
            const dIn2 = Math.hypot(oIn2.x - ptInner.x, oIn2.y - ptInner.y);
            const dAx1 = Math.hypot(ow.x1 - ptInner.x, ow.y1 - ptInner.y);
            const dAx2 = Math.hypot(ow.x2 - ptInner.x, ow.y2 - ptInner.y);
            const dS = Math.min(dIn1, dAx1);
            const dE = Math.min(dIn2, dAx2);
            if (Math.min(dS, dE) > 35) continue;

            // Eğer kullanıcı özellikle eski duvarın eksen ucuna (dAx < 15) bağladıysa çift dışa kaydırmayı önle
            const snappedAxis = Math.min(dAx1, dAx2) < 15 && Math.min(dIn1, dIn2) > 40;
            if (snappedAxis) {
              const targetAx = dAx2 < dAx1 ? { x: ow.x2, y: ow.y2 } : { x: ow.x1, y: ow.y1 };
              if (isNewEnd) { wx2 = targetAx.x; wy2 = targetAx.y; } else { wx1 = targetAx.x; wy1 = targetAx.y; }
              break;
            }
            const inter = G.lineIntersection({ x: wx1, y: wy1 }, { x: wx2, y: wy2 }, { x: ow.x1, y: ow.y1 }, { x: ow.x2, y: ow.y2 }, true, true);
            if (!inter) continue;
            const ref = isNewEnd ? { x: wx2, y: wy2 } : { x: wx1, y: wy1 };
            if (Math.hypot(inter.x - ref.x, inter.y - ref.y) > thickness * 3.5) continue;
            const mx = Math.round(inter.x * 10) / 10;
            const my = Math.round(inter.y * 10) / 10;
            if (isNewEnd) { wx2 = mx; wy2 = my; } else { wx1 = mx; wy1 = my; }
            if (dE < dS) { ow.x2 = mx; ow.y2 = my; } else { ow.x1 = mx; ow.y1 = my; }
            break;
          }
        };
        miterJoin({ x: sx1, y: sy1 }, false);
        miterJoin({ x: sx2, y: sy2 }, true);
        proj.walls.push({
          id: global.ADekoWizards.uid('wall'),
          name: 'D' + idx + ' Duvarı',
          x1: wx1, y1: wy1, x2: wx2, y2: wy2,
          thickness,
          height: 2700
        });
      }, { reason: 'wall_added' });
      return rev;
    }

    _onPointerDown(e) {
      if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wp = this.screenToWorld(sx, sy);

      // Orta tuş veya Alt/Option + Sürükle ile Pan
      if (e.button === 1 || e.altKey) {
        e.preventDefault();
        try { this.canvas.setPointerCapture(e.pointerId); } catch (_e) {}
        this.dragState = { kind: 'pan', sx: e.clientX, sy: e.clientY, camX: this.cam.x, camY: this.cam.y };
        return;
      }
      if (e.button !== 0) return;
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_e) {}

      const tool = this.store.ui.activeTool;

      if (this.mode === 'plan') {
        if (tool === 'wall') {
          const sp = this._snapPoint(wp.x, wp.y, this.wallDraft ? { x: this.wallDraft.x1, y: this.wallDraft.y1 } : null);
          if (!this.wallDraft) {
            this.wallDraft = { x1: sp.x, y1: sp.y, x2: sp.x, y2: sp.y, typedDigits: '' };
          } else {
            this._updateLinearDraft(this.wallDraft,wp);
            this._finishLinearDraft('wall');
          }
          this.requestDraw();
          return;
        }

        if (tool === 'door' || tool === 'window') {
          const snapW = this._findClosestWallPoint(wp.x, wp.y);
          if (snapW) {
            this.store.mutate((proj) => {
              const widthMm = tool === 'door' ? 900 : 1200;
              const off = Math.max(100, Math.min(snapW.len - widthMm - 100, Math.round(snapW.along - widthMm / 2)));
              proj.openings.push({
                id: global.ADekoWizards.uid('op'),
                wallId: snapW.wall.id,
                type: tool,
                offsetMm: off,
                widthMm,
                heightMm: tool === 'door' ? 2100 : 1300,
                sillMm: tool === 'door' ? 0 : 950,
                label: tool === 'door' ? 'Kapı' : 'Pencere'
              });
            }, { reason: 'opening_added' });
            this.store.setUI({ activeTool: 'select' });
          }
          return;
        }

        if (tool === 'mep_water' || tool === 'mep_gas' || tool === 'mep_socket' || tool === 'mep_flue') {
          const snapW = this._findClosestWallPoint(wp.x, wp.y);
          if (snapW) {
            const typeMap = { mep_water: 'water', mep_gas: 'gas', mep_socket: 'socket', mep_flue: 'flue' };
            const labelMap = { mep_water: 'Gelen/Giden Atık Su', mep_gas: 'Doğalgaz', mep_socket: 'Elektrik Prizi', mep_flue: 'Baca (Davlumbaz/Ocak Aksı)' };
            const zMap = { mep_water: 520, mep_gas: 620, mep_socket: 1150, mep_flue: 2150 };
            this.store.mutate((proj) => {
              proj.mepPoints = proj.mepPoints || [];
              let along = Math.max(50, Math.min(snapW.len - 50, Math.round(snapW.along)));
              // ADeko 17 kuralı: Pencere altına yakın yerleştirilen Atık Su tesisatı otomatik olarak pencere merkezini referans alır!
              if (tool === 'mep_water') {
                const win = (proj.openings || []).find((o) =>
                  o.wallId === snapW.wall.id && o.type === 'window' &&
                  along >= o.offsetMm - 250 && along <= o.offsetMm + o.widthMm + 250
                );
                if (win) along = Math.round(win.offsetMm + win.widthMm / 2);
              }
              proj.mepPoints.push({
                id: global.ADekoWizards.uid('mep'),
                wallId: snapW.wall.id,
                type: typeMap[tool],
                offsetMm: along,
                zMm: zMap[tool],
                label: labelMap[tool]
              });
            }, { reason: 'mep_added' });
            this.store.setUI({ activeTool: 'select' });
          }
          return;
        }

        if (tool === 'tape_guide') {
          if (!this.guideDraft) {
            const sp = this._snapPoint(wp.x, wp.y, null);
            this.guideDraft = { x1: sp.x, y1: sp.y, x2: sp.x, y2: sp.y, typedDigits: '' };
          } else {
            this._updateLinearDraft(this.guideDraft, wp);
            this._finishLinearDraft('tape_guide');
          }
          this.requestDraw();
          return;
        }

        if (tool === 'pushpull') {
          const hit = this._hitTestPlan(wp.x, wp.y);
          if (hit && global.BudekaProSuite) {
            const vcbEl = document.getElementById('sketchup-vcb-input');
            const parsed = vcbEl && vcbEl.value.trim()
              ? global.BudekaProSuite.parseVCB(vcbEl.value, this.store.ui.displayUnit)
              : null;
            const depthOrH = (parsed && parsed.kind === 'single') ? parsed.mm : 850;
            const res = global.BudekaProSuite.applyPushPull(this.store, hit, depthOrH, wp);
            if (global.BUDEKAAppInstance) global.BUDEKAAppInstance.toast(res.message);
            if (res.ok) this.store.setUI({ activeTool: 'select' });
          } else if (global.BUDEKAAppInstance) {
            global.BUDEKAAppInstance.toast('Push/Pull (İt/Çek) için kapalı 2D şekil, 3D katı veya duvar üzerine tıklayın.');
          }
          this.requestDraw();
          return;
        }

        if (tool === 'column') {
          const sp = this._snapPoint(wp.x, wp.y, null);
          let colId = null;
          this.store.mutate((proj) => {
            colId = global.ADekoWizards.uid('col');
            proj.columns.push({
              id: colId,
              x: Math.round(sp.x - 175),
              y: Math.round(sp.y - 175),
              w: 350,
              d: 350,
              h: 2700,
              elevationMm: 0,
              label: 'K' + (proj.columns.length + 1) + ' Kolon'
            });
          }, { reason: 'column_added' });
          this.store.select('column', colId);
          this.store.setUI({ activeTool: 'select' });
          return;
        }

        if (tool === 'measure') {
          if(!this.measureDraft){const sp=this._snapPoint(wp.x,wp.y,null);this.measureDraft={x1:sp.x,y1:sp.y,x2:sp.x,y2:sp.y,typedDigits:''};}
          else{this._updateLinearDraft(this.measureDraft,wp);this._finishLinearDraft('measure');}
          this.requestDraw();return;
        }

        if (['cad_move', 'cad_copy', 'cad_rotate', 'cad_mirror'].includes(tool) && global.BudekaAutoCAD) {
          const sp = this._snapPoint(wp.x, wp.y, this.cadTransformDraft?.basePt || null);
          if (!this.cadTransformDraft) {
            let entId = this.store.ui.selectedType === 'cad' ? this.store.ui.selectedId : null;
            if (!entId) {
              const hit = this._hitTestPlan(wp.x, wp.y);
              if (hit && hit.type === 'cad') {
                entId = hit.entity.id;
                this.store.select('cad', entId);
              }
            }
            if (entId) {
              this.cadTransformDraft = { tool, entityId: entId, basePt: sp, curPt: sp };
              global.BUDEKAAppInstance?.toast('2. noktayı tıklayın (Esc: iptal)');
            } else {
              global.BUDEKAAppInstance?.toast('Önce bir 2D CAD objesi seçin veya üzerine tıklayın');
            }
          } else {
            const d = this.cadTransformDraft;
            const dx = sp.x - d.basePt.x;
            const dy = sp.y - d.basePt.y;
            if (d.tool === 'cad_move') global.BudekaAutoCAD.moveEntity(this.store, d.entityId, dx, dy);
            else if (d.tool === 'cad_copy') global.BudekaAutoCAD.copyEntity(this.store, d.entityId, dx, dy, 1);
            else if (d.tool === 'cad_rotate') {
              const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
              global.BudekaAutoCAD.rotateEntity(this.store, d.entityId, d.basePt, Math.round(ang), false);
            } else if (d.tool === 'cad_mirror') {
              global.BudekaAutoCAD.mirrorEntity(this.store, d.entityId, d.basePt, sp, true);
            }
            this.cadTransformDraft = null;
            this.store.setUI({ activeTool: 'select' });
          }
          this.requestDraw();
          return;
        }
        if (tool === 'place_block' && this.store.ui.activeBlockId && global.BudekaCadBlocks) {
          const def = global.BudekaCadBlocks.getBlockDef(this.store.ui.activeBlockId);
          if (def) {
            const sp = this._snapPoint(wp.x, wp.y, null);
            this.store.addCadEntity({
              type: 'block',
              blockId: def.id,
              name: def.name,
              code: def.code,
              layer: def.layer || 'cad2d',
              color: def.color || '#FFFFFF',
              x: sp.x,
              y: sp.y,
              rotDeg: this.store.ui.activeBlockRotDeg || 0,
              scale: 1
            });
            this.requestDraw();
            return;
          }
        }
        if (['line', 'polyline', 'rect', 'circle', 'arc', 'measure', 'trim', 'extend'].includes(tool)) {
          this._lastCadTool = tool;
        }
        if (tool === 'line' || tool === 'polyline' || tool === 'rect' || tool === 'circle' || tool === 'arc') {
          const anchor = this.cadDraft ? { x: this.cadDraft.x1, y: this.cadDraft.y1 } : null;
          const sp = this._snapPoint(wp.x, wp.y, anchor);
          if (!this.cadDraft) {
            this.cadDraft = {
              tool,
              x1: sp.x, y1: sp.y, x2: sp.x, y2: sp.y,
              points: [{ x: sp.x, y: sp.y }],
              typedDigits: ''
            };
          } else if (tool === 'line') {
            if (Math.hypot(sp.x - this.cadDraft.x1, sp.y - this.cadDraft.y1) >= 10) {
              this.store.addCadEntity({ type: 'line', x1: this.cadDraft.x1, y1: this.cadDraft.y1, x2: sp.x, y2: sp.y });
            }
            this.cadDraft = { tool: 'line', x1: sp.x, y1: sp.y, x2: sp.x, y2: sp.y, points: [], typedDigits: '' };
          } else if (tool === 'polyline') {
            const first = this.cadDraft.points[0];
            if (this.cadDraft.points.length >= 3 && Math.hypot(sp.x - first.x, sp.y - first.y) < 100) {
              this.store.addCadEntity({ type: 'polyline', points: this.cadDraft.points.slice(), closed: true });
              this.cadDraft = null;
              this.store.setUI({ activeTool: 'select' });
            } else {
              this.cadDraft.points.push({ x: sp.x, y: sp.y });
              this.cadDraft.x1 = sp.x; this.cadDraft.y1 = sp.y; this.cadDraft.x2 = sp.x; this.cadDraft.y2 = sp.y;
            }
          } else if (tool === 'rect') {
            if (Math.abs(sp.x - this.cadDraft.x1) >= 20 && Math.abs(sp.y - this.cadDraft.y1) >= 20) {
              this.store.addCadEntity({ type: 'rect', x1: this.cadDraft.x1, y1: this.cadDraft.y1, x2: sp.x, y2: sp.y });
            }
            this.cadDraft = null;
            this.store.setUI({ activeTool: 'select' });
          } else if (tool === 'circle') {
            const r = Math.round(Math.hypot(sp.x - this.cadDraft.x1, sp.y - this.cadDraft.y1));
            if (r >= 20) {
              this.store.addCadEntity({ type: 'circle', cx: this.cadDraft.x1, cy: this.cadDraft.y1, r });
            }
            this.cadDraft = null;
            this.store.setUI({ activeTool: 'select' });
          } else if (tool === 'arc') {
            this.cadDraft.points.push({ x: sp.x, y: sp.y });
            if (this.cadDraft.points.length >= 3) {
              const [p1, p2, p3] = this.cadDraft.points;
              const cx = Math.round((p1.x + p3.x) / 2);
              const cy = Math.round((p1.y + p3.y) / 2);
              const r = Math.max(40, Math.round(Math.hypot(p2.x - cx, p2.y - cy)));
              const a1 = Math.atan2(p1.y - cy, p1.x - cx);
              const a2 = Math.atan2(p3.y - cy, p3.x - cx);
              this.store.addCadEntity({ type: 'arc', cx, cy, r, startAngle: a1, endAngle: a2 });
              this.cadDraft = null;
              this.store.setUI({ activeTool: 'select' });
            }
          }
          this.requestDraw();
          return;
        }

        if (tool === 'trim') {
          this.store.trimAtPoint(wp);
          this.requestDraw();
          return;
        }

        if (tool === 'extend') {
          this.store.extendAtPoint(wp);
          this.requestDraw();
          return;
        }

        if (tool === 'hatch') {
          let targetPoly = null;
          for (const ent of [...(this.store.project.cadEntities || [])].reverse()) {
            const poly = global.ADekoGeometry.cadEntityToPolygon(ent);
            if (poly && global.ADekoGeometry.pointInPolygon(wp, poly)) {
              targetPoly = poly;
              break;
            }
          }
          if (!targetPoly) {
            for (const room of this.store.rooms || []) {
              if (room.polygon && global.ADekoGeometry.pointInPolygon(wp, room.polygon)) {
                targetPoly = room.polygon;
                break;
              }
            }
          }
          if (targetPoly) {
            this.store.addCadEntity({ type: 'hatch', pattern: 'tile', spacingMm: 300, polygon: targetPoly, color: '#64748B' });
            this.store.setUI({ activeTool: 'select' });
          }
          this.requestDraw();
          return;
        }

        if (tool === 'text') {
          const sp = this._snapPoint(wp.x, wp.y, null);
          const txt = window.prompt('Mimari Not / Mahal Etiketi:', 'MUTFAK ALANI');
          if (txt && txt.trim()) {
            this.store.addCadEntity({ type: 'text', x: sp.x, y: sp.y, text: txt.trim(), sizeMm: 140, color: '#0F172A' });
          }
          this.store.setUI({ activeTool: 'select' });
          this.requestDraw();
          return;
        }

        if (tool === 'light') {
          const sp = this._snapPoint(wp.x, wp.y, null);
          const roomH = (this.store.rooms && this.store.rooms[0] && this.store.rooms[0].ceilingHeightMm) || 2700;
          this.store.addLight({ x: sp.x, y: sp.y, zMm: roomH - 60 });
          this.store.setUI({ activeTool: 'select' });
          this.requestDraw();
          return;
        }

        // Select / Move / Marquee
        if (e.button === 1 || e.altKey) {
          this.dragState = { kind: 'pan', sx: e.clientX, sy: e.clientY, camX: this.cam.x, camY: this.cam.y };
          return;
        }
        const hit = this._hitTestPlan(wp.x, wp.y);
        if (hit) {
          this.multiSelectedIds = [];
          let dragEntity = hit.entity;
          // SketchUp Move + Ctrl Kopyalama: Ctrl basılıyken modül sürüklenirse kopyasını çıkarıp sürükler!
          if (hit.type === 'module' && (e.ctrlKey || e.metaKey)) {
            this.store.pushHistory();
            let cloned = null;
            this.store.mutate((proj) => {
              cloned = JSON.parse(JSON.stringify(hit.entity));
              cloned.id = global.ADekoWizards.uid('mod');
              proj.modules.push(cloned);
            }, { history: false, reason: 'ctrl_drag_clone' });
            if (cloned) dragEntity = cloned;
            this.store.select('module', dragEntity.id);
          } else {
            this.store.select(hit.selectType || hit.type, dragEntity.id);
            this.store.pushHistory();
          }
          this.dragState = {
            kind: 'move_' + hit.type,
            entityId: dragEntity.id,
            wasCtrlCopy: !!(hit.type === 'module' && (e.ctrlKey || e.metaKey)),
            startWorld: wp,
            origX: hit.entity.x || hit.entity.cx || 0,
            origY: hit.entity.y || hit.entity.cy || 0,
            origOffset: hit.entity.offsetMm || 0,
            origWall: (hit.selectType === 'wall' || hit.type === 'wall') ? Object.assign({}, hit.entity) : null,
            origDim: (hit.selectType === 'dimension' || hit.type === 'dimension') ? Object.assign({}, hit.entity) : null,
            origCad: (hit.selectType === 'cad' || hit.type === 'cad') ? JSON.parse(JSON.stringify(hit.entity)) : null,
            origSolid: (hit.selectType === 'solid' || hit.type === 'solid') ? JSON.parse(JSON.stringify(hit.entity)) : null,
            moved: false
          };
        } else {
          this.store.select(null, null);
          this.multiSelectedIds = [];
          this.marqueeRect = { x1: wp.x, y1: wp.y, x2: wp.x, y2: wp.y };
          this.dragState = { kind: 'marquee', startWorld: wp, moved: false };
        }
      } else {
        // Elevation modu
        const hit = this._hitTestElevation(wp.x, wp.y);
        if (hit) {
          this.store.select('module', hit.entity.id);
          this.store.pushHistory();
          this.dragState = {
            kind: 'move_elev_module',
            entityId: hit.entity.id,
            startWorld: wp,
            origAlong: hit.along,
            origZ: hit.entity.z || 0,
            moved: false
          };
        } else {
          this.dragState = { kind: 'pan', sx: e.clientX, sy: e.clientY, camX: this.cam.x, camY: this.cam.y };
        }
      }
    }

    _onPointerMove(e) {
      const rect = this.canvas.getBoundingClientRect();
      if (rect.width === 0) return;
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wp = this.screenToWorld(sx, sy);
      this.hoverWorld = wp;

      if (sx >= 0 && sx <= rect.width && sy >= 0 && sy <= rect.height) {
        this.store.ui.cursorWorld = { x: Math.round(wp.x), y: Math.round(wp.y) };
        const coordEl = document.getElementById('status-coords');
        if (coordEl) {
          coordEl.textContent = `X: ${Math.round(wp.x)} mm · Y: ${Math.round(wp.y)} mm`;
        }
      }

      if (this.wallDraft && this.store.ui.activeTool==='wall' && this.mode==='plan') {
        this._updateLinearDraft(this.wallDraft,wp);this.requestDraw();
      } else if(this.measureDraft && this.store.ui.activeTool==='measure' && this.mode==='plan'){
        this._updateLinearDraft(this.measureDraft,wp);this.requestDraw();
      } else if(this.guideDraft && this.store.ui.activeTool==='tape_guide' && this.mode==='plan'){
        this._updateLinearDraft(this.guideDraft,wp);this.requestDraw();
      } else if (this.cadDraft && this.mode === 'plan') {
        const anchor = { x: this.cadDraft.x1, y: this.cadDraft.y1 };
        const sp = this._snapPoint(wp.x, wp.y, anchor);
        this.cadDraft.x2 = sp.x;
        this.cadDraft.y2 = sp.y;
        if (this.cadDraft.typedDigits && (this.cadDraft.tool === 'line' || this.cadDraft.tool === 'polyline')) {
          this._applyTypedDraftLength(this.cadDraft, parseInt(this.cadDraft.typedDigits, 10));
        }
        this.requestDraw();
      } else if (this.mode === 'plan' && this.store.ui.activeTool !== 'select') {
        this._snapPoint(wp.x, wp.y, null);
        this.requestDraw();
      }

      if (!this.dragState) {
        if (this.mode === 'plan') {
          this.hoverHit = this._hitTestPlan(wp.x, wp.y);
          this.canvas.style.cursor = this.store.ui.autocadMode
            ? 'none'
            : (this.store.ui.activeTool !== 'select' ? 'crosshair' : (this.hoverHit ? 'move' : 'default'));
          if (this.store.ui.autocadMode || this.store.ui.activeTool === 'place_block') this.requestDraw();
        }
        if (this.store.ui.activeTool === 'door' || this.store.ui.activeTool === 'window' || this.store.ui.activeTool === 'column') {
          this.requestDraw();
        }
        return;
      }

      if (this.dragState.kind === 'pan') {
        const dx = e.clientX - this.dragState.sx;
        const dy = e.clientY - this.dragState.sy;
        this.cam.x = this.dragState.camX - dx / this.cam.scale;
        this.cam.y = this.dragState.camY - dy / this.cam.scale;
        this.requestDraw();
        return;
      }

      if (this.dragState.kind === 'marquee') {
        this.marqueeRect = {
          x1: this.dragState.startWorld.x,
          y1: this.dragState.startWorld.y,
          x2: wp.x,
          y2: wp.y
        };
        if (Math.hypot(wp.x - this.dragState.startWorld.x, wp.y - this.dragState.startWorld.y) > 8) {
          this.dragState.moved = true;
        }
        this.requestDraw();
        return;
      }

      const dxW = wp.x - this.dragState.startWorld.x;
      const dyW = wp.y - this.dragState.startWorld.y;
      if (Math.hypot(dxW, dyW) > 3) this.dragState.moved = true;

      if (this.dragState.kind === 'move_module') {
        const guides = [];
        this.store.mutate((proj) => {
          const mod = proj.modules.find((m) => m.id === this.dragState.entityId);
          if (!mod) return;
          mod.x = Math.round((this.dragState.origX + dxW)*10)/10;
          mod.y = Math.round((this.dragState.origY + dyW)*10)/10;
          if (this.store.ui.snapEnabled) {
            global.ADekoGeometry.snapModule(mod, proj);
            // Modülün 4 köşesini ölçü çizgisi baş/bitiş noktalarına ve duvar köşelerine mıknatısla
            const snapR = Math.max(95, 12 / Math.max(0.05, this.cam.scale));
            const targets = [];
            for (const dim of proj.dimensions || []) {
              targets.push({ x: Math.round(dim.x1), y: Math.round(dim.y1) });
              targets.push({ x: Math.round(dim.x2), y: Math.round(dim.y2) });
            }
            for (const w of proj.walls || []) {
              const wm = global.ADekoGeometry.wallMetrics(w);
              const ht = (w.thickness || 150) / 2;
              targets.push(
                { x: Math.round(w.x1 + wm.nx * ht), y: Math.round(w.y1 + wm.ny * ht) },
                { x: Math.round(w.x2 + wm.nx * ht), y: Math.round(w.y2 + wm.ny * ht) },
                { x: w.x1, y: w.y1 },
                { x: w.x2, y: w.y2 }
              );
            }
            const poly = [
              ...global.ADekoGeometry.getModuleFootprintPoly(mod),
              { x: mod.x, y: mod.y }
            ];
            let bestDist = snapR;
            let bestDx = 0;
            let bestDy = 0;
            let bestPt = null;
            for (const corner of poly) {
              for (const pt of targets) {
                const d = Math.hypot(pt.x - corner.x, pt.y - corner.y);
                if (d < bestDist) {
                  bestDist = d;
                  bestDx = Math.round(pt.x - corner.x);
                  bestDy = Math.round(pt.y - corner.y);
                  bestPt = pt;
                }
              }
            }
            if (bestPt) {
              mod.x += bestDx;
              mod.y += bestDy;
              this.activeSnapMarker = { x: bestPt.x, y: bestPt.y, kind: 'endpoint' };
              this.trackingGuides = [
                { x1: bestPt.x - 1000, y1: bestPt.y, x2: bestPt.x + 1000, y2: bestPt.y, ref: bestPt },
                { x1: bestPt.x, y1: bestPt.y - 1000, x2: bestPt.x, y2: bestPt.y + 1000, ref: bestPt }
              ];
            } else {
              this.activeSnapMarker = null;
              this.trackingGuides = [];
            }
          }
          const myBB = global.ADekoGeometry.getModuleAABB(mod);
          for (const other of proj.modules || []) {
            if (other.id === mod.id || other.isDecor) continue;
            const ob = global.ADekoGeometry.getModuleAABB(other);
            if (Math.abs(myBB.minX - ob.minX) <= 22) {
              mod.x += Math.round(ob.minX - myBB.minX);
              guides.push({ x1: ob.minX, y1: Math.min(myBB.minY, ob.minY) - 120, x2: ob.minX, y2: Math.max(myBB.maxY, ob.maxY) + 120 });
            } else if (Math.abs(myBB.maxX - ob.maxX) <= 22) {
              mod.x += Math.round(ob.maxX - myBB.maxX);
              guides.push({ x1: ob.maxX, y1: Math.min(myBB.minY, ob.minY) - 120, x2: ob.maxX, y2: Math.max(myBB.maxY, ob.maxY) + 120 });
            }
            if (Math.abs(myBB.minY - ob.minY) <= 22) {
              mod.y += Math.round(ob.minY - myBB.minY);
              guides.push({ x1: Math.min(myBB.minX, ob.minX) - 120, y1: ob.minY, x2: Math.max(myBB.maxX, ob.maxX) + 120, y2: ob.minY });
            } else if (Math.abs(myBB.maxY - ob.maxY) <= 22) {
              mod.y += Math.round(ob.maxY - myBB.maxY);
              guides.push({ x1: Math.min(myBB.minX, ob.minX) - 120, y1: ob.maxY, x2: Math.max(myBB.maxX, ob.maxX) + 120, y2: ob.maxY });
            }
          }
          // Ölçü çizgisi başlangıç/bitiş noktası snap vurgusu
          this.activeSnapMarker = null;
          const mPoly = global.ADekoGeometry.getModuleFootprintPoly(mod);
          for (const dim of proj.dimensions || []) {
            for (const pt of [{ x: dim.x1, y: dim.y1 }, { x: dim.x2, y: dim.y2 }]) {
              if (mPoly.some((c) => Math.hypot(c.x - pt.x, c.y - pt.y) <= 18)) {
                this.activeSnapMarker = { x: Math.round(pt.x), y: Math.round(pt.y), kind: 'endpoint' };
                guides.push({ x1: pt.x - 600, y1: pt.y, x2: pt.x + 600, y2: pt.y });
                guides.push({ x1: pt.x, y1: pt.y - 600, x2: pt.x, y2: pt.y + 600 });
              }
            }
          }
        }, { history: false, reason: 'drag_module' });
        this.alignGuides = guides;
      } else if (this.dragState.kind === 'move_column') {
        this.store.mutate((proj) => {
          const col = proj.columns.find((c) => c.id === this.dragState.entityId);
          if (!col) return;
          col.x = Math.round((this.dragState.origX + dxW)*10)/10;
          col.y = Math.round((this.dragState.origY + dyW)*10)/10;
        }, { history: false, reason: 'drag_column' });
      } else if (this.dragState.kind === 'move_opening') {
        this.store.mutate((proj) => {
          const op = proj.openings.find((o) => o.id === this.dragState.entityId);
          if (!op) return;
          const wall = proj.walls.find((w) => w.id === op.wallId);
          if (!wall) return;
          const wm = global.ADekoGeometry.wallMetrics(wall);
          const projAlong = dxW * wm.tx + dyW * wm.ty;
          op.offsetMm = Math.max(50, Math.min(wm.len - op.widthMm - 50, Math.round((this.dragState.origOffset + projAlong)*10)/10));
        }, { history: false, reason: 'drag_opening' });
      } else if (this.dragState.kind === 'move_wall' && this.dragState.origWall) {
        const ow = this.dragState.origWall;
        const sx = Math.round(dxW / 25) * 25;
        const sy = Math.round(dyW / 25) * 25;
        this.store.mutate((proj) => {
          const w = proj.walls.find((x) => x.id === this.dragState.entityId);
          if (!w) return;
          w.x1 = ow.x1 + sx;
          w.y1 = ow.y1 + sy;
          w.x2 = ow.x2 + sx;
          w.y2 = ow.y2 + sy;
        }, { history: false, reason: 'drag_wall' });
      } else if ((this.dragState.kind === 'move_wall_grip_1' || this.dragState.kind === 'move_wall_grip_2') && this.dragState.origWall) {
        const ow = this.dragState.origWall;
        const isFirst = this.dragState.kind === 'move_wall_grip_1';
        const anchor = isFirst ? { x: ow.x2, y: ow.y2 } : { x: ow.x1, y: ow.y1 };
        const sp = this._snapPoint(wp.x, wp.y, anchor);
        this.store.mutate((proj) => {
          const w = proj.walls.find((x) => x.id === this.dragState.entityId);
          if (!w) return;
          if (isFirst) { w.x1 = sp.x; w.y1 = sp.y; }
          else { w.x2 = sp.x; w.y2 = sp.y; }
        }, { history: false, reason: 'drag_wall_grip' });
      } else if (this.dragState.kind === 'move_dimension' && this.dragState.origDim) {
        const od = this.dragState.origDim;
        const sx = Math.round(dxW / 25) * 25;
        const sy = Math.round(dyW / 25) * 25;
        this.store.mutate((proj) => {
          const dim = (proj.dimensions || []).find((x) => x.id === this.dragState.entityId);
          if (!dim || dim.link) return;
          dim.x1 = od.x1 + sx;
          dim.y1 = od.y1 + sy;
          dim.x2 = od.x2 + sx;
          dim.y2 = od.y2 + sy;
        }, { history: false, reason: 'drag_dim' });
      } else if ((this.dragState.kind === 'move_dim_grip_1' || this.dragState.kind === 'move_dim_grip_2') && this.dragState.origDim) {
        const od = this.dragState.origDim;
        const isFirst = this.dragState.kind === 'move_dim_grip_1';
        const anchor = isFirst ? { x: od.x2, y: od.y2 } : { x: od.x1, y: od.y1 };
        const sp = this._snapPoint(wp.x, wp.y, anchor);
        this.store.mutate((proj) => {
          const dim = (proj.dimensions || []).find((x) => x.id === this.dragState.entityId);
          if (!dim || dim.link) return;
          if (isFirst) { dim.x1 = sp.x; dim.y1 = sp.y; }
          else { dim.x2 = sp.x; dim.y2 = sp.y; }
        }, { history: false, reason: 'drag_dim_grip' });
      } else if (this.dragState.kind === 'move_light') {
        this.store.mutate((proj) => {
          const l = (proj.lights || []).find((x) => x.id === this.dragState.entityId);
          if (!l) return;
          l.x = Math.round((this.dragState.origX + dxW)*10)/10;
          l.y = Math.round((this.dragState.origY + dyW)*10)/10;
        }, { history: false, reason: 'drag_light' });
      } else if (this.dragState.kind === 'move_cad' && this.dragState.origCad) {
        const oc = this.dragState.origCad;
        const sx = Math.round(dxW / 25) * 25;
        const sy = Math.round(dyW / 25) * 25;
        this.store.mutate((proj) => {
          const ent = (proj.cadEntities || []).find((x) => x.id === this.dragState.entityId);
          if (!ent) return;
          if (ent.type === 'line' || ent.type === 'rect') {
            ent.x1 = oc.x1 + sx; ent.y1 = oc.y1 + sy;
            ent.x2 = oc.x2 + sx; ent.y2 = oc.y2 + sy;
          } else if (ent.type === 'circle' || ent.type === 'arc') {
            ent.cx = oc.cx + sx; ent.cy = oc.cy + sy;
          } else if (ent.type === 'text' || ent.type === 'block') {
            ent.x = oc.x + sx; ent.y = oc.y + sy;
          } else if (ent.type === 'polyline' && Array.isArray(oc.points)) {
            ent.points = oc.points.map((p) => ({ x: p.x + sx, y: p.y + sy }));
          } else if (ent.type === 'hatch' && Array.isArray(oc.polygon)) {
            ent.polygon = oc.polygon.map((p) => ({ x: p.x + sx, y: p.y + sy }));
          }
        }, { history: false, reason: 'drag_cad' });
      } else if (this.dragState.kind === 'move_solid' && this.dragState.origSolid) {
        const os = this.dragState.origSolid;
        const sx = Math.round(dxW / 25) * 25;
        const sy = Math.round(dyW / 25) * 25;
        this.store.mutate((proj) => {
          const s = (proj.solids || []).find((x) => x.id === this.dragState.entityId);
          if (!s) return;
          s.polygon = (os.polygon || []).map((p) => ({ x: p.x + sx, y: p.y + sy }));
          s.cutouts = (os.cutouts || []).map((c) => c.map((p) => ({ x: p.x + sx, y: p.y + sy })));
        }, { history: false, reason: 'drag_solid' });
      } else if (this.dragState.kind === 'move_elev_module') {
        this.store.mutate((proj) => {
          const mod = proj.modules.find((m) => m.id === this.dragState.entityId);
          const wall = this._getElevationWall();
          if (!mod || !wall) return;
          const wm = global.ADekoGeometry.wallMetrics(wall);
          const halfT = (wall.thickness || 150) / 2;
          const ix1 = wall.x1 + wm.nx * halfT;
          const iy1 = wall.y1 + wm.ny * halfT;
          const nextAlong = Math.max(mod.w / 2, Math.min(wm.len - mod.w / 2, Math.round((this.dragState.origAlong + dxW)*10)/10));
          mod.x = Math.round(ix1 + wm.tx * nextAlong);
          mod.y = Math.round(iy1 + wm.ty * nextAlong);
          mod.z = Math.max(0, Math.min((wall.height || 2700) - mod.h, Math.round((this.dragState.origZ - dyW)*10)/10));
        }, { history: false, reason: 'drag_elev' });
      }
    }

    _onPointerUp(e) {
      if (e && e.pointerId != null) {
        try { this.canvas.releasePointerCapture(e.pointerId); } catch (_e) {}
      }
      if (this.dragState && this.dragState.kind === 'marquee' && this.marqueeRect) {
        const minX = Math.min(this.marqueeRect.x1, this.marqueeRect.x2);
        const maxX = Math.max(this.marqueeRect.x1, this.marqueeRect.x2);
        const minY = Math.min(this.marqueeRect.y1, this.marqueeRect.y2);
        const maxY = Math.max(this.marqueeRect.y1, this.marqueeRect.y2);
        if (this.dragState.moved) {
          const hits = (this.store.project.modules || []).filter((m) => {
            const bb = global.ADekoGeometry.getModuleAABB(m);
            return bb.maxX >= minX && bb.minX <= maxX && bb.maxY >= minY && bb.minY <= maxY;
          });
          this.multiSelectedIds = hits.map((m) => m.id);
          if (hits.length === 1) {
            this.store.select('module', hits[0].id);
          } else if (hits.length > 1) {
            this.store.select('module', hits[0].id);
            const hint = document.getElementById('status-hint');
            if (hint) hint.textContent = `${hits.length} modül pencere seçimiyle seçildi (Del ile toplu silebilirsiniz).`;
          }
        }
        this.marqueeRect = null;
        this.requestDraw();
      }
      if (this.dragState && this.dragState.kind === 'move_module' && this.dragState.moved) {
        const mod = (this.store.project.modules || []).find((m) => m.id === this.dragState.entityId);
        if (mod) {
          this.store.ui.lastMoveInfo = {
            moduleId: mod.id,
            dx: mod.x - this.dragState.origX,
            dy: mod.y - this.dragState.origY
          };
        }
      }
      if (this.dragState && this.dragState.kind.startsWith('move_') && !this.dragState.moved && !this.dragState.wasCtrlCopy) {
        // Sürükleme yapılmadıysa boşuna eklenen history'yi geri al
        this.store.undoStack.pop();
      }
      this.alignGuides = [];
      this.trackingGuides = [];
      this.activeSnapMarker = null;
      this.dragState = null;
      this.requestDraw();
    }

    _onWheel(e) {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const before = this.screenToWorld(sx, sy);
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      this.cam.scale = Math.max(0.03, Math.min(1.5, this.cam.scale * factor));
      const after = this.screenToWorld(sx, sy);
      this.cam.x += before.x - after.x;
      this.cam.y += before.y - after.y;
      this.requestDraw();
    }

    _onDblClick(e) {
      const rect = this.canvas.getBoundingClientRect();
      const wp = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      const hit = this.mode === 'plan' ? this._hitTestPlan(wp.x, wp.y) : this._hitTestElevation(wp.x, wp.y);
      if (hit && hit.type === 'module') {
        this.store.mutate((proj) => {
          const m = proj.modules.find((x) => x.id === hit.entity.id);
          if (m) m.openAngle = (m.openAngle || 0) > 10 ? 0 : 65;
        }, { history: false, reason: 'dblclick_open' });
      } else if (hit && hit.type === 'wall' && this.mode === 'plan') {
        const wm = global.ADekoGeometry.wallMetrics(hit.entity);
        const val = window.prompt(`${hit.entity.name || 'Duvar'} uzunluğunu (mm) girin:`, String(Math.round(wm.len)));
        const newLen = Number(val);
        if (val !== null && newLen >= 300) {
          this.store.mutate((proj) => {
            const w = proj.walls.find((x) => x.id === hit.entity.id);
            if (!w) return;
            w.x2 = Math.round(w.x1 + wm.tx * newLen);
            w.y2 = Math.round(w.y1 + wm.ty * newLen);
          }, { reason: 'wall_inline_len' });
        }
      }
    }

    _onRightClick(e) {
      e.preventDefault();
      if (this.cadDraft) {
        if (this.cadDraft.tool === 'polyline' && this.cadDraft.points.length >= 2) {
          this.store.addCadEntity({ type: 'polyline', points: this.cadDraft.points.slice(), closed: false });
        }
        this.cadDraft = null;
        this.store.setUI({ activeTool: 'select' });
        this.requestDraw();
        return;
      }
      if (this.wallDraft) {
        this.wallDraft = null;
        this.store.setUI({ activeTool: 'select' });
        this.requestDraw();
        return;
      }
      const rect = this.canvas.getBoundingClientRect();
      const wp = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      const hit = this.mode === 'plan' ? this._hitTestPlan(wp.x, wp.y) : this._hitTestElevation(wp.x, wp.y);
      if (hit && hit.type === 'module') {
        this.store.select('module', hit.entity.id);
        if (this._onContextMenu) {
          this._onContextMenu(e.clientX, e.clientY, hit.entity);
        }
      } else if (this.mode === 'plan' && global.BudekaAutoCAD?.openContextMenu) {
        if (hit && hit.type === 'cad') {
          this.store.select('cad', hit.entity.id);
          global.BudekaAutoCAD.openContextMenu(e.clientX, e.clientY, hit.entity, global.BUDEKAAppInstance, this.store);
        } else if (!hit) {
          global.BudekaAutoCAD.openContextMenu(e.clientX, e.clientY, null, global.BUDEKAAppInstance, this.store);
        }
      }
    }

    setContextMenuHandler(fn) {
      this._onContextMenu = fn;
    }

    _findClosestWallPoint(wx, wy) {
      let best = null;
      let bestDist = 750;
      for (const wall of this.store.project.walls || []) {
        const wm = global.ADekoGeometry.wallMetrics(wall);
        const res = global.ADekoGeometry.pointToSegmentDist(wx, wy, wall.x1, wall.y1, wall.x2, wall.y2);
        if (res.dist < bestDist) {
          bestDist = res.dist;
          best = { wall, wm, along: res.t * wm.len, len: wm.len };
        }
      }
      return best;
    }

    requestDraw() {
      if (this._rafPending) return;
      this._rafPending = true;
      requestAnimationFrame(() => {
        this._rafPending = false;
        this.draw();
      });
    }

    draw() {
      const c = this.canvas;
      let w = this._viewW;
      let h = this._viewH;
      if (!w || !h) {
        const rect = c.getBoundingClientRect();
        w = Math.max(100, Math.floor(rect.width));
        h = Math.max(100, Math.floor(rect.height));
        this._viewW = w;
        this._viewH = h;
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (c.width !== w * dpr || c.height !== h * dpr) {
        c.width = w * dpr;
        c.height = h * dpr;
      }
      const ctx = this.ctx;
      this._labelBounds=[];
      ctx.save();
      ctx.scale(dpr, dpr);
      const isAcad = !!this.store.ui.autocadMode && this.mode === 'plan';
      ctx.fillStyle = isAcad ? '#212830' : '#FFFFFF';
      ctx.fillRect(0, 0, w, h);

      ctx.translate(w / 2, h / 2);
      ctx.scale(this.cam.scale, this.cam.scale);
      ctx.translate(-this.cam.x, -this.cam.y);

      if (this.store.ui.showGrid) {
        this._drawGrid(ctx, w, h);
      }
      if (this.mode === 'elevation') {
        this._drawElevation(ctx);
      } else {
        this._drawPlan(ctx);
      }
      ctx.restore();

      if (isAcad) {
        this._drawAutocadOverlay(ctx, dpr, w, h);
      }
    }

    _drawAutocadOverlay(ctx, dpr, w, h) {
      ctx.save();
      ctx.scale(dpr, dpr);
      // 1. Sol Alt AutoCAD UCS İkonu (X Kırmızı / Y Yeşil)
      const ux = 26, uy = h - 26, uLen = 30;
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = '#E5484D';
      ctx.beginPath(); ctx.moveTo(ux, uy); ctx.lineTo(ux + uLen, uy); ctx.stroke();
      ctx.strokeStyle = '#30A46C';
      ctx.beginPath(); ctx.moveTo(ux, uy); ctx.lineTo(ux, uy - uLen); ctx.stroke();
      ctx.strokeStyle = '#94A3B8';
      ctx.strokeRect(ux - 3, uy - 3, 6, 6);
      ctx.font = '700 10px sans-serif';
      ctx.fillStyle = '#E5484D';
      ctx.fillText('X', ux + uLen + 4, uy + 3);
      ctx.fillStyle = '#30A46C';
      ctx.fillText('Y', ux - 3, uy - uLen - 6);

      // 2. Sonsuz AutoCAD Artı İmleci (Crosshair) + Pickbox
      if (this.hoverWorld) {
        const sp = this.worldToScreen(this.hoverWorld.x, this.hoverWorld.y);
        if (sp.x >= 0 && sp.x <= w && sp.y >= 0 && sp.y <= h) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, Math.round(sp.y) + 0.5);
          ctx.lineTo(w, Math.round(sp.y) + 0.5);
          ctx.moveTo(Math.round(sp.x) + 0.5, 0);
          ctx.lineTo(Math.round(sp.x) + 0.5, h);
          ctx.stroke();
          if (this.store.ui.activeTool === 'select') {
            ctx.strokeStyle = '#FFFFFF';
            ctx.strokeRect(Math.round(sp.x) - 5, Math.round(sp.y) - 5, 10, 10);
          }
        }
      }
      ctx.restore();
    }

    _drawGrid(ctx, cw, ch) {
      const halfW = (cw / 2) / this.cam.scale;
      const halfH = (ch / 2) / this.cam.scale;
      const x0 = Math.floor((this.cam.x - halfW) / 500) * 500;
      const x1 = Math.ceil((this.cam.x + halfW) / 500) * 500;
      const y0 = Math.floor((this.cam.y - halfH) / 500) * 500;
      const y1 = Math.ceil((this.cam.y + halfH) / 500) * 500;

      const isAcad = !!this.store.ui.autocadMode && this.mode === 'plan';
      if (isAcad) {
        const step = this.cam.scale > 0.11 ? 250 : 500;
        const major = 1000;
        ctx.lineWidth = 1 / this.cam.scale;
        for (let x = x0; x <= x1; x += step) {
          ctx.strokeStyle = (x % major === 0) ? '#364250' : '#2A333E';
          ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
        }
        for (let y = y0; y <= y1; y += step) {
          ctx.strokeStyle = (y % major === 0) ? '#364250' : '#2A333E';
          ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x1, y); ctx.stroke();
        }
        // Orijin X (Kırmızı) & Y (Yeşil) Eksenleri
        ctx.strokeStyle = 'rgba(229, 72, 77, 0.55)';
        ctx.beginPath(); ctx.moveTo(x0, 0); ctx.lineTo(x1, 0); ctx.stroke();
        ctx.strokeStyle = 'rgba(48, 164, 108, 0.55)';
        ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(0, y1); ctx.stroke();
        return;
      }

      // ADeko 17 Pro Noktalı CAD Izgarası (Dot Grid)
      const step = this.cam.scale > 0.11 ? 250 : 500;
      const dotSize = 1.6 / this.cam.scale;
      ctx.fillStyle = '#CBD5E1';
      for (let x = x0; x <= x1; x += step) {
        for (let y = y0; y <= y1; y += step) {
          ctx.fillRect(x - dotSize / 2, y - dotSize / 2, dotSize, dotSize);
        }
      }

      // Orijin artısı
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 1.2 / this.cam.scale;
      ctx.beginPath();
      ctx.moveTo(-140, 0); ctx.lineTo(140, 0);
      ctx.moveTo(0, -140); ctx.lineTo(0, 140);
      ctx.stroke();
    }

    _drawPlan(ctx) {
      const proj = this.store.project;
      const ui = this.store.ui;
      const px = 1 / this.cam.scale;
      const layerVis = (id) => this.store.isLayerVisible(id);

      // 1. Otomatik Algılanan Kapalı Odalar (Mahal Poligonu + m²)
      const rooms = this.store.rooms || [];
      if (rooms.length) {
        for (const room of rooms) {
          if (!room.polygon || room.polygon.length < 3) continue;
          ctx.save();
          ctx.fillStyle = ui.autocadMode ? 'rgba(255, 255, 255, 0.03)' : '#FAFAF8';
          ctx.beginPath();
          ctx.moveTo(room.polygon[0].x, room.polygon[0].y);
          for (let i = 1; i < room.polygon.length; i++) {
            ctx.lineTo(room.polygon[i].x, room.polygon[i].y);
          }
          ctx.closePath();
          ctx.fill();
          const cfg=proj.roomMeta?.[room.id]?.tile;
          if(cfg&&room.netPolygon&&global.BudekaTiles){try{const plan=global.BudekaTiles.layout(room.netPolygon,cfg);ctx.fillStyle=cfg.groutColor;ctx.fill();ctx.fillStyle=cfg.color;for(const cell of plan.cells){const p=cell.polygon;ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))ctx.lineTo(q.x,q.y);ctx.closePath();ctx.fill();}}catch(_e){/* invalid geometry: leave uncoated */}}
          if (layerVis('dimensions')) {
            ctx.fillStyle = ui.autocadMode ? 'rgba(203, 213, 225, 0.82)' : 'rgba(15, 23, 42, 0.72)';
            ctx.font = `700 ${11 * px}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText(`${room.name} (${room.netAreaM2==null?'net alan belirsiz':room.netAreaM2.toFixed(2)+' m² net'})`, room.centroid.x, room.centroid.y);
          }
          ctx.restore();
        }
      } else if (proj.walls && proj.walls.length >= 2) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const w of proj.walls) {
          minX = Math.min(minX, w.x1, w.x2);
          minY = Math.min(minY, w.y1, w.y2);
          maxX = Math.max(maxX, w.x1, w.x2);
          maxY = Math.max(maxY, w.y1, w.y2);
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(minX, minY, maxX - minX, maxY - minY);
      }

      // 1b. 2D CAD Tarama (Hatch) Katmanı (mobilyaların altında)
      if (layerVis('cad2d')) {
        for (const ent of proj.cadEntities || []) {
          if (ent.type === 'hatch' && Array.isArray(ent.polygon) && ent.polygon.length >= 3) {
            this._drawCadHatch(ctx, ent, px, ui.selectedType === 'cad' && ui.selectedId === ent.id);
          }
        }
      }

      // 2. Duvarlar (Gönyeli köşe birleşimli net çokgen veya yay kavisli segmentler)
      if (layerVis('walls')) {
        const allWalls = proj.walls || [];
        for (const baseWall of allWalls) {
        const isSel = ui.selectedType === 'wall' && ui.selectedId === baseWall.id;
        const segs = global.ADekoGeometry.getWallSegments(baseWall);
        const rs = baseWall.renoStatus || 'existing';
        const poly = segs.length === 1 && global.ADekoGeometry.computeWallPolygon
          ? global.ADekoGeometry.computeWallPolygon(baseWall, allWalls)
          : null;

        if (poly) {
          ctx.save();
          if (rs === 'demolish') {
            ctx.fillStyle = isSel ? '#FCA5A5' : '#FEE2E2';
            ctx.strokeStyle = '#DC2626';
            ctx.lineWidth = 2 * px;
            ctx.setLineDash([8 * px, 5 * px]);
          } else if (rs === 'new_wall') {
            ctx.fillStyle = isSel ? '#10B981' : '#059669';
            ctx.strokeStyle = '#064E3B';
            ctx.lineWidth = 1.8 * px;
          } else {
            ctx.fillStyle = isSel ? '#1D4ED8' : '#334155';
            ctx.strokeStyle = isSel ? '#60A5FA' : '#0F172A';
            ctx.lineWidth = 1.5 * px;
          }
          ctx.beginPath();
          ctx.moveTo(poly.out1.x, poly.out1.y);
          ctx.lineTo(poly.out2.x, poly.out2.y);
          ctx.lineTo(poly.in2.x, poly.in2.y);
          ctx.lineTo(poly.in1.x, poly.in1.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.restore();
        } else {
          for (const wall of segs) {
            const wm = global.ADekoGeometry.wallMetrics(wall);
            const halfT = (wall.thickness || 150) / 2;
            ctx.save();
            ctx.translate(wall.x1, wall.y1);
            ctx.rotate(Math.atan2(wm.dy, wm.dx));
            if (rs === 'demolish') {
              ctx.fillStyle = isSel ? '#FCA5A5' : '#FEE2E2';
              ctx.strokeStyle = '#DC2626';
              ctx.lineWidth = 2 * px;
              ctx.fillRect(0, -halfT, wm.len, wall.thickness || 150);
              ctx.setLineDash([8 * px, 5 * px]);
              ctx.strokeRect(0, -halfT, wm.len, wall.thickness || 150);
              ctx.setLineDash([]);
            } else if (rs === 'new_wall') {
              ctx.fillStyle = isSel ? '#10B981' : '#059669';
              ctx.strokeStyle = '#064E3B';
              ctx.lineWidth = 1.8 * px;
              ctx.fillRect(0, -halfT, wm.len, wall.thickness || 150);
              ctx.strokeRect(0, -halfT, wm.len, wall.thickness || 150);
            } else {
              ctx.fillStyle = isSel ? '#1D4ED8' : '#334155';
              ctx.strokeStyle = isSel ? '#60A5FA' : '#0F172A';
              ctx.lineWidth = 1.5 * px;
              ctx.fillRect(0, -halfT, wm.len, wall.thickness || 150);
              ctx.strokeRect(0, -halfT, wm.len, wall.thickness || 150);
            }
            ctx.restore();
          }
        }

        if (ui.showDimensions) {
          const wm = global.ADekoGeometry.wallMetrics(baseWall);
          const halfT = (baseWall.thickness || 150) / 2;
          ctx.save();
          ctx.translate(baseWall.x1, baseWall.y1);
          ctx.rotate(Math.atan2(wm.dy, wm.dx));
          ctx.translate(wm.len / 2, -halfT - 12 * px);
          const ang = Math.atan2(wm.dy, wm.dx);
          if (ang > Math.PI / 2 || ang < -Math.PI / 2) {
            ctx.rotate(Math.PI);
            ctx.translate(0, 8 * px);
          }
          ctx.fillStyle = '#1E293B';
          ctx.font = `600 ${Math.max(10, 11 * px)}px sans-serif`;
          ctx.textAlign = 'center';
          const slopeTxt = (baseWall.heightStartMm && baseWall.heightEndMm && baseWall.heightStartMm !== baseWall.heightEndMm)
            ? ` · Eğim ${baseWall.heightStartMm}→${baseWall.heightEndMm}`
            : '';
          const renoTxt = baseWall.renoStatus === 'demolish' ? ' · YIKILACAK' : (baseWall.renoStatus === 'new_wall' ? ' · YENİ DUVAR' : '');
          if (baseWall.renoStatus === 'demolish') ctx.fillStyle = '#B91C1C';
          else if (baseWall.renoStatus === 'new_wall') ctx.fillStyle = '#065F46';
          const lenTxt = poly && Math.abs(poly.inLen - wm.len) > 2
            ? `${Math.round(poly.inLen * 10) / 10} mm iç · ${Math.round(wm.len * 10) / 10} aks`
            : `${Math.round(wm.len * 10) / 10} mm aks`;
          this._smartLabel(ctx, `${baseWall.name || 'Duvar'} (${lenTxt}${slopeTxt}${renoTxt})`, 0, 0, { optional: true });
          ctx.restore();
        }
      }
      }

      // 3. Kapı & Pencere Açıklıkları
      if (layerVis('walls')) {
      for (const op of proj.openings || []) {
        const wall = (proj.walls || []).find((w) => w.id === op.wallId);
        if (!wall) continue;
        const wm = global.ADekoGeometry.wallMetrics(wall);
        const halfT = (wall.thickness || 150) / 2;
        const isSel = ui.selectedType === 'opening' && ui.selectedId === op.id;

        ctx.save();
        ctx.translate(wall.x1, wall.y1);
        ctx.rotate(Math.atan2(wm.dy, wm.dx));
        // Duvar boşluğu
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(op.offsetMm, -halfT - 2, op.widthMm, (wall.thickness || 150) + 4);
        ctx.strokeStyle = isSel ? '#2563EB' : '#0284C7';
        ctx.lineWidth = (isSel ? 2.5 : 1.5) * px;

        if (op.type === 'door') {
          const isRight = op.hingeSide === 'R';
          const isOut = !!op.swingOut;
          const hx = isRight ? (op.offsetMm + op.widthMm) : op.offsetMm;
          const hy = isOut ? -halfT : halfT;
          const leafY = isOut ? (hy - op.widthMm) : hy;
          ctx.strokeRect(isRight ? hx - 45 : hx, isOut ? hy - op.widthMm : -halfT, 45, op.widthMm);
          ctx.beginPath();
          ctx.setLineDash([6 * px, 4 * px]);
          if (!isRight && !isOut) ctx.arc(hx, hy, op.widthMm, 0, Math.PI / 2);
          else if (isRight && !isOut) ctx.arc(hx, hy, op.widthMm, Math.PI / 2, Math.PI);
          else if (!isRight && isOut) ctx.arc(hx, hy, op.widthMm, -Math.PI / 2, 0);
          else ctx.arc(hx, hy, op.widthMm, Math.PI, Math.PI * 1.5);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(hx, hy);
          ctx.lineTo(hx, isOut ? hy - op.widthMm : hy + op.widthMm);
          ctx.stroke();
        } else {
          // Pencere çift cam çizgisi
          ctx.fillStyle = '#E0F2FE';
          ctx.fillRect(op.offsetMm, -halfT + 20, op.widthMm, (wall.thickness || 150) - 40);
          ctx.strokeRect(op.offsetMm, -halfT + 20, op.widthMm, (wall.thickness || 150) - 40);
          ctx.beginPath();
          ctx.moveTo(op.offsetMm, 0);
          ctx.lineTo(op.offsetMm + op.widthMm, 0);
          ctx.stroke();
        }
        ctx.restore();
      }
      }

      // 4. Kolonlar
      if (layerVis('walls')) {
      for (const col of proj.columns || []) {
        const isSel = ui.selectedType === 'column' && ui.selectedId === col.id;
        ctx.save();
        ctx.fillStyle = isSel ? '#BFDBFE' : '#CBD5E1';
        ctx.strokeStyle = isSel ? '#1D4ED8' : '#334155';
        ctx.lineWidth = 2 * px;
        ctx.fillRect(col.x, col.y, col.w, col.d);
        ctx.strokeRect(col.x, col.y, col.w, col.d);
        // Çapraz tarama çizgisi
        ctx.beginPath();
        ctx.moveTo(col.x, col.y); ctx.lineTo(col.x + col.w, col.y + col.d);
        ctx.moveTo(col.x + col.w, col.y); ctx.lineTo(col.x, col.y + col.d);
        ctx.stroke();
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 ${11 * px}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(col.label || 'KOLON', col.x + col.w / 2, col.y + col.d / 2 + 4 * px);
        ctx.restore();
      }
      }

      // 4b. 3D Mimari Katılar & Asma Tavanlar (2D Plan İzdüşümü)
      for (const sol of proj.solids || []) {
        if (!layerVis(sol.layer || 'solids')) continue;
        if (!sol.polygon || sol.polygon.length < 3) continue;
        const isSel = ui.selectedType === 'solid' && ui.selectedId === sol.id;
        ctx.save();
        const isCeil = sol.kind === 'drop_ceiling' || sol.layer === 'ceiling';
        ctx.fillStyle = isSel ? 'rgba(124, 58, 237, 0.22)' : (isCeil ? 'rgba(14, 116, 144, 0.08)' : 'rgba(124, 58, 237, 0.14)');
        ctx.strokeStyle = isSel ? '#6D28D9' : (isCeil ? '#0E7490' : '#7C3AED');
        ctx.lineWidth = (isSel ? 2.4 : 1.6) * px;
        if (isCeil) ctx.setLineDash([8 * px, 5 * px]);
        ctx.beginPath();
        ctx.moveTo(sol.polygon[0].x, sol.polygon[0].y);
        for (let i = 1; i < sol.polygon.length; i++) ctx.lineTo(sol.polygon[i].x, sol.polygon[i].y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        for (const hole of sol.cutouts || []) {
          if (hole.length < 3) continue;
          ctx.beginPath();
          ctx.moveTo(hole[0].x, hole[0].y);
          for (let i = 1; i < hole.length; i++) ctx.lineTo(hole[i].x, hole[i].y);
          ctx.closePath();
          ctx.stroke();
        }
        const pm = global.ADekoGeometry.polygonMetrics(sol.polygon);
        ctx.setLineDash([]);
        ctx.fillStyle = isCeil ? '#0E7490' : '#5B21B6';
        ctx.font = `700 ${9.5 * px}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`${sol.name || '3D Katı'} (H:${sol.heightMm}mm)`, pm.centroid.x, pm.centroid.y + 14 * px);
        ctx.restore();
      }

      // 5. Alt & Boy Modüller (Z < 1000)
      const lowerMods = layerVis('modules') ? (proj.modules || []).filter((m) => (m.z || 0) < 1000) : [];
      const upperMods = layerVis('modules') ? (proj.modules || []).filter((m) => (m.z || 0) >= 1000) : [];

      for (const m of lowerMods) {
        this._drawModulePlan(ctx, m, false);
      }

      // 6. Otomatik Tezgah Çerçevesi + Gönye Ek Yerleri
      if (proj.globalStyle && proj.globalStyle.autoCountertop !== false) {
        for (const ct of this.store.assemblies.countertops || []) {
          ctx.save();
          ctx.translate(ct.x, ct.y);
          ctx.rotate((ct.rotDeg || 0) * Math.PI / 180);
          ctx.strokeStyle = 'rgba(14, 116, 144, 0.55)';
          ctx.lineWidth = 1.5 * px;
          ctx.strokeRect(-ct.w / 2, 0, ct.w, ct.d);
          ctx.restore();
        }
        for (const seam of this.store.assemblies.miterSeams || []) {
          ctx.save();
          ctx.strokeStyle = '#0E7490';
          ctx.lineWidth = 1.6 * px;
          ctx.setLineDash([6 * px, 4 * px]);
          ctx.beginPath();
          ctx.moveTo(seam.x1, seam.y1);
          ctx.lineTo(seam.x2, seam.y2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7. Üst Modüller (kesikli CAD hattı ve yarı saydam dolgu)
      for (const m of upperMods) {
        this._drawModulePlan(ctx, m, true);
      }

      // 7b. Tesisat & Elektrik Priz Sembolleri (MEP)
      if (layerVis('mep')) {
      for (const mp of proj.mepPoints || []) {
        const wall = (proj.walls || []).find((w) => w.id === mp.wallId);
        if (!wall) continue;
        const wm = global.ADekoGeometry.wallMetrics(wall);
        const halfT = (wall.thickness || 150) / 2;
        const mx = wall.x1 + wm.nx * (halfT + 42) + wm.tx * mp.offsetMm;
        const my = wall.y1 + wm.ny * (halfT + 42) + wm.ty * mp.offsetMm;
        ctx.save();
        const isFlue = mp.type === 'flue';
        ctx.fillStyle = mp.type === 'water' ? '#0284C7' : (mp.type === 'gas' ? '#EA580C' : (isFlue ? '#7C3AED' : '#16A34A'));
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5 * px;
        if (isFlue) {
          ctx.fillRect(mx - 48, my - 48, 96, 96);
          ctx.strokeRect(mx - 48, my - 48, 96, 96);
          ctx.beginPath();
          ctx.arc(mx, my, 32, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(mx, my, 44, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `800 ${7.5 * px}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(mp.type === 'water' ? 'SU' : (mp.type === 'gas' ? 'GAZ' : (isFlue ? 'BACA' : 'PRZ')), mx, my);
        ctx.restore();
      }
      }

      // 7c. Aydınlatma Spot/LED Sembolleri
      if (layerVis('lights')) {
        for (const l of proj.lights || []) {
          const isSel = ui.selectedType === 'light' && ui.selectedId === l.id;
          ctx.save();
          ctx.strokeStyle = isSel ? '#2563EB' : '#D97706';
          ctx.fillStyle = 'rgba(254, 240, 138, 0.85)';
          ctx.lineWidth = 1.8 * px;
          ctx.beginPath();
          ctx.arc(l.x, l.y, 75, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(l.x - 50, l.y - 50); ctx.lineTo(l.x + 50, l.y + 50);
          ctx.moveTo(l.x + 50, l.y - 50); ctx.lineTo(l.x - 50, l.y + 50);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7d. 2D CAD Vektörel Çizim Elemanları (Line, Polyline, Rect, Circle, Arc, Text)
      for (const ent of proj.cadEntities || []) {
        if (ent.type === 'hatch') continue;
        if (!layerVis(ent.layer || 'cad2d')) continue;
        const isSel = ui.selectedType === 'cad' && ui.selectedId === ent.id;
        this._drawCadEntity(ctx, ent, px, isSel);
      }

      // 8. Otomatik Modül Ölçü Zincirleri (Duvar boyunca)
      if (ui.showDimensions && layerVis('dimensions')) {
        this._drawAutoDimensions(ctx);
      }

      // 8b. SketchUp Yardımcı Rehber Çizgileri (Tape Measure Guides)
      if (Array.isArray(proj.guides) && proj.guides.length) {
        ctx.save();
        ctx.strokeStyle = '#0891B2';
        ctx.lineWidth = 1.3 * px;
        ctx.setLineDash([7 * px, 5 * px]);
        for (const gLine of proj.guides) {
          ctx.beginPath();
          ctx.moveTo(gLine.x1, gLine.y1);
          ctx.lineTo(gLine.x2, gLine.y2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 8c. Mekân Zekâsı (BudekaSpaceAdvisor) Kalan Boşluk & Köşe İşaretleri
      const advFindings = ui.spaceAdvisorReport?.findings;
      if (Array.isArray(advFindings) && advFindings.length && global.ADekoGeometry) {
        ctx.save();
        for (const f of advFindings.slice(0, 10)) {
          if (f.isCorner && f.cornerPt) {
            ctx.strokeStyle = 'rgba(168, 85, 247, 0.85)';
            ctx.fillStyle = 'rgba(168, 85, 247, 0.14)';
            ctx.lineWidth = 1.6 * px;
            ctx.setLineDash([5 * px, 4 * px]);
            ctx.beginPath();
            ctx.arc(f.cornerPt.x, f.cornerPt.y, 260, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            continue;
          }
          const wObj = (proj.walls || []).find((x) => x.id === f.wallId);
          if (!wObj || f.tier !== 'base') continue;
          const wm = global.ADekoGeometry.wallMetrics(wObj);
          const halfT = (wObj.thickness || 150) / 2;
          const ix1 = wObj.x1 + wm.nx * halfT;
          const iy1 = wObj.y1 + wm.ny * halfT;
          const x0 = ix1 + wm.tx * f.startMm;
          const y0 = iy1 + wm.ty * f.startMm;
          const x1 = ix1 + wm.tx * f.endMm;
          const y1 = iy1 + wm.ty * f.endMm;
          const d = f.gap?.dMm || 580;
          ctx.strokeStyle = 'rgba(217, 119, 6, 0.9)';
          ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
          ctx.lineWidth = 1.5 * px;
          ctx.setLineDash([6 * px, 4 * px]);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.lineTo(x1 + wm.nx * d, y1 + wm.ny * d);
          ctx.lineTo(x0 + wm.nx * d, y0 + wm.ny * d);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }

      // 9. Kullanıcı Ölçü Çizgileri
      if (layerVis('dimensions')) {
        for (const dim of proj.dimensions || []) {
          this._drawDimLine(ctx, dim.x1, dim.y1, dim.x2, dim.y2, dim.link?'#28695b':'#DC2626');
        }
      }

      // 10. Aktif Araç Hayalet Önizleme
      if (this.wallDraft) {
        const len = Math.round(Math.hypot(this.wallDraft.x2 - this.wallDraft.x1, this.wallDraft.y2 - this.wallDraft.y1));
        ctx.save();
        if (len > 10) {
          const ang = Math.atan2(this.wallDraft.y2 - this.wallDraft.y1, this.wallDraft.x2 - this.wallDraft.x1);
          ctx.save();
          ctx.translate(this.wallDraft.x1, this.wallDraft.y1);
          ctx.rotate(ang);
          ctx.fillStyle = 'rgba(37, 99, 235, 0.14)';
          ctx.strokeStyle = 'rgba(37, 99, 235, 0.45)';
          ctx.lineWidth = 1.2 * px;
          ctx.fillRect(0, this.wallDraft.reverseWinding ? 0 : -150, len, 150);
          ctx.strokeRect(0, this.wallDraft.reverseWinding ? 0 : -150, len, 150);
          ctx.restore();
        }
        ctx.strokeStyle = '#2563EB';
        ctx.lineWidth = 3 * px;
        ctx.setLineDash([8 * px, 4 * px]);
        ctx.beginPath();
        ctx.moveTo(this.wallDraft.x1, this.wallDraft.y1);
        ctx.lineTo(this.wallDraft.x2, this.wallDraft.y2);
        ctx.stroke();
        ctx.setLineDash([]);
        const label = this.wallDraft.typedDigits ? `${this.wallDraft.typedDigits} mm net (Enter)` : `${len} mm net`;
        const mx = (this.wallDraft.x1 + this.wallDraft.x2) / 2;
        const my = (this.wallDraft.y1 + this.wallDraft.y2) / 2 - 18 * px;
        ctx.fillStyle = '#1D4ED8';
        ctx.font = `700 ${12 * px}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(label, mx, my);
        ctx.restore();
      } else if (this.marqueeRect) {
        const rx = Math.min(this.marqueeRect.x1, this.marqueeRect.x2);
        const ry = Math.min(this.marqueeRect.y1, this.marqueeRect.y2);
        const rw = Math.abs(this.marqueeRect.x2 - this.marqueeRect.x1);
        const rh = Math.abs(this.marqueeRect.y2 - this.marqueeRect.y1);
        const cross = this.marqueeRect.x2 < this.marqueeRect.x1;
        ctx.save();
        ctx.fillStyle = cross ? 'rgba(22, 163, 74, 0.12)' : 'rgba(37, 99, 235, 0.12)';
        ctx.strokeStyle = cross ? '#16A34A' : '#2563EB';
        ctx.lineWidth = 1.5 * px;
        if (cross) ctx.setLineDash([6 * px, 4 * px]);
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.restore();
      } else if (this.measureDraft) {
        this._drawDimLine(ctx, this.measureDraft.x1, this.measureDraft.y1, this.measureDraft.x2, this.measureDraft.y2, '#2563EB');
        if (this.measureDraft.typedDigits) {
          const mx = (this.measureDraft.x1 + this.measureDraft.x2) / 2;
          const my = (this.measureDraft.y1 + this.measureDraft.y2) / 2 - 22 * px;
          ctx.save();
          ctx.fillStyle = '#1D4ED8';
          ctx.fillRect(mx - 85 * px, my - 12 * px, 170 * px, 22 * px);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = `700 ${11 * px}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`${this.measureDraft.typedDigits} mm (Enter)`, mx, my - 1 * px);
          ctx.restore();
        }
      } else if (this.guideDraft) {
        this._drawDimLine(ctx, this.guideDraft.x1, this.guideDraft.y1, this.guideDraft.x2, this.guideDraft.y2, '#0891B2');
        const dx = this.guideDraft.x2 - this.guideDraft.x1, dy = this.guideDraft.y2 - this.guideDraft.y1;
        const n = Math.hypot(dx, dy) || 1;
        const pxN = -dy / n, pyN = dx / n;
        ctx.save();
        ctx.strokeStyle = '#0891B2';
        ctx.lineWidth = 1.4 * px;
        ctx.setLineDash([7 * px, 5 * px]);
        ctx.beginPath();
        ctx.moveTo(this.guideDraft.x2 - pxN * 3500, this.guideDraft.y2 - pyN * 3500);
        ctx.lineTo(this.guideDraft.x2 + pxN * 3500, this.guideDraft.y2 + pyN * 3500);
        ctx.stroke();
        ctx.restore();
      } else if (this.cadDraft) {
        this._drawCadDraft(ctx, this.cadDraft, px);
      } else if (this.cadTransformDraft) {
        const d = this.cadTransformDraft;
        ctx.save();
        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2 * px;
        ctx.setLineDash([7 * px, 5 * px]);
        ctx.beginPath();
        ctx.moveTo(d.basePt.x, d.basePt.y);
        ctx.lineTo(d.curPt.x, d.curPt.y);
        ctx.stroke();
        ctx.restore();
      } else if (ui.activeTool === 'place_block' && ui.activeBlockId && this.hoverWorld && global.BudekaCadBlocks) {
        const def = global.BudekaCadBlocks.getBlockDef(ui.activeBlockId);
        if (def) {
          const sp = this._snapPoint(this.hoverWorld.x, this.hoverWorld.y, null);
          this._drawCadEntity(ctx, {
            type: 'block',
            blockId: def.id,
            layer: def.layer,
            color: def.color,
            x: sp.x,
            y: sp.y,
            rotDeg: ui.activeBlockRotDeg || 0,
            scale: 1
          }, px, false);
        }
      } else if ((ui.activeTool === 'door' || ui.activeTool === 'window') && this.hoverWorld) {
        const snapW = this._findClosestWallPoint(this.hoverWorld.x, this.hoverWorld.y);
        if (snapW) {
          const widthMm = ui.activeTool === 'door' ? 900 : 1200;
          const off = Math.max(100, Math.min(snapW.len - widthMm - 100, Math.round(snapW.along - widthMm / 2)));
          ctx.save();
          ctx.translate(snapW.wall.x1, snapW.wall.y1);
          ctx.rotate(Math.atan2(snapW.wm.dy, snapW.wm.dx));
          ctx.fillStyle = 'rgba(37, 99, 235, 0.25)';
          ctx.strokeStyle = '#2563EB';
          ctx.lineWidth = 2 * px;
          ctx.fillRect(off, -85, widthMm, 170);
          ctx.strokeRect(off, -85, widthMm, 170);
          ctx.restore();
        }
      }

      // 11. Yapışkan Kılavuz Çizgileri (Object Snap Tracking), Akıllı Hizalama, OSnap ve Sayısal Ölçü HUD'ı
      if (this.trackingGuides && this.trackingGuides.length) {
        ctx.save();
        ctx.strokeStyle = '#16A34A';
        ctx.lineWidth = 1.3 * px;
        ctx.setLineDash([7 * px, 4 * px]);
        for (const tg of this.trackingGuides) {
          ctx.beginPath();
          ctx.moveTo(tg.x1, tg.y1);
          ctx.lineTo(tg.x2, tg.y2);
          ctx.stroke();
          if (tg.ref) {
            ctx.fillStyle = '#16A34A';
            ctx.fillRect(tg.ref.x - 3 * px, tg.ref.y - 3 * px, 6 * px, 6 * px);
          }
        }
        ctx.restore();
      }
      if (this.alignGuides && this.alignGuides.length) {
        ctx.save();
        ctx.strokeStyle = '#EC4899';
        ctx.lineWidth = 1.4 * px;
        ctx.setLineDash([6 * px, 4 * px]);
        for (const g of this.alignGuides) {
          ctx.beginPath();
          ctx.moveTo(g.x1, g.y1);
          ctx.lineTo(g.x2, g.y2);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (this.activeSnapMarker) {
        const sm = this.activeSnapMarker;
        const r = 9 * px;
        const isAcad = !!this.store.ui.autocadMode;
        ctx.save();
        ctx.fillStyle = isAcad ? 'rgba(0, 255, 0, 0.14)' : 'rgba(234, 88, 12, 0.18)';
        ctx.beginPath();
        ctx.arc(sm.x, sm.y, r * 1.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 2.4 * px;
        const tag = sm.kind === 'corner_inner' ? 'İÇ KÖŞE'
          : (sm.kind === 'endpoint' ? 'UÇ'
          : (sm.kind === 'midpoint' ? 'ORTA'
          : (sm.kind === 'center' ? 'MERKEZ'
          : (sm.kind === 'quadrant' ? 'ÇEYREK' : 'KESİŞİM'))));
        if (sm.kind === 'endpoint' || sm.kind === 'corner_inner') {
          ctx.strokeStyle = isAcad ? '#00FF00' : (sm.kind === 'corner_inner' ? '#059669' : '#EA580C');
          ctx.strokeRect(sm.x - r, sm.y - r, r * 2, r * 2);
        } else if (sm.kind === 'midpoint') {
          ctx.strokeStyle = isAcad ? '#00FF00' : '#0891B2';
          ctx.beginPath();
          ctx.moveTo(sm.x, sm.y - r);
          ctx.lineTo(sm.x - r, sm.y + r);
          ctx.lineTo(sm.x + r, sm.y + r);
          ctx.closePath();
          ctx.stroke();
        } else if (sm.kind === 'center') {
          ctx.strokeStyle = isAcad ? '#00FF00' : '#7C3AED';
          ctx.beginPath();
          ctx.arc(sm.x, sm.y, r, 0, Math.PI * 2);
          ctx.stroke();
        } else if (sm.kind === 'quadrant') {
          ctx.strokeStyle = isAcad ? '#00FF00' : '#0D9488';
          ctx.beginPath();
          ctx.moveTo(sm.x, sm.y - r);
          ctx.lineTo(sm.x + r, sm.y);
          ctx.lineTo(sm.x, sm.y + r);
          ctx.lineTo(sm.x - r, sm.y);
          ctx.closePath();
          ctx.stroke();
        } else {
          ctx.strokeStyle = isAcad ? '#00FF00' : '#DC2626';
          ctx.beginPath();
          ctx.moveTo(sm.x - r, sm.y - r);
          ctx.lineTo(sm.x + r, sm.y + r);
          ctx.moveTo(sm.x + r, sm.y - r);
          ctx.lineTo(sm.x - r, sm.y + r);
          ctx.stroke();
        }
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(sm.x + r + 4 * px, sm.y - r - 8 * px, 48 * px, 15 * px);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${8.5 * px}px sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, sm.x + r + 8 * px, sm.y - r - 0.5 * px);
        ctx.restore();
      }
      if (this.modNumericDraft && this.store.ui.selectedId) {
        const selM = (proj.modules || []).find((m) => m.id === this.store.ui.selectedId);
        const bx = selM ? selM.x : this.hoverWorld.x;
        const by = selM ? selM.y - 180 : this.hoverWorld.y - 180;
        ctx.save();
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(bx - 160 * px, by - 22 * px, 320 * px, 28 * px);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${11 * px}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`Ölçü/Kaydır: ${this.modNumericDraft} mm (Enter)`, bx, by - 8 * px);
        ctx.restore();
      }
    }

    _drawModulePlan(ctx, m, isUpper) {
      const ui = this.store.ui;
      const px = 1 / this.cam.scale;
      const isSel = ui.selectedType === 'module' && ui.selectedId === m.id;
      const hasNotch = m.notches && m.notches.length > 0;
      const hasCollision = this.store.issues.some((iss) => iss.type === 'collision' && iss.moduleIds.includes(m.id));

      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate((m.rotDeg || 0) * Math.PI / 180);

      const hw = m.w / 2;
      // Gövde poligonu (L köşe veya dikdörtgen)
      ctx.beginPath();
      if (m.corner === 'L' && m.armDepth) {
        const a = Math.min(m.armDepth, m.w - 150, m.d - 150);
        ctx.moveTo(-hw, 0);
        ctx.lineTo(hw, 0);
        ctx.lineTo(hw, a);
        ctx.lineTo(-hw + a, a);
        ctx.lineTo(-hw + a, m.d);
        ctx.lineTo(-hw, m.d);
        ctx.closePath();
      } else {
        ctx.rect(-hw, 0, m.w, m.d);
      }

      if (isUpper) {
        ctx.fillStyle = isSel ? 'rgba(59, 130, 246, 0.20)' : (m.isFiller ? 'rgba(226, 232, 240, 0.72)' : 'rgba(241, 245, 249, 0.55)');
        ctx.strokeStyle = isSel ? '#2563EB' : '#475569';
        ctx.setLineDash([7 * px, 4 * px]);
      } else {
        ctx.fillStyle = isSel ? '#DBEAFE' : (hasCollision ? '#FEE2E2' : (m.isFiller ? '#F1F5F9' : (m.isStandaloneAppliance ? '#E2E8F0' : '#FFFFFF')));
        ctx.strokeStyle = isSel ? '#1D4ED8' : (hasCollision ? '#DC2626' : (m.isFiller ? '#475569' : '#0F172A'));
      }
      ctx.lineWidth = (isSel ? 2.4 : 1.4) * px;
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      if (m.isFiller) {
        ctx.save();
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = 1.0 * px;
        ctx.beginPath();
        ctx.moveTo(-hw, 0); ctx.lineTo(hw, m.d);
        ctx.moveTo(hw, 0); ctx.lineTo(-hw, m.d);
        ctx.stroke();
        ctx.restore();
      }

      // ADeko 22 Gövde Dikmeleri, Pl. Ayaklar & Mor Arkalık Kesiti (Kanallı / Faturalı / Çakma)
      if (!m.isFiller && !m.isStandaloneAppliance && !m.isDecor && !m.corner && (m.carcassConfig || this.cam.scale >= 0.19) && global.BudekaProSuite) {
        const cg = global.BudekaProSuite.computeCarcassGeometry(m, this.store.project.companySettings);
        const ps = cg.planSection;
        ctx.save();
        // Sol ve sağ 18mm dikme çizgileri
        ctx.strokeStyle = isSel ? '#2563EB' : '#94A3B8';
        ctx.lineWidth = 1.0 * px;
        ctx.strokeRect(-hw, ps.sideY0, ps.boardT, cg.bodyD);
        ctx.strokeRect(hw - ps.boardT, ps.sideY0, ps.boardT, cg.bodyD);
        // 4 adet Baza Ayağı dairesi (ADeko 22 Pl. ayak: Var)
        if (!isUpper && ps.legs.length) {
          ctx.strokeStyle = 'rgba(100, 116, 139, 0.55)';
          for (const leg of ps.legs) {
            ctx.beginPath();
            ctx.arc(leg.x, leg.y, leg.r, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
        // Mor Arkalık Hattı: Kanallı (içeride kanalda), Faturalı (arka L-faturada sıfır), Çakma (dikme arkasında tam boy)
        if (ps.backRect) {
          ctx.fillStyle = 'rgba(124, 58, 237, 0.28)';
          ctx.strokeStyle = '#7C3AED';
          ctx.lineWidth = 1.3 * px;
          ctx.fillRect(ps.backRect.x0, ps.backRect.y0, ps.backRect.width, ps.backRect.thickness);
          ctx.strokeRect(ps.backRect.x0, ps.backRect.y0, ps.backRect.width, ps.backRect.thickness);
        }
        ctx.restore();
      }

      // Kapak çizgisi + Açık kapak sembolü
      if (m.doorCount > 0 && !m.isStandaloneAppliance && !m.corner) {
        ctx.strokeStyle = isSel ? '#1D4ED8' : '#64748B';
        ctx.lineWidth = 1.2 * px;
        ctx.beginPath();
        ctx.moveTo(-hw, m.d - 20);
        ctx.lineTo(hw, m.d - 20);
        ctx.stroke();
        if ((m.openAngle || 0) > 5 && !m.sliding && !m.liftDoor) {
          const dw = m.w / m.doorCount;
          for (let i = 0; i < m.doorCount; i++) {
            const hx = m.doorCount === 1
              ? (m.hingeSide === 'R' ? hw : -hw)
              : (i === 0 ? -hw : hw);
            const dir = hx < 0 ? 1 : -1;
            const ang = ((m.openAngle || 65) * Math.PI / 180) * (dir > 0 ? 1 : -1);
            ctx.beginPath();
            ctx.moveTo(hx, m.d);
            ctx.lineTo(hx + Math.cos(ang) * dw * dir, m.d + Math.sin(Math.abs(ang)) * dw);
            ctx.stroke();
          }
        }
      }

      // Evye / Ocak / Buzdolabı sembolleri
      if (m.appliance === 'sink') {
        ctx.strokeStyle = '#0369A1';
        ctx.lineWidth = 1.4 * px;
        const sw = Math.min(m.w - 140, 720);
        ctx.strokeRect(-sw / 2, 70, sw, m.d - 140);
        ctx.strokeRect(-sw / 2 + 25, 95, sw * 0.55, m.d - 190);
        ctx.beginPath();
        ctx.arc(0, 85, 18, 0, Math.PI * 2);
        ctx.stroke();
      } else if (m.appliance === 'oven_hob') {
        ctx.strokeStyle = '#B91C1C';
        ctx.lineWidth = 1.4 * px;
        ctx.strokeRect(-260, 60, 520, m.d - 120);
        const burners = [[-130, 180], [130, 180], [-130, m.d - 160], [130, m.d - 160]];
        for (const [bx, by] of burners) {
          ctx.beginPath();
          ctx.arc(bx, by, 72, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (m.appliance === 'bath_sink') {
        ctx.strokeStyle = '#0369A1';
        ctx.lineWidth = 1.3 * px;
        const bw = Math.min(m.w * 0.56, 560), bx0 = m.w > 1050 ? -hw + 90 : -bw / 2;
        ctx.strokeRect(bx0, 75, bw, m.d - 165);
        ctx.beginPath(); ctx.arc(bx0 + bw / 2, (m.d - 165) * 0.45 + 75, 16, 0, Math.PI * 2); ctx.stroke();
      } else if (m.appliance === 'dishwasher' || m.appliance === 'washer') {
        ctx.strokeStyle = m.appliance === 'washer' ? '#0F766E' : '#1E40AF';
        ctx.lineWidth = 1.2 * px;
        ctx.beginPath();
        ctx.moveTo(-hw + 35, 35); ctx.lineTo(hw - 35, m.d - 35);
        ctx.moveTo(hw - 35, 35); ctx.lineTo(-hw + 35, m.d - 35);
        ctx.stroke();
        if (m.appliance === 'washer') {
          ctx.beginPath(); ctx.arc(0, m.d * 0.5, Math.min(m.w, m.d) * 0.27, 0, Math.PI * 2); ctx.stroke();
        }
      } else if (m.appliance === 'built_hood') {
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.1 * px;
        ctx.strokeRect(-hw + 35, 35, m.w - 70, m.d - 70);
        ctx.beginPath(); ctx.arc(0, m.d * 0.48, Math.min(90, (m.d - 90) * 0.38), 0, Math.PI * 2); ctx.stroke();
      } else if (m.pullOut) {
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 1.1 * px;
        for (const u of [-m.w * 0.2, m.w * 0.2]) {
          ctx.beginPath(); ctx.moveTo(u, 30); ctx.lineTo(u, m.d - 30); ctx.stroke();
        }
      } else if (m.blindCorner) {
        ctx.strokeStyle = '#64748B';
        ctx.lineWidth = 1.1 * px;
        const bw = Math.min(480, m.w * 0.45);
        ctx.beginPath();
        ctx.moveTo(-hw + bw, 0); ctx.lineTo(-hw + bw, m.d);
        ctx.moveTo(-hw, 0); ctx.lineTo(-hw + bw, m.d);
        ctx.stroke();
      } else if (m.appliance === 'fixture_wc' || m.appliance === 'fixture_wc_wall') {
        ctx.strokeStyle = '#0369A1';
        ctx.lineWidth = 1.4 * px;
        if (m.appliance === 'fixture_wc') ctx.strokeRect(-hw + 15, 10, m.w - 30, 145);
        const by = m.appliance === 'fixture_wc' ? 165 : 20;
        const bh = m.d - by - 25;
        ctx.beginPath(); ctx.ellipse(0, by + bh / 2, (m.w - 40) * 0.45, bh * 0.48, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, by + bh * 0.56, (m.w - 40) * 0.28, bh * 0.30, 0, 0, Math.PI * 2); ctx.stroke();
      } else if (m.appliance === 'fixture_vessel') {
        ctx.strokeStyle = '#0369A1';
        ctx.lineWidth = 1.3 * px;
        ctx.beginPath(); ctx.ellipse(0, m.d * 0.52, (m.w - 40) * 0.45, (m.d - 40) * 0.42, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, m.d * 0.52, 16, 0, Math.PI * 2); ctx.stroke();
      } else if (m.appliance === 'fixture_bath') {
        ctx.strokeStyle = '#0369A1';
        ctx.lineWidth = 1.3 * px;
        ctx.strokeRect(-hw + 55, 55, m.w - 110, m.d - 110);
        ctx.beginPath(); ctx.arc(hw - 160, m.d * 0.5, 22, 0, Math.PI * 2); ctx.stroke();
      } else if (m.appliance === 'fixture_shower') {
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 1.3 * px;
        ctx.strokeRect(-hw + 30, 30, m.w - 60, m.d - 60);
        ctx.beginPath();
        ctx.moveTo(-hw + 30, 30); ctx.lineTo(hw - 30, m.d - 30);
        ctx.moveTo(hw - 30, 30); ctx.lineTo(-hw + 30, m.d - 30);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(0, m.d * 0.5, 24, 0, Math.PI * 2); ctx.stroke();
      } else if (m.appliance === 'fixture_towel') {
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1.6 * px;
        ctx.beginPath(); ctx.moveTo(-hw + 20, m.d * 0.5); ctx.lineTo(hw - 20, m.d * 0.5); ctx.stroke();
      }

      // Kolon Kertmesi Vurgusu
      if (hasNotch) {
        for (const n of m.notches) {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.35)';
          ctx.strokeStyle = '#D97706';
          ctx.lineWidth = 1.8 * px;
          ctx.fillRect(n.u0, n.v0, n.widthMm, n.depthMm);
          ctx.strokeRect(n.u0, n.v0, n.widthMm, n.depthMm);
        }
      }

      // Modül kodu & genişlik etiketi (Üst ve alt dolap çakışmasız, okunaklı rozet arka planlı)
      const isTallOrApp = (m.h || 720) >= 1400 || m.isStandaloneAppliance;
      const labelY = isUpper ? m.d * 0.42 : (isTallOrApp ? m.d * 0.50 : m.d * 0.84);
      const pillBg = isUpper ? 'rgba(239, 246, 255, 0.94)' : 'rgba(255, 255, 255, 0.92)';
      const pillBorder = isUpper ? '#BFDBFE' : '#CBD5E1';
      ctx.fillStyle = isUpper ? '#1E40AF' : '#0F172A';
      ctx.font = `700 ${Math.max(8, 10 * px)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      this._smartLabel(ctx, `${m.code} (${m.w})`, 0, labelY, { optional: true, pillBg, pillBorder });
      if (hasNotch) {
        ctx.fillStyle = '#B45309';
        ctx.font = `700 ${Math.max(7, 8.5 * px)}px sans-serif`;
        this._smartLabel(ctx, 'KERTME', 0, labelY + 13 * px, { optional: true, pillBg: 'rgba(254, 243, 199, 0.94)', pillBorder: '#F59E0B' });
      }

      ctx.restore();
    }

    _drawAutoDimensions(ctx) {
      const proj = this.store.project;
      const px = 1 / this.cam.scale;
      for (const wall of proj.walls || []) {
        const mods = (proj.modules || []).filter((m) => m.wallId === wall.id && (m.z || 0) < 1000);
        if (!mods.length) continue;
        const wm = global.ADekoGeometry.wallMetrics(wall);
        const halfT = (wall.thickness || 150) / 2;
        const ix1 = wall.x1 + wm.nx * halfT;
        const iy1 = wall.y1 + wm.ny * halfT;
        const sorted = mods.map((m) => {
          const along = (m.x - ix1) * wm.tx + (m.y - iy1) * wm.ty;
          return { s: along - m.w / 2, e: along + m.w / 2, w: m.w };
        }).sort((a, b) => a.s - b.s);

        // Ölçü hattını modüllerin 760mm önüne çek
        const off = 820;
        ctx.save();
        ctx.strokeStyle = '#64748B';
        ctx.fillStyle = '#334155';
        ctx.lineWidth = 1 * px;
        ctx.font = `600 ${9.5 * px}px sans-serif`;
        ctx.textAlign = 'center';

        for (const it of sorted) {
          const p1x = ix1 + wm.tx * it.s + wm.nx * off;
          const p1y = iy1 + wm.ty * it.s + wm.ny * off;
          const p2x = ix1 + wm.tx * it.e + wm.nx * off;
          const p2y = iy1 + wm.ty * it.e + wm.ny * off;
          ctx.beginPath();
          ctx.moveTo(p1x, p1y);
          ctx.lineTo(p2x, p2y);
          ctx.moveTo(p1x - wm.nx * 35, p1y - wm.ny * 35);
          ctx.lineTo(p1x + wm.nx * 35, p1y + wm.ny * 35);
          ctx.moveTo(p2x - wm.nx * 35, p2y - wm.ny * 35);
          ctx.lineTo(p2x + wm.nx * 35, p2y + wm.ny * 35);
          ctx.stroke();

          ctx.save();
          ctx.translate((p1x + p2x) / 2 + wm.nx * 14 * px, (p1y + p2y) / 2 + wm.ny * 14 * px);
          let rot = Math.atan2(wm.dy, wm.dx);
          if (rot > Math.PI / 2 || rot < -Math.PI / 2) rot += Math.PI;
          ctx.rotate(rot);
          this._smartLabel(ctx,`${Math.round(it.w*10)/10}`,0,0,{optional:true});
          ctx.restore();
        }
        ctx.restore();
      }
    }

    // Resolve labels in screen coordinates, not in model coordinates.
    _smartLabel(ctx,text,x,y,{optional=false,pillBg=null,pillBorder=null}={}) {
      const tm=ctx.getTransform(),dpr=Math.min(window.devicePixelRatio||1,2),px=1/this.cam.scale;
      const fm=String(ctx.font||'').match(/(\d+(?:\.\d+)?)px/);
      const fontSize=fm?Number(fm[1]):(11*px);
      const width=ctx.measureText(text).width+10*px,height=fontSize+6*px;
      const drawPill=(yy)=>{
        if(!pillBg)return;
        ctx.save();
        ctx.fillStyle=pillBg;
        ctx.fillRect(x-width/2,yy-height*0.52,width,height);
        if(pillBorder){ctx.strokeStyle=pillBorder;ctx.lineWidth=0.9*px;ctx.strokeRect(x-width/2,yy-height*0.52,width,height);}
        ctx.restore();
      };
      for(const offset of [0,-14,14,-26,26,-38,38,-50,50]){
        const yy=y+offset*px, corners=[[-width/2,-height*0.56],[width/2,-height*0.56],[width/2,height*0.44],[-width/2,height*0.44]].map(([a,b])=>({x:(tm.a*(x+a)+tm.c*(yy+b)+tm.e)/dpr,y:(tm.b*(x+a)+tm.d*(yy+b)+tm.f)/dpr}));
        const r={x0:Math.min(...corners.map(p=>p.x)),x1:Math.max(...corners.map(p=>p.x)),y0:Math.min(...corners.map(p=>p.y)),y1:Math.max(...corners.map(p=>p.y))};
        if((this._labelBounds||[]).some(b=>r.x0<b.x1&&r.x1>b.x0&&r.y0<b.y1&&r.y1>b.y0))continue;
        (this._labelBounds||(this._labelBounds=[])).push(r);drawPill(yy);ctx.fillText(text,x,yy);return true;
      }
      if(!optional){drawPill(y);ctx.fillText(text,x,y);return true;}return false;
    }

    _drawDimLine(ctx, x1, y1, x2, y2, color) {
      const px = 1 / this.cam.scale;
      const len = Math.round(Math.hypot(x2 - x1, y2 - y1)*10)/10;
      ctx.save();
      ctx.strokeStyle = color || '#DC2626';
      ctx.fillStyle = color || '#DC2626';
      ctx.lineWidth = 1.6 * px;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      for (const pt of [{ x: x1, y: y1 }, { x: x2, y: y2 }]) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4.5 * px, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1 * px;
        ctx.stroke();
        ctx.strokeStyle = color || '#DC2626';
        ctx.lineWidth = 1.6 * px;
      }
      ctx.font = `700 ${11 * px}px sans-serif`;
      ctx.textAlign = 'center';
      this._smartLabel(ctx,`${len} mm`,(x1+x2)/2,(y1+y2)/2-10*px);
      ctx.restore();
    }

    _drawCadHatch(ctx, ent, px, isSel) {
      const poly = ent.polygon;
      if (!poly || poly.length < 3) return;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of poly) {
        minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
      }
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(poly[0].x, poly[0].y);
      for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i].x, poly[i].y);
      ctx.closePath();
      ctx.clip();

      const step = Math.max(120, ent.spacingMm || 300);
      ctx.strokeStyle = isSel ? '#2563EB' : (ent.color || 'rgba(100, 116, 139, 0.38)');
      ctx.lineWidth = (isSel ? 1.6 : 1) * px;
      ctx.beginPath();
      if (ent.pattern === 'diag') {
        const span = (maxX - minX) + (maxY - minY);
        for (let d = -span; d <= span; d += step) {
          ctx.moveTo(minX + d, minY);
          ctx.lineTo(minX + d + (maxY - minY), maxY);
        }
      } else {
        for (let x = Math.floor(minX / step) * step; x <= maxX; x += step) {
          ctx.moveTo(x, minY); ctx.lineTo(x, maxY);
        }
        if (ent.pattern !== 'parquet') {
          for (let y = Math.floor(minY / step) * step; y <= maxY; y += step) {
            ctx.moveTo(minX, y); ctx.lineTo(maxX, y);
          }
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    _drawCadEntity(ctx, ent, px, isSel) {
      const lyr = (this.store.project.layers || []).find((l) => l.id === (ent.layer || 'cad2d'));
      const isAcad = !!this.store.ui.autocadMode;
      const baseColor = ent.color || (lyr && lyr.color) || '#1D4ED8';
      const darkSafeColor = (isAcad && (baseColor === '#1D4ED8' || baseColor === '#0F172A' || baseColor === '#334155')) ? '#FFFFFF' : baseColor;
      ctx.save();
      ctx.strokeStyle = isSel ? '#38BDF8' : darkSafeColor;
      ctx.fillStyle = isSel ? '#38BDF8' : darkSafeColor;
      ctx.lineWidth = (isSel ? 2.6 : 1.8) * px;
      if (lyr && lyr.lineType === 'dashed') ctx.setLineDash([8 * px, 5 * px]);
      if (ent.type === 'line') {
        ctx.beginPath();
        ctx.moveTo(ent.x1, ent.y1);
        ctx.lineTo(ent.x2, ent.y2);
        ctx.stroke();
      } else if (ent.type === 'rect') {
        const rx = Math.min(ent.x1, ent.x2), ry = Math.min(ent.y1, ent.y2);
        const rw = Math.abs(ent.x2 - ent.x1), rh = Math.abs(ent.y2 - ent.y1);
        ctx.fillStyle = isSel ? 'rgba(37, 99, 235, 0.12)' : 'rgba(29, 78, 216, 0.06)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeRect(rx, ry, rw, rh);
      } else if (ent.type === 'circle') {
        ctx.beginPath();
        ctx.arc(ent.cx, ent.cy, ent.r, 0, Math.PI * 2);
        ctx.stroke();
      } else if (ent.type === 'arc') {
        ctx.beginPath();
        ctx.arc(ent.cx, ent.cy, ent.r, ent.startAngle, ent.endAngle);
        ctx.stroke();
      } else if (ent.type === 'polyline' && Array.isArray(ent.points) && ent.points.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(ent.points[0].x, ent.points[0].y);
        for (let i = 1; i < ent.points.length; i++) ctx.lineTo(ent.points[i].x, ent.points[i].y);
        if (ent.closed) ctx.closePath();
        ctx.stroke();
      } else if (ent.type === 'text') {
        ctx.font = `700 ${Math.max(11, 13 * px)}px sans-serif`;
        ctx.textAlign = 'left';
        ctx.fillText(ent.text || '', ent.x, ent.y);
      } else if (ent.type === 'block' && global.BudekaCadBlocks?.getWorldPrimitives) {
        const prims = global.BudekaCadBlocks.getWorldPrimitives(ent);
        for (const p of prims) {
          if (p.type === 'line') {
            ctx.beginPath(); ctx.moveTo(p.x1, p.y1); ctx.lineTo(p.x2, p.y2); ctx.stroke();
          } else if (p.type === 'circle') {
            ctx.beginPath(); ctx.arc(p.cx, p.cy, p.r, 0, Math.PI * 2); ctx.stroke();
          } else if (p.type === 'arc') {
            ctx.beginPath(); ctx.arc(p.cx, p.cy, p.r, p.startAngle, p.endAngle); ctx.stroke();
          } else if (p.type === 'polyline' && Array.isArray(p.points) && p.points.length >= 2) {
            ctx.beginPath();
            ctx.moveTo(p.points[0].x, p.points[0].y);
            for (let i = 1; i < p.points.length; i++) ctx.lineTo(p.points[i].x, p.points[i].y);
            if (p.closed) ctx.closePath();
            ctx.stroke();
          } else if (p.type === 'text') {
            ctx.font = `700 ${Math.max(10, (p.sizeMm || 80) * 0.14 * px)}px sans-serif`;
            ctx.textAlign = 'left';
            ctx.fillText(p.text || '', p.x, p.y);
          }
        }
      }
      if (isSel) {
        const grips = [];
        if (ent.type === 'line') grips.push({ x: ent.x1, y: ent.y1 }, { x: (ent.x1 + ent.x2) / 2, y: (ent.y1 + ent.y2) / 2 }, { x: ent.x2, y: ent.y2 });
        else if (ent.type === 'rect') grips.push({ x: ent.x1, y: ent.y1 }, { x: ent.x2, y: ent.y1 }, { x: ent.x2, y: ent.y2 }, { x: ent.x1, y: ent.y2 });
        else if (ent.type === 'circle') grips.push({ x: ent.cx, y: ent.cy }, { x: ent.cx + ent.r, y: ent.cy }, { x: ent.cx - ent.r, y: ent.cy }, { x: ent.cx, y: ent.cy + ent.r }, { x: ent.cx, y: ent.cy - ent.r });
        else if (ent.type === 'polyline' && Array.isArray(ent.points)) grips.push(...ent.points);
        else if (ent.type === 'block') grips.push({ x: ent.x, y: ent.y });
        const gs = 5 * px;
        ctx.setLineDash([]);
        ctx.fillStyle = '#0078D7';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1 * px;
        for (const gp of grips) {
          ctx.fillRect(gp.x - gs, gp.y - gs, gs * 2, gs * 2);
          ctx.strokeRect(gp.x - gs, gp.y - gs, gs * 2, gs * 2);
        }
      }
      ctx.restore();
    }

    _drawCadDraft(ctx, draft, px) {
      ctx.save();
      ctx.strokeStyle = '#2563EB';
      ctx.lineWidth = 2 * px;
      ctx.setLineDash([7 * px, 4 * px]);
      if (draft.tool === 'line') {
        ctx.beginPath();
        ctx.moveTo(draft.x1, draft.y1);
        ctx.lineTo(draft.x2, draft.y2);
        ctx.stroke();
        const len = Math.round(Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1));
        const angDeg = (((Math.atan2(draft.y2 - draft.y1, draft.x2 - draft.x1) * 180) / Math.PI) + 360) % 360;
        const label = `${draft.typedDigits || len} mm · ∠ ${angDeg.toFixed(1)}°`;
        const mx = (draft.x1 + draft.x2) / 2;
        const my = (draft.y1 + draft.y2) / 2 - 16 * px;
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
        ctx.fillRect(mx - 64 * px, my - 10 * px, 128 * px, 20 * px);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = `700 ${10 * px}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, mx, my);
      } else if (draft.tool === 'polyline') {
        ctx.beginPath();
        if (draft.points.length) {
          ctx.moveTo(draft.points[0].x, draft.points[0].y);
          for (let i = 1; i < draft.points.length; i++) ctx.lineTo(draft.points[i].x, draft.points[i].y);
          ctx.lineTo(draft.x2, draft.y2);
        }
        ctx.stroke();
      } else if (draft.tool === 'rect') {
        const rx = Math.min(draft.x1, draft.x2), ry = Math.min(draft.y1, draft.y2);
        const rw = Math.abs(draft.x2 - draft.x1), rh = Math.abs(draft.y2 - draft.y1);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.setLineDash([]);
        ctx.fillStyle = '#1D4ED8';
        ctx.font = `700 ${11 * px}px sans-serif`;
        ctx.fillText(`${Math.round(rw)}×${Math.round(rh)} mm`, rx + rw / 2, ry - 10 * px);
      } else if (draft.tool === 'circle') {
        const r = Math.round(Math.hypot(draft.x2 - draft.x1, draft.y2 - draft.y1));
        ctx.beginPath();
        ctx.arc(draft.x1, draft.y1, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#1D4ED8';
        ctx.font = `700 ${11 * px}px sans-serif`;
        ctx.fillText(draft.typedDigits ? `R=${draft.typedDigits} mm` : `R=${r} mm`, draft.x1, draft.y1 - r - 10 * px);
      } else if (draft.tool === 'arc' && draft.points.length) {
        ctx.beginPath();
        ctx.moveTo(draft.points[0].x, draft.points[0].y);
        for (let i = 1; i < draft.points.length; i++) ctx.lineTo(draft.points[i].x, draft.points[i].y);
        ctx.lineTo(draft.x2, draft.y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    _drawElevation(ctx) {
      const wall = this._getElevationWall();
      if (!wall) return;
      const proj = this.store.project;
      const ui = this.store.ui;
      const wm = global.ADekoGeometry.wallMetrics(wall);
      const halfT = (wall.thickness || 150) / 2;
      const ix1 = wall.x1 + wm.nx * halfT;
      const iy1 = wall.y1 + wm.ny * halfT;
      const hStart = wall.heightStartMm != null ? wall.heightStartMm : (wall.height || 2700);
      const hEnd = wall.heightEndMm != null ? wall.heightEndMm : (wall.height || 2700);
      const H = Math.max(hStart, hEnd, wall.height || 2700);
      const px = 1 / this.cam.scale;

      // 1. Duvar Arka Plan Poligonu (Eğimli Çatı Desteği Dahil)
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2 * px;
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, H - hStart);
      ctx.lineTo(wm.len, H - hEnd);
      ctx.lineTo(wm.len, H);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Zemin çizgisi
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 3 * px;
      ctx.beginPath();
      ctx.moveTo(-250, H);
      ctx.lineTo(wm.len + 250, H);
      ctx.stroke();

      // Duvar başlığı
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${13 * px}px sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(`CEPHESEL GÖRÜNÜŞ: ${wall.name || wall.id} — Uzunluk: ${Math.round(wm.len)} mm · Yükseklik: ${H} mm`, 0, -180 - 16 * px);

      // Kot çizgileri (+0, +100, +858, +1450, +2170, +2700)
      const kots = [0, 100, 858, 1450, 2170, H];
      ctx.save();
      ctx.font = `600 ${9.5 * px}px sans-serif`;
      ctx.textAlign = 'right';
      for (const kz of kots) {
        const y = H - kz;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1 * px;
        ctx.setLineDash([5 * px, 5 * px]);
        ctx.beginPath();
        ctx.moveTo(-120, y);
        ctx.lineTo(wm.len + 40, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#475569';
        ctx.fillText(`+${kz}`, -18 * px, y + 4 * px);
      }
      ctx.restore();

      // 2. Pencere & Kapılar
      for (const op of proj.openings || []) {
        if (op.wallId !== wall.id) continue;
        const oy = H - (op.sillMm || 0) - op.heightMm;
        ctx.fillStyle = op.type === 'window' ? '#E0F2FE' : '#F1F5F9';
        ctx.strokeStyle = '#0284C7';
        ctx.lineWidth = 2 * px;
        ctx.fillRect(op.offsetMm, oy, op.widthMm, op.heightMm);
        ctx.strokeRect(op.offsetMm, oy, op.widthMm, op.heightMm);
      }

      // 2.5. Duvara Bitişik Kolonlar & Tavan Kirişleri (Cephe görünümü)
      for (const col of proj.columns || []) {
        const cx = col.x + col.w / 2, cy = col.y + col.d / 2;
        const nDist = Math.abs((cx - ix1) * wm.nx + (cy - iy1) * wm.ny);
        const along = (cx - ix1) * wm.tx + (cy - iy1) * wm.ty;
        const ch = col.h || H;
        if (nDist <= col.d + 220 && along + col.w / 2 >= 0 && along - col.w / 2 <= wm.len) {
          ctx.save();
          ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.strokeStyle = '#475569';
          ctx.lineWidth = 1.4 * px;
          ctx.fillRect(along - col.w / 2, H - ch, col.w, ch);
          ctx.strokeRect(along - col.w / 2, H - ch, col.w, ch);
          ctx.fillStyle = '#334155';
          ctx.font = `700 ${8 * px}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(col.label || 'KOLON', along, H - ch / 2);
          ctx.restore();
        }
      }
      for (const sld of proj.solids || []) {
        if (sld.kind !== 'beam') continue;
        const pts = sld.points || [];
        if (!pts.length) continue;
        const sxMin = Math.min(...pts.map((p) => (p.x - ix1) * wm.tx + (p.y - iy1) * wm.ty));
        const sxMax = Math.max(...pts.map((p) => (p.x - ix1) * wm.tx + (p.y - iy1) * wm.ty));
        const nMin = Math.min(...pts.map((p) => Math.abs((p.x - ix1) * wm.nx + (p.y - iy1) * wm.ny)));
        if (nMin <= 450 && sxMax >= 0 && sxMin <= wm.len) {
          const zBot = sld.z || 2350, bh = sld.h || 350;
          ctx.save();
          ctx.fillStyle = 'rgba(217, 119, 6, 0.22)';
          ctx.strokeStyle = '#B45309';
          ctx.lineWidth = 1.4 * px;
          ctx.fillRect(sxMin, H - zBot - bh, sxMax - sxMin, bh);
          ctx.strokeRect(sxMin, H - zBot - bh, sxMax - sxMin, bh);
          ctx.fillStyle = '#92400E';
          ctx.font = `700 ${7.5 * px}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(sld.name || 'KİRİŞ', (sxMin + sxMax) / 2, H - zBot - bh / 2);
          ctx.restore();
        }
      }

      // 3. Tezgahlar (Bu duvardaki)
      const matCT = global.ADekoMaterials.byId(global.ADekoMaterials.COUNTERTOP_MATERIALS, proj.globalStyle.countertopMaterialId);
      for (const ct of this.store.assemblies.countertops || []) {
        if (ct.wallId !== wall.id) continue;
        const along = (ct.x - ix1) * wm.tx + (ct.y - iy1) * wm.ty;
        const cy = H - ct.z - ct.h;
        ctx.fillStyle = matCT.color;
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 1.5 * px;
        ctx.fillRect(along - ct.w / 2, cy, ct.w, ct.h);
        ctx.strokeRect(along - ct.w / 2, cy, ct.w, ct.h);
      }

      // 4. Modüller (Çatı Eğim Kesimi Desteği ile)
      const wallMods = (proj.modules || []).filter((m) => m.wallId === wall.id && !m.isDecor);
      const matDoor = global.ADekoMaterials.byId(global.ADekoMaterials.DOOR_COLORS, proj.globalStyle.doorColorId);
      for (const m of wallMods) {
        const along = (m.x - ix1) * wm.tx + (m.y - iy1) * wm.ty;
        const x0 = along - m.w / 2;
        const yBot = H - (m.z || 0);
        const hLeft = m.slopeCut ? Math.min(m.h, m.slopeCut.leftMaxH) : m.h;
        const hRight = m.slopeCut ? Math.min(m.h, m.slopeCut.rightMaxH) : m.h;
        const y0 = yBot - Math.max(hLeft, hRight);
        const isSel = ui.selectedType === 'module' && ui.selectedId === m.id;

        ctx.fillStyle = m.glass ? '#CBD5E1' : (m.isStandaloneAppliance ? '#D1D5DB' : matDoor.color);
        ctx.strokeStyle = isSel ? '#2563EB' : '#1E293B';
        ctx.lineWidth = (isSel ? 2.8 : 1.4) * px;
        ctx.beginPath();
        ctx.moveTo(x0, yBot);
        ctx.lineTo(x0, yBot - hLeft);
        ctx.lineTo(x0 + m.w, yBot - hRight);
        ctx.lineTo(x0 + m.w, yBot);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // ADeko Kapak Menteşe Açılış Üçgenleri, Çekmece & Hücre Bölüntüleri (Madde 2 & 4)
        const drawTri = (tx0, tyTop, tw, th, dir) => {
          ctx.save();
          ctx.strokeStyle = 'rgba(71, 85, 105, 0.72)';
          ctx.lineWidth = 1 * px;
          ctx.setLineDash([5 * px, 4 * px]);
          ctx.beginPath();
          if (dir === 'L') { ctx.moveTo(tx0 + tw, tyTop); ctx.lineTo(tx0, tyTop + th / 2); ctx.lineTo(tx0 + tw, tyTop + th); }
          else if (dir === 'R') { ctx.moveTo(tx0, tyTop); ctx.lineTo(tx0 + tw, tyTop + th / 2); ctx.lineTo(tx0, tyTop + th); }
          else if (dir === 'UP') { ctx.moveTo(tx0, tyTop + th); ctx.lineTo(tx0 + tw / 2, tyTop); ctx.lineTo(tx0 + tw, tyTop + th); }
          ctx.stroke();
          ctx.restore();
        };
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = 1 * px;
        if (m.cellTree && global.BudekaProSuite?.compileCellTree) {
          const ct = global.BudekaProSuite.compileCellTree(m, proj);
          for (const ec of (ct ? ct.elevCells : [])) {
            const cx0 = x0 + m.w / 2 + ec.x0, cw = ec.x1 - ec.x0;
            const cyTop = yBot - ec.y1, ch = ec.y1 - ec.y0;
            if (ec.kind === 'divider_v' || ec.kind === 'divider_h') {
              ctx.fillStyle = '#94A3B8';
              ctx.fillRect(cx0, cyTop, cw, ch);
            } else if (ec.kind === 'leaf') {
              if (ec.doorMode === 'double') {
                ctx.beginPath(); ctx.moveTo(cx0 + cw / 2, cyTop); ctx.lineTo(cx0 + cw / 2, cyTop + ch); ctx.stroke();
                drawTri(cx0, cyTop, cw / 2, ch, 'L'); drawTri(cx0 + cw / 2, cyTop, cw / 2, ch, 'R');
              } else if (ec.doorMode === 'left' || ec.doorMode === 'right') {
                drawTri(cx0, cyTop, cw, ch, ec.doorMode === 'right' ? 'R' : 'L');
              } else if (ec.doorMode === 'lift') {
                drawTri(cx0, cyTop, cw, ch, 'UP');
              } else if (ec.doorMode === 'drawer_ext') {
                const dc = Math.max(1, ec.count || 2), dh = ch / dc;
                for (let k = 1; k < dc; k++) { ctx.beginPath(); ctx.moveTo(cx0, cyTop + k * dh); ctx.lineTo(cx0 + cw, cyTop + k * dh); ctx.stroke(); }
              }
            }
          }
        } else if (m.drawerCount > 0 && !m.doorCount) {
          const dh = m.h / m.drawerCount;
          for (let i = 1; i < m.drawerCount; i++) {
            ctx.beginPath();
            ctx.moveTo(x0, y0 + i * dh);
            ctx.lineTo(x0 + m.w, y0 + i * dh);
            ctx.stroke();
          }
        } else if (m.liftDoor) {
          ctx.beginPath(); ctx.moveTo(x0, y0 + m.h / 2); ctx.lineTo(x0 + m.w, y0 + m.h / 2); ctx.stroke();
          drawTri(x0, y0, m.w, m.h, 'UP');
        } else if (m.doorCount >= 2 && !m.sliding) {
          const dw = m.w / m.doorCount;
          for (let i = 0; i < m.doorCount; i++) {
            if (i > 0) { ctx.beginPath(); ctx.moveTo(x0 + i * dw, yBot); ctx.lineTo(x0 + i * dw, y0); ctx.stroke(); }
            drawTri(x0 + i * dw, y0, dw, m.h, i % 2 === 0 ? 'L' : 'R');
          }
        } else if (m.doorCount === 1 && !m.sliding) {
          drawTri(x0, y0, m.w, m.h, m.hingeSide === 'R' ? 'R' : 'L');
        }

        // Baza çizimi
        if (m.hasPlinth && (m.z || 0) > 0) {
          ctx.fillStyle = '#334155';
          ctx.fillRect(x0, H - (m.z || 100), m.w, m.z || 100);
        }

        ctx.fillStyle = '#0F172A';
        ctx.font = `700 ${9.5 * px}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(`${m.code} (${m.w}×${m.h})`, x0 + m.w / 2, yBot - Math.min(hLeft, hRight) / 2);
        if (m.slopeCut) {
          ctx.fillStyle = '#B45309';
          ctx.font = `700 ${8 * px}px sans-serif`;
          ctx.fillText('EĞİM KESİM', x0 + m.w / 2, yBot - Math.min(hLeft, hRight) / 2 + 14 * px);
        }
      }

      // 5. MEP Tesisat & Priz Noktaları
      for (const mp of proj.mepPoints || []) {
        if (mp.wallId !== wall.id) continue;
        const my = H - (mp.zMm || 520);
        ctx.fillStyle = mp.type === 'water' ? '#0284C7' : (mp.type === 'gas' ? '#EA580C' : '#16A34A');
        ctx.beginPath();
        ctx.arc(mp.offsetMm, my, 40, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = `700 ${7 * px}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(mp.type === 'water' ? 'SU' : (mp.type === 'gas' ? 'GAZ' : 'PRZ'), mp.offsetMm, my);
        ctx.fillStyle = '#0F172A';
        ctx.font = `700 ${8.5 * px}px sans-serif`;
        ctx.fillText(`X:${Math.round(mp.offsetMm)} Z:${Math.round(mp.zMm || 520)}`, mp.offsetMm, my - 56);
      }

      // 6. ADeko 3-Kademeli Yatay Zincir Ölçülendirme + Üst Dolap & Sağ Dikey Kot Zinciri
      const baseSpans = wallMods.map((m) => {
        const along = (m.x - ix1) * wm.tx + (m.y - iy1) * wm.ty;
        return { s: Math.round(along - m.w / 2), e: Math.round(along + m.w / 2), w: Math.round(m.w), z: m.z || 0 };
      }).filter((x) => x.z < 1100).sort((a, b) => a.s - b.s);
      const upperSpans = wallMods.map((m) => {
        const along = (m.x - ix1) * wm.tx + (m.y - iy1) * wm.ty;
        return { s: Math.round(along - m.w / 2), e: Math.round(along + m.w / 2), w: Math.round(m.w), z: m.z || 0 };
      }).filter((x) => x.z >= 1100).sort((a, b) => a.s - b.s);

      const drawChainSeg = (xA, xB, yLine, txt, col) => {
        if (xB - xA < 25) return;
        ctx.save();
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1.2 * px;
        ctx.beginPath();
        ctx.moveTo(xA, yLine); ctx.lineTo(xB, yLine);
        ctx.moveTo(xA, yLine - 22); ctx.lineTo(xA, yLine + 22);
        ctx.moveTo(xB, yLine - 22); ctx.lineTo(xB, yLine + 22);
        ctx.stroke();
        ctx.font = `700 ${9.5 * px}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(txt, (xA + xB) / 2, yLine - 8 * px);
        ctx.restore();
      };
      for (const us of upperSpans) drawChainSeg(us.s, us.e, -90, `${us.w}`, '#1E40AF');
      for (const sp of baseSpans) drawChainSeg(sp.s, sp.e, H + 130, `${sp.w}`, '#0F766E');
      if (baseSpans.length) {
        const minS = Math.min(...baseSpans.map((b) => b.s));
        const maxE = Math.max(...baseSpans.map((b) => b.e));
        if (minS > 30) drawChainSeg(0, minS, H + 240, `${minS}`, '#64748B');
        drawChainSeg(minS, maxE, H + 240, `Grup: ${maxE - minS}`, '#1D4ED8');
        if (wm.len - maxE > 30) drawChainSeg(maxE, Math.round(wm.len), H + 240, `${Math.round(wm.len - maxE)}`, '#64748B');
      }
      drawChainSeg(0, Math.round(wm.len), H + 350, `Tam Duvar: ${Math.round(wm.len)} mm`, '#0F172A');

      // Sağ Dikey Kot Zinciri
      const drawVChain = (zA, zB, xLine, lbl, col) => {
        if (zB - zA < 35) return;
        const y1 = H - zB, y2 = H - zA;
        ctx.save();
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = 1.2 * px;
        ctx.beginPath();
        ctx.moveTo(xLine, y1); ctx.lineTo(xLine, y2);
        ctx.moveTo(xLine - 18, y1); ctx.lineTo(xLine + 18, y1);
        ctx.moveTo(xLine - 18, y2); ctx.lineTo(xLine + 18, y2);
        ctx.stroke();
        ctx.font = `700 ${8.5 * px}px sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(lbl, xLine + 24, (y1 + y2) / 2);
        ctx.restore();
      };
      const kotTicks = [0, 100, 820, 858, 1450, 2170, H].filter((z, i, arr) => z <= H && (i === 0 || z > arr[i - 1]));
      for (let i = 0; i < kotTicks.length - 1; i++) {
        drawVChain(kotTicks[i], kotTicks[i + 1], wm.len + 90, `${kotTicks[i + 1] - kotTicks[i]}`, '#0369A1');
      }
      drawVChain(0, H, wm.len + 260, `H: ${H}`, '#0F172A');
    }
  }

  global.ADekoCanvas2D = ADekoCanvas2D;
})(window);
