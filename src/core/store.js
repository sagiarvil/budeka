/**
 * ADeko Studio — Merkezi Durum Yönetimi, Undo/Redo Yığını ve Kalıcılık
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'BUDEKA_STUDIO_ACTIVE_PROJECT_V3';

  class ADekoStore {
    constructor() {
      this.listeners = new Set();
      this.undoStack = [];
      this.redoStack = [];
      this.project = null;
      this.assemblies = { countertops: [], plinths: [], crowns: [], backsplashes: [] };
      this.issues = [];
      this.ui = {
        viewMode: '2d',
        renderMode: 'shaded',
        activeTool: 'select',
        selectedId: null,
        selectedType: null,
        elevationWallId: 'w_d1',
        snapEnabled: true,
        orthoEnabled: true,
        showDimensions: true,
        showGrid: true,
        doorsOpenGlobal: false,
        activeRightTab: 'properties',
        activeBottomTab: 'summary',
        cursorWorld: { x: 0, y: 0 },
        lastToast: ''
      };
      this.init();
    }

    init() {
      const saved = this._loadFromStorage();
      if (saved) {
        this.project = saved;
      } else {
        this.project = global.ADekoWizards.getPresetProjects()[0].build();
      }
      this._recomputeDerived();
    }

    _loadFromStorage() {
      try {
        const raw = global.localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.walls) && Array.isArray(parsed.modules)) {
          return parsed;
        }
      } catch (_e) {
        return null;
      }
      return null;
    }

    _saveToStorage() {
      try {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.project));
      } catch (_e) {
        // Storage quota dolarsa sessizce devam et
      }
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    emit(reason) {
      for (const fn of this.listeners) {
        try {
          fn(this, reason || 'update');
        } catch (err) {
          console.error('Store listener error:', err);
        }
      }
    }

    _recomputeDerived() {
      const cols = this.project.columns || [];
      const walls = this.project.walls || [];
      const autoNotch = !(this.project.globalStyle && this.project.globalStyle.autoColumnNotch === false);
      for (const mod of this.project.modules || []) {
        mod.notches = autoNotch ? global.ADekoGeometry.computeModuleNotches(mod, cols) : [];
        mod.slopeCut = global.ADekoGeometry.computeModuleSlopeCut(mod, walls);
      }
      this.assemblies = global.ADekoGeometry.buildAutoAssemblies(this.project);
      this.issues = global.ADekoGeometry.detectIssues(this.project);
      if (walls.length && !walls.some((w) => w.id === this.ui.elevationWallId)) {
        this.ui.elevationWallId = walls[0].id;
      }
    }

    pushHistory() {
      this.undoStack.push(JSON.stringify(this.project));
      if (this.undoStack.length > 60) this.undoStack.shift();
      this.redoStack = [];
    }

    mutate(mutator, opts) {
      const options = Object.assign({ history: true, reason: 'mutate' }, opts || {});
      if (options.history) {
        this.pushHistory();
      }
      mutator(this.project, this.ui);
      this._recomputeDerived();
      this._saveToStorage();
      this.emit(options.reason);
    }

    setUI(patch, reason) {
      Object.assign(this.ui, patch);
      this.emit(reason || 'ui');
    }

    select(type, id) {
      this.ui.selectedType = type;
      this.ui.selectedId = id;
      if (type === 'wall' && id) {
        this.ui.elevationWallId = id;
      } else if (type === 'module' && id) {
        const mod = (this.project.modules || []).find((m) => m.id === id);
        if (mod && mod.wallId) this.ui.elevationWallId = mod.wallId;
      }
      this.emit('selection');
    }

    getSelectedEntity() {
      const { selectedType, selectedId } = this.ui;
      if (!selectedType || !selectedId) return null;
      if (selectedType === 'module') return (this.project.modules || []).find((m) => m.id === selectedId) || null;
      if (selectedType === 'wall') return (this.project.walls || []).find((w) => w.id === selectedId) || null;
      if (selectedType === 'opening') return (this.project.openings || []).find((o) => o.id === selectedId) || null;
      if (selectedType === 'column') return (this.project.columns || []).find((c) => c.id === selectedId) || null;
      if (selectedType === 'mep') return (this.project.mepPoints || []).find((m) => m.id === selectedId) || null;
      if (selectedType === 'dimension') return (this.project.dimensions || []).find((d) => d.id === selectedId) || null;
      return null;
    }

    undo() {
      if (!this.undoStack.length) return false;
      this.redoStack.push(JSON.stringify(this.project));
      this.project = JSON.parse(this.undoStack.pop());
      this._recomputeDerived();
      this._saveToStorage();
      this.emit('undo');
      return true;
    }

    redo() {
      if (!this.redoStack.length) return false;
      this.undoStack.push(JSON.stringify(this.project));
      this.project = JSON.parse(this.redoStack.pop());
      this._recomputeDerived();
      this._saveToStorage();
      this.emit('redo');
      return true;
    }

    loadProjectObject(obj) {
      this.pushHistory();
      this.project = JSON.parse(JSON.stringify(obj));
      this.ui.selectedId = null;
      this.ui.selectedType = null;
      this._recomputeDerived();
      this._saveToStorage();
      this.emit('project_loaded');
    }

    addModuleFromCatalog(catalogId, worldX, worldY) {
      let created = null;
      this.mutate((proj) => {
        let tx = worldX;
        let ty = worldY;
        const tempMod = global.ADekoWizards.createModuleFromCatalog(catalogId, { x: 0, y: 0 });
        if (!tempMod) return;

        // Koordinat verilmediyse odada boş (çakışmasız) bir konum bul
        if (tx == null || ty == null) {
          const walls = proj.walls || [];
          let placedPos = null;
          let placedRot = 0;
          const mZ0 = tempMod.z || 0;
          const mZ1 = mZ0 + (tempMod.h || 720);
          const hasOverlap = (candMod) => {
            const candBB = global.ADekoGeometry.getModuleAABB(candMod);
            return (proj.modules || []).some((other) => {
              if (other.isDecor) return false;
              const oZ0 = other.z || 0;
              const oZ1 = oZ0 + (other.h || 720);
              if (Math.min(mZ1, oZ1) - Math.max(mZ0, oZ0) <= 25) return false;
              const obb = global.ADekoGeometry.getModuleAABB(other);
              return Math.min(candBB.maxX, obb.maxX) - Math.max(candBB.minX, obb.minX) > 10 &&
                     Math.min(candBB.maxY, obb.maxY) - Math.max(candBB.minY, obb.minY) > 10;
            });
          };

          for (const w of walls) {
            const wm = global.ADekoGeometry.wallMetrics(w);
            const ht = (w.thickness || 150) / 2;
            const ix1 = w.x1 + wm.nx * ht;
            const iy1 = w.y1 + wm.ny * ht;
            for (let along = 75 + tempMod.w / 2; along <= wm.len - 75 - tempMod.w / 2; along += 100) {
              const cx = Math.round(ix1 + wm.tx * along);
              const cy = Math.round(iy1 + wm.ty * along);
              tempMod.x = cx;
              tempMod.y = cy;
              tempMod.rotDeg = wm.angleDeg;
              if (!hasOverlap(tempMod)) {
                placedPos = { x: cx, y: cy };
                placedRot = wm.angleDeg;
                break;
              }
            }
            if (placedPos) break;
          }

          if (placedPos) {
            tx = placedPos.x;
            ty = placedPos.y;
          } else {
            // Duvarlar doluysa odada AABB çakışması olmayan ilk boş ızgara noktasını bul
            const stepX = Math.max(tempMod.w + 40, 260);
            const stepY = Math.max(tempMod.d + 40, 360);
            let gridFound = null;
            for (let gy = 900; gy <= 4500 && !gridFound; gy += stepY) {
              for (let gx = 700; gx <= 4500 && !gridFound; gx += stepX) {
                tempMod.x = gx;
                tempMod.y = gy;
                tempMod.rotDeg = 0;
                if (!hasOverlap(tempMod)) gridFound = { x: gx, y: gy };
              }
            }
            tx = gridFound ? gridFound.x : 1400;
            ty = gridFound ? gridFound.y : 1400;
          }
          var autoRotDeg = placedRot;
        }

        const mod = global.ADekoWizards.createModuleFromCatalog(catalogId, { x: tx, y: ty, rotDeg: typeof autoRotDeg === 'number' ? autoRotDeg : 0 });
        if (!mod) return;
        const cs = proj.companySettings;
        if (cs) {
          if (mod.category === 'wall' && cs.upperHeightMm) mod.h = cs.upperHeightMm;
          if (mod.category === 'wall' && cs.upperDepthMm) mod.d = cs.upperDepthMm;
          if (mod.category === 'base' && cs.baseHeightMm) mod.h = cs.baseHeightMm;
          if (mod.category === 'base' && cs.baseDepthMm) mod.d = cs.baseDepthMm;
          if (mod.category === 'base' && typeof cs.plinthHeightMm === 'number') mod.plinthH = cs.plinthHeightMm;
        }
        if (this.ui.snapEnabled) {
          global.ADekoGeometry.snapModule(mod, proj);
        }
        proj.modules.push(mod);
        created = mod;
      }, { reason: 'module_added' });
      if (created) {
        this.select('module', created.id);
      }
      return created;
    }

    deleteSelected() {
      const { selectedType, selectedId } = this.ui;
      if (!selectedType || !selectedId) return false;
      this.mutate((proj) => {
        if (selectedType === 'module') {
          proj.modules = proj.modules.filter((m) => m.id !== selectedId);
        } else if (selectedType === 'wall') {
          proj.walls = proj.walls.filter((w) => w.id !== selectedId);
          proj.openings = proj.openings.filter((o) => o.wallId !== selectedId);
          for (const m of proj.modules) {
            if (m.wallId === selectedId) m.wallId = null;
          }
        } else if (selectedType === 'opening') {
          proj.openings = proj.openings.filter((o) => o.id !== selectedId);
        } else if (selectedType === 'column') {
          proj.columns = proj.columns.filter((c) => c.id !== selectedId);
        } else if (selectedType === 'mep') {
          proj.mepPoints = (proj.mepPoints || []).filter((m) => m.id !== selectedId);
        } else if (selectedType === 'dimension') {
          proj.dimensions = (proj.dimensions || []).filter((d) => d.id !== selectedId);
        }
      }, { reason: 'deleted' });
      this.select(null, null);
      return true;
    }

    deleteModulesByIds(ids) {
      if (!Array.isArray(ids) || !ids.length) return 0;
      const idSet = new Set(ids);
      let removed = 0;
      this.mutate((proj) => {
        const before = proj.modules.length;
        proj.modules = proj.modules.filter((m) => !idSet.has(m.id));
        removed = before - proj.modules.length;
      }, { reason: 'multi_deleted' });
      this.select(null, null);
      return removed;
    }

    offsetSelectedWall(distMm) {
      const dist = Number(distMm) || 1000;
      const targetWall = this.ui.selectedType === 'wall'
        ? this.project.walls.find((w) => w.id === this.ui.selectedId)
        : this.project.walls[0];
      if (!targetWall) return null;
      const wm = global.ADekoGeometry.wallMetrics(targetWall);
      let newWall = null;
      this.mutate((proj) => {
        newWall = {
          id: global.ADekoWizards.uid('w'),
          name: `D${proj.walls.length + 1} (Ofset)`,
          x1: Math.round(targetWall.x1 + wm.nx * dist),
          y1: Math.round(targetWall.y1 + wm.ny * dist),
          x2: Math.round(targetWall.x2 + wm.nx * dist),
          y2: Math.round(targetWall.y2 + wm.ny * dist),
          thickness: targetWall.thickness || 150,
          height: targetWall.height || 2700,
          curveMm: 0
        };
        proj.walls.push(newWall);
      }, { reason: 'wall_offset' });
      if (newWall) this.select('wall', newWall.id);
      return newWall;
    }

    filletWallCorners(maxGapMm) {
      const maxGap = maxGapMm || 450;
      let joined = 0;
      this.mutate((proj) => {
        const walls = proj.walls || [];
        for (let i = 0; i < walls.length; i++) {
          for (let j = i + 1; j < walls.length; j++) {
            const a = walls[i];
            const b = walls[j];
            const denom = (a.x1 - a.x2) * (b.y1 - b.y2) - (a.y1 - a.y2) * (b.x1 - b.x2);
            if (Math.abs(denom) < 1e-3) continue; // paralel
            const px = ((a.x1 * a.y2 - a.y1 * a.x2) * (b.x1 - b.x2) - (a.x1 - a.x2) * (b.x1 * b.y2 - b.y1 * b.x2)) / denom;
            const py = ((a.x1 * a.y2 - a.y1 * a.x2) * (b.y1 - b.y2) - (a.y1 - a.y2) * (b.x1 * b.y2 - b.y1 * b.x2)) / denom;
            const dA1 = Math.hypot(px - a.x1, py - a.y1);
            const dA2 = Math.hypot(px - a.x2, py - a.y2);
            const dB1 = Math.hypot(px - b.x1, py - b.y1);
            const dB2 = Math.hypot(px - b.x2, py - b.y2);
            if (Math.min(dA1, dA2) <= maxGap && Math.min(dB1, dB2) <= maxGap) {
              if (dA1 < dA2) { a.x1 = Math.round(px); a.y1 = Math.round(py); }
              else { a.x2 = Math.round(px); a.y2 = Math.round(py); }
              if (dB1 < dB2) { b.x1 = Math.round(px); b.y1 = Math.round(py); }
              else { b.x2 = Math.round(px); b.y2 = Math.round(py); }
              joined++;
            }
          }
        }
      }, { reason: 'wall_fillet' });
      return joined;
    }

    duplicateSelected() {
      if (this.ui.selectedType !== 'module' || !this.ui.selectedId) return null;
      let clone = null;
      this.mutate((proj) => {
        const src = proj.modules.find((m) => m.id === this.ui.selectedId);
        if (!src) return;
        clone = JSON.parse(JSON.stringify(src));
        clone.id = global.ADekoWizards.uid('mod');
        // Duvar varsa hemen yanına koy
        if (src.wallId) {
          const wall = proj.walls.find((w) => w.id === src.wallId);
          if (wall) {
            const wm = global.ADekoGeometry.wallMetrics(wall);
            clone.x = Math.round(src.x + wm.tx * src.w);
            clone.y = Math.round(src.y + wm.ty * src.w);
            global.ADekoGeometry.snapModule(clone, proj);
          } else {
            clone.x += src.w + 40;
          }
        } else {
          clone.x += 200;
          clone.y += 200;
        }
        proj.modules.push(clone);
      }, { reason: 'duplicated' });
      if (clone) this.select('module', clone.id);
      return clone;
    }

    rotateSelected(deltaDeg) {
      if (this.ui.selectedType !== 'module' || !this.ui.selectedId) return;
      this.mutate((proj) => {
        const mod = proj.modules.find((m) => m.id === this.ui.selectedId);
        if (!mod) return;
        mod.rotDeg = ((mod.rotDeg || 0) + deltaDeg + 360) % 360;
        mod.wallId = null;
      }, { reason: 'rotated' });
    }

    mirrorSelected() {
      if (this.ui.selectedType !== 'module' || !this.ui.selectedId) return;
      this.mutate((proj) => {
        const mod = proj.modules.find((m) => m.id === this.ui.selectedId);
        if (!mod) return;
        mod.hingeSide = mod.hingeSide === 'R' ? 'L' : 'R';
      }, { reason: 'mirrored' });
    }

    toggleDoorsGlobal(forceState) {
      const next = forceState != null ? !!forceState : !this.ui.doorsOpenGlobal;
      this.ui.doorsOpenGlobal = next;
      this.mutate((proj) => {
        for (const m of proj.modules) {
          m.openAngle = next ? 65 : 0;
        }
      }, { history: false, reason: 'doors_toggled' });
    }

    alignModules(ids, mode) {
      if (!Array.isArray(ids) || ids.length < 2) return 0;
      const idSet = new Set(ids);
      let count = 0;
      this.mutate((proj) => {
        const mods = (proj.modules || []).filter((m) => idSet.has(m.id));
        if (mods.length < 2) return;
        count = mods.length;
        const bbs = mods.map((m) => ({ m, bb: global.ADekoGeometry.getModuleAABB(m) }));
        if (mode === 'left') {
          const target = Math.min(...bbs.map((x) => x.bb.minX));
          for (const x of bbs) x.m.x += Math.round(target - x.bb.minX);
        } else if (mode === 'right') {
          const target = Math.max(...bbs.map((x) => x.bb.maxX));
          for (const x of bbs) x.m.x += Math.round(target - x.bb.maxX);
        } else if (mode === 'top') {
          const target = Math.min(...bbs.map((x) => x.bb.minY));
          for (const x of bbs) x.m.y += Math.round(target - x.bb.minY);
        } else if (mode === 'pack_flush') {
          bbs.sort((a, b) => a.bb.minX - b.bb.minX);
          let cursor = bbs[0].bb.minX;
          for (const x of bbs) {
            const w = x.bb.maxX - x.bb.minX;
            x.m.x += Math.round(cursor - x.bb.minX);
            cursor += w;
          }
        } else if (mode === 'distribute_x' && bbs.length >= 3) {
          bbs.sort((a, b) => a.bb.minX - b.bb.minX);
          const first = bbs[0].bb.minX;
          const lastEnd = bbs[bbs.length - 1].bb.maxX;
          const totalW = bbs.reduce((s, x) => s + (x.bb.maxX - x.bb.minX), 0);
          const gap = (lastEnd - first - totalW) / (bbs.length - 1);
          let cursor = first;
          for (const x of bbs) {
            const w = x.bb.maxX - x.bb.minX;
            x.m.x += Math.round(cursor - x.bb.minX);
            cursor += w + gap;
          }
        }
      }, { reason: 'align_modules' });
      return count;
    }
  }

  global.ADekoStore = ADekoStore;
})(window);
