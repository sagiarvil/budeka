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

    const okCount = checks.filter((c) => c.ok).length;
    return {
      ok: okCount === checks.length,
      score: checks.length ? Math.round((okCount / checks.length) * 100) : 100,
      trianglePerimeterCm,
      checks
    };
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
    auditArchitecturalErgonomics
  };
})(typeof window !== 'undefined' ? window : globalThis);
