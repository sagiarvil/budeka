/**
 * ADeko Studio — Üretim Kesim Listesi, PVC Kenar Bandı, 2D Plaka Optimizasyonu, DXF & Maliyet Motoru
 */
(function (global) {
  'use strict';

  const BOARD_T = 18;
  const BACK_T = 8;

  function generateCutlist(project) {
    const style = project.globalStyle || {};
    const M = global.ADekoMaterials;
    const bodyMat = M.byId(M.BODY_MATERIALS, style.bodyMaterialId);
    const doorColor = M.byId(M.DOOR_COLORS, style.doorColorId);
    const doorStyle = M.byId(M.DOOR_STYLES, style.doorStyleId);
    const parts = [];

    function pushPart(mod, partName, group, matName, thickness, lengthMm, widthMm, qty, edges, grainLock, note) {
      if(![lengthMm,widthMm,thickness].every(Number.isFinite)||lengthMm<=0||widthMm<=0||thickness<=0||!Number.isInteger(qty)||qty<=0)throw new RangeError((mod.name||mod.code)+': '+partName+' parça ölçüsü geçersiz');
      const L = Math.round(lengthMm*10)/10;
      const W = Math.round(widthMm*10)/10;
      if(L<=0||W<=0)throw new RangeError('Parça çözünürlük sınırının altında');
      // Kenar bandı: edges = [Ust, Alt, Sol, Sag] ('0.8', '2', '-')
      let edgeM = 0;
      if (edges[0] !== '-') edgeM += (L / 1000) * qty;
      if (edges[1] !== '-') edgeM += (L / 1000) * qty;
      if (edges[2] !== '-') edgeM += (W / 1000) * qty;
      if (edges[3] !== '-') edgeM += (W / 1000) * qty;
      parts.push({
        moduleId:mod.id,
        moduleCode: mod.code || 'MOD',
        moduleName: mod.name,
        partName,
        group, // 'body' | 'door' | 'back'
        material: matName,
        thickness,
        lengthMm: L,
        widthMm: W,
        qty,
        areaM2: (L * W * qty) / 1000000,
        edges,
        edgeLabel: `Ü:${edges[0]} A:${edges[1]} S:${edges[2]} D:${edges[3]}`,
        edgeMeters: Math.round(edgeM * 100) / 100,
        grainLock: !!grainLock,
        note: note || ''
      });
    }

    for (const mod of project.modules || []) {
      if (mod.isStandaloneAppliance || mod.isDecor) continue;
      if(mod.slopeCut)throw Error((mod.name||mod.code)+': eğimli panel için otomatik dikdörtgen kesim listesi güvenli değil. Teknik teslim > Eğimli panel geometrisi raporunu kullanın.');
      if(mod.panelConfig){
        const F=global.BudekaFurniture;if(!F||!F.supports(mod))throw Error((mod.name||mod.code)+': özel panel geometrisi desteklenmiyor');
        for(const p of F.panels(mod,style,M)){
          const edgeMeters=p.edges.reduce((sum,e,i)=>sum+(e==='-'?0:(i<2?p.lengthMm:p.widthMm)/1000),0);
          parts.push({moduleId:mod.id,moduleCode:mod.code,moduleName:mod.name,partName:p.name,group:p.group,material:p.material,thickness:p.thickness,lengthMm:p.lengthMm,widthMm:p.widthMm,qty:1,areaM2:p.lengthMm*p.widthMm/1e6,edges:p.edges,edgeLabel:p.edges.join('/'),edgeMeters,grainLock:p.grainLock,note:'Ortak panel geometrisi; CNC delikleri doğrulanmadı',customPanel:true,unitMaterialPrice:p.unitMaterialPrice});
        }continue;
      }
      const bodyD = mod.d - BOARD_T;
      const innerW = mod.w - BOARD_T * 2;
      if(![mod.w,mod.d,mod.h].every(Number.isFinite)||bodyD<=0||innerW<=0||mod.h<=BOARD_T*2)throw new RangeError((mod.name||mod.code)+': gövde ölçüleri geçersiz');
      const notches = mod.notches || [];
      const noteParts = [];
      if (notches.length) {
        noteParts.push(notches.map((n) => `Kolon Kertme (${n.colLabel}: ${n.widthMm}×${n.depthMm})`).join('; '));
      }
      if (mod.slopeCut) {
        noteParts.push(`Çatı Eğim Kesimi (${mod.slopeCut.leftMaxH}/${mod.slopeCut.rightMaxH} mm)`);
      }
      const notchNote = noteParts.join(' · ');

      if (mod.appliance !== 'fridge_cabinet') {
        if (mod.carcassConfig && global.BudekaProSuite) {
          const cg = global.BudekaProSuite.computeCarcassGeometry(mod, project.companySettings);
          const T = cg.T;
          const bLabel = cg.grooveSpec ? (notchNote ? notchNote + ' · ' + cg.grooveSpec.label : cg.grooveSpec.label) : notchNote;
          const attachCarcassMeta = (pt) => {
            pt.carcassBackType = cg.cfg.backType;
            pt.backInsetMm = cg.cfg.backInsetMm;
            pt.backGrooveMm = cg.cfg.backGrooveMm;
            pt.backThickMm = cg.BT;
            pt.cncVars = Object.assign({}, cg.cfg.cncVars);
          };
          pushPart(mod, 'Yan Dikme', 'body', bodyMat.name, T, cg.sideH, cg.bodyD, 2, ['0.8', '0.8', '0.8', '-'], bodyMat.grain, bLabel);
          attachCarcassMeta(parts[parts.length - 1]);
          if ((mod.dividerCount || 0) > 0) {
            pushPart(mod, 'Dikey Ara Bölme', 'body', bodyMat.name, T, cg.innerH, cg.dividerDepth, mod.dividerCount, ['0.8', '-', '-', '-'], bodyMat.grain, '');
            attachCarcassMeta(parts[parts.length - 1]);
          }
          pushPart(mod, 'Alt Tabla', 'body', bodyMat.name, T, cg.bottomW, cg.bodyD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, bLabel);
          attachCarcassMeta(parts[parts.length - 1]);
          if (mod.topRailOnly) {
            pushPart(mod, 'Üst Kayıt (Ön/Arka)', 'body', bodyMat.name, T, cg.topW, 100, 2, ['0.8', '0.8', '-', '-'], false, '');
            attachCarcassMeta(parts[parts.length - 1]);
          } else {
            pushPart(mod, 'Üst Tabla', 'body', bodyMat.name, T, cg.topW, cg.bodyD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, bLabel);
            attachCarcassMeta(parts[parts.length - 1]);
          }
          if (cg.cfg.backType !== 'yok' && cg.backW > 0 && cg.backH > 0) {
            pushPart(mod, `Arkalık (${cg.BT}mm · ${cg.cfg.backType.toUpperCase()})`, 'back', `Beyaz MDF Arkalık (${cg.BT}mm)`, cg.BT, cg.backH, cg.backW, 1, ['-', '-', '-', '-'], false, bLabel);
          }
          if ((mod.shelfCount || 0) > 0) {
            pushPart(mod, 'Hareketli İç Raf', 'body', bodyMat.name, T, cg.innerW - 2, cg.shelfDepth, mod.shelfCount, ['0.8', '-', '-', '-'], bodyMat.grain, '');
          }
        } else {
          const topOverSide = (project.companySettings && project.companySettings.joineryRule) === 'TOP_OVER_SIDE';
          const sideH = topOverSide ? mod.h - BOARD_T * 2 : mod.h;
          const horizW = topOverSide ? mod.w : innerW;
          // Yan dikmeler
          pushPart(mod, 'Yan Dikme', 'body', bodyMat.name, BOARD_T, sideH, bodyD, 2, ['0.8', '0.8', '0.8', '-'], bodyMat.grain, notchNote);
          // Dikey ara bölmeler (gardırop/özel modül)
          if ((mod.dividerCount || 0) > 0) {
            pushPart(mod, 'Dikey Ara Bölme', 'body', bodyMat.name, BOARD_T, mod.h - BOARD_T * 2, bodyD - 20, mod.dividerCount, ['0.8', '-', '-', '-'], bodyMat.grain, '');
          }
          // Alt tabla
          pushPart(mod, 'Alt Tabla', 'body', bodyMat.name, BOARD_T, horizW, bodyD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, notchNote);
          // Üst tabla / kayıtlar
          if (mod.topRailOnly) {
            pushPart(mod, 'Üst Kayıt (Ön/Arka)', 'body', bodyMat.name, BOARD_T, horizW, 100, 2, ['0.8', '0.8', '-', '-'], false, '');
          } else {
            pushPart(mod, 'Üst Tabla', 'body', bodyMat.name, BOARD_T, horizW, bodyD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, notchNote);
          }
          // Arkalık 8mm
          if (mod.hasBack !== false) {
            pushPart(mod, 'Arkalık (8mm)', 'back', 'Beyaz MDF Arkalık (8mm)', BACK_T, mod.h - 14, mod.w - 14, 1, ['-', '-', '-', '-'], false, notchNote);
          }
          // İç Raflar
          if ((mod.shelfCount || 0) > 0) {
            pushPart(mod, 'Hareketli İç Raf', 'body', bodyMat.name, BOARD_T, innerW - 2, bodyD - 30, mod.shelfCount, ['0.8', '-', '-', '-'], bodyMat.grain, '');
          }
        }
      } else {
        // Buzdolabı kabini
        pushPart(mod, 'Buzdolabı Yan Dikme', 'body', bodyMat.name, BOARD_T, mod.h, mod.d, 2, ['0.8', '0.8', '0.8', '-'], bodyMat.grain, '');
        pushPart(mod, 'Üst Dolap Alt/Üst Tabla', 'body', bodyMat.name, BOARD_T, innerW, mod.d - BOARD_T, 2, ['0.8', '-', '-', '-'], bodyMat.grain, '');
      }

      // Kapaklar
      if ((mod.doorCount || 0) > 0 && !mod.openShelf) {
        const doorLabel = `${doorColor.name} (${doorStyle.name.split(' ')[0]})`;
        let doorH = mod.h - 4;
        if (mod.appliance === 'fridge_cabinet') doorH = mod.h - 1740;
        if (mod.appliance === 'tall_oven_mw') doorH = mod.h - 1780;
        if (mod.liftDoor) {
          pushPart(mod, 'Kalkar Çift Kapak', 'door', doorLabel, BOARD_T, doorH / 2 - 3, mod.w - 4, 2, ['2', '2', '2', '2'], doorColor.grain, 'Aventos HF');
        } else if (mod.sliding) {
          const dw = mod.w / mod.doorCount + 22;
          pushPart(mod, 'Sürgü Kapak Kanadı', 'door', doorLabel, BOARD_T, mod.h - 35, dw, mod.doorCount, ['2', '2', '2', '2'], doorColor.grain, 'Alüminyum Ray');
        } else {
          const dw = (mod.w - 3 * (mod.doorCount + 1)) / mod.doorCount;
          pushPart(mod, 'Dolap Kapağı', 'door', doorLabel, BOARD_T, doorH, dw, mod.doorCount, ['2', '2', '2', '2'], doorColor.grain, '');
        }
      }

      // Çekmeceler
      if ((mod.drawerCount || 0) > 0 && mod.doorCount === 0) {
        const doorLabel = `${doorColor.name} (${doorStyle.name.split(' ')[0]})`;
        const dc = mod.drawerCount;
        const dh = (mod.h - 4 * (dc + 1)) / dc;
        pushPart(mod, 'Çekmece Klapa (Ön)', 'door', doorLabel, BOARD_T, dh, mod.w - 4, dc, ['2', '2', '2', '2'], doorColor.grain, '');
        pushPart(mod, 'Çekmece Yanları', 'body', bodyMat.name, BOARD_T, bodyD - 60, Math.min(180, dh - 35), dc * 2, ['0.8', '-', '-', '-'], false, '');
        pushPart(mod, 'Çekmece Tabanı (8mm)', 'back', 'Beyaz MDF Arkalık (8mm)', BACK_T, innerW - 70, bodyD - 80, dc, ['-', '-', '-', '-'], false, '');
      }
    }

    // adekoCAM Parça Arayüzü (Serbest Parçalar) & Kapak Arayüzü (Özel Kapak Siparişleri)
    for (const cp of project.camCustomParts || []) {
      const edges = Array.isArray(cp.edges) && cp.edges.length === 4 ? cp.edges : ['-', '-', '-', '-'];
      pushPart(
        { id: cp.id || 'cam_part', code: cp.moduleCode || 'PARÇA', name: cp.partName || 'Serbest Parça' },
        cp.partName || 'Serbest Parça',
        cp.group || 'body',
        cp.material || bodyMat.name,
        Number(cp.thickness) || BOARD_T,
        Number(cp.lengthMm) || 600,
        Number(cp.widthMm) || 400,
        Math.max(1, parseInt(cp.qty, 10) || 1),
        edges,
        !!cp.grainLock,
        'adekoCAM Parça Arayüzü'
      );
    }
    for (const cd of project.camDoorOrders || []) {
      pushPart(
        { id: cd.id || 'cam_door', code: cd.modelId || 'KAPAK', name: cd.modelName || 'CNC Kapak' },
        `CNC Kapak (${cd.modelName || cd.modelId || 'KLASİK1'})`,
        'door',
        cd.material || `${doorColor.name} (CNC)`,
        Number(cd.thickness) || BOARD_T,
        Number(cd.heightMm) || 716,
        Number(cd.widthMm) || 396,
        Math.max(1, parseInt(cd.qty, 10) || 1),
        ['2', '2', '2', '2'],
        !!cd.grainLock,
        'adekoCAM Kapak Arayüzü'
      );
    }

    return parts;
  }

  function generateHardwareList(project) {
    const H = {
      hinges: 0,
      tandemRunners: 0,
      aventosLifts: 0,
      handles: 0,
      plinthLegs: 0,
      minifix: 0,
      wallBrackets: 0,
      cornerMechanisms: 0,
      appliances: []
    };

    for (const mod of project.modules || []) {
      if (mod.isDecor) continue;
      if (mod.isStandaloneAppliance) {
        H.appliances.push({ code: mod.code, name: mod.name, type: mod.appliance });
        continue;
      }
      if (mod.liftDoor) {
        H.aventosLifts += 1;
        H.handles += 1;
      } else if (mod.sliding) {
        H.handles += mod.doorCount || 2;
      } else if ((mod.doorCount || 0) > 0) {
        const perDoor = mod.h > 1300 ? 4 : (mod.h > 850 ? 3 : 2);
        H.hinges += mod.doorCount * perDoor;
        H.handles += mod.doorCount;
      }
      if ((mod.drawerCount || 0) > 0) {
        H.tandemRunners += mod.drawerCount;
        if (mod.doorCount === 0) H.handles += mod.drawerCount;
      }
      const hasLegs = mod.carcassConfig ? !!mod.carcassConfig.hasLegs : !!mod.hasPlinth;
      if (hasLegs) {
        H.plinthLegs += mod.w > 900 ? 6 : 4;
      }
      if (mod.category === 'wall') {
        H.wallBrackets += 2;
      }
      if (mod.blindCorner || mod.corner === 'L') {
        H.cornerMechanisms += 1;
      }
      if (mod.carcassConfig && global.BudekaProSuite) {
        const cg = global.BudekaProSuite.computeCarcassGeometry(mod, project.companySettings);
        H.minifix += cg.connectorsPerJoint * 4 + (mod.shelfCount || 0) * 4;
      } else {
        H.minifix += 8 + (mod.shelfCount || 0) * 4;
      }

      if (mod.appliance && !['bath_sink'].includes(mod.appliance)) {
        const labels = {
          sink: 'Paslanmaz Evye + Spiral Batarya',
          oven_hob: 'Ankastre Fırın + 4 Gözlü Ocak Seti',
          dishwasher: 'Tam Ankastre Bulaşık Makinesi',
          built_hood: 'Gömme Aspiratör / Davlumbaz',
          tall_oven_mw: 'Ankastre Fırın + Mikrodalga Fırın',
          fridge_cabinet: 'Ankastre / Solo Buzdolabı'
        };
        H.appliances.push({ code: mod.code, name: labels[mod.appliance] || mod.appliance, type: mod.appliance });
      }
    }
    return H;
  }

  /**
   * 2D Guillotine / Shelf Plaka Yerleşim Optimizasyonu (2100 x 2800 mm)
   */
  function optimizePlates(parts, plateW, plateH, kerfMm) {
    const PW = plateW || 2100;
    const PH = plateH || 2800;
    const kerf = kerfMm != null ? kerfMm : 4;

    // Parçaları malzeme adına göre grupla (yalnızca 18mm gövde ve kapaklar + 8mm arkalık)
    if(![PW,PH,kerf].every(Number.isFinite)||PW<=0||PH<=0||kerf<0)throw new RangeError('Geçersiz plaka ölçüsü');
    const groups = new Map();
    for (const p of parts) {
      const w=p.widthMm,h=p.lengthMm;
      if(![w,h,p.thickness].every(Number.isFinite)||w<=0||h<=0||p.thickness<=0||!Number.isInteger(p.qty)||p.qty<=0||p.qty>10000)throw new RangeError('Geçersiz parça: '+p.partName);
      if(!(w<=PW&&h<=PH)&&!(!p.grainLock&&h<=PW&&w<=PH))throw new RangeError(p.moduleCode+' '+p.partName+' '+w+'×'+h+' mm plakaya sığmıyor; ölçü değiştirilmedi.');
      const groupKey=p.material+' — '+p.thickness+' mm';
      if (!groups.has(groupKey)) groups.set(groupKey, []);
      for (let q = 0; q < p.qty; q++) {
        groups.get(groupKey).push({
          w: p.widthMm,
          h: p.lengthMm,
          code: p.moduleCode,
          label: `${p.moduleCode} ${p.partName}`,
          grainLock: p.grainLock, material:p.material, thickness:p.thickness, group:p.group
        });
      }
    }

    const plates = [];
    for (const [materialKey, rawItems] of groups.entries()) {
      const materialName=rawItems[0].material, thickness=rawItems[0].thickness;
      const items = [...rawItems].sort((a, b) => Math.max(b.h, b.w) - Math.max(a.h, a.w));
      const matPlates = [];

      if (typeof global.MaxRectsPacker === 'function') {
        const lockedItems = items.filter((it) => it.grainLock);
        const freeItems = items.filter((it) => !it.grainLock);
        const runPacker = (subset, allowRot) => {
          if (!subset.length) return;
          const packer = new global.MaxRectsPacker(PW, PH, kerf, {
            smart: true,
            pot: false,
            square: false,
            allowRotation: allowRot,
            border: 0
          });
          for (const it of subset) {
            const w = it.w;
            const h = it.h;
            packer.add(w, h, { label: it.label, code: it.code, origW: w, origH: h });
          }
          for (const bin of packer.bins) {
            let usedArea = 0;
            const rects = bin.rects.map((r) => {
              const rw = r.rot ? r.height : r.width;
              const rh = r.rot ? r.width : r.height;
              usedArea += rw * rh;
              return {
                x: r.x,
                y: r.y,
                w: r.width,
                h: r.height,
                rotated: !!r.rot,
                label: r.data.label,
                code: r.data.code
              };
            });
            const total = PW * PH;
            const shelfMap = new Map();
            for (const r of rects) {
              const key = Math.round(r.y);
              if (!shelfMap.has(key)) {
                shelfMap.set(key, { y: key, height: r.h, maxX: r.x + r.w });
              } else {
                const sh = shelfMap.get(key);
                sh.height = Math.max(sh.height, r.h);
                sh.maxX = Math.max(sh.maxX, r.x + r.w);
              }
            }
            const shelves = Array.from(shelfMap.values())
              .sort((a, b) => a.y - b.y)
              .map((sh) => ({ y: sh.y, height: sh.height, cursorX: sh.maxX, remW: Math.max(0, PW - sh.maxX) }));
            matPlates.push({
              plateNo: plates.length + matPlates.length + 1,
              materialName, thickness,
              width: PW,
              height: PH,
              engine: 'MaxRectsPacker',
              shelves,
              rects,
              usedAreaMm2: usedArea,
              wastePct: Math.max(0, Math.round(((total - usedArea) / total) * 1000) / 10)
            });
          }
        };
        runPacker(lockedItems, false);
        runPacker(freeItems, true);
        plates.push(...matPlates);
        continue;
      }

      function newPlate() {
        const pl = {
          plateNo: plates.length + matPlates.length + 1,
          materialName, thickness,
          width: PW,
          height: PH,
          shelves: [],
          rects: [],
          usedAreaMm2: 0
        };
        matPlates.push(pl);
        return pl;
      }

      for (const item of items) {
        let placed = false;
        // Önce mevcut plakalarda raf ara
        for (const pl of matPlates) {
          for (const sh of pl.shelves) {
            // Normal yön
            if (item.w <= sh.remW && item.h <= sh.height) {
              pl.rects.push({ x: sh.cursorX, y: sh.y, w: item.w, h: item.h, rotated: false, label: item.label, code: item.code });
              sh.cursorX += item.w + kerf;
              sh.remW -= (item.w + kerf);
              pl.usedAreaMm2 += item.w * item.h;
              placed = true;
              break;
            }
            // Damar kilidi yoksa 90° çevirip dene
            if (!item.grainLock && item.h <= sh.remW && item.w <= sh.height) {
              pl.rects.push({ x: sh.cursorX, y: sh.y, w: item.h, h: item.w, rotated: true, label: item.label, code: item.code });
              sh.cursorX += item.h + kerf;
              sh.remW -= (item.h + kerf);
              pl.usedAreaMm2 += item.w * item.h;
              placed = true;
              break;
            }
          }
          if (placed) break;

          // Yeni raf açılabilir mi?
          const usedH = pl.shelves.reduce((s, sh) => s + sh.height + kerf, 0);
          const remH = PH - usedH;
          let pw = item.w;
          let ph = item.h;
          let rot = false;
          if (!item.grainLock && ((item.w > PW && item.h <= PW) || (item.w < item.h && item.h <= PW && item.w <= remH))) {
            pw = item.h; ph = item.w; rot = true;
          }
          if (pw <= PW && ph <= remH) {
            const sh = { y: usedH, height: ph, cursorX: pw + kerf, remW: PW - pw - kerf };
            pl.shelves.push(sh);
            pl.rects.push({ x: 0, y: sh.y, w: pw, h: ph, rotated: rot, label: item.label, code: item.code });
            pl.usedAreaMm2 += item.w * item.h;
            placed = true;
            break;
          }
        }

        if (!placed) {
          const pl = newPlate();
          let pw = item.w;
          let ph = item.h;
          let rot = false;
          if (!item.grainLock && ((pw > PW && ph <= PW) || (ph > PH && pw <= PH))) {
            pw = item.h; ph = item.w; rot = true;
          }
          if(!(pw<=PW&&ph<=PH)){if(!item.grainLock&&item.h<=PW&&item.w<=PH){pw=item.h;ph=item.w;rot=true;}else throw new RangeError('Parça plakaya sığmıyor: '+item.label);}
          const sh = { y: 0, height: ph, cursorX: pw + kerf, remW: Math.max(0, PW - pw - kerf) };
          pl.shelves.push(sh);
          pl.rects.push({ x: 0, y: 0, w: pw, h: ph, rotated: rot, label: item.label, code: item.code });
          pl.usedAreaMm2 += item.w * item.h;
        }
      }

      for (const pl of matPlates) {
        const total = PW * PH;
        pl.wastePct = Math.max(0, Math.round(((total - pl.usedAreaMm2) / total) * 1000) / 10);
        plates.push(pl);
      }
    }

    return plates;
  }

  function calculateQuote(project, parts, hardware, plates, assemblies) {
    const M = global.ADekoMaterials;
    const style = project.globalStyle || {};
    const bodyMat = M.byId(M.BODY_MATERIALS, style.bodyMaterialId);
    const doorColor = M.byId(M.DOOR_COLORS, style.doorColorId);
    const doorStyle = M.byId(M.DOOR_STYLES, style.doorStyleId);
    const handleCfg = M.byId(M.HANDLE_STYLES, style.handleStyleId);
    const counterCfg = M.byId(M.COUNTERTOP_MATERIALS, style.countertopMaterialId);
    const bsCfg = M.byId(M.BACKSPLASH_MATERIALS, style.backsplashMaterialId);
    const brand = M.byId(M.HARDWARE_BRANDS, style.hardwareBrandId);
    const HP = M.HARDWARE_PRICES;

    const bodyKeys=new Set(parts.filter(p=>p.group==='body').map(p=>p.material+'|'+p.thickness));
    const bodyPlateList=plates.filter(p=>bodyKeys.has(p.materialName+'|'+p.thickness));
    const bodyPlates=bodyPlateList.length;
    const backPlates = plates.filter(p=>p.thickness===BACK_T).length;
    const doorM2 = parts.filter((p) => p.group === 'door').reduce((s, p) => s + p.areaM2, 0);
    const edge08M = parts.filter((p) => p.edges[0] === '0.8').reduce((s, p) => s + p.edgeMeters, 0);
    const edge20M = parts.filter((p) => p.edges[0] === '2').reduce((s, p) => s + p.edgeMeters, 0);

    const counterMt = (assemblies.countertops || []).reduce((s, c) => s + c.w / 1000, 0);
    const plinthMt = (assemblies.plinths || []).reduce((s, p) => s + p.w / 1000, 0);
    const crownMt = (assemblies.crowns || []).reduce((s, c) => s + c.w / 1000, 0);
    const bsM2 = (assemblies.backsplashes || []).reduce((s, b) => s + (b.w * b.h) / 1000000, 0);

    const costBody = bodyPlateList.reduce((sum,plate)=>{
      const prices=new Set(parts.filter(p=>p.group==='body'&&p.material===plate.materialName&&p.thickness===plate.thickness).map(p=>p.unitMaterialPrice??bodyMat.platePrice));
      if(prices.size!==1)throw Error('Aynı malzeme ve kalınlık için farklı plaka fiyatları girildi: '+plate.materialName);
      return sum+[...prices][0];
    },backPlates*720);
    const costDoors=Math.round(parts.filter(p=>p.group==='door').reduce((sum,p)=>sum+p.areaM2*(p.unitMaterialPrice??(doorColor.m2Price*doorStyle.priceFactor)),0));
    const costEdge = Math.round(edge08M * HP.pvcEdge08PerM + edge20M * HP.pvcEdge20PerM);
    const costCounter = Math.round(counterMt * counterCfg.mtPrice);
    const costBacksplash = Math.round(bsM2 * bsCfg.m2Price);
    const costPlinthCrown = Math.round(plinthMt * HP.plinthPerM + crownMt * HP.cornicePerM);
    const costHardware = Math.round(
      hardware.hinges * brand.hingePrice +
      hardware.tandemRunners * brand.runnerPrice +
      hardware.aventosLifts * brand.aventosPrice +
      hardware.handles * handleCfg.unitPrice +
      hardware.plinthLegs * HP.plinthLeg +
      hardware.minifix * HP.minifixSet +
      hardware.wallBrackets * HP.hangingBracket +
      hardware.cornerMechanisms * brand.cornerPrice
    );

    const materialSubtotal = costBody + costDoors + costEdge + costCounter + costBacksplash + costPlinthCrown + costHardware;
    const laborInstall = Math.round(materialSubtotal * HP.laborInstallRate);
    const totalCost = materialSubtotal + laborInstall;
    const marginRate = (project.meta && project.meta.profitMargin != null ? project.meta.profitMargin : 35) / 100;
    const vatRate = (project.meta && project.meta.vatRate != null ? project.meta.vatRate : 20) / 100;
    const netOffer = Math.round(totalCost * (1 + marginRate));
    const vatAmount = Math.round(netOffer * vatRate);
    const grandTotal = netOffer + vatAmount;

    return {
      lines: [
        { item: `Gövde & Arkalık Plakaları (${bodyPlates} gövde plakası + ${backPlates} plaka 8mm)`, qty: `${bodyPlates + backPlates} Plaka`, cost: costBody },
        { item: `Kapak & Çekmece Önleri (${doorM2.toFixed(2)} m² · parça bazında)`, qty: `${doorM2.toFixed(2)} m²`, cost: costDoors },
        { item: `PVC Kenar Bandı (0.8mm: ${edge08M.toFixed(1)}m · 2mm: ${edge20M.toFixed(1)}m)`, qty: `${(edge08M + edge20M).toFixed(1)} mtül`, cost: costEdge },
        { item: `Tezgah (${counterCfg.name})`, qty: `${counterMt.toFixed(2)} mtül`, cost: costCounter },
        { item: `Tezgah Arası (${bsCfg.name})`, qty: `${bsM2.toFixed(2)} m²`, cost: costBacksplash },
        { item: `Baza & Taç Profilleri`, qty: `${(plinthMt + crownMt).toFixed(2)} mtül`, cost: costPlinthCrown },
        { item: `Hırdavat & Mekanizma (${hardware.hinges} Menteşe, ${hardware.tandemRunners} Ray, ${hardware.handles} Kulp)`, qty: `1 Set`, cost: costHardware },
        { item: `Atölye CNC İşçilik & Montaj (%${Math.round(HP.laborInstallRate * 100)})`, qty: `1 Hizmet`, cost: laborInstall }
      ],
      metrics: { bodyPlates, backPlates, doorM2, edge08M, edge20M, counterMt, bsM2 },
      materialSubtotal,
      laborInstall,
      totalCost,
      marginRate,
      vatRate,
      netOffer,
      vatAmount,
      grandTotal
    };
  }

  /**
   * OWASP CSV Formül Enjeksiyon Korumalı Kesim Listesi İndirme
   */
  function exportCutlistCSV(parts) {
    function safeCell(val) {
      let s = String(val == null ? '' : val);
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    }
    const headers = ['Modül Kodu', 'Modül Adı', 'Parça Adı', 'Malzeme', 'Kalınlık(mm)', 'Boy(mm)', 'En(mm)', 'Adet', 'Alan(m²)', 'Kenar Bandı', 'PVC(mtül)', 'Not'];
    const rows = [headers.map(safeCell).join(';')];
    for (const p of parts) {
      rows.push([
        p.moduleCode, p.moduleName, p.partName, p.material,
        p.thickness, p.lengthMm, p.widthMm, p.qty,
        p.areaM2.toFixed(3), p.edgeLabel, p.edgeMeters.toFixed(2), p.note
      ].map(safeCell).join(';'));
    }
    return '\uFEFF' + rows.join('\r\n');
  }

  /**
   * AutoCAD Uyumlu Çok Katmanlı DXF İhracı (@tarikjabiri/dxf DxfWriter + Güvenli Fallback)
   */
  function exportDXF(project, assemblies) {
    if (global.DxfKit && global.DxfKit.DxfWriter) {
      try {
        const { DxfWriter, Units, Colors, LWPolylineFlags, point2d, point3d } = global.DxfKit;
        const dxf = new DxfWriter();
        dxf.setUnits(Units.Millimeters);
        dxf.addLayer('DUVARLAR', Colors.White, 'Continuous');
        dxf.addLayer('KOLONLAR', Colors.Yellow, 'Continuous');
        dxf.addLayer('ALT_MODULLER', Colors.Blue, 'Continuous');
        dxf.addLayer('UST_MODULLER', Colors.Cyan, 'Dashed');
        dxf.addLayer('TEZGAH', Colors.Green, 'Continuous');
        dxf.addLayer('TESISAT', Colors.Magenta, 'Continuous');

        const addClosedPoly = (layer, pts) => {
          dxf.setCurrentLayerName(layer);
          dxf.addLWPolyline(pts.map((p) => ({ point: point2d(p.x, -p.y) })), { flags: LWPolylineFlags.Closed });
        };

        for (const baseW of project.walls || []) {
          for (const w of global.ADekoGeometry.getWallSegments(baseW)) {
            const wm = global.ADekoGeometry.wallMetrics(w);
            const ht = (w.thickness || 150) / 2;
            addClosedPoly('DUVARLAR', [
              { x: w.x1 + wm.nx * ht, y: w.y1 + wm.ny * ht },
              { x: w.x2 + wm.nx * ht, y: w.y2 + wm.ny * ht },
              { x: w.x2 - wm.nx * ht, y: w.y2 - wm.ny * ht },
              { x: w.x1 - wm.nx * ht, y: w.y1 - wm.ny * ht }
            ]);
          }
        }
        for (const c of project.columns || []) {
          addClosedPoly('KOLONLAR', [
            { x: c.x, y: c.y }, { x: c.x + c.w, y: c.y }, { x: c.x + c.w, y: c.y + c.d }, { x: c.x, y: c.y + c.d }
          ]);
        }
        for (const m of project.modules || []) {
          if (m.isDecor) continue;
          const layer = (m.z || 0) >= 1000 ? 'UST_MODULLER' : 'ALT_MODULLER';
          addClosedPoly(layer, global.ADekoGeometry.getModuleFootprintPoly(m));
          dxf.addText(point3d(m.x, -(m.y + m.d * 0.5), 0), 60, `${m.code} (${m.w})`);
        }
        for (const ct of (assemblies && assemblies.countertops) || []) {
          const hw = ct.w / 2;
          const rad = (ct.rotDeg || 0) * Math.PI / 180;
          const co = Math.cos(rad);
          const si = Math.sin(rad);
          const tr = (u, v) => ({ x: ct.x + u * co - v * si, y: ct.y + u * si + v * co });
          addClosedPoly('TEZGAH', [tr(-hw, 0), tr(hw, 0), tr(hw, ct.d), tr(-hw, ct.d)]);
        }
        for (const mp of project.mepPoints || []) {
          const wall = (project.walls || []).find((w) => w.id === mp.wallId);
          if (!wall) continue;
          const wm = global.ADekoGeometry.wallMetrics(wall);
          const ht = (wall.thickness || 150) / 2;
          const mx = wall.x1 + wm.nx * (ht + 42) + wm.tx * mp.offsetMm;
          const my = wall.y1 + wm.ny * (ht + 42) + wm.ty * mp.offsetMm;
          dxf.setCurrentLayerName('TESISAT');
          dxf.addCircle(point3d(mx, -my, 0), 40);
          dxf.addText(point3d(mx + 50, -my, 0), 45, mp.type.toUpperCase());
        }
        return dxf.stringify();
      } catch (_dxfErr) {
        // Fallback below
      }
    }
    const out = ['0', 'SECTION', '2', 'HEADER', '9', '$INSUNITS', '70', '4', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES'];

    function addLine(layer, x1, y1, x2, y2) {
      // DXF Y ekseni yukarı pozitif olduğundan -Y çevrimi
      out.push('0', 'LINE', '8', layer, '10', x1.toFixed(2), '20', (-y1).toFixed(2), '30', '0', '11', x2.toFixed(2), '21', (-y2).toFixed(2), '31', '0');
    }

    function addPoly(layer, pts) {
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        addLine(layer, a.x, a.y, b.x, b.y);
      }
    }

    function addText(layer, x, y, text, h) {
      out.push('0', 'TEXT', '8', layer, '10', x.toFixed(2), '20', (-y).toFixed(2), '30', '0', '40', String(h || 80), '1', String(text));
    }

    for (const w of project.walls || []) {
      const wm = global.ADekoGeometry.wallMetrics(w);
      const ht = (w.thickness || 150) / 2;
      addPoly('DUVARLAR', [
        { x: w.x1 + wm.nx * ht, y: w.y1 + wm.ny * ht },
        { x: w.x2 + wm.nx * ht, y: w.y2 + wm.ny * ht },
        { x: w.x2 - wm.nx * ht, y: w.y2 - wm.ny * ht },
        { x: w.x1 - wm.nx * ht, y: w.y1 - wm.ny * ht }
      ]);
    }

    for (const c of project.columns || []) {
      addPoly('KOLONLAR', [
        { x: c.x, y: c.y },
        { x: c.x + c.w, y: c.y },
        { x: c.x + c.w, y: c.y + c.d },
        { x: c.x, y: c.y + c.d }
      ]);
    }

    for (const m of project.modules || []) {
      const layer = (m.z || 0) >= 1000 ? 'UST_MODULLER' : 'ALT_MODULLER';
      const pts = global.ADekoGeometry.getModuleFootprintPoly(m);
      addPoly(layer, pts);
      addText(layer, m.x, m.y + m.d * 0.5, `${m.code} (${m.w})`, 65);
    }

    for (const ct of (assemblies && assemblies.countertops) || []) {
      const hw = ct.w / 2;
      const rad = (ct.rotDeg || 0) * Math.PI / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      const tr = (u, v) => ({ x: ct.x + u * c - v * s, y: ct.y + u * s + v * c });
      addPoly('TEZGAH', [tr(-hw, 0), tr(hw, 0), tr(hw, ct.d), tr(-hw, ct.d)]);
    }

    out.push('0', 'ENDSEC', '0', 'EOF');
    return out.join('\r\n');
  }

  function importDXF(dxfText) {
    if (typeof global.DxfParser !== 'function') {
      throw new Error('DxfParser kütüphanesi yüklenemedi.');
    }
    const parser = new global.DxfParser();
    const parsed = parser.parseSync(String(dxfText || ''));
    const entities = (parsed && parsed.entities) || [];
    const rawSegs = [];
    const rawBoxes = [];

    for (const ent of entities) {
      if (ent.type === 'LINE' && ent.vertices && ent.vertices.length >= 2) {
        rawSegs.push({
          x1: ent.vertices[0].x,
          y1: -ent.vertices[0].y,
          x2: ent.vertices[1].x,
          y2: -ent.vertices[1].y,
          layer: ent.layer || '0'
        });
      } else if ((ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') && ent.vertices && ent.vertices.length >= 2) {
        const verts = ent.vertices;
        const closed = !!ent.shape || !!ent.closed;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const v of verts) {
          const vx = v.x;
          const vy = -v.y;
          if (vx < minX) minX = vx;
          if (vy < minY) minY = vy;
          if (vx > maxX) maxX = vx;
          if (vy > maxY) maxY = vy;
        }
        const bw = maxX - minX;
        const bh = maxY - minY;
        if (closed && verts.length >= 4 && bw > 0 && bh > 0 && String(ent.layer || '').toUpperCase().includes('KOLON')) {
          rawBoxes.push({ x: (minX + maxX) / 2, y: (minY + maxY) / 2, w: bw, d: bh });
        } else {
          for (let i = 0; i < verts.length - 1; i++) {
            rawSegs.push({ x1: verts[i].x, y1: -verts[i].y, x2: verts[i + 1].x, y2: -verts[i + 1].y, layer: ent.layer || '0' });
          }
          if (closed && verts.length > 2) {
            const last = verts[verts.length - 1];
            rawSegs.push({ x1: last.x, y1: -last.y, x2: verts[0].x, y2: -verts[0].y, layer: ent.layer || '0' });
          }
        }
      }
    }

    if (!rawSegs.length && !rawBoxes.length) {
      return { walls: [], columns: [], scale: 1 };
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const s of rawSegs) {
      minX = Math.min(minX, s.x1, s.x2);
      minY = Math.min(minY, s.y1, s.y2);
      maxX = Math.max(maxX, s.x1, s.x2);
      maxY = Math.max(maxY, s.y1, s.y2);
    }
    for (const b of rawBoxes) {
      minX = Math.min(minX, b.x - b.w / 2);
      minY = Math.min(minY, b.y - b.d / 2);
      maxX = Math.max(maxX, b.x + b.w / 2);
      maxY = Math.max(maxY, b.y + b.d / 2);
    }
    const span = Math.max(maxX - minX, maxY - minY);
    const scale = span > 0 && span < 60 ? 1000 : (span < 1200 ? 10 : 1);

    const walls = [];
    let idx = 1;
    for (const s of rawSegs) {
      const x1 = Math.round((s.x1 - minX) * scale + 250);
      const y1 = Math.round((s.y1 - minY) * scale + 250);
      const x2 = Math.round((s.x2 - minX) * scale + 250);
      const y2 = Math.round((s.y2 - minY) * scale + 250);
      const len = Math.hypot(x2 - x1, y2 - y1);
      if (len < 250) continue;
      walls.push({
        id: `dxf_w_${idx}`,
        name: `D${idx} (DXF)`,
        x1, y1, x2, y2,
        thickness: 150,
        height: 2700,
        curveMm: 0
      });
      idx++;
    }
    const columns = rawBoxes.map((b, i) => ({
      id: `dxf_c_${i + 1}`,
      x: Math.round((b.x - minX) * scale + 250),
      y: Math.round((b.y - minY) * scale + 250),
      w: Math.max(150, Math.round(b.w * scale)),
      d: Math.max(150, Math.round(b.d * scale)),
      h: 2700,
      label: `K${i + 1} (DXF)`
    }));

    return { walls, columns, scale };
  }

  global.ADekoCAM = {
    generateCutlist,
    generateHardwareList,
    optimizePlates,
    calculateQuote,
    exportCutlistCSV,
    exportDXF,
    importDXF
  };
})(window);
