/**
 * ============================================================================
 * BUDEKA PRO — ADEKO 1:1 MİLİMETRİK CAD / CAM / OPTİMİZASYON STÜDYO MOTORU
 * ============================================================================
 * - Tamsayı Mikron (0.01mm) Hassasiyetli Geometri & Çakışma Motoru
 * - Adeko Klavye & OSNAP Refleksleri (F3 Yakala, F8 Dik, Rakam+Enter Ölçü, R, O)
 * - 2D Milimetrik CAD Plan + Cephe Görünüşü + İzometrik/3D Sahne Senkronizasyonu
 * - Kolon Kertme, Parça Biniş, Tezgah/Baza/Taç/Işık Bandı Otomatik Üretimi
 * - Suyolu (Grain) Kilitli Guillotine Plaka Optimizasyonu + DXF + CNC G-Code
 * ============================================================================
 */
(function (global) {
  'use strict';

  const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const dist2D = (x1, y1, x2, y2) => round2(Math.hypot(x2 - x1, y2 - y1));

  class BudekaAdekoStudio {
    constructor() {
      this.history = [];
      this.future = [];
      this.subscribers = new Set();

      this.ui = {
        activeTool: 'SELECT',
        viewMode: '2D_3D',
        ortho: true,
        osnap: true,
        gridSnap: true,
        gridStep: 10,
        doorsOpen: false,
        selectedModuleId: null,
        selectedWallId: 'W1',
        numericBuffer: '',
        cursorWorld: { x: 0, y: 0 },
        snappedPoint: null,
        draftStart: null
      };

      this.project = this.createInitialProject();
      this.compiled = null;
      this.canvas2d = null;
      this.ctx2d = null;
      this.camera2d = { panX: 140, panY: 120, zoom: 0.14 };
      this.isPanning = false;
      this.lastMouse = { x: 0, y: 0 };

      this.recompute();
    }

    createInitialProject() {
      return {
        version: 'ADEKO-PARITY-1.0',
        name: 'Çizim1',
        standards: {
          boardThickness: 18,
          backThickness: 8,
          backGrooveDepth: 8,
          backInset: 16,
          plinthHeight: 100,
          countertopThickness: 38,
          countertopOverhang: 20,
          backsplashHeight: 600,
          baseDepth: 560,
          wallDepth: 330,
          baseBodyHeight: 720,
          wallBodyHeight: 720,
          crownHeight: 60,
          lightValanceHeight: 40,
          doorGap: 3,
          joineryMode: 'TOP_OVER_SIDE',
          autoColumnNotch: true,
          kerfMm: 4,
          sheetW: 2800,
          sheetH: 2100
        },
        palette: {
          carcass: { code: 'MDFLAM-18-BYZ', name: '18mm Beyaz MDFLAM', priceM2: 430, grain: false },
          front: { code: 'AKR-18-ANT', name: '18mm Mat Antrasit Akrilik', priceM2: 1240, grain: true },
          back: { code: 'ARK-08-BYZ', name: '8mm Beyaz Arkalık', priceM2: 215, grain: false },
          countertop: { code: 'TZG-38-MRM', name: '38mm Calacatta Mermer Tezgah', priceM2: 1950, grain: true },
          edgeBand: { code: 'PVC-08-22', name: '0.8x22mm PVC Kenar Bandı', priceM: 15 }
        },
        room: {
          type: 'L',
          ceilingHeight: 2700,
          walls: [],
          columns: [],
          openings: [],
          utilities: []
        },
        modules: []
      };
    }

    syncFromStoreProject(proj, uiState) {
      if (!proj) return this.compiled;
      const cs = proj.companySettings || {};
      const gs = proj.globalStyle || {};
      this.project.name = (proj.meta && proj.meta.name) || 'Çizim1';
      Object.assign(this.project.standards, {
        boardThickness: cs.boardThickMm || gs.boardThicknessMm || 18,
        plinthHeight: cs.plinthHeightMm != null ? cs.plinthHeightMm : (gs.plinthHeightMm || 100),
        countertopThickness: cs.countertopThickMm || gs.countertopThicknessMm || 38,
        backsplashHeight: cs.backsplashGapMm || 560,
        baseDepth: cs.baseDepthMm || 580,
        wallDepth: cs.upperDepthMm || 330,
        baseBodyHeight: cs.baseHeightMm || 720,
        wallBodyHeight: cs.upperHeightMm || 720,
        joineryMode: cs.joineryRule || 'TOP_OVER_SIDE',
        autoColumnNotch: cs.notchMode !== 'off'
      });
      this.project.room.walls = (proj.walls || []).map((w) => ({
        id: w.id,
        label: w.name || w.id,
        x1: w.x1,
        y1: w.y1,
        x2: w.x2,
        y2: w.y2,
        height: w.height || 2700,
        thickness: w.thickness || 150
      }));
      this.project.room.columns = (proj.columns || []).map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        w: c.w,
        d: c.d,
        h: c.h || 2700
      }));
      this.project.modules = (proj.modules || [])
        .filter((m) => !m.isDecor)
        .map((m) => ({
          id: m.id,
          code: m.code,
          name: m.name,
          category: m.category === 'wall' ? 'UST' : (m.category === 'tall' ? 'BOY' : 'ALT'),
          wallId: m.wallId || 'W1',
          x: round2(m.x - (m.w || 600) / 2),
          y: round2(m.y),
          z: round2(m.z || 0),
          W: round2(m.w || 600),
          D: round2(m.d || 580),
          H: round2(m.h || 720),
          rotation: m.rotDeg || 0,
          doors: m.doorCount || 0,
          drawers: m.drawerCount || 0,
          shelves: m.shelfCount || 0,
          verticalDividers: m.dividerCount || 0,
          hinge: m.hingeSide || 'L',
          glassDoor: Boolean(m.glassDoor),
          slidingDoor: Boolean(m.slidingDoor),
          isAppliance: Boolean(m.isStandaloneAppliance),
          lockStandards: true
        }));
      if (uiState) {
        this.ui.ortho = Boolean(uiState.orthoEnabled);
        this.ui.osnap = Boolean(uiState.snapEnabled);
        this.ui.doorsOpen = Boolean(uiState.doorsOpenGlobal);
      }
      return this.recompute();
    }

    commitHistory() {
      this.history.push(JSON.stringify(this.project));
      if (this.history.length > 50) this.history.shift();
      this.future = [];
    }

    undo() {
      if (!this.history.length) return;
      this.future.push(JSON.stringify(this.project));
      this.project = JSON.parse(this.history.pop());
      this.recompute();
    }

    redo() {
      if (!this.future.length) return;
      this.history.push(JSON.stringify(this.project));
      this.project = JSON.parse(this.future.pop());
      this.recompute();
    }

    subscribe(cb) {
      this.subscribers.add(cb);
      cb(this.project, this.compiled, this.ui);
      return () => this.subscribers.delete(cb);
    }

    recompute() {
      this.compiled = this.compileAll();
      this.render2D();
      this.subscribers.forEach((cb) => cb(this.project, this.compiled, this.ui));
      return this.compiled;
    }

    runRoomWizard({ type = 'L', mainW = 3600, sideD = 2400, ceilingH = 2700, autoLayout = true }) {
      this.commitHistory();
      const wt = 150;
      const walls = [];

      if (type === 'I') {
        walls.push({ id: 'W1', label: 'A Duvarı', x1: 0, y1: 0, x2: mainW, y2: 0, height: ceilingH, thickness: wt, angle: 0 });
      } else {
        walls.push(
          { id: 'W1', label: 'A Duvarı (Ana)', x1: 0, y1: 0, x2: mainW, y2: 0, height: ceilingH, thickness: wt, angle: 0 },
          { id: 'W2', label: 'B Duvarı (Sağ)', x1: mainW, y1: 0, x2: mainW, y2: sideD, height: ceilingH, thickness: wt, angle: 90 },
          { id: 'W3', label: 'C Duvarı (Karşı)', x1: mainW, y1: sideD, x2: 0, y2: sideD, height: ceilingH, thickness: wt, angle: 180 },
          { id: 'W4', label: 'D Duvarı (Sol)', x1: 0, y1: sideD, x2: 0, y2: 0, height: ceilingH, thickness: wt, angle: 270 }
        );
      }

      this.project.room = { type, ceilingHeight: ceilingH, walls, columns: [], openings: [], utilities: [] };
      this.project.modules = [];

      if (autoLayout) {
        this.applyMagicKitchenLayout(type);
      }
      return this.recompute();
    }

    applyMagicKitchenLayout(layoutType = 'L') {
      const s = this.project.standards;
      const w1 = this.project.room.walls.find((w) => w.id === 'W1');
      const w2 = this.project.room.walls.find((w) => w.id === 'W2');
      if (!w1) return;

      const mainLen = dist2D(w1.x1, w1.y1, w1.x2, w1.y2);
      const sideLen = w2 ? dist2D(w2.x1, w2.y1, w2.x2, w2.y2) : 0;
      const upperZ = s.plinthHeight + s.baseBodyHeight + s.countertopThickness + s.backsplashHeight;
      const tallH = s.baseBodyHeight + s.countertopThickness + s.backsplashHeight + s.wallBodyHeight;

      let cursorX = 0;

      if (mainLen >= 2400) {
        this.pushModule({
          code: 'BOY-60', name: 'Boy Kiler / Ankastre Fırın Dolabı', category: 'BOY', wallId: 'W1',
          x: cursorX, y: 0, z: s.plinthHeight, W: 600, D: s.baseDepth, H: tallH,
          rotation: 0, doors: 2, drawers: 0, shelves: 4, hinge: 'L'
        });
        cursorX += 600;
      }

      const hasRightReturn = (layoutType === 'L' || layoutType === 'U') && sideLen >= 1600;
      const cornerReserve = hasRightReturn ? 650 : 0;
      const endLimit = mainLen - cornerReserve;

      const catalogPlan = [
        { code: 'ALT-EVY80', name: 'Evye Alt Dolabı', W: 800, doors: 2, drawers: 0, shelves: 0, isSink: true },
        { code: 'ALT-BUL60', name: 'Bulaşık Makinesi (Tam Ankastre)', W: 600, doors: 1, drawers: 0, shelves: 0, isAppliance: true },
        { code: 'ALT-CEK60', name: '3 Çekmeceli Kaşıklık Modülü', W: 600, doors: 0, drawers: 3, shelves: 0 },
        { code: 'ALT-ANK60', name: 'Ankastre Ocak Alt Dolabı', W: 600, doors: 1, drawers: 1, shelves: 1, isHob: true },
        { code: 'ALT-KAP45', name: 'Tek Kapaklı Alt Dolap', W: 450, doors: 1, drawers: 0, shelves: 1 }
      ];

      for (const spec of catalogPlan) {
        if (cursorX + spec.W <= endLimit) {
          this.pushModule({
            ...spec, category: 'ALT', wallId: 'W1',
            x: cursorX, y: 0, z: s.plinthHeight, D: s.baseDepth, H: s.baseBodyHeight, rotation: 0, hinge: 'L'
          });
          const isHood = Boolean(spec.isHob);
          this.pushModule({
            code: isHood ? `UST-DAV${spec.W / 10}` : `UST-KPK${spec.W / 10}`,
            name: isHood ? 'Davlumbaz Üst Dolabı' : `${spec.W}mm Üst Dolap`,
            category: 'UST', wallId: 'W1', x: cursorX, y: 0, z: upperZ,
            W: spec.W, D: s.wallDepth, H: isHood ? Math.max(400, s.wallBodyHeight - 180) : s.wallBodyHeight,
            rotation: 0, doors: spec.W >= 800 ? 2 : 1, drawers: 0, shelves: isHood ? 1 : 2, hinge: 'L'
          });
          cursorX += spec.W;
        }
      }

      const remMain = round2(endLimit - cursorX);
      if (remMain >= 150) {
        this.pushModule({
          code: `ALT-MOD${remMain}`, name: `${remMain}mm Şişelik / Ara Dolap`, category: 'ALT', wallId: 'W1',
          x: cursorX, y: 0, z: s.plinthHeight, W: remMain, D: s.baseDepth, H: s.baseBodyHeight,
          rotation: 0, doors: 1, drawers: 0, shelves: 1, hinge: 'R'
        });
        this.pushModule({
          code: `UST-MOD${remMain}`, name: `${remMain}mm Üst Ara Dolap`, category: 'UST', wallId: 'W1',
          x: cursorX, y: 0, z: upperZ, W: remMain, D: s.wallDepth, H: s.wallBodyHeight,
          rotation: 0, doors: 1, drawers: 0, shelves: 2, hinge: 'R'
        });
      }

      if (hasRightReturn) {
        this.pushModule({
          code: 'ALT-KOSE105', name: 'L-Köşe Kör Dolap (1050x650)', category: 'ALT', wallId: 'W1',
          x: mainLen - 1050, y: 0, z: s.plinthHeight, W: 1050, D: s.baseDepth, H: s.baseBodyHeight,
          rotation: 0, doors: 1, drawers: 0, shelves: 1, hinge: 'L'
        });
        let cursorY = 650;
        while (cursorY + 600 <= sideLen) {
          this.pushModule({
            code: 'ALT-SAG60', name: '600mm Yan Duvar Alt Dolap', category: 'ALT', wallId: 'W2',
            x: mainLen - s.baseDepth, y: cursorY, z: s.plinthHeight, W: 600, D: s.baseDepth, H: s.baseBodyHeight,
            rotation: 90, doors: 1, drawers: 0, shelves: 1, hinge: 'L'
          });
          this.pushModule({
            code: 'UST-SAG60', name: '600mm Yan Duvar Üst Dolap', category: 'UST', wallId: 'W2',
            x: mainLen - s.wallDepth, y: cursorY, z: upperZ, W: 600, D: s.wallDepth, H: s.wallBodyHeight,
            rotation: 90, doors: 1, drawers: 0, shelves: 2, hinge: 'L'
          });
          cursorY += 600;
        }
      }
    }

    pushModule(spec) {
      const s = this.project.standards;
      const idx = this.project.modules.length + 1;
      const mod = {
        id: spec.id || `M${idx.toString().padStart(2, '0')}`,
        code: spec.code || 'OZEL',
        name: spec.name || 'Özel Modül',
        category: spec.category || 'ALT',
        wallId: spec.wallId || 'W1',
        x: round2(spec.x ?? 0),
        y: round2(spec.y ?? 0),
        z: round2(spec.z ?? (spec.category === 'UST'
          ? s.plinthHeight + s.baseBodyHeight + s.countertopThickness + s.backsplashHeight
          : s.plinthHeight)),
        W: round2(spec.W ?? 600),
        D: round2(spec.D ?? (spec.category === 'UST' ? s.wallDepth : s.baseDepth)),
        H: round2(spec.H ?? (spec.category === 'UST' ? s.wallBodyHeight : s.baseBodyHeight)),
        rotation: spec.rotation ?? 0,
        doors: spec.doors ?? 1,
        drawers: spec.drawers ?? 0,
        shelves: spec.shelves ?? 1,
        verticalDividers: spec.verticalDividers ?? 0,
        hinge: spec.hinge || 'L',
        glassDoor: Boolean(spec.glassDoor),
        slidingDoor: Boolean(spec.slidingDoor),
        isSink: Boolean(spec.isSink),
        isHob: Boolean(spec.isHob),
        isAppliance: Boolean(spec.isAppliance),
        lockStandards: spec.lockStandards !== false
      };
      this.project.modules.push(mod);
      return mod;
    }

    getModuleWorldAABB(mod) {
      const rot = ((mod.rotation % 360) + 360) % 360;
      const spanX = rot === 90 || rot === 270 ? mod.D : mod.W;
      const spanY = rot === 90 || rot === 270 ? mod.W : mod.D;
      return {
        x1: round2(mod.x),
        y1: round2(mod.y),
        x2: round2(mod.x + spanX),
        y2: round2(mod.y + spanY)
      };
    }

    detectColumnNotch(mod) {
      if (!this.project.standards.autoColumnNotch || !this.project.room.columns.length) return null;
      const box = this.getModuleWorldAABB(mod);
      for (const col of this.project.room.columns) {
        const c = { x1: col.x, y1: col.y, x2: col.x + col.w, y2: col.y + col.d };
        const ix1 = Math.max(box.x1, c.x1);
        const iy1 = Math.max(box.y1, c.y1);
        const ix2 = Math.min(box.x2, c.x2);
        const iy2 = Math.min(box.y2, c.y2);
        if (ix2 > ix1 && iy2 > iy1) {
          return {
            columnId: col.id,
            notchW: round2(ix2 - ix1),
            notchD: round2(iy2 - iy1),
            side: ix1 === box.x1 ? 'LEFT' : 'RIGHT'
          };
        }
      }
      return null;
    }

    compileAll() {
      const s = this.project.standards;
      const t = s.boardThickness;
      const gap = s.doorGap;
      const cutList = [];
      const errors = [];

      for (const mod of this.project.modules) {
        if (mod.W < t * 2 + 10 || mod.D < 60 || mod.H < t * 2 + 10) {
          errors.push(`${mod.id}: Geçersiz minimum gövde ölçüsü (${mod.W}x${mod.D}x${mod.H}mm)`);
          continue;
        }

        const notch = this.detectColumnNotch(mod);
        const topOverSide = s.joineryMode === 'TOP_OVER_SIDE';
        const sideH = round2(topOverSide ? mod.H - t * 2 : mod.H);
        const horizW = round2(topOverSide ? mod.W : mod.W - t * 2);

        const leftD = notch && notch.side === 'LEFT' ? round2(mod.D - notch.notchD) : mod.D;
        const rightD = notch && notch.side === 'RIGHT' ? round2(mod.D - notch.notchD) : mod.D;

        cutList.push(
          this.makePart(mod, 'Sol Yan Tabla', 'carcass', sideH, leftD, t, 1, { front: true, back: false, top: !topOverSide, bottom: !topOverSide }, this.sideDrilling(sideH, leftD, mod.shelves, t)),
          this.makePart(mod, 'Sağ Yan Tabla', 'carcass', sideH, rightD, t, 1, { front: true, back: false, top: !topOverSide, bottom: !topOverSide }, this.sideDrilling(sideH, rightD, mod.shelves, t))
        );

        const notchOp = notch ? [{ op: 'NOTCH_L', side: notch.side, w: notch.notchW, d: notch.notchD }] : [];
        cutList.push(
          this.makePart(mod, 'Alt Tabla', 'carcass', horizW, mod.D, t, 1, { front: true, back: false, top: topOverSide, bottom: topOverSide }, [
            ...notchOp,
            { op: 'GROOVE', axis: 'X', offset: s.backInset, width: round2(s.backThickness + 0.5), depth: s.backGrooveDepth }
          ])
        );

        if (mod.category === 'ALT') {
          cutList.push(
            this.makePart(mod, 'Üst Kayıt Kuşak', 'carcass', horizW, 100, t, 2, { front: true, back: true, top: false, bottom: false }, [])
          );
        } else {
          cutList.push(
            this.makePart(mod, 'Üst Tabla', 'carcass', horizW, mod.D, t, 1, { front: true, back: false, top: topOverSide, bottom: topOverSide }, [
              ...notchOp,
              { op: 'GROOVE', axis: 'X', offset: s.backInset, width: round2(s.backThickness + 0.5), depth: s.backGrooveDepth }
            ])
          );
        }

        if (mod.verticalDividers > 0) {
          const divH = round2(mod.H - t * 2);
          const divD = round2(mod.D - s.backInset - s.backThickness);
          cutList.push(
            this.makePart(mod, 'Dikey Ara Bölme', 'carcass', divH, divD, t, mod.verticalDividers, { front: true, back: false, top: false, bottom: false }, [])
          );
        }

        const backH = round2(mod.H - t * 2 + s.backGrooveDepth * 2 - 2);
        const backW = round2(mod.W - t * 2 + s.backGrooveDepth * 2 - 2);
        cutList.push(
          this.makePart(mod, 'Arkalık', 'back', backH, backW, s.backThickness, 1, { front: false, back: false, top: false, bottom: false }, [])
        );

        if (mod.shelves > 0) {
          const innerSpan = round2((mod.W - t * (2 + mod.verticalDividers)) / (mod.verticalDividers + 1) - 2);
          const shelfD = round2(mod.D - s.backInset - s.backThickness - 15);
          cutList.push(
            this.makePart(mod, 'Seyyar Raf', 'carcass', innerSpan, shelfD, t, mod.shelves * (mod.verticalDividers + 1), { front: true, back: false, top: false, bottom: false }, [])
          );
        }

        if (mod.doors > 0 && !mod.isAppliance) {
          const drawerZone = mod.drawers > 0 ? 145 : 0;
          const doorH = round2(mod.H - gap * 2 - drawerZone);
          const doorW = round2((mod.W - gap * (mod.doors + 1)) / mod.doors);
          cutList.push(
            this.makePart(mod, mod.glassDoor ? 'Camlı Kapak' : 'Modül Kapağı', 'front', doorH, doorW, t, mod.doors, { front: true, back: true, top: true, bottom: true }, [
              { op: 'DRILL', dia: 35, x: 22.5, y: 100, depth: 12.5 },
              { op: 'DRILL', dia: 35, x: 22.5, y: round2(doorH - 100), depth: 12.5 }
            ])
          );
        }

        if (mod.drawers > 0) {
          const frontH = round2((mod.H - gap * (mod.drawers + 1)) / mod.drawers);
          const frontW = round2(mod.W - gap * 2);
          cutList.push(
            this.makePart(mod, 'Çekmece Klapası', 'front', frontH, frontW, t, mod.drawers, { front: true, back: true, top: true, bottom: true }, [])
          );
        }
      }

      const nesting = this.optimizeSheetsGuillotine(cutList);
      const totals = this.calculateTotals(cutList, nesting);
      const gcode = this.exportGCode(cutList);
      const dxf = this.exportPlanDXF();

      return { cutList, errors, nesting, totals, gcode, dxf };
    }

    makePart(mod, partName, material, length, width, thickness, qty, edge, cnc) {
      return {
        moduleId: mod.id,
        moduleCode: mod.code,
        partName,
        material,
        length: round2(length),
        width: round2(width),
        thickness,
        qty,
        edge,
        cnc
      };
    }

    sideDrilling(h, d, shelves, t) {
      const s = this.project.standards;
      const ops = [
        { op: 'GROOVE', axis: 'Y', offset: s.backInset, width: round2(s.backThickness + 0.5), depth: s.backGrooveDepth },
        { op: 'DRILL', dia: 15, x: 37, y: round2(t / 2), depth: 13.5 },
        { op: 'DRILL', dia: 15, x: round2(d - 37), y: round2(t / 2), depth: 13.5 },
        { op: 'DRILL', dia: 15, x: 37, y: round2(h - t / 2), depth: 13.5 },
        { op: 'DRILL', dia: 15, x: round2(d - 37), y: round2(h - t / 2), depth: 13.5 }
      ];
      if (shelves > 0) {
        const mid = Math.round(h / 2);
        [-64, -32, 0, 32, 64].forEach((offset) => {
          ops.push({ op: 'DRILL', dia: 5, x: 37, y: mid + offset, depth: 12 });
          ops.push({ op: 'DRILL', dia: 5, x: round2(d - 50), y: mid + offset, depth: 12 });
        });
      }
      return ops;
    }

    optimizeSheetsGuillotine(cutList) {
      const { sheetW, sheetH, kerfMm } = this.project.standards;
      const byMaterial = {};

      for (const item of cutList) {
        if (!byMaterial[item.material]) byMaterial[item.material] = [];
        for (let i = 0; i < item.qty; i++) {
          byMaterial[item.material].push({
            label: `${item.moduleId}-${item.partName}`,
            l: item.length,
            w: item.width
          });
        }
      }

      const result = {};
      for (const [matKey, pieces] of Object.entries(byMaterial)) {
        const grainLocked = Boolean(this.project.palette[matKey]?.grain);
        pieces.sort((a, b) => b.l * b.w - a.l * a.w);

        const sheets = [];
        for (const p of pieces) {
          let placed = false;
          for (const sheet of sheets) {
            for (const shelf of sheet.shelves) {
              const orientations = grainLocked ? [[p.l, p.w]] : [[p.l, p.w], [p.w, p.l]];
              for (const [pw, ph] of orientations) {
                if (shelf.usedX + pw <= sheetW && ph <= shelf.height) {
                  shelf.items.push({ ...p, x: shelf.usedX, y: shelf.y, pw, ph });
                  shelf.usedX += pw + kerfMm;
                  placed = true;
                  break;
                }
              }
              if (placed) break;
            }
            if (!placed) {
              const [pw, ph] = !grainLocked && p.w > p.l && p.w <= sheetW ? [p.w, p.l] : [p.l, p.w];
              if (sheet.usedY + ph <= sheetH && pw <= sheetW) {
                sheet.shelves.push({
                  y: sheet.usedY,
                  height: ph,
                  usedX: pw + kerfMm,
                  items: [{ ...p, x: 0, y: sheet.usedY, pw, ph }]
                });
                sheet.usedY += ph + kerfMm;
                placed = true;
              }
            }
            if (placed) break;
          }
          if (!placed) {
            const [pw, ph] = [p.l, p.w];
            sheets.push({
              usedY: ph + kerfMm,
              shelves: [{
                y: 0,
                height: ph,
                usedX: pw + kerfMm,
                items: [{ ...p, x: 0, y: 0, pw, ph }]
              }]
            });
          }
        }

        const usedAreaM2 = pieces.reduce((acc, p) => acc + (p.l * p.w) / 1000000, 0);
        const totalSheetAreaM2 = (sheets.length * sheetW * sheetH) / 1000000;
        const wastePct = totalSheetAreaM2 > 0 ? round2(((totalSheetAreaM2 - usedAreaM2) / totalSheetAreaM2) * 100) : 0;

        result[matKey] = {
          sheetCount: sheets.length,
          netM2: round2(usedAreaM2),
          grossM2: round2(totalSheetAreaM2),
          wastePct,
          sheets
        };
      }
      return result;
    }

    calculateTotals(cutList, nesting) {
      const pal = this.project.palette;
      const sheetAreaM2 = (this.project.standards.sheetW * this.project.standards.sheetH) / 1000000;
      const countertopMm = this.project.modules
        .filter((m) => m.category === 'ALT')
        .reduce((sum, m) => sum + m.W, 0);
      const countertopM = round2(countertopMm / 1000);

      let edgeBandMm = 0;
      for (const p of cutList) {
        const perim =
          (p.edge.front ? p.length : 0) +
          (p.edge.back ? p.length : 0) +
          (p.edge.top ? p.width : 0) +
          (p.edge.bottom ? p.width : 0);
        edgeBandMm += perim * p.qty;
      }
      const edgeBandM = round2(edgeBandMm / 1000);

      const carcassCost = (nesting.carcass?.sheetCount || 0) * sheetAreaM2 * pal.carcass.priceM2;
      const frontCost = (nesting.front?.sheetCount || 0) * sheetAreaM2 * pal.front.priceM2;
      const backCost = (nesting.back?.sheetCount || 0) * sheetAreaM2 * pal.back.priceM2;
      const countertopCost = countertopM * pal.countertop.priceM2;
      const edgeCost = edgeBandM * pal.edgeBand.priceM;

      return {
        moduleCount: this.project.modules.length,
        partCount: cutList.reduce((acc, p) => acc + p.qty, 0),
        countertopM,
        edgeBandM,
        estimatedTotalTRY: Math.round(carcassCost + frontCost + backCost + countertopCost + edgeCost)
      };
    }

    exportGCode(cutList) {
      const out = ['%', `O2001 (${String(this.project.name || 'CIZIM1').toUpperCase()} - BUDEKA CNC)`, 'G21 G90 G17'];
      for (const part of cutList) {
        out.push(`(=== ${part.moduleId} | ${part.partName} | ${part.length}x${part.width}x${part.thickness}mm ===)`);
        for (const op of part.cnc) {
          if (op.op === 'DRILL') {
            out.push(`M06 T${op.dia} (${op.dia}MM MATKAP)`);
            out.push(`G00 X${op.x.toFixed(2)} Y${op.y.toFixed(2)} Z5.00`);
            out.push(`G01 Z-${op.depth.toFixed(2)} F1200`);
            out.push('G00 Z5.00');
          } else if (op.op === 'GROOVE') {
            out.push(`(KANAL: EKSEN=${op.axis} OFSET=${op.offset}MM DERINLIK=${op.depth}MM)`);
          } else if (op.op === 'NOTCH_L') {
            out.push(`(KOLON KERTME: ${op.side} ${op.w}x${op.d}MM)`);
          }
        }
      }
      out.push('M30', '%');
      return out.join('\n');
    }

    exportPlanDXF() {
      const lines = ['0', 'SECTION', '2', 'ENTITIES'];
      for (const w of this.project.room.walls) {
        lines.push('0', 'LINE', '8', 'DUVAR', '10', w.x1, '20', w.y1, '11', w.x2, '21', w.y2);
      }
      for (const m of this.project.modules) {
        const b = this.getModuleWorldAABB(m);
        const layer = m.category === 'UST' ? 'UST_DOLAP' : 'ALT_DOLAP';
        const pts = [[b.x1, b.y1], [b.x2, b.y1], [b.x2, b.y2], [b.x1, b.y2]];
        for (let i = 0; i < 4; i++) {
          const [x1, y1] = pts[i];
          const [x2, y2] = pts[(i + 1) % 4];
          lines.push('0', 'LINE', '8', layer, '10', x1, '20', y1, '11', x2, '21', y2);
        }
      }
      lines.push('0', 'ENDSEC', '0', 'EOF');
      return lines.join('\n');
    }

    mount({ canvas2dId = 'budeka-2d-canvas' } = {}) {
      const el = document.getElementById(canvas2dId);
      if (el) {
        this.canvas2d = el;
        this.ctx2d = el.getContext('2d');
        this.bindCanvasEvents();
      }
      this.bindKeyboardShortcuts();
      if (!this.project.room.walls.length) {
        this.runRoomWizard({ type: 'L', mainW: 3600, sideD: 2400, ceilingH: 2700, autoLayout: true });
      } else {
        this.recompute();
      }
    }

    worldToScreen(wx, wy) {
      return {
        x: wx * this.camera2d.zoom + this.camera2d.panX,
        y: wy * this.camera2d.zoom + this.camera2d.panY
      };
    }

    screenToWorld(sx, sy) {
      let wx = (sx - this.camera2d.panX) / this.camera2d.zoom;
      let wy = (sy - this.camera2d.panY) / this.camera2d.zoom;

      if (this.ui.gridSnap) {
        wx = Math.round(wx / this.ui.gridStep) * this.ui.gridStep;
        wy = Math.round(wy / this.ui.gridStep) * this.ui.gridStep;
      }

      this.ui.snappedPoint = null;
      if (this.ui.osnap) {
        const snapRadiusMm = 12 / this.camera2d.zoom;
        const candidates = [];
        this.project.room.walls.forEach((w) => {
          candidates.push({ x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 }, { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 });
        });
        this.project.modules.forEach((m) => {
          const b = this.getModuleWorldAABB(m);
          candidates.push({ x: b.x1, y: b.y1 }, { x: b.x2, y: b.y1 }, { x: b.x2, y: b.y2 }, { x: b.x1, y: b.y2 });
        });

        for (const pt of candidates) {
          if (Math.hypot(pt.x - wx, pt.y - wy) <= snapRadiusMm) {
            wx = pt.x;
            wy = pt.y;
            this.ui.snappedPoint = pt;
            break;
          }
        }
      }

      return { x: round2(wx), y: round2(wy) };
    }

    bindCanvasEvents() {
      const c = this.canvas2d;
      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        this.camera2d.zoom = Math.min(2.5, Math.max(0.03, this.camera2d.zoom * factor));
        this.render2D();
      }, { passive: false });

      c.addEventListener('mousedown', (e) => {
        if (e.button === 1 || (e.button === 0 && e.altKey)) {
          this.isPanning = true;
          this.lastMouse = { x: e.clientX, y: e.clientY };
          return;
        }
        const rect = c.getBoundingClientRect();
        const world = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);

        if (this.ui.activeTool === 'WALL') {
          if (!this.ui.draftStart) {
            this.ui.draftStart = world;
          } else {
            this.commitHistory();
            const end = this.applyOrtho(this.ui.draftStart, world);
            this.project.room.walls.push({
              id: `W${this.project.room.walls.length + 1}`,
              label: 'Yeni Duvar',
              x1: this.ui.draftStart.x, y1: this.ui.draftStart.y,
              x2: end.x, y2: end.y,
              height: this.project.room.ceilingHeight, thickness: 150
            });
            this.ui.draftStart = end;
            this.recompute();
          }
        } else if (this.ui.activeTool === 'SELECT') {
          const hit = [...this.project.modules].reverse().find((m) => {
            const b = this.getModuleWorldAABB(m);
            return world.x >= b.x1 && world.x <= b.x2 && world.y >= b.y1 && world.y <= b.y2;
          });
          this.ui.selectedModuleId = hit ? hit.id : null;
          this.render2D();
        }
      });

      c.addEventListener('mousemove', (e) => {
        if (this.isPanning) {
          this.camera2d.panX += e.clientX - this.lastMouse.x;
          this.camera2d.panY += e.clientY - this.lastMouse.y;
          this.lastMouse = { x: e.clientX, y: e.clientY };
          this.render2D();
          return;
        }
        const rect = c.getBoundingClientRect();
        this.ui.cursorWorld = this.screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        this.render2D();
      });

      window.addEventListener('mouseup', () => {
        this.isPanning = false;
      });
    }

    applyOrtho(start, current) {
      if (!this.ui.ortho) return current;
      const dx = Math.abs(current.x - start.x);
      const dy = Math.abs(current.y - start.y);
      return dx >= dy ? { x: current.x, y: start.y } : { x: start.x, y: current.y };
    }

    bindKeyboardShortcuts() {
      window.addEventListener('keydown', (e) => {
        if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

        if (e.key === 'F8') {
          e.preventDefault();
          this.ui.ortho = !this.ui.ortho;
          this.render2D();
        } else if (e.key === 'F3') {
          e.preventDefault();
          this.ui.osnap = !this.ui.osnap;
          this.render2D();
        } else if (e.key === 'Escape') {
          this.ui.draftStart = null;
          this.ui.numericBuffer = '';
          this.ui.activeTool = 'SELECT';
          this.render2D();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          e.preventDefault();
          this.undo();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          e.preventDefault();
          this.redo();
        } else if (e.key.toLowerCase() === 'r' && this.ui.selectedModuleId) {
          this.commitHistory();
          const mod = this.project.modules.find((m) => m.id === this.ui.selectedModuleId);
          if (mod) mod.rotation = (mod.rotation + 90) % 360;
          this.recompute();
        } else if (e.key.toLowerCase() === 'o') {
          this.ui.doorsOpen = !this.ui.doorsOpen;
          this.recompute();
        } else if (e.key === 'Delete' && this.ui.selectedModuleId) {
          this.commitHistory();
          this.project.modules = this.project.modules.filter((m) => m.id !== this.ui.selectedModuleId);
          this.ui.selectedModuleId = null;
          this.recompute();
        } else if (/^[0-9.]$/.test(e.key) && this.ui.activeTool === 'WALL' && this.ui.draftStart) {
          this.ui.numericBuffer += e.key;
          this.render2D();
        } else if (e.key === 'Enter' && this.ui.activeTool === 'WALL' && this.ui.draftStart && this.ui.numericBuffer) {
          const exactLen = parseFloat(this.ui.numericBuffer);
          if (exactLen > 0) {
            const dir = this.applyOrtho(this.ui.draftStart, this.ui.cursorWorld);
            const angle = Math.atan2(dir.y - this.ui.draftStart.y, dir.x - this.ui.draftStart.x);
            const end = {
              x: round2(this.ui.draftStart.x + Math.cos(angle) * exactLen),
              y: round2(this.ui.draftStart.y + Math.sin(angle) * exactLen)
            };
            this.commitHistory();
            this.project.room.walls.push({
              id: `W${this.project.room.walls.length + 1}`,
              label: 'Ölçülü Duvar',
              x1: this.ui.draftStart.x, y1: this.ui.draftStart.y,
              x2: end.x, y2: end.y,
              height: this.project.room.ceilingHeight, thickness: 150
            });
            this.ui.draftStart = end;
            this.ui.numericBuffer = '';
            this.recompute();
          }
        }
      });
    }

    render2D() {
      if (!this.ctx2d || !this.canvas2d) return;
      const ctx = this.ctx2d;
      const { width, height } = this.canvas2d;
      ctx.clearRect(0, 0, width, height);

      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = 1;
      const stepPx = 100 * this.camera2d.zoom;
      if (stepPx >= 8) {
        for (let x = this.camera2d.panX % stepPx; x < width; x += stepPx) {
          ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, height); ctx.stroke();
        }
        for (let y = this.camera2d.panY % stepPx; y < height; y += stepPx) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(width, y); ctx.stroke();
        }
      }

      for (const w of this.project.room.walls) {
        const p1 = this.worldToScreen(w.x1, w.y1);
        const p2 = this.worldToScreen(w.x2, w.y2);
        ctx.strokeStyle = '#1f2937';
        ctx.lineWidth = Math.max(4, w.thickness * this.camera2d.zoom);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        const len = dist2D(w.x1, w.y1, w.x2, w.y2);
        ctx.fillStyle = '#111827';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(`${len} mm`, (p1.x + p2.x) / 2 - 22, (p1.y + p2.y) / 2 - 8);
      }

      for (const m of this.project.modules) {
        const b = this.getModuleWorldAABB(m);
        const tl = this.worldToScreen(b.x1, b.y1);
        const br = this.worldToScreen(b.x2, b.y2);
        const rw = br.x - tl.x;
        const rh = br.y - tl.y;

        ctx.save();
        if (m.category === 'UST') {
          ctx.setLineDash([5, 4]);
          ctx.fillStyle = 'rgba(14, 165, 233, 0.12)';
          ctx.strokeStyle = '#0284c7';
        } else if (m.category === 'BOY') {
          ctx.fillStyle = 'rgba(217, 119, 6, 0.16)';
          ctx.strokeStyle = '#b45309';
        } else {
          ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
          ctx.strokeStyle = '#047857';
        }

        if (m.id === this.ui.selectedModuleId) {
          ctx.strokeStyle = '#dc2626';
          ctx.lineWidth = 2.5;
        } else {
          ctx.lineWidth = 1.5;
        }

        ctx.fillRect(tl.x, tl.y, rw, rh);
        ctx.strokeRect(tl.x, tl.y, rw, rh);
        ctx.setLineDash([]);

        ctx.fillStyle = '#111827';
        ctx.font = '10px monospace';
        ctx.fillText(`${m.code} (${m.W})`, tl.x + 4, tl.y + 13);
        ctx.restore();
      }

      if (this.ui.snappedPoint) {
        const sp = this.worldToScreen(this.ui.snappedPoint.x, this.ui.snappedPoint.y);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 2;
        ctx.strokeRect(sp.x - 5, sp.y - 5, 10, 10);
      }

      ctx.fillStyle = 'rgba(17, 24, 39, 0.88)';
      ctx.fillRect(8, height - 28, width - 16, 22);
      ctx.fillStyle = '#f9fafb';
      ctx.font = '11px monospace';
      const hud = `X:${this.ui.cursorWorld.x}mm Y:${this.ui.cursorWorld.y}mm | F8 DİK:${this.ui.ortho ? 'AÇIK' : 'KAPALI'} | F3 YAKALA:${this.ui.osnap ? 'AÇIK' : 'KAPALI'} | KOMUT:${this.ui.numericBuffer || '-'}`;
      ctx.fillText(hud, 16, height - 13);
    }
  }

  global.BudekaAdekoStudio = BudekaAdekoStudio;
  global.BudekaStudio = new BudekaAdekoStudio();
})(window);
