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
      if (mod.isFiller) {
        if (![mod.w, mod.d, mod.h].every(Number.isFinite) || mod.w < 16 || mod.d < 16 || mod.h < 16) {
          throw new RangeError((mod.name || mod.code) + ': kapama ölçüleri en az 16 mm olmalı');
        }
        const fThick = mod.d <= 36 ? Math.round(mod.d * 10) / 10 : BOARD_T;
        pushPart(mod, 'Kapama / Bitiş Ön Paneli', 'door', doorColor.name, fThick, mod.h, mod.w, 1, ['2', '2', '2', '2'], doorColor.grain, 'Özel Kapama / Kör Parça');
        if (mod.d > 48) {
          const retD = Math.round(Math.min(Math.max(40, mod.d - BOARD_T), 120) * 10) / 10;
          pushPart(mod, 'Kapama Kör Destek Kayıt', 'body', bodyMat.name, BOARD_T, mod.h, retD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, 'Duvar/köşe sabitleme dönüşü');
        }
        continue;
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

      // Gerçek Kolon / Kiriş Kertme Ölçü Hesabı (Madde 1)
      const hasNotch = notches.length > 0;
      const leftNotch = notches.find((n) => n.touchesLeft || n.u0 <= -mod.w / 2 + 25);
      const rightNotch = notches.find((n) => n.touchesRight || n.u1 >= mod.w / 2 - 25);
      const maxNotchD = hasNotch ? Math.max(...notches.map((n) => n.depthMm || 0)) : 0;
      const totalNotchW = hasNotch ? Math.min(mod.w - 120, notches.reduce((s, n) => s + (n.widthMm || 0), 0)) : 0;
      const cellCompiled = (mod.cellTree && global.BudekaProSuite?.compileCellTree)
        ? global.BudekaProSuite.compileCellTree(mod, project)
        : null;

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
            pt.drawerCount = mod.drawerCount || 0;
          };
          if (!hasNotch) {
            pushPart(mod, 'Yan Dikme', 'body', bodyMat.name, T, cg.sideH, cg.bodyD, 2, ['0.8', '0.8', '0.8', '-'], bodyMat.grain, bLabel);
            attachCarcassMeta(parts[parts.length - 1]);
          } else {
            const lD = Math.max(80, cg.bodyD - (leftNotch ? leftNotch.depthMm : 0));
            const rD = Math.max(80, cg.bodyD - (rightNotch ? rightNotch.depthMm : 0));
            pushPart(mod, leftNotch ? 'Sol Yan Dikme (Kertmeli)' : 'Sol Yan Dikme', 'body', bodyMat.name, T, cg.sideH, lD, 1, ['0.8', '0.8', '0.8', '-'], bodyMat.grain, bLabel);
            attachCarcassMeta(parts[parts.length - 1]); if (leftNotch) parts[parts.length - 1].notchSpec = leftNotch;
            pushPart(mod, rightNotch ? 'Sağ Yan Dikme (Kertmeli)' : 'Sağ Yan Dikme', 'body', bodyMat.name, T, cg.sideH, rD, 1, ['0.8', '0.8', '0.8', '-'], bodyMat.grain, bLabel);
            attachCarcassMeta(parts[parts.length - 1]); if (rightNotch) parts[parts.length - 1].notchSpec = rightNotch;
          }
          const effBodyD = hasNotch ? Math.max(100, cg.bodyD - maxNotchD) : cg.bodyD;
          if (!cellCompiled && (mod.dividerCount || 0) > 0) {
            pushPart(mod, 'Dikey Ara Bölme', 'body', bodyMat.name, T, cg.innerH, Math.max(80, effBodyD - 20), mod.dividerCount, ['0.8', '-', '-', '-'], bodyMat.grain, '');
            attachCarcassMeta(parts[parts.length - 1]);
          }
          pushPart(mod, hasNotch ? 'Alt Tabla (Kertmeli)' : 'Alt Tabla', 'body', bodyMat.name, T, cg.bottomW, effBodyD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, bLabel);
          attachCarcassMeta(parts[parts.length - 1]);
          if (mod.topRailOnly) {
            pushPart(mod, 'Üst Kayıt (Ön/Arka)', 'body', bodyMat.name, T, cg.topW, 100, 2, ['0.8', '0.8', '-', '-'], false, '');
            attachCarcassMeta(parts[parts.length - 1]);
          } else {
            pushPart(mod, hasNotch ? 'Üst Tabla (Kertmeli)' : 'Üst Tabla', 'body', bodyMat.name, T, cg.topW, effBodyD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, bLabel);
            attachCarcassMeta(parts[parts.length - 1]);
          }
          if (hasNotch) {
            for (const n of notches) {
              const nh = Math.max(120, n.zOverlapMm || cg.innerH);
              if (n.depthMm >= 35) pushPart(mod, `Kertme İç Kör Dikme (${n.colLabel})`, 'body', bodyMat.name, T, nh, n.depthMm, 1, ['0.8', '-', '-', '-'], bodyMat.grain, 'Kolon/Kiriş Kertme Kapama');
              if (n.widthMm >= 35) pushPart(mod, `Kertme Arka Kapama (${n.colLabel})`, 'body', bodyMat.name, T, nh, n.widthMm, 1, ['0.8', '-', '-', '-'], bodyMat.grain, 'Kolon/Kiriş Kertme Kapama');
            }
          }
          if (cg.cfg.backType !== 'yok' && cg.backW > 0 && cg.backH > 0) {
            const effBackW = hasNotch ? Math.max(100, cg.backW - totalNotchW) : cg.backW;
            pushPart(mod, `Arkalık (${cg.BT}mm · ${cg.cfg.backType.toUpperCase()}${hasNotch ? ' · KERTMELİ' : ''})`, 'back', `Beyaz MDF Arkalık (${cg.BT}mm)`, cg.BT, cg.backH, effBackW, 1, ['-', '-', '-', '-'], false, bLabel);
          }
          if (!cellCompiled && (mod.shelfCount || 0) > 0) {
            const effShelfD = hasNotch ? Math.max(80, effBodyD - 20) : cg.shelfDepth;
            pushPart(mod, hasNotch ? 'Hareketli İç Raf (Kertmeli)' : 'Hareketli İç Raf', 'body', bodyMat.name, T, cg.innerW - 2, effShelfD, mod.shelfCount, ['0.8', '-', '-', '-'], bodyMat.grain, '');
          }
        } else {
          const topOverSide = (project.companySettings && project.companySettings.joineryRule) === 'TOP_OVER_SIDE';
          const sideH = topOverSide ? mod.h - BOARD_T * 2 : mod.h;
          const horizW = topOverSide ? mod.w : innerW;
          const effBodyD = hasNotch ? Math.max(100, bodyD - maxNotchD) : bodyD;
          if (!hasNotch) {
            pushPart(mod, 'Yan Dikme', 'body', bodyMat.name, BOARD_T, sideH, bodyD, 2, ['0.8', '0.8', '0.8', '-'], bodyMat.grain, notchNote);
            parts[parts.length - 1].drawerCount = mod.drawerCount || 0;
          } else {
            const lD = Math.max(80, bodyD - (leftNotch ? leftNotch.depthMm : 0));
            const rD = Math.max(80, bodyD - (rightNotch ? rightNotch.depthMm : 0));
            pushPart(mod, leftNotch ? 'Sol Yan Dikme (Kertmeli)' : 'Sol Yan Dikme', 'body', bodyMat.name, BOARD_T, sideH, lD, 1, ['0.8', '0.8', '0.8', '-'], bodyMat.grain, notchNote);
            parts[parts.length - 1].drawerCount = mod.drawerCount || 0; if (leftNotch) parts[parts.length - 1].notchSpec = leftNotch;
            pushPart(mod, rightNotch ? 'Sağ Yan Dikme (Kertmeli)' : 'Sağ Yan Dikme', 'body', bodyMat.name, BOARD_T, sideH, rD, 1, ['0.8', '0.8', '0.8', '-'], bodyMat.grain, notchNote);
            parts[parts.length - 1].drawerCount = mod.drawerCount || 0; if (rightNotch) parts[parts.length - 1].notchSpec = rightNotch;
          }
          if (!cellCompiled && (mod.dividerCount || 0) > 0) {
            pushPart(mod, 'Dikey Ara Bölme', 'body', bodyMat.name, BOARD_T, mod.h - BOARD_T * 2, Math.max(80, effBodyD - 20), mod.dividerCount, ['0.8', '-', '-', '-'], bodyMat.grain, '');
          }
          pushPart(mod, hasNotch ? 'Alt Tabla (Kertmeli)' : 'Alt Tabla', 'body', bodyMat.name, BOARD_T, horizW, effBodyD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, notchNote);
          if (mod.topRailOnly) {
            pushPart(mod, 'Üst Kayıt (Ön/Arka)', 'body', bodyMat.name, BOARD_T, horizW, 100, 2, ['0.8', '0.8', '-', '-'], false, '');
          } else {
            pushPart(mod, hasNotch ? 'Üst Tabla (Kertmeli)' : 'Üst Tabla', 'body', bodyMat.name, BOARD_T, horizW, effBodyD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, notchNote);
          }
          if (hasNotch) {
            for (const n of notches) {
              const nh = Math.max(120, n.zOverlapMm || (mod.h - BOARD_T * 2));
              if (n.depthMm >= 35) pushPart(mod, `Kertme İç Kör Dikme (${n.colLabel})`, 'body', bodyMat.name, BOARD_T, nh, n.depthMm, 1, ['0.8', '-', '-', '-'], bodyMat.grain, 'Kolon/Kiriş Kertme Kapama');
              if (n.widthMm >= 35) pushPart(mod, `Kertme Arka Kapama (${n.colLabel})`, 'body', bodyMat.name, BOARD_T, nh, n.widthMm, 1, ['0.8', '-', '-', '-'], bodyMat.grain, 'Kolon/Kiriş Kertme Kapama');
            }
          }
          if (mod.hasBack !== false) {
            const effBackW = hasNotch ? Math.max(100, mod.w - 14 - totalNotchW) : (mod.w - 14);
            pushPart(mod, hasNotch ? 'Arkalık (8mm · Kertmeli)' : 'Arkalık (8mm)', 'back', 'Beyaz MDF Arkalık (8mm)', BACK_T, mod.h - 14, effBackW, 1, ['-', '-', '-', '-'], false, notchNote);
          }
          if (!cellCompiled && (mod.shelfCount || 0) > 0) {
            pushPart(mod, hasNotch ? 'Hareketli İç Raf (Kertmeli)' : 'Hareketli İç Raf', 'body', bodyMat.name, BOARD_T, innerW - 2, Math.max(80, effBodyD - 30), mod.shelfCount, ['0.8', '-', '-', '-'], bodyMat.grain, '');
          }
        }
      } else {
        // Buzdolabı kabini
        pushPart(mod, 'Buzdolabı Yan Dikme', 'body', bodyMat.name, BOARD_T, mod.h, mod.d, 2, ['0.8', '0.8', '0.8', '-'], bodyMat.grain, '');
        pushPart(mod, 'Üst Dolap Alt/Üst Tabla', 'body', bodyMat.name, BOARD_T, innerW, mod.d - BOARD_T, 2, ['0.8', '-', '-', '-'], bodyMat.grain, '');
      }

      // Hücre Bazlı İç Kurgu (Madde 2) aktifse hücre parçalarını bas!
      if (cellCompiled) {
        for (const cp of cellCompiled.cutParts) {
          pushPart(mod, cp.partName, cp.group, cp.material, cp.thickness, cp.lengthMm, cp.widthMm, cp.qty, cp.edges, cp.grainLock, cp.note);
          if (cp.group === 'door' && style.doorStyleId && style.doorStyleId !== 'flat') {
            parts[parts.length - 1].doorProfileRouted = true;
          }
        }
        // Dış sürgü kapak varsa dış sürgü kanatlarını da bas
        if (mod.sliding && (mod.doorCount || 0) >= 2) {
          const doorLabel = `${doorColor.name} (${doorStyle.name.split(' ')[0]})`;
          const dw = mod.w / mod.doorCount + 22;
          pushPart(mod, 'Sürgü Kapak Kanadı', 'door', doorLabel, BOARD_T, mod.h - 35, dw, mod.doorCount, ['2', '2', '2', '2'], doorColor.grain, 'Alüminyum Ray');
        }
      } else {
        // Standart Kapaklar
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
            if (style.doorStyleId && ['shaker', 'grooved', 'louver'].includes(style.doorStyleId)) {
              parts[parts.length - 1].doorProfileRouted = true;
            }
          }
        }

        // Standart Çekmeceler
        if ((mod.drawerCount || 0) > 0 && mod.doorCount === 0) {
          const doorLabel = `${doorColor.name} (${doorStyle.name.split(' ')[0]})`;
          const dc = mod.drawerCount;
          const dh = (mod.h - 4 * (dc + 1)) / dc;
          const effBoxD = Math.max(200, (hasNotch ? bodyD - maxNotchD : bodyD) - 60);
          pushPart(mod, 'Çekmece Klapa (Ön)', 'door', doorLabel, BOARD_T, dh, mod.w - 4, dc, ['2', '2', '2', '2'], doorColor.grain, '');
          pushPart(mod, 'Çekmece Yanları', 'body', bodyMat.name, BOARD_T, effBoxD, Math.min(180, dh - 35), dc * 2, ['0.8', '-', '-', '-'], false, '');
          pushPart(mod, 'Çekmece Tabanı (8mm)', 'back', 'Beyaz MDF Arkalık (8mm)', BACK_T, innerW - 70, Math.max(160, effBoxD - 20), dc, ['-', '-', '-', '-'], false, '');
        }
      }
    }

    // Görünen Yan Bitiş Panelleri (18mm Kapak Rengi — Madde 3)
    if (Array.isArray(project.walls) && project.walls.length > 0 && global.ADekoGeometry?.buildAutoAssemblies) {
      const asm = global.ADekoGeometry.buildAutoAssemblies(project);
      const doorLabel = `${doorColor.name} (${doorStyle.name.split(' ')[0]})`;
      for (const ep of asm.endPanels || []) {
        pushPart(
          { id: ep.id, code: 'YAN-PNL', name: 'Görünen Yan Bitiş Paneli' },
          `Görünen Yan Bitiş Paneli (${ep.side})`,
          'door',
          doorLabel,
          BOARD_T,
          ep.h,
          ep.d,
          1,
          ['2', '2', '2', '2'],
          doorColor.grain,
          ep.reason || 'Kapak Rengi Görünen Yan'
        );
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
    const style = project.globalStyle || {};
    const M = global.ADekoMaterials;
    const brand = M ? M.byId(M.HARDWARE_BRANDS, style.hardwareBrandId) : { name: 'Blum', hingePrice: 145, runnerPrice: 1180, aventosPrice: 3650, cornerPrice: 5900 };
    const handleCfg = M ? M.byId(M.HANDLE_STYLES, style.handleStyleId) : { name: 'Bar Kulp', unitPrice: 145, id: 'bar_inox' };
    const HP = (M && M.HARDWARE_PRICES) || { plinthLeg: 22, minifixSet: 14, hangingBracket: 65 };

    const H = {
      hinges: 0,
      cornerHinges165: 0,
      tandemRunners: 0,
      aventosLifts: 0,
      slidingSets: 0,
      handles: 0,
      plinthLegs: 0,
      plinthClips: 0,
      minifix: 0,
      dowels: 0,
      shelfPins: 0,
      wallBrackets: 0,
      cornerMechanisms: 0,
      hangingRods: 0,
      laundryBaskets: 0,
      appliances: [],
      bomItems: []
    };

    for (const mod of project.modules || []) {
      if (mod.isDecor) continue;
      if (mod.isStandaloneAppliance) {
        H.appliances.push({ code: mod.code, name: mod.name, type: mod.appliance });
        continue;
      }

      const cellCompiled = (mod.cellTree && global.BudekaProSuite?.compileCellTree)
        ? global.BudekaProSuite.compileCellTree(mod, project)
        : null;

      if (cellCompiled) {
        H.hinges += cellCompiled.hw.hinges;
        H.tandemRunners += cellCompiled.hw.tandemRunners;
        H.aventosLifts += cellCompiled.hw.aventosLifts;
        H.handles += handleCfg.id === 'none' ? 0 : cellCompiled.hw.handles;
        H.shelfPins += cellCompiled.hw.shelfPins;
        H.minifix += cellCompiled.hw.minifix;
        H.dowels += cellCompiled.hw.dowels;
        H.hangingRods += cellCompiled.hw.hangingRods;
        H.laundryBaskets += cellCompiled.hw.laundryBaskets;
        if (mod.sliding) {
          H.slidingSets += 1;
          if (handleCfg.id !== 'none') H.handles += mod.doorCount || 2;
        }
      } else {
        if (mod.liftDoor) {
          H.aventosLifts += 1;
          if (handleCfg.id !== 'none') H.handles += 1;
        } else if (mod.sliding) {
          H.slidingSets += 1;
          if (handleCfg.id !== 'none') H.handles += mod.doorCount || 2;
        } else if ((mod.doorCount || 0) > 0 && !mod.openShelf) {
          const perDoor = mod.h > 1300 ? 4 : (mod.h > 850 ? 3 : 2);
          if (mod.corner === 'L') {
            H.cornerHinges165 += perDoor * 2;
            H.hinges += perDoor * 2;
          } else {
            H.hinges += mod.doorCount * perDoor;
          }
          if (handleCfg.id !== 'none') H.handles += mod.doorCount;
        }
        if ((mod.drawerCount || 0) > 0) {
          H.tandemRunners += mod.drawerCount;
          if (mod.doorCount === 0 && handleCfg.id !== 'none') H.handles += mod.drawerCount;
        }
        H.shelfPins += (mod.shelfCount || 0) * 4;
        if (mod.category === 'wardrobe' && !mod.openShelf) H.hangingRods += mod.w > 1200 ? 2 : 1;
      }

      const hasLegs = mod.carcassConfig ? !!mod.carcassConfig.hasLegs : !!mod.hasPlinth;
      if (hasLegs) {
        const legCnt = mod.w > 900 ? 6 : 4;
        H.plinthLegs += legCnt;
        H.plinthClips += Math.ceil(legCnt / 2);
      }
      if (mod.category === 'wall' || (mod.z || 0) >= 1100 || (mod.category === 'bath' && !mod.hasPlinth)) {
        H.wallBrackets += 2;
      }
      if (mod.blindCorner || mod.corner === 'L') {
        H.cornerMechanisms += 1;
      }
      if (mod.carcassConfig && global.BudekaProSuite) {
        const cg = global.BudekaProSuite.computeCarcassGeometry(mod, project.companySettings);
        const conn = cg.connectorsPerJoint * 4;
        H.minifix += conn;
        H.dowels += conn;
      } else {
        H.minifix += 12;
        H.dowels += 12;
      }

      if (mod.appliance && !['bath_sink'].includes(mod.appliance)) {
        const labels = {
          sink: 'Paslanmaz Evye + Spiral Batarya',
          oven_hob: 'Ankastre Fırın + 4 Gözlü Ocak Seti',
          dishwasher: 'Tam Ankastre Bulaşık Makinesi',
          built_hood: 'Gömme Aspiratör / Davlumbaz',
          tall_oven_mw: 'Ankastre Fırın + Mikrodalga Fırın',
          fridge_cabinet: 'Ankastre / Solo Buzdolabı',
          washer: 'Çamaşır / Kurutma Makinesi'
        };
        H.appliances.push({ code: mod.code, name: labels[mod.appliance] || mod.appliance, type: mod.appliance });
      }
    }

    const brandShort = (brand.name || 'Blum').split(' ')[0];
    const addBom = (sku, name, qty, unit, unitPrice, cat) => {
      if (qty <= 0) return;
      H.bomItems.push({ sku, name, brand: brandShort, qty, unit, unitPrice: Math.round(unitPrice), totalPrice: Math.round(qty * unitPrice), category: cat });
    };
    const stdHinges = Math.max(0, H.hinges - H.cornerHinges165);
    addBom('HWR-MNT-110', `${brandShort} 110° Frenli Düz Tas Menteşe + Taban`, stdHinges, 'adet', brand.hingePrice, 'Menteşe');
    addBom('HWR-MNT-165', `${brandShort} 165° Geniş Açı Köşe Menteşe`, H.cornerHinges165, 'adet', Math.round(brand.hingePrice * 2.1), 'Menteşe');
    addBom('HWR-RAY-TND', `${brandShort} Tam Açılım Frenli Tandem Çekmece Rayı`, H.tandemRunners, 'takım', brand.runnerPrice, 'Çekmece Rayı');
    addBom('HWR-MKS-AVN', `${brandShort} Aventos HF / Kalkar Kapak Mekanizması`, H.aventosLifts, 'takım', brand.aventosPrice, 'Kalkar Mekanizma');
    addBom('HWR-SRG-ALU', 'Alüminyum Frenli Sürgü Gardırop Ray & Teker Seti', H.slidingSets, 'set', 2850, 'Sürgü Sistem');
    addBom('HWR-KLP-160', `${handleCfg.name} (+ M4×22 Kulp Vidası)`, H.handles, 'adet', handleCfg.unitPrice, 'Kulp');
    addBom('HWR-KSE-MKN', `${brandShort} Köşe Dolap Fasulye / Döner Sepet Mekanizması`, H.cornerMechanisms, 'set', brand.cornerPrice, 'İç Aksesuar');
    addBom('HWR-ASK-OVL', 'Krom Oval Gardırop Askı Borusu + 2 Yan Flanş', H.hangingRods, 'set', 240, 'İç Aksesuar');
    addBom('HWR-SPT-KRL', 'Banyo Dolap İçi Frenli Tel Kirli Çamaşır Sepeti', H.laundryBaskets, 'adet', 1150, 'İç Aksesuar');
    addBom('HWR-MNF-15', 'Minifiks Eksantrik Gövde (Ø15) + Çelik Mil + Dübel', H.minifix, 'takım', HP.minifixSet, 'Bağlantı');
    addBom('HWR-KVL-835', '8×35 mm Kayın Ahşap Kavela', H.dowels, 'adet', 1.8, 'Bağlantı');
    addBom('HWR-RFP-05', 'Ø5 mm Nikel Çelik Raf Pimi (System-32)', H.shelfPins, 'adet', 2.5, 'Bağlantı');
    addBom('HWR-AYK-100', '100/120 mm Ayarlı ABS Baza Ayağı + Baza Klipsi', H.plinthLegs, 'adet', HP.plinthLeg, 'Ayak & Askı');
    addBom('HWR-ASK-DUV', 'Ağır Yük Ayarlı Üst/Banyo Dolap Askı Elemanı + Ray', H.wallBrackets, 'adet', HP.hangingBracket, 'Ayak & Askı');

    H.bomTotalCost = H.bomItems.reduce((s, x) => s + x.totalPrice, 0);
    return H;
  }

  /**
   * 2D Guillotine / Shelf Plaka Yerleşim Optimizasyonu (2100 x 2800 mm)
   */
  function optimizePlates(parts, plateW, plateH, kerfMm, opts) {
    const o = opts || {};
    const trimMm = Math.max(0, Number(o.trimMm) || 0);
    const rawPW = plateW || 2100;
    const rawPH = plateH || 2800;
    const PW = rawPW - 2 * trimMm;
    const PH = rawPH - 2 * trimMm;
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
      let items = [...rawItems].sort((a, b) => Math.max(b.h, b.w) - Math.max(a.h, a.w));
      const matPlates = [];
      if (Array.isArray(o.remnants) && o.remnants.length) {
        const usableRemnants = o.remnants.filter((rm) => rm.materialName === materialName && rm.widthMm >= 300 && rm.heightMm >= 300);
        for (const rm of usableRemnants) {
          if (!items.length) break;
          const rp = { plateNo: plates.length + matPlates.length + 1, materialName, thickness, width: rm.widthMm, height: rm.heightMm, isRemnant: true, remnantId: rm.id, shelves: [], rects: [], usedAreaMm2: 0 };
          const remKeep = [];
          for (const item of items) {
            let ok = false;
            for (const sh of rp.shelves) {
              if (item.w <= sh.remW && item.h <= sh.height) {
                rp.rects.push({ x: sh.cursorX, y: sh.y, w: item.w, h: item.h, rotated: false, label: item.label, code: item.code });
                sh.cursorX += item.w + kerf; sh.remW -= (item.w + kerf); rp.usedAreaMm2 += item.w * item.h; ok = true; break;
              }
              if (!item.grainLock && item.h <= sh.remW && item.w <= sh.height) {
                rp.rects.push({ x: sh.cursorX, y: sh.y, w: item.h, h: item.w, rotated: true, label: item.label, code: item.code });
                sh.cursorX += item.h + kerf; sh.remW -= (item.h + kerf); rp.usedAreaMm2 += item.w * item.h; ok = true; break;
              }
            }
            if (!ok) {
              const usedH = rp.shelves.reduce((s, sh) => s + sh.height + kerf, 0);
              const remH = rm.heightMm - usedH;
              let pw = item.w, ph = item.h, rot = false;
              if (!item.grainLock && ((pw > rm.widthMm && ph <= rm.widthMm) || (ph > remH && pw <= remH))) { pw = item.h; ph = item.w; rot = true; }
              if (pw <= rm.widthMm && ph <= remH) {
                const sh = { y: usedH, height: ph, cursorX: pw + kerf, remW: Math.max(0, rm.widthMm - pw - kerf) };
                rp.shelves.push(sh); rp.rects.push({ x: 0, y: sh.y, w: pw, h: ph, rotated: rot, label: item.label, code: item.code });
                rp.usedAreaMm2 += item.w * item.h; ok = true;
              }
            }
            if (!ok) remKeep.push(item);
          }
          if (rp.rects.length) {
            const rt = rm.widthMm * rm.heightMm;
            rp.wastePct = Math.max(0, Math.round(((rt - rp.usedAreaMm2) / rt) * 1000) / 10);
            matPlates.push(rp);
            items = remKeep;
          }
        }
        if (!items.length) { plates.push(...matPlates); continue; }
      }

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
        if (trimMm > 0) {
          pl.trimMm = trimMm; pl.width = rawPW; pl.height = rawPH;
          for (const r of pl.rects) { r.x += trimMm; r.y += trimMm; }
          for (const sh of pl.shelves) { sh.y += trimMm; sh.cursorX += trimMm; }
        }
        const total = rawPW * rawPH;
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
        dxf.addLayer('ACIKLIKLAR', Colors.Green, 'Continuous');
        dxf.addLayer('KIRISLER', Colors.Yellow, 'Dashed');
        dxf.addLayer('ALT_MODULLER', Colors.Blue, 'Continuous');
        dxf.addLayer('UST_MODULLER', Colors.Cyan, 'Dashed');
        dxf.addLayer('TEZGAH', Colors.Green, 'Continuous');
        dxf.addLayer('TESISAT', Colors.Magenta, 'Continuous');
        dxf.addLayer('MAHAL_ETIKET', Colors.White, 'Continuous');
        dxf.addLayer('OLCULER', Colors.Red, 'Continuous');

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
          for (const cu of ct.cutouts || []) {
            const cw = (cu.cutW || 560) / 2, cd = (cu.cutD || 430) / 2, u0 = cu.uCenter || 0, v0 = cu.vCenter || ct.d / 2;
            addClosedPoly('TEZGAH', [tr(u0 - cw, v0 - cd), tr(u0 + cw, v0 - cd), tr(u0 + cw, v0 + cd), tr(u0 - cw, v0 + cd)]);
          }
        }
        for (const op of project.openings || []) {
          const wall = (project.walls || []).find((w) => w.id === op.wallId);
          if (!wall) continue;
          const wm = global.ADekoGeometry.wallMetrics(wall), ht = (wall.thickness || 150) / 2;
          const s = op.offsetMm || 0, e = s + (op.widthMm || 0);
          const pt = (a, nOff) => ({ x: wall.x1 + wm.tx * a + wm.nx * nOff, y: wall.y1 + wm.ty * a + wm.ny * nOff });
          addClosedPoly('ACIKLIKLAR', [pt(s, ht), pt(e, ht), pt(e, -ht), pt(s, -ht)]);
          dxf.addText(point3d(pt((s + e) / 2, 0).x, -pt((s + e) / 2, 0).y, 0), 40, op.type === 'door' ? 'KAPI' : 'PEN');
        }
        for (const sd of project.solids || []) {
          if (Array.isArray(sd.profile) && sd.profile.length >= 3) addClosedPoly('KIRISLER', sd.profile);
          else if (sd.w > 0 && sd.d > 0) addClosedPoly('KIRISLER', [{ x: sd.x, y: sd.y }, { x: sd.x + sd.w, y: sd.y }, { x: sd.x + sd.w, y: sd.y + sd.d }, { x: sd.x, y: sd.y + sd.d }]);
        }
        for (const r of project.rooms || []) {
          if (!r.centroid) continue;
          dxf.setCurrentLayerName('MAHAL_ETIKET');
          dxf.addText(point3d(r.centroid.x, -r.centroid.y, 0), 75, `${r.name || 'Mahal'}${r.netAreaM2 != null ? ` (${r.netAreaM2} m2)` : ''}`);
        }
        for (const dm of project.dimensions || []) {
          dxf.setCurrentLayerName('OLCULER');
          dxf.addLine(point3d(dm.x1, -dm.y1, 0), point3d(dm.x2, -dm.y2, 0));
          const dist = Math.round(Math.hypot(dm.x2 - dm.x1, dm.y2 - dm.y1));
          dxf.addText(point3d((dm.x1 + dm.x2) / 2, -((dm.y1 + dm.y2) / 2), 0), 45, String(dist));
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
        dxf.addLayer('CAD_2D', Colors.Blue, 'Continuous');
        for (const ent of project.cadEntities || []) {
          dxf.setCurrentLayerName('CAD_2D');
          if (ent.type === 'line') {
            dxf.addLine(point3d(ent.x1, -ent.y1, 0), point3d(ent.x2, -ent.y2, 0));
          } else if (ent.type === 'rect') {
            addClosedPoly('CAD_2D', [
              { x: ent.x1, y: ent.y1 }, { x: ent.x2, y: ent.y1 },
              { x: ent.x2, y: ent.y2 }, { x: ent.x1, y: ent.y2 }
            ]);
          } else if (ent.type === 'circle') {
            dxf.addCircle(point3d(ent.cx, -ent.cy, 0), ent.r);
          } else if (ent.type === 'polyline' && Array.isArray(ent.points) && ent.points.length >= 2) {
            dxf.addLWPolyline(ent.points.map((p) => ({ point: point2d(p.x, -p.y) })), { flags: ent.closed ? LWPolylineFlags.Closed : 0 });
          } else if (ent.type === 'text') {
            dxf.addText(point3d(ent.x, -ent.y, 0), ent.sizeMm || 120, ent.text || '');
          } else if (ent.type === 'block' && global.BudekaCadBlocks?.getWorldPrimitives) {
            for (const p of global.BudekaCadBlocks.getWorldPrimitives(ent)) {
              if (p.type === 'line') dxf.addLine(point3d(p.x1, -p.y1, 0), point3d(p.x2, -p.y2, 0));
              else if (p.type === 'circle') dxf.addCircle(point3d(p.cx, -p.cy, 0), p.r);
              else if (p.type === 'polyline' && Array.isArray(p.points) && p.points.length >= 2) {
                dxf.addLWPolyline(p.points.map((q) => ({ point: point2d(q.x, -q.y) })), { flags: p.closed ? LWPolylineFlags.Closed : 0 });
              } else if (p.type === 'text') {
                dxf.addText(point3d(p.x, -p.y, 0), p.sizeMm || 80, p.text || '');
              }
            }
          }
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
      for (const cu of ct.cutouts || []) {
        const cw = (cu.cutW || 560) / 2, cd = (cu.cutD || 430) / 2, u0 = cu.uCenter || 0, v0 = cu.vCenter || ct.d / 2;
        addPoly('TEZGAH', [tr(u0 - cw, v0 - cd), tr(u0 + cw, v0 - cd), tr(u0 + cw, v0 + cd), tr(u0 - cw, v0 + cd)]);
      }
    }
    for (const op of project.openings || []) {
      const wall = (project.walls || []).find((w) => w.id === op.wallId);
      if (!wall) continue;
      const wm = global.ADekoGeometry.wallMetrics(wall), ht = (wall.thickness || 150) / 2;
      const s = op.offsetMm || 0, e = s + (op.widthMm || 0);
      const pt = (a, nOff) => ({ x: wall.x1 + wm.tx * a + wm.nx * nOff, y: wall.y1 + wm.ty * a + wm.ny * nOff });
      addPoly('ACIKLIKLAR', [pt(s, ht), pt(e, ht), pt(e, -ht), pt(s, -ht)]);
    }
    for (const sd of project.solids || []) {
      if (Array.isArray(sd.profile) && sd.profile.length >= 3) addPoly('KIRISLER', sd.profile);
      else if (sd.w > 0 && sd.d > 0) addPoly('KIRISLER', [{ x: sd.x, y: sd.y }, { x: sd.x + sd.w, y: sd.y }, { x: sd.x + sd.w, y: sd.y + sd.d }, { x: sd.x, y: sd.y + sd.d }]);
    }
    for (const r of project.rooms || []) {
      if (r.centroid) addText('MAHAL_ETIKET', r.centroid.x, r.centroid.y, `${r.name || 'Mahal'}${r.netAreaM2 != null ? ` (${r.netAreaM2} m2)` : ''}`, 75);
    }
    for (const dm of project.dimensions || []) {
      addLine('OLCULER', dm.x1, dm.y1, dm.x2, dm.y2);
      addText('OLCULER', (dm.x1 + dm.x2) / 2, (dm.y1 + dm.y2) / 2, String(Math.round(Math.hypot(dm.x2 - dm.x1, dm.y2 - dm.y1))), 45);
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
    const blocks = (parsed && parsed.blocks) || {};
    const rawSegs = [];
    const rawBoxes = [];

    const collectEntity = (ent, ox, oy, sx, sy, rotRad) => {
      const cosR = Math.cos(rotRad || 0);
      const sinR = Math.sin(rotRad || 0);
      const txPt = (px, py) => {
        const lx = px * (sx || 1);
        const ly = py * (sy || 1);
        return { x: (ox || 0) + lx * cosR - ly * sinR, y: -((oy || 0) + lx * sinR + ly * cosR) };
      };
      if (ent.type === 'LINE' && ent.vertices && ent.vertices.length >= 2) {
        const p0 = txPt(ent.vertices[0].x, ent.vertices[0].y);
        const p1 = txPt(ent.vertices[1].x, ent.vertices[1].y);
        rawSegs.push({ x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y, layer: ent.layer || '0' });
      } else if ((ent.type === 'LWPOLYLINE' || ent.type === 'POLYLINE') && ent.vertices && ent.vertices.length >= 2) {
        const pts = ent.vertices.map((v) => txPt(v.x, v.y));
        const closed = !!ent.shape || !!ent.closed;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const v of pts) {
          if (v.x < minX) minX = v.x;
          if (v.y < minY) minY = v.y;
          if (v.x > maxX) maxX = v.x;
          if (v.y > maxY) maxY = v.y;
        }
        const bw = maxX - minX;
        const bh = maxY - minY;
        if (closed && pts.length >= 4 && bw > 0 && bh > 0 && String(ent.layer || '').toUpperCase().includes('KOLON')) {
          rawBoxes.push({ x: (minX + maxX) / 2, y: (minY + maxY) / 2, w: bw, d: bh });
        } else {
          for (let i = 0; i < pts.length - 1; i++) {
            rawSegs.push({ x1: pts[i].x, y1: pts[i].y, x2: pts[i + 1].x, y2: pts[i + 1].y, layer: ent.layer || '0' });
          }
          if (closed && pts.length > 2) {
            const last = pts[pts.length - 1];
            rawSegs.push({ x1: last.x, y1: last.y, x2: pts[0].x, y2: pts[0].y, layer: ent.layer || '0' });
          }
        }
      } else if (ent.type === 'INSERT' && ent.name && blocks[ent.name]?.entities && ent.position) {
        const bRot = ((ent.rotation || 0) * Math.PI) / 180;
        for (const sub of blocks[ent.name].entities) {
          collectEntity(sub, ent.position.x, ent.position.y, ent.xScale || 1, ent.yScale || 1, bRot);
        }
      }
    };

    for (const ent of entities) collectEntity(ent, 0, 0, 1, 1, 0);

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
    const insUnits = Number(parsed?.header?.$INSUNITS || 0);
    const span = Math.max(maxX - minX, maxY - minY);
    const scale = insUnits === 4 ? 1 : (insUnits === 5 ? 10 : (insUnits === 6 ? 1000 : (span > 0 && span < 60 ? 1000 : (span < 1200 ? 10 : 1))));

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
