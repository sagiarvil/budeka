/**
 * BUDEKA Studio — ADeko 17/22, adekoCAM & SketchUp 2023 Birleşik Çekirdek Motoru
 *
 * Referans Videolardan Birebir Modellenen Sistemler:
 * 1. ADeko 22 Gövde & Arkalık Yapılandırma:
 *    - Kanallı (Grooved: D=16mm içeride, 8mm kanal derinliği, Nuten CNC freze kanalı)
 *    - Faturalı (Rabbeted: 0mm içeride, 8×8mm arka iç L-fatura)
 *    - Çakma (Surface-Nailed: 0mm içeride, kanalsız doğrudan arka kenara çakma)
 *    - Üst / Alt Birleşim (TOP_OVER_SIDE, SIDE_OVER_TOP, MITER_45), Pl. Ayak & Bağlayıcı (Minifiks / Rafix / Kavela)
 * 2. ADeko 17 Otomatik Mutfak & Tesisat (Baca + Gelen/Giden Atık Su) + Alternatif Yerleşim Döngüsü + Katmana/Nesneye Malzeme Atama
 * 3. adekoCAM 5-Sütunlu Kanban (Projeler -> Kesim Planı -> İşler/NC -> Takip/Barkod -> Bitenler),
 *    Ürün Arayüzü (Tip doğrulama + a,b,c,d,e,r,h CNC delik değişkenleri),
 *    Parça Arayüzü ([+] KB kopyalamadan satır çoğaltma + Hafızalı 4-Kenar Bant Kutusu),
 *    Kapak Arayüzü (CNC kapak modelleri) ve Kenar Çizgi Desenli Operatör Barkod Etiketi
 * 4. SketchUp 2023 Modelleme & Çalışma Alanı:
 *    - Birim Dönüştürücü & VCB Ölçü Kutusu (mm / cm / m, "380;300", "*3" çoğaltma, "/3" eşit bölme)
 *    - Push/Pull (2D şekli 3D katıya yükseltme + duvar üzerinde pencere/boşluk açma)
 *    - Tape Measure (Kesikli Yardımcı Rehber Çizgileri - Guides), Sahneler (Scene Tabs),
 *      180 cm İnsan Ölçeği, Instructor (Canlı Araç Rehberi), Model Info (Purge Unused) & Kısayol Yöneticisi
 */
(function (global) {
  'use strict';

  const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;
  const r1 = (v) => Math.round(Number(v) * 10) / 10;

  // ============================================================================
  // 1. BİRİM & SKETCHUP VCB (MEASUREMENTS) MOTORU
  // ============================================================================
  const UNIT_FACTORS = { mm: 1, cm: 10, m: 1000 };

  function toDisplayUnit(mmVal, unit) {
    const u = UNIT_FACTORS[unit] ? unit : 'cm';
    const v = Number(mmVal) || 0;
    if (u === 'mm') return Math.round(v * 10) / 10;
    if (u === 'cm') return Math.round((v / 10) * 100) / 100;
    return Math.round((v / 1000) * 1000) / 1000;
  }

  function fromDisplayUnit(dispVal, unit) {
    const u = UNIT_FACTORS[unit] ? unit : 'cm';
    const num = typeof dispVal === 'string'
      ? Number(dispVal.trim().replace(',', '.'))
      : Number(dispVal);
    if (!Number.isFinite(num)) return NaN;
    return r1(num * UNIT_FACTORS[u]);
  }

  function formatLength(mmVal, unit) {
    const u = UNIT_FACTORS[unit] ? unit : 'cm';
    const d = toDisplayUnit(mmVal, u);
    return `${d} ${u}`;
  }

  /**
   * SketchUp VCB (Ölçüler) sözdizimi çözümleyici:
   * - "*3" veya "3x" veya "x3" -> { kind: 'array_mul', count: 3 }
   * - "/3" -> { kind: 'array_div', count: 3 }
   * - "380;300" veya "380x300" veya "380 300" -> { kind: 'pair', aMm, bMm }
   * - "380;300;270" -> { kind: 'triple', aMm, bMm, cMm }
   * - "75cm" / "750mm" / "2.4m" / "75" -> { kind: 'single', mm }
   */
  function parseVCB(rawInput, defaultUnit) {
    const u = UNIT_FACTORS[defaultUnit] ? defaultUnit : 'cm';
    const raw = String(rawInput == null ? '' : rawInput).trim();
    if (!raw) return null;

    const mulMatch = raw.match(/^(?:[*xX]\s*(\d+)|(\d+)\s*[*xX])$/);
    if (mulMatch) {
      const count = parseInt(mulMatch[1] || mulMatch[2], 10);
      if (count >= 1 && count <= 50) return { kind: 'array_mul', count };
    }
    const divMatch = raw.match(/^\/\s*(\d+)$/);
    if (divMatch) {
      const count = parseInt(divMatch[1], 10);
      if (count >= 2 && count <= 50) return { kind: 'array_div', count };
    }

    const parseToken = (tok) => {
      const m = tok.trim().match(/^([+-]?\d+(?:[.,]\d+)?)\s*(mm|cm|m)?$/i);
      if (!m) return NaN;
      const val = Number(m[1].replace(',', '.'));
      const tokUnit = m[2] ? m[2].toLowerCase() : u;
      return r1(val * UNIT_FACTORS[tokUnit]);
    };

    const sepParts = raw.split(/[;×]/).length > 1
      ? raw.split(/[;×]/)
      : (raw.includes('x') && /\d\s*x\s*\d/i.test(raw) ? raw.split(/x/i) : [raw]);

    if (sepParts.length === 2) {
      const aMm = parseToken(sepParts[0]);
      const bMm = parseToken(sepParts[1]);
      if (Number.isFinite(aMm) && Number.isFinite(bMm)) {
        return { kind: 'pair', aMm, bMm };
      }
    }
    if (sepParts.length === 3) {
      const aMm = parseToken(sepParts[0]);
      const bMm = parseToken(sepParts[1]);
      const cMm = parseToken(sepParts[2]);
      if (Number.isFinite(aMm) && Number.isFinite(bMm) && Number.isFinite(cMm)) {
        return { kind: 'triple', aMm, bMm, cMm };
      }
    }
    const singleMm = parseToken(raw);
    if (Number.isFinite(singleMm)) {
      return { kind: 'single', mm: singleMm };
    }
    return null;
  }

  // ============================================================================
  // 2. ADEKO 22 GÖVDE & ARKALIK AYARLARI MOTORU (KANALLI / FATURALI / ÇAKMA)
  // ============================================================================
  const DEFAULT_CARCASS_CONFIG = {
    bodyForm: 'rect',          // 'rect' | 'corner_l' | 'angled_45' | 'chamfer_front'
    topJoinery: 'SIDE_OVER_TOP',    // 'TOP_OVER_SIDE' | 'SIDE_OVER_TOP' | 'MITER_45'
    bottomJoinery: 'SIDE_OVER_TOP', // 'TOP_OVER_SIDE' | 'SIDE_OVER_TOP' | 'MITER_45'
    backType: 'kanalli',       // 'kanalli' | 'faturali' | 'cakma' | 'yok'
    backThickMm: 8,            // 0.8 cm = 8 mm
    backInsetMm: 16,           // D = 1.6 cm = 16 mm (Kanallı için arka kenardan içerlek mesafesi)
    backGrooveMm: 8,           // Yan/üst/alt dikmeye giren kanal/fatura derinliği (0.8 cm = 8 mm)
    boardThickMm: 18,          // 1.8 cm = 18 mm
    doorThickMm: 18,
    hasLegs: true,             // Pl. ayak: Var / Yok
    legHeightMm: 100,          // Ayak yüksekliği: 10 cm = 100 mm
    connectorType: 'minifix',  // 'minifix' | 'rafix' | 'kavela_vida'
    cncVars: {
      a: 32,    // Sistem-32 raf delik adımı (mm)
      b: 37,    // Ön kenar delik aks mesafesi (mm)
      c: 50,    // Başlangıç/bitiş kenar ofseti (mm)
      d: 32.6,  // Menteşe/bağlantı mesafesi (mm)
      e: 150,   // Minifiks/bağlayıcı maksimum adım aralığı (mm) - adekoCAM videosundaki 'e'
      r: 10,    // Eksantrik/bağlayıcı yarıçap parametresi (mm)
      h: 14     // Delik derinliği (mm)
    }
  };

  function normalizeCarcassConfig(mod, companySettings) {
    const cs = companySettings || {};
    const baseJoin = cs.joineryRule === 'TOP_OVER_SIDE' ? 'TOP_OVER_SIDE' : 'SIDE_OVER_TOP';
    const raw = (mod && mod.carcassConfig) || {};
    const backType = ['kanalli', 'faturali', 'cakma', 'yok'].includes(raw.backType)
      ? raw.backType
      : (mod && mod.hasBack === false ? 'yok' : DEFAULT_CARCASS_CONFIG.backType);
    return {
      bodyForm: raw.bodyForm || (mod && mod.corner === 'L' ? 'corner_l' : 'rect'),
      topJoinery: ['TOP_OVER_SIDE', 'SIDE_OVER_TOP', 'MITER_45'].includes(raw.topJoinery) ? raw.topJoinery : baseJoin,
      bottomJoinery: ['TOP_OVER_SIDE', 'SIDE_OVER_TOP', 'MITER_45'].includes(raw.bottomJoinery) ? raw.bottomJoinery : baseJoin,
      backType,
      backThickMm: Math.max(3, Math.min(18, Number(raw.backThickMm) || 8)),
      backInsetMm: backType === 'kanalli' ? Math.max(8, Math.min(45, raw.backInsetMm != null && raw.backInsetMm !== '' ? Number(raw.backInsetMm) : 16)) : 0,
      backGrooveMm: (backType === 'kanalli' || backType === 'faturali') ? Math.max(4, Math.min(14, raw.backGrooveMm != null && raw.backGrooveMm !== '' ? Number(raw.backGrooveMm) : 8)) : 0,
      boardThickMm: Math.max(12, Math.min(36, Number(raw.boardThickMm) || Number(cs.boardThickMm) || 18)),
      doorThickMm: Math.max(12, Math.min(30, Number(raw.doorThickMm) || 18)),
      hasLegs: raw.hasLegs != null ? !!raw.hasLegs : !!(mod && mod.hasPlinth),
      legHeightMm: Math.max(0, Math.min(250, raw.legHeightMm != null && raw.legHeightMm !== '' ? Number(raw.legHeightMm) : (cs.plinthHeightMm != null ? Number(cs.plinthHeightMm) : 100))),
      connectorType: raw.connectorType || 'minifix',
      cncVars: Object.assign({}, DEFAULT_CARCASS_CONFIG.cncVars, raw.cncVars || {})
    };
  }

  /**
   * ADeko 22 Gövde & Arkalık Kurallarına Göre Kesin Parça Ölçüleri ve 2D Kesit Koordinatları
   */
  function computeCarcassGeometry(mod, companySettings) {
    const cfg = normalizeCarcassConfig(mod, companySettings);
    const W = Number(mod.w) || 600;
    const H = Number(mod.h) || 720;
    const D = Number(mod.d) || 580;
    const T = cfg.boardThickMm;
    const DT = ((mod.doorCount || 0) > 0 || (mod.drawerCount || 0) > 0) && !mod.openShelf ? cfg.doorThickMm : 0;
    const BT = cfg.backType === 'yok' ? 0 : cfg.backThickMm;

    // Çakma arkalıkta arkalık (8mm) yan dikmelerin arkasına çakıldığı için yan dikme derinliği BT kadar kısalır
    // böylece toplam dolap dış derinliği D sabit kalır (ADeko 22 standardı).
    const bodyD = r1(D - DT - (cfg.backType === 'cakma' ? BT : 0));
    const innerW = r1(W - 2 * T);
    const innerH = r1(H - 2 * T);

    // Üst ve Alt birleşim kuralları (Yan dikme boyu ve Alt/Üst tabla boyu)
    const topOver = cfg.topJoinery === 'TOP_OVER_SIDE';
    const botOver = cfg.bottomJoinery === 'TOP_OVER_SIDE';
    const topMiter = cfg.topJoinery === 'MITER_45';
    const botMiter = cfg.bottomJoinery === 'MITER_45';

    const sideH = r1(H - (topOver ? T : 0) - (botOver ? T : 0));
    const topW = r1((topOver || topMiter) ? W : innerW);
    const bottomW = r1((botOver || botMiter) ? W : innerW);

    // Arkalık (8mm) genişlik, yükseklik ve Z konumu (duvar=0 -> ön=bodyD)
    let backW = 0;
    let backH = 0;
    let backZ0 = 0; // Arkalığın arka yüzünün Z koordinatı (0 = duvar yüzü)
    let shelfClearRear = 0; // Arkalık + içerlek payı
    let grooveSpec = null;

    if (cfg.backType === 'kanalli') {
      // Kanallı: Yan/Üst/Alt tablalarda arka kenardan D (backInsetMm) içeride, backGrooveMm derinliğinde kanal (1mm montaj boşluğu)
      const g = cfg.backGrooveMm;
      backW = r1(innerW + 2 * g - 2);
      backH = r1(innerH + 2 * g - 2);
      backZ0 = cfg.backInsetMm;
      shelfClearRear = r1(cfg.backInsetMm + BT);
      grooveSpec = {
        mode: 'groove',
        offsetFromRearMm: cfg.backInsetMm,
        widthMm: BT + 1,
        depthMm: g,
        label: `Kanallı Arkalık (D=${(cfg.backInsetMm / 10).toFixed(1)} cm, Kanal=${(g / 10).toFixed(1)} cm)`
      };
    } else if (cfg.backType === 'faturali') {
      // Faturalı: Arka iç köşede L-fatura (0 içerlek, backGrooveMm binme payı)
      const g = cfg.backGrooveMm;
      backW = r1(innerW + 2 * g - 2);
      backH = r1(innerH + 2 * g - 2);
      backZ0 = 0;
      shelfClearRear = BT;
      grooveSpec = {
        mode: 'rabbet',
        offsetFromRearMm: 0,
        widthMm: BT + 1,
        depthMm: g,
        label: `Faturalı Arkalık (${(BT / 10).toFixed(1)}×${(g / 10).toFixed(1)} cm L-Fatura)`
      };
    } else if (cfg.backType === 'cakma') {
      // Çakma: Gövde arka kenarına dıştan tam boy çakılır (1mm kenar payı)
      backW = r1(W - 2);
      backH = r1(H - 2);
      backZ0 = 0; // Yan dikmeler BT kadar önden başlar (sideZ0 = BT)
      shelfClearRear = BT;
      grooveSpec = {
        mode: 'nailed',
        offsetFromRearMm: 0,
        widthMm: 0,
        depthMm: 0,
        label: `Çakma Arkalık (${(BT / 10).toFixed(1)} cm Dıştan Çakma)`
      };
    }

    const sideZ0 = cfg.backType === 'cakma' ? BT : 0;
    const shelfDepth = r1(Math.max(80, (sideZ0 + bodyD) - shelfClearRear - 18));
    const dividerDepth = r1(Math.max(80, (sideZ0 + bodyD) - shelfClearRear - 4));

    // Bağlayıcı (Minifiks) adedi: adekoCAM 'e' adımına göre bir kenardaki delik sayısı
    const stepE = Math.max(50, Number(cfg.cncVars.e) || 150);
    const offsetC = Math.max(20, Number(cfg.cncVars.c) || 50);
    const connectorsPerJoint = bodyD <= 2 * offsetC
      ? 2
      : Math.max(2, Math.floor((bodyD - 2 * offsetC) / stepE) + 2);

    // 2D Üst Plan Kesit Koordinatları (modül yerel koordinatı: X = -W/2..+W/2, Y = 0..D)
    const planSection = {
      backType: cfg.backType,
      boardT: T,
      sideY0: sideZ0,
      sideY1: r1(sideZ0 + bodyD),
      backRect: cfg.backType === 'yok' ? null : {
        x0: cfg.backType === 'cakma' ? -W / 2 + 1 : (-innerW / 2 - cfg.backGrooveMm + 1),
        width: backW,
        y0: backZ0,
        thickness: BT
      },
      legs: cfg.hasLegs ? [
        { x: -W / 2 + 55, y: sideZ0 + 65, r: 22 },
        { x: W / 2 - 55, y: sideZ0 + 65, r: 22 },
        { x: -W / 2 + 55, y: sideZ0 + bodyD - 65, r: 22 },
        { x: W / 2 - 55, y: sideZ0 + bodyD - 65, r: 22 }
      ] : []
    };

    return {
      cfg,
      W, H, D, T, DT, BT,
      bodyD,
      sideZ0,
      sideH,
      topW,
      bottomW,
      innerW,
      innerH,
      backW,
      backH,
      backZ0,
      shelfDepth,
      dividerDepth,
      connectorsPerJoint,
      grooveSpec,
      planSection
    };
  }

  // ============================================================================
  // 3. ADEKO 17 TESİSAT (BACA & ATIK SU) REFERANSLI OTOMATİK MUTFAK MOTORU
  // ============================================================================
  const DEFAULT_AUTO_KITCHEN_PARAMS = {
    includeFridge: true,
    fridgeWidthMm: 800,
    fridgeSide: 'auto', // 'auto' | 'left' | 'right'
    minSideClearanceMm: 300,
    minSinkStoveDistMm: 600,
    maxFlueOffsetMm: 50,
    doorWindowClearanceMm: 100,
    autoCrown: true,
    underCabinetLed: true,
    autoBacksplash: true,
    autoPlinth: true,
    autoCountertop: true,
    includeAppliances: true
  };

  /**
   * Mevcut odadaki duvarları, kapı/pencereleri ve tesisat noktalarını (Atık Su & Baca/Doğalgaz)
   * analiz ederek 4 farklı ADeko 17 yerleşim alternatifi üretir.
   */
  function generateAutoKitchenAlternatives(project, rawParams) {
    const params = Object.assign({}, DEFAULT_AUTO_KITCHEN_PARAMS, rawParams || {});
    const G = global.ADekoGeometry;
    const WZ = global.ADekoWizards;
    const walls = project.walls || [];
    if (!walls.length) return [];

    // Uygun duvarları uzunluğa ve kapı bulunmamasına göre puanla
    const wallInfos = walls.map((w) => {
      const wm = G.wallMetrics(w);
      const ops = (project.openings || []).filter((o) => o.wallId === w.id);
      const meps = (project.mepPoints || []).filter((m) => m.wallId === w.id);
      const hasDoor = ops.some((o) => o.type === 'door');
      const windowOp = ops.find((o) => o.type === 'window');
      const waterMep = meps.find((m) => m.type === 'water');
      const flueMep = meps.find((m) => m.type === 'flue' || m.type === 'gas');
      return { wall: w, wm, ops, meps, hasDoor, windowOp, waterMep, flueMep };
    }).filter((wi) => wi.wm.len >= 1600);

    if (!wallInfos.length) return [];

    // Birincil duvar: su tesisatı veya penceresi olan ya da kapısız en uzun duvar
    const sortedPrimary = [...wallInfos].sort((a, b) => {
      const scoreA = (a.waterMep ? 2500 : 0) + (a.flueMep ? 1800 : 0) + (!a.hasDoor ? 1500 : 0) + a.wm.len;
      const scoreB = (b.waterMep ? 2500 : 0) + (b.flueMep ? 1800 : 0) + (!b.hasDoor ? 1500 : 0) + b.wm.len;
      return scoreB - scoreA;
    });

    const fillWallRun = (wi, opts) => {
      const { wall, wm, windowOp, waterMep, flueMep, ops } = wi;
      const halfT = (wall.thickness || 150) / 2;
      const ix1 = wall.x1 + wm.nx * halfT;
      const iy1 = wall.y1 + wm.ny * halfT;
      const startPad = opts.startCornerPad || halfT;
      const endPad = opts.endCornerPad || halfT;
      let usableStart = startPad;
      let usableEnd = wm.len - endPad;

      // Kapı varsa kapı kanadı + doorWindowClearanceMm boşluk bırak
      for (const op of ops) {
        if (op.type === 'door') {
          const opStart = op.offsetMm - params.doorWindowClearanceMm;
          const opEnd = op.offsetMm + op.widthMm + params.doorWindowClearanceMm;
          if (opStart - usableStart >= usableEnd - opEnd) {
            usableEnd = Math.min(usableEnd, opStart);
          } else {
            usableStart = Math.max(usableStart, opEnd);
          }
        }
      }

      const span = usableEnd - usableStart;
      if (span < 1200) return [];

      // Su ve Baca hedef merkezleri (pencere altı otomatik su referansı!)
      const targetSinkAlong = waterMep
        ? waterMep.offsetMm
        : (windowOp ? windowOp.offsetMm + windowOp.widthMm / 2 : null);
      const targetStoveAlong = flueMep ? flueMep.offsetMm : null;

      const slots = [];
      let cursor = usableStart;
      const fridgeW = Math.max(600, Math.min(1000, Number(params.fridgeWidthMm) || 800));

      const putFridgeLeft = opts.withFridge && (opts.fridgePos === 'left');
      const putFridgeRight = opts.withFridge && (opts.fridgePos === 'right');
      const reserveRight = putFridgeRight ? fridgeW : 0;

      if (putFridgeLeft && cursor + fridgeW <= usableEnd - 600) {
        slots.push({ cat: 'tall_fridge_80', w: fridgeW, start: cursor, role: 'fridge' });
        cursor += fridgeW;
      }

      const workEnd = usableEnd - reserveRight;
      const remSpan = workEnd - cursor;

      // Alt modülleri su ve baca noktalarına en yakın olacak şekilde diz
      const wantSink = opts.withSink !== false;
      const wantStove = opts.withStove !== false;
      const items = [];
      if (wantSink && remSpan >= 1300) {
        items.push({ cat: 'base_sink_80', w: remSpan >= 2000 ? 800 : 650, role: 'sink' });
        if (params.includeAppliances && remSpan >= 1900) {
          items.push({ cat: 'base_dw_60', w: 600, role: 'dw' });
        }
      }
      if (wantStove && remSpan >= 1200) {
        items.push({ cat: 'base_oven_60', w: 600, role: 'stove' });
      }

      const coreW = items.reduce((s, x) => s + x.w, 0);
      let fillerRem = remSpan - coreW;
      const fillers = [];
      while (fillerRem >= 350) {
        const fw = fillerRem >= 1200 ? 600 : (fillerRem >= 850 ? 800 : (fillerRem >= 600 ? 600 : fillerRem));
        fillers.push({ cat: fw >= 600 ? 'base_3dr_60' : 'base_1d_45', w: Math.min(900, fw), role: 'storage' });
        fillerRem -= Math.min(900, fw);
      }
      if (fillerRem >= 150) {
        fillers.push({ cat: 'base_bottle_20', w: fillerRem, role: 'bottle' });
        fillerRem = 0;
      }

      // Tesisat hizalaması: Su soldaysa evye sola, sağdaysa sağa; aralarında en az 1 depolama modülü (minSinkStoveDistMm)
      let ordered = [];
      const sinkOnRight = targetSinkAlong != null && targetStoveAlong != null
        ? targetSinkAlong > targetStoveAlong
        : !!opts.reverseOrder;

      const sinkGroup = items.filter((x) => x.role === 'sink' || x.role === 'dw');
      const stoveGroup = items.filter((x) => x.role === 'stove');
      if (sinkGroup.length && stoveGroup.length && fillers.length) {
        const midFiller = fillers.shift();
        ordered = sinkOnRight
          ? [...(fillers.slice(0, 1)), ...stoveGroup, midFiller, ...sinkGroup, ...(fillers.slice(1))]
          : [...(fillers.slice(0, 1)), ...sinkGroup, midFiller, ...stoveGroup, ...(fillers.slice(1))];
      } else {
        ordered = sinkOnRight
          ? [...stoveGroup, ...fillers, ...sinkGroup]
          : [...sinkGroup, ...fillers, ...stoveGroup];
      }

      for (const it of ordered) {
        if (cursor + it.w <= workEnd + 2) {
          slots.push({ cat: it.cat, w: r1(it.w), start: cursor, role: it.role });
          cursor += it.w;
        }
      }

      if (putFridgeRight && cursor + fridgeW <= usableEnd + 2) {
        slots.push({ cat: 'tall_fridge_80', w: fridgeW, start: cursor, role: 'fridge' });
        cursor += fridgeW;
      }

      // 3D ve 2D modül nesnelerini üret + pencere çakışmayan yerlere üst dolaplarını koy
      const placed = [];
      for (const sl of slots) {
        const mod = WZ.createModuleFromCatalog(sl.cat, { w: sl.w });
        if (!mod) continue;
        const centerAlong = sl.start + sl.w / 2;
        mod.x = Math.round(ix1 + wm.tx * centerAlong);
        mod.y = Math.round(iy1 + wm.ty * centerAlong);
        mod.rotDeg = wm.angleDeg;
        mod.wallId = wall.id;
        placed.push(mod);

        // Üst dolap kontrolü (buzdolabı veya pencere boşluğu üstüne normal üst dolap koyma!)
        if (sl.role === 'fridge') continue;
        const overlapsWindow = ops.some((o) =>
          o.type === 'window' &&
          sl.start + sl.w > o.offsetMm + 30 &&
          sl.start < o.offsetMm + o.widthMm - 30
        );
        if (overlapsWindow) continue;

        const upperCat = sl.role === 'stove'
          ? 'wall_hood_60'
          : (sl.w >= 700 ? 'wall_lift_80' : (sl.role === 'dw' ? 'wall_glass_60' : 'wall_1d_45'));
        const uMod = WZ.createModuleFromCatalog(upperCat, { w: sl.w });
        if (uMod) {
          uMod.x = mod.x;
          uMod.y = mod.y;
          uMod.rotDeg = wm.angleDeg;
          uMod.wallId = wall.id;
          placed.push(uMod);
        }
      }
      return placed;
    };

    const primary = sortedPrimary[0];
    // Birincil duvara bitişik ikinci duvarı bul (L yerleşim için)
    const secondary = sortedPrimary.find((wi) =>
      wi.wall.id !== primary.wall.id &&
      (Math.hypot(wi.wall.x1 - primary.wall.x2, wi.wall.y1 - primary.wall.y2) < 260 ||
       Math.hypot(wi.wall.x2 - primary.wall.x1, wi.wall.y2 - primary.wall.y1) < 260)
    );
    const tertiary = secondary ? sortedPrimary.find((wi) =>
      wi.wall.id !== primary.wall.id && wi.wall.id !== secondary.wall.id && !wi.hasDoor
    ) : null;

    const fSidePrimary = params.fridgeSide === 'auto' ? 'left' : params.fridgeSide;
    const fSideAlt = fSidePrimary === 'left' ? 'right' : 'left';

    const alternatives = [];

    // Alternatif 1: L-Tipi Tesisat Odaklı Yerleşim (veya tek duvarsa Düz Yerleşim A)
    if (secondary) {
      const m1 = [
        ...fillWallRun(primary, {
          withFridge: params.includeFridge,
          fridgePos: fSidePrimary,
          withSink: true,
          withStove: !secondary.flueMep && !!primary.flueMep,
          endCornerPad: 680
        }),
        ...fillWallRun(secondary, {
          withFridge: false,
          withSink: false,
          withStove: !(!!primary.flueMep && !secondary.flueMep),
          startCornerPad: 680
        })
      ];
      if (m1.length) {
        alternatives.push({
          id: 'alt_l_mep',
          title: 'Alternatif 1 — L-Tipi Tesisat & Ergonomi Yerleşimi',
          summary: `${primary.wall.name || 'D1'} + ${secondary.wall.name || 'D2'} duvarlarında su/baca referanslı çalışma üçgeni (${m1.length} modül)`,
          modules: m1
        });
      }
    }

    // Alternatif 2: Tek Duvar (I-Tipi) Kompakt Dizilim
    const m2 = fillWallRun(primary, {
      withFridge: params.includeFridge,
      fridgePos: fSidePrimary,
      withSink: true,
      withStove: true,
      reverseOrder: false
    });
    if (m2.length) {
      alternatives.push({
        id: 'alt_i_left',
        title: `Alternatif ${alternatives.length + 1} — Düz Hat (${fSidePrimary === 'left' ? 'Sol' : 'Sağ'} Buzdolabı)`,
        summary: `${primary.wall.name || 'Ana Duvar'} boyunca doğrusal tam takım yerleşim (${m2.length} modül)`,
        modules: m2
      });
    }

    // Alternatif 3: Ters Simetrik Yerleşim (Buzdolabı karşı uçta)
    const m3 = secondary
      ? [
          ...fillWallRun(primary, {
            withFridge: false,
            withSink: true,
            withStove: false,
            endCornerPad: 680,
            reverseOrder: true
          }),
          ...fillWallRun(secondary, {
            withFridge: params.includeFridge,
            fridgePos: 'right',
            withSink: false,
            withStove: true,
            startCornerPad: 680
          })
        ]
      : fillWallRun(primary, {
          withFridge: params.includeFridge,
          fridgePos: fSideAlt,
          withSink: true,
          withStove: true,
          reverseOrder: true
        });
    if (m3.length) {
      alternatives.push({
        id: 'alt_mirror',
        title: `Alternatif ${alternatives.length + 1} — Simetrik Ters Akış Yerleşimi`,
        summary: `Buzdolabı ve pişirme bölgesi karşı aksa taşınmış alternatif (${m3.length} modül)`,
        modules: m3
      });
    }

    // Alternatif 4: U-Tipi Maksimum Depolama (3 uygun duvar varsa)
    if (secondary && tertiary) {
      const m4 = [
        ...fillWallRun(primary, { withFridge: false, withSink: true, withStove: false, startCornerPad: 680, endCornerPad: 680 }),
        ...fillWallRun(secondary, { withFridge: false, withSink: false, withStove: true, startCornerPad: 680 }),
        ...fillWallRun(tertiary, { withFridge: params.includeFridge, fridgePos: 'left', withSink: false, withStove: false, endCornerPad: 680 })
      ];
      if (m4.length) {
        alternatives.push({
          id: 'alt_u_max',
          title: `Alternatif ${alternatives.length + 1} — U-Tipi Maksimum Depolama`,
          summary: `3 duvarlı yüksek kapasiteli mutfak kurgusu (${m4.length} modül)`,
          modules: m4
        });
      }
    }

    return alternatives;
  }

  // ============================================================================
  // 4. adekoCAM ÜRÜN / PARÇA / KAPAK & BARKOD ETİKET MOTORU
  // ============================================================================
  const ADEKO_TYPE_CODES = [
    { code: 'A1K', catId: 'base_1d_45', label: 'Alt Tek Kapaklı Dolap', defaultW: 450, defaultH: 720, defaultD: 580 },
    { code: 'A2K', catId: 'base_2d_80', label: 'Alt Çift Kapaklı Dolap', defaultW: 800, defaultH: 720, defaultD: 580 },
    { code: 'AECD', catId: 'base_3dr_60', label: 'Alt 3 Çekmeceli Dolap', defaultW: 600, defaultH: 720, defaultD: 580 },
    { code: 'AED', catId: 'base_3dr_90', label: 'Alt Geniş Çekmeceli Dolap', defaultW: 900, defaultH: 720, defaultD: 580 },
    { code: 'EVK', catId: 'base_sink_80', label: 'Alt Evye Dolabı (Arkalıksız)', defaultW: 800, defaultH: 720, defaultD: 580 },
    { code: 'AKK', catId: 'base_corner_l90', label: 'Alt L Köşe Dolabı', defaultW: 900, defaultH: 720, defaultD: 900 },
    { code: 'AB', catId: 'base_bottle_20', label: 'Alt Şişelik / Baharatlık', defaultW: 200, defaultH: 720, defaultD: 580 },
    { code: 'AS', catId: 'base_oven_60', label: 'Alt Ankastre Fırın/Ocak', defaultW: 600, defaultH: 720, defaultD: 580 },
    { code: 'BMK', catId: 'base_dw_60', label: 'Bulaşık Makinesi Modülü', defaultW: 600, defaultH: 720, defaultD: 580 },
    { code: 'E1R', catId: 'wall_1d_45', label: 'Üst Tek Kapaklı Dolap', defaultW: 450, defaultH: 720, defaultD: 330 },
    { code: 'E2K', catId: 'wall_lift_80', label: 'Üst Çift / Kalkar Kapaklı', defaultW: 800, defaultH: 720, defaultD: 330 },
    { code: 'E2C', catId: 'wall_glass_60', label: 'Üst Camlı Vitrin Dolap', defaultW: 600, defaultH: 720, defaultD: 330 },
    { code: 'KATLAN', catId: 'wall_lift_80', label: 'Üst Aventos Katlanır Kapak', defaultW: 900, defaultH: 720, defaultD: 330 },
    { code: 'BZD', catId: 'tall_fridge_80', label: 'Buzdolabı Üst/Yan Kabini', defaultW: 800, defaultH: 2140, defaultD: 600 },
    { code: 'TBM4', catId: 'tall_pantry_60', label: 'Boy Kiler / Ankastre Kolon', defaultW: 600, defaultH: 2140, defaultD: 580 },
    { code: 'GD2K', catId: 'wardrobe_hinged_100', label: 'Gardırop Menteşe Kapaklı', defaultW: 1000, defaultH: 2200, defaultD: 600 },
    { code: 'GDR', catId: 'wardrobe_slide_180', label: 'Gardırop Sürgü Ray Kapaklı', defaultW: 1800, defaultH: 2200, defaultD: 620 }
  ];

  const ADEKO_DOOR_MODELS = [
    { id: 'KLASIK1', name: 'KLASİK 1', styleId: 'shaker', desc: 'Klasik Kasetli CNC Freze', grooveInset: 55, innerRadius: 6 },
    { id: 'AVANGART', name: 'AVANGART', styleId: 'shaker', desc: 'Çift Kademe Köşe Rozetli CNC', grooveInset: 48, innerRadius: 16 },
    { id: 'MELISSA', name: 'MELISSA', styleId: 'shaker', desc: 'Kemerli Üst Kayıt CNC Profil', grooveInset: 52, innerRadius: 24 },
    { id: 'MIRANDA', name: 'MIRANDA', styleId: 'grooved', desc: 'İnce Çerçeve + Dikey Derzli', grooveInset: 38, innerRadius: 4 },
    { id: 'PYRAMYTH', name: 'PYRAMYTH', styleId: 'shaker', desc: 'Elmas Pahlı Modern Kaset', grooveInset: 62, innerRadius: 0 },
    { id: 'MASIF_SUNKEN', name: 'MASİF SUNKEN', styleId: 'shaker', desc: 'Derin Göbekli Masif Görünüm', grooveInset: 65, innerRadius: 2 },
    { id: 'GOVA', name: 'GOVA (J-KULP)', styleId: 'jpull', desc: 'Entegre 45° Gizli Kulp Kanalı', grooveInset: 0, innerRadius: 0 },
    { id: 'GRZ', name: 'GRZ FUGA', styleId: 'grooved', desc: '18mm Aralıklı Dikey Çıtalı Lambri', grooveInset: 18, innerRadius: 0 },
    { id: 'DUZ_MODERN', name: 'DÜZ MODERN', styleId: 'flat', desc: 'Sıfır Freze Düz Melamin / Lake', grooveInset: 0, innerRadius: 0 }
  ];

  function resolveAdekoType(codeInput) {
    const clean = String(codeInput || '').trim().toUpperCase();
    if (!clean) return null;
    const preset = ADEKO_TYPE_CODES.find((x) => x.code === clean);
    if (preset) return preset;
    if (global.ADekoCatalog) {
      const cat = global.ADekoCatalog.getAllModules().find(
        (m) => (m.code || '').toUpperCase() === clean || (m.id || '').toUpperCase() === clean
      );
      if (cat) {
        return {
          code: cat.code,
          catId: cat.id,
          label: cat.name,
          defaultW: cat.w,
          defaultH: cat.h,
          defaultD: cat.d
        };
      }
    }
    return null;
  }

  /**
   * adekoCAM Parça Arayüzü: Seçili satırı Kenar Bandı (KB) OLMADAN çoğaltır
   * (adekoCAM videosu: "[+] seçili parçanın ebat ve malzemesini kopyalar, kenar bandını kopyalamaz")
   */
  function clonePartWithoutEdgeBanding(srcPart) {
    return {
      id: (global.ADekoWizards ? global.ADekoWizards.uid('cpart') : 'cpart_' + Date.now()),
      moduleCode: srcPart.moduleCode || 'MANUEL',
      partName: (srcPart.partName || 'Ek Parça') + ' (Kopya)',
      group: srcPart.group || 'body',
      material: srcPart.material || 'Beyaz MDFLAM (18mm)',
      thickness: Number(srcPart.thickness) || 18,
      lengthMm: Number(srcPart.lengthMm) || 600,
      widthMm: Number(srcPart.widthMm) || 400,
      qty: Number(srcPart.qty) || 1,
      edges: ['-', '-', '-', '-'], // KB sıfırlanır!
      grainLock: !!srcPart.grainLock
    };
  }

  /**
   * adekoCAM Operatör Barkod Etiketi SVG Çizici:
   * Her kenar bandı kalınlığı farklı bir çizgi deseniyle (2.0mm düz kalın, 1.0mm noktalı-kesikli,
   * 0.8mm kesikli, 0.4mm noktalı) çizilir; böylece parça 90° dönse bile operatör bantlı kenarı şaşırmaz!
   */
  function renderOperatorLabelSVG(part) {
    const edges = Array.isArray(part.edges) ? part.edges : ['-', '-', '-', '-'];
    // edges sırası: [Üst, Alt, Sol, Sağ]
    const styleFor = (val) => {
      if (!val || val === '-' || val === '0') {
        return { stroke: '#CBD5E1', width: 1.4, dash: '' };
      }
      const n = Number(String(val).replace(',', '.'));
      if (n >= 1.8) return { stroke: '#DC2626', width: 4.2, dash: '' };             // 2.0mm PVC: Kalın Düz Kırmızı
      if (n >= 0.95) return { stroke: '#7C3AED', width: 3.4, dash: '10,4,2.5,4' }; // 1.0mm PVC: Çizgi-Nokta Mor
      if (n >= 0.7) return { stroke: '#2563EB', width: 3.2, dash: '8,4' };         // 0.8mm PVC: Kesikli Mavi
      return { stroke: '#059669', width: 2.8, dash: '3,3' };                       // 0.4mm PVC: Noktalı Yeşil
    };

    const topS = styleFor(edges[0]);
    const botS = styleFor(edges[1]);
    const leftS = styleFor(edges[2]);
    const rightS = styleFor(edges[3]);

    const lineTag = (x1, y1, x2, y2, st) =>
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${st.stroke}" stroke-width="${st.width}"${st.dash ? ` stroke-dasharray="${st.dash}"` : ''} stroke-linecap="square" />`;

    const grainSvg = part.grainLock
      ? `<g stroke="#64748B" stroke-width="1.4" fill="none"><line x1="48" y1="42" x2="152" y2="42"/><polyline points="145,37 153,42 145,47"/><polyline points="55,37 47,42 55,47"/></g>`
      : `<text x="100" y="45" font-size="8.5" text-anchor="middle" fill="#64748B">Dönebilir</text>`;

    return `
      <svg viewBox="0 0 200 84" style="width:100%;height:74px;background:#F8FAFC;border-radius:6px;border:1px solid #E2E8F0">
        <rect x="28" y="14" width="144" height="56" fill="#FFFFFF" />
        ${lineTag(28, 14, 172, 14, topS)}
        ${lineTag(28, 70, 172, 70, botS)}
        ${lineTag(28, 14, 28, 70, leftS)}
        ${lineTag(172, 14, 172, 70, rightS)}
        <text x="100" y="10" font-size="8.5" font-weight="700" text-anchor="middle" fill="${topS.stroke}">Ü:${edges[0]}</text>
        <text x="100" y="81" font-size="8.5" font-weight="700" text-anchor="middle" fill="${botS.stroke}">A:${edges[1]}</text>
        <text x="14" y="45" font-size="8.5" font-weight="700" text-anchor="middle" fill="${leftS.stroke}">S:${edges[2]}</text>
        <text x="186" y="45" font-size="8.5" font-weight="700" text-anchor="middle" fill="${rightS.stroke}">D:${edges[3]}</text>
        <text x="100" y="30" font-size="10" font-weight="800" text-anchor="middle" fill="#0F172A">${r1(part.lengthMm)} × ${r1(part.widthMm)}</text>
        ${grainSvg}
      </svg>
    `;
  }

  // ============================================================================
  // 5. SKETCHUP 2023 MODELLEME ARAÇLARI, INSTRUCTOR & SAHNE YÖNETİCİSİ
  // ============================================================================
  const SKETCHUP_INSTRUCTOR = {
    select: {
      title: 'Seç / Taşı (Select · V / Space)',
      steps: 'Öğeyi seçmek için tıklayın, taşımak için sürükleyin. Boş alanda sağa sürükleme = kapsayan seçim, sola = kesişen seçim.',
      modifiers: ['Sil / Backspace = Seçiliyi Sil', 'R = 90° Döndür', 'O = Kapak Aç/Kapat (_LOPEN)', '*3 veya /3 (VCB) = Çoğalt / Böl']
    },
    wall: {
      title: 'Duvar Çiz (Line / Wall · W)',
      steps: 'Başlangıç noktasına tıklayın, fareyle yön verin ve VCB kutusuna uzunluğu yazıp Enter tuşuna basın.',
      modifiers: ['F8 / Shift = Dik Eksene Kilitle', 'F9 = Köşe/Orta Nokta Yakala', 'Esc = Çizimi Bitir']
    },
    pushpull: {
      title: 'İt / Çek (Push/Pull · P)',
      steps: '2D kapalı şekle (Dikdörtgen/Daire/Polyline) veya 3D katıya tıklayıp yüksekliği girin. Duvar üzerine tıklarsanız pencere/geçiş boşluğu deler!',
      modifiers: ['Sayı + Enter = Kesin Yükseklik / Derinlik', 'Duvar Üzerinde = Otomatik Boşluk Kesimi (Boolean)']
    },
    tape_guide: {
      title: 'Şerit Metre & Rehber Çizgisi (Tape Measure · T)',
      steps: 'Herhangi bir duvar veya referans noktasına tıklayıp yön belirleyin; girdiğiniz mesafede kesikli yardımcı rehber çizgisi (Guide) oluşur.',
      modifiers: ['Sayı + Enter = Paralel Rehber Çizgisi', 'Esc = İptal']
    },
    measure: {
      title: 'Ölçü Çizgisi (Dimensions · D / M)',
      steps: '2D planda veya 3D sahnede iki köşe/kenar noktasına tıklayarak kalıcı ölçü çizgisi oluşturun.',
      modifiers: ['Sayı + Enter = Sabit Uzunlukta Ölçü', '3D Modda = Yüzey/Köşe Kenetlemeli Ölçüm']
    },
    rect: {
      title: 'Dikdörtgen (Rectangle · REC)',
      steps: 'İlk köşeyi tıklayın, karşı köşeyi seçin veya VCB kutusuna "En;Boy" (ör: 160;90) yazıp Enter ile onaylayın.',
      modifiers: ['Push/Pull (P) ile 3D Ada / Niş / Kirişe Yükseltin']
    },
    line: {
      title: 'Kalem / Çizgi (Line · L)',
      steps: 'Ardışık noktalar tıklayarak 2D CAD profili oluşturun. Kapalı profiller 3D katıya yükseltilebilir.',
      modifiers: ['Sayı + Enter = Kesin Çizgi Boyu', 'F8 = Dik Çizim']
    },
    circle: {
      title: 'Daire (Circle · C)',
      steps: 'Merkez noktasına tıklayın ve yarıçapı belirleyin veya VCB kutusuna yarıçap girip Enter tuşuna basın.',
      modifiers: ['Push/Pull (P) ile Silindirik 3D Katıya Yükseltin']
    }
  };

  const DEFAULT_SHORTCUTS = {
    select: 'v',
    wall: 'w',
    measure: 'm',
    pushpull: 'p',
    tape_guide: 't',
    line: 'l',
    rect: 'k',
    circle: 'c',
    rotate90: 'r',
    toggleDoors: 'o'
  };

  function loadShortcuts() {
    try {
      const raw = global.localStorage.getItem('BUDEKA_SKETCHUP_SHORTCUTS_V1');
      if (raw) return Object.assign({}, DEFAULT_SHORTCUTS, JSON.parse(raw));
    } catch (_e) { /* ignore */ }
    return Object.assign({}, DEFAULT_SHORTCUTS);
  }

  function saveShortcuts(map) {
    const clean = Object.assign({}, DEFAULT_SHORTCUTS, map || {});
    try {
      global.localStorage.setItem('BUDEKA_SKETCHUP_SHORTCUTS_V1', JSON.stringify(clean));
    } catch (_e) { /* ignore */ }
    return clean;
  }

  function ensureDefaultScenes(project) {
    if (!Array.isArray(project.scenes) || !project.scenes.length) {
      project.scenes = [
        { id: 'sc_plan', name: 'Sahne 1 · 2D Plan', viewMode: '2d', preset: 'top', projection: 'perspective', renderMode: 'shaded' },
        { id: 'sc_iso', name: 'Sahne 2 · 3D İzo', viewMode: '3d', preset: 'iso', projection: 'perspective', renderMode: 'shaded' },
        { id: 'sc_eye', name: 'Sahne 3 · Göz Hizası', viewMode: '3d', preset: 'eye', projection: 'perspective', renderMode: 'render' },
        { id: 'sc_ortho', name: 'Sahne 4 · Teknik İzdüşüm', viewMode: '3d', preset: 'front', projection: 'orthographic', renderMode: 'shaded' }
      ];
    }
    return project.scenes;
  }

  /**
   * SketchUp Push/Pull İşlemi:
   * - Hedef bir duvar ise: duvar üzerinde tıklanan noktada (veya merkeze) pencere/geçiş boşluğu deler!
   * - Hedef 2D kapalı bir CAD elemanı ise (rect, circle, closed polyline): 3D katıya yükseltir!
   * - Hedef mevcut bir 3D katı (solid) veya modül ise: yüksekliğini günceller!
   */
  function applyPushPull(store, target, heightOrDepthMm, worldPt) {
    const val = Math.max(50, Math.min(4500, Math.abs(Number(heightOrDepthMm) || 750)));
    if (!target || !target.type) return { ok: false, message: 'İt/Çek için kapalı 2D şekil, 3D katı, modül veya duvar seçin.' };

    if (target.type === 'cad' && target.entity) {
      const poly = global.ADekoGeometry.cadEntityToPolygon(target.entity);
      if (!poly) return { ok: false, message: 'Açık çizgi 3D yükseltilemez; kapalı dikdörtgen, daire veya polyline seçin.' };
      const solid = store.addSolidFromCadEntity(target.entity.id, {
        name: `Push/Pull Katı (${Math.round(val)} mm)`,
        heightMm: val,
        zMm: 0,
        bevelMm: 2,
        color: target.entity.color || '#D7CFC4'
      });
      return { ok: !!solid, kind: 'extrude', entity: solid, message: `2D yüzey ${Math.round(val)} mm yükseltilerek 3D katı oluşturuldu.` };
    }

    if (target.type === 'solid' && target.entity) {
      store.mutate((proj) => {
        const s = (proj.solids || []).find((x) => x.id === target.entity.id);
        if (s) s.heightMm = val;
      }, { reason: 'pushpull_solid' });
      return { ok: true, kind: 'resize_solid', message: `3D katı yüksekliği ${Math.round(val)} mm olarak güncellendi.` };
    }

    if (target.type === 'module' && target.entity) {
      store.mutate((proj) => {
        const m = (proj.modules || []).find((x) => x.id === target.entity.id);
        if (m) m.h = Math.max(m.minH || 200, Math.min(m.maxH || 2800, val));
      }, { reason: 'pushpull_module' });
      return { ok: true, kind: 'resize_module', message: `Modül yüksekliği ${Math.round(val)} mm olarak güncellendi.` };
    }

    if (target.type === 'wall' && target.entity) {
      // SketchUp duvar yüzeyi iterek pencere/geçiş boşluğu açma davranışı!
      const wall = target.entity;
      const wm = global.ADekoGeometry.wallMetrics(wall);
      let offsetMm = Math.max(150, wm.len / 2 - 500);
      if (worldPt && Number.isFinite(worldPt.x) && Number.isFinite(worldPt.y)) {
        const along = (worldPt.x - wall.x1) * wm.tx + (worldPt.y - wall.y1) * wm.ty;
        offsetMm = Math.max(120, Math.min(wm.len - 1120, Math.round(along - 500)));
      }
      const opW = Math.min(1000, Math.max(400, wm.len - offsetMm - 120));
      if (opW < 350) return { ok: false, message: 'Duvar boyu yeni boşluk kesimi için yetersiz.' };
      let created = null;
      store.mutate((proj) => {
        created = {
          id: global.ADekoWizards.uid('op'),
          wallId: wall.id,
          type: 'window',
          offsetMm,
          widthMm: opW,
          heightMm: Math.min(1400, val >= 300 ? val : 1200),
          sillMm: 900,
          label: 'Push/Pull Boşluk'
        };
        proj.openings.push(created);
      }, { reason: 'pushpull_wall_cutout' });
      if (created) store.select('opening', created.id);
      return { ok: true, kind: 'wall_cutout', entity: created, message: `${wall.name || 'Duvar'} üzerinde Push/Pull ile ${opW}×${created.heightMm} mm pencere boşluğu açıldı.` };
    }

    return { ok: false, message: 'Bu öğe üzerinde Push/Pull uygulanamaz.' };
  }

  /**
   * SketchUp VCB Çoğaltma (*N) ve Eşit Bölme (/N) Dizi Kopyalama Motoru
   */
  function applyLinearArray(store, lastMoveInfo, mode, count) {
    if (!lastMoveInfo || !lastMoveInfo.moduleId || count < 1) return 0;
    const dx = Number(lastMoveInfo.dx) || 0;
    const dy = Number(lastMoveInfo.dy) || 0;
    if (Math.hypot(dx, dy) < 10) return 0;

    let added = 0;
    store.mutate((proj) => {
      const moved = (proj.modules || []).find((m) => m.id === lastMoveInfo.moduleId);
      if (!moved) return;
      const originX = moved.x - dx;
      const originY = moved.y - dy;
      if (mode === 'array_mul') {
        // *3 -> orijinalden itibaren 1*d (zaten taşındı/kopyalandı), 2*d, 3*d noktalarına ek kopya koy
        for (let i = 2; i <= count; i++) {
          const clone = JSON.parse(JSON.stringify(moved));
          clone.id = global.ADekoWizards.uid('mod');
          clone.x = r1(originX + dx * i);
          clone.y = r1(originY + dy * i);
          proj.modules.push(clone);
          added++;
        }
      } else if (mode === 'array_div') {
        // /3 -> başlangıç ile bitiş arasına eşit aralıklı ara kopyalar yerleştir
        for (let i = 1; i < count; i++) {
          const clone = JSON.parse(JSON.stringify(moved));
          clone.id = global.ADekoWizards.uid('mod');
          clone.x = r1(originX + (dx * i) / count);
          clone.y = r1(originY + (dy * i) / count);
          proj.modules.push(clone);
          added++;
        }
      }
    }, { reason: 'sketchup_array' });
    return added;
  }

  /**
   * SketchUp Model Info -> Purge Unused (Kullanılmayan verileri ve bozuk rehberleri temizle)
   */
  function purgeUnusedProjectData(store) {
    let purgedGuides = 0;
    let purgedCad = 0;
    let purgedMeta = 0;
    store.mutate((proj) => {
      if (Array.isArray(proj.guides)) {
        const before = proj.guides.length;
        proj.guides = proj.guides.filter((g) => Number.isFinite(g.x1) && Number.isFinite(g.y1) && Math.hypot((g.x2 || 0) - g.x1, (g.y2 || 0) - g.y1) >= 10);
        purgedGuides = before - proj.guides.length;
      }
      if (Array.isArray(proj.cadEntities)) {
        const before = proj.cadEntities.length;
        proj.cadEntities = proj.cadEntities.filter((e) => {
          if (e.type === 'line' || e.type === 'rect') return Math.hypot((e.x2 || 0) - (e.x1 || 0), (e.y2 || 0) - (e.y1 || 0)) >= 1;
          if (e.type === 'circle') return (e.r || 0) >= 1;
          return true;
        });
        purgedCad = before - proj.cadEntities.length;
      }
      if (Array.isArray(proj.detachedRoomMeta) && proj.detachedRoomMeta.length) {
        purgedMeta = proj.detachedRoomMeta.length;
        proj.detachedRoomMeta = [];
      }
    }, { reason: 'purge_unused' });
    return { purgedGuides, purgedCad, purgedMeta, total: purgedGuides + purgedCad + purgedMeta };
  }


  // ============================================================================
  // 7. MİMARİ GÜNLÜK İŞ AKIŞI MOTORU: KÖŞE KORUMALI DUVAR, L-ODA, KİRİŞ/NİŞ,
  //    GÜNEŞ/GÖLGE SİMÜLASYONU VE ÇALIŞMA ÜÇGENİ / ERGONOMİ DENETÇİSİ
  // ============================================================================

  /**
   * Köşe bağlantısını ve dikdörtgen oda kapalılığını bozmadan akıllı duvar ölçülendirme
   */
  function resizeWallSmart(store, wallId, nextLenMm, nextThickMm, nextHeightMm) {
    if (!store || !wallId) return false;
    let ok = false;
    store.mutate((proj) => {
      const walls = proj.walls || [];
      const w = walls.find((x) => x.id === wallId);
      if (!w) return;
      if (Number.isFinite(nextThickMm) && nextThickMm >= 30 && nextThickMm <= 1000) {
        w.thickness = r1(nextThickMm);
      }
      if (Number.isFinite(nextHeightMm) && nextHeightMm >= 400 && nextHeightMm <= 10000) {
        w.height = r1(nextHeightMm);
        if (w.heightStartMm != null) w.heightStartMm = w.height;
        if (w.heightEndMm != null) w.heightEndMm = w.height;
      }
      if (Number.isFinite(nextLenMm) && nextLenMm >= 200) {
        const dx = w.x2 - w.x1;
        const dy = w.y2 - w.y1;
        const curLen = Math.hypot(dx, dy) || 1;
        const tx = dx / curLen;
        const ty = dy / curLen;
        const oldX2 = w.x2;
        const oldY2 = w.y2;
        const newX2 = r1(w.x1 + tx * nextLenMm);
        const newY2 = r1(w.y1 + ty * nextLenMm);
        const isHoriz = Math.abs(ty) < 0.01 && Math.abs(tx) > 0.99;
        const isVert = Math.abs(tx) < 0.01 && Math.abs(ty) > 0.99;
        w.x2 = newX2;
        w.y2 = newY2;

        for (const other of walls) {
          if (other.id === w.id) continue;
          if (isHoriz && Math.abs(other.x1 - oldX2) <= 2 && Math.abs(other.x2 - oldX2) <= 2) {
            other.x1 = newX2;
            other.x2 = newX2;
          } else if (isVert && Math.abs(other.y1 - oldY2) <= 2 && Math.abs(other.y2 - oldY2) <= 2) {
            other.y1 = newY2;
            other.y2 = newY2;
          } else {
            if (Math.hypot(other.x1 - oldX2, other.y1 - oldY2) <= 2) {
              other.x1 = newX2;
              other.y1 = newY2;
            } else if (Math.hypot(other.x2 - oldX2, other.y2 - oldY2) <= 2) {
              other.x2 = newX2;
              other.y2 = newY2;
            } else if (isHoriz && Math.abs(other.y1 - other.y2) <= 2) {
              if (Math.abs(other.x1 - oldX2) <= 2) other.x1 = newX2;
              if (Math.abs(other.x2 - oldX2) <= 2) other.x2 = newX2;
            } else if (isVert && Math.abs(other.x1 - other.x2) <= 2) {
              if (Math.abs(other.y1 - oldY2) <= 2) other.y1 = newY2;
              if (Math.abs(other.y2 - oldY2) <= 2) other.y2 = newY2;
            }
          }
        }
        ok = true;
      }
    }, { reason: 'smart_wall_resize' });
    return ok;
  }

  /**
   * L-Tipi / Köşe Şaft veya Niş Kesintili Kapalı 6-Duvar Rölöve Odası Üretici
   * Dış ebat: w1Mm × d1Mm, Sağ-üst köşe kesintisi: cutWMm × cutDMm
   */
  function buildLShapedRoomProject(opts) {
    const o = opts || {};
    const name = (o.name || 'L-Tipi Mahal').trim();
    const W = Math.max(1200, Number(o.w1Mm) || 4400);
    const D = Math.max(1200, Number(o.d1Mm) || 3600);
    const cW = Math.max(300, Math.min(W - 600, Number(o.cutWMm) || 1400));
    const cD = Math.max(300, Math.min(D - 600, Number(o.cutDMm) || 1200));
    const H = Math.max(500, Number(o.heightMm) || 2700);
    const T = Math.max(30, Number(o.thicknessMm) || 150);

    const base = global.ADekoWizards.buildEmptyRoomProject({
      name,
      width: W,
      depth: D,
      height: H,
      thickness: T
    });
    const half = T / 2;
    const pts = [
      [-half, -half],
      [W - cW + half, -half],
      [W - cW + half, cD - half],
      [W + half, cD - half],
      [W + half, D + half],
      [-half, D + half]
    ];
    base.walls = pts.map((p1, i) => {
      const p2 = pts[(i + 1) % pts.length];
      return {
        id: global.ADekoWizards.uid('wall'),
        name: 'D' + (i + 1),
        x1: r1(p1[0]),
        y1: r1(p1[1]),
        x2: r1(p2[0]),
        y2: r1(p2[1]),
        thickness: T,
        height: H
      };
    });
    if (global.ADekoGeometry && global.ADekoGeometry.detectClosedRooms) {
      const rooms = global.ADekoGeometry.detectClosedRooms(base.walls);
      base.rooms = rooms;
      base.roomMeta = {};
      if (rooms[0]) base.roomMeta[rooms[0].id] = { name };
    }
    return base;
  }

  /**
   * Kapı açılış yönü (Sağ/Sol menteşe & İç/Dış açılım) çevirici
   */
  function flipOpeningSwing(store, openingId) {
    if (!store || !openingId) return null;
    let stateOut = null;
    store.mutate((proj) => {
      const op = (proj.openings || []).find((x) => x.id === openingId);
      if (!op) return;
      const cur = Number(op.swingMode) || 0;
      const next = (cur + 1) % 4;
      op.swingMode = next;
      op.hingeSide = (next % 2 === 1) ? 'R' : 'L';
      op.swingOut = next >= 2;
      stateOut = { hingeSide: op.hingeSide, swingOut: op.swingOut };
    }, { reason: 'opening_flipped' });
    return stateOut;
  }

  /**
   * Tavan Kirişi (Beam) veya Yarım Duvar / Niş Kütlesi Hızlı Ekleme
   */
  function addArchitecturalElement(store, kind, opts) {
    if (!store) return null;
    const o = opts || {};
    let created = null;
    store.mutate((proj) => {
      if (!Array.isArray(proj.solids)) proj.solids = [];
      const rooms = proj.rooms || [];
      const r0 = rooms[0];
      const cx = r0 && r0.bbox ? (r0.bbox.minX + r0.bbox.maxX) / 2 : 1800;
      const cy = r0 && r0.bbox ? (r0.bbox.minY + r0.bbox.maxY) / 2 : 1500;
      const roomW = r0 && r0.bbox ? Math.max(1200, r0.bbox.maxX - r0.bbox.minX) : 3600;
      const ceilH = (proj.walls && proj.walls[0] && proj.walls[0].height) || 2700;

      if (kind === 'beam') {
        const bw = Number(o.wMm) || roomW;
        const bd = Number(o.dMm) || 250;
        const bh = Number(o.hMm) || 300;
        created = {
          id: global.ADekoWizards.uid('solid'),
          name: o.name || 'Tavan Kirişi',
          profile: [
            { x: cx - bw / 2, y: 200 },
            { x: cx + bw / 2, y: 200 },
            { x: cx + bw / 2, y: 200 + bd },
            { x: cx - bw / 2, y: 200 + bd }
          ],
          heightMm: bh,
          elevationMm: Math.max(0, ceilH - bh),
          bevelMm: 0,
          color: '#cbd5e1'
        };
      } else {
        const nw = Number(o.wMm) || 1200;
        const nd = Number(o.dMm) || 150;
        const nh = Number(o.hMm) || 1150;
        created = {
          id: global.ADekoWizards.uid('solid'),
          name: o.name || 'Yarım Duvar / Niş',
          profile: [
            { x: cx - nw / 2, y: cy - nd / 2 },
            { x: cx + nw / 2, y: cy - nd / 2 },
            { x: cx + nw / 2, y: cy + nd / 2 },
            { x: cx - nw / 2, y: cy + nd / 2 }
          ],
          heightMm: nh,
          elevationMm: 0,
          bevelMm: 2,
          color: '#e2e8f0'
        };
      }
      proj.solids.push(created);
    }, { reason: 'arch_solid_added' });
    return created;
  }

  /**
   * SketchUp Güneş & Gölge Pozisyonu (Saat 07:00-19:00, Ay 1-12, Kuzey Açısı)
   */
  function computeSolarDirection(hour, month, northDeg) {
    const h = Math.max(6, Math.min(20, Number(hour) || 13.5));
    const m = Math.max(1, Math.min(12, Number(month) || 6));
    const north = ((Number(northDeg) || 0) * Math.PI) / 180;
    // Türkiye (~38°K) yaklaşık güneş yüksekliği ve azimut açısı
    const lat = (38.4 * Math.PI) / 180;
    const decl = ((23.45 * Math.sin(((2 * Math.PI) / 12) * (m - 3))) * Math.PI) / 180;
    const ha = ((h - 12) * 15 * Math.PI) / 180;
    const sinAlt = Math.max(0.12, Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(ha));
    const alt = Math.asin(Math.min(0.98, sinAlt));
    const az = ha + north;
    const dist = 9.5;
    const horiz = dist * Math.cos(alt);
    const x = r1(horiz * Math.sin(az));
    const z = r1(horiz * Math.cos(az));
    const y = r1(Math.max(1.8, dist * Math.sin(alt)));
    const warm = Math.abs(h - 12.5) > 4;
    return {
      x,
      y,
      z,
      intensity: warm ? 1.15 : 1.45,
      colorHex: warm ? 0xffdfb8 : 0xfff9f0,
      altitudeDeg: Math.round((alt * 180) / Math.PI),
      label: `${String(Math.floor(h)).padStart(2, '0')}:${h % 1 >= 0.5 ? '30' : '00'}`
    };
  }

  /**
   * Mimari Ergonomi, Mutfak Çalışma Üçgeni ve Geçiş Mesafesi Denetçisi
   */
  function auditArchitecturalErgonomics(project) {
    const p = project || {};
    const mods = p.modules || [];
    const checks = [];

    const findRole = (pred) => mods.find(pred);
    const sink = findRole((m) => /evye|sink|ev\d/i.test((m.code || '') + ' ' + (m.name || '') + ' ' + (m.appliance || '')));
    const stove = findRole((m) => /fırın|ocak|fr\d|oven|cook/i.test((m.code || '') + ' ' + (m.name || '') + ' ' + (m.appliance || '')));
    const fridge = findRole((m) => /buzdolab|bz\d|fridge/i.test((m.code || '') + ' ' + (m.name || '') + ' ' + (m.appliance || '')));

    let trianglePerimeterCm = null;
    if (sink && stove && fridge) {
      const d1 = Math.hypot(sink.x - stove.x, sink.y - stove.y) / 10;
      const d2 = Math.hypot(sink.x - fridge.x, sink.y - fridge.y) / 10;
      const d3 = Math.hypot(stove.x - fridge.x, stove.y - fridge.y) / 10;
      trianglePerimeterCm = Math.round(d1 + d2 + d3);
      const triOk = trianglePerimeterCm >= 340 && trianglePerimeterCm <= 700;
      checks.push({
        id: 'work_triangle',
        ok: triOk,
        title: 'Çalışma Üçgeni',
        detail: `${trianglePerimeterCm} cm (İdeal: 360–660 cm)`
      });
      const clearCm = Math.round(d1 - ((sink.w || 600) + (stove.w || 600)) / 20);
      checks.push({
        id: 'sink_stove_gap',
        ok: clearCm >= 35,
        title: 'Evye–Ocak Tezgahı',
        detail: `${Math.max(0, clearCm)} cm net hazırlık (Min: 40 cm)`
      });
    } else {
      checks.push({
        id: 'work_triangle_pending',
        ok: true,
        title: 'Çalışma Üçgeni',
        detail: mods.length ? 'Genel mobilya yerleşimi' : 'Modül bekleniyor'
      });
    }

    // Oda geçiş genişliği kontrolü
    const rooms = p.rooms || [];
    if (rooms.length) {
      const r0 = rooms[0];
      const b = r0.bbox || (r0.netPolygon ? {
        minX: Math.min(...r0.netPolygon.map((pt) => pt.x)),
        maxX: Math.max(...r0.netPolygon.map((pt) => pt.x)),
        minY: Math.min(...r0.netPolygon.map((pt) => pt.y)),
        maxY: Math.max(...r0.netPolygon.map((pt) => pt.y))
      } : null);
      if (b) {
        const minSpanCm = Math.round(Math.min(b.maxX - b.minX, b.maxY - b.minY) / 10);
        const walkCm = Math.max(0, minSpanCm - 60);
        checks.push({
          id: 'walkway',
          ok: walkCm >= 85,
          title: 'Serbest Geçiş Aksı',
          detail: `~${walkCm} cm koridor (Min: 90 cm)`
        });
      }
    }

    // Kapı açılım kanadı / modül çakışma kontrolü
    const walls = p.walls || [];
    const G = global.ADekoGeometry;
    if (G && (p.openings || []).length && mods.length) {
      let doorClash = null;
      for (const op of p.openings || []) {
        if (op.type !== 'door') continue;
        const host = walls.find((w) => w.id === op.wallId);
        if (!host) continue;
        const wm = G.wallMetrics(host);
        const ht = (host.thickness || 150) / 2;
        const dirSign = op.swingIn === false ? -1 : 1;
        const cx = host.x1 + wm.tx * (op.offsetMm + op.widthMm / 2) + wm.nx * dirSign * (ht + op.widthMm * 0.45);
        const cy = host.y1 + wm.ty * (op.offsetMm + op.widthMm / 2) + wm.ny * dirSign * (ht + op.widthMm * 0.45);
        const hit = mods.find((m) => !m.isDecor && (m.z || 0) < 2000 && Math.hypot(m.x - cx, m.y - cy) < (op.widthMm * 0.48 + Math.min(m.w, m.d) * 0.35));
        if (hit) { doorClash = hit.code || hit.name; break; }
      }
      checks.push({
        id: 'door_swing_clearance',
        ok: !doorClash,
        title: 'Kapı Açılım Mesafesi',
        detail: doorClash ? `${doorClash} kapı kanadıyla çakışıyor` : 'Tüm kapı açılımları serbest'
      });
    }

    // Islak hacim IP44 priz güvenlik mesafesi kontrolü (banyo modülleri varsa)
    const wetMods = mods.filter((m) => m.category === 'bath' && /shower|bath/i.test(m.appliance || m.code || ''));
    const sockets = (p.mepPoints || []).filter((mp) => mp.type === 'socket');
    if (wetMods.length && sockets.length) {
      let unsafeSocket = false;
      for (const mp of sockets) {
        const host = walls.find((w) => w.id === mp.wallId);
        if (!host || !G) continue;
        const wm = G.wallMetrics(host);
        const sx = host.x1 + wm.tx * mp.offsetMm;
        const sy = host.y1 + wm.ty * mp.offsetMm;
        if (wetMods.some((wmMod) => Math.hypot(wmMod.x - sx, wmMod.y - sy) < 600)) {
          unsafeSocket = true;
          break;
        }
      }
      checks.push({
        id: 'wet_zone_ip44',
        ok: !unsafeSocket,
        title: 'Islak Hacim Priz (IP44)',
        detail: unsafeSocket ? 'Duş/küvete <60 cm mesafede priz var (IP44 şart)' : 'Elektrik prizi ıslak zondan güvenli'
      });
    }

    const okCount = checks.filter((c) => c.ok).length;
    return {
      ok: okCount === checks.length,
      score: checks.length ? Math.round((okCount / checks.length) * 100) : 100,
      trianglePerimeterCm,
      checks
    };
  }


  // ============================================================================
  // 8. EV TADİLATI (YIKIM / YENİ DUVAR + KOMPLE TADİLAT METRAJI),
  //    OTO. BANYO VE OTO. GARDIROP / VESTİYER / TV KURULUM MOTORU
  // ============================================================================

  function setWallRenovationStatus(store, wallId, statusOrCycle) {
    if (!store || !wallId) return null;
    const order = ['existing', 'demolish', 'new_wall'];
    let out = null;
    store.mutate((proj) => {
      const w = (proj.walls || []).find((x) => x.id === wallId);
      if (!w) return;
      const cur = order.includes(w.renoStatus) ? w.renoStatus : 'existing';
      const next = statusOrCycle === 'cycle'
        ? order[(order.indexOf(cur) + 1) % order.length]
        : (order.includes(statusOrCycle) ? statusOrCycle : 'existing');
      w.renoStatus = next;
      out = next;
    }, { reason: 'wall_reno_status' });
    return out;
  }

  function computeRenovationSummary(project) {
    const p = project || {};
    const walls = p.walls || [];
    const ops = p.openings || [];
    const rooms = (global.ADekoGeometry && walls.length >= 3)
      ? (p.rooms && p.rooms.length ? p.rooms : global.ADekoGeometry.detectClosedRooms(walls))
      : (p.rooms || []);
    const mods = p.modules || [];
    const meps = p.mepPoints || [];

    let demolishWallM2 = 0, demolishCount = 0;
    let newWallM2 = 0, newWallCount = 0;
    let standingGrossWallM2 = 0;

    for (const w of walls) {
      const lenM = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) / 1000;
      const hM = (w.height || 2700) / 1000;
      const faceM2 = lenM * hM;
      if (w.renoStatus === 'demolish') {
        demolishWallM2 += faceM2;
        demolishCount += 1;
      } else {
        if (w.renoStatus === 'new_wall') {
          newWallM2 += faceM2;
          newWallCount += 1;
        }
        standingGrossWallM2 += faceM2 * 2; // iç + dış veya çift yüz boya/sıva bazında; oda içi net için tek yüz baz alalım:
      }
    }
    // Oda içi tek yüz net duvar alanı (yıkılacak duvarlar ve kapı/pencere boşlukları düşülmüş)
    let singleFaceStandingM2 = standingGrossWallM2 / 2;
    let openingsM2 = 0;
    let doorCount = 0, windowCount = 0;
    for (const op of ops) {
      if (op.type === 'door') doorCount += 1;
      else windowCount += 1;
      const host = walls.find((w) => w.id === op.wallId);
      if (!host || host.renoStatus === 'demolish') continue;
      openingsM2 += ((op.widthMm || 900) * (op.heightMm || 2100)) / 1e6;
    }
    const netWallPaintTileM2 = r2(Math.max(0, singleFaceStandingM2 - openingsM2));
    const netFloorM2 = r2(rooms.reduce((acc, r) => acc + (Number(r.netAreaM2) || Number(r.areaM2) || 0), 0));
    const floorWithWasteM2 = r2(netFloorM2 * 1.1);

    const plumbingCount = meps.filter((m) => m.type === 'water').length;
    const electricCount = meps.filter((m) => m.type === 'socket').length + (p.lights || []).length;
    const gasFlueCount = meps.filter((m) => m.type === 'gas' || m.type === 'flue').length;

    let kitchenCount = 0, bathCount = 0, furnitureCount = 0, woodBodyAreaM2 = 0;
    for (const m of mods) {
      const cat = m.category || '';
      if (cat === 'bath') bathCount += 1;
      else if (cat === 'wardrobe' || cat === 'living') furnitureCount += 1;
      else if (!m.isDecor) kitchenCount += 1;
      if (!m.isDecor && !m.isStandaloneAppliance) {
        const wM = (m.w || 600) / 1000, dM = (m.d || 580) / 1000, hM = (m.h || 720) / 1000;
        woodBodyAreaM2 += 2 * (hM * dM) + 2 * (wM * dM) + (wM * hM) * 1.35;
      }
    }
    const estPlates18mm = woodBodyAreaM2 > 0 ? Math.max(1, Math.ceil(woodBodyAreaM2 / 5.1)) : 0;

    return {
      roomCount: rooms.length,
      demolishCount,
      demolishWallM2: r2(demolishWallM2),
      newWallCount,
      newWallM2: r2(newWallM2),
      netFloorM2,
      floorWithWasteM2,
      netWallPaintTileM2,
      doorCount,
      windowCount,
      plumbingCount,
      electricCount,
      gasFlueCount,
      kitchenCount,
      bathCount,
      furnitureCount,
      totalModules: mods.length,
      estPlates18mm
    };
  }

  function transferRenovationToWorkItems(store) {
    if (!store) return 0;
    const sum = computeRenovationSummary(store.project);
    const items = [];
    if (sum.demolishWallM2 > 0) items.push({ name: 'Duvar Kırım & Moloz Atımı', category: 'Yıkım & Altyapı', qty: sum.demolishWallM2, unit: 'm²', cost: 450, price: 750 });
    if (sum.newWallM2 > 0) items.push({ name: 'Yeni Duvar / Alçıpan Bölme İmalatı', category: 'Duvar & Tavan', qty: sum.newWallM2, unit: 'm²', cost: 850, price: 1350 });
    if (sum.floorWithWasteM2 > 0) items.push({ name: 'Zemin Seramik / Parke Kaplama (%10 fire dahil)', category: 'Zemin & Seramik', qty: sum.floorWithWasteM2, unit: 'm²', cost: 950, price: 1550 });
    if (sum.netWallPaintTileM2 > 0) items.push({ name: 'Duvar Alçı Sıva, Boya / Islak Hacim Fayans', category: 'Duvar & Boya', qty: sum.netWallPaintTileM2, unit: 'm²', cost: 420, price: 720 });
    if (sum.doorCount > 0) items.push({ name: 'İç Oda Kapısı & Montaj', category: 'Doğrama', qty: sum.doorCount, unit: 'adet', cost: 6500, price: 9800 });
    if (sum.plumbingCount + sum.electricCount > 0) items.push({ name: 'Sıhhi & Elektrik Tesisat Nokta Yenileme', category: 'Tesisat', qty: sum.plumbingCount + sum.electricCount, unit: 'adet', cost: 1100, price: 1750 });
    if (sum.estPlates18mm > 0) items.push({ name: 'Özel Sabit Mobilya (Mutfak / Banyo / Dolap) İmalat & Montaj', category: 'Sabit Mobilya', qty: sum.estPlates18mm, unit: 'plaka', cost: 4200, price: 7400 });

    let added = 0;
    store.mutate((p) => {
      if (!Array.isArray(p.workItems)) p.workItems = [];
      for (const it of items) {
        const existing = p.workItems.find((w) => w.name === it.name);
        if (existing) {
          existing.qty = it.qty;
        } else {
          p.workItems.push({
            id: global.ADekoWizards.uid('wrk'),
            name: it.name,
            category: it.category,
            qty: it.qty,
            unit: it.unit,
            cost: it.cost,
            price: it.price,
            status: 'Planlandı'
          });
          added += 1;
        }
      }
    }, { reason: 'reno_work_items' });
    return items.length;
  }

  function _pickTargetWalls(project) {
    const walls = (project.walls || []).filter((w) => w.renoStatus !== 'demolish');
    if (!walls.length) return [];
    const G = global.ADekoGeometry;
    const ops = project.openings || [];
    const infos = walls.map((w) => {
      const wm = G.wallMetrics(w);
      const halfT = (w.thickness || 150) / 2;
      const hasDoor = ops.some((o) => o.wallId === w.id && o.type === 'door');
      return {
        wall: w,
        wm,
        ix1: w.x1 + wm.nx * halfT,
        iy1: w.y1 + wm.ny * halfT,
        len: wm.len,
        halfT,
        hasDoor
      };
    }).sort((a, b) => (Number(a.hasDoor) - Number(b.hasDoor)) || (b.len - a.len));
    return infos;
  }

  function _placeOnWall(wi, catId, alongCenterMm, customW) {
    const WZ = global.ADekoWizards;
    const mod = WZ.createModuleFromCatalog(catId, customW ? { w: Math.round(customW) } : undefined);
    if (!mod) return null;
    mod.x = Math.round(wi.ix1 + wi.wm.tx * alongCenterMm);
    mod.y = Math.round(wi.iy1 + wi.wm.ty * alongCenterMm);
    mod.rotDeg = wi.wm.angleDeg;
    mod.wallId = wi.wall.id;
    return mod;
  }

  /**
   * 1-Tıkla Oto. Banyo Yerleşimi:
   * - 'family_laundry': Duşakabin + Hilton Lavabo & LED Ayna + Asma Klozet + Çamaşır Kulesi + Havlupan
   * - 'walkin_modern': Walk-in Cam Duş (120×90) + Hilton Lavabo & LED Ayna + Asma Klozet + Boy Banyo Dolabı
   * - 'compact_wc': Kompakt Hilton Lavabo & LED Ayna + Asma Klozet
   */
  function applyAutoBathroomLayout(store, variant) {
    if (!store) return { ok: false, count: 0 };
    const infos = _pickTargetWalls(store.project);
    if (!infos.length) return { ok: false, count: 0, message: 'Önce en az 1 duvar veya oda oluşturun.' };

    const mainW = infos[0];
    const sideW = infos.find((x) =>
      x.wall.id !== mainW.wall.id &&
      (Math.hypot(x.wall.x1 - mainW.wall.x2, x.wall.y1 - mainW.wall.y2) < 280 ||
       Math.hypot(x.wall.x2 - mainW.wall.x1, x.wall.y2 - mainW.wall.y1) < 280)
    ) || infos[1] || null;
    const oppW = infos.find((x) => x.wall.id !== mainW.wall.id && (!sideW || x.wall.id !== sideW.wall.id)) || sideW;

    const placed = [];
    const newMeps = [];
    const mode = variant || 'family_laundry';
    const usableMain = Math.max(1100, mainW.len - mainW.halfT * 2);

    if (mode === 'compact_wc') {
      const vanW = Math.min(800, Math.max(550, Math.round(usableMain * 0.42)));
      const mVan = _placeOnWall(mainW, 'bath_vanity_100', mainW.halfT + 80 + vanW / 2, vanW);
      const mMir = _placeOnWall(mainW, 'bath_mirror_100', mainW.halfT + 80 + vanW / 2, vanW);
      const mWc = _placeOnWall(usableMain >= 1550 ? mainW : (sideW || mainW), 'wc_wall',
        usableMain >= 1550 ? (mainW.len - mainW.halfT - 340) : Math.min((sideW || mainW).len / 2, 700));
      for (const m of [mVan, mMir, mWc]) if (m) placed.push(m);
      newMeps.push({ id: global.ADekoWizards.uid('mep'), wallId: mainW.wall.id, type: 'water', offsetMm: Math.round(mainW.halfT + 80 + vanW / 2), zMm: 520, label: 'Lavabo Su/Gider' });
    } else {
      const isWalkin = mode === 'walkin_modern';
      const shCat = isWalkin ? 'shower_walkin_120' : 'shower_90';
      const shW = isWalkin ? Math.min(1200, Math.max(900, Math.round(usableMain * 0.4))) : 900;
      const mShower = _placeOnWall(mainW, shCat, mainW.halfT + shW / 2 + 20, shW);
      if (mShower) placed.push(mShower);

      const remMain = usableMain - shW - 140;
      const vanW = Math.min(1000, Math.max(650, remMain >= 750 ? Math.min(950, remMain - 80) : 800));
      const vanWall = remMain >= 750 ? mainW : (sideW || mainW);
      const vanCenter = remMain >= 750 ? (mainW.halfT + shW + 100 + vanW / 2) : Math.min(vanWall.len / 2, vanWall.halfT + 120 + vanW / 2);
      const mVan = _placeOnWall(vanWall, 'bath_vanity_100', vanCenter, vanW);
      const mMir = _placeOnWall(vanWall, 'bath_mirror_100', vanCenter, vanW);
      if (mVan) placed.push(mVan);
      if (mMir) placed.push(mMir);
      newMeps.push(
        { id: global.ADekoWizards.uid('mep'), wallId: vanWall.wall.id, type: 'water', offsetMm: Math.round(vanCenter), zMm: 520, label: 'Lavabo Su/Gider' },
        { id: global.ADekoWizards.uid('mep'), wallId: vanWall.wall.id, type: 'socket', offsetMm: Math.round(vanCenter + vanW * 0.35), zMm: 1150, label: 'Ayna Yanı Priz' }
      );

      const wcWall = sideW && sideW.wall.id !== vanWall.wall.id ? sideW : (oppW || mainW);
      const mWc = _placeOnWall(wcWall, 'wc_wall', Math.max(420, Math.min(wcWall.len - 420, wcWall.halfT + 420)));
      if (mWc) placed.push(mWc);

      const auxWall = oppW || sideW || mainW;
      if (mode === 'family_laundry') {
        const mWasher = _placeOnWall(auxWall, 'bath_washer_65', Math.max(460, auxWall.len - auxWall.halfT - 420));
        if (mWasher) placed.push(mWasher);
        newMeps.push({ id: global.ADekoWizards.uid('mep'), wallId: auxWall.wall.id, type: 'water', offsetMm: Math.round(Math.max(460, auxWall.len - auxWall.halfT - 420)), zMm: 600, label: 'Çamaşır M. Tesisat' });
      } else {
        const mTall = _placeOnWall(auxWall, 'bath_tall_45', Math.max(360, auxWall.len - auxWall.halfT - 320));
        if (mTall) placed.push(mTall);
      }
      const mTowel = _placeOnWall(wcWall, 'bath_towel_50', Math.min(wcWall.len - 380, wcWall.halfT + 1050));
      if (mTowel) placed.push(mTowel);
    }

    store.mutate((p) => {
      p.modules = (p.modules || []).filter((m) => m.category !== 'bath');
      p.modules.push(...placed);
      if (!Array.isArray(p.mepPoints)) p.mepPoints = [];
      for (const mp of newMeps) p.mepPoints.push(mp);
    }, { reason: 'auto_bathroom_applied' });

    return { ok: true, count: placed.length };
  }

  /**
   * 1-Tıkla Oto. Sabit Ev Mobilyası (Duvardan Duvara Gardırop, L-Giyinme, Vestiyer, TV Ünitesi)
   */
  function applyAutoFurnitureLayout(store, preset) {
    if (!store) return { ok: false, count: 0 };
    const selWall = store.ui.selectedType === 'wall' ? store.getSelectedEntity() : null;
    const infos = _pickTargetWalls(store.project);
    if (!infos.length) return { ok: false, count: 0, message: 'Önce oda veya duvar oluşturun.' };
    const target = (selWall && infos.find((x) => x.wall.id === selWall.id)) || infos[0];
    const side = infos.find((x) =>
      x.wall.id !== target.wall.id &&
      (Math.hypot(x.wall.x1 - target.wall.x2, x.wall.y1 - target.wall.y2) < 280 ||
       Math.hypot(x.wall.x2 - target.wall.x1, x.wall.y2 - target.wall.y1) < 280)
    ) || null;

    const netSpan = Math.max(1000, target.len - target.halfT * 2 - 40);
    const placed = [];
    const kind = preset || 'wardrobe_wall';

    if (kind === 'wardrobe_wall') {
      // Duvardan duvara sıfır boşluklu parametrik gardırop (Sürgülü veya Menteşeli eşit modül bölme)
      if (netSpan >= 1500 && netSpan <= 2800) {
        const m = _placeOnWall(target, 'wardrobe_slide_180', target.len / 2, netSpan);
        if (m) placed.push(m);
      } else {
        const count = Math.max(2, Math.round(netSpan / 950));
        const bayW = Math.floor(netSpan / count);
        let cur = target.halfT + 20;
        for (let i = 0; i < count; i++) {
          const w = i === count - 1 ? (netSpan - bayW * (count - 1)) : bayW;
          const m = _placeOnWall(target, 'wardrobe_hinged_100', cur + w / 2, w);
          if (m) placed.push(m);
          cur += w;
        }
      }
    } else if (kind === 'dressing_l') {
      const cornerW = 950;
      const mCorner = _placeOnWall(target, 'wardrobe_corner_95', target.halfT + 20 + cornerW / 2, cornerW);
      if (mCorner) placed.push(mCorner);
      let rem1 = netSpan - cornerW;
      let cur1 = target.halfT + 20 + cornerW;
      while (rem1 >= 500) {
        const w = rem1 > 1150 ? Math.min(900, Math.floor(rem1 / 2)) : rem1;
        const cat = w <= 750 ? 'wardrobe_open_60' : 'wardrobe_hinged_100';
        const m = _placeOnWall(target, cat, cur1 + w / 2, w);
        if (m) placed.push(m);
        cur1 += w;
        rem1 -= w;
      }
      if (side) {
        const netSide = Math.max(600, side.len - side.halfT * 2 - cornerW - 40);
        if (netSide >= 550) {
          const w2 = Math.min(1200, netSide);
          const m2 = _placeOnWall(side, 'wardrobe_open_60', side.halfT + cornerW + 20 + w2 / 2, w2);
          if (m2) placed.push(m2);
        }
      }
    } else if (kind === 'vestiyer') {
      const vestW = Math.min(2400, Math.max(1100, netSpan - 120));
      const m = _placeOnWall(target, 'entry_vestiyer_160', target.len / 2, vestW);
      if (m) placed.push(m);
    } else if (kind === 'tv_wall') {
      const hasSideBookcase = netSpan >= 2700;
      const bookW = hasSideBookcase ? 700 : 0;
      const tvW = Math.min(2400, Math.max(1200, netSpan - bookW - 160));
      const startX = (target.len - (tvW + bookW)) / 2;
      const mBase = _placeOnWall(target, 'tv_console_200', startX + tvW / 2, tvW);
      const mUp = _placeOnWall(target, 'tv_upper_200', startX + tvW / 2, tvW);
      if (mBase) placed.push(mBase);
      if (mUp) placed.push(mUp);
      if (hasSideBookcase) {
        const mBk = _placeOnWall(target, 'living_bookcase_80', startX + tvW + bookW / 2, bookW);
        if (mBk) placed.push(mBk);
      }
    }

    store.mutate((p) => {
      p.modules = p.modules || [];
      p.modules.push(...placed);
    }, { reason: 'auto_furniture_applied' });
    return { ok: true, count: placed.length };
  }


  // ============================================================================
  // 9. HÜCRE BAZLI SERBEST DOLAP İÇİ BÖLME MOTORU (CELL TREE — MADDE 2)
  // ============================================================================
  let _cellSeq = 1;
  function _cid() { return 'cell_' + (_cellSeq++) + '_' + Math.random().toString(36).slice(2, 5); }

  function createCellPreset(presetId) {
    if (presetId === 'wardrobe_hybrid') {
      // Üst boydan boya yüklük + Altta Sol (Askı + 3 İç Çekmece) & Sağ (5 Raf)
      return {
        id: _cid(), split: 'H', ratio: 0.78, // alt %78, üst %22 yüklük
        children: [
          {
            id: _cid(), split: 'V', ratio: 0.56,
            children: [
              { id: _cid(), split: null, content: 'hang_drawers', count: 3, doorMode: 'left' },
              { id: _cid(), split: null, content: 'shelves', count: 4, doorMode: 'right' }
            ]
          },
          { id: _cid(), split: null, content: 'shelves', count: 0, doorMode: 'double' }
        ]
      };
    }
    if (presetId === 'bath_laundry_tall') {
      // Alt Kirli Çamaşır Sepeti + Üst 3 Raf
      return {
        id: _cid(), split: 'H', ratio: 0.38,
        children: [
          { id: _cid(), split: null, content: 'laundry_basket', count: 1, doorMode: 'lift' },
          { id: _cid(), split: null, content: 'shelves', count: 3, doorMode: 'left' }
        ]
      };
    }
    if (presetId === 'vestiyer_niche') {
      // Sol Kapaklı Boy Askılık + Sağ Alt Ayakkabılık Çekmece & Üst Açık Oturma/Askı Nişi
      return {
        id: _cid(), split: 'V', ratio: 0.45,
        children: [
          { id: _cid(), split: null, content: 'hang_single', count: 1, doorMode: 'left' },
          {
            id: _cid(), split: 'H', ratio: 0.26,
            children: [
              { id: _cid(), split: null, content: 'drawers_inner', count: 2, doorMode: 'drawer_ext' },
              { id: _cid(), split: null, content: 'open_niche', count: 1, doorMode: 'none' }
            ]
          }
        ]
      };
    }
    if (presetId === 'double_hang') {
      return {
        id: _cid(), split: 'V', ratio: 0.62,
        children: [
          { id: _cid(), split: null, content: 'hang_double', count: 2, doorMode: 'double' },
          { id: _cid(), split: null, content: 'shelves', count: 5, doorMode: 'right' }
        ]
      };
    }
    return { id: _cid(), split: null, content: 'shelves', count: 2, doorMode: 'double' };
  }

  function _findCell(node, cellId) {
    if (!node) return null;
    if (node.id === cellId) return node;
    if (Array.isArray(node.children)) {
      for (const ch of node.children) {
        const hit = _findCell(ch, cellId);
        if (hit) return hit;
      }
    }
    return null;
  }

  function splitCabinetCell(tree, cellId, axis, ratio) {
    const target = _findCell(tree, cellId);
    if (!target) return false;
    const prevContent = target.content || 'shelves';
    const prevDoor = target.doorMode || 'none';
    target.split = axis === 'H' ? 'H' : 'V';
    target.ratio = Math.max(0.18, Math.min(0.82, Number(ratio) || 0.5));
    target.children = [
      { id: _cid(), split: null, content: prevContent, count: 2, doorMode: prevDoor === 'double' ? 'left' : prevDoor },
      { id: _cid(), split: null, content: 'shelves', count: 2, doorMode: prevDoor === 'double' ? 'right' : prevDoor }
    ];
    delete target.content;
    delete target.count;
    delete target.doorMode;
    return true;
  }

  function unsplitCabinetCell(tree, cellId) {
    const target = _findCell(tree, cellId);
    if (!target || !target.split) return false;
    target.split = null;
    target.content = 'shelves';
    target.count = 2;
    target.doorMode = 'double';
    delete target.children;
    delete target.ratio;
    return true;
  }

  function updateCabinetCell(tree, cellId, patch) {
    const target = _findCell(tree, cellId);
    if (!target) return false;
    if (patch.ratio != null && target.split) {
      target.ratio = Math.max(0.15, Math.min(0.85, Number(patch.ratio) || 0.5));
    }
    if (!target.split) {
      if (patch.content != null) target.content = patch.content;
      if (patch.count != null) target.count = Math.max(0, Math.min(10, parseInt(patch.count, 10) || 0));
      if (patch.doorMode != null) target.doorMode = patch.doorMode;
    }
    return true;
  }

  /**
   * mod.cellTree yapısını 3D kutular, 2D cephe hücreleri, kesim parçaları ve hırdavat BOM adetlerine derler.
   * Koordinat sistemi: X = [-W/2 .. +W/2], Y = [0 .. H] (alttan üste!), Z = [0 (arka) .. bodyD (ön)]
   */
  function compileCellTree(mod, project) {
    if (!mod || !mod.cellTree) return null;
    const style = (project && project.globalStyle) || {};
    const M = global.ADekoMaterials;
    const bodyMat = M ? M.byId(M.BODY_MATERIALS, style.bodyMaterialId) : { name: 'Beyaz MDFLAM (18mm)', grain: false };
    const doorColor = M ? M.byId(M.DOOR_COLORS, style.doorColorId) : { name: 'AGT Soft Touch Beyaz', grain: false };
    const doorStyle = M ? M.byId(M.DOOR_STYLES, style.doorStyleId) : { name: 'Düz' };
    const doorMatLabel = `${doorColor.name} (${doorStyle.name.split(' ')[0]})`;

    const T = (mod.carcassConfig && Number(mod.carcassConfig.boardThickMm)) || 18;
    const DT = (mod.carcassConfig && Number(mod.carcassConfig.doorThickMm)) || 18;
    const W = mod.w;
    const H = mod.h;
    const bodyD = Math.max(120, mod.d - DT);
    const maxNotchD = (mod.notches || []).reduce((mx, n) => Math.max(mx, n.depthMm || 0), 0);
    const clearD = Math.max(120, bodyD - maxNotchD - 20);
    const zFront = bodyD;
    const zCenter = bodyD - clearD / 2;

    const boxes3d = [];
    const elevCells = [];
    const cutParts = [];
    const hw = { hinges: 0, tandemRunners: 0, aventosLifts: 0, handles: 0, shelfPins: 0, minifix: 0, dowels: 0, hangingRods: 0, laundryBaskets: 0 };

    const addPart = (partName, group, matName, thick, lenMm, widMm, qty, edges, grain, note) => {
      if (lenMm <= 20 || widMm <= 20 || qty <= 0) return;
      cutParts.push({
        partName, group, material: matName, thickness: thick,
        lengthMm: r1(lenMm), widthMm: r1(widMm), qty,
        edges, grainLock: !!grain, note: note || 'Hücre İç Kurgu'
      });
    };

    function walk(node, x0, x1, y0, y1, depth) {
      const spanW = x1 - x0;
      const spanH = y1 - y0;
      if (spanW < 60 || spanH < 60 || depth > 8) return;

      if (node.split === 'V' && Array.isArray(node.children) && node.children.length === 2) {
        const availW = spanW - T;
        if (availW < 100) return;
        const leftW = Math.round(availW * (node.ratio || 0.5));
        const divX0 = x0 + leftW;
        const divX1 = divX0 + T;
        boxes3d.push({ kind: 'divider', x: (divX0 + divX1) / 2, y: (y0 + y1) / 2, z: zCenter, sx: T, sy: spanH, sz: clearD, matRole: 'body', nodeId: node.id });
        elevCells.push({ kind: 'divider_v', id: node.id, x0: divX0, x1: divX1, y0, y1 });
        addPart('Hücre Dikey Bölme Dikmesi', 'body', bodyMat.name, T, spanH, clearD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, 'Hücre Bölme');
        hw.minifix += 4;
        hw.dowels += 4;
        walk(node.children[0], x0, divX0, y0, y1, depth + 1);
        walk(node.children[1], divX1, x1, y0, y1, depth + 1);
        return;
      }

      if (node.split === 'H' && Array.isArray(node.children) && node.children.length === 2) {
        const availH = spanH - T;
        if (availH < 100) return;
        const botH = Math.round(availH * (node.ratio || 0.5));
        const shY0 = y0 + botH;
        const shY1 = shY0 + T;
        boxes3d.push({ kind: 'fixed_shelf', x: (x0 + x1) / 2, y: (shY0 + shY1) / 2, z: zCenter, sx: spanW, sy: T, sz: clearD, matRole: 'body', nodeId: node.id });
        elevCells.push({ kind: 'divider_h', id: node.id, x0, x1, y0: shY0, y1: shY1 });
        addPart('Hücre Yatay Sabit Tabla', 'body', bodyMat.name, T, spanW, clearD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, 'Sabit Bölme');
        hw.minifix += 4;
        hw.dowels += 4;
        walk(node.children[0], x0, x1, y0, shY0, depth + 1);
        walk(node.children[1], x0, x1, shY1, y1, depth + 1);
        return;
      }

      // Yaprak hücre (Leaf Cell)
      const content = node.content || 'shelves';
      const cnt = Math.max(0, Number(node.count != null ? node.count : 2));
      const dMode = node.doorMode || 'none';
      const cx = (x0 + x1) / 2;
      elevCells.push({ kind: 'leaf', id: node.id, x0, x1, y0, y1, content, count: cnt, doorMode: dMode });

      if (content === 'shelves' && cnt > 0) {
        for (let i = 1; i <= cnt; i++) {
          const sy = y0 + (spanH / (cnt + 1)) * i;
          boxes3d.push({ kind: 'shelf', x: cx, y: sy, z: zCenter + 5, sx: spanW - 2, sy: T, sz: clearD - 15, matRole: 'body' });
        }
        addPart('Hücre Hareketli Raf', 'body', bodyMat.name, T, spanW - 2, clearD - 15, cnt, ['0.8', '-', '-', '-'], bodyMat.grain, '');
        hw.shelfPins += cnt * 4;
      } else if (content === 'hang_single') {
        const rodY = y1 - Math.min(110, spanH * 0.12);
        boxes3d.push({ kind: 'rod', x: cx, y: rodY, z: zCenter, sx: spanW - 6, sy: 22, sz: 22, matRole: 'inox' });
        hw.hangingRods += 1;
      } else if (content === 'hang_double') {
        const rod1 = y1 - Math.min(95, spanH * 0.09);
        const rod2 = y0 + spanH * 0.48;
        boxes3d.push({ kind: 'rod', x: cx, y: rod1, z: zCenter, sx: spanW - 6, sy: 22, sz: 22, matRole: 'inox' });
        boxes3d.push({ kind: 'rod', x: cx, y: rod2, z: zCenter, sx: spanW - 6, sy: 22, sz: 22, matRole: 'inox' });
        hw.hangingRods += 2;
      } else if (content === 'drawers_inner' || content === 'hang_drawers') {
        const dCount = Math.max(1, Math.min(6, cnt || 3));
        const zoneH = content === 'hang_drawers' ? Math.min(spanH * 0.42, dCount * 195) : spanH;
        const dh = (zoneH - 4 * (dCount + 1)) / dCount;
        const drDepth = Math.max(220, clearD - 45);
        for (let i = 0; i < dCount; i++) {
          const dy = y0 + 4 + dh / 2 + i * (dh + 4);
          boxes3d.push({ kind: 'inner_drawer', x: cx, y: dy, z: zFront - 35, sx: spanW - 12, sy: Math.max(60, dh - 4), sz: T, matRole: dMode === 'drawer_ext' ? 'door' : 'body' });
        }
        if (content === 'hang_drawers') {
          const capY = y0 + zoneH + T / 2;
          boxes3d.push({ kind: 'fixed_shelf', x: cx, y: capY, z: zCenter, sx: spanW, sy: T, sz: clearD, matRole: 'body' });
          addPart('Çekmece Üstü Sabit Tabla', 'body', bodyMat.name, T, spanW, clearD, 1, ['0.8', '-', '-', '-'], bodyMat.grain, '');
          hw.minifix += 4; hw.dowels += 4;
          const rodY = y1 - Math.min(95, (spanH - zoneH) * 0.14);
          boxes3d.push({ kind: 'rod', x: cx, y: rodY, z: zCenter, sx: spanW - 6, sy: 22, sz: 22, matRole: 'inox' });
          hw.hangingRods += 1;
        }
        const frontMat = dMode === 'drawer_ext' ? doorMatLabel : bodyMat.name;
        const frontGrp = dMode === 'drawer_ext' ? 'door' : 'body';
        addPart(dMode === 'drawer_ext' ? 'Hücre Dış Çekmece Klapa' : 'Hücre İç Çekmece Klapa', frontGrp, frontMat, T, Math.max(70, dh), spanW - (dMode === 'drawer_ext' ? 4 : 26), dCount, ['2', '2', '2', '2'], false, 'Tandem Ray');
        addPart('Hücre Çekmece Yanı', 'body', bodyMat.name, T, drDepth, Math.min(165, Math.max(65, dh - 28)), dCount * 2, ['0.8', '-', '-', '-'], false, '');
        addPart('Hücre Çekmece Tabanı (8mm)', 'back', 'Beyaz MDF Arkalık (8mm)', 8, Math.max(80, spanW - 72), Math.max(80, drDepth - 20), dCount, ['-', '-', '-', '-'], false, '');
        hw.tandemRunners += dCount;
        if (dMode === 'drawer_ext') hw.handles += dCount;
      } else if (content === 'laundry_basket') {
        boxes3d.push({ kind: 'laundry', x: cx, y: (y0 + y1) / 2, z: zCenter + 15, sx: spanW - 36, sy: spanH - 40, sz: clearD - 50, matRole: 'inox' });
        hw.laundryBaskets += 1;
      }

      // Hücre ön kapakları (dMode !== 'none' ve 'drawer_ext' değilse ve dış sürgü kapak yoksa)
      if (!mod.sliding && dMode !== 'none' && dMode !== 'drawer_ext') {
        const doorH = spanH - 4;
        if (dMode === 'double' && spanW >= 240) {
          const dw = (spanW - 9) / 2;
          boxes3d.push({ kind: 'cell_door', x: x0 + 3 + dw / 2, y: (y0 + y1) / 2, z: zFront + DT / 2, sx: dw, sy: doorH, sz: DT, matRole: 'door', hinge: 'L' });
          boxes3d.push({ kind: 'cell_door', x: x1 - 3 - dw / 2, y: (y0 + y1) / 2, z: zFront + DT / 2, sx: dw, sy: doorH, sz: DT, matRole: 'door', hinge: 'R' });
          addPart('Hücre Kapak Kanadı', 'door', doorMatLabel, DT, doorH, dw, 2, ['2', '2', '2', '2'], doorColor.grain, 'Çift Kapak');
          const per = doorH > 1300 ? 4 : (doorH > 850 ? 3 : 2);
          hw.hinges += per * 2;
          hw.handles += 2;
        } else if (dMode === 'lift') {
          const dw = spanW - 4;
          boxes3d.push({ kind: 'cell_door', x: cx, y: (y0 + y1) / 2, z: zFront + DT / 2, sx: dw, sy: doorH, sz: DT, matRole: 'door', hinge: 'UP' });
          addPart('Hücre Kalkar/Devrilir Kapak', 'door', doorMatLabel, DT, doorH, dw, 1, ['2', '2', '2', '2'], doorColor.grain, 'Makaslı Kapak');
          hw.aventosLifts += 1;
          hw.handles += 1;
        } else {
          const dw = spanW - 4;
          const hSide = dMode === 'right' ? 'R' : 'L';
          boxes3d.push({ kind: 'cell_door', x: cx, y: (y0 + y1) / 2, z: zFront + DT / 2, sx: dw, sy: doorH, sz: DT, matRole: 'door', hinge: hSide });
          addPart('Hücre Kapak Kanadı', 'door', doorMatLabel, DT, doorH, dw, 1, ['2', '2', '2', '2'], doorColor.grain, hSide === 'R' ? 'Sağ Menteşe' : 'Sol Menteşe');
          const per = doorH > 1300 ? 4 : (doorH > 850 ? 3 : 2);
          hw.hinges += per;
          hw.handles += 1;
        }
      }
    }

    walk(mod.cellTree, -W / 2 + T, W / 2 - T, T, H - T, 0);
    return { boxes3d, elevCells, cutParts, hw, innerBounds: { x0: -W / 2 + T, x1: W / 2 - T, y0: T, y1: H - T } };
  }

  // ============================================================================
  // 10. ADEKO 3-KADEMELİ ZİNCİR ÖLÇÜLÜ, MENTEŞE ÜÇGENLİ & TESİSAT KOTLU USTA CEPHESİ (MADDE 4)
  // ============================================================================
  function buildMasterElevationSVG(project, wallId, unit) {
    const p = project || {};
    const u = unit || 'cm';
    const walls = (p.walls || []).filter((w) => w.renoStatus !== 'demolish');
    const wall = walls.find((w) => w.id === wallId) || walls[0];
    if (!wall || !global.ADekoGeometry) {
      return '<svg viewBox="0 0 760 440"><rect width="760" height="440" fill="#fff"/><text x="380" y="220" text-anchor="middle" fill="#64748b" font-size="13">Cephe çizimi için duvar bulunamadı</text></svg>';
    }
    const G = global.ADekoGeometry;
    const wm = G.wallMetrics(wall);
    const halfT = (wall.thickness || 150) / 2;
    const ix1 = wall.x1 + wm.nx * halfT;
    const iy1 = wall.y1 + wm.ny * halfT;
    const wallLen = Math.max(800, Math.round(wm.len));
    const wallH = Math.max(1800, Math.round(wall.height || 2700));

    const padL = 82, padR = 118, padT = 62, padB = 96;
    const vw = 780, vh = 460;
    const sc = Math.min((vw - padL - padR) / wallLen, (vh - padT - padB) / wallH);
    const ox = padL;
    const oy = padT;
    const rw = Math.round(wallLen * sc);
    const rh = Math.round(wallH * sc);
    const sx = (mmX) => Math.round((ox + mmX * sc) * 10) / 10;
    const sy = (mmZ) => Math.round((oy + (wallH - mmZ) * sc) * 10) / 10;
    const fmt = (mm) => {
      const val = toDisplayUnit(mm, u);
      return Number.isInteger(val) ? String(val) : val.toFixed(1);
    };
    const escX = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    let out = `<svg viewBox="0 0 ${vw} ${vh}" style="width:100%;height:auto;background:#fff;border:1px solid #cbd5e1;border-radius:6px;font-family:system-ui,sans-serif">`;
    // Başlık
    out += `<text x="${ox}" y="22" font-size="11.5" font-weight="800" fill="#0f172a">USTA İMALAT &amp; MONTAJ CEPHESİ — ${escX(wall.name || wall.id)} (${formatLength(wallLen, u)} × ${formatLength(wallH, u)})</text>`;
    // Duvar çerçevesi & zemin çizgisi
    out += `<rect x="${ox}" y="${oy}" width="${rw}" height="${rh}" fill="#fcfdfd" stroke="#1e293b" stroke-width="1.6"/>`;
    out += `<line x1="${ox - 24}" y1="${oy + rh}" x2="${ox + rw + 24}" y2="${oy + rh}" stroke="#0f172a" stroke-width="2.4"/>`;

    // Pencere ve Kapılar
    for (const op of (p.openings || []).filter((o) => o.wallId === wall.id)) {
      const x = sx(op.offsetMm), w = op.widthMm * sc;
      const yTop = sy((op.sillMm || 0) + op.heightMm), h = op.heightMm * sc;
      out += `<rect x="${x}" y="${yTop}" width="${w}" height="${h}" fill="${op.type === 'window' ? '#e0f2fe' : '#f1f5f9'}" stroke="#0284c7" stroke-width="1.3"/>`;
      if (op.type === 'door') {
        const right = op.hingeSide === 'R';
        const hx = right ? x + w : x, oxOpp = right ? x : x + w;
        out += `<polyline points="${oxOpp},${yTop} ${hx},${yTop + h / 2} ${oxOpp},${yTop + h}" fill="none" stroke="#0284c7" stroke-dasharray="4 3" stroke-width="1"/>`;
      } else {
        out += `<line x1="${x + w / 2}" y1="${yTop}" x2="${x + w / 2}" y2="${yTop + h}" stroke="#0284c7" stroke-width="1"/>`;
      }
    }

    // Duvardaki Modüller
    const wallMods = (p.modules || []).filter((m) => m.wallId === wall.id && !m.isDecor).map((m) => {
      const along = (m.x - ix1) * wm.tx + (m.y - iy1) * wm.ty;
      return { mod: m, s: Math.max(0, Math.round(along - m.w / 2)), e: Math.round(along + m.w / 2) };
    }).sort((a, b) => a.s - b.s);

    const drawHingeTriangle = (x0, yTop, w, h, mode) => {
      if (w < 12 || h < 12) return '';
      if (mode === 'L') return `<polyline points="${x0 + w},${yTop} ${x0},${yTop + h / 2} ${x0 + w},${yTop + h}" fill="none" stroke="#64748b" stroke-dasharray="3.5 2.5" stroke-width="0.95"/>`;
      if (mode === 'R') return `<polyline points="${x0},${yTop} ${x0 + w},${yTop + h / 2} ${x0},${yTop + h}" fill="none" stroke="#64748b" stroke-dasharray="3.5 2.5" stroke-width="0.95"/>`;
      if (mode === 'UP') return `<polyline points="${x0},${yTop + h} ${x0 + w / 2},${yTop} ${x0 + w},${yTop + h}" fill="none" stroke="#64748b" stroke-dasharray="3.5 2.5" stroke-width="0.95"/>`;
      return '';
    };

    for (const it of wallMods) {
      const m = it.mod;
      const x = sx(it.s), w = m.w * sc;
      const yBot = sy(m.z || 0), h = m.h * sc, yTop = yBot - h;
      const isUp = (m.z || 0) >= 1100;
      out += `<rect x="${x}" y="${yTop}" width="${w}" height="${h}" fill="${isUp ? '#f8fafc' : '#f1f5f3'}" stroke="#0f172a" stroke-width="1.3"/>`;
      if (m.hasPlinth && (m.z || 0) > 0) {
        out += `<rect x="${x}" y="${yBot}" width="${w}" height="${(m.z || 100) * sc}" fill="#cbd5e1" stroke="#475569" stroke-width="0.8"/>`;
      }
      // Kolon/Kiriş Kertme taraması
      for (const n of m.notches || []) {
        const nx = sx(it.s + m.w / 2 + n.u0), nw = n.widthMm * sc;
        const nz0 = n.z0LocalMm != null ? n.z0LocalMm : 0;
        const nz1 = n.z1LocalMm != null ? n.z1LocalMm : m.h;
        const nyT = sy((m.z || 0) + nz1), nh = (nz1 - nz0) * sc;
        out += `<rect x="${nx}" y="${nyT}" width="${nw}" height="${nh}" fill="rgba(245,158,11,0.22)" stroke="#d97706" stroke-dasharray="3 2" stroke-width="1.1"/>`;
      }

      // Hücre Bazlı Kurgu veya Standart Kapak/Çekmece Menteşe Üçgenleri
      if (m.cellTree) {
        const ct = compileCellTree(m, p);
        if (ct) {
          for (const ec of ct.elevCells) {
            const cx0 = sx(it.s + m.w / 2 + ec.x0), cw = (ec.x1 - ec.x0) * sc;
            const cyT = sy((m.z || 0) + ec.y1), ch = (ec.y1 - ec.y0) * sc;
            if (ec.kind === 'divider_v' || ec.kind === 'divider_h') {
              out += `<rect x="${cx0}" y="${cyT}" width="${Math.max(1.2, cw)}" height="${Math.max(1.2, ch)}" fill="#94a3b8"/>`;
            } else if (ec.kind === 'leaf') {
              if (ec.doorMode === 'double') {
                out += `<line x1="${cx0 + cw / 2}" y1="${cyT}" x2="${cx0 + cw / 2}" y2="${cyT + ch}" stroke="#475569" stroke-width="0.9"/>`;
                out += drawHingeTriangle(cx0, cyT, cw / 2, ch, 'L') + drawHingeTriangle(cx0 + cw / 2, cyT, cw / 2, ch, 'R');
              } else if (ec.doorMode === 'left' || ec.doorMode === 'right') {
                out += drawHingeTriangle(cx0, cyT, cw, ch, ec.doorMode === 'right' ? 'R' : 'L');
              } else if (ec.doorMode === 'lift') {
                out += drawHingeTriangle(cx0, cyT, cw, ch, 'UP');
              } else if (ec.doorMode === 'drawer_ext') {
                const dc = Math.max(1, ec.count || 2), dh = ch / dc;
                for (let k = 1; k < dc; k++) out += `<line x1="${cx0}" y1="${cyT + k * dh}" x2="${cx0 + cw}" y2="${cyT + k * dh}" stroke="#475569" stroke-width="0.9"/>`;
              }
            }
          }
        }
      } else if (m.drawerCount > 0 && !m.doorCount) {
        const dh = h / m.drawerCount;
        for (let i = 0; i < m.drawerCount; i++) {
          if (i > 0) out += `<line x1="${x}" y1="${yTop + i * dh}" x2="${x + w}" y2="${yTop + i * dh}" stroke="#475569" stroke-width="1"/>`;
          out += `<line x1="${x + w * 0.36}" y1="${yTop + (i + 0.5) * dh}" x2="${x + w * 0.64}" y2="${yTop + (i + 0.5) * dh}" stroke="#334155" stroke-width="1.4"/>`;
        }
      } else if (m.liftDoor) {
        out += `<line x1="${x}" y1="${yTop + h / 2}" x2="${x + w}" y2="${yTop + h / 2}" stroke="#475569" stroke-width="1"/>`;
        out += drawHingeTriangle(x, yTop, w, h, 'UP');
      } else if (m.sliding && m.doorCount >= 2) {
        out += `<line x1="${x + w / 2}" y1="${yTop}" x2="${x + w / 2}" y2="${yBot}" stroke="#475569" stroke-width="1"/>`;
        out += `<text x="${x + w * 0.25}" y="${yTop + h / 2}" text-anchor="middle" font-size="10" fill="#475569">→</text><text x="${x + w * 0.75}" y="${yTop + h / 2}" text-anchor="middle" font-size="10" fill="#475569">←</text>`;
      } else if (m.doorCount >= 2) {
        const dw = w / m.doorCount;
        for (let i = 0; i < m.doorCount; i++) {
          if (i > 0) out += `<line x1="${x + i * dw}" y1="${yTop}" x2="${x + i * dw}" y2="${yBot}" stroke="#475569" stroke-width="1"/>`;
          out += drawHingeTriangle(x + i * dw, yTop, dw, h, i % 2 === 0 ? 'L' : 'R');
        }
      } else if (m.doorCount === 1) {
        out += drawHingeTriangle(x, yTop, w, h, m.hingeSide === 'R' ? 'R' : 'L');
      }

      out += `<text x="${x + w / 2}" y="${yTop + h / 2 + 3}" text-anchor="middle" font-size="8.5" font-weight="800" fill="#0f172a">${escX(m.code)}</text>`;
    }

    // Tesisat Eksen & Kot Balonları (SU / PRZ / GAZ / BACA)
    for (const mp of (p.mepPoints || []).filter((x) => x.wallId === wall.id)) {
      const mx = sx(mp.offsetMm), my = sy(mp.zMm || 520);
      const col = mp.type === 'water' ? '#0284c7' : (mp.type === 'gas' || mp.type === 'flue' ? '#ea580c' : '#16a34a');
      const tag = mp.type === 'water' ? 'SU' : (mp.type === 'gas' ? 'GAZ' : (mp.type === 'flue' ? 'BACA' : 'PRZ'));
      out += `<circle cx="${mx}" cy="${my}" r="6.5" fill="${col}" stroke="#fff" stroke-width="1.2"/>`;
      out += `<text x="${mx}" y="${my + 2.5}" text-anchor="middle" font-size="6.2" font-weight="800" fill="#fff">${tag}</text>`;
      out += `<rect x="${mx - 31}" y="${my - 20}" width="62" height="11" rx="3" fill="rgba(255,255,255,0.92)" stroke="${col}" stroke-width="0.7"/>`;
      out += `<text x="${mx}" y="${my - 12}" text-anchor="middle" font-size="6.8" font-weight="700" fill="${col}">X:${fmt(mp.offsetMm)} Z:${fmt(mp.zMm || 520)}</text>`;
    }

    // 3-KADEMELİ YATAY ZİNCİR ÖLÇÜLENDİRME (Alt Kademe 1: Modül Tekil, Kademe 2: Grup Toplamı, Kademe 3: Tam Duvar)
    const drawHChain = (xA, xB, yLine, labelTxt, color) => {
      if (xB - xA < 6) return;
      out += `<line x1="${xA}" y1="${yLine}" x2="${xB}" y2="${yLine}" stroke="${color}" stroke-width="1"/>`;
      out += `<line x1="${xA}" y1="${yLine - 4}" x2="${xA}" y2="${yLine + 4}" stroke="${color}" stroke-width="1.1"/>`;
      out += `<line x1="${xB}" y1="${yLine - 4}" x2="${xB}" y2="${yLine + 4}" stroke="${color}" stroke-width="1.1"/>`;
      out += `<text x="${(xA + xB) / 2}" y="${yLine - 3}" text-anchor="middle" font-size="8" font-weight="700" fill="${color}">${escX(labelTxt)}</text>`;
    };

    const baseMods = wallMods.filter((x) => (x.mod.z || 0) < 1100);
    const yC1 = oy + rh + 22, yC2 = oy + rh + 44, yC3 = oy + rh + 66;
    for (const bm of baseMods) {
      drawHChain(sx(bm.s), sx(bm.e), yC1, fmt(bm.mod.w), '#0f766e');
    }
    if (baseMods.length) {
      const minS = Math.min(...baseMods.map((b) => b.s));
      const maxE = Math.max(...baseMods.map((b) => b.e));
      if (minS > 20) drawHChain(sx(0), sx(minS), yC2, fmt(minS), '#64748b');
      drawHChain(sx(minS), sx(maxE), yC2, `Grup: ${fmt(maxE - minS)}`, '#1d4ed8');
      if (wallLen - maxE > 20) drawHChain(sx(maxE), sx(wallLen), yC2, fmt(wallLen - maxE), '#64748b');
    }
    drawHChain(sx(0), sx(wallLen), yC3, `Tam Duvar: ${formatLength(wallLen, u)}`, '#0f172a');

    // Üst Dolap Zincir Ölçüsü (Tavan Üstü)
    const upMods = wallMods.filter((x) => (x.mod.z || 0) >= 1100);
    for (const um of upMods) {
      drawHChain(sx(um.s), sx(um.e), oy - 12, fmt(um.mod.w), '#1e40af');
    }

    // SAĞ DİKEY KOT ZİNCİRİ (Baza + Alt Gövde + Tezgah + Ara + Üst Gövde + Tavan Boşluğu)
    const vx1 = ox + rw + 26, vx2 = ox + rw + 68;
    const drawVChain = (zA, zB, xLine, lbl, col) => {
      if (zB - zA < 35) return;
      const y1 = sy(zB), y2 = sy(zA);
      out += `<line x1="${xLine}" y1="${y1}" x2="${xLine}" y2="${y2}" stroke="${col}" stroke-width="1"/>`;
      out += `<line x1="${xLine - 4}" y1="${y1}" x2="${xLine + 4}" y2="${y1}" stroke="${col}" stroke-width="1.1"/>`;
      out += `<line x1="${xLine - 4}" y1="${y2}" x2="${xLine + 4}" y2="${y2}" stroke="${col}" stroke-width="1.1"/>`;
      out += `<text x="${xLine + 6}" y="${(y1 + y2) / 2 + 3}" font-size="7.8" font-weight="700" fill="${col}">${escX(lbl)}</text>`;
    };
    const stdTicks = [0, 100, 820, 858, 1450, 2170, wallH].filter((z) => z <= wallH);
    for (let i = 0; i < stdTicks.length - 1; i++) {
      drawVChain(stdTicks[i], stdTicks[i + 1], vx1, fmt(stdTicks[i + 1] - stdTicks[i]), '#0369a1');
    }
    drawVChain(0, wallH, vx2, formatLength(wallH, u), '#0f172a');

    out += '</svg>';
    return out;
  }

  // ============================================================================
  // 11. DWG / DXF OTOMATİK ALTLIK ÇEVİRİCİ KÖPRÜSÜ (MADDE 7)
  // ============================================================================
  async function convertOrExtractDwgToDxf(file) {
    const buf = await file.arrayBuffer();
    // 1. Önce sunucudaki LibreDWG / ODA / Python dönüştürücü uç noktasını dene
    try {
      const res = await global.fetch('/api/cad/convert-dwg', {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name || 'plan.dwg') },
        body: buf
      });
      if (res && res.ok) {
        const data = await res.json();
        if (data && data.dxf) return { ok: true, dxf: data.dxf, source: data.engine || 'server' };
      }
    } catch (_e) { /* sunucu dışı önizlemede istemci ayrıştırıcıya düş */ }

    // 2. Dosya metin tabanlı DXF veya gömülü ASCII koordinat içeriyorsa doğrudan yakala
    const txt = new TextDecoder('latin1').decode(buf);
    if (txt.includes('SECTION') && txt.includes('ENTITIES')) {
      return { ok: true, dxf: txt, source: 'ascii_dxf' };
    }
    const verMatch = txt.slice(0, 12).match(/^AC10(\d{2})/);
    const verLabel = verMatch ? `AutoCAD DWG (AC10${verMatch[1]})` : 'Binary DWG';
    return {
      ok: false,
      version: verLabel,
      message: `${verLabel} ikili dosya algılandı. Canlı sunucuda LibreDWG (dwg2dxf) paketi kurulduğunda otomatik çevrilir veya AutoCAD'den DXF (R2000/R2013) olarak kaydedip doğrudan açabilirsiniz.`
    };
  }

  // ============================================================================
  // 11. DUVAR BOŞLUĞU ALGILAMA, OTOMATİK KAPAMA (FILLER) & DUVAR OFSET YERLEŞTİRME
  // ============================================================================
  function findWallGaps(project, wallId, opts = {}) {
    const G = global.ADekoGeometry;
    const p = project || {};
    const walls = p.walls || [];
    if (!G || !walls.length) return [];
    const wall = walls.find((w) => w.id === wallId) || walls[0];
    if (!wall) return [];

    const tier = opts.tier || 'base'; // 'base' | 'upper' | 'tall'
    const tierDefaults = tier === 'upper'
      ? { catalogId: 'filler_wall', dMm: 330, hMm: 720, zMm: 1450, probeD: 350 }
      : (tier === 'tall'
        ? { catalogId: 'filler_tall', dMm: 580, hMm: 2070, zMm: 100, probeD: 600 }
        : { catalogId: 'filler_base', dMm: 580, hMm: 720, zMm: 100, probeD: 600 });

    const wm = G.wallMetrics(wall);
    const halfT = (wall.thickness || 150) / 2;
    const ix1 = wall.x1 + wm.nx * halfT;
    const iy1 = wall.y1 + wm.ny * halfT;
    const occupied = [];

    // 1. Duvar uçlarında içe dönen bitişik duvar kalınlığını işgal olarak işle
    for (const ow of walls) {
      if (ow.id === wall.id) continue;
      const oht = (ow.thickness || 150) / 2;
      const touchesStart = Math.hypot(ow.x1 - wall.x1, ow.y1 - wall.y1) < 35 || Math.hypot(ow.x2 - wall.x1, ow.y2 - wall.y1) < 35;
      const touchesEnd = Math.hypot(ow.x1 - wall.x2, ow.y1 - wall.y2) < 35 || Math.hypot(ow.x2 - wall.x2, ow.y2 - wall.y2) < 35;
      if (touchesStart) occupied.push([0, oht]);
      if (touchesEnd) occupied.push([wm.len - oht, wm.len]);
    }

    // 2. Aynı kattaki modüller ve komşu köşe dolapları
    const matchTier = (m) => {
      if (m.isDecor) return false;
      const mz0 = m.z || 0;
      const mz1 = mz0 + (m.h || 720);
      return tier === 'upper' ? mz1 > 1250 && mz0 >= 1000 : mz0 < 1200;
    };
    for (const m of p.modules || []) {
      if (!matchTier(m)) continue;
      if (m.wallId === wall.id) {
        const along = (m.x - ix1) * wm.tx + (m.y - iy1) * wm.ty;
        occupied.push([along - m.w / 2, along + m.w / 2]);
      } else if (typeof G.getModuleFootprintPoly === 'function') {
        const poly = G.getModuleFootprintPoly(m);
        let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
        for (const pt of poly) {
          const u = (pt.x - ix1) * wm.tx + (pt.y - iy1) * wm.ty;
          const v = (pt.x - ix1) * wm.nx + (pt.y - iy1) * wm.ny;
          if (u < minU) minU = u;
          if (u > maxU) maxU = u;
          if (v < minV) minV = v;
          if (v > maxV) maxV = v;
        }
        if (maxV > 15 && minV < tierDefaults.probeD && maxU > 0 && minU < wm.len) {
          occupied.push([Math.max(0, minU), Math.min(wm.len, maxU)]);
        }
      }
    }

    // 3. Kolonlar ve kapılar
    for (const col of p.columns || []) {
      const pts = [
        { x: col.x, y: col.y },
        { x: col.x + col.w, y: col.y },
        { x: col.x + col.w, y: col.y + col.d },
        { x: col.x, y: col.y + col.d }
      ];
      let minU = Infinity, maxU = -Infinity, minV = Infinity, maxV = -Infinity;
      for (const pt of pts) {
        const u = (pt.x - ix1) * wm.tx + (pt.y - iy1) * wm.ty;
        const v = (pt.x - ix1) * wm.nx + (pt.y - iy1) * wm.ny;
        if (u < minU) minU = u;
        if (u > maxU) maxU = u;
        if (v < minV) minV = v;
        if (v > maxV) maxV = v;
      }
      if (maxV > 10 && minV < tierDefaults.probeD && maxU > 0 && minU < wm.len) {
        occupied.push([Math.max(0, minU), Math.min(wm.len, maxU)]);
      }
    }
    for (const op of p.openings || []) {
      if (op.wallId !== wall.id) continue;
      if (op.type === 'door' || (op.sillMm || 0) < (tier === 'upper' ? 1500 : 900)) {
        occupied.push([op.offsetMm, op.offsetMm + op.widthMm]);
      }
    }

    // Aralıkları birleştir
    const sorted = occupied
      .map(([a, b]) => [Math.max(0, Math.min(wm.len, a)), Math.max(0, Math.min(wm.len, b))])
      .filter(([a, b]) => b - a > 1)
      .sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const iv of sorted) {
      if (!merged.length || iv[0] > merged[merged.length - 1][1] + 1) {
        merged.push([iv[0], iv[1]]);
      } else {
        merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], iv[1]);
      }
    }

    const gaps = [];
    let cursor = 0;
    const minGap = opts.minWidthMm != null ? Number(opts.minWidthMm) : 18;
    const maxGap = opts.maxWidthMm != null ? Number(opts.maxWidthMm) : wm.len;
    const pushGap = (s, e) => {
      const w = Math.round(e - s);
      if (w < minGap || w > maxGap) return;
      const mid = (s + e) / 2;
      gaps.push({
        wallId: wall.id,
        wallName: wall.name || wall.id,
        tier,
        catalogId: tierDefaults.catalogId,
        startMm: Math.round(s),
        endMm: Math.round(e),
        widthMm: w,
        dMm: tierDefaults.dMm,
        hMm: tierDefaults.hMm,
        zMm: tierDefaults.zMm,
        x: Math.round(ix1 + wm.tx * mid),
        y: Math.round(iy1 + wm.ty * mid),
        rotDeg: wm.angleDeg
      });
    };
    for (const [s, e] of merged) {
      if (s - cursor >= minGap) pushGap(cursor, s);
      cursor = Math.max(cursor, e);
    }
    if (wm.len - cursor >= minGap) pushGap(cursor, wm.len);
    return gaps;
  }

  function fillWallGapWithPanel(store, gap) {
    if (!store || !gap) return null;
    const catalogId = gap.catalogId || (gap.tier === 'upper' ? 'filler_wall' : (gap.tier === 'tall' ? 'filler_tall' : 'filler_base'));
    const mod = store.addModuleFromCatalog(catalogId, gap.x, gap.y);
    if (!mod) return null;
    store.mutate((p) => {
      const target = (p.modules || []).find((m) => m.id === mod.id);
      if (!target) return;
      target.w = Math.max(18, gap.widthMm);
      target.d = Math.max(18, gap.dMm || target.d);
      target.h = Math.max(18, gap.hMm || target.h);
      target.z = gap.zMm != null ? gap.zMm : target.z;
      target.x = gap.x;
      target.y = gap.y;
      target.rotDeg = gap.rotDeg;
      target.wallId = gap.wallId;
      target.isFiller = true;
      target.code = gap.tier === 'upper' ? 'KPM-Ü' : (gap.tier === 'tall' ? 'KPM-B' : 'KPM-A');
      target.name = `Kapama / Kör Parça (${target.w} mm)`;
    }, { reason: 'filler_gap' });
    store.select('module', mod.id);
    return mod;
  }

  function placeModuleAtWallOffset(store, modId, wallId, offsetMm, fromEnd = false) {
    const G = global.ADekoGeometry;
    if (!store || !G) return false;
    const walls = store.project.walls || [];
    const mod = (store.project.modules || []).find((m) => m.id === modId);
    const wall = walls.find((w) => w.id === (wallId || mod?.wallId)) || walls[0];
    if (!mod || !wall) return false;
    const wm = G.wallMetrics(wall);
    const halfT = (wall.thickness || 150) / 2;
    const ix1 = wall.x1 + wm.nx * halfT;
    const iy1 = wall.y1 + wm.ny * halfT;
    const maxOff = Math.max(0, wm.len - mod.w);
    const clampedOff = Math.max(0, Math.min(maxOff, Number(offsetMm) || 0));
    const along = fromEnd ? (wm.len - clampedOff - mod.w / 2) : (clampedOff + mod.w / 2);
    store.mutate((p) => {
      const target = (p.modules || []).find((m) => m.id === modId);
      if (!target) return;
      target.wallId = wall.id;
      target.rotDeg = wm.angleDeg;
      target.x = Math.round((ix1 + wm.tx * along) * 10) / 10;
      target.y = Math.round((iy1 + wm.ty * along) * 10) / 10;
    }, { reason: 'wall_offset_move' });
    return true;
  }

  global.BudekaProSuite = {
    UNIT_FACTORS,
    toDisplayUnit,
    fromDisplayUnit,
    formatLength,
    parseVCB,
    DEFAULT_CARCASS_CONFIG,
    normalizeCarcassConfig,
    computeCarcassGeometry,
    DEFAULT_AUTO_KITCHEN_PARAMS,
    generateAutoKitchenAlternatives,
    ADEKO_TYPE_CODES,
    ADEKO_DOOR_MODELS,
    resolveAdekoType,
    clonePartWithoutEdgeBanding,
    renderOperatorLabelSVG,
    SKETCHUP_INSTRUCTOR,
    DEFAULT_SHORTCUTS,
    loadShortcuts,
    saveShortcuts,
    ensureDefaultScenes,
    applyPushPull,
    applyLinearArray,
    purgeUnusedProjectData,
    resizeWallSmart,
    buildLShapedRoomProject,
    flipOpeningSwing,
    addArchitecturalElement,
    computeSolarDirection,
    auditArchitecturalErgonomics,
    setWallRenovationStatus,
    computeRenovationSummary,
    transferRenovationToWorkItems,
    applyAutoBathroomLayout,
    applyAutoFurnitureLayout,
    createCellPreset,
    splitCabinetCell,
    unsplitCabinetCell,
    updateCabinetCell,
    compileCellTree,
    buildMasterElevationSVG,
    convertOrExtractDwgToDxf,
    findWallGaps,
    fillWallGapWithPanel,
    placeModuleAtWallOffset
  };
})(typeof window !== 'undefined' ? window : globalThis);
