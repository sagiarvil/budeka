/**
 * ADeko Studio — Merkezi Durum Yönetimi, Undo/Redo Yığını ve Kalıcılık
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'BUDEKA_STUDIO_ACTIVE_PROJECT_V3';

  const DEFAULT_LAYERS = [
    { id: 'walls', name: 'Duvar & Kolonlar', color: '#334155', visible: true, locked: false },
    { id: 'modules', name: 'Mobilya & Modüller', color: '#B45309', visible: true, locked: false },
    { id: 'cad2d', name: '2D CAD Çizim', color: '#1D4ED8', visible: true, locked: false },
    { id: 'solids', name: '3D Katı & Mimari', color: '#7C3AED', visible: true, locked: false },
    { id: 'ceiling', name: 'Tavan & Kartonpiyer', color: '#0E7490', visible: true, locked: false },
    { id: 'lights', name: 'Aydınlatma & Spot', color: '#EAB308', visible: true, locked: false },
    { id: 'mep', name: 'Tesisat (MEP)', color: '#0284C7', visible: true, locked: false },
    { id: 'dimensions', name: 'Ölçü & Mahal', color: '#DC2626', visible: true, locked: false }
  ];

  class ADekoStore {
    constructor() {
      this.listeners = new Set();
      this.undoStack = [];
      this.redoStack = [];
      this.project = null;
      this.assemblies = { countertops: [], plinths: [], crowns: [], backsplashes: [] };
      this.rooms = [];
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
        autocadMode: false,
        showDimensions: true,
        showGrid: true,
        doorsOpenGlobal: false,
        activeRightTab: 'properties',
        activeBottomTab: 'summary',
        cursorWorld: { x: 0, y: 0 },
        displayUnit: 'cm',
        cameraProjection: 'perspective',
        showHumanScale: false,
        show3DModuleCodes: true,
        materialAssignScope: 'layer',
        eyedropperActive: false,
        lastMoveInfo: null,
        lastToast: ''
      };
      this.init();
    }

    _ensureProjectSchema(proj) {
      if (!proj) return;
      if (!Array.isArray(proj.walls)) proj.walls = [];
      if (!Array.isArray(proj.openings)) proj.openings = [];
      if (!Array.isArray(proj.columns)) proj.columns = [];
      if (!Array.isArray(proj.mepPoints)) proj.mepPoints = [];
      if (!Array.isArray(proj.modules)) proj.modules = [];
      if (!Array.isArray(proj.dimensions)) proj.dimensions = [];
      if (!Array.isArray(proj.cadEntities)) proj.cadEntities = [];
      if (!Array.isArray(proj.solids)) proj.solids = [];
      if (!Array.isArray(proj.lights)) proj.lights = [];
      if (!Array.isArray(proj.layers) || !proj.layers.length) {
        proj.layers = DEFAULT_LAYERS.map((l) => Object.assign({}, l));
      }
      if (!proj.roomMeta || typeof proj.roomMeta !== 'object') proj.roomMeta = {};
      if(!Array.isArray(proj.workItems))proj.workItems=[];
      if (!Array.isArray(proj.guides)) proj.guides = [];
      if (!Array.isArray(proj.camCustomParts)) proj.camCustomParts = [];
      if (!Array.isArray(proj.camDoorOrders)) proj.camDoorOrders = [];
      if (!Array.isArray(proj.camBatchModules)) proj.camBatchModules = [];
      if (!proj.camStage) proj.camStage = 'projeler';
      if (global.BudekaProSuite) global.BudekaProSuite.ensureDefaultScenes(proj);
    }

    init() {
      const saved = this._loadFromStorage();
      if (saved) {
        this.project = saved;
      } else {
        this.project = global.ADekoWizards.getPresetProjects()[0].build();
      }
      this._recomputeDerived();
      if (!this._unloadBound && typeof global.addEventListener === 'function') {
        this._unloadBound = true;
        global.addEventListener('beforeunload', () => this.flushStorage());
        global.addEventListener('pagehide', () => this.flushStorage());
      }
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

    _saveToStorage(immediate) {
      if (!immediate) {
        if (this._saveTimer) clearTimeout(this._saveTimer);
        this._saveTimer = setTimeout(() => {
          this._saveTimer = null;
          this._saveToStorage(true);
        }, 450);
        return;
      }
      if (this._saveTimer) {
        clearTimeout(this._saveTimer);
        this._saveTimer = null;
      }
      try {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.project));
        this.storageError = false;
      } catch (_e) {
        this.storageError = true;
      }
    }

    flushStorage() {
      if (this._saveTimer) this._saveToStorage(true);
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
      this._ensureProjectSchema(this.project);
      // Linked dimensions derive from current entity geometry, not stale screen coordinates.
      this.project.dimensions=this.project.dimensions.filter(d=>{
        if(!d.link)return true;
        const list=d.link.type==='module'?this.project.modules:this.project.walls;
        const entity=list.find(e=>e.id===d.link.id);
        if(!entity)return false;
        if(d.link.type==='module'){
          const G=global.ADekoGeometry;
          const a=d.link.axis==='depth'?G.moduleLocalToWorld(entity,entity.w/2,0):G.moduleLocalToWorld(entity,-entity.w/2,0);
          const b=d.link.axis==='depth'?G.moduleLocalToWorld(entity,entity.w/2,entity.d):G.moduleLocalToWorld(entity,entity.w/2,0);
          Object.assign(d,{x1:a.x,y1:a.y,x2:b.x,y2:b.y});
        }else Object.assign(d,{x1:entity.x1,y1:entity.y1,x2:entity.x2,y2:entity.y2});
        return true;
      });
      const cols = this.project.columns || [];
      const walls = this.project.walls || [];
      const autoNotch = !(this.project.globalStyle && this.project.globalStyle.autoColumnNotch === false);
      for (const mod of this.project.modules || []) {
        mod.notches = autoNotch ? global.ADekoGeometry.computeModuleNotches(mod, cols, this.project.solids) : [];
        mod.slopeCut = global.ADekoGeometry.computeModuleSlopeCut(mod, walls);
      }
      this.assemblies = global.ADekoGeometry.buildAutoAssemblies(this.project);
      const detectedRooms = global.ADekoGeometry.detectClosedRooms(walls);
      // Room ordinal IDs are display-only. Match prior metadata by boundary identity.
      const previous=(this.project.rooms||[]).filter(r=>r.boundaryKey);
      if(previous.length){const byKey=new Map(previous.map(r=>[r.boundaryKey,this.project.roomMeta[r.id]]));const detached=new Map(Array.isArray(this.project.detachedRoomMeta)?this.project.detachedRoomMeta:[]);const active=new Set(detectedRooms.map(r=>r.boundaryKey));for(const [key,meta]of byKey)if(meta&&!active.has(key))detached.set(key,meta);const next={};for(const r of detectedRooms){const meta=byKey.get(r.boundaryKey)||detached.get(r.boundaryKey);if(meta){next[r.id]=meta;detached.delete(r.boundaryKey);}}this.project.detachedRoomMeta=[...detached].slice(-100);this.project.roomMeta=next;}
      for (const r of detectedRooms) {
        const meta = this.project.roomMeta[r.id];
        if (meta && meta.name) r.name = meta.name;
        if (meta && typeof meta.ceilingHeightMm === 'number') r.ceilingHeightMm = meta.ceilingHeightMm;
        if (meta && meta.hasDropCeiling) r.hasDropCeiling = true;
      }
      this.rooms = detectedRooms;
      this.project.rooms = detectedRooms;
      if(global.BudekaProject){global.BudekaProject.ensure(this.project);global.BudekaProject.sync(this.project);}
      this.issues = global.ADekoGeometry.detectIssues(this.project);
      if(global.BudekaPlacement)this.issues.push(...global.BudekaPlacement.warnings(this.project));
      if(global.BudekaSlope)for(const m of this.project.modules){if(!m.slopeCut||m.isDecor||m.isStandaloneAppliance)continue;try{global.BudekaSlope.layout(m);this.issues.push({type:'slope_review',severity:'warn',moduleIds:[m.id],message:(m.name||m.code)+': eğimli panel birleşimleri üretim öncesi doğrulanmalıdır'});}catch(e){this.issues.push({type:'slope_invalid',severity:'error',moduleIds:[m.id],message:(m.name||m.code)+': '+e.message});}}
      if(global.BudekaFurniture)for(const m of this.project.modules){if(!m.panelConfig)continue;try{if(!global.BudekaFurniture.supports(m))throw Error('Özel panel dolabı engel, eğim veya desteklenmeyen bölme içeriyor');global.BudekaFurniture.panels(m,this.project.globalStyle||{},global.ADekoMaterials);}catch(e){this.issues.push({type:'panel_invalid',severity:'error',moduleIds:[m.id],message:(m.name||m.code)+': '+e.message});}}
      if (walls.length && !walls.some((w) => w.id === this.ui.elevationWallId)) {
        this.ui.elevationWallId = walls[0].id;
      }
    }

    isLayerVisible(layerId) {
      const layers = (this.project && this.project.layers) || [];
      const l = layers.find((x) => x.id === layerId);
      return l ? l.visible !== false : true;
    }

    isLayerLocked(layerId) {
      const layers = (this.project && this.project.layers) || [];
      const l = layers.find((x) => x.id === layerId);
      return !!(l && l.locked);
    }

    toggleLayerProp(layerId, prop) {
      this.mutate((proj) => {
        const l = (proj.layers || []).find((x) => x.id === layerId);
        if (l) l[prop] = !l[prop];
      }, { history: false, reason: 'layer_updated' });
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
      if (selectedType === 'cad') return (this.project.cadEntities || []).find((e) => e.id === selectedId) || null;
      if (selectedType === 'solid') return (this.project.solids || []).find((s) => s.id === selectedId) || null;
      if (selectedType === 'light') return (this.project.lights || []).find((l) => l.id === selectedId) || null;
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
      this.ui.activeRoomKey=null;
      this._recomputeDerived();
      this._saveToStorage();
      this.emit('project_loaded');
    }

    addModuleFromCatalog(catalogId, worldX, worldY) {
      const mod=global.ADekoWizards.createModuleFromCatalog(catalogId,{x:0,y:0});
      if(!mod)return null;
      const cs=this.project.companySettings||{};
      if(mod.category==='wall'&&cs.upperHeightMm)mod.h=cs.upperHeightMm;
      if(mod.category==='wall'&&cs.upperDepthMm)mod.d=cs.upperDepthMm;
      if(mod.category==='base'&&cs.baseHeightMm)mod.h=cs.baseHeightMm;
      if(mod.category==='base'&&cs.baseDepthMm)mod.d=cs.baseDepthMm;
      if(mod.category==='base'&&typeof cs.plinthHeightMm==='number')mod.plinthH=cs.plinthHeightMm;
      if(worldX==null&&worldY==null){
        const room=this.rooms.find(r=>r.boundaryKey===this.ui.activeRoomKey);
        let place=global.BudekaPlacement?.find(mod,room?{...this.project,rooms:[room]}:this.project);
        if(!place&&!this.rooms.length&&!(this.project.walls&&this.project.walls.length)){
          const off=(this.project.modules||[]).length*120;
          place={x:1200+off,y:1200,rotDeg:0,wallId:null};
        }
        if(!place)return null;
        Object.assign(mod,place);
      }else{
        if(!Number.isFinite(worldX)||!Number.isFinite(worldY))return null;
        Object.assign(mod,{x:worldX,y:worldY});
        if(this.ui.snapEnabled)global.ADekoGeometry.snapModule(mod,this.project);
      }
      this.mutate(p=>p.modules.push(mod),{reason:'module_added'});
      this.select('module',mod.id);
      return mod;
    }

    addLinkedDimensions() {
      const type=this.ui.selectedType,entity=this.getSelectedEntity();
      if(!entity||!['module','wall'].includes(type))return false;
      const axes=type==='module'?['width','depth']:['length'];
      this.mutate(p=>{for(const axis of axes){if(!p.dimensions.some(d=>d.link?.id===entity.id&&d.link?.type===type&&d.link?.axis===axis))p.dimensions.push({id:global.ADekoWizards.uid('dim'),link:{type,id:entity.id,axis},x1:0,y1:0,x2:0,y2:0});}},{reason:'linked_dimensions'});
      return true;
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
        } else if (selectedType === 'cad') {
          proj.cadEntities = (proj.cadEntities || []).filter((e) => e.id !== selectedId);
        } else if (selectedType === 'solid') {
          proj.solids = (proj.solids || []).filter((s) => s.id !== selectedId);
        } else if (selectedType === 'light') {
          proj.lights = (proj.lights || []).filter((l) => l.id !== selectedId);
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

    addGuideLine(gSpec) {
      if (!gSpec) return null;
      const item = Object.assign({ id: global.ADekoWizards.uid('guide') }, gSpec);
      this.mutate((proj) => {
        if (!Array.isArray(proj.guides)) proj.guides = [];
        proj.guides.push(item);
      }, { reason: 'guide_added' });
      return item;
    }

    clearGuides() {
      const cnt = ((this.project && this.project.guides) || []).length;
      if (!cnt) return 0;
      this.mutate((proj) => { proj.guides = []; }, { reason: 'guides_cleared' });
      return cnt;
    }

    addCadEntity(ent) {
      if (!ent) return null;
      const activeLayerId = this.ui.activeCadLayer || 'cad2d';
      const lyr = (this.project?.layers || []).find((l) => l.id === activeLayerId);
      const item = Object.assign({
        id: global.ADekoWizards.uid('cad'),
        layer: activeLayerId,
        color: (lyr && lyr.color) || '#1D4ED8'
      }, ent);
      this.mutate((proj) => {
        proj.cadEntities.push(item);
      }, { reason: 'cad_added' });
      this.select('cad', item.id);
      return item;
    }

    addSolidFromPolygon(polygon, opts) {
      if (!polygon || polygon.length < 3) return null;
      const cfg = Object.assign({
        name: 'Özel 3D Katı',
        kind: 'extrude',
        zMm: 0,
        heightMm: 750,
        bevelMm: 2,
        materialId: 'mdf_oak',
        color: '#D7CFC4'
      }, opts || {});
      const solid = Object.assign({
        id: global.ADekoWizards.uid('sol'),
        layer: cfg.kind === 'drop_ceiling' ? 'ceiling' : 'solids',
        polygon: polygon.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
        cutouts: []
      }, cfg);
      this.mutate((proj) => {
        proj.solids.push(solid);
      }, { reason: 'solid_added' });
      this.select('solid', solid.id);
      return solid;
    }

    addSolidFromCadEntity(cadId, opts) {
      const ent = (this.project.cadEntities || []).find((e) => e.id === cadId);
      if (!ent) return null;
      const poly = global.ADekoGeometry.cadEntityToPolygon(ent);
      if (!poly) return null;
      return this.addSolidFromPolygon(poly, opts);
    }

    addDropCeilingForRoom(roomId, opts) {
      const room = (this.rooms || []).find((r) => r.id === roomId) || (this.rooms || [])[0];
      if (!room || !room.polygon || room.polygon.length < 3) return null;
      const cfg = Object.assign({
        dropMm: 180,
        coveInsetMm: 380,
        ledColor: '#FFE8B8'
      }, opts || {});
      const ceilH = room.ceilingHeightMm || 2700;
      const inner = global.ADekoGeometry.offsetPolylinePoints(room.polygon, cfg.coveInsetMm, true);
      const solid = {
        id: global.ADekoWizards.uid('ceil'),
        layer: 'ceiling',
        kind: 'drop_ceiling',
        name: `${room.name} Asma Tavan`,
        polygon: room.polygon,
        cutouts: inner && inner.length >= 3 ? [inner] : [],
        zMm: ceilH - cfg.dropMm,
        heightMm: cfg.dropMm,
        bevelMm: 0,
        color: '#F8FAFC',
        hasCoveLed: true,
        ledColor: cfg.ledColor
      };
      this.mutate((proj) => {
        proj.solids.push(solid);
      }, { reason: 'drop_ceiling_added' });
      this.select('solid', solid.id);
      return solid;
    }

    addLight(lightCfg) {
      const l = Object.assign({
        id: global.ADekoWizards.uid('lgt'),
        layer: 'lights',
        type: 'spot',
        name: 'Tavan Spot Işığı',
        x: 1600,
        y: 1400,
        zMm: 2620,
        color: '#FFF3D6',
        intensity: 2.2,
        distanceM: 6,
        angleDeg: 48
      }, lightCfg || {});
      this.mutate((proj) => {
        proj.lights.push(l);
      }, { reason: 'light_added' });
      this.select('light', l.id);
      return l;
    }

    trimAtPoint(clickPt) {
      let changed = false;
      this.mutate((proj) => {
        const list = proj.cadEntities || [];
        let best = null;
        let bestD = 120;
        for (const ent of list) {
          if (ent.type !== 'line') continue;
          const res = global.ADekoGeometry.pointToSegmentDist(clickPt.x, clickPt.y, ent.x1, ent.y1, ent.x2, ent.y2);
          if (res.dist < bestD) { bestD = res.dist; best = ent; }
        }
        if (!best) return;
        const kept = global.ADekoGeometry.trimSegmentAgainstBoundaries(best, proj.walls, list, clickPt);
        if (!kept) return;
        proj.cadEntities = list.filter((e) => e.id !== best.id);
        for (const seg of kept) {
          proj.cadEntities.push({
            id: global.ADekoWizards.uid('cad'),
            type: 'line',
            layer: best.layer || 'cad2d',
            color: best.color || '#1D4ED8',
            x1: seg.x1, y1: seg.y1, x2: seg.x2, y2: seg.y2
          });
        }
        changed = true;
      }, { reason: 'cad_trimmed' });
      return changed;
    }

    extendAtPoint(clickPt) {
      let changed = false;
      this.mutate((proj) => {
        const list = proj.cadEntities || [];
        let best = null;
        let bestD = 120;
        for (const ent of list) {
          if (ent.type !== 'line') continue;
          const res = global.ADekoGeometry.pointToSegmentDist(clickPt.x, clickPt.y, ent.x1, ent.y1, ent.x2, ent.y2);
          if (res.dist < bestD) { bestD = res.dist; best = ent; }
        }
        if (!best) return;
        const ext = global.ADekoGeometry.extendSegmentToBoundaries(best, proj.walls, list, clickPt);
        if (!ext) return;
        best.x1 = ext.x1; best.y1 = ext.y1; best.x2 = ext.x2; best.y2 = ext.y2;
        changed = true;
      }, { reason: 'cad_extended' });
      return changed;
    }

    offsetSelectedCadEntity(distMm) {
      const dist = Number(distMm) || 150;
      const ent = this.getSelectedEntity();
      if (!ent || this.ui.selectedType !== 'cad') return null;
      let created = null;
      if (ent.type === 'line') {
        const dx = ent.x2 - ent.x1, dy = ent.y2 - ent.y1;
        const l = Math.hypot(dx, dy) || 1;
        const nx = -dy / l, ny = dx / l;
        created = this.addCadEntity({
          type: 'line',
          color: ent.color,
          x1: Math.round(ent.x1 + nx * dist),
          y1: Math.round(ent.y1 + ny * dist),
          x2: Math.round(ent.x2 + nx * dist),
          y2: Math.round(ent.y2 + ny * dist)
        });
      } else if (ent.type === 'rect') {
        const x0 = Math.min(ent.x1, ent.x2) - dist;
        const x1 = Math.max(ent.x1, ent.x2) + dist;
        const y0 = Math.min(ent.y1, ent.y2) - dist;
        const y1 = Math.max(ent.y1, ent.y2) + dist;
        if (x1 > x0 + 20 && y1 > y0 + 20) {
          created = this.addCadEntity({ type: 'rect', color: ent.color, x1: Math.round(x0), y1: Math.round(y0), x2: Math.round(x1), y2: Math.round(y1) });
        }
      } else if (ent.type === 'circle') {
        if (ent.r + dist > 15) {
          created = this.addCadEntity({ type: 'circle', color: ent.color, cx: ent.cx, cy: ent.cy, r: Math.round(ent.r + dist) });
        }
      } else if (ent.type === 'polyline') {
        const pts = global.ADekoGeometry.offsetPolylinePoints(ent.points, dist, !!ent.closed);
        created = this.addCadEntity({ type: 'polyline', color: ent.color, points: pts, closed: !!ent.closed });
      }
      return created;
    }
  }

  global.ADekoStore = ADekoStore;
})(window);
