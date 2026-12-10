/**
 * BUDEKA CAD/CAM — AdekoCAM CNC Delik, Arkalık Kanalı, MPR/CIX/G-Code Post-Processor, Kesim Sırası & Fire Stoğu
 */
(function (global) {
  'use strict';

  const REMNANT_KEY = 'BUDEKA_REMNANTS_V1';

  /**
   * Bir kesim parçası için gerçek CNC delik (minifiks, kavelye, System-32 raf, 35mm tas menteşe, kulp) ve kanal verisi üretir.
   */
  function generateBoardCNC(part) {
    const L = part.lengthMm;
    const W = part.widthMm;
    const T = part.thickness || 18;
    const holes = [];
    const grooves = [];

    const name = (part.partName || '').toLowerCase();

    const cv = part.cncVars || null;
    const computeYPts = () => {
      if (!cv) return [Math.min(60, Math.round(W * 0.16)), Math.round(W / 2), Math.max(W - 60, Math.round(W * 0.84))];
      const cOff = Math.max(25, Math.min(120, Number(cv.c) || 50));
      const eStep = Math.max(45, Number(cv.e) || 150);
      if (W <= 2 * cOff + 20) return [Math.round(W / 2)];
      const span = W - 2 * cOff;
      const intervals = Math.max(1, Math.ceil(span / eStep));
      const pts = [];
      for (let i = 0; i <= intervals; i++) {
        pts.push(Math.round((cOff + (span * i) / intervals) * 10) / 10);
      }
      return pts;
    };

    if (part.group === 'body' && (name.includes('dikme') || name.includes('bölme'))) {
      // System-32 Raf Pimi Delikleri (a = 32mm adım, b = 37mm ön ofset)
      const step = cv ? Math.max(16, Number(cv.a) || 32) : 32;
      const frontB = cv ? Math.max(20, Number(cv.b) || 37) : 37;
      const drillDepth = cv ? Math.min(T - 2, Math.abs(Number(cv.h) || 13.5)) : 13.5;
      const startX = Math.max(96, Math.round(L * 0.22));
      const endX = Math.min(L - 96, Math.round(L * 0.78));
      for (let x = startX; x <= endX; x += step) {
        holes.push({ x, y: frontB, d: 5, depth: 12, face: 'TOP', kind: 'Raf Pimi (Sys-32)' });
        holes.push({ x, y: Math.max(80, W - 55), d: 5, depth: 12, face: 'TOP', kind: 'Raf Pimi (Sys-32)' });
      }
      // Alt/Üst Minifiks + Kavelye (adekoCAM 'e' parametresi küçüldükçe bağlantı deliği sayısı artar!)
      const yPts = computeYPts();
      for (const y of yPts) {
        holes.push({ x: 34, y, d: 15, depth: drillDepth, face: 'TOP', kind: 'Minifiks Eksantrik' });
        holes.push({ x: L - 34, y, d: 15, depth: drillDepth, face: 'TOP', kind: 'Minifiks Eksantrik' });
        holes.push({ x: 9, y, d: 8, depth: 12, face: 'TOP', kind: 'Kavelye' });
        holes.push({ x: L - 9, y, d: 8, depth: 12, face: 'TOP', kind: 'Kavelye' });
      }
      // Çekmece Rayı Kılavuz Delikleri (Ø5mm System-32 Tandem Ray Sırası)
      if ((part.drawerCount || 0) > 0 && !name.includes('çekmece') && W >= 260) {
        const dc = Math.min(6, part.drawerCount);
        const stepH = L / dc;
        const rayYs = [37, 165, 293, 421].filter((yy) => yy <= W - 30);
        for (let dIdx = 0; dIdx < dc; dIdx++) {
          const rx = Math.max(42, Math.min(L - 42, Math.round(38 + dIdx * stepH)));
          for (const ry of rayYs) {
            holes.push({ x: rx, y: ry, d: 5, depth: 12, face: 'TOP', kind: `Tandem Ray Kılavuzu (Çekmece ${dIdx + 1})` });
          }
        }
      }
      // ADeko 22 Arkalık Kanalı / Faturası (Kanallı: D içeride kanal; Faturalı: arka kenarda L-fatura; Çakma: kanalsız)
      if (!name.includes('çekmece')) {
        const bType = part.carcassBackType || 'kanalli';
        if (bType === 'kanalli') {
          const inset = part.backInsetMm != null ? Number(part.backInsetMm) : 14;
          const bThick = Number(part.backThickMm) || 8;
          const gDepth = Math.min(T - 4, Number(part.backGrooveMm) || 8);
          const yCenter = Math.max(8, inset + bThick / 2);
          if (yCenter + (bThick + 1) / 2 <= W) {
            grooves.push({ x1: 0, y1: yCenter, x2: L, y2: yCenter, width: bThick + 1, depth: gDepth, kind: 'Arkalık Freze Kanalı (Kanallı)' });
          }
        } else if (bType === 'faturali') {
          const bThick = Number(part.backThickMm) || 8;
          const gDepth = Math.min(T - 4, Number(part.backGrooveMm) || 8);
          const yF = Math.max(5, Math.ceil((bThick + 1) / 2));
          if (yF + (bThick + 1) / 2 <= W) {
            grooves.push({ x1: 0, y1: yF, x2: L, y2: yF, width: bThick + 1, depth: gDepth, kind: 'Arkalık Kenar Faturası (Faturalı)' });
          }
        }
      }
    } else if (part.group === 'body' && name.includes('tabla')) {
      // Yatay kenar kavelye & minifiks saplama delikleri (X=0 ve X=L kenar kalınlığında)
      const yPts = computeYPts();
      for (const y of yPts) {
        holes.push({ x: 0, y, z: T / 2, d: 8, depth: 24, face: 'EDGE_L', kind: 'Yatay Kavelye/Saplama' });
        holes.push({ x: L, y, z: T / 2, d: 8, depth: 24, face: 'EDGE_R', kind: 'Yatay Kavelye/Saplama' });
      }
    } else if (part.group === 'door') {
      // 35 mm Tas Menteşe Yuvaları (kenardan 21.5 mm)
      if (!name.includes('çekmece') && !name.includes('sürgü') && !name.includes('kalkar')) {
        const hingeCount = L > 1400 ? 4 : (L > 850 ? 3 : 2);
        for (let i = 0; i < hingeCount; i++) {
          const hx = hingeCount === 1
            ? L / 2
            : Math.round(95 + (i / (hingeCount - 1)) * (L - 190));
          holes.push({ x: hx, y: 21.5, d: 35, depth: 12.5, face: 'TOP', kind: '35mm Tas Menteşe' });
          holes.push({ x: hx - 22.5, y: 31, d: 3, depth: 10, face: 'TOP', kind: 'Menteşe Vidası' });
          holes.push({ x: hx + 22.5, y: 31, d: 3, depth: 10, face: 'TOP', kind: 'Menteşe Vidası' });
        }
        // Kulp vidaları (karşı kenardan 35 mm)
        const handleCenterX = L > 1000 ? Math.round(L * 0.5) : Math.max(120, L - 140);
        holes.push({ x: handleCenterX - 80, y: Math.max(35, W - 35), d: 5, depth: T, face: 'TOP', kind: 'Kulp Deliği (160mm)' });
        holes.push({ x: handleCenterX + 80, y: Math.max(35, W - 35), d: 5, depth: T, face: 'TOP', kind: 'Kulp Deliği (160mm)' });
      } else if (name.includes('çekmece')) {
        // Çekmece önü kulp + ray/kasa bağlantısı
        holes.push({ x: Math.round(L / 2), y: Math.max(25, W / 2 - 80), d: 5, depth: T, face: 'TOP', kind: 'Çekmece Kulp Deliği' });
        holes.push({ x: Math.round(L / 2), y: Math.min(W - 25, W / 2 + 80), d: 5, depth: T, face: 'TOP', kind: 'Çekmece Kulp Deliği' });
      }
      // CNC Göbek / Çerçeve Freze Bıçak Yolu (Shaker / Klasik1 / Derzli Kapak — Madde 6)
      if ((part.doorProfileRouted || /CNC Kapak|Shaker|Derzli|KLAS/i.test((part.partName || '') + ' ' + (part.material || ''))) && L >= 220 && W >= 200) {
        const mOff = 58;
        grooves.push(
          { x1: mOff, y1: mOff, x2: L - mOff, y2: mOff, width: 10, depth: 5.5, kind: 'CNC Kapak Göbek Frezesi (Alt)' },
          { x1: L - mOff, y1: mOff, x2: L - mOff, y2: W - mOff, width: 10, depth: 5.5, kind: 'CNC Kapak Göbek Frezesi (Sağ)' },
          { x1: L - mOff, y1: W - mOff, x2: mOff, y2: W - mOff, width: 10, depth: 5.5, kind: 'CNC Kapak Göbek Frezesi (Üst)' },
          { x1: mOff, y1: W - mOff, x2: mOff, y2: mOff, width: 10, depth: 5.5, kind: 'CNC Kapak Göbek Frezesi (Sol)' }
        );
      }
    }

    return {
      partKey: `${part.moduleCode}_${part.partName}_${L}x${W}`,
      lengthMm: L,
      widthMm: W,
      thickness: T,
      holes,
      grooves
    };
  }

  /**
   * Homag WoodWOP (.mpr) CNC Programı Üretici
   */
  function exportHomagMPR(part) {
    const cnc = generateBoardCNC(part);
    const lines = [
      '[H',
      'VERSION="4.0 Alpha"',
      `OP="0"`,
      `BSX=${cnc.lengthMm}`,
      `BSY=${cnc.widthMm}`,
      `BSZ=${cnc.thickness}`,
      'KM="BUDEKA AdekoCAM Otomatik Cikti"',
      ''
    ];
    for (const h of cnc.holes) {
      if (h.face === 'TOP') {
        lines.push('<102 \\BohrVert\\', `XA="${h.x.toFixed(1)}"`, `YA="${h.y.toFixed(1)}"`, `BM="LS"`, `TI="${h.depth.toFixed(1)}"`, `DU="${h.d.toFixed(1)}"`, '');
      } else {
        lines.push('<103 \\BohrHoriz\\', `XA="${h.x.toFixed(1)}"`, `YA="${h.y.toFixed(1)}"`, `ZA="${(h.z || 9).toFixed(1)}"`, `TI="${h.depth.toFixed(1)}"`, `DU="${h.d.toFixed(1)}"`, `BM="${h.face === 'EDGE_L' ? 'XP' : 'XM'}"`, '');
      }
    }
    for (const g of cnc.grooves) {
      lines.push('<109 \\Nuten\\', `XA="${g.x1}"`, `YA="${g.y1}"`, `XE="${g.x2}"`, `YE="${g.y2}"`, `NB="${g.width}"`, `TI="${g.depth}"`, '');
    }
    lines.push('!');
    return lines.join('\r\n');
  }

  /**
   * Biesse Works (.cix) CNC Programı Üretici
   */
  function exportBiesseCIX(part) {
    const cnc = generateBoardCNC(part);
    const out = [
      'BEGIN ID CID3',
      '  REL= 5.0',
      'END ID',
      '',
      'BEGIN MAINDATA',
      `  LPX=${cnc.lengthMm.toFixed(2)}`,
      `  LPY=${cnc.widthMm.toFixed(2)}`,
      `  LPZ=${cnc.thickness.toFixed(2)}`,
      '  ORLST="1"',
      'END MAINDATA',
      ''
    ];
    cnc.holes.filter((h) => h.face === 'TOP').forEach((h, i) => {
      out.push(`BEGIN MACRO`, `  NAME=BG`, `  PARAM,NAME=ID,VALUE="H${i + 1}"`, `  PARAM,NAME=SIDE,VALUE=0`, `  PARAM,NAME=X,VALUE=${h.x.toFixed(2)}`, `  PARAM,NAME=Y,VALUE=${h.y.toFixed(2)}`, `  PARAM,NAME=DP,VALUE=${h.depth.toFixed(2)}`, `  PARAM,NAME=DIA,VALUE=${h.d.toFixed(2)}`, `END MACRO`, '');
    });
    cnc.holes.filter((h) => h.face !== 'TOP').forEach((h, i) => {
      const side = h.face === 'EDGE_L' ? 3 : 4;
      out.push(`BEGIN MACRO`, `  NAME=BH`, `  PARAM,NAME=ID,VALUE="EH${i + 1}"`, `  PARAM,NAME=SIDE,VALUE=${side}`, `  PARAM,NAME=X,VALUE=${h.x.toFixed(2)}`, `  PARAM,NAME=Y,VALUE=${h.y.toFixed(2)}`, `  PARAM,NAME=Z,VALUE=${(h.z || 9).toFixed(2)}`, `  PARAM,NAME=DP,VALUE=${h.depth.toFixed(2)}`, `  PARAM,NAME=DIA,VALUE=${h.d.toFixed(2)}`, `END MACRO`, '');
    });
    cnc.grooves.forEach((g, i) => {
      out.push(`BEGIN MACRO`, `  NAME=CUT_G`, `  PARAM,NAME=ID,VALUE="G${i + 1}"`, `  PARAM,NAME=X,VALUE=${g.x1}`, `  PARAM,NAME=Y,VALUE=${g.y1}`, `  PARAM,NAME=XE,VALUE=${g.x2}`, `  PARAM,NAME=YE,VALUE=${g.y2}`, `  PARAM,NAME=DP,VALUE=${g.depth}`, `  PARAM,NAME=T,VALUE=${g.width}`, `END MACRO`, '');
    });
    return out.join('\r\n');
  }

  /**
   * Standart ISO G-Code (.nc) Router Kesim + Delik Programı (G41 Telafi & Spindle Opsiyonlu)
   */
  function exportISOGCode(part, opts) {
    const cfg = Object.assign({ spindleRpm: 18000, feedCut: 3200, feedPlunge: 900, toolComp: true, toolDiaMm: 8 }, opts || {});
    const cnc = generateBoardCNC(part);
    const out = [
      `%`,
      `(BUDEKA CNC - ${part.moduleCode} ${part.partName} ${cnc.lengthMm}x${cnc.widthMm}x${cnc.thickness}mm)`,
      `G21 G90 G17`,
      `T1 M06 (5MM / SYSTEM-32 & DELIK)`,
      `S${cfg.spindleRpm} M03`,
      `G00 Z25.0`
    ];
    for (const h of cnc.holes.filter((x) => x.face === 'TOP')) {
      out.push(`( ${h.kind} D${h.d}mm )`);
      out.push(`G00 X${h.x.toFixed(2)} Y${h.y.toFixed(2)}`);
      out.push(`G01 Z-${h.depth.toFixed(2)} F${cfg.feedPlunge}`);
      out.push(`G00 Z15.0`);
    }
    for (const h of cnc.holes.filter((x) => x.face !== 'TOP')) {
      out.push(`(YATAY KENAR DELIK [AGREGA/YAN DELME GEREKLI]: ${h.kind} Yuz=${h.face} X=${h.x.toFixed(1)} Y=${h.y.toFixed(1)} Z=${(h.z || 9).toFixed(1)} D=${h.d} Der=${h.depth})`);
    }
    for (const g of cnc.grooves) {
      out.push(`( ${g.kind} )`);
      out.push(`G00 X${g.x1.toFixed(2)} Y${g.y1.toFixed(2)}`);
      out.push(`G01 Z-${g.depth.toFixed(2)} F1200`);
      out.push(`G01 X${g.x2.toFixed(2)} Y${g.y2.toFixed(2)} F2600`);
      out.push(`G00 Z25.0`);
    }
    const compStart = cfg.toolComp ? `G41 D1 ` : '';
    const compEnd = cfg.toolComp ? `G40 ` : '';
    out.push(
      `(CEVRE KONTUR KESIMI - T2 ${cfg.toolDiaMm}MM FREZE)`,
      `T2 M06`,
      `G00 X-12.00 Y-12.00`,
      `${compStart}G01 X0.00 Y0.00 F${cfg.feedPlunge}`,
      `G01 Z-${cnc.thickness.toFixed(2)} F${cfg.feedPlunge}`,
      `G01 X${cnc.lengthMm.toFixed(2)} Y0.00 F${cfg.feedCut}`,
      `G01 X${cnc.lengthMm.toFixed(2)} Y${cnc.widthMm.toFixed(2)}`,
      `G01 X0.00 Y${cnc.widthMm.toFixed(2)}`,
      `G01 X0.00 Y0.00`,
      `${compEnd}G00 Z35.0`,
      `M05`,
      `M30`,
      `%`
    );
    return out.join('\n');
  }

  /**
   * CNC Takım Yolu Simülasyonu (Rapid G00 + Delik + Kanal + Kontur + Tahmini İşleme Süresi)
   */
  function buildToolpathPreview(part, opts) {
    const cfg = Object.assign({ feedCut: 3200, feedPlunge: 900, rapidRate: 12000 }, opts || {});
    const cnc = generateBoardCNC(part);
    const segments = [];
    let cx = 0, cy = 0;
    let rapidDist = 0, cutDist = 0;

    for (const h of cnc.holes.filter((x) => x.face === 'TOP')) {
      const rd = Math.hypot(h.x - cx, h.y - cy);
      rapidDist += rd;
      segments.push({ mode: 'rapid', x1: cx, y1: cy, x2: h.x, y2: h.y, label: h.kind });
      cutDist += h.depth * 2;
      segments.push({ mode: 'drill', x: h.x, y: h.y, d: h.d, depth: h.depth, label: h.kind });
      cx = h.x; cy = h.y;
    }
    for (const g of cnc.grooves) {
      rapidDist += Math.hypot(g.x1 - cx, g.y1 - cy);
      segments.push({ mode: 'rapid', x1: cx, y1: cy, x2: g.x1, y2: g.y1 });
      const gd = Math.hypot(g.x2 - g.x1, g.y2 - g.y1);
      cutDist += gd;
      segments.push({ mode: 'groove', x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2, width: g.width, label: g.kind });
      cx = g.x2; cy = g.y2;
    }
    const L = cnc.lengthMm, W = cnc.widthMm;
    rapidDist += Math.hypot(cx, cy);
    segments.push({ mode: 'rapid', x1: cx, y1: cy, x2: 0, y2: 0 });
    const contourPts = [[0, 0], [L, 0], [L, W], [0, W], [0, 0]];
    for (let i = 0; i < 4; i++) {
      const a = contourPts[i], b = contourPts[i + 1];
      cutDist += Math.hypot(b[0] - a[0], b[1] - a[1]);
      segments.push({ mode: 'contour', x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
    }
    const estSeconds = Math.max(4, Math.round((rapidDist / cfg.rapidRate) * 60 + (cutDist / cfg.feedCut) * 60 + cnc.holes.length * 0.6));
    return {
      cnc,
      segments,
      rapidMm: Math.round(rapidDist),
      cutMm: Math.round(cutDist),
      estSeconds
    };
  }

  function exportBatchGCode(parts, opts) {
    return (parts || []).map((p, idx) => `(=== PARCA ${idx + 1}: ${p.moduleCode} ${p.partName} ===)\n${exportISOGCode(p, opts)}`).join('\n\n');
  }

  /**
   * 2D Plaka için Operatör Giyotin Kesim Sırası
   */
  function buildGuillotineSteps(plate) {
    if(plate.engine==='MaxRectsPacker')return ['Bu yerleşim giyotin kesim sırası olarak doğrulanmadı. CNC/manuel kesim öncesi operatör onayı gerekir.'];
    const steps = [];
    let stepNo = 1;
    if (plate.trimMm > 0) {
      steps.push(`Adım ${stepNo++}: Plaka Dört Kenar Tıraşlama (Trim = ${plate.trimMm} mm · Testere Payı düşülmüş net gönye referansı)`);
    }
    for (const sh of plate.shelves || []) {
      const yEnd = sh.y + sh.height;
      steps.push(`Adım ${stepNo++}: Yatay Boy Kesim Y = ${Math.round(yEnd)} mm şerit ayır (Net Şerit: ${Math.round(sh.height)} mm)`);
      const rowRects = (plate.rects || []).filter((r) => Math.abs(r.y - sh.y) < 2);
      for (const r of rowRects) {
        steps.push(`Adım ${stepNo++}: Baş Kesim X = ${Math.round(r.x + r.w)} mm → ${r.code} (${r.w}×${r.h} mm${r.rotated ? ' · 90° Çevrili' : ' · Su Yolu Kilitli'})`);
      }
    }
    return steps;
  }

  /**
   * SCM Xilog Plus (.xxl) CNC Programı Üretici (Madde 6)
   */
  function exportSCMXXL(part) {
    const cnc = generateBoardCNC(part);
    const lines = [
      `H DX=${cnc.lengthMm.toFixed(1)} DY=${cnc.widthMm.toFixed(1)} DZ=${cnc.thickness.toFixed(1)} -AB C=0 T=0 R=1 *MM /"BUDEKA_ADEKOCAM"`,
      `; PARCA: ${part.moduleCode} - ${part.partName}`
    ];
    for (const h of cnc.holes) {
      if (h.face === 'TOP') {
        lines.push(`XB X=${h.x.toFixed(1)} Y=${h.y.toFixed(1)} Z=${h.depth.toFixed(1)} D=${h.d.toFixed(1)} R=1 T=101`);
      } else {
        const side = h.face === 'EDGE_L' ? 3 : 4;
        lines.push(`XH X=${h.x.toFixed(1)} Y=${h.y.toFixed(1)} Z=${(h.z || 9).toFixed(1)} P=${h.depth.toFixed(1)} D=${h.d.toFixed(1)} F=${side}`);
      }
    }
    for (const g of cnc.grooves) {
      lines.push(`XG0 X=${g.x1.toFixed(1)} Y=${g.y1.toFixed(1)} Z=${g.depth.toFixed(1)} E=1 T=109`);
      lines.push(`XG1 X=${g.x2.toFixed(1)} Y=${g.y2.toFixed(1)} Z=${g.depth.toFixed(1)}`);
    }
    lines.push('N X=0 Y=0');
    return lines.join('\n');
  }

  const MACHINE_PROFILES = {
    homag_mpr: { id: 'homag_mpr', name: 'Homag / Weeke WoodWOP 5.0 (.mpr)', maxX: 3660, maxY: 2100, maxZ: 60, ext: 'mpr', horizontalHead: true },
    biesse_cix: { id: 'biesse_cix', name: 'Biesse Rover Works (.cix)', maxX: 3660, maxY: 2100, maxZ: 60, ext: 'cix', horizontalHead: true },
    scm_xxl: { id: 'scm_xxl', name: 'SCM Morbidelli Xilog Plus (.xxl)', maxX: 3660, maxY: 2100, maxZ: 60, ext: 'xxl', horizontalHead: true },
    iso_gcode: { id: 'iso_gcode', name: '3-Eksen Nesting Router ISO G-Code (.nc)', maxX: 3660, maxY: 2100, maxZ: 50, ext: 'nc', horizontalHead: false }
  };

  function verifyMachineProfile(part, profileId) {
    const prof = MACHINE_PROFILES[profileId];
    if (!prof) return inspection(part);
    const c = generateBoardCNC(part);
    const issues = [];
    if (part.customPanel) issues.push('Özel panel bağlantı delikleri doğrulanmadı');
    if (part.note && /Kertme|Eğim/i.test(part.note)) issues.push('Dikdörtgen dışı kesim geometrisi doğrulanmadı');
    if (c.lengthMm > prof.maxX || c.widthMm > prof.maxY || c.thickness > prof.maxZ) {
      issues.push(`Parça ebadı (${c.lengthMm}×${c.widthMm}) makine tablasını (${prof.maxX}×${prof.maxY}) aşıyor`);
    }
    for (const h of c.holes) {
      if (![h.x, h.y, h.d, h.depth].every(Number.isFinite) || h.d <= 0 || h.depth <= 0) {
        issues.push('Geçersiz delik: ' + h.kind); continue;
      }
      if (h.face === 'TOP' && (h.x - h.d / 2 < 0 || h.x + h.d / 2 > c.lengthMm || h.y - h.d / 2 < 0 || h.y + h.d / 2 > c.widthMm || h.depth > c.thickness)) {
        issues.push('Parça sınırını aşan delik: ' + h.kind);
      }
      if (h.face !== 'TOP' && !prof.horizontalHead) {
        issues.push(`${prof.name} yatay kenar delik kafası içermiyor (${h.kind} atlanacak)`);
      }
    }
    for (const r of c.grooves) {
      if (Math.min(r.x1, r.x2) < 0 || Math.max(r.x1, r.x2) > c.lengthMm || Math.min(r.y1, r.y2) - r.width / 2 < 0 || Math.max(r.y1, r.y2) + r.width / 2 > c.widthMm || r.depth > c.thickness) {
        issues.push('Kanal sınırı parça dışına taşıyor: ' + r.kind);
      }
    }
    const hardErrors = issues.filter((x) => !x.includes('atlanacak'));
    return {
      status: hardErrors.length === 0 ? 'VERIFIED_MACHINE_READY' : 'GEOMETRY_REJECTED',
      machineReady: hardErrors.length === 0,
      machineProfile: prof,
      part: { moduleId: part.moduleId, moduleCode: part.moduleCode, partName: part.partName, lengthMm: c.lengthMm, widthMm: c.widthMm, thickness: c.thickness },
      issues,
      proposedHoles: part.customPanel ? [] : c.holes,
      proposedGrooves: part.customPanel ? [] : c.grooves
    };
  }

  /**
   * Artık Parça (Fire Stoğu) Çıkarma & Kalıcı Kayıt
   */
  function extractRemnantsFromPlates(plates) {
    const remnants = [];
    for (const pl of plates) {
      if(pl.engine==='MaxRectsPacker')continue; // no guaranteed free rectangles from arbitrary nesting
      const usedH = (pl.shelves || []).reduce((s, sh) => s + sh.height + 4, 0);
      const tailH = Math.round(pl.height - usedH);
      if (tailH >= 300) {
        remnants.push({
          id: `rem_${pl.plateNo}_tail`,
          materialName: pl.materialName,
          widthMm: pl.width,
          heightMm: tailH,
          areaM2: Math.round((pl.width * tailH) / 10000) / 100,
          sourcePlate: pl.plateNo
        });
      }
      for (const sh of pl.shelves || []) {
        if (sh.remW >= 300 && sh.height >= 300) {
          remnants.push({
            id: `rem_${pl.plateNo}_s${Math.round(sh.y)}`,
            materialName: pl.materialName,
            widthMm: Math.round(sh.remW),
            heightMm: Math.round(sh.height),
            areaM2: Math.round((sh.remW * sh.height) / 10000) / 100,
            sourcePlate: pl.plateNo
          });
        }
      }
    }
    return remnants;
  }

  function loadSavedRemnants() {
    try {
      const raw = global.localStorage.getItem(REMNANT_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch (_e) { return []; }
  }

  function saveRemnantsToStock(remnants) {
    try {
      global.localStorage.setItem(REMNANT_KEY, JSON.stringify(remnants));
    } catch (_e) {}
  }

  function inspection(part){const c=generateBoardCNC(part),issues=['Makine, takım, bağlama ve post işlemci profili doğrulanmadı'];if(part.customPanel)issues.push('Özel panel bağlantı delikleri tasarlanmadı');if(part.note&&/Kertme|Eğim/i.test(part.note))issues.push('Dikdörtgen dışı kesim geometrisi doğrulanmadı');for(const h of c.holes){if(![h.x,h.y,h.d,h.depth].every(Number.isFinite)||h.d<=0||h.depth<=0){issues.push('Geçersiz delik: '+h.kind);continue;}if(h.face==='TOP'&&(h.x-h.d/2<0||h.x+h.d/2>c.lengthMm||h.y-h.d/2<0||h.y+h.d/2>c.widthMm||h.depth>c.thickness))issues.push('Parça sınırını aşan delik: '+h.kind);if(h.face!=='TOP')issues.push('Yatay delik makine ekseni doğrulaması gerekli: '+h.kind);}for(const r of c.grooves){if(![r.x1,r.x2,r.y1,r.y2,r.width,r.depth].every(Number.isFinite)||r.width<=0||r.depth<=0||r.depth>c.thickness||Math.min(r.x1,r.x2)<0||Math.max(r.x1,r.x2)>c.lengthMm||Math.min(r.y1,r.y2)-r.width/2<0||Math.max(r.y1,r.y2)+r.width/2>c.widthMm)issues.push('Kanal sınırı doğrulanmadı: '+r.kind);}return {status:'OPERATOR_REVIEW_ONLY',machineReady:false,part:{moduleId:part.moduleId,moduleCode:part.moduleCode,partName:part.partName,lengthMm:c.lengthMm,widthMm:c.widthMm,thickness:c.thickness},issues:[...new Set(issues)],proposedHoles:part.customPanel?[]:c.holes,proposedGrooves:part.customPanel?[]:c.grooves};}
  global.BUDEKA_CNC = {
    inspection,
    generateBoardCNC,
    exportHomagMPR,
    exportBiesseCIX,
    exportSCMXXL,
    exportISOGCode,
    MACHINE_PROFILES,
    verifyMachineProfile,
    buildToolpathPreview,
    exportBatchGCode,
    buildGuillotineSteps,
    extractRemnantsFromPlates,
    loadSavedRemnants,
    saveRemnantsToStock
  };
})(window);
