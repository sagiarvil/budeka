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
    const baseModThresh = mod.isFiller ? 150 : 105;
    const opts = Object.assign({ wallThreshold: 260, moduleThreshold: baseModThresh, gridStep: 10 }, options || {});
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
      // Dik/komşu duvar modüllerine köşe hizalaması ve çakışma koruması
      for (const other of project.modules || []) {
        if (other.id === mod.id || other.wallId === wall.id || other.isDecor) continue;
        if (!tiersOverlap(tier, getModuleTier(other))) continue;
        const pts = getModuleFootprintPoly(other);
        const us = pts.map((p) => (p.x - ix1) * m.tx + (p.y - iy1) * m.ty);
        const vs = pts.map((p) => (p.x - ix1) * m.nx + (p.y - iy1) * m.ny);
        const oMinU = Math.min(...us), oMaxU = Math.max(...us);
        const oMinV = Math.min(...vs), oMaxV = Math.max(...vs);
        if (oMinV >= mod.d - 10 || oMaxV <= 10) continue;
        if (oMinU < 120 && oMaxU > 0 && oMaxU < m.len - hw) {
          if (Math.abs((along - hw) - oMaxU) < opts.moduleThreshold || (along - hw) < oMaxU - 8) along = oMaxU + hw;
        } else if (oMaxU > m.len - 120 && oMinU < m.len && oMinU > hw) {
          if (Math.abs((along + hw) - oMinU) < opts.moduleThreshold || (along + hw) > oMinU + 8) along = oMinU - hw;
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
      if (!dimSnapped) {
        // Serbest alanda diğer modüllere mıknatıs gibi yapışma (kenar-kenara)
        const tier = getModuleTier(mod);
        const mSnap = mod.isFiller ? 140 : 95;
        let snappedFree = false;
        for (const other of project.modules || []) {
          if (other.id === mod.id || other.isDecor || !tiersOverlap(tier, getModuleTier(other))) continue;
          const rad = ((other.rotDeg || 0) * Math.PI) / 180;
          const tx = Math.cos(rad), ty = Math.sin(rad);
          const nx = -ty, ny = tx;
          const dx = mod.x - other.x, dy = mod.y - other.y;
          const u = dx * tx + dy * ty;
          const v = dx * nx + dy * ny;
          const targetU = other.w / 2 + mod.w / 2;
          if (Math.abs(v) < Math.max(mod.d, other.d) * 0.75) {
            if (Math.abs(u - targetU) < mSnap) {
              mod.rotDeg = other.rotDeg || 0;
              mod.x = Math.round(other.x + tx * targetU + nx * (mod.d / 2 - other.d / 2));
              mod.y = Math.round(other.y + ty * targetU + ny * (mod.d / 2 - other.d / 2));
              snappedFree = true;
              break;
            }
            if (Math.abs(u + targetU) < mSnap) {
              mod.rotDeg = other.rotDeg || 0;
              mod.x = Math.round(other.x - tx * targetU + nx * (mod.d / 2 - other.d / 2));
              mod.y = Math.round(other.y - ty * targetU + ny * (mod.d / 2 - other.d / 2));
              snappedFree = true;
              break;
            }
          }
        }
        if (snappedFree) return true;
        if (opts.gridStep > 0) {
          mod.x = Math.round(mod.x / opts.gridStep) * opts.gridStep;
          mod.y = Math.round(mod.y / opts.gridStep) * opts.gridStep;
        }
      }
      return dimSnapped;
    }
  }

  function autoFitFiller(mod, project) {
    if (!mod || !project) return false;
    snapModule(mod, project, { wallThreshold: 420, moduleThreshold: 180 });
    const wall = (project.walls || []).find((w) => w.id === mod.wallId);
    if (!wall) return false;
    const m = wallMetrics(wall);
    const halfT = (wall.thickness || 150) / 2;
    const ix1 = wall.x1 + m.nx * halfT;
    const iy1 = wall.y1 + m.ny * halfT;
    const along = (mod.x - ix1) * m.tx + (mod.y - iy1) * m.ty;
    const tier = getModuleTier(mod);
    let leftEdge = 0;
    let rightEdge = m.len;
    for (const other of project.modules || []) {
      if (other.id === mod.id || other.wallId !== wall.id || other.isDecor) continue;
      if (!tiersOverlap(tier, getModuleTier(other))) continue;
      const oAlong = (other.x - ix1) * m.tx + (other.y - iy1) * m.ty;
      const oL = oAlong - other.w / 2;
      const oR = oAlong + other.w / 2;
      if (oR <= along + 5 && oR > leftEdge) leftEdge = oR;
      if (oL >= along - 5 && oL < rightEdge) rightEdge = oL;
    }
    const newW = Math.round(rightEdge - leftEdge);
    if (newW >= 16 && newW <= 1200) {
      mod.w = newW;
      const center = (leftEdge + rightEdge) / 2;
      mod.x = Math.round(ix1 + m.tx * center);
      mod.y = Math.round(iy1 + m.ty * center);
      return true;
    }
    return false;
  }

  function getModuleTier(mod) {
    const z0 = mod.z || 0;
    const z1 = z0 + (mod.h || 720);
    return { z0, z1 };
  }

  function tiersOverlap(a, b) {
    return Math.min(a.z1, b.z1) - Math.max(a.z0, b.z0) > 25;
  }

  function computeModuleNotches(mod, columns, solids) {
    const notches = [];
    if (mod.isDecor || mod.isStandaloneAppliance) return notches;
    const obstacles = [];
    for (const col of columns || []) {
      obstacles.push({
        id: col.id,
        kind: 'column',
        label: col.label || 'Kolon',
        z0: col.elevationMm || 0,
        z1: (col.elevationMm || 0) + (col.h || 2700),
        pts: [
          { x: col.x, y: col.y },
          { x: col.x + col.w, y: col.y },
          { x: col.x + col.w, y: col.y + col.d },
          { x: col.x, y: col.y + col.d }
        ]
      });
    }
    for (const sol of solids || []) {
      if (!Array.isArray(sol.profile) || sol.profile.length < 3) continue;
      const sz0 = sol.elevationMm || 0;
      const sz1 = sz0 + (sol.heightMm || 300);
      if (sz0 >= 1200 || /kiriş|kolon|şaft|beam/i.test(sol.name || '')) {
        obstacles.push({
          id: sol.id,
          kind: sz0 >= 1200 ? 'beam' : 'column',
          label: sol.name || (sz0 >= 1200 ? 'Kiriş' : 'Şaft'),
          z0: sz0,
          z1: sz1,
          pts: sol.profile
        });
      }
    }
    if (!obstacles.length) return notches;
    const mTier = getModuleTier(mod);
    const hw = mod.w / 2;
    for (const obs of obstacles) {
      const oz0 = Math.max(mTier.z0, obs.z0);
      const oz1 = Math.min(mTier.z1, obs.z1);
      if (oz1 - oz0 <= 10) continue;

      const localPts = obs.pts.map((pt) => worldToModuleLocal(mod, pt.x, pt.y));
      let cMinU = Infinity, cMaxU = -Infinity, cMinV = Infinity, cMaxV = -Infinity;
      for (const p of localPts) {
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
        const touchesLeft = iu0 <= -hw + 25;
        const touchesRight = iu1 >= hw - 25;
        notches.push({
          columnId: obs.id,
          kind: obs.kind,
          colLabel: obs.label,
          u0: Math.round(iu0),
          u1: Math.round(iu1),
          v0: Math.round(iv0),
          v1: Math.round(iv1),
          z0LocalMm: Math.round(oz0 - mTier.z0),
          z1LocalMm: Math.round(oz1 - mTier.z0),
          zOverlapMm: Math.round(oz1 - oz0),
          fullHeight: (oz1 - oz0) >= mod.h - 25,
          touchesLeft,
          touchesRight,
          widthMm: Math.round(iu1 - iu0),
          depthMm: Math.round(iv1 - iv0),
          side: obs.kind === 'beam' ? 'Üst Kiriş' : (Math.abs(iu0 + hw) < Math.abs(hw - iu1) ? 'Sol Arka' : 'Sağ Arka')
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
    const heightAt=(u,v)=>{const p=moduleLocalToWorld(mod,u,v),t=((p.x-wall.x1)*wm.tx+(p.y-wall.y1)*wm.ty)/wm.len;return h0+(h1-h0)*Math.max(0,Math.min(1,t))-(mod.z||0);};
    const L=heightAt(-mod.w/2,0),R=heightAt(mod.w/2,0),FL=heightAt(-mod.w/2,mod.d),FR=heightAt(mod.w/2,mod.d);
    if(Math.min(L,R,FL,FR)>=mod.h)return null;
    return {leftMaxH:Math.min(L,FL),rightMaxH:Math.min(R,FR),nonParallel:Math.abs(L-FL)>.1||Math.abs(R-FR)>.1,wallName:wall.name||wall.id};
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
        if (!global.BudekaPlacement && !tiersOverlap(ta, tb)) continue;
        const ab = getModuleAABB(b);
        const ox = Math.min(aa.maxX, ab.maxX) - Math.max(aa.minX, ab.minX);
        const oy = Math.min(aa.maxY, ab.maxY) - Math.max(aa.minY, ab.minY);
        if (global.BudekaPlacement ? global.BudekaPlacement.overlap(a,b) : ox > 15 && oy > 15) {
          issues.push({
            type: 'collision',
            severity: 'warn',
            moduleIds: [a.id, b.id],
            message: `${a.code || a.name} ile ${b.code || b.name} izdüşüm ve yükseklik aralığında çakışıyor.`
          });
        }
      }
    }

    for (const m of mods) {
      const notches = computeModuleNotches(m, cols, project.solids);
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

    // 1. Görünen Yan Bitiş Panelleri (18mm Kapak Rengi — Bulaşık/Çamaşır Yanı ve Açık Bitişler)
    const endPanels = [];
    if (style.autoEndPanels !== false && walls.length) {
      for (const [key, list] of byWall.entries()) {
        const wall = walls.find((w) => w.id === key);
        if (!wall || Math.abs(wall.curveMm || 0) >= 20) continue;
        const baseOrTall = list.filter((m) => !m.isStandaloneAppliance && !m.isDecor && (m.z || 0) < 400);
        for (const run of mergeWallIntervals(baseOrTall, wall)) {
          const leftTouchWall = run.s <= (wall.thickness || 150) / 2 + 45;
          const rightTouchWall = run.e >= run.wm.len - (wall.thickness || 150) / 2 - 45;
          const firstMod = run.mods[0];
          const lastMod = run.mods[run.mods.length - 1];
          const addEndPanel = (sideSgn, alongPos, refMod, reason) => {
            const epT = 18;
            const epH = (refMod.z || 0) + refMod.h;
            const epD = refMod.d;
            const px = run.ix1 + run.wm.tx * (alongPos + sideSgn * (epT / 2));
            const py = run.iy1 + run.wm.ty * (alongPos + sideSgn * (epT / 2));
            endPanels.push({
              id: `ep_${wall.id}_${Math.round(alongPos)}_${sideSgn > 0 ? 'R' : 'L'}`,
              wallId: wall.id,
              x: px, y: py, z: 0,
              w: epT, d: epD, h: epH,
              rotDeg: run.wm.angleDeg,
              side: sideSgn < 0 ? 'Sol Bitiş' : 'Sağ Bitiş',
              reason
            });
          };
          if (!leftTouchWall && firstMod && (firstMod.isApplianceSlot || style.autoExposedEndPanels !== false)) {
            addEndPanel(-1, run.s, firstMod, firstMod.isApplianceSlot ? 'Makine Taşıyıcı Yan Dikme' : 'Açık Sol Görünen Yan');
          }
          if (!rightTouchWall && lastMod && (lastMod.isApplianceSlot || style.autoExposedEndPanels !== false)) {
            addEndPanel(1, run.e, lastMod, lastMod.isApplianceSlot ? 'Makine Taşıyıcı Yan Dikme' : 'Açık Sağ Görünen Yan');
          }
        }
      }
    }

    // 2. L / U Köşe Tezgah Birleşimi (90° Kurt Ağzı / 45° Gönye) + Maksimum Plaka Boyu (3050/3200 mm) Ek Yeri Çözücüsü
    const jointMode = style.countertopJointType || 'butt_mason'; // 'butt_mason' (90° Kurt Ağzı) | 'miter_45' (45° Gönye)
    const ctMat = global.ADekoMaterials ? global.ADekoMaterials.byId(global.ADekoMaterials.COUNTERTOP_MATERIALS, style.countertopMaterialId) : null;
    const maxSlabMm = (ctMat && ctMat.maxSlabLengthMm) || 3100;

    for (const m of mods) {
      if (m.corner === 'L' && m.countertopEligible) {
        const hw = m.w / 2;
        const pIn = moduleLocalToWorld(m, -hw + (m.armDepth || 580) + 22, (m.armDepth || 580) + 22);
        const pOut = moduleLocalToWorld(m, -hw, 0);
        miterSeams.push({ jointType: jointMode, label: jointMode === 'miter_45' ? '45° Gönye' : '90° Kurt Ağzı', x1: pOut.x, y1: pOut.y, x2: pIn.x, y2: pIn.y });
      }
    }

    for (let i = 0; i < countertops.length; i++) {
      for (let j = i + 1; j < countertops.length; j++) {
        const a = countertops[i];
        const b = countertops[j];
        if (!a.wallId || !b.wallId || a.wallId === b.wallId || !a.wm || !b.wm) continue;
        const wa = walls.find((w) => w.id === a.wallId);
        const wb = walls.find((w) => w.id === b.wallId);
        if (!wa || !wb) continue;
        const corners = [
          { x: wa.x1, y: wa.y1, bx: wb.x1, by: wb.y1 },
          { x: wa.x1, y: wa.y1, bx: wb.x2, by: wb.y2 },
          { x: wa.x2, y: wa.y2, bx: wb.x1, by: wb.y1 },
          { x: wa.x2, y: wa.y2, bx: wb.x2, by: wb.y2 }
        ];
        for (const c of corners) {
          if (Math.hypot(c.x - c.bx, c.y - c.by) < 220) {
            if (jointMode === 'butt_mason' && b.w > a.d + 250 && !b._cornerTrimmed) {
              const bStartDist = Math.hypot((b.x - b.wm.tx * b.w / 2) - c.bx, (b.y - b.wm.ty * b.w / 2) - c.by);
              const bEndDist = Math.hypot((b.x + b.wm.tx * b.w / 2) - c.bx, (b.y + b.wm.ty * b.w / 2) - c.by);
              if (Math.min(bStartDist, bEndDist) < a.d + 240) {
                const trim = Math.min(a.d - 20, b.w - 300);
                if (trim > 40) {
                  const sgn = bStartDist < bEndDist ? 1 : -1;
                  b.w = Math.round(b.w - trim);
                  b.x = Math.round(b.x + b.wm.tx * (sgn * trim / 2));
                  b.y = Math.round(b.y + b.wm.ty * (sgn * trim / 2));
                  for (const cut of b.cutouts || []) cut.uCenter -= sgn * trim / 2;
                  b._cornerTrimmed = true;
                }
              }
            }
            miterSeams.push({
              jointType: jointMode,
              label: jointMode === 'miter_45' ? '45° Gönye Birleşim' : '90° Kurt Ağzı Birleşim',
              x1: c.x, y1: c.y,
              x2: c.x + (a.wm.nx + b.wm.nx) * a.d,
              y2: c.y + (a.wm.ny + b.wm.ny) * a.d,
              z: a.z + a.h
            });
            break;
          }
        }
      }
    }

    const slabPieces = [];
    for (const ct of countertops) {
      if (ct.w <= maxSlabMm) {
        slabPieces.push({ ctId: ct.id, wallId: ct.wallId, pieceNo: 1, lengthMm: Math.round(ct.w), depthMm: Math.round(ct.d), jointNote: ct._cornerTrimmed ? (jointMode === 'miter_45' ? '45° Gönye' : '90° Kurt Ağzı') : 'Tek Parça', cutouts: (ct.cutouts || []).length });
      } else {
        let splitAt = Math.round(maxSlabMm - 150);
        for (const cut of ct.cutouts || []) {
          const c0 = ct.w / 2 + cut.uCenter - cut.cutW / 2 - 80;
          const c1 = ct.w / 2 + cut.uCenter + cut.cutW / 2 + 80;
          if (splitAt > c0 && splitAt < c1) splitAt = Math.max(400, Math.round(c0 - 40));
        }
        slabPieces.push(
          { ctId: ct.id, wallId: ct.wallId, pieceNo: 1, lengthMm: splitAt, depthMm: Math.round(ct.d), jointNote: 'Plaka Ek Yeri (Sol)', cutouts: 0 },
          { ctId: ct.id, wallId: ct.wallId, pieceNo: 2, lengthMm: Math.round(ct.w - splitAt), depthMm: Math.round(ct.d), jointNote: 'Plaka Ek Yeri (Sağ)', cutouts: (ct.cutouts || []).length }
        );
      }
    }

    return { countertops, plinths, crowns, backsplashes, miterSeams, endPanels, slabPieces, maxSlabMm, jointMode };
  }

  function lineIntersection(p1, p2, p3, p4, allowOutsideA, allowOutsideB) {
    const x1 = p1.x, y1 = p1.y, x2 = p2.x, y2 = p2.y;
    const x3 = p3.x, y3 = p3.y, x4 = p4.x, y4 = p4.y;
    const denom = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4);
    if (Math.abs(denom) < 1e-6) return null;
    const t = ((x1 - x3) * (y3 - y4) - (y1 - y3) * (x3 - x4)) / denom;
    const u = -((x1 - x2) * (y1 - y3) - (y1 - y2) * (x1 - x3)) / denom;
    if (!allowOutsideA && (t < -1e-4 || t > 1 + 1e-4)) return null;
    if (!allowOutsideB && (u < -1e-4 || u > 1 + 1e-4)) return null;
    return {
      x: x1 + t * (x2 - x1),
      y: y1 + t * (y2 - y1),
      t,
      u
    };
  }

  function pointInPolygon(pt, poly) {
    if (!poly || poly.length < 3) return false;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y;
      const xj = poly[j].x, yj = poly[j].y;
      const intersect = ((yi > pt.y) !== (yj > pt.y)) &&
        (pt.x < (xj - xi) * (pt.y - yi) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function polygonMetrics(pts) {
    if (!pts || pts.length < 3) return { areaMm2: 0, areaM2: 0, perimeterM: 0, centroid: { x: 0, y: 0 }, signedArea: 0 };
    let signed = 0;
    let cx = 0;
    let cy = 0;
    let perim = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const cross = a.x * b.y - b.x * a.y;
      signed += cross;
      cx += (a.x + b.x) * cross;
      cy += (a.y + b.y) * cross;
      perim += Math.hypot(b.x - a.x, b.y - a.y);
    }
    signed *= 0.5;
    const areaMm2 = Math.abs(signed);
    const centroid = Math.abs(signed) > 1
      ? { x: Math.round(cx / (6 * signed)), y: Math.round(cy / (6 * signed)) }
      : { x: Math.round(pts[0].x), y: Math.round(pts[0].y) };
    return {
      signedArea: signed,
      areaMm2,
      areaM2: Math.round((areaMm2 / 1e6) * 100) / 100,
      perimeterM: Math.round((perim / 1000) * 100) / 100,
      centroid
    };
  }

  /**
   * Kapalı duvar döngülerini (Mahal / Oda) planar yüz çıkarma ile otomatik algılar ve m² hesaplar.
   */
  function detectClosedRooms(walls) {
    if (!walls || walls.length < 3) return [];
    const snapKey = (x, y) => `${Math.round(x * 10)}_${Math.round(y * 10)}`;
    const nodes = new Map();
    const getOrAddNode = (x, y) => {
      const rx = x;
      const ry = y;
      const k = snapKey(x, y);
      if (!nodes.has(k)) nodes.set(k, { id: k, x: rx, y: ry, edges: [] });
      return nodes.get(k);
    };

    const halfEdges = [];
    // Split straight-wall topology at T junctions and intersections without modifying the project geometry.
    for (const w of walls) {
      const dx=w.x2-w.x1,dy=w.y2-w.y1,L2=dx*dx+dy*dy;
      if(L2<0.01)continue;
      const cuts=[0,1];
      function addPoint(x,y){const t=((x-w.x1)*dx+(y-w.y1)*dy)/L2;if(t>0&&t<1&&Math.hypot(w.x1+t*dx-x,w.y1+t*dy-y)<=0.05)cuts.push(t);}
      if(!w.curveMm)for(const other of walls){
        if(other===w||other.curveMm)continue;
        addPoint(other.x1,other.y1);addPoint(other.x2,other.y2);
        const hit=lineIntersection({x:w.x1,y:w.y1},{x:w.x2,y:w.y2},{x:other.x1,y:other.y1},{x:other.x2,y:other.y2},false,false);
        if(hit&&hit.t>0&&hit.t<1)cuts.push(hit.t);
      }
      cuts.sort((a,b)=>a-b);
      const unique=cuts.filter((t,i)=>!i||Math.abs(t-cuts[i-1])*Math.sqrt(L2)>0.05);
      for(let i=0;i<unique.length-1;i++){
        const n1=getOrAddNode(w.x1+dx*unique[i],w.y1+dy*unique[i]);
        const n2=getOrAddNode(w.x1+dx*unique[i+1],w.y1+dy*unique[i+1]);
        if(n1.id===n2.id)continue;
        if(n1.edges.some(e=>e.to===n2))continue; // duplicate coincident edge
        const heFwd={from:n1,to:n2,angle:Math.atan2(n2.y-n1.y,n2.x-n1.x),wall:w,used:false};
        const heRev={from:n2,to:n1,angle:Math.atan2(n1.y-n2.y,n1.x-n2.x),wall:w,used:false};
        heFwd.twin=heRev;heRev.twin=heFwd;n1.edges.push(heFwd);n2.edges.push(heRev);halfEdges.push(heFwd,heRev);
      }
    }

    for (const node of nodes.values()) {
      node.edges.sort((a, b) => a.angle - b.angle);
    }

    const rooms = [];
    const seenCycles = new Set();
    for (const startEdge of halfEdges) {
      if (startEdge.used) continue;
      const cycle = [];
      let curr = startEdge;
      let guard = 0;
      while (curr && !curr.used && guard++ <= halfEdges.length) {
        curr.used = true;
        cycle.push(curr);
        const targetNode = curr.to;
        const list = targetNode.edges;
        if (!list.length) { curr = null; break; }
        const twinIdx = list.indexOf(curr.twin);
        const nextIdx = (twinIdx - 1 + list.length) % list.length;
        curr = list[nextIdx];
        if (curr === startEdge) break;
      }
      if (curr === startEdge && cycle.length >= 3) {
        const pts = cycle.map((e) => ({ x: e.from.x, y: e.from.y }));
        const metrics = polygonMetrics(pts);
        // Yalnızca pozitif yönelimli (ekran/dünya koordinatında iç yüzler) ve >= 0.4 m2 odalar
        if (metrics.signedArea > 1) {
          const sig = pts.map((p) => snapKey(p.x, p.y)).sort().join('|');
          if (!seenCycles.has(sig)) {
            seenCycles.add(sig);
            const avgH = cycle.reduce((s, e) => s + (e.wall.height || 2700), 0) / cycle.length;
            // Net yüz: merkez hattından iç duvar yüzüne ofset. Kavisli veya karmaşık geometride kesin net metraj iddiası yok.
            const lines = cycle.map(e => { const dx=e.to.x-e.from.x, dy=e.to.y-e.from.y, len=Math.hypot(dx,dy), t=(e.wall.thickness || 150)/2; return {a:{x:e.from.x-dy/len*t,y:e.from.y+dx/len*t},b:{x:e.to.x-dy/len*t,y:e.to.y+dx/len*t}}; });
            const inner = lines.map((l,i)=>{const prev=lines[(i+lines.length-1)%lines.length];return lineIntersection(prev.a,prev.b,l.a,l.b,true,true) || l.a;});
            const net = polygonMetrics(inner);
            const nPts = inner.length;
            const finiteInner = nPts >= 3 && inner.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y));
            const edgesForward = finiteInner && inner.every((p,i)=>{const q=inner[(i+1)%nPts],l=lines[i];return (q.x-p.x)*(l.b.x-l.a.x)+(q.y-p.y)*(l.b.y-l.a.y)>1;});
            const insideCenterline = edgesForward && inner.every(p=>pointInPolygon(p,pts));
            let noSelfCross = insideCenterline;
            for (let i = 0; noSelfCross && i < nPts; i++) {
              const a1 = inner[i], a2 = inner[(i + 1) % nPts];
              for (let j = i + 2; j < nPts; j++) {
                if (i === 0 && j === nPts - 1) continue;
                const hit = lineIntersection(a1, a2, inner[j], inner[(j + 1) % nPts], false, false);
                if (hit && hit.t > 1e-3 && hit.t < 1 - 1e-3 && hit.u > 1e-3 && hit.u < 1 - 1e-3) { noSelfCross = false; break; }
              }
            }
            const netValid = noSelfCross && !cycle.some(e=>e.wall.curveMm) && net.signedArea>0 && net.areaMm2<=metrics.areaMm2;
            rooms.push({
              id: `room_${rooms.length + 1}`,
              boundaryKey: JSON.stringify(cycle.map(e=>[String(e.wall.id), (e.to.x-e.from.x)*(e.wall.x2-e.wall.x1)+(e.to.y-e.from.y)*(e.wall.y2-e.wall.y1)>0?1:-1]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))),
              name: `Mahal ${rooms.length + 1}`,
              polygon: pts,
              areaM2: netValid ? net.areaM2 : metrics.areaM2,
              centerlineAreaM2: metrics.areaM2,
              netAreaM2: netValid ? net.areaM2 : null,
              perimeterM: netValid ? net.perimeterM : metrics.perimeterM,
              netPolygon: netValid ? inner : null,
              centroid: metrics.centroid,
              ceilingHeightMm: avgH
            });
          }
        }
      }
    }
    return rooms;
  }

  function cadEntityToPolygon(ent) {
    if (!ent) return null;
    if (ent.type === 'rect') {
      const x0 = Math.min(ent.x1, ent.x2);
      const x1 = Math.max(ent.x1, ent.x2);
      const y0 = Math.min(ent.y1, ent.y2);
      const y1 = Math.max(ent.y1, ent.y2);
      if (x1 - x0 < 10 || y1 - y0 < 10) return null;
      return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
    }
    if (ent.type === 'circle' && ent.r > 10) {
      const pts = [];
      const segs = 28;
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        pts.push({ x: Math.round(ent.cx + Math.cos(a) * ent.r), y: Math.round(ent.cy + Math.sin(a) * ent.r) });
      }
      return pts;
    }
    if (ent.type === 'polyline' && ent.closed && Array.isArray(ent.points) && ent.points.length >= 3) {
      return ent.points.map((p) => ({ x: p.x, y: p.y }));
    }
    return null;
  }

  function offsetPolylinePoints(pts, distMm, closed) {
    if (!pts || pts.length < 2) return pts || [];
    const n = pts.length;
    const out = [];
    for (let i = 0; i < n; i++) {
      const prev = pts[(i - 1 + n) % n];
      const curr = pts[i];
      const next = pts[(i + 1) % n];
      let nx = 0, ny = 0;
      if (closed || (i > 0 && i < n - 1)) {
        const dx1 = curr.x - prev.x, dy1 = curr.y - prev.y;
        const l1 = Math.hypot(dx1, dy1) || 1;
        const dx2 = next.x - curr.x, dy2 = next.y - curr.y;
        const l2 = Math.hypot(dx2, dy2) || 1;
        const n1x = -dy1 / l1, n1y = dx1 / l1;
        const n2x = -dy2 / l2, n2y = dx2 / l2;
        nx = n1x + n2x;
        ny = n1y + n2y;
        const nl = Math.hypot(nx, ny);
        if (nl > 1e-4) {
          nx /= nl;
          ny /= nl;
          const dot = nx * n1x + ny * n1y;
          const scale = Math.min(2.5, 1 / Math.max(0.4, dot));
          out.push({ x: Math.round(curr.x + nx * distMm * scale), y: Math.round(curr.y + ny * distMm * scale) });
          continue;
        }
      }
      const pA = i === 0 ? curr : prev;
      const pB = i === n - 1 ? curr : next;
      const dx = pB.x - pA.x, dy = pB.y - pA.y;
      const l = Math.hypot(dx, dy) || 1;
      out.push({ x: Math.round(curr.x + (-dy / l) * distMm), y: Math.round(curr.y + (dx / l) * distMm) });
    }
    return out;
  }

  function _collectBoundarySegments(walls, cadEntities, excludeId) {
    const segs = [];
    for (const w of walls || []) {
      if (w.id === excludeId) continue;
      segs.push({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 });
    }
    for (const ent of cadEntities || []) {
      if (ent.id === excludeId) continue;
      if (ent.type === 'line') {
        segs.push({ x1: ent.x1, y1: ent.y1, x2: ent.x2, y2: ent.y2 });
      } else if (ent.type === 'rect') {
        const poly = cadEntityToPolygon(ent);
        if (poly) {
          for (let i = 0; i < 4; i++) {
            const b = poly[(i + 1) % 4];
            segs.push({ x1: poly[i].x, y1: poly[i].y, x2: b.x, y2: b.y });
          }
        }
      } else if (ent.type === 'polyline' && Array.isArray(ent.points)) {
        for (let i = 0; i < ent.points.length - 1; i++) {
          segs.push({ x1: ent.points[i].x, y1: ent.points[i].y, x2: ent.points[i + 1].x, y2: ent.points[i + 1].y });
        }
      }
    }
    return segs;
  }

  /**
   * AutoCAD TRIM: Tıklanan parçayı kesen sınırlar arasındaki kısmı budar veya iki parça döndürür.
   */
  function trimSegmentAgainstBoundaries(seg, walls, cadEntities, clickPt) {
    const p1 = { x: seg.x1, y: seg.y1 };
    const p2 = { x: seg.x2, y: seg.y2 };
    const boundaries = _collectBoundarySegments(walls, cadEntities, seg.id);
    const ts = [0, 1];
    for (const b of boundaries) {
      const hit = lineIntersection(p1, p2, { x: b.x1, y: b.y1 }, { x: b.x2, y: b.y2 }, false, false);
      if (hit && hit.t > 0.01 && hit.t < 0.99) ts.push(hit.t);
    }
    ts.sort((a, b) => a - b);
    const uniqueT = [];
    for (const t of ts) {
      if (!uniqueT.length || Math.abs(t - uniqueT[uniqueT.length - 1]) > 0.005) uniqueT.push(t);
    }
    if (uniqueT.length < 3) return null; // Kesişim yok

    const proj = pointToSegmentDist(clickPt.x, clickPt.y, p1.x, p1.y, p2.x, p2.y);
    let clickSegIdx = 0;
    for (let i = 0; i < uniqueT.length - 1; i++) {
      if (proj.t >= uniqueT[i] - 0.001 && proj.t <= uniqueT[i + 1] + 0.001) {
        clickSegIdx = i;
        break;
      }
    }
    const kept = [];
    for (let i = 0; i < uniqueT.length - 1; i++) {
      if (i === clickSegIdx) continue;
      const ta = uniqueT[i], tb = uniqueT[i + 1];
      if (tb - ta < 0.01) continue;
      kept.push({
        x1: Math.round(p1.x + (p2.x - p1.x) * ta),
        y1: Math.round(p1.y + (p2.y - p1.y) * ta),
        x2: Math.round(p1.x + (p2.x - p1.x) * tb),
        y2: Math.round(p1.y + (p2.y - p1.y) * tb)
      });
    }
    return kept;
  }

  /**
   * AutoCAD EXTEND: Tıklanan uca en yakın sınır çizgisine kadar uzatır.
   */
  function extendSegmentToBoundaries(seg, walls, cadEntities, clickPt) {
    const p1 = { x: seg.x1, y: seg.y1 };
    const p2 = { x: seg.x2, y: seg.y2 };
    const d1 = Math.hypot(clickPt.x - p1.x, clickPt.y - p1.y);
    const d2 = Math.hypot(clickPt.x - p2.x, clickPt.y - p2.y);
    const extendEnd = d2 <= d1; // true: p2 ucunu uzat (t > 1), false: p1 ucunu uzat (t < 0)
    const boundaries = _collectBoundarySegments(walls, cadEntities, seg.id);
    let bestHit = null;
    let bestDist = Infinity;
    for (const b of boundaries) {
      const hit = lineIntersection(p1, p2, { x: b.x1, y: b.y1 }, { x: b.x2, y: b.y2 }, true, false);
      if (!hit) continue;
      if (extendEnd && hit.t > 1.005) {
        const d = hit.t - 1;
        if (d < bestDist) { bestDist = d; bestHit = hit; }
      } else if (!extendEnd && hit.t < -0.005) {
        const d = -hit.t;
        if (d < bestDist) { bestDist = d; bestHit = hit; }
      }
    }
    if (!bestHit) return null;
    return extendEnd
      ? { x1: seg.x1, y1: seg.y1, x2: Math.round(bestHit.x), y2: Math.round(bestHit.y) }
      : { x1: Math.round(bestHit.x), y1: Math.round(bestHit.y), x2: seg.x2, y2: seg.y2 };
  }

  /**
   * Düz bir duvarın komşu duvarlarla gönyeli (45°/kesişim) köşe birleşim çokgenini
   * ve gerçek net iç cephe uzunluğunu hesaplar. Duvarların köşede iç içe geçmesini önler.
   */
  function computeWallPolygon(wall, walls) {
    const wm = wallMetrics(wall);
    const ht = (wall.thickness || 150) / 2;
    let in1 = { x: wall.x1 + wm.nx * ht, y: wall.y1 + wm.ny * ht };
    let in2 = { x: wall.x2 + wm.nx * ht, y: wall.y2 + wm.ny * ht };
    let out1 = { x: wall.x1 - wm.nx * ht, y: wall.y1 - wm.ny * ht };
    let out2 = { x: wall.x2 - wm.nx * ht, y: wall.y2 - wm.ny * ht };

    if (Math.abs(wall.curveMm || 0) < 20 && Array.isArray(walls)) {
      const tol = Math.max(35, ht * 0.65);
      const maxShift = (wall.thickness || 150) * 3.5;
      const baseIn1 = { ...in1 }, baseIn2 = { ...in2 };
      const baseOut1 = { ...out1 }, baseOut2 = { ...out2 };

      const applyCornerMiter = (isEnd) => {
        const pt = isEnd ? { x: wall.x2, y: wall.y2 } : { x: wall.x1, y: wall.y1 };
        const refIn = isEnd ? baseIn2 : baseIn1;
        const refOut = isEnd ? baseOut2 : baseOut1;
        for (const ow of walls) {
          if (ow.id === wall.id || Math.abs(ow.curveMm || 0) >= 20) continue;
          const om = wallMetrics(ow);
          const oht = (ow.thickness || 150) / 2;
          const cross = Math.abs(wm.tx * om.ty - wm.ty * om.tx);
          if (cross < 0.08) continue; // paralel duvarlarda köşe kesme
          const dS = Math.hypot(ow.x1 - pt.x, ow.y1 - pt.y);
          const dE = Math.hypot(ow.x2 - pt.x, ow.y2 - pt.y);
          const nearAxis = Math.min(dS, dE) < tol || pointToSegmentDist(pt.x, pt.y, ow.x1, ow.y1, ow.x2, ow.y2).dist < tol * 0.8;
          if (!nearAxis) continue;

          const oIn1 = { x: ow.x1 + om.nx * oht, y: ow.y1 + om.ny * oht };
          const oIn2 = { x: ow.x2 + om.nx * oht, y: ow.y2 + om.ny * oht };
          const oOut1 = { x: ow.x1 - om.nx * oht, y: ow.y1 - om.ny * oht };
          const oOut2 = { x: ow.x2 - om.nx * oht, y: ow.y2 - om.ny * oht };
          const isTJunction = Math.min(dS, dE) > tol;
          if (isTJunction) {
            // T-birleşimde duvarın ucunu çarpılan duvarın kendi tarafındaki dış/iç yüzüne düz kes
            const otherPt = isEnd ? { x: wall.x1, y: wall.y1 } : { x: wall.x2, y: wall.y2 };
            const distIn = pointToSegmentDist(otherPt.x, otherPt.y, oIn1.x, oIn1.y, oIn2.x, oIn2.y).dist;
            const distOut = pointToSegmentDist(otherPt.x, otherPt.y, oOut1.x, oOut1.y, oOut2.x, oOut2.y).dist;
            const f1 = distIn <= distOut ? oIn1 : oOut1;
            const f2 = distIn <= distOut ? oIn2 : oOut2;
            const pInT = lineIntersection(baseIn1, baseIn2, f1, f2, true, true);
            const pOutT = lineIntersection(baseOut1, baseOut2, f1, f2, true, true);
            if (pInT && Math.hypot(pInT.x - refIn.x, pInT.y - refIn.y) <= maxShift) {
              if (isEnd) in2 = { x: Math.round(pInT.x * 10) / 10, y: Math.round(pInT.y * 10) / 10 };
              else in1 = { x: Math.round(pInT.x * 10) / 10, y: Math.round(pInT.y * 10) / 10 };
            }
            if (pOutT && Math.hypot(pOutT.x - refOut.x, pOutT.y - refOut.y) <= maxShift) {
              if (isEnd) out2 = { x: Math.round(pOutT.x * 10) / 10, y: Math.round(pOutT.y * 10) / 10 };
              else out1 = { x: Math.round(pOutT.x * 10) / 10, y: Math.round(pOutT.y * 10) / 10 };
            }
            break;
          }
          // Aynı yönlü döngüde iç-iç / dış-dış; ters uçbirleşimde çapraz yüzler hizalanır
          const oppositeDir = isEnd ? (dE < dS) : (dS < dE);
          const pairIn1 = oppositeDir ? oOut1 : oIn1;
          const pairIn2 = oppositeDir ? oOut2 : oIn2;
          const pairOut1 = oppositeDir ? oIn1 : oOut1;
          const pairOut2 = oppositeDir ? oIn2 : oOut2;

          const pIn = lineIntersection(baseIn1, baseIn2, pairIn1, pairIn2, true, true);
          const pOut = lineIntersection(baseOut1, baseOut2, pairOut1, pairOut2, true, true);
          if (pIn && Math.hypot(pIn.x - refIn.x, pIn.y - refIn.y) <= maxShift) {
            if (isEnd) in2 = { x: Math.round(pIn.x * 10) / 10, y: Math.round(pIn.y * 10) / 10 };
            else in1 = { x: Math.round(pIn.x * 10) / 10, y: Math.round(pIn.y * 10) / 10 };
          }
          if (pOut && Math.hypot(pOut.x - refOut.x, pOut.y - refOut.y) <= maxShift) {
            if (isEnd) out2 = { x: Math.round(pOut.x * 10) / 10, y: Math.round(pOut.y * 10) / 10 };
            else out1 = { x: Math.round(pOut.x * 10) / 10, y: Math.round(pOut.y * 10) / 10 };
          }
          break;
        }
      };
      applyCornerMiter(false);
      applyCornerMiter(true);
    }

    return {
      in1, in2, out1, out2,
      inLen: Math.round(Math.hypot(in2.x - in1.x, in2.y - in1.y) * 10) / 10,
      outLen: Math.round(Math.hypot(out2.x - out1.x, out2.y - out1.y) * 10) / 10,
      axisLen: Math.round(wm.len * 10) / 10
    };
  }

  global.ADekoGeometry = {
    wallMetrics,
    getWallSegments,
    getWallHeightAt,
    computeWallPolygon,
    moduleLocalToWorld,
    worldToModuleLocal,
    getModuleFootprintPoly,
    getModuleAABB,
    pointToSegmentDist,
    snapModule,
    autoFitFiller,
    computeModuleNotches,
    computeModuleSlopeCut,
    detectIssues,
    buildAutoAssemblies,
    lineIntersection,
    pointInPolygon,
    polygonMetrics,
    detectClosedRooms,
    cadEntityToPolygon,
    offsetPolylinePoints,
    trimSegmentAgainstBoundaries,
    extendSegmentToBoundaries
  };
})(window);
