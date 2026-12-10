/**
 * BUDEKA AutoCAD 2D Teknik Blok & Sembol Kütüphanesi
 * Mutfak, Banyo, Mobilya ve Anahtar Teslim Tadilat Mimarları için
 * 32 adet standart vektörel 2D CAD bloğu (Elektrik, Tesisat/Isıtma, Mimari İşaret, Tefriş).
 */
(function (global) {
  'use strict';

  const BLOCK_CATEGORIES = [
    { id: 'all', name: 'Tümü' },
    { id: 'electrical', name: 'Elektrik & Aydınlatma' },
    { id: 'plumbing', name: 'Tesisat & Isıtma' },
    { id: 'architectural', name: 'Mimari & Pafta' },
    { id: 'furniture', name: '2D Tefriş' }
  ];

  // Her blok yerel (0,0) merkezli mm koordinatlarında vektörel primitives listesi döndürür:
  // { type: 'line'|'circle'|'arc'|'rect'|'polyline'|'text', ... }
  const BLOCK_CATALOG = [
    // --- ELEKTRİK & AYDINLATMA ---
    {
      id: 'elec_socket_1', category: 'electrical', code: 'PR-1', name: 'Tekli Topraklı Priz',
      layer: 'E-POWER-EQUP', color: '#22C55E',
      primitives: () => [
        { type: 'arc', cx: 0, cy: 0, r: 90, startAngle: Math.PI, endAngle: 0 },
        { type: 'line', x1: -110, y1: 0, x2: 110, y2: 0 },
        { type: 'line', x1: 0, y1: -90, x2: 0, y2: -150 }
      ]
    },
    {
      id: 'elec_socket_2', category: 'electrical', code: 'PR-2', name: 'İkili Topraklı Priz',
      layer: 'E-POWER-EQUP', color: '#22C55E',
      primitives: () => [
        { type: 'arc', cx: 0, cy: 0, r: 90, startAngle: Math.PI, endAngle: 0 },
        { type: 'line', x1: -110, y1: 0, x2: 110, y2: 0 },
        { type: 'line', x1: -35, y1: -85, x2: -35, y2: -150 },
        { type: 'line', x1: 35, y1: -85, x2: 35, y2: -150 }
      ]
    },
    {
      id: 'elec_socket_gfci', category: 'electrical', code: 'PR-IP44', name: 'Islak Hacim / Kapaklı Priz',
      layer: 'E-POWER-EQUP', color: '#10B981',
      primitives: () => [
        { type: 'arc', cx: 0, cy: 0, r: 90, startAngle: Math.PI, endAngle: 0 },
        { type: 'line', x1: -110, y1: 0, x2: 110, y2: 0 },
        { type: 'line', x1: 0, y1: -90, x2: 0, y2: -150 },
        { type: 'text', x: 100, y: -60, text: 'IP44', sizeMm: 75 }
      ]
    },
    {
      id: 'elec_switch_1', category: 'electrical', code: 'AN-1', name: 'Tekli Anahtar',
      layer: 'E-POWER-EQUP', color: '#EAB308',
      primitives: () => [
        { type: 'circle', cx: 0, cy: 0, r: 55 },
        { type: 'line', x1: 38, y1: -38, x2: 140, y2: -140 },
        { type: 'line', x1: 140, y1: -140, x2: 185, y2: -95 }
      ]
    },
    {
      id: 'elec_switch_2', category: 'electrical', code: 'AN-2', name: 'Komütatör Anahtar',
      layer: 'E-POWER-EQUP', color: '#EAB308',
      primitives: () => [
        { type: 'circle', cx: 0, cy: 0, r: 55 },
        { type: 'line', x1: 38, y1: -38, x2: 140, y2: -140 },
        { type: 'line', x1: 140, y1: -140, x2: 185, y2: -95 },
        { type: 'line', x1: -38, y1: -38, x2: -140, y2: -140 },
        { type: 'line', x1: -140, y1: -140, x2: -185, y2: -95 }
      ]
    },
    {
      id: 'elec_switch_vav', category: 'electrical', code: 'AN-V', name: 'Vavien Anahtar',
      layer: 'E-POWER-EQUP', color: '#F59E0B',
      primitives: () => [
        { type: 'circle', cx: 0, cy: 0, r: 55 },
        { type: 'line', x1: 38, y1: -38, x2: 140, y2: -140 },
        { type: 'line', x1: -38, y1: 38, x2: -140, y2: 140 }
      ]
    },
    {
      id: 'elec_spot', category: 'electrical', code: 'SP-LED', name: 'Tavan Spot LED',
      layer: 'E-POWER-EQUP', color: '#FACC15',
      primitives: () => [
        { type: 'circle', cx: 0, cy: 0, r: 80 },
        { type: 'circle', cx: 0, cy: 0, r: 35 },
        { type: 'line', x1: -80, y1: 0, x2: 80, y2: 0 },
        { type: 'line', x1: 0, y1: -80, x2: 0, y2: 80 }
      ]
    },
    {
      id: 'elec_sconce', category: 'electrical', code: 'APL', name: 'Duvar Aplik',
      layer: 'E-POWER-EQUP', color: '#FACC15',
      primitives: () => [
        { type: 'line', x1: -100, y1: 0, x2: 100, y2: 0 },
        { type: 'line', x1: 0, y1: 0, x2: 0, y2: -70 },
        { type: 'circle', cx: 0, cy: -115, r: 45 }
      ]
    },
    {
      id: 'elec_chandelier', category: 'electrical', code: 'AVZ', name: 'Avize / Sarkıt Aydınlatma',
      layer: 'E-POWER-EQUP', color: '#FACC15',
      primitives: () => [
        { type: 'circle', cx: 0, cy: 0, r: 160 },
        { type: 'line', x1: -113, y1: -113, x2: 113, y2: 113 },
        { type: 'line', x1: 113, y1: -113, x2: -113, y2: 113 }
      ]
    },
    {
      id: 'elec_panel', category: 'electrical', code: 'PANO', name: 'Elektrik Sigorta Panosu',
      layer: 'E-POWER-EQUP', color: '#EF4444',
      primitives: () => [
        { type: 'rect', x1: -220, y1: -90, x2: 220, y2: 90 },
        { type: 'line', x1: -220, y1: -90, x2: 220, y2: 90 },
        { type: 'text', x: -75, y: 150, text: 'PANO', sizeMm: 90 }
      ]
    },
    {
      id: 'elec_data_tv', category: 'electrical', code: 'TV/RJ', name: 'TV / Data (RJ45) Buatı',
      layer: 'E-POWER-EQUP', color: '#38BDF8',
      primitives: () => [
        { type: 'rect', x1: -90, y1: -70, x2: 90, y2: 70 },
        { type: 'line', x1: -90, y1: 70, x2: 0, y2: -70 },
        { type: 'line', x1: 0, y1: -70, x2: 90, y2: 70 }
      ]
    },
    {
      id: 'elec_led_strip', category: 'electrical', code: 'LED-Ş', name: 'Gizli Şerit LED / Trafo',
      layer: 'E-POWER-EQUP', color: '#FDE047',
      primitives: () => [
        { type: 'rect', x1: -150, y1: -40, x2: 150, y2: 40 },
        { type: 'line', x1: -120, y1: 0, x2: 120, y2: 0 },
        { type: 'text', x: -70, y: 95, text: 'LED', sizeMm: 75 }
      ]
    },

    // --- TESİSAT & ISITMA ---
    {
      id: 'plum_drain', category: 'plumbing', code: 'SZG', name: 'Yer Süzgeci (15×15)',
      layer: 'M-PLUM-FIXT', color: '#0EA5E9',
      primitives: () => [
        { type: 'rect', x1: -75, y1: -75, x2: 75, y2: 75 },
        { type: 'circle', cx: 0, cy: 0, r: 45 },
        { type: 'line', x1: -75, y1: -75, x2: 75, y2: 75 },
        { type: 'line', x1: 75, y1: -75, x2: -75, y2: 75 }
      ]
    },
    {
      id: 'plum_water_hc', category: 'plumbing', code: 'S/S', name: 'Sıcak & Soğuk Su Çıkışı',
      layer: 'M-PLUM-FIXT', color: '#0284C7',
      primitives: () => [
        { type: 'circle', cx: -65, cy: 0, r: 35 },
        { type: 'circle', cx: 65, cy: 0, r: 35 },
        { type: 'line', x1: -65, y1: 0, x2: -65, y2: -100 },
        { type: 'line', x1: 65, y1: 0, x2: 65, y2: -100 },
        { type: 'text', x: -85, y: 80, text: 'S', sizeMm: 65 },
        { type: 'text', x: 45, y: 80, text: 'C', sizeMm: 65 }
      ]
    },
    {
      id: 'plum_waste_50', category: 'plumbing', code: 'Ø50', name: 'Pis Su Gideri (Ø50)',
      layer: 'M-PLUM-FIXT', color: '#0369A1',
      primitives: () => [
        { type: 'circle', cx: 0, cy: 0, r: 50 },
        { type: 'line', x1: -35, y1: -35, x2: 35, y2: 35 },
        { type: 'text', x: 65, y: 20, text: 'Ø50', sizeMm: 70 }
      ]
    },
    {
      id: 'plum_waste_100', category: 'plumbing', code: 'Ø100', name: 'Klozet Gideri (Ø100)',
      layer: 'M-PLUM-FIXT', color: '#0369A1',
      primitives: () => [
        { type: 'circle', cx: 0, cy: 0, r: 80 },
        { type: 'circle', cx: 0, cy: 0, r: 50 },
        { type: 'text', x: 95, y: 25, text: 'Ø100', sizeMm: 75 }
      ]
    },
    {
      id: 'plum_valve', category: 'plumbing', code: 'VANA', name: 'Küresel Su Kesme Vanası',
      layer: 'M-PLUM-FIXT', color: '#38BDF8',
      primitives: () => [
        { type: 'polyline', points: [{ x: -90, y: -50 }, { x: 90, y: 50 }, { x: 90, y: -50 }, { x: -90, y: 50 }], closed: true },
        { type: 'circle', cx: 0, cy: 0, r: 22 }
      ]
    },
    {
      id: 'plum_gas_valve', category: 'plumbing', code: 'GAZ-V', name: 'Doğalgaz Kesme Vanası',
      layer: 'M-PLUM-FIXT', color: '#FACC15',
      primitives: () => [
        { type: 'polyline', points: [{ x: -90, y: -50 }, { x: 90, y: 50 }, { x: 90, y: -50 }, { x: -90, y: 50 }], closed: true },
        { type: 'line', x1: 0, y1: 0, x2: 0, y2: -90 },
        { type: 'line', x1: -45, y1: -90, x2: 45, y2: -90 }
      ]
    },
    {
      id: 'plum_combi', category: 'plumbing', code: 'KOMBİ', name: 'Yoğuşmalı Kombi (44×35)',
      layer: 'M-PLUM-FIXT', color: '#0EA5E9',
      primitives: () => [
        { type: 'rect', x1: -220, y1: -175, x2: 220, y2: 175 },
        { type: 'circle', cx: 0, cy: 0, r: 65 },
        { type: 'text', x: -130, y: 240, text: 'KOMBİ', sizeMm: 85 }
      ]
    },
    {
      id: 'plum_radiator', category: 'plumbing', code: 'RAD-100', name: 'Panel Radyatör (100×12)',
      layer: 'M-PLUM-FIXT', color: '#38BDF8',
      primitives: () => [
        { type: 'rect', x1: -500, y1: -60, x2: 500, y2: 60 },
        { type: 'line', x1: -500, y1: 0, x2: 500, y2: 0 },
        { type: 'line', x1: -450, y1: -60, x2: -450, y2: 60 },
        { type: 'line', x1: 450, y1: -60, x2: 450, y2: 60 }
      ]
    },
    {
      id: 'plum_towel_warmer', category: 'plumbing', code: 'HVLP', name: 'Banyo Havlupan (50×10)',
      layer: 'M-PLUM-FIXT', color: '#38BDF8',
      primitives: () => [
        { type: 'rect', x1: -250, y1: -45, x2: 250, y2: 45 },
        { type: 'line', x1: -220, y1: -15, x2: 220, y2: -15 },
        { type: 'line', x1: -220, y1: 15, x2: 220, y2: 15 }
      ]
    },
    {
      id: 'plum_collector', category: 'plumbing', code: 'KOL', name: 'Yerden Isıtma / Su Kollektörü',
      layer: 'M-PLUM-FIXT', color: '#0284C7',
      primitives: () => [
        { type: 'rect', x1: -300, y1: -75, x2: 300, y2: 75 },
        { type: 'line', x1: -260, y1: -25, x2: 260, y2: -25 },
        { type: 'line', x1: -260, y1: 25, x2: 260, y2: 25 },
        { type: 'text', x: -110, y: 135, text: 'KOLLEKTÖR', sizeMm: 75 }
      ]
    },

    // --- MİMARİ & PAFTA İŞARETLERİ ---
    {
      id: 'arch_elev_bubble', category: 'architectural', code: 'CEPHE', name: 'Cephe Bakış Balonu (A)',
      layer: 'A-ANNO-TEXT', color: '#EF4444',
      primitives: () => [
        { type: 'circle', cx: 0, cy: 0, r: 160 },
        { type: 'polyline', points: [{ x: -115, y: -115 }, { x: 0, y: -260 }, { x: 115, y: -115 }], closed: false },
        { type: 'text', x: -35, y: 35, text: 'A', sizeMm: 120 }
      ]
    },
    {
      id: 'arch_section_mark', category: 'architectural', code: 'KESİT', name: 'Kesit Yön İşareti (A-A)',
      layer: 'A-ANNO-TEXT', color: '#DC2626',
      primitives: () => [
        { type: 'circle', cx: 0, cy: 0, r: 130 },
        { type: 'line', x1: -260, y1: 0, x2: 260, y2: 0 },
        { type: 'polyline', points: [{ x: -90, y: -130 }, { x: 0, y: -240 }, { x: 90, y: -130 }], closed: true },
        { type: 'text', x: -35, y: 85, text: 'A', sizeMm: 100 }
      ]
    },
    {
      id: 'arch_north', category: 'architectural', code: 'KUZEY', name: 'Kuzey Oku (North)',
      layer: 'A-ANNO-TEXT', color: '#0F172A',
      primitives: () => [
        { type: 'circle', cx: 0, cy: 0, r: 180 },
        { type: 'polyline', points: [{ x: 0, y: -180 }, { x: 95, y: 110 }, { x: 0, y: 40 }, { x: -95, y: 110 }], closed: true },
        { type: 'text', x: -35, y: -210, text: 'N', sizeMm: 110 }
      ]
    },
    {
      id: 'arch_level_mark', category: 'architectural', code: 'KOT', name: 'Kot İşareti (±0.00)',
      layer: 'A-ANNO-DIMS', color: '#DC2626',
      primitives: () => [
        { type: 'polyline', points: [{ x: -90, y: -90 }, { x: 90, y: -90 }, { x: 0, y: 0 }], closed: true },
        { type: 'line', x1: -140, y1: 0, x2: 220, y2: 0 },
        { type: 'text', x: 100, y: -35, text: '±0.00', sizeMm: 85 }
      ]
    },
    {
      id: 'arch_door_swing', category: 'architectural', code: 'KAPI-90', name: '2D Kapı Açılım Bloku (90 cm)',
      layer: 'A-WALL-NEW', color: '#0F172A',
      primitives: () => [
        { type: 'line', x1: 0, y1: 0, x2: 0, y2: -900 },
        { type: 'arc', cx: 0, cy: 0, r: 900, startAngle: -Math.PI / 2, endAngle: 0 }
      ]
    },

    // --- 2D TEFRİŞ PLAN BLOKLARI ---
    {
      id: 'furn_table_4', category: 'furniture', code: 'MASA-4', name: '4 Kişilik Yemek Masası (120×80)',
      layer: 'modules', color: '#B45309',
      primitives: () => [
        { type: 'rect', x1: -600, y1: -400, x2: 600, y2: 400 },
        { type: 'rect', x1: -360, y1: -620, x2: -80, y2: -430 },
        { type: 'rect', x1: 80, y1: -620, x2: 360, y2: -430 },
        { type: 'rect', x1: -360, y1: 430, x2: -80, y2: 620 },
        { type: 'rect', x1: 80, y1: 430, x2: 360, y2: 620 }
      ]
    },
    {
      id: 'furn_table_6', category: 'furniture', code: 'MASA-6', name: '6 Kişilik Yemek Masası (180×90)',
      layer: 'modules', color: '#B45309',
      primitives: () => [
        { type: 'rect', x1: -900, y1: -450, x2: 900, y2: 450 },
        { type: 'rect', x1: -660, y1: -670, x2: -380, y2: -480 },
        { type: 'rect', x1: -140, y1: -670, x2: 140, y2: -480 },
        { type: 'rect', x1: 380, y1: -670, x2: 660, y2: -480 },
        { type: 'rect', x1: -660, y1: 480, x2: -380, y2: 670 },
        { type: 'rect', x1: -140, y1: 480, x2: 140, y2: 670 },
        { type: 'rect', x1: 380, y1: 480, x2: 660, y2: 670 }
      ]
    },
    {
      id: 'furn_sofa_3', category: 'furniture', code: 'KLT-3', name: '3\'lü Koltuk (220×90)',
      layer: 'modules', color: '#78716C',
      primitives: () => [
        { type: 'rect', x1: -1100, y1: -450, x2: 1100, y2: 450 },
        { type: 'rect', x1: -1100, y1: -450, x2: -900, y2: 450 },
        { type: 'rect', x1: 900, y1: -450, x2: 1100, y2: 450 },
        { type: 'rect', x1: -900, y1: -450, x2: 900, y2: -250 },
        { type: 'line', x1: -300, y1: -250, x2: -300, y2: 450 },
        { type: 'line', x1: 300, y1: -250, x2: 300, y2: 450 }
      ]
    },
    {
      id: 'furn_bed_double', category: 'furniture', code: 'YTK-2', name: 'Çift Kişilik Yatak (160×200)',
      layer: 'modules', color: '#78716C',
      primitives: () => [
        { type: 'rect', x1: -800, y1: -1000, x2: 800, y2: 1000 },
        { type: 'rect', x1: -720, y1: -920, x2: -60, y2: -540 },
        { type: 'rect', x1: 60, y1: -920, x2: 720, y2: -540 },
        { type: 'line', x1: -800, y1: -200, x2: 800, y2: -200 }
      ]
    },
    {
      id: 'furn_tv_unit', category: 'furniture', code: 'TV-200', name: 'TV Ünitesi (200×45)',
      layer: 'modules', color: '#78716C',
      primitives: () => [
        { type: 'rect', x1: -1000, y1: -225, x2: 1000, y2: 225 },
        { type: 'rect', x1: -650, y1: -60, x2: 650, y2: 10 }
      ]
    }
  ];

  function getBlockDef(blockId) {
    return BLOCK_CATALOG.find((b) => b.id === blockId) || null;
  }

  function _xformPt(pt, x, y, rotDeg, scale) {
    const rad = ((rotDeg || 0) * Math.PI) / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const k = scale || 1;
    const sx = pt.x * k;
    const sy = pt.y * k;
    return {
      x: Math.round((x + sx * c - sy * s) * 10) / 10,
      y: Math.round((y + sx * s + sy * c) * 10) / 10
    };
  }

  /**
   * Bir blok örneğinin (x, y, rotDeg, scale) dünya koordinatındaki vektör parçalarını döndürür.
   */
  function getWorldPrimitives(ent) {
    const def = getBlockDef(ent.blockId);
    const raw = (ent.customPrimitives || (def ? def.primitives() : [])) || [];
    const x = ent.x || 0;
    const y = ent.y || 0;
    const rot = ent.rotDeg || 0;
    const k = ent.scale || 1;
    const rad = (rot * Math.PI) / 180;
    const out = [];

    for (const p of raw) {
      if (p.type === 'line') {
        const a = _xformPt({ x: p.x1, y: p.y1 }, x, y, rot, k);
        const b = _xformPt({ x: p.x2, y: p.y2 }, x, y, rot, k);
        out.push({ type: 'line', x1: a.x, y1: a.y, x2: b.x, y2: b.y });
      } else if (p.type === 'rect') {
        const pts = [
          _xformPt({ x: p.x1, y: p.y1 }, x, y, rot, k),
          _xformPt({ x: p.x2, y: p.y1 }, x, y, rot, k),
          _xformPt({ x: p.x2, y: p.y2 }, x, y, rot, k),
          _xformPt({ x: p.x1, y: p.y2 }, x, y, rot, k)
        ];
        out.push({ type: 'polyline', points: pts, closed: true });
      } else if (p.type === 'circle') {
        const c = _xformPt({ x: p.cx, y: p.cy }, x, y, rot, k);
        out.push({ type: 'circle', cx: c.x, cy: c.y, r: Math.round(p.r * k) });
      } else if (p.type === 'arc') {
        const c = _xformPt({ x: p.cx, y: p.cy }, x, y, rot, k);
        out.push({
          type: 'arc', cx: c.x, cy: c.y, r: Math.round(p.r * k),
          startAngle: p.startAngle + rad, endAngle: p.endAngle + rad
        });
      } else if (p.type === 'polyline' && Array.isArray(p.points)) {
        out.push({
          type: 'polyline',
          points: p.points.map((q) => _xformPt(q, x, y, rot, k)),
          closed: !!p.closed
        });
      } else if (p.type === 'text') {
        const c = _xformPt({ x: p.x, y: p.y }, x, y, rot, k);
        out.push({ type: 'text', x: c.x, y: c.y, text: p.text, sizeMm: Math.round((p.sizeMm || 80) * k) });
      }
    }
    return out;
  }

  function renderBlockPreviewSvg(blockDef) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    const prims = blockDef.primitives();
    let minX = -150, minY = -150, maxX = 150, maxY = 150;
    const expand = (x, y) => {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    };
    for (const p of prims) {
      if (p.type === 'line') { expand(p.x1, p.y1); expand(p.x2, p.y2); }
      else if (p.type === 'rect') { expand(p.x1, p.y1); expand(p.x2, p.y2); }
      else if (p.type === 'circle' || p.type === 'arc') { expand(p.cx - p.r, p.cy - p.r); expand(p.cx + p.r, p.cy + p.r); }
      else if (p.type === 'polyline') { for (const q of p.points) expand(q.x, q.y); }
    }
    const pad = Math.max(40, (maxX - minX) * 0.14);
    svg.setAttribute('viewBox', `${minX - pad} ${minY - pad} ${(maxX - minX) + pad * 2} ${(maxY - minY) + pad * 2}`);
    svg.style.cssText = 'width:100%;height:56px;background:#212830;border-radius:6px;display:block;';
    const stroke = blockDef.color || '#FFFFFF';

    for (const p of prims) {
      if (p.type === 'line') {
        const el = document.createElementNS(svgNS, 'line');
        el.setAttribute('x1', p.x1); el.setAttribute('y1', p.y1);
        el.setAttribute('x2', p.x2); el.setAttribute('y2', p.y2);
        el.setAttribute('stroke', stroke); el.setAttribute('stroke-width', Math.max(4, (maxX - minX) * 0.025));
        svg.appendChild(el);
      } else if (p.type === 'rect') {
        const el = document.createElementNS(svgNS, 'rect');
        el.setAttribute('x', Math.min(p.x1, p.x2)); el.setAttribute('y', Math.min(p.y1, p.y2));
        el.setAttribute('width', Math.abs(p.x2 - p.x1)); el.setAttribute('height', Math.abs(p.y2 - p.y1));
        el.setAttribute('fill', 'none'); el.setAttribute('stroke', stroke);
        el.setAttribute('stroke-width', Math.max(4, (maxX - minX) * 0.025));
        svg.appendChild(el);
      } else if (p.type === 'circle') {
        const el = document.createElementNS(svgNS, 'circle');
        el.setAttribute('cx', p.cx); el.setAttribute('cy', p.cy); el.setAttribute('r', p.r);
        el.setAttribute('fill', 'none'); el.setAttribute('stroke', stroke);
        el.setAttribute('stroke-width', Math.max(4, (maxX - minX) * 0.025));
        svg.appendChild(el);
      } else if (p.type === 'arc') {
        const x1 = p.cx + Math.cos(p.startAngle) * p.r;
        const y1 = p.cy + Math.sin(p.startAngle) * p.r;
        const x2 = p.cx + Math.cos(p.endAngle) * p.r;
        const y2 = p.cy + Math.sin(p.endAngle) * p.r;
        const el = document.createElementNS(svgNS, 'path');
        el.setAttribute('d', `M ${x1} ${y1} A ${p.r} ${p.r} 0 0 1 ${x2} ${y2}`);
        el.setAttribute('fill', 'none'); el.setAttribute('stroke', stroke);
        el.setAttribute('stroke-width', Math.max(4, (maxX - minX) * 0.025));
        svg.appendChild(el);
      } else if (p.type === 'polyline') {
        const el = document.createElementNS(svgNS, p.closed ? 'polygon' : 'polyline');
        el.setAttribute('points', p.points.map((q) => `${q.x},${q.y}`).join(' '));
        el.setAttribute('fill', 'none'); el.setAttribute('stroke', stroke);
        el.setAttribute('stroke-width', Math.max(4, (maxX - minX) * 0.025));
        svg.appendChild(el);
      }
    }
    return svg;
  }

  function openBlockLibraryDialog(app, store) {
    let dlg = document.getElementById('budeka-cad-blocks-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'budeka-cad-blocks-dialog';
      dlg.className = 'studio-help';
      dlg.style.maxWidth = '820px';
      dlg.style.width = '95vw';
      document.body.appendChild(dlg);
    }

    let activeCat = 'all';
    let query = '';

    const render = () => {
      dlg.replaceChildren();
      const h2 = document.createElement('h2');
      h2.textContent = `2D AutoCAD Teknik Blok & Sembol Kütüphanesi (${BLOCK_CATALOG.length} Blok)`;
      dlg.appendChild(h2);

      const note = document.createElement('p');
      note.className = 'studio-note';
      note.textContent = 'Bir blok seçin → 2D planda istediğiniz yere tıklayın (yerleştirmeden önce R tuşuyla 90° döndürebilirsiniz).';
      dlg.appendChild(note);

      const topBar = document.createElement('div');
      topBar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:10px 0;';

      const searchInp = document.createElement('input');
      searchInp.type = 'search';
      searchInp.className = 'studio-search';
      searchInp.placeholder = 'Blok ara (priz, süzgeç, kombi, yatak, cephe…)';
      searchInp.value = query;
      searchInp.style.flex = '1 1 220px';
      searchInp.addEventListener('input', () => {
        query = searchInp.value;
        fillGrid();
      });
      topBar.appendChild(searchInp);

      for (const cat of BLOCK_CATEGORIES) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'studio-btn' + (activeCat === cat.id ? ' active' : '');
        b.textContent = cat.name;
        b.addEventListener('click', () => {
          activeCat = cat.id;
          render();
        });
        topBar.appendChild(b);
      }
      dlg.appendChild(topBar);

      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fill,minmax(145px,1fr));gap:10px;max-height:54vh;overflow:auto;padding:4px 2px;';
      dlg.appendChild(grid);

      const fillGrid = () => {
        grid.replaceChildren();
        const q = query.trim().toLocaleLowerCase('tr');
        const list = BLOCK_CATALOG.filter((b) => {
          const catOk = activeCat === 'all' || b.category === activeCat;
          const qOk = !q || (`${b.code} ${b.name}`).toLocaleLowerCase('tr').includes(q);
          return catOk && qOk;
        });
        for (const blk of list) {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'studio-btn';
          card.style.cssText = 'display:flex;flex-direction:column;gap:5px;padding:8px;text-align:left;align-items:stretch;';
          card.appendChild(renderBlockPreviewSvg(blk));
          const title = document.createElement('strong');
          title.style.fontSize = '12px';
          title.textContent = blk.name;
          const meta = document.createElement('small');
          meta.style.cssText = 'font-size:10.5px;color:#64748b;';
          meta.textContent = `${blk.code} · ${blk.layer}`;
          card.append(title, meta);
          card.addEventListener('click', () => {
            store.setUI({
              activeBlockId: blk.id,
              activeBlockRotDeg: 0,
              activeTool: 'place_block'
            });
            app.setViewMode('2d');
            dlg.close();
            app.toast(`Blok seçildi: ${blk.name} — Yerleştirmek için 2D plana tıklayın (R: 90° döndür)`);
          });
          grid.appendChild(card);
        }
      };

      fillGrid();

      const footer = document.createElement('div');
      footer.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;margin-top:12px;';
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'studio-primary';
      closeBtn.textContent = 'Kapat';
      closeBtn.addEventListener('click', () => dlg.close());
      footer.appendChild(closeBtn);
      dlg.appendChild(footer);
    };

    render();
    if (!dlg.open) dlg.showModal();
  }

  global.BudekaCadBlocks = {
    BLOCK_CATEGORIES,
    BLOCK_CATALOG,
    getBlockDef,
    getWorldPrimitives,
    openBlockLibraryDialog
  };
})(window);
