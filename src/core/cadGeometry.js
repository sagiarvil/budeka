/**
 * BUDEKA CAD/CAM — 2D/3D CAD Geometri, Yay/Eğimli Duvar, Snap, Kolon Kertme, Çatı Eğim Kesimi ve Gönye Tezgah Motoru
 */
(function (global) {
  'use strict';

  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;

  function normAngle(deg) {
    let a = deg % 360;
    if (a < 0) a += 360;
    return Math.round(a * 100) / 100;
  }

  function wallMetrics(wall) {
    const dx = wall.x2 - wall.x1;
    const dy = wall.y2 - wall.y1;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;
    const angleDeg = normAngle(Math.atan2(dy, dx) * RAD2DEG);
    return { dx, dy, len, tx, ty, nx, ny, angleDeg };
  }

  /**
   * Kavisli / Yay duvar desteği: curveMm != 0 ise duvarı parçalara böler.
   */
  function getWallSegments(wall) {
    const curve = Number(wall.curveMm || 0);
    if (Math.abs(curve) < 20) {
      return [wall];
    }
    const wm = wallMetrics(wall);
    const steps = 10;
    const segs = [];
    let px = wall.x1;
    let py = wall.y1;
    const h0 = wall.heightStartMm != null ? wall.heightStartMm : (wall.height || 2700);
    const h1 = wall.heightEndMm != null ? wall.heightEndMm : (wall.height || 2700);

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const sag = 4 * curve * t * (1 - t); // Parabolik yay profili
      const nx = wall.x1 + wm.dx * t + wm.nx * sag;
      const ny = wall.y1 + wm.dy * t + wm.ny * sag;
      segs.push({
        id: wall.id,
        segIndex: i - 1,
        x1: px,
        y1: py,
        x2: nx,
        y2: ny,
        thickness: wall.thickness || 150,
        height: wall.height || 2700,
        heightStartMm: h0 + (h1 - h0) * ((i - 1) / steps),
        heightEndMm: h0 + (h1 - h0) * t
      });
      px = nx;
      py = ny;
    }
    return segs;
  }

  function getWallHeightAt(wall, t) {
    const h0 = wall.heightStartMm != null ? Number(wall.heightStartMm) : Number(wall.height || 2700);
    const h1 = wall.heightEndMm != null ? Number(wall.heightEndMm) : Number(wall.height || 2700);
    const tc = Math.max(0, Math.min(1, t));
    return Math.round(h0 + (h1 - h0) * tc);
  }

  function moduleLocalToWorld(mod, u, v) {
    const rad = (mod.rotDeg || 0) * DEG2RAD;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    return {
      x: mod.x + u * c - v * s,
      y: mod.y + u * s + v * c
    };
  }

  function worldToModuleLocal(mod, wx, wy) {
    const rad = (mod.rotDeg || 0) * DEG2RAD;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const dx = wx - mod.x;
    const dy = wy - mod.y;
    return {
      u: dx * c + dy * s,
      v: -dx * s + dy * c
    };
  }

  function getModuleFootprintPoly(mod) {
    const hw = mod.w / 2;
    const d = mod.d;
    if (mod.corner === 'L' && mod.armDepth) {
      const a = Math.min(mod.armDepth, mod.w - 150, d - 150);
      return [
        moduleLocalToWorld(mod, -hw, 0),
        moduleLocalToWorld(mod, hw, 0),
        moduleLocalToWorld(mod, hw, a),
        moduleLocalToWorld(mod, -hw + a, a),
        moduleLocalToWorld(mod, -hw + a, d),
        moduleLocalToWorld(mod, -hw, d)
      ];
    }
    return [
      moduleLocalToWorld(mod, -hw, 0),
      moduleLocalToWorld(mod, hw, 0),
      moduleLocalToWorld(mod, hw, d),
      moduleLocalToWorld(mod, -hw, d)
    ];
  }

  function getModuleAABB(mod) {
    const pts = getModuleFootprintPoly(mod);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { minX, minY, maxX, maxY };
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return { dist: Math.hypot(px - x1, py - y1), t: 0, cx: x1, cy: y1 };
    let t = ((px - x1) * dx + (py - y1) * dy) / l2;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return { dist: Math.hypot(px - cx, py - cy), t, cx, cy };
  }

  function snapModule(mod, project, options) {
    const opts = Object.assign({ wallThreshold: 260, moduleThreshold: 90, gridStep: 10 }, options || {});
    const walls = project.walls || [];
    let bestWall = null;
    let bestDist = Infinity;
    let bestProj = null;

    if (!mod.islandBarOverhang && !mod.isDecor) {
      for (const baseWall of walls) {
        for (const wall of getWallSegments(baseWall)) {
          const m = wallMetrics(wall);
          const halfT = (wall.thickness || 150) / 2;
          const ix1 = wall.x1 + m.nx * halfT;
          const iy1 = wall.y1 + m.ny * halfT;
          const ix2 = wall.x2 + m.nx * halfT;
          const iy2 = wall.y2 + m.ny * halfT;
          const res = pointToSegmentDist(mod.x, mod.y, ix1, iy1, ix2, iy2);
          if (res.dist < opts.wallThreshold && res.dist < bestDist) {
            bestDist = res.dist;
            bestWall = { wall: baseWall, seg: wall, m, ix1, iy1, ix2, iy2 };
            bestProj = res;
          }
        }
      }
    }

    if (bestWall) {
      const { wall, seg, m, ix1, iy1 } = bestWall;
      mod.rotDeg = m.angleDeg;
      mod.wallId = wall.id;
      const hw = mod.w / 2;
      let along = bestProj.t * m.len;
      if (Math.abs(wall.curveMm || 0) < 20) {
        if (along < hw + 15 && along > hw - 80) along = hw;
        if (along > m.len - hw - 15 && along < m.len - hw + 80) along = m.len - hw;
        along = Math.max(hw, Math.min(m.len - hw, along));
      }

      const tier = getModuleTier(mod);
      for (const other of project.modules || []) {
        if (other.id === mod.id || other.wallId !== wall.id || other.isDecor) continue;
        if (!tiersOverlap(tier, getModuleTier(other))) continue;
        const otherAlong = (other.x - ix1) * m.tx + (other.y - iy1) * m.ty;
        const targetDist = hw + other.w / 2;
        if (Math.abs((along - otherAlong) - targetDist) < opts.moduleThreshold) {
          along = otherAlong + targetDist;
        } else if (Math.abs((otherAlong - along) - targetDist) < opts.moduleThreshold) {
          along = otherAlong - targetDist;
        }
      }

      // Ölçü çizgisi başlangıç ve bitiş noktalarına (dim.x1,y1 / dim.x2,y2) hizala
      for (const dim of project.dimensions || []) {
        for (const pt of [{ x: dim.x1, y: dim.y1 }, { x: dim.x2, y: dim.y2 }]) {
          const distToWall = pointToSegmentDist(pt.x, pt.y, ix1, iy1, bestWall.ix2, bestWall.iy2).dist;
          if (distToWall > 650) continue;
          const ptAlong = (pt.x - ix1) * m.tx + (pt.y - iy1) * m.ty;
          if (Math.abs((along - hw) - ptAlong) < 95) {
            along = ptAlong + hw;
            break;
          } else if (Math.abs((along + hw) - ptAlong) < 95) {
            along = ptAlong - hw;
            break;
          } else if (Math.abs(along - ptAlong) < 75) {
            along = ptAlong;
            break;
          }
        }
      }

      if (Math.abs(wall.curveMm || 0) < 20) {
        along = Math.max(hw, Math.min(m.len - hw, along));
      }
      mod.x = Math.round(ix1 + m.tx * along);
      mod.y = Math.round(iy1 + m.ty * along);
      return true;
    } else {
      mod.wallId = null;
      // Duvar dışındaysa ölçü çizgisi başlangıç/bitiş noktalarına köşeden snap yap
      const dimSnapR = 110;
      let dimSnapped = false;
      const poly = getModuleFootprintPoly(mod);
      for (const dim of project.dimensions || []) {
        for (const pt of [{ x: dim.x1, y: dim.y1 }, { x: dim.x2, y: dim.y2 }]) {
          for (const corner of poly) {
            if (Math.hypot(corner.x - pt.x, corner.y - pt.y) < dimSnapR) {
              mod.x = Math.round(mod.x + (pt.x - corner.x));
              mod.y = Math.round(mod.y + (pt.y - corner.y));
              dimSnapped = true;
              break;
            }
          }
          if (dimSnapped) break;
        }
        if (dimSnapped) break;
      }
      if (!dimSnapped && opts.gridStep > 0) {
        mod.x = Math.round(mod.x / opts.gridStep) * opts.gridStep;
        mod.y = Math.round(mod.y / opts.gridStep) * opts.gridStep;
      }
      return dimSnapped;
    }
  }

  function getModuleTier(mod) {
    const z0 = mod.z || 0;
    const z1 = z0 + (mod.h || 720);
    return { z0, z1 };
  }

  function tiersOverlap(a, b) {
    return Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 25;
  }

  function computeModuleNotches(mod, columns) {
    const notches = [];
    if (!columns || !columns.length || mod.isDecor) return notches;
    const mTier = getModuleTier(mod);
    const hw = mod.w / 2;
    for (const col of columns) {
      const cz0 = col.elevationMm || 0;
      const cz1 = cz0 + (col.h || 2700);
      if (Math.min(mTier.z1, cz1) - Math.max(mTier.z0, cz0) <= 10) continue;

      const colPts = [
        worldToModuleLocal(mod, col.x, col.y),
        worldToModuleLocal(mod, col.x + col.w, col.y),
        worldToModuleLocal(mod, col.x + col.w, col.y + col.d),
        worldToModuleLocal(mod, col.x, col.y + col.d)
      ];
      let cMinU = Infinity, cMaxU = -Infinity, cMinV = Infinity, cMaxV = -Infinity;
      for (const p of colPts) {
        if (p.u < cMinU) cMinU = p.u;
        if (p.u > cMaxU) cMaxU = p.u;
        if (p.v < cMinV) cMinV = p.v;
        if (p.v > cMaxV) cMaxV = p.v;
      }
      const iu0 = Math.max(-hw, cMinU);
      const iu1 = Math.min(hw, cMaxU);
      const iv0 = Math.max(0, cMinV);
      const iv1 = Math.min(mod.d, cMaxV);
      if (iu1 - iu0 > 5 && iv1 - iv0 > 5) {
        notches.push({
          columnId: col.id,
          colLabel: col.label || 'Kolon',
          u0: Math.round(iu0),
          u1: Math.round(iu1),
          v0: Math.round(iv0),
          v1: Math.round(iv1),
          widthMm: Math.round(iu1 - iu0),
          depthMm: Math.round(iv1 - iv0),
          side: Math.abs(iu0 + hw) < Math.abs(hw - iu1) ? 'Sol Arka' : 'Sağ Arka'
        });
      }
    }
    return notches;
  }

  /**
   * Çatı Eğimli Duvarlarda Modül Üst Eğim Kesimi
   */
  function computeModuleSlopeCut(mod, walls) {
    if (!mod.wallId || mod.isDecor) return null;
    const wall = (walls || []).find((w) => w.id === mod.wallId);
    if (!wall) return null;
    const h0 = wall.heightStartMm != null ? wall.heightStartMm : (wall.height || 2700);
    const h1 = wall.heightEndMm != null ? wall.heightEndMm : (wall.height || 2700);
    if (Math.abs(h0 - h1) < 10) return null;

    const wm = wallMetrics(wall);
    const halfT = (wall.thickness || 150) / 2;
    const ix1 = wall.x1 + wm.nx * halfT;
    const iy1 = wall.y1 + wm.ny * halfT;
    const along = (mod.x - ix1) * wm.tx + (mod.y - iy1) * wm.ty;
    const tL = (along - mod.w / 2) / wm.len;
    const tR = (along + mod.w / 2) / wm.len;
    const ceilL = getWallHeightAt(wall, tL);
    const ceilR = getWallHeightAt(wall, tR);
    const modTop = (mod.z || 0) + mod.h;
    if (modTop <= ceilL && modTop <= ceilR) return null;

    return {
      leftMaxH: Math.max(200, ceilL - (mod.z || 0)),
      rightMaxH: Math.max(200, ceilR - (mod.z || 0)),
      wallName: wall.name || wall.id
    };
  }

  function detectIssues(project) {
    const issues = [];
    const mods = (project.modules || []).filter((m) => !m.isDecor);
    const cols = project.columns || [];
    const openings = project.openings || [];
    const walls = project.walls || [];

    for (let i = 0; i < mods.length; i++) {
      const a = mods[i];
      const aa = getModuleAABB(a);
      const ta = getModuleTier(a);
      for (let j = i + 1; j < mods.length; j++) {
        const b = mods[j];
        const tb = getModuleTier(b);
        if (!tiersOverlap(ta, tb)) continue;
        const ab = getModuleAABB(b);
        const ox = Math.min(aa.maxX, ab.maxX) - Math.max(aa.minX, ab.minX);
        const oy = Math.min(aa.maxY, ab.maxY) - Math.max(aa.minY, ab.minY);
        if (ox > 15 && oy > 15) {
          issues.push({
            type: 'collision',
            severity: 'warn',
            moduleIds: [a.id, b.id],
            message: `${a.code || a.name} ile ${b.code || b.name} ${Math.round(Math.min(ox, oy))} mm çakışıyor.`
          });
        }
      }
    }

    for (const m of mods) {
      const notches = computeModuleNotches(m, cols);
      for (const n of notches) {
        issues.push({
          type: 'column_notch',
          severity: 'info',
          moduleIds: [m.id],
          message: `${m.code} modülü ${n.colLabel} için otomatik kertildi (${n.widthMm}×${n.depthMm} mm).`
        });
      }
      if (m.slopeCut) {
        issues.push({
          type: 'slope_cut',
          severity: 'info',
          moduleIds: [m.id],
          message: `${m.code} modülü eğimli çatı için kesim uyarlı (${m.slopeCut.leftMaxH}/${m.slopeCut.rightMaxH} mm).`
        });
      }
    }

    for (const op of openings) {
      const wall = walls.find((w) => w.id === op.wallId);
      if (!wall) continue;
      const wm = wallMetrics(wall);
      const halfT = (wall.thickness || 150) / 2;
      const ix1 = wall.x1 + wm.nx * halfT;
      const iy1 = wall.y1 + wm.ny * halfT;
      const opZ0 = op.sillMm || 0;
      const opZ1 = opZ0 + (op.heightMm || 2100);
      for (const m of mods) {
        if (m.wallId !== wall.id) continue;
        const mt = getModuleTier(m);
        if (Math.min(mt.z1, opZ1) - Math.max(mt.z0, opZ0) <= 15) continue;
        const along = (m.x - ix1) * wm.tx + (m.y - iy1) * wm.ty;
        const m0 = along - m.w / 2;
        const m1 = along + m.w / 2;
        const o0 = op.offsetMm;
        const o1 = op.offsetMm + op.widthMm;
        if (Math.min(m1, o1) - Math.max(m0, o0) > 20) {
          issues.push({
            type: 'opening_overlap',
            severity: op.type === 'door' ? 'error' : 'warn',
            moduleIds: [m.id],
            message: `${m.code} modülü ${op.type === 'door' ? 'kapı' : 'pencere'} açıklığının önüne geliyor.`
          });
        }
      }
    }

    return issues;
  }

  function buildAutoAssemblies(project) {
    const mods = (project.modules || []).filter((m) => !m.isDecor);
    const walls = project.walls || [];
    const openings = project.openings || [];
    const style = project.globalStyle || {};
    const counterThickness = style.countertopThickness || 38;
    const plinthH = style.plinthHeight || 100;
    const crownH = style.crownProfileId === 'classic_molding' ? 85 : 50;
    const overhang = 22;

    const countertops = [];
    const plinths = [];
    const crowns = [];
    const backsplashes = [];
    const miterSeams = [];

    const byWall = new Map();
    for (const m of mods) {
      const key = m.wallId || ('free_' + m.id);
      if (!byWall.has(key)) byWall.set(key, []);
      byWall.get(key).push(m);
    }

    function mergeWallIntervals(items, wall) {
      const wm = wallMetrics(wall);
      const halfT = (wall.thickness || 150) / 2;
      const ix1 = wall.x1 + wm.nx * halfT;
      const iy1 = wall.y1 + wm.ny * halfT;
      const intervals = items.map((m) => {
        const along = (m.x - ix1) * wm.tx + (m.y - iy1) * wm.ty;
        return { mod: m, s: along - m.w / 2, e: along + m.w / 2 };
      }).sort((a, b) => a.s - b.s);

      const runs = [];
      for (const it of intervals) {
        const last = runs[runs.length - 1];
        if (last && it.s - last.e <= 25 && Math.abs((it.mod.z || 0) - last.z) < 25 && Math.abs((it.mod.h || 720) - last.h) < 35) {
          last.e = Math.max(last.e, it.e);
          last.maxD = Math.max(last.maxD, it.mod.d);
          last.mods.push(it.mod);
        } else {
          runs.push({
            s: it.s, e: it.e, z: it.mod.z || 0, h: it.mod.h || 720,
            maxD: it.mod.d, mods: [it.mod], wm, ix1, iy1, wall
          });
        }
      }
      return runs;
    }

    for (const [key, list] of byWall.entries()) {
      const wall = walls.find((w) => w.id === key);
      if (wall && Math.abs(wall.curveMm || 0) < 20) {
        const ctMods = list.filter((m) => m.countertopEligible);
        for (const run of mergeWallIntervals(ctMods, wall)) {
          const width = run.e - run.s;
          const depth = run.maxD + overhang;
          const midAlong = (run.s + run.e) / 2;
          const cx = run.ix1 + run.wm.tx * midAlong;
          const cy = run.iy1 + run.wm.ty * midAlong;
          const cutouts = [];
          for (const m of run.mods) {
            if (m.appliance === 'sink' || m.appliance === 'oven_hob') {
              const mAlong = (m.x - run.ix1) * run.wm.tx + (m.y - run.iy1) * run.wm.ty;
              cutouts.push({
                type: m.appliance,
                uCenter: mAlong - midAlong,
                vCenter: depth / 2,
                cutW: m.appliance === 'sink' ? Math.min(760, m.w - 60) : 560,
                cutD: m.appliance === 'sink' ? 430 : 490
              });
            }
          }
          countertops.push({
            id: 'ct_' + wall.id + '_' + Math.round(run.s),
            wallId: wall.id, x: cx, y: cy, z: run.z + run.h,
            w: width, d: depth, h: counterThickness, rotDeg: run.wm.angleDeg,
            hasUpstand: true, cutouts, wm: run.wm
          });

          const bsBottom = run.z + run.h + counterThickness;
          const bsTop = 1450;
          if (bsTop > bsBottom + 40) {
            const winOps = openings.filter((o) => o.wallId === wall.id && o.type === 'window' && (o.sillMm || 0) < bsTop);
            let segs = [{ s: run.s, e: run.e }];
            for (const wOp of winOps) {
              const next = [];
              for (const seg of segs) {
                const ws = wOp.offsetMm;
                const we = wOp.offsetMm + wOp.widthMm;
                if (we <= seg.s || ws >= seg.e) next.push(seg);
                else {
                  if (ws > seg.s + 10) next.push({ s: seg.s, e: ws });
                  if (we < seg.e - 10) next.push({ s: we, e: seg.e });
                }
              }
              segs = next;
            }
            for (const seg of segs) {
              const segMid = (seg.s + seg.e) / 2;
              backsplashes.push({
                id: 'bs_' + wall.id + '_' + Math.round(seg.s),
                wallId: wall.id, x: run.ix1 + run.wm.tx * segMid, y: run.iy1 + run.wm.ty * segMid,
                z: bsBottom, w: seg.e - seg.s, d: 10, h: bsTop - bsBottom, rotDeg: run.wm.angleDeg
              });
            }
          }
        }

        const plMods = list.filter((m) => m.hasPlinth);
        for (const run of mergeWallIntervals(plMods, wall)) {
          const midAlong = (run.s + run.e) / 2;
          plinths.push({
            id: 'pl_' + wall.id + '_' + Math.round(run.s),
            wallId: wall.id, x: run.ix1 + run.wm.tx * midAlong, y: run.iy1 + run.wm.ty * midAlong,
            z: 0, w: run.e - run.s, d: Math.max(200, run.maxD - 55), h: plinthH, rotDeg: run.wm.angleDeg
          });
        }

        const crMods = list.filter((m) => m.hasCrown);
        for (const run of mergeWallIntervals(crMods, wall)) {
          const midAlong = (run.s + run.e) / 2;
          crowns.push({
            id: 'cr_' + wall.id + '_' + Math.round(run.s),
            wallId: wall.id, x: run.ix1 + run.wm.tx * midAlong, y: run.iy1 + run.wm.ty * midAlong,
            z: run.z + run.h, w: run.e - run.s, d: run.maxD + 20, h: crownH, rotDeg: run.wm.angleDeg
          });
        }
      } else {
        for (const m of list) {
          if (m.countertopEligible) {
            const cutouts = [];
            if (m.appliance === 'sink' || m.appliance === 'oven_hob') {
              cutouts.push({
                type: m.appliance, uCenter: 0, vCenter: (m.d - (m.islandBarOverhang || 0)) / 2,
                cutW: m.appliance === 'sink' ? 740 : 560, cutD: m.appliance === 'sink' ? 430 : 490
              });
            }
            countertops.push({
              id: 'ct_free_' + m.id, wallId: null, x: m.x, y: m.y, z: (m.z || 100) + m.h,
              w: m.w + 40, d: m.d + 40, h: counterThickness, rotDeg: m.rotDeg || 0, hasUpstand: false, cutouts
            });
          }
          if (m.hasPlinth) {
            plinths.push({
              id: 'pl_free_' + m.id, wallId: null, x: m.x, y: m.y, z: 0,
              w: m.w - 40, d: Math.max(200, m.d - (m.islandBarOverhang || 0) - 60), h: plinthH, rotDeg: m.rotDeg || 0
            });
          }
        }
      }
    }

    // L/U köşelerde otomatik 45° gönye ek yeri çizgisi tespit et
    for (const m of mods) {
      if (m.corner === 'L' && m.countertopEligible) {
        const hw = m.w / 2;
        const pIn = moduleLocalToWorld(m, -hw + (m.armDepth || 580) + 22, (m.armDepth || 580) + 22);
        const pOut = moduleLocalToWorld(m, -hw, 0);
        miterSeams.push({ x1: pOut.x, y1: pOut.y, x2: pIn.x, y2: pIn.y });
      }
    }

    return { countertops, plinths, crowns, backsplashes, miterSeams };
  }

  global.ADekoGeometry = {
    wallMetrics,
    getWallSegments,
    getWallHeightAt,
    moduleLocalToWorld,
    worldToModuleLocal,
    getModuleFootprintPoly,
    getModuleAABB,
    pointToSegmentDist,
    snapModule,
    computeModuleNotches,
    computeModuleSlopeCut,
    detectIssues,
    buildAutoAssemblies
  };
})(window);
