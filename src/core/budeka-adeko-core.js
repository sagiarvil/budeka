/**
 * BUDEKA Pro — Adeko Seviyesi Parametrik CAD/CAM & İmalat Çekirdek Motoru
 * Sıfır bağımlılık | Tek Kaynak Gerçeklik (SSOT) | 2D/3D + Kesim Listesi + CNC G-Code + Metraj
 */
(function (global) {
  'use strict';

  class BudekaAdekoCore {
    constructor(initialState = null) {
      this.listeners = new Set();
      this.state = initialState || this.createDefaultProject();
    }

    createDefaultProject() {
      return {
        schemaVersion: 2,
        projectName: 'Çizim1',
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
          doorGap: 3,
          joineryRule: 'TOP_OVER_SIDE',
          autoNotchColumns: true
        },
        room: {
          type: 'L',
          walls: [],
          columns: [],
          openings: [],
          utilities: []
        },
        modules: [],
        materials: {
          carcass: { code: 'GVD-BEYAZ-18', name: '18mm Beyaz MDFLAM', unitPriceM2: 420 },
          front: { code: 'KPK-ANTRASIT-18', name: '18mm Mat Antrasit Lake/Akrilik', unitPriceM2: 1150 },
          back: { code: 'ARK-BEYAZ-08', name: '8mm Beyaz Arkalık MDF', unitPriceM2: 210 },
          countertop: { code: 'TZG-MERMER-38', name: '38mm Kompakt/Laminat Tezgah', unitPriceM: 1850 },
          edgeBand: { code: 'PVC-08-22', name: '0.8x22mm PVC Kenar Bandı', unitPriceM: 14 }
        }
      };
    }

    subscribe(fn) {
      this.listeners.add(fn);
      return () => this.listeners.delete(fn);
    }

    notify() {
      const snapshot = this.compileManufacturingData();
      this.listeners.forEach((fn) => fn(this.state, snapshot));
      return snapshot;
    }

    /**
     * Mevcut ADekoStore proje durumunu SSOT BudekaAdekoCore şemasına senkronize eder.
     */
    syncFromStoreProject(proj) {
      if (!proj) return this.state;
      const cs = proj.companySettings || {};
      const gs = proj.globalStyle || {};
      this.state.projectName = (proj.meta && proj.meta.name) || 'Çizim1';
      Object.assign(this.state.standards, {
        boardThickness: cs.boardThickMm || gs.boardThicknessMm || 18,
        plinthHeight: cs.plinthHeightMm != null ? cs.plinthHeightMm : (gs.plinthHeightMm || 100),
        countertopThickness: cs.countertopThickMm || gs.countertopThicknessMm || 40,
        backsplashHeight: cs.backsplashGapMm || 560,
        baseDepth: cs.baseDepthMm || 580,
        wallDepth: cs.upperDepthMm || 330,
        baseBodyHeight: cs.baseHeightMm || 720,
        wallBodyHeight: cs.upperHeightMm || 720,
        joineryRule: cs.joineryRule || this.state.standards.joineryRule || 'TOP_OVER_SIDE',
        autoNotchColumns: cs.notchMode !== 'off'
      });
      this.state.room.walls = (proj.walls || []).map((w) => ({
        id: w.id,
        x1: w.x1,
        y1: w.y1,
        x2: w.x2,
        y2: w.y2,
        height: w.height || 2700,
        thickness: w.thickness || 150
      }));
      this.state.room.columns = (proj.columns || []).map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        w: c.w,
        d: c.d,
        h: c.h || 2700
      }));
      this.state.modules = (proj.modules || [])
        .filter((m) => !m.isDecor)
        .map((m) => ({
          id: m.id,
          code: m.code,
          name: m.name,
          category: m.category === 'wall' ? 'UST' : (m.category === 'tall' ? 'BOY' : 'ALT'),
          x: m.x - (m.w || 600) / 2,
          y: m.y,
          z: m.z || 0,
          W: m.w || 600,
          D: m.d || 580,
          H: m.h || 720,
          rotation: m.rotDeg || 0,
          doors: m.doorCount || 0,
          drawers: m.drawerCount || 0,
          shelves: m.shelfCount || 0,
          verticalDividers: m.dividerCount || 0,
          hinge: m.hingeSide || 'L',
          doorOpenAngle: m.openAngle || 0,
          glassDoor: Boolean(m.glassDoor),
          slidingDoor: Boolean(m.slidingDoor),
          isAppliance: Boolean(m.isStandaloneAppliance),
          lockToStandards: true
        }));
      return this.state;
    }

    updateStandards(patch) {
      Object.assign(this.state.standards, patch);
      const s = this.state.standards;

      this.state.modules.forEach((m) => {
        if (m.lockToStandards !== false) {
          if (m.category === 'ALT') {
            m.D = s.baseDepth;
            m.H = s.baseBodyHeight;
            m.Z = s.plinthHeight;
          } else if (m.category === 'UST') {
            m.D = s.wallDepth;
            m.H = s.wallBodyHeight;
            m.Z = s.plinthHeight + s.baseBodyHeight + s.countertopThickness + s.backsplashHeight;
          }
        }
      });

      return this.notify();
    }

    buildRoomWizard({ type = 'L', mainW = 3600, sideD = 2400, ceilingH = 2700, autoLayout = true }) {
      const t = 150;
      const walls = [];

      if (type === 'I') {
        walls.push({ id: 'W1', x1: 0, y1: 0, x2: mainW, y2: 0, height: ceilingH, thickness: t });
      } else {
        walls.push(
          { id: 'W1', x1: 0, y1: 0, x2: mainW, y2: 0, height: ceilingH, thickness: t },
          { id: 'W2', x1: mainW, y1: 0, x2: mainW, y2: sideD, height: ceilingH, thickness: t },
          { id: 'W3', x1: mainW, y1: sideD, x2: 0, y2: sideD, height: ceilingH, thickness: t },
          { id: 'W4', x1: 0, y1: sideD, x2: 0, y2: 0, height: ceilingH, thickness: t }
        );
      }

      this.state.room = { type, walls, columns: [], openings: [], utilities: [] };
      this.state.modules = [];

      if (autoLayout) {
        this.runMagicKitchenLayout();
      }
      return this.notify();
    }

    runMagicKitchenLayout() {
      const s = this.state.standards;
      const w1 = this.state.room.walls.find((w) => w.id === 'W1');
      const w2 = this.state.room.walls.find((w) => w.id === 'W2');
      if (!w1) return;

      const mainLen = Math.hypot(w1.x2 - w1.x1, w1.y2 - w1.y1);
      let cursorX = 0;

      if (mainLen >= 2400) {
        this.addModuleInternal({
          code: 'BOY-60',
          name: 'Boy Kiler / Fırın Dolabı',
          category: 'BOY',
          x: cursorX,
          y: 0,
          z: s.plinthHeight,
          W: 600,
          D: s.baseDepth,
          H: s.baseBodyHeight + s.backsplashHeight + s.wallBodyHeight + s.countertopThickness,
          rotation: 0,
          doors: 2,
          drawers: 0,
          shelves: 4,
          hinge: 'L'
        });
        cursorX += 600;
      }

      const cornerReserve = w2 ? 650 : 0;
      const usableMain = mainLen - cursorX - cornerReserve;

      const sequence = [
        { code: 'ALT-EVY80', name: 'Evye Alt Dolabı', W: 800, doors: 2, drawers: 0, shelves: 0, isSink: true },
        { code: 'ALT-BUL60', name: 'Bulaşık Makinesi Boşluğu', W: 600, doors: 1, drawers: 0, shelves: 0, isAppliance: true },
        { code: 'ALT-CEK60', name: '3 Çekmeceli Alt Dolap', W: 600, doors: 0, drawers: 3, shelves: 0 },
        { code: 'ALT-ANK60', name: 'Ankastre Ocak Altı', W: 600, doors: 1, drawers: 1, shelves: 1 }
      ];

      for (const item of sequence) {
        if (usableMain - (cursorX - (mainLen - usableMain - cornerReserve)) >= item.W) {
          this.addModuleInternal({
            ...item,
            category: 'ALT',
            x: cursorX,
            y: 0,
            z: s.plinthHeight,
            D: s.baseDepth,
            H: s.baseBodyHeight,
            rotation: 0,
            hinge: 'L'
          });

          const isHood = item.code === 'ALT-ANK60';
          this.addModuleInternal({
            code: isHood ? 'UST-DAV60' : item.code.replace('ALT', 'UST'),
            name: isHood ? 'Davlumbaz Üst Modül' : `${item.W} Üst Dolap`,
            category: 'UST',
            x: cursorX,
            y: 0,
            z: s.plinthHeight + s.baseBodyHeight + s.countertopThickness + s.backsplashHeight,
            W: item.W,
            D: s.wallDepth,
            H: isHood ? Math.max(400, s.wallBodyHeight - 200) : s.wallBodyHeight,
            rotation: 0,
            doors: item.W >= 800 ? 2 : 1,
            drawers: 0,
            shelves: isHood ? 1 : 2,
            hinge: 'L'
          });

          cursorX += item.W;
        }
      }

      if (w2) {
        this.addModuleInternal({
          code: 'ALT-KOSE105',
          name: 'Kör Köşe Alt Dolap',
          category: 'ALT',
          x: mainLen - 1050,
          y: 0,
          z: s.plinthHeight,
          W: 1050,
          D: s.baseDepth,
          H: s.baseBodyHeight,
          rotation: 0,
          doors: 1,
          drawers: 0,
          shelves: 1,
          hinge: 'R'
        });
      }
    }

    addColumn({ x, y, w = 300, d = 300, h = 2700 }) {
      this.state.room.columns.push({
        id: `KOL-${Date.now().toString(36).toUpperCase()}`,
        x, y, w, d, h
      });
      return this.notify();
    }

    addModule(spec) {
      this.addModuleInternal(spec);
      return this.notify();
    }

    addModuleInternal(spec) {
      const s = this.state.standards;
      const id = spec.id || `MOD-${(this.state.modules.length + 1).toString().padStart(2, '0')}`;
      this.state.modules.push({
        id,
        code: spec.code || 'OZEL-01',
        name: spec.name || 'Parametrik Modül',
        category: spec.category || 'ALT',
        x: spec.x ?? 0,
        y: spec.y ?? 0,
        z: spec.z ?? (spec.category === 'UST' ? s.plinthHeight + s.baseBodyHeight + s.countertopThickness + s.backsplashHeight : s.plinthHeight),
        W: spec.W ?? 600,
        D: spec.D ?? (spec.category === 'UST' ? s.wallDepth : s.baseDepth),
        H: spec.H ?? (spec.category === 'UST' ? s.wallBodyHeight : s.baseBodyHeight),
        rotation: spec.rotation ?? 0,
        doors: spec.doors ?? 1,
        drawers: spec.drawers ?? 0,
        shelves: spec.shelves ?? 1,
        verticalDividers: spec.verticalDividers ?? 0,
        hinge: spec.hinge || 'L',
        doorOpenAngle: 0,
        glassDoor: Boolean(spec.glassDoor),
        slidingDoor: Boolean(spec.slidingDoor),
        isAppliance: Boolean(spec.isAppliance),
        lockToStandards: spec.lockToStandards !== false
      });
    }

    updateModule(id, patch) {
      const mod = this.state.modules.find((m) => m.id === id);
      if (!mod) return this.notify();
      Object.assign(mod, patch);
      return this.notify();
    }

    computeColumnNotch(mod) {
      if (!this.state.standards.autoNotchColumns || !this.state.room.columns.length) {
        return null;
      }
      const mBox = { x1: mod.x, y1: mod.y, x2: mod.x + mod.W, y2: mod.y + mod.D };
      for (const col of this.state.room.columns) {
        const cBox = { x1: col.x, y1: col.y, x2: col.x + col.w, y2: col.y + col.d };
        const ix1 = Math.max(mBox.x1, cBox.x1);
        const iy1 = Math.max(mBox.y1, cBox.y1);
        const ix2 = Math.min(mBox.x2, cBox.x2);
        const iy2 = Math.min(mBox.y2, cBox.y2);

        if (ix2 > ix1 && iy2 > iy1) {
          return {
            columnId: col.id,
            notchW: Math.round(ix2 - ix1),
            notchD: Math.round(iy2 - iy1),
            corner: ix1 === mBox.x1 ? 'BACK_LEFT' : 'BACK_RIGHT'
          };
        }
      }
      return null;
    }

    compileManufacturingData() {
      const s = this.state.standards;
      const t = s.boardThickness;
      const gap = s.doorGap;
      const cutList = [];
      const warnings = [];

      for (const mod of this.state.modules) {
        if (mod.W < t * 2 + 20 || mod.D < 80 || mod.H < t * 2 + 20) {
          warnings.push(`${mod.id} (${mod.name}): Geçersiz minimum ölçü (${mod.W}x${mod.D}x${mod.H}mm).`);
          continue;
        }

        const notch = this.computeColumnNotch(mod);
        const topOverSide = s.joineryRule === 'TOP_OVER_SIDE';

        const sideH = topOverSide ? mod.H - t * 2 : mod.H;
        const sideD = notch ? mod.D - notch.notchD : mod.D;
        cutList.push({
          moduleId: mod.id,
          moduleCode: mod.code,
          partName: 'Sol Yan Tabla',
          material: 'carcass',
          length: sideH,
          width: mod.D,
          thickness: t,
          qty: 1,
          edgeBanding: { front: true, back: false, top: !topOverSide, bottom: !topOverSide },
          cncOps: this.generateSideCncOps(sideH, mod.D, mod.shelves, t)
        });
        cutList.push({
          moduleId: mod.id,
          moduleCode: mod.code,
          partName: 'Sağ Yan Tabla',
          material: 'carcass',
          length: sideH,
          width: sideD,
          thickness: t,
          qty: 1,
          edgeBanding: { front: true, back: false, top: !topOverSide, bottom: !topOverSide },
          cncOps: this.generateSideCncOps(sideH, sideD, mod.shelves, t)
        });

        const horizW = topOverSide ? mod.W : mod.W - t * 2;
        const notchOps = notch
          ? [{ type: 'L_NOTCH', corner: notch.corner, w: notch.notchW, d: notch.notchD }]
          : [];

        cutList.push({
          moduleId: mod.id,
          moduleCode: mod.code,
          partName: 'Alt Tabla',
          material: 'carcass',
          length: horizW,
          width: mod.D,
          thickness: t,
          qty: 1,
          edgeBanding: { front: true, back: false, top: topOverSide, bottom: topOverSide },
          cncOps: [...notchOps, { type: 'BACK_GROOVE', inset: s.backInset, depth: s.backGrooveDepth, width: s.backThickness + 0.5 }]
        });

        cutList.push({
          moduleId: mod.id,
          moduleCode: mod.code,
          partName: mod.category === 'ALT' ? 'Üst Kayıt Kuşak (2x100mm)' : 'Üst Tabla',
          material: 'carcass',
          length: horizW,
          width: mod.category === 'ALT' ? 100 : mod.D,
          thickness: t,
          qty: mod.category === 'ALT' ? 2 : 1,
          edgeBanding: { front: true, back: mod.category === 'ALT', top: topOverSide, bottom: topOverSide },
          cncOps: mod.category === 'ALT' ? [] : notchOps
        });

        const backW = mod.W - t * 2 + s.backGrooveDepth * 2 - 2;
        const backH = mod.H - t * 2 + s.backGrooveDepth * 2 - 2;
        cutList.push({
          moduleId: mod.id,
          moduleCode: mod.code,
          partName: 'Arkalık',
          material: 'back',
          length: backH,
          width: backW,
          thickness: s.backThickness,
          qty: 1,
          edgeBanding: { front: false, back: false, top: false, bottom: false },
          cncOps: []
        });

        if (mod.shelves > 0) {
          const innerW = mod.W - t * 2 - 2;
          const shelfD = mod.D - s.backInset - s.backThickness - 15;
          cutList.push({
            moduleId: mod.id,
            moduleCode: mod.code,
            partName: 'Seyyar Raf',
            material: 'carcass',
            length: innerW,
            width: shelfD,
            thickness: t,
            qty: mod.shelves,
            edgeBanding: { front: true, back: false, top: false, bottom: false },
            cncOps: []
          });
        }

        if (mod.doors > 0 && !mod.isAppliance) {
          const doorH = mod.H - gap * 2 - (mod.drawers > 0 ? 145 : 0);
          const doorW = Math.round((mod.W - gap * (mod.doors + 1)) / mod.doors);
          cutList.push({
            moduleId: mod.id,
            moduleCode: mod.code,
            partName: mod.glassDoor ? 'Cam Çerçeve Kapak' : 'Modül Kapağı',
            material: 'front',
            length: doorH,
            width: doorW,
            thickness: t,
            qty: mod.doors,
            edgeBanding: { front: true, back: true, top: true, bottom: true },
            cncOps: [
              { type: 'HINGE_CUP_35MM', x: 22.5, y: 100, depth: 12.5 },
              { type: 'HINGE_CUP_35MM', x: 22.5, y: doorH - 100, depth: 12.5 }
            ]
          });
        }

        if (mod.drawers > 0) {
          const eachFrontH = Math.round((mod.H - gap * (mod.drawers + 1)) / mod.drawers);
          const frontW = mod.W - gap * 2;
          cutList.push({
            moduleId: mod.id,
            moduleCode: mod.code,
            partName: 'Çekmece Klapa (Ön Yüz)',
            material: 'front',
            length: eachFrontH,
            width: frontW,
            thickness: t,
            qty: mod.drawers,
            edgeBanding: { front: true, back: true, top: true, bottom: true },
            cncOps: []
          });
        }
      }

      const summary = this.computeCostAndSheetEstimate(cutList);
      const gcode = this.generateSampleGCode(cutList);

      return { cutList, warnings, summary, gcode };
    }

    generateSideCncOps(sideH, sideD, shelves, t) {
      const s = this.state.standards;
      const ops = [
        { type: 'BACK_GROOVE', inset: s.backInset, depth: s.backGrooveDepth, width: s.backThickness + 0.5 },
        { type: 'MINIFIX_15MM', x: 37, y: t / 2, depth: 13.5 },
        { type: 'MINIFIX_15MM', x: sideD - 37, y: t / 2, depth: 13.5 },
        { type: 'MINIFIX_15MM', x: 37, y: sideH - t / 2, depth: 13.5 },
        { type: 'MINIFIX_15MM', x: sideD - 37, y: sideH - t / 2, depth: 13.5 }
      ];
      if (shelves > 0) {
        const midY = Math.round(sideH / 2);
        [-64, -32, 0, 32, 64].forEach((dy) => {
          ops.push({ type: 'SHELF_PIN_5MM', x: 37, y: midY + dy, depth: 12 });
          ops.push({ type: 'SHELF_PIN_5MM', x: sideD - 50, y: midY + dy, depth: 12 });
        });
      }
      return ops;
    }

    computeCostAndSheetEstimate(cutList) {
      const mats = this.state.materials;
      let carcassM2 = 0;
      let frontM2 = 0;
      let backM2 = 0;
      let edgeBandM = 0;

      for (const p of cutList) {
        const area = ((p.length * p.width) / 1000000) * p.qty;
        if (p.material === 'carcass') carcassM2 += area;
        else if (p.material === 'front') frontM2 += area;
        else if (p.material === 'back') backM2 += area;

        const eb = p.edgeBanding;
        const perim =
          ((eb.front ? p.length : 0) +
            (eb.back ? p.length : 0) +
            (eb.top ? p.width : 0) +
            (eb.bottom ? p.width : 0)) / 1000;
        edgeBandM += perim * p.qty;
      }

      const sheetArea = 5.88;
      const carcassSheets = Math.ceil((carcassM2 * 1.18) / sheetArea);
      const frontSheets = Math.ceil((frontM2 * 1.15) / sheetArea);
      const backSheets = Math.ceil((backM2 * 1.12) / sheetArea);

      const materialCost =
        carcassSheets * sheetArea * mats.carcass.unitPriceM2 +
        frontSheets * sheetArea * mats.front.unitPriceM2 +
        backSheets * sheetArea * mats.back.unitPriceM2 +
        edgeBandM * mats.edgeBand.unitPriceM;

      return {
        totalParts: cutList.reduce((acc, p) => acc + p.qty, 0),
        carcassM2: +carcassM2.toFixed(2),
        frontM2: +frontM2.toFixed(2),
        backM2: +backM2.toFixed(2),
        edgeBandM: +edgeBandM.toFixed(1),
        sheets: { carcassSheets, frontSheets, backSheets },
        estimatedCostTRY: Math.round(materialCost)
      };
    }

    generateSampleGCode(cutList) {
      const lines = [
        '%',
        `O1001 (${String(this.state.projectName || 'CIZIM1').toUpperCase()} - BUDEKA CAM)`,
        'G21 G90 G17',
        'M06 T1 (5MM MATKAP / FREZE)'
      ];
      cutList.slice(0, 12).forEach((part, idx) => {
        lines.push(`(PARCA ${idx + 1}: ${part.moduleId} ${part.partName} ${part.length}x${part.width}x${part.thickness})`);
        part.cncOps.forEach((op) => {
          if (op.x !== undefined && op.y !== undefined) {
            lines.push(`G00 X${op.x.toFixed(1)} Y${op.y.toFixed(1)} Z5.0`);
            lines.push(`G01 Z-${op.depth.toFixed(1)} F1200`);
            lines.push('G00 Z5.0');
          }
        });
      });
      lines.push('M30', '%');
      return lines.join('\n');
    }
  }

  global.BudekaAdekoCore = BudekaAdekoCore;
  global.BudekaCore = new BudekaAdekoCore();
})(window);
