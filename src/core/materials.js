/**
 * BUDEKA CAD/CAM — Malzeme, Kapak Modeli, Markalı Hırdavat, Profil ve Render Presetleri
 */
(function (global) {
  'use strict';

  const BODY_MATERIALS = [
    { id: 'mdf_white', name: 'Beyaz MDFLAM (18mm)', color: '#F3F4F6', edgeColor: '#E5E7EB', platePrice: 1850, grain: false },
    { id: 'mdf_anthracite', name: 'Antrasit MDFLAM (18mm)', color: '#3B424C', edgeColor: '#2E343C', platePrice: 2150, grain: false },
    { id: 'mdf_oak', name: 'Doğal Meşe MDFLAM (18mm)', color: '#C69C6D', edgeColor: '#B38757', platePrice: 2250, grain: true, grainDark: '#9A6F42' },
    { id: 'mdf_cashmere', name: 'Kaşmir MDFLAM (18mm)', color: '#D3CBC0', edgeColor: '#C2B9AD', platePrice: 2100, grain: false },
    { id: 'mdf_black', name: 'Siyah Mat MDFLAM (18mm)', color: '#22262C', edgeColor: '#171A1E', platePrice: 2300, grain: false }
  ];

  const DOOR_STYLES = [
    { id: 'flat', name: 'Düz Modern (Flat)', priceFactor: 1.0, roughness: 0.42 },
    { id: 'shaker', name: 'Çerçeveli Shaker (Klasik-Modern)', priceFactor: 1.28, roughness: 0.48 },
    { id: 'grooved', name: 'CNC Dikey Derzli (Grooved)', priceFactor: 1.35, roughness: 0.45 },
    { id: 'jpull', name: 'Kulpsuz J-Profil Kanal', priceFactor: 1.18, roughness: 0.35 },
    { id: 'glass', name: 'Alüminyum Çerçeve Füme Cam', priceFactor: 1.45, roughness: 0.14 },
    { id: 'louver', name: 'Country Çıtalı Kapak', priceFactor: 1.4, roughness: 0.52 }
  ];

  const DOOR_COLORS = [
    { id: 'lake_white', name: 'Mat Lake Beyaz', color: '#F7F8FA', m2Price: 1650, roughness: 0.38, metalness: 0.02, grain: false },
    { id: 'silk_cashmere', name: 'İpek Mat Kaşmir', color: '#D7CFC4', m2Price: 1750, roughness: 0.42, metalness: 0.02, grain: false },
    { id: 'sage_green', name: 'Adaçayı Yeşili Mat', color: '#7A8E7A', m2Price: 1850, roughness: 0.44, metalness: 0.02, grain: false },
    { id: 'silk_anthracite', name: 'Antrasit İpek Mat', color: '#30363E', m2Price: 1850, roughness: 0.40, metalness: 0.05, grain: false },
    { id: 'navy_blue', name: 'Gece Mavisi Mat', color: '#24384E', m2Price: 1920, roughness: 0.40, metalness: 0.04, grain: false },
    { id: 'natural_oak', name: 'Doğal Meşe Kaplama', color: '#C29460', m2Price: 2100, roughness: 0.58, metalness: 0.02, grain: true, grainDark: '#8F6438' },
    { id: 'american_walnut', name: 'Amerikan Ceviz Kaplama', color: '#6E4930', m2Price: 2350, roughness: 0.55, metalness: 0.03, grain: true, grainDark: '#472D1C' },
    { id: 'acrylic_cream', name: 'Parlak Akrilik Krem', color: '#EFE7D6', m2Price: 1950, roughness: 0.12, metalness: 0.08, grain: false },
    { id: 'cappuccino', name: 'Sütlü Kahve / Kapuçino', color: '#A8937E', m2Price: 1780, roughness: 0.38, metalness: 0.02, grain: false }
  ];

  const HANDLE_STYLES = [
    { id: 'bar_inox', name: 'Paslanmaz Bar Kulp (160mm)', color: '#CBD5E1', metalness: 0.85, roughness: 0.25, unitPrice: 145, pitchMm: 160 },
    { id: 'bar_black', name: 'Mat Siyah Bar Kulp (160mm)', color: '#1E2126', metalness: 0.4, roughness: 0.55, unitPrice: 135, pitchMm: 160 },
    { id: 'gold_edge', name: 'Fırçalı Gold Profil Kulp (128mm)', color: '#D4AF37', metalness: 0.88, roughness: 0.28, unitPrice: 190, pitchMm: 128 },
    { id: 'knob', name: 'Antik Düğme Kulp', color: '#B08D57', metalness: 0.78, roughness: 0.35, unitPrice: 110, pitchMm: 0 },
    { id: 'none', name: 'Kulpsuz (Bas-Aç / J-Kanal)', color: '#94A3B8', metalness: 0.2, roughness: 0.5, unitPrice: 120, pitchMm: 0 }
  ];

  const COUNTERTOP_MATERIALS = [
    { id: 'calacatta', name: 'Calacatta Mermer Kuvars', color: '#F4F3EF', veinColor: '#9CA3AF', pattern: 'marble', mtPrice: 6800, roughness: 0.18 },
    { id: 'quartz_white', name: 'Çimstone Beyaz Kuvars', color: '#ECEEEF', veinColor: '#D1D5DB', pattern: 'speckle', mtPrice: 6200, roughness: 0.22 },
    { id: 'granite_black', name: 'Siyah Star Galaxy Granit', color: '#1F2328', veinColor: '#64748B', pattern: 'speckle', mtPrice: 7400, roughness: 0.16 },
    { id: 'oak_butcher', name: 'Masif Meşe Ahşap Tezgah', color: '#BA8B57', veinColor: '#8B5E34', pattern: 'wood', mtPrice: 4400, roughness: 0.48 },
    { id: 'concrete_grey', name: 'Beton Efekt Antrasit', color: '#5A6068', veinColor: '#434850', pattern: 'concrete', mtPrice: 4900, roughness: 0.55 }
  ];

  const COUNTERTOP_PROFILES = [
    { id: 'bevel', name: 'Düz Pahlı Standart Kenar' },
    { id: 'bullnose', name: 'Yarım Balıksırtı (Bullnose)' },
    { id: 'waterfall', name: 'Şelale Yan Dikme İnişli' }
  ];

  const CROWN_PROFILES = [
    { id: 'modern_flat', name: 'Modern Düz Taç (50mm)' },
    { id: 'classic_molding', name: 'Klasik Kartonpiyer Taç (85mm)' },
    { id: 'light_valance', name: 'Işık Bandı Profilli Taç' }
  ];

  const BACKSPLASH_MATERIALS = [
    { id: 'metro_white', name: 'Metro Beyaz Seramik (10×20)', color: '#F6F7F9', grout: '#CBD5E1', pattern: 'subway', m2Price: 950 },
    { id: 'marble_slab', name: 'Mermer Damarlı Levha', color: '#F3F2EE', grout: '#94A3B8', pattern: 'marble', m2Price: 2400 },
    { id: 'glass_anthracite', name: 'Temperli Antrasit Cam', color: '#2B313A', grout: '#1E232B', pattern: 'solid', m2Price: 2100 },
    { id: 'hexagon_cream', name: 'Krem Altıgen Seramik', color: '#EAE2D3', grout: '#C4B8A5', pattern: 'hex', m2Price: 1250 }
  ];

  const FLOOR_MATERIALS = [
    { id: 'oak_parquet', name: 'Meşe Laminat Parke', color: '#C8A377', line: '#9E784D', pattern: 'parquet' },
    { id: 'marble_tile', name: '60×60 Açık Gri Mermer Karo', color: '#E2E4E7', line: '#B9BEC7', pattern: 'tile' },
    { id: 'concrete', name: 'Saten Beton Zemin', color: '#9BA1A8', line: '#7E848C', pattern: 'concrete' },
    { id: 'terrazzo', name: 'Terrazzo Taş Zemin', color: '#DCD8CE', line: '#9A9488', pattern: 'terrazzo' }
  ];

  const HARDWARE_BRANDS = [
    {
      id: 'blum', name: 'Blum (Avusturya — CLIP top / TANDEMBOX / AVENTOS)',
      hingePrice: 145, runnerPrice: 1180, aventosPrice: 3650, cornerPrice: 5900
    },
    {
      id: 'hafele', name: 'Häfele (Almanya — Metalla / Matrix / Free Flap)',
      hingePrice: 120, runnerPrice: 940, aventosPrice: 2950, cornerPrice: 5100
    },
    {
      id: 'samet', name: 'Samet (Türkiye — Star Track / Master / D-Lite)',
      hingePrice: 88, runnerPrice: 640, aventosPrice: 2150, cornerPrice: 3900
    },
    {
      id: 'starax', name: 'Starax / Ekonomic Yerli Seri',
      hingePrice: 75, runnerPrice: 560, aventosPrice: 1950, cornerPrice: 3450
    }
  ];

  const RENDER_PRESETS = [
    { id: 'daylight', name: 'Doğal Gün Işığı (6000K)', bg: '#DCE6F2', sunHex: 0xfff8ee, sunInt: 1.55, hemiInt: 0.85, exp: 1.12 },
    { id: 'warm_evening', name: 'Sıcak Akşam Spot + LED (3200K)', bg: '#CBD5E1', sunHex: 0xffd7a8, sunInt: 1.25, hemiInt: 0.58, exp: 1.24 },
    { id: 'studio_gallery', name: 'Mimari Stüdyo Galeri', bg: '#E5E7EB', sunHex: 0xffffff, sunInt: 1.75, hemiInt: 0.92, exp: 1.18 }
  ];

  const HARDWARE_PRICES = {
    hingeSoftClose: 95,
    drawerRunnerTandem: 680,
    aventosLift: 2450,
    cornerMechanism: 4200,
    plinthLeg: 22,
    minifixSet: 14,
    hangingBracket: 65,
    pvcEdge08PerM: 18,
    pvcEdge20PerM: 32,
    plinthPerM: 280,
    cornicePerM: 340,
    ledStripPerM: 420,
    laborInstallRate: 0.22
  };

  function byId(list, id) {
    return list.find((item) => item.id === id) || list[0];
  }

  global.ADekoMaterials = {
    BODY_MATERIALS,
    DOOR_STYLES,
    DOOR_COLORS,
    HANDLE_STYLES,
    COUNTERTOP_MATERIALS,
    COUNTERTOP_PROFILES,
    CROWN_PROFILES,
    BACKSPLASH_MATERIALS,
    FLOOR_MATERIALS,
    HARDWARE_BRANDS,
    RENDER_PRESETS,
    HARDWARE_PRICES,
    byId
  };
})(window);
