/**
 * BUDEKA AutoCAD 2D & Turnkey K&B Module
 * Global Mutfak, Banyo, Mobilya ve Anahtar Teslim Tadilat Mimarları için
 * AutoCAD-uyumlu 2D çizim, modifikasyon (Mirror/Rotate/Scale/Array/Explode/Fillet),
 * OSNAP adayları, AIA/K&B katman standardı ve NKBA/MEP denetim motoru.
 */
(function (global) {
  'use strict';

  const AIA_KB_LAYERS = [
    { id: 'A-WALL-EXST', name: 'A-WALL-EXST (Mevcut Duvar)', color: '#334155', visible: true, locked: false, lineType: 'solid' },
    { id: 'A-WALL-DEMO', name: 'A-WALL-DEMO (Yıkılacak Duvar)', color: '#EF4444', visible: true, locked: false, lineType: 'dashed' },
    { id: 'A-WALL-NEW', name: 'A-WALL-NEW (Yeni Duvar / Alçıpan)', color: '#10B981', visible: true, locked: false, lineType: 'solid' },
    { id: 'A-CABT-BASE', name: 'A-CABT-BASE (Alt Dolap & Ada)', color: '#B45309', visible: true, locked: false, lineType: 'solid' },
    { id: 'A-CABT-WALL', name: 'A-CABT-WALL (Üst Dolap)', color: '#2563EB', visible: true, locked: false, lineType: 'dashed' },
    { id: 'M-PLUM-FIXT', name: 'M-PLUM-FIXT (Sıhhi Tesisat)', color: '#0284C7', visible: true, locked: false, lineType: 'solid' },
    { id: 'E-POWER-EQUP', name: 'E-POWER-EQUP (Elektrik & Ankastre)', color: '#16A34A', visible: true, locked: false, lineType: 'solid' },
    { id: 'A-ANNO-DIMS', name: 'A-ANNO-DIMS (Ölçü & Kot)', color: '#DC2626', visible: true, locked: false, lineType: 'solid' },
    { id: 'A-ANNO-TEXT', name: 'A-ANNO-TEXT (Mahal & Not)', color: '#0F172A', visible: true, locked: false, lineType: 'solid' }
  ];

  const COMMAND_ALIASES = {
    l: 'line', line: 'line', cizgi: 'line', 'çizgi': 'line',
    pl: 'polyline', pline: 'polyline', polyline: 'polyline',
    rec: 'rect', rect: 'rect', dikdortgen: 'rect',
    c: 'circle', circle: 'circle', daire: 'circle',
    a: 'arc', arc: 'arc', yay: 'arc',
    tr: 'trim', trim: 'trim', buda: 'trim',
    ex: 'extend', extend: 'extend', uzat: 'extend',
    h: 'hatch', hatch: 'hatch', tarama: 'hatch',
    t: 'text', mt: 'text', text: 'text', yazi: 'text', 'yazı': 'text',
    o: 'offset', offset: 'offset',
    f: 'fillet', fillet: 'fillet',
    di: 'measure', measure: 'measure', olcu: 'measure', 'ölçü': 'measure',
    la: 'layers', layer: 'layers', layers: 'layers', katman: 'layers',
    m: 'cad_move', move: 'cad_move', tasi: 'cad_move', 'taşı': 'cad_move',
    co: 'cad_copy', cp: 'cad_copy', copy: 'cad_copy', kopyala: 'cad_copy',
    mi: 'cad_mirror', mirror: 'cad_mirror', aynala: 'cad_mirror',
    ro: 'cad_rotate', rotate: 'cad_rotate', dondur: 'cad_rotate', 'döndür': 'cad_rotate',
    sc: 'cad_scale', scale: 'cad_scale', olcekle: 'cad_scale', 'ölçekle': 'cad_scale',
    ar: 'cad_array', array: 'cad_array', cogalt: 'cad_array', 'çoğalt': 'cad_array',
    x: 'cad_explode', explode: 'cad_explode', patlat: 'cad_explode',
    i: 'cad_blocks', insert: 'cad_blocks', blok: 'cad_blocks', block: 'cad_blocks', sembol: 'cad_blocks',
    acad: 'autocad_hub', autocad: 'autocad_hub', cad: 'autocad_hub', nkba: 'autocad_hub'
  };

  function unitMultiplierToMm(unit) {
    if (unit === 'cm') return 10;
    if (unit === 'm') return 1000;
    return 1;
  }

  /**
   * AutoCAD koordinat girişini çözümler:
   * - Bağıl kartezyen: @120,0
   * - Bağıl kutupsal:  @120<45
   * - Mutlak:          300,250
   */
  function parseCoordinate(raw, anchor, displayUnit) {
    if (!raw || typeof raw !== 'string') return null;
    const s = raw.trim();
    const mult = unitMultiplierToMm(displayUnit || 'mm');
    const isRel = s.startsWith('@');
    const body = isRel ? s.slice(1).trim() : s;
    const base = isRel && anchor ? anchor : { x: 0, y: 0 };

    if (body.includes('<')) {
      const parts = body.split('<');
      if (parts.length !== 2) return null;
      const dist = Number(parts[0].replace(',', '.'));
      const angDeg = Number(parts[1].replace(',', '.'));
      if (!Number.isFinite(dist) || !Number.isFinite(angDeg)) return null;
      const rad = (angDeg * Math.PI) / 180;
      return {
        x: Math.round((base.x + Math.cos(rad) * dist * mult) * 10) / 10,
        y: Math.round((base.y + Math.sin(rad) * dist * mult) * 10) / 10
      };
    }

    if (body.includes(',') || body.includes(';')) {
      const parts = body.split(/[;,]/);
      if (parts.length !== 2) return null;
      const dx = Number(parts[0].trim());
      const dy = Number(parts[1].trim());
      if (!Number.isFinite(dx) || !Number.isFinite(dy)) return null;
      return {
        x: Math.round((base.x + dx * mult) * 10) / 10,
        y: Math.round((base.y + dy * mult) * 10) / 10
      };
    }
    return null;
  }

  function resolveCommand(rawCmd) {
    if (!rawCmd || typeof rawCmd !== 'string') return null;
    const clean = rawCmd.trim().toLowerCase();
    return COMMAND_ALIASES[clean] || null;
  }

  function cloneEntity(ent) {
    return JSON.parse(JSON.stringify(ent));
  }

  function getEntityCenter(ent) {
    if (!ent) return { x: 0, y: 0 };
    if (ent.type === 'line' || ent.type === 'rect') {
      return { x: (ent.x1 + ent.x2) / 2, y: (ent.y1 + ent.y2) / 2 };
    }
    if (ent.type === 'circle' || ent.type === 'arc') {
      return { x: ent.cx, y: ent.cy };
    }
    if (ent.type === 'text' || ent.type === 'block') {
      return { x: ent.x, y: ent.y };
    }
    const pts = ent.points || ent.polygon;
    if (Array.isArray(pts) && pts.length) {
      let sx = 0, sy = 0;
      for (const p of pts) { sx += p.x; sy += p.y; }
      return { x: sx / pts.length, y: sy / pts.length };
    }
    return { x: 0, y: 0 };
  }

  function transformPoint(pt, fn) {
    const res = fn(pt.x, pt.y);
    return { x: Math.round(res.x * 10) / 10, y: Math.round(res.y * 10) / 10 };
  }

  function applyPointTransform(ent, fn) {
    const copy = cloneEntity(ent);
    if (copy.type === 'line') {
      const p1 = transformPoint({ x: copy.x1, y: copy.y1 }, fn);
      const p2 = transformPoint({ x: copy.x2, y: copy.y2 }, fn);
      copy.x1 = p1.x; copy.y1 = p1.y; copy.x2 = p2.x; copy.y2 = p2.y;
    } else if (copy.type === 'rect') {
      const pts = [
        transformPoint({ x: copy.x1, y: copy.y1 }, fn),
        transformPoint({ x: copy.x2, y: copy.y1 }, fn),
        transformPoint({ x: copy.x2, y: copy.y2 }, fn),
        transformPoint({ x: copy.x1, y: copy.y2 }, fn)
      ];
      // Dönüş sonrası eksene paralel kalmayabilir; gerekirse polyline'a çevir
      const axisAligned = Math.abs(pts[0].y - pts[1].y) < 0.5 && Math.abs(pts[1].x - pts[2].x) < 0.5;
      if (axisAligned) {
        copy.x1 = pts[0].x; copy.y1 = pts[0].y;
        copy.x2 = pts[2].x; copy.y2 = pts[2].y;
      } else {
        delete copy.x1; delete copy.y1; delete copy.x2; delete copy.y2;
        copy.type = 'polyline';
        copy.points = pts;
        copy.closed = true;
      }
    } else if (copy.type === 'circle' || copy.type === 'arc') {
      const c = transformPoint({ x: copy.cx, y: copy.cy }, fn);
      copy.cx = c.x; copy.cy = c.y;
    } else if (copy.type === 'text' || copy.type === 'block') {
      const p = transformPoint({ x: copy.x, y: copy.y }, fn);
      copy.x = p.x; copy.y = p.y;
    } else if (copy.type === 'polyline' && Array.isArray(copy.points)) {
      copy.points = copy.points.map((p) => transformPoint(p, fn));
    } else if (copy.type === 'hatch' && Array.isArray(copy.polygon)) {
      copy.polygon = copy.polygon.map((p) => transformPoint(p, fn));
    }
    return copy;
  }

  function moveEntity(store, entId, dxMm, dyMm) {
    const dx = Number(dxMm) || 0;
    const dy = Number(dyMm) || 0;
    let moved = null;
    store.mutate((proj) => {
      const idx = (proj.cadEntities || []).findIndex((e) => e.id === entId);
      if (idx < 0) return;
      moved = applyPointTransform(proj.cadEntities[idx], (x, y) => ({ x: x + dx, y: y + dy }));
      proj.cadEntities[idx] = moved;
    }, { reason: 'autocad_move' });
    return moved;
  }

  function copyEntity(store, entId, dxMm, dyMm, count) {
    const dx = Number(dxMm) || 0;
    const dy = Number(dyMm) || 0;
    const n = Math.max(1, Math.min(50, Math.round(Number(count) || 1)));
    const created = [];
    store.mutate((proj) => {
      const src = (proj.cadEntities || []).find((e) => e.id === entId);
      if (!src) return;
      for (let i = 1; i <= n; i++) {
        const dup = applyPointTransform(src, (x, y) => ({ x: x + dx * i, y: y + dy * i }));
        dup.id = global.ADekoWizards.uid('cad');
        proj.cadEntities.push(dup);
        created.push(dup);
      }
    }, { reason: 'autocad_copy' });
    return created;
  }

  function mirrorEntity(store, entId, p1, p2, keepSource) {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1e-6) return null;
    const ux = dx / Math.sqrt(len2);
    const uy = dy / Math.sqrt(len2);

    const reflect = (x, y) => {
      const vx = x - p1.x;
      const vy = y - p1.y;
      const dot = vx * ux + vy * uy;
      const px = p1.x + dot * ux;
      const py = p1.y + dot * uy;
      return { x: 2 * px - x, y: 2 * py - y };
    };

    let result = null;
    store.mutate((proj) => {
      const idx = (proj.cadEntities || []).findIndex((e) => e.id === entId);
      if (idx < 0) return;
      const src = proj.cadEntities[idx];
      const mir = applyPointTransform(src, reflect);
      if (mir.type === 'arc') {
        const axisAng = Math.atan2(dy, dx);
        const s0 = mir.startAngle;
        const e0 = mir.endAngle;
        mir.startAngle = 2 * axisAng - e0;
        mir.endAngle = 2 * axisAng - s0;
      }
      if (keepSource) {
        mir.id = global.ADekoWizards.uid('cad');
        proj.cadEntities.push(mir);
      } else {
        proj.cadEntities[idx] = mir;
      }
      result = mir;
    }, { reason: 'autocad_mirror' });
    if (result) store.select('cad', result.id);
    return result;
  }

  function rotateEntity(store, entId, center, angleDeg, keepSource) {
    const rad = ((Number(angleDeg) || 0) * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const cx = center.x;
    const cy = center.y;
    const rot = (x, y) => ({
      x: cx + (x - cx) * c - (y - cy) * s,
      y: cy + (x - cx) * s + (y - cy) * c
    });

    let result = null;
    store.mutate((proj) => {
      const idx = (proj.cadEntities || []).findIndex((e) => e.id === entId);
      if (idx < 0) return;
      const src = proj.cadEntities[idx];
      const out = applyPointTransform(src, rot);
      if (out.type === 'arc') {
        out.startAngle += rad;
        out.endAngle += rad;
      } else if (out.type === 'block') {
        out.rotDeg = ((out.rotDeg || 0) + (Number(angleDeg) || 0)) % 360;
      }
      if (keepSource) {
        out.id = global.ADekoWizards.uid('cad');
        proj.cadEntities.push(out);
      } else {
        proj.cadEntities[idx] = out;
      }
      result = out;
    }, { reason: 'autocad_rotate' });
    if (result) store.select('cad', result.id);
    return result;
  }

  function scaleEntity(store, entId, center, factor) {
    const k = Number(factor);
    if (!Number.isFinite(k) || k <= 0.01) return null;
    const cx = center.x;
    const cy = center.y;
    let result = null;
    store.mutate((proj) => {
      const idx = (proj.cadEntities || []).findIndex((e) => e.id === entId);
      if (idx < 0) return;
      const src = proj.cadEntities[idx];
      const out = applyPointTransform(src, (x, y) => ({ x: cx + (x - cx) * k, y: cy + (y - cy) * k }));
      if (out.type === 'circle' || out.type === 'arc') {
        out.r = Math.max(5, Math.round(out.r * k));
      } else if (out.type === 'text') {
        out.sizeMm = Math.max(40, Math.round((out.sizeMm || 140) * k));
      } else if (out.type === 'block') {
        out.scale = Math.max(0.1, Math.round(((out.scale || 1) * k) * 100) / 100);
      }
      proj.cadEntities[idx] = out;
      result = out;
    }, { reason: 'autocad_scale' });
    return result;
  }

  function arrayEntity(store, entId, opts) {
    const cfg = opts || {};
    const mode = cfg.mode === 'polar' ? 'polar' : 'rect';
    const created = [];
    store.mutate((proj) => {
      const src = (proj.cadEntities || []).find((e) => e.id === entId);
      if (!src) return;
      if (mode === 'rect') {
        const rows = Math.max(1, Math.min(20, Math.round(Number(cfg.rows) || 1)));
        const cols = Math.max(1, Math.min(20, Math.round(Number(cfg.cols) || 2)));
        const dx = Number(cfg.dxMm) || 300;
        const dy = Number(cfg.dyMm) || 300;
        for (let r = 0; r < rows; r++) {
          for (let col = 0; col < cols; col++) {
            if (r === 0 && col === 0) continue;
            const dup = applyPointTransform(src, (x, y) => ({ x: x + col * dx, y: y + r * dy }));
            dup.id = global.ADekoWizards.uid('cad');
            proj.cadEntities.push(dup);
            created.push(dup);
          }
        }
      } else {
        const count = Math.max(2, Math.min(36, Math.round(Number(cfg.count) || 4)));
        const totalDeg = Number(cfg.totalAngleDeg) || 360;
        const center = cfg.center || getEntityCenter(src);
        const stepDeg = totalDeg / (Math.abs(totalDeg) >= 360 ? count : Math.max(1, count - 1));
        for (let i = 1; i < count; i++) {
          const rad = (stepDeg * i * Math.PI) / 180;
          const c = Math.cos(rad);
          const s = Math.sin(rad);
          const dup = applyPointTransform(src, (x, y) => ({
            x: center.x + (x - center.x) * c - (y - center.y) * s,
            y: center.y + (x - center.x) * s + (y - center.y) * c
          }));
          if (dup.type === 'arc') {
            dup.startAngle += rad;
            dup.endAngle += rad;
          }
          dup.id = global.ADekoWizards.uid('cad');
          proj.cadEntities.push(dup);
          created.push(dup);
        }
      }
    }, { reason: 'autocad_array' });
    return created;
  }

  function explodeEntity(store, entId) {
    const created = [];
    store.mutate((proj) => {
      const list = proj.cadEntities || [];
      const idx = list.findIndex((e) => e.id === entId);
      if (idx < 0) return;
      const ent = list[idx];
      if (ent.type === 'block' && global.BudekaCadBlocks?.getWorldPrimitives) {
        const prims = global.BudekaCadBlocks.getWorldPrimitives(ent);
        if (!prims.length) return;
        list.splice(idx, 1);
        for (const p of prims) {
          const item = Object.assign({
            id: global.ADekoWizards.uid('cad'),
            layer: ent.layer || 'cad2d',
            color: ent.color || '#FFFFFF'
          }, p);
          list.push(item);
          created.push(item);
        }
        return;
      }
      let pts = null;
      let closed = false;
      if (ent.type === 'rect') {
        pts = [
          { x: ent.x1, y: ent.y1 },
          { x: ent.x2, y: ent.y1 },
          { x: ent.x2, y: ent.y2 },
          { x: ent.x1, y: ent.y2 }
        ];
        closed = true;
      } else if (ent.type === 'polyline' && Array.isArray(ent.points) && ent.points.length >= 2) {
        pts = ent.points;
        closed = !!ent.closed;
      }
      if (!pts) return;
      list.splice(idx, 1);
      const segCount = closed ? pts.length : pts.length - 1;
      for (let i = 0; i < segCount; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (Math.hypot(b.x - a.x, b.y - a.y) < 1) continue;
        const seg = {
          id: global.ADekoWizards.uid('cad'),
          type: 'line',
          layer: ent.layer || 'cad2d',
          color: ent.color || '#1D4ED8',
          x1: a.x, y1: a.y, x2: b.x, y2: b.y
        };
        list.push(seg);
        created.push(seg);
      }
    }, { reason: 'autocad_explode' });
    return created;
  }

  function filletLines(store, id1, id2, radiusMm) {
    const r = Math.max(0, Number(radiusMm) || 0);
    let ok = false;
    store.mutate((proj) => {
      const list = proj.cadEntities || [];
      const l1 = list.find((e) => e.id === id1 && e.type === 'line');
      const l2 = list.find((e) => e.id === id2 && e.type === 'line');
      if (!l1 || !l2) return;
      const hit = global.ADekoGeometry.lineIntersection(
        { x: l1.x1, y: l1.y1 }, { x: l1.x2, y: l1.y2 },
        { x: l2.x1, y: l2.y1 }, { x: l2.x2, y: l2.y2 },
        true, true
      );
      if (!hit) return;
      // Her çizginin kesişime daha uzak ucunu koru, yakın ucunu kesişime çek
      const d1a = Math.hypot(l1.x1 - hit.x, l1.y1 - hit.y);
      const d1b = Math.hypot(l1.x2 - hit.x, l1.y2 - hit.y);
      if (d1a >= d1b) { l1.x2 = Math.round(hit.x); l1.y2 = Math.round(hit.y); }
      else { l1.x1 = Math.round(hit.x); l1.y1 = Math.round(hit.y); }

      const d2a = Math.hypot(l2.x1 - hit.x, l2.y1 - hit.y);
      const d2b = Math.hypot(l2.x2 - hit.x, l2.y2 - hit.y);
      if (d2a >= d2b) { l2.x2 = Math.round(hit.x); l2.y2 = Math.round(hit.y); }
      else { l2.x1 = Math.round(hit.x); l2.y1 = Math.round(hit.y); }

      if (r > 5) {
        const u1x = (d1a >= d1b ? l1.x1 - hit.x : l1.x2 - hit.x);
        const u1y = (d1a >= d1b ? l1.y1 - hit.y : l1.y2 - hit.y);
        const len1 = Math.hypot(u1x, u1y) || 1;
        const u2x = (d2a >= d2b ? l2.x1 - hit.x : l2.x2 - hit.x);
        const u2y = (d2a >= d2b ? l2.y1 - hit.y : l2.y2 - hit.y);
        const len2 = Math.hypot(u2x, u2y) || 1;
        const trimD = Math.min(r, len1 * 0.45, len2 * 0.45);
        const t1 = { x: hit.x + (u1x / len1) * trimD, y: hit.y + (u1y / len1) * trimD };
        const t2 = { x: hit.x + (u2x / len2) * trimD, y: hit.y + (u2y / len2) * trimD };
        if (d1a >= d1b) { l1.x2 = Math.round(t1.x); l1.y2 = Math.round(t1.y); }
        else { l1.x1 = Math.round(t1.x); l1.y1 = Math.round(t1.y); }
        if (d2a >= d2b) { l2.x2 = Math.round(t2.x); l2.y2 = Math.round(t2.y); }
        else { l2.x1 = Math.round(t2.x); l2.y1 = Math.round(t2.y); }
        list.push({
          id: global.ADekoWizards.uid('cad'),
          type: 'line',
          layer: l1.layer || 'cad2d',
          color: l1.color || '#1D4ED8',
          x1: Math.round(t1.x), y1: Math.round(t1.y),
          x2: Math.round(t2.x), y2: Math.round(t2.y)
        });
      }
      ok = true;
    }, { reason: 'autocad_fillet' });
    return ok;
  }

  /**
   * 2D CAD objeleri için OSNAP adaylarını üretir (Endpoint, Midpoint, Center, Intersection)
   */
  function collectCadSnapCandidates(project, activeOsnaps) {
    const flags = activeOsnaps || { endpoint: true, midpoint: true, center: true, intersection: true };
    const out = [];
    const ents = (project && project.cadEntities) || [];
    const lines = [];

    for (const ent of ents) {
      if (ent.type === 'line') {
        if (flags.endpoint) {
          out.push({ x: ent.x1, y: ent.y1, kind: 'endpoint', prio: 1 });
          out.push({ x: ent.x2, y: ent.y2, kind: 'endpoint', prio: 1 });
        }
        if (flags.midpoint) {
          out.push({ x: (ent.x1 + ent.x2) / 2, y: (ent.y1 + ent.y2) / 2, kind: 'midpoint', prio: 2 });
        }
        lines.push({ x1: ent.x1, y1: ent.y1, x2: ent.x2, y2: ent.y2 });
      } else if (ent.type === 'rect') {
        const corners = [
          { x: ent.x1, y: ent.y1 },
          { x: ent.x2, y: ent.y1 },
          { x: ent.x2, y: ent.y2 },
          { x: ent.x1, y: ent.y2 }
        ];
        for (let i = 0; i < 4; i++) {
          const a = corners[i];
          const b = corners[(i + 1) % 4];
          if (flags.endpoint) out.push({ x: a.x, y: a.y, kind: 'endpoint', prio: 1 });
          if (flags.midpoint) out.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, kind: 'midpoint', prio: 2 });
          lines.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        }
        if (flags.center) {
          out.push({ x: (ent.x1 + ent.x2) / 2, y: (ent.y1 + ent.y2) / 2, kind: 'center', prio: 2 });
        }
      } else if (ent.type === 'polyline' && Array.isArray(ent.points)) {
        const pts = ent.points;
        for (let i = 0; i < pts.length; i++) {
          if (flags.endpoint) out.push({ x: pts[i].x, y: pts[i].y, kind: 'endpoint', prio: 1 });
          if (i < pts.length - 1 || ent.closed) {
            const nxt = pts[(i + 1) % pts.length];
            if (flags.midpoint) out.push({ x: (pts[i].x + nxt.x) / 2, y: (pts[i].y + nxt.y) / 2, kind: 'midpoint', prio: 2 });
            lines.push({ x1: pts[i].x, y1: pts[i].y, x2: nxt.x, y2: nxt.y });
          }
        }
      } else if (ent.type === 'circle' || ent.type === 'arc') {
        if (flags.center) out.push({ x: ent.cx, y: ent.cy, kind: 'center', prio: 1 });
        if (ent.type === 'circle' && flags.endpoint) {
          out.push({ x: ent.cx + ent.r, y: ent.cy, kind: 'quadrant', prio: 2 });
          out.push({ x: ent.cx - ent.r, y: ent.cy, kind: 'quadrant', prio: 2 });
          out.push({ x: ent.cx, y: ent.cy + ent.r, kind: 'quadrant', prio: 2 });
          out.push({ x: ent.cx, y: ent.cy - ent.r, kind: 'quadrant', prio: 2 });
        }
      } else if (ent.type === 'block') {
        if (flags.endpoint || flags.center) {
          out.push({ x: ent.x, y: ent.y, kind: 'center', prio: 1 });
        }
      }
    }

    if (flags.intersection && lines.length >= 2 && lines.length <= 80 && global.ADekoGeometry?.lineIntersection) {
      for (let i = 0; i < lines.length; i++) {
        for (let j = i + 1; j < lines.length; j++) {
          const hit = global.ADekoGeometry.lineIntersection(
            { x: lines[i].x1, y: lines[i].y1 }, { x: lines[i].x2, y: lines[i].y2 },
            { x: lines[j].x1, y: lines[j].y1 }, { x: lines[j].x2, y: lines[j].y2 },
            false, false
          );
          if (hit) out.push({ x: hit.x, y: hit.y, kind: 'intersection', prio: 1 });
        }
      }
    }
    return out;
  }

  function ensureArchitecturalLayers(store) {
    let added = 0;
    store.mutate((proj) => {
      if (!Array.isArray(proj.layers)) proj.layers = [];
      for (const def of AIA_KB_LAYERS) {
        if (!proj.layers.some((l) => l.id === def.id)) {
          proj.layers.push(Object.assign({}, def));
          added++;
        }
      }
    }, { reason: 'autocad_aia_layers' });
    return added;
  }

  /**
   * Global NKBA + Anahtar Teslim Tadilat + MEP Denetim Raporu
   */
  function auditTurnkeyNKBA(project, rooms) {
    const findings = [];
    const mods = (project && project.modules) || [];
    const walls = (project && project.walls) || [];
    const mep = (project && project.mepPoints) || [];

    // 1. Yıkım / Yeni duvar metraj özeti
    let exstM = 0, demoM = 0, newM = 0;
    for (const w of walls) {
      const lenM = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / 1000;
      if (w.renoStatus === 'demolish') demoM += lenM;
      else if (w.renoStatus === 'new_wall') newM += lenM;
      else exstM += lenM;
    }
    findings.push({
      level: 'info',
      code: 'RENO-WALLS',
      title: 'Tadilat Duvar Metrajı',
      detail: `Mevcut: ${exstM.toFixed(2)} m · Yıkım: ${demoM.toFixed(2)} m · Yeni Örülecek: ${newM.toFixed(2)} m`
    });

    // 2. NKBA Geçiş Mesafesi (Karşılıklı dolap / ada arası >= 1050 mm)
    for (let i = 0; i < mods.length; i++) {
      const a = mods[i];
      if ((a.z || 0) >= 1200) continue;
      for (let j = i + 1; j < mods.length; j++) {
        const b = mods[j];
        if ((b.z || 0) >= 1200) continue;
        const cA = { x: a.x, y: a.y };
        const cB = { x: b.x, y: b.y };
        const dist = Math.hypot(cB.x - cA.x, cB.y - cA.y);
        if (dist < 400 || dist > 1900) continue;
        // Karşılıklı yönelim kontrolü (açı farkı ~180 deg)
        const angDiff = Math.abs((((a.rotDeg || 0) - (b.rotDeg || 0) + 540) % 360) - 180);
        if (angDiff < 25) {
          const clearMm = Math.round(dist - (a.d || 600) - (b.d || 600));
          if (clearMm > 200 && clearMm < 1050) {
            findings.push({
              level: 'warn',
              code: 'NKBA-AISLE',
              title: 'NKBA Çalışma Koridoru Dar',
              detail: `${a.code || a.name} ↔ ${b.code || b.name} arası net geçiş ${Math.round(clearMm / 10)} cm (NKBA önerisi ≥ 105 cm)`
            });
          }
        }
      }
    }

    // 3. Islak Hacim & Ankastre MEP (Elektrik/Su/Baca) Koordinasyonu
    for (const m of mods) {
      const tag = `${m.code || ''} ${m.name || ''} ${m.appliance || ''}`.toLowerCase();
      const needsWater = /evye|sink|bulasik|bulaşık|lavabo|klozet|wc|duş|dus|wash/.test(tag);
      const needsPower = /firin|fırın|ocak|ankastre|buzdolab|bulasik|bulaşık|davlumbaz|kombi/.test(tag);
      if (needsWater) {
        const hasWater = mep.some((p) => (p.type === 'water' || p.type === 'drain') && Math.hypot(p.x - m.x, p.y - m.y) < 1200);
        if (!hasWater) {
          findings.push({
            level: 'warn',
            code: 'MEP-PLUM',
            title: 'Su / Gider Noktası Eksik',
            detail: `${m.code || m.name} çevresinde (120 cm içinde) su/gider MEP noktası yok (Öneri: Gider 50 cm, Sıcak/Soğuk 55 cm AFF)`
          });
        }
      }
      if (needsPower) {
        const hasSocket = mep.some((p) => (p.type === 'socket' || p.type === 'gas') && Math.hypot(p.x - m.x, p.y - m.y) < 1200);
        if (!hasSocket) {
          findings.push({
            level: 'warn',
            code: 'MEP-ELEC',
            title: 'Elektrik / Gaz Bağlantısı Eksik',
            detail: `${m.code || m.name} için priz/gaz noktası işlenmemiş (Öneri: Tezgah üstü 105 cm, cihaz arkası 45 cm AFF)`
          });
        }
      }
    }

    // 4. Oda net alan özeti
    const totalArea = (rooms || []).reduce((acc, r) => acc + (r.areaM2 || 0), 0);
    if (totalArea > 0) {
      findings.push({
        level: 'ok',
        code: 'AREA-SUM',
        title: 'Net Mahal Alanı',
        detail: `${(rooms || []).length} mahal · Toplam ${totalArea.toFixed(2)} m²`
      });
    }

    return findings;
  }

  function openAutoCadDialog(app, store) {
    let dlg = document.getElementById('budeka-autocad-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'budeka-autocad-dialog';
      dlg.className = 'studio-help';
      dlg.style.maxWidth = '780px';
      dlg.style.width = '95vw';
      document.body.appendChild(dlg);
    }

    const sel = store.getSelectedEntity();
    const isCad = store.ui.selectedType === 'cad' && sel;
    const osnaps = store.ui.osnapModes || { endpoint: true, midpoint: true, center: true, intersection: true };
    const report = auditTurnkeyNKBA(store.project, store.rooms);
    const layers = store.project.layers || [];
    const activeLayer = store.ui.activeCadLayer || 'cad2d';

    dlg.replaceChildren();
    const h2 = document.createElement('h2');
    h2.textContent = 'AutoCAD 2D & Mimari Tadilat Stüdyosu';
    dlg.appendChild(h2);

    const sub = document.createElement('p');
    sub.className = 'studio-note';
    sub.textContent = isCad
      ? `Seçili 2D CAD Objesi: ${sel.type.toUpperCase()} (${sel.id}) · Katman: ${sel.layer || 'cad2d'}`
      : 'Düzenleme için plandan bir 2D CAD objesi seçin veya aşağıdan aktif çizim katmanı / NKBA denetimini kullanın.';
    dlg.appendChild(sub);

    // 0. Aktif Çizim Katmanı & AIA/K&B Katman Yükleyici
    const layerBar = document.createElement('div');
    layerBar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0;padding:8px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;';
    const layerLbl = document.createElement('strong');
    layerLbl.style.fontSize = '12px';
    layerLbl.textContent = 'Aktif CAD Katmanı:';
    const layerSel = document.createElement('select');
    layerSel.className = 'studio-search';
    layerSel.style.width = 'auto';
    layerSel.style.minWidth = '210px';
    for (const l of layers) {
      const o = document.createElement('option');
      o.value = l.id;
      o.textContent = l.name || l.id;
      layerSel.appendChild(o);
    }
    layerSel.value = layers.some((l) => l.id === activeLayer) ? activeLayer : (layers[0]?.id || 'cad2d');
    layerSel.addEventListener('change', () => {
      store.setUI({ activeCadLayer: layerSel.value });
      app.toast(`Aktif CAD katmanı: ${layerSel.value}`);
    });
    const aiaBtn = document.createElement('button');
    aiaBtn.type = 'button';
    aiaBtn.className = 'studio-btn';
    aiaBtn.textContent = '+ AIA / K&B Tadilat Katmanlarını Yükle';
    aiaBtn.addEventListener('click', () => {
      const added = ensureArchitecturalLayers(store);
      app.toast(added ? `${added} adet AIA/K&B katmanı eklendi` : 'Tüm AIA/K&B katmanları zaten mevcut');
      openAutoCadDialog(app, store);
    });
    layerBar.append(layerLbl, layerSel, aiaBtn);
    dlg.appendChild(layerBar);

    // 1. Parametrik Modifikasyon Paneli (Zero window.prompt)
    const paramGrid = document.createElement('div');
    paramGrid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:8px 0;';
    const mkInput = (label, val, type) => {
      const wrap = document.createElement('label');
      wrap.className = 'prop-field';
      wrap.textContent = label;
      const inp = document.createElement('input');
      inp.className = 'studio-search';
      inp.type = type || 'number';
      inp.step = 'any';
      inp.value = val;
      wrap.appendChild(inp);
      paramGrid.appendChild(wrap);
      return inp;
    };
    const inDx = mkInput('ΔX (mm)', '500');
    const inDy = mkInput('ΔY (mm)', '0');
    const inAng = mkInput('Açı (°)', '90');
    const inScale = mkInput('Ölçek (×)', '1.5');
    const inRows = mkInput('Array Satır', '2');
    const inCols = mkInput('Array Sütun', '3');
    dlg.appendChild(paramGrid);

    const modBox = document.createElement('div');
    modBox.className = 'studio-tool-grid';
    modBox.style.marginTop = '8px';

    const mkAction = (label, fn, disabled) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'studio-btn';
      b.textContent = label;
      b.disabled = !!disabled;
      b.addEventListener('click', fn);
      return b;
    };

    const lines = (store.project.cadEntities || []).filter((e) => e.type === 'line');
    const canFillet = isCad && sel.type === 'line' && lines.length >= 2;

    modBox.append(
      mkAction('Taşı (Move)', () => {
        moveEntity(store, sel.id, Number(inDx.value) || 0, Number(inDy.value) || 0);
        app.toast('Obje taşındı');
        dlg.close();
      }, !isCad),
      mkAction('Kopyala (Copy)', () => {
        copyEntity(store, sel.id, Number(inDx.value) || 0, Number(inDy.value) || 0, 1);
        app.toast('Obje kopyalandı');
        dlg.close();
      }, !isCad),
      mkAction('Aynala X (Mirror)', () => {
        const c = getEntityCenter(sel);
        mirrorEntity(store, sel.id, c, { x: c.x + 100, y: c.y }, true);
        app.toast('Obje X ekseninde aynalandı');
        dlg.close();
      }, !isCad),
      mkAction('Aynala Y (Mirror)', () => {
        const c = getEntityCenter(sel);
        mirrorEntity(store, sel.id, c, { x: c.x, y: c.y + 100 }, true);
        app.toast('Obje Y ekseninde aynalandı');
        dlg.close();
      }, !isCad),
      mkAction('Döndür (Rotate)', () => {
        const deg = Number(inAng.value) || 0;
        rotateEntity(store, sel.id, getEntityCenter(sel), deg, false);
        app.toast(`Obje ${deg}° döndürüldü`);
        dlg.close();
      }, !isCad),
      mkAction('Ölçekle (Scale)', () => {
        const k = Number(inScale.value) || 1;
        scaleEntity(store, sel.id, getEntityCenter(sel), k);
        app.toast(`Ölçek ×${k} uygulandı`);
        dlg.close();
      }, !isCad),
      mkAction('Çoğalt (Array)', () => {
        const created = arrayEntity(store, sel.id, {
          mode: 'rect',
          rows: Number(inRows.value) || 2,
          cols: Number(inCols.value) || 2,
          dxMm: Number(inDx.value) || 400,
          dyMm: Number(inDy.value) || 400
        });
        app.toast(`${created.length} adet kopya üretildi`);
        dlg.close();
      }, !isCad),
      mkAction('Patlat (Explode)', () => {
        const segs = explodeEntity(store, sel.id);
        app.toast(segs.length ? `${segs.length} çizgiye patlatıldı` : 'Bu obje patlatılamaz');
        dlg.close();
      }, !isCad),
      mkAction('Köşe Birleştir (Fillet)', () => {
        const other = [...lines].reverse().find((l) => l.id !== sel.id);
        if (!other) return;
        const ok = filletLines(store, sel.id, other.id, 0);
        app.toast(ok ? 'İki çizgi kesişimde birleştirildi' : 'Çizgiler paralel, birleştirilemedi');
        dlg.close();
      }, !canFillet),
      mkAction('Fareyle Taşı (M)', () => { dlg.close(); app.setActiveTool('cad_move'); app.toast('Tuvalde 1. noktayı tıklayın'); }, false),
      mkAction('Fareyle Kopyala (CO)', () => { dlg.close(); app.setActiveTool('cad_copy'); app.toast('Tuvalde 1. noktayı tıklayın'); }, false),
      mkAction('Fareyle Döndür (RO)', () => { dlg.close(); app.setActiveTool('cad_rotate'); app.toast('Merkez noktayı tıklayın'); }, false),
      mkAction('Fareyle Aynala (MI)', () => { dlg.close(); app.setActiveTool('cad_mirror'); app.toast('Ayna ekseni 1. noktayı tıklayın'); }, false),
      mkAction('Blok Yap (BLOCK)', () => {
        try {
          const def = global.BudekaCadPro.createCustomBlockFromSelection(store, 'Özel Blok');
          app.toast(`Özel blok kaydedildi: ${def.name} (${def.code})`);
          dlg.close();
        } catch (err) { app.toast(err.message); }
      }, !isCad),
      mkAction('DXF Altlık (XREF)', () => {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = '.dxf';
        inp.onchange = () => {
          const f = inp.files && inp.files[0];
          if (!f) return;
          const r = new FileReader();
          r.onload = () => {
            try {
              const cnt = global.BudekaCadPro.importDXFAsUnderlay(r.result, store);
              app.toast(`${cnt} adet XREF vektör altlığı eklendi`);
              dlg.close();
            } catch (err) { app.toast(err.message); }
          };
          r.readAsText(f);
        };
        inp.click();
      }, false),
      mkAction('IFC (BIM) İçe Aktar', () => {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = '.ifc';
        inp.onchange = () => {
          const f = inp.files && inp.files[0];
          if (!f) return;
          const r = new FileReader();
          r.onload = () => {
            try {
              const cnt = global.BudekaBIM.importIFCText(r.result, store);
              app.toast(`${cnt} adet BIM duvarı içe aktarıldı`);
              dlg.close();
            } catch (err) { app.toast(err.message); }
          };
          r.readAsText(f);
        };
        inp.click();
      }, false),
      mkAction('Usta MEP Pafta PDF', () => {
        try {
          const cnt = global.BudekaCadPro.generateMepElevationPDF(store.project);
          app.toast(`${cnt} duvarlı MEP Cephe Paftası indirildi`);
        } catch (err) { app.toast(err.message); }
      }, false),
      mkAction('Şantiye Klavyesi', () => {
        dlg.close();
        global.BudekaCadPro.openTouchMeasureKeypad(app);
      }, false),
      mkAction('Otomatik Yedeği Yükle', () => {
        try {
          const ts = global.BudekaCadPro.restoreAutoBackup(store);
          app.canvas2d?.fitView();
          app.toast(`Otomatik yedek geri yüklendi (${ts})`);
          dlg.close();
        } catch (err) { app.toast(err.message); }
      }, false)
    );
    dlg.appendChild(modBox);

    // 2. OSNAP Kontrolleri
    const osTitle = document.createElement('h3');
    osTitle.textContent = 'OSNAP Yakalama Modları';
    osTitle.style.marginTop = '14px';
    dlg.appendChild(osTitle);

    const osRow = document.createElement('div');
    osRow.style.display = 'flex';
    osRow.style.flexWrap = 'wrap';
    osRow.style.gap = '12px';
    for (const [k, lbl] of [['endpoint', 'Uç Nokta (□)'], ['midpoint', 'Orta Nokta (△)'], ['center', 'Merkez (○)'], ['intersection', 'Kesişim (×)']]) {
      const lab = document.createElement('label');
      lab.style.display = 'inline-flex';
      lab.style.alignItems = 'center';
      lab.style.gap = '5px';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = osnaps[k] !== false;
      cb.addEventListener('change', () => {
        const next = Object.assign({}, osnaps, { [k]: cb.checked });
        store.setUI({ osnapModes: next });
      });
      lab.append(cb, document.createTextNode(lbl));
      osRow.appendChild(lab);
    }
    dlg.appendChild(osRow);

    // 3. NKBA & Anahtar Teslim Tadilat Denetimi
    const repTitle = document.createElement('h3');
    repTitle.textContent = 'NKBA & Anahtar Teslim Tadilat / MEP Denetimi';
    repTitle.style.marginTop = '14px';
    dlg.appendChild(repTitle);

    const ul = document.createElement('ul');
    ul.style.margin = '6px 0 12px 18px';
    ul.style.padding = '0';
    for (const item of report) {
      const li = document.createElement('li');
      li.style.marginBottom = '4px';
      const badge = item.level === 'warn' ? '⚠️' : item.level === 'ok' ? '✅' : 'ℹ️';
      li.textContent = `${badge} [${item.code}] ${item.title}: ${item.detail}`;
      ul.appendChild(li);
    }
    dlg.appendChild(ul);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'studio-primary';
    closeBtn.textContent = 'Kapat';
    closeBtn.addEventListener('click', () => dlg.close());
    dlg.appendChild(closeBtn);

    if (!dlg.open) dlg.showModal();
  }

  function closeContextMenu() {
    const old = document.getElementById('budeka-cad-context-menu');
    if (old) old.remove();
  }

  function openContextMenu(clientX, clientY, cadEntity, app, store) {
    closeContextMenu();
    const menu = document.createElement('div');
    menu.id = 'budeka-cad-context-menu';
    menu.style.cssText = 'position:fixed;z-index:9999;min-width:210px;background:#ffffff;border:1px solid #cbd5e1;border-radius:10px;box-shadow:0 12px 30px rgba(15,23,42,.18);padding:6px;display:flex;flex-direction:column;gap:2px;font-family:inherit;';
    const vw = window.innerWidth, vh = window.innerHeight;
    menu.style.left = `${Math.min(clientX, vw - 225)}px`;
    menu.style.top = `${Math.min(clientY, vh - 320)}px`;

    const addItem = (label, fn, danger) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = `text-align:left;padding:7px 10px;border:0;background:transparent;border-radius:6px;font-size:12.5px;font-weight:600;cursor:pointer;color:${danger ? '#dc2626' : '#0f172a'};`;
      b.addEventListener('mouseenter', () => { b.style.background = danger ? '#fef2f2' : '#f1f5f9'; });
      b.addEventListener('mouseleave', () => { b.style.background = 'transparent'; });
      b.addEventListener('click', () => { closeContextMenu(); fn(); });
      menu.appendChild(b);
    };

    if (cadEntity) {
      const hdr = document.createElement('div');
      hdr.textContent = `CAD: ${cadEntity.type.toUpperCase()} · ${cadEntity.layer || 'cad2d'}`;
      hdr.style.cssText = 'padding:4px 10px 6px;font-size:11px;font-weight:700;color:#64748b;border-bottom:1px solid #e2e8f0;margin-bottom:4px;';
      menu.appendChild(hdr);

      addItem('↻ 90° Döndür', () => {
        rotateEntity(store, cadEntity.id, getEntityCenter(cadEntity), 90, false);
        app?.toast('90° döndürüldü');
      });
      addItem('⇄ Yatay Aynala (X)', () => {
        const c = getEntityCenter(cadEntity);
        mirrorEntity(store, cadEntity.id, c, { x: c.x + 100, y: c.y }, true);
        app?.toast('Yatay aynalandı');
      });
      addItem('⇅ Dikey Aynala (Y)', () => {
        const c = getEntityCenter(cadEntity);
        mirrorEntity(store, cadEntity.id, c, { x: c.x, y: c.y + 100 }, true);
        app?.toast('Dikey aynalandı');
      });
      addItem('⎘ Hızlı Kopyala (+50 cm)', () => {
        copyEntity(store, cadEntity.id, 500, 0, 1);
        app?.toast('Kopyalandı');
      });
      if (cadEntity.type === 'rect' || cadEntity.type === 'polyline' || cadEntity.type === 'block') {
        addItem('✦ Çizgilere Patlat (Explode)', () => {
          const segs = explodeEntity(store, cadEntity.id);
          app?.toast(`${segs.length} çizgiye patlatıldı`);
        });
      }
      addItem('⚙ AutoCAD 2D Stüdyosu…', () => openAutoCadDialog(app, store));
      addItem('✕ Sil', () => {
        store.select('cad', cadEntity.id);
        store.deleteSelected();
        app?.toast('Silindi');
      }, true);
    } else {
      const hdr = document.createElement('div');
      hdr.textContent = 'Hızlı AutoCAD 2D Çizim';
      hdr.style.cssText = 'padding:4px 10px 6px;font-size:11px;font-weight:700;color:#64748b;border-bottom:1px solid #e2e8f0;margin-bottom:4px;';
      menu.appendChild(hdr);

      addItem('╱ Çizgi Çiz (L)', () => app?.setActiveTool('line'));
      addItem('▭ Dikdörtgen (REC)', () => app?.setActiveTool('rect'));
      addItem('◯ Daire (C)', () => app?.setActiveTool('circle'));
      addItem('⟋ Çoklu Çizgi (PL)', () => app?.setActiveTool('polyline'));
      addItem('📏 Ölçü Çizgisi (DI)', () => app?.setActiveTool('measure'));
      addItem('⚙ AutoCAD 2D & NKBA Denetim…', () => openAutoCadDialog(app, store));
    }

    document.body.appendChild(menu);
    const dismiss = (ev) => {
      if (!menu.contains(ev.target)) {
        closeContextMenu();
        window.removeEventListener('mousedown', dismiss, true);
      }
    };
    setTimeout(() => window.addEventListener('mousedown', dismiss, true), 0);
  }

  global.BudekaAutoCAD = {
    AIA_KB_LAYERS,
    COMMAND_ALIASES,
    parseCoordinate,
    resolveCommand,
    getEntityCenter,
    moveEntity,
    copyEntity,
    mirrorEntity,
    rotateEntity,
    scaleEntity,
    arrayEntity,
    explodeEntity,
    filletLines,
    collectCadSnapCandidates,
    ensureArchitecturalLayers,
    auditTurnkeyNKBA,
    openAutoCadDialog,
    openContextMenu,
    closeContextMenu
  };
})(window);
