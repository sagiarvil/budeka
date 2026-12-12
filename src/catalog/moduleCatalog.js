/**
 * BUDEKA CAD/CAM — Parametrik Modül, Dekorasyon & Özel Modül Kütüphanesi
 */
(function (global) {
  'use strict';

  const CUSTOM_STORAGE_KEY = 'BUDEKA_CUSTOM_MODULES_V1';

  const MODULE_CATEGORIES = [
    { id: 'all', name: 'Tümü' },
    { id: 'base', name: 'Mutfak · Alt Dolap' },
    { id: 'wall', name: 'Mutfak · Üst Dolap' },
    { id: 'tall', name: 'Mutfak · Boy & Ankastre' },
    { id: 'island', name: 'Mutfak · Ada & Bar' },
    { id: 'appliance', name: 'Beyaz Eşya & Evye' },
    { id: 'bath', name: 'Banyo & Islak Hacim' },
    { id: 'wardrobe', name: 'Gardırop & Giyinme' },
    { id: 'coffee', name: 'Kahve Köşesi' },
    { id: 'living', name: 'TV, Vestiyer & Oda' },
    { id: 'decor', name: 'Aksesuar & Işık' },
    { id: 'custom', name: 'Özel Modüllerim' }
  ];

  const MODULE_CATALOG = [
    {
      id: 'base_1d_45', code: 'A45', category: 'base', name: 'Tek Kapaklı Alt Dolap (45)',
      w: 450, d: 580, h: 720, z: 100, minW: 250, maxW: 600, minD: 350, maxD: 750, minH: 500, maxH: 900,
      doorCount: 1, drawerCount: 0, shelfCount: 1, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      topRailOnly: false, appliance: null, desc: 'Standart tek kapaklı, 1 ara raflı alt modül'
    },
    {
      id: 'base_1d_60', code: 'A60', category: 'base', name: 'Tek Kapaklı Alt Dolap (60)',
      w: 600, d: 580, h: 720, z: 100, minW: 300, maxW: 650, minD: 350, maxD: 750, minH: 500, maxH: 900,
      doorCount: 1, drawerCount: 0, shelfCount: 1, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      appliance: null, desc: 'Geniş tek kapaklı alt dolap modülü'
    },
    {
      id: 'base_2d_80', code: 'A80', category: 'base', name: 'Çift Kapaklı Alt Dolap (80)',
      w: 800, d: 580, h: 720, z: 100, minW: 600, maxW: 1200, minD: 350, maxD: 750, minH: 500, maxH: 900,
      doorCount: 2, drawerCount: 0, shelfCount: 1, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      appliance: null, desc: 'Çift kapaklı, 1 raflı standart alt modül'
    },
    {
      id: 'base_3dr_60', code: 'Ç3-60', category: 'base', name: '3 Çekmeceli Alt Modül (60)',
      w: 600, d: 580, h: 720, z: 100, minW: 400, maxW: 1000, minD: 400, maxD: 750, minH: 600, maxH: 900,
      doorCount: 0, drawerCount: 3, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      appliance: null, desc: '1 kaşıklık + 2 derin tencere çekmecesi (Tandem ray)'
    },
    {
      id: 'base_3dr_90', code: 'Ç3-90', category: 'base', name: '3 Çekmeceli Geniş Modül (90)',
      w: 900, d: 580, h: 720, z: 100, minW: 600, maxW: 1200, minD: 400, maxD: 750, minH: 600, maxH: 900,
      doorCount: 0, drawerCount: 3, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      appliance: null, desc: '90 cm geniş tencere-tava çekmeceli modül'
    },
    {
      id: 'base_4dr_45', code: 'Ç4-45', category: 'base', name: '4 Çekmeceli Kaşıklık (45)',
      w: 450, d: 580, h: 720, z: 100, minW: 350, maxW: 700, minD: 400, maxD: 750, minH: 600, maxH: 900,
      doorCount: 0, drawerCount: 4, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      appliance: null, desc: '4 eşit/kademeli çekmeceli alt dolap'
    },
    {
      id: 'base_bottle_20', code: 'Ş20', category: 'base', name: 'Şişelik / Raylı Kiler (20)',
      w: 200, d: 580, h: 720, z: 100, minW: 150, maxW: 350, minD: 400, maxD: 700, minH: 600, maxH: 900,
      doorCount: 0, drawerCount: 1, shelfCount: 2, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      pullOut: true, appliance: null, desc: 'Teleskopik raylı dar yağdanlık/şişelik'
    },
    {
      id: 'base_sink_80', code: 'EV80', category: 'base', name: 'Evye Altı Dolabı + Evye (80)',
      w: 800, d: 580, h: 720, z: 100, minW: 600, maxW: 1200, minD: 450, maxD: 750, minH: 600, maxH: 900,
      doorCount: 2, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      topRailOnly: true, hasBack: false, appliance: 'sink', desc: 'Üst kayıtlı, su tesisatı açık, paslanmaz evye + bataryalı'
    },
    {
      id: 'base_oven_60', code: 'FR60', category: 'base', name: 'Ankastre Fırın + Ocak Modülü (60)',
      w: 600, d: 580, h: 720, z: 100, minW: 580, maxW: 900, minD: 540, maxD: 750, minH: 680, maxH: 850,
      doorCount: 0, drawerCount: 1, shelfCount: 1, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      topRailOnly: true, appliance: 'oven_hob', desc: '60 cm ankastre fırın nişi, alt tava çekmecesi + 4 gözlü ocak'
    },
    {
      id: 'base_dw_60', code: 'BM60', category: 'base', name: 'Ankastre Bulaşık Makinesi (60)',
      w: 600, d: 580, h: 720, z: 100, minW: 450, maxW: 650, minD: 550, maxD: 650, minH: 700, maxH: 850,
      doorCount: 1, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      isApplianceSlot: true, appliance: 'dishwasher', desc: 'Tam ankastre bulaşık makinesi kapağı ve gizli kontrol'
    },
    {
      id: 'base_corner_l90', code: 'K90', category: 'base', name: 'L Köşe Alt Dolap (90×90)',
      w: 900, d: 900, h: 720, z: 100, minW: 800, maxW: 1100, minD: 800, maxD: 1100, minH: 600, maxH: 900,
      doorCount: 2, drawerCount: 0, shelfCount: 1, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      corner: 'L', armDepth: 580, appliance: null, desc: 'L tipi köşe dönüş alt dolap (sepet mekanizma uyumlu)'
    },
    {
      id: 'base_blind_105', code: 'KK105', category: 'base', name: 'Kör Köşe Alt Dolap (105)',
      w: 1050, d: 580, h: 720, z: 100, minW: 950, maxW: 1250, minD: 500, maxD: 650, minH: 600, maxH: 900,
      doorCount: 1, drawerCount: 0, shelfCount: 1, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      blindCorner: true, appliance: null, desc: 'Kör köşe fasulye/kiler mekanizmalı alt dolap'
    },
    {
      id: 'wall_1d_45', code: 'Ü45', category: 'wall', name: 'Tek Kapaklı Üst Dolap (45)',
      w: 450, d: 330, h: 720, z: 1450, minW: 250, maxW: 600, minD: 280, maxD: 450, minH: 400, maxH: 1100,
      doorCount: 1, drawerCount: 0, shelfCount: 2, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      hasCrown: true, appliance: null, desc: '2 raflı tek kapaklı standart duvar dolabı'
    },
    {
      id: 'wall_2d_80', code: 'Ü80', category: 'wall', name: 'Çift Kapaklı Üst Dolap (80)',
      w: 800, d: 330, h: 720, z: 1450, minW: 600, maxW: 1200, minD: 280, maxD: 450, minH: 400, maxH: 1100,
      doorCount: 2, drawerCount: 0, shelfCount: 2, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      hasCrown: true, appliance: null, desc: '2 raflı çift kapaklı üst modül'
    },
    {
      id: 'wall_lift_80', code: 'ÜK80', category: 'wall', name: 'Kalkar Kapaklı Üst Dolap (80)',
      w: 800, d: 330, h: 720, z: 1450, minW: 500, maxW: 1200, minD: 280, maxD: 450, minH: 450, maxH: 950,
      doorCount: 2, drawerCount: 0, shelfCount: 1, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      liftDoor: true, hasCrown: true, appliance: null, desc: 'Aventos HF çift katlanır kalkar kapaklı üst dolap'
    },
    {
      id: 'wall_glass_60', code: 'ÜC60', category: 'wall', name: 'Cam Kapaklı Vitrin Üst (60)',
      w: 600, d: 330, h: 720, z: 1450, minW: 400, maxW: 1000, minD: 280, maxD: 450, minH: 450, maxH: 1050,
      doorCount: 2, drawerCount: 0, shelfCount: 2, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      glass: true, hasCrown: true, appliance: null, desc: 'Alüminyum çerçeveli füme camlı ve iç aydınlatmalı vitrin'
    },
    {
      id: 'wall_hood_60', code: 'ÜD60', category: 'wall', name: 'Davlumbaz Üst Dolabı (60)',
      w: 600, d: 330, h: 580, z: 1590, minW: 550, maxW: 900, minD: 280, maxD: 450, minH: 350, maxH: 850,
      doorCount: 2, drawerCount: 0, shelfCount: 1, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      hasCrown: true, appliance: 'built_hood', desc: 'Ocak üstü gömme aspiratör/davlumbaz dolabı'
    },
    {
      id: 'wall_corner_60', code: 'ÜK60', category: 'wall', name: 'Köşe Üst Dolap (60×60)',
      w: 600, d: 600, h: 720, z: 1450, minW: 550, maxW: 750, minD: 550, maxD: 750, minH: 450, maxH: 1050,
      doorCount: 1, drawerCount: 0, shelfCount: 2, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      corner: 'L', armDepth: 330, hasCrown: true, appliance: null, desc: 'L köşe dönüş duvar dolabı'
    },
    {
      id: 'wall_open_30', code: 'ÜR30', category: 'wall', name: 'Açık Raf / Baharatlık (30)',
      w: 300, d: 310, h: 720, z: 1450, minW: 150, maxW: 600, minD: 220, maxD: 400, minH: 400, maxH: 1050,
      doorCount: 0, drawerCount: 0, shelfCount: 3, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      openShelf: true, hasCrown: true, appliance: null, desc: 'Kapaksız dekoratif ahşap açık raf modülü'
    },
    {
      id: 'tall_pantry_60', code: 'B60', category: 'tall', name: 'Boy Kiler Dolabı (60)',
      w: 600, d: 580, h: 2070, z: 100, minW: 350, maxW: 900, minD: 400, maxD: 700, minH: 1800, maxH: 2500,
      doorCount: 2, drawerCount: 0, shelfCount: 5, dividerCount: 0, hasPlinth: true, countertopEligible: false,
      hasCrown: true, appliance: null, desc: 'Çift parçalı kapaklı tam boy kiler dolabı'
    },
    {
      id: 'tall_oven_60', code: 'BF60', category: 'tall', name: 'Boy Ankastre Fırın + Mikrodalga (60)',
      w: 600, d: 580, h: 2070, z: 100, minW: 580, maxW: 700, minD: 550, maxD: 700, minH: 1900, maxH: 2500,
      doorCount: 2, drawerCount: 2, shelfCount: 2, dividerCount: 0, hasPlinth: true, countertopEligible: false,
      hasCrown: true, appliance: 'tall_oven_mw', desc: 'Ergonomik boy fırın + mikrodalga + alt 2 çekmece kulesi'
    },
    {
      id: 'tall_fridge_80', code: 'BZ80', category: 'tall', name: 'Buzdolabı Kabini & Üst Dolap (80)',
      w: 800, d: 650, h: 2070, z: 100, minW: 650, maxW: 1050, minD: 580, maxD: 800, minH: 1950, maxH: 2500,
      doorCount: 2, drawerCount: 0, shelfCount: 1, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      hasCrown: true, appliance: 'fridge_cabinet', desc: 'Yan dikmeli buzdolabı nişi + üst kapaklı dolap'
    },
    {
      id: 'app_fridge_75', code: 'BZ-75', category: 'appliance', name: 'Inox Buzdolabı (75)',
      w: 750, d: 700, h: 1900, z: 0, minW: 600, maxW: 1000, minD: 600, maxD: 850, minH: 1650, maxH: 2150,
      doorCount: 2, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isStandaloneAppliance: true, appliance: 'fridge', desc: 'Kombi no-frost paslanmaz çelik buzdolabı'
    },
    {
      id: 'app_hood_60', code: 'DV60', category: 'appliance', name: 'T-Tipi Duvar Davlumbazı (60)',
      w: 600, d: 480, h: 750, z: 1450, minW: 550, maxW: 950, minD: 420, maxD: 600, minH: 500, maxH: 1100,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isStandaloneAppliance: true, appliance: 'wall_hood', desc: 'Cam/Inox baca tip dekoratif davlumbaz'
    },
    {
      id: 'island_180', code: 'ADA180', category: 'island', name: 'Mutfak Ada Modülü (180×90)',
      w: 1800, d: 900, h: 720, z: 100, minW: 1000, maxW: 3000, minD: 700, maxD: 1200, minH: 680, maxH: 950,
      doorCount: 3, drawerCount: 3, shelfCount: 2, dividerCount: 1, hasPlinth: true, countertopEligible: true,
      islandBarOverhang: 280, appliance: null, desc: 'Ön çekmeceli, arka oturma çıkıntılı ada ünitesi'
    },
    {
      id: 'island_sink_180', code: 'ADA-EV', category: 'island', name: 'Evyeli Mutfak Adası (180×95)',
      w: 1800, d: 950, h: 720, z: 100, minW: 1200, maxW: 3000, minD: 750, maxD: 1250, minH: 680, maxH: 950,
      doorCount: 4, drawerCount: 2, shelfCount: 1, dividerCount: 1, hasPlinth: true, countertopEligible: true,
      islandBarOverhang: 280, appliance: 'sink', desc: 'Ada üstü evyeli ve bar oturmalı merkez ünite'
    },
    {
      id: 'wardrobe_slide_180', code: 'GD-R180', category: 'wardrobe', name: 'Sürgü Kapaklı Gardırop (180)',
      w: 1800, d: 620, h: 2300, z: 100, minW: 1200, maxW: 3000, minD: 520, maxD: 750, minH: 1900, maxH: 2700,
      doorCount: 2, drawerCount: 3, shelfCount: 6, dividerCount: 1, hasPlinth: true, countertopEligible: false,
      sliding: true, hasCrown: false, appliance: null, desc: 'Alüminyum raylı sürgü kapak, iç dikey bölmeli, raf ve askı borulu'
    },
    {
      id: 'wardrobe_hinged_100', code: 'GD100', category: 'wardrobe', name: 'Menteşeli Çift Kapak Gardırop (100)',
      w: 1000, d: 580, h: 2200, z: 100, minW: 700, maxW: 1300, minD: 480, maxD: 700, minH: 1800, maxH: 2700,
      doorCount: 2, drawerCount: 2, shelfCount: 4, dividerCount: 0, hasPlinth: true, countertopEligible: false,
      appliance: null, desc: 'Askı borulu, 2 iç çekmeceli ve üst yüklüklü gardırop'
    },
    {
      id: 'bath_vanity_100', code: 'BN100', category: 'bath', name: 'Asma Banyo Lavabo Dolabı (100)',
      w: 1000, d: 480, h: 520, z: 330, minW: 550, maxW: 1500, minD: 380, maxD: 560, minH: 400, maxH: 750,
      doorCount: 0, drawerCount: 2, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      appliance: 'bath_sink', desc: 'Duvara asılı çift çekmeceli seramik lavabolu banyo dolabı'
    },
    {
      id: 'bath_mirror_100', code: 'BNA100', category: 'bath', name: 'LED Ayna Dolabı (100)',
      w: 1000, d: 160, h: 700, z: 1200, minW: 500, maxW: 1500, minD: 120, maxD: 220, minH: 500, maxH: 1000,
      doorCount: 2, drawerCount: 0, shelfCount: 2, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      mirrorFront: true, appliance: null, desc: 'Gizli etraf LED aydınlatmalı aynalı üst banyo dolabı'
    },
    {
      id: 'bath_tall_45', code: 'BN-B45', category: 'bath', name: 'Boy Banyo & Kirli Sepetli Dolap (45)',
      w: 450, d: 350, h: 1850, z: 150, minW: 320, maxW: 700, minD: 280, maxD: 500, minH: 1400, maxH: 2400,
      doorCount: 2, drawerCount: 1, shelfCount: 4, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      appliance: null, desc: 'Asma boy banyo dolabı ve alt kirli çamaşır sepeti'
    },
    {
      id: 'bath_washer_65', code: 'ÇM-K68', category: 'bath', name: 'Çamaşır + Kurutma Kulesi Kabini (68)',
      w: 680, d: 650, h: 2150, z: 0, minW: 640, maxW: 850, minD: 600, maxD: 750, minH: 1950, maxH: 2550,
      doorCount: 2, drawerCount: 0, shelfCount: 2, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      appliance: 'washer', desc: 'Çamaşır ve kurutma makinesi gizli boy kabini + deterjan rafı'
    },
    {
      id: 'bath_laundry_140', code: 'BN-ÇM140', category: 'bath', name: 'Çamaşır Makineli Hilton Lavabo Seti (140)',
      w: 1400, d: 620, h: 860, z: 0, minW: 1150, maxW: 1900, minD: 560, maxD: 700, minH: 820, maxH: 920,
      doorCount: 1, drawerCount: 2, shelfCount: 1, dividerCount: 1, hasPlinth: true, countertopEligible: false,
      appliance: 'bath_sink', desc: 'Tezgâh altı çamaşır makinesi yuvalı banyo lavabo dolabı'
    },
    ...[
      ['wc_floor','WC60','Rezervuarlı Klozet',380,650,790,0,'fixture_wc',340,460,580,740,740,860],
      ['wc_wall','WC52','Asma Klozet (Gömme Rezervuar)',360,540,420,80,'fixture_wc_wall',330,440,480,620,380,480],
      ['vessel_50','LV50','Tezgâh Üstü Çanak Lavabo',500,390,230,850,'fixture_vessel',360,750,320,500,140,300],
      ['bath_170','KV170','Küvet 170×75',1700,750,570,0,'fixture_bath',1300,1950,680,950,500,660],
      ['shower_90','DK90','Kare Cam Duşakabin 90×90',900,900,2000,0,'fixture_shower',750,1400,750,1400,1850,2250],
      ['shower_walkin_120','DK120','Walk-in Cam Duşakabin 120×90',1200,900,2000,0,'fixture_shower',850,1900,750,1200,1850,2250],
      ['bath_towel_50','HVL50','Krom Havlupan Radyatör 50×110',500,100,1100,750,'fixture_towel',400,750,80,160,700,1600]
    ].map(([id,code,name,w,d,h,z,appliance,minW,maxW,minD,maxD,minH,maxH])=>({id,code,name,category:'bath',w,d,h,z,minW,maxW,minD,maxD,minH,maxH,doorCount:0,drawerCount:0,shelfCount:0,dividerCount:0,hasPlinth:false,countertopEligible:false,isStandaloneAppliance:true,appliance,desc:'Parametrik 3D banyo vitrifiyesi'})),
    {
      id: 'wardrobe_corner_95', code: 'GD-K95', category: 'wardrobe', name: 'L-Köşe Gardırop Modülü (95×95)',
      w: 950, d: 950, h: 2300, z: 100, minW: 850, maxW: 1200, minD: 850, maxD: 1200, minH: 1900, maxH: 2700,
      doorCount: 2, drawerCount: 0, shelfCount: 5, dividerCount: 0, hasPlinth: true, countertopEligible: false,
      corner: 'L', armDepth: 580, appliance: null, desc: 'Giyinme odası 90° L köşe dönüş askı ve raf dolabı'
    },
    {
      id: 'wardrobe_open_60', code: 'GD-A60', category: 'wardrobe', name: 'Açık Giyinme Askı & Çekmeceli (60)',
      w: 600, d: 580, h: 2300, z: 100, minW: 400, maxW: 1000, minD: 450, maxD: 700, minH: 1900, maxH: 2700,
      doorCount: 0, drawerCount: 3, shelfCount: 3, dividerCount: 0, hasPlinth: true, countertopEligible: false,
      openShelf: true, appliance: null, desc: 'Kapaksız giyinme odası modülü: 3 alt çekmece + askılık + üst raf'
    },
    {
      id: 'entry_vestiyer_160', code: 'VST160', category: 'living', name: 'Antre Vestiyer & Ayakkabılık (160)',
      w: 1600, d: 420, h: 2250, z: 100, minW: 1000, maxW: 2800, minD: 340, maxD: 600, minH: 1850, maxH: 2700,
      doorCount: 3, drawerCount: 2, shelfCount: 6, dividerCount: 1, hasPlinth: true, countertopEligible: false,
      appliance: null, desc: 'Giriş holü portmanto, ayakkabılık ve askılık ünitesi'
    },
    {
      id: 'tv_console_200', code: 'TV200', category: 'living', name: 'TV Alt Konsol Ünitesi (200)',
      w: 2000, d: 420, h: 420, z: 220, minW: 1200, maxW: 3200, minD: 320, maxD: 550, minH: 300, maxH: 600,
      doorCount: 2, drawerCount: 2, shelfCount: 1, dividerCount: 1, hasPlinth: false, countertopEligible: false,
      appliance: null, desc: 'Modern asma/ayaklı salon TV alt konsol modülü'
    },
    {
      id: 'tv_upper_200', code: 'TV-Ü200', category: 'living', name: 'TV Üst Duvar Dolabı & Raf (200)',
      w: 2000, d: 300, h: 380, z: 1520, minW: 1000, maxW: 3200, minD: 240, maxD: 420, minH: 280, maxH: 650,
      doorCount: 2, drawerCount: 0, shelfCount: 1, dividerCount: 1, hasPlinth: false, countertopEligible: false,
      liftDoor: true, appliance: null, desc: 'TV üstü kalkar kapaklı yatay duvar modülü'
    },
    {
      id: 'living_bookcase_80', code: 'KTP80', category: 'living', name: 'Kitaplık & Vitrin Modülü (80)',
      w: 800, d: 360, h: 2200, z: 100, minW: 400, maxW: 1200, minD: 280, maxD: 500, minH: 1500, maxH: 2700,
      doorCount: 0, drawerCount: 2, shelfCount: 5, dividerCount: 0, hasPlinth: true, countertopEligible: false,
      openShelf: true, appliance: null, desc: 'Alt 2 çekmeceli, üst açık raflı salon/çalışma kitaplığı'
    },
    {
      id: 'living_desk_120', code: 'MSA120', category: 'living', name: 'Çalışma / Makyaj Masası (120)',
      w: 1200, d: 580, h: 750, z: 0, minW: 800, maxW: 2000, minD: 450, maxD: 750, minH: 700, maxH: 820,
      doorCount: 0, drawerCount: 2, shelfCount: 0, dividerCount: 1, hasPlinth: false, countertopEligible: false,
      appliance: null, desc: 'Çekmeceli çalışma veya yatak odası makyaj masası'
    },
    /* --- Yatak Odası Eksiksiz Set (Baza, Yatak, Komodin, Şifonyer) --- */
    {
      id: 'bed_double_160', code: 'YTK160', category: 'living', name: 'Çift Kişilik Baza + Yatak + Başlık (160×200)',
      w: 1680, d: 2120, h: 520, z: 0, minW: 1400, maxW: 2200, minD: 1900, maxD: 2300, minH: 380, maxH: 1300,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: false,
      appliance: null, desc: 'Standart çift kişilik sandıklı baza, yatak ve başlık (karyola)'
    },
    {
      id: 'bed_single_100', code: 'YTK100', category: 'living', name: 'Tek Kişilik Baza + Yatak (100×200)',
      w: 1050, d: 2080, h: 500, z: 0, minW: 900, maxW: 1300, minD: 1850, maxD: 2200, minH: 380, maxH: 1200,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: false,
      appliance: null, desc: 'Genç ve çocuk odası tek kişilik sandıklı baza ve yatak'
    },
    {
      id: 'bed_bunk_90', code: 'RNZ90', category: 'living', name: 'Ranza (Çift Katlı Yatak 90×200)',
      w: 1000, d: 2080, h: 1750, z: 0, minW: 900, maxW: 1200, minD: 1900, maxD: 2200, minH: 1550, maxH: 1950,
      doorCount: 0, drawerCount: 2, shelfCount: 1, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      appliance: null, desc: 'Çocuk odası alt çekmeceli çift katlı ranza'
    },
    {
      id: 'bed_nightstand_50', code: 'KMD50', category: 'living', name: 'Komodin (2 Çekmeceli 50)',
      w: 500, d: 420, h: 480, z: 0, minW: 350, maxW: 700, minD: 350, maxD: 550, minH: 380, maxH: 650,
      doorCount: 0, drawerCount: 2, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: false,
      appliance: null, desc: 'Yatak yanı 2 çekmeceli komodin'
    },
    {
      id: 'bed_dresser_100', code: 'ŞFN100', category: 'living', name: 'Şifonyer (4 Çekmeceli 100)',
      w: 1000, d: 480, h: 920, z: 0, minW: 600, maxW: 1500, minD: 400, maxD: 600, minH: 750, maxH: 1300,
      doorCount: 0, drawerCount: 4, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: false,
      appliance: null, desc: 'Yatak odası 4 derin çekmeceli şifonyer'
    },
    /* --- Salon, Yemek & Oturma Odası Eksiksiz Set --- */
    {
      id: 'living_sofa_3s', code: 'KLT220', category: 'living', name: '3\'lü Kanepe / Koltuk (220)',
      w: 2200, d: 920, h: 820, z: 0, minW: 1600, maxW: 3000, minD: 800, maxD: 1150, minH: 680, maxH: 980,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      appliance: null, desc: 'Salon üçlü oturma koltuğu / kanepe'
    },
    {
      id: 'living_sofa_l', code: 'LKLT260', category: 'living', name: 'L-Koltuk / Köşe Kanepe (260×170)',
      w: 2600, d: 1700, h: 820, z: 0, minW: 2000, maxW: 3600, minD: 1400, maxD: 2400, minH: 680, maxH: 980,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      corner: 'L', armDepth: 920, appliance: null, desc: 'Salon L tipi köşe koltuk takımı'
    },
    {
      id: 'living_armchair_85', code: 'BRJ85', category: 'living', name: 'Tekli Koltuk / Berjer (85)',
      w: 850, d: 820, h: 840, z: 0, minW: 650, maxW: 1100, minD: 650, maxD: 1000, minH: 700, maxH: 1050,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      appliance: null, desc: 'Tekli berjer / dinlenme koltuğu'
    },
    {
      id: 'living_coffee_table', code: 'SHP110', category: 'living', name: 'Orta Sehpa (110×65)',
      w: 1100, d: 650, h: 420, z: 0, minW: 600, maxW: 1500, minD: 450, maxD: 900, minH: 300, maxH: 550,
      doorCount: 0, drawerCount: 0, shelfCount: 1, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      appliance: null, desc: 'Salon alt raflı dikdörtgen orta sehpa'
    },
    {
      id: 'living_dining_160', code: 'YMK160', category: 'living', name: 'Yemek Masası 6 Kişilik (160×90)',
      w: 1600, d: 900, h: 750, z: 0, minW: 1000, maxW: 2600, minD: 750, maxD: 1150, minH: 720, maxH: 790,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      appliance: null, desc: 'Mutfak veya salon yemek masası'
    },
    {
      id: 'living_chair_48', code: 'SND48', category: 'living', name: 'Yemek / Çalışma Sandalyesi (48)',
      w: 480, d: 520, h: 860, z: 0, minW: 420, maxW: 620, minD: 440, maxD: 650, minH: 760, maxH: 980,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      appliance: null, desc: 'Standart yemek veya çalışma sandalyesi'
    },
    /* --- Beyaz Eşya, İklim & Dekor Eksikleri --- */
    {
      id: 'app_dryer_60', code: 'KRT60', category: 'appliance', name: 'Çamaşır / Kurutma Makinesi (60)',
      w: 600, d: 600, h: 850, z: 0, minW: 580, maxW: 650, minD: 500, maxD: 680, minH: 820, maxH: 900,
      doorCount: 1, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isStandaloneAppliance: true, appliance: 'washer', desc: 'Solo çamaşır veya ısı pompalı kurutma makinesi'
    },
    {
      id: 'app_microwave_60', code: 'MKR60', category: 'appliance', name: 'Ankastre Mikrodalga Fırın (60)',
      w: 595, d: 380, h: 388, z: 1450, minW: 550, maxW: 620, minD: 320, maxD: 450, minH: 340, maxH: 450,
      doorCount: 1, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isStandaloneAppliance: true, appliance: 'tall_oven_mw', desc: 'Gömme ankastre mikrodalga fırın'
    },
    {
      id: 'decor_ac_90', code: 'KLM90', category: 'decor', name: 'Duvar Tipi Split Klima İç Ünite (90)',
      w: 900, d: 220, h: 300, z: 2250, minW: 700, maxW: 1200, minD: 180, maxD: 280, minH: 250, maxH: 360,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'ac_unit', desc: 'Duvara monte split klima iç ünitesi'
    },
    {
      id: 'decor_radiator_120', code: 'PTK120', category: 'decor', name: 'Kalorifer Peteği / Radyatör (120)',
      w: 1200, d: 105, h: 600, z: 120, minW: 500, maxW: 2400, minD: 80, maxD: 160, minH: 400, maxH: 900,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'radiator', desc: 'Panel kalorifer peteği / radyatör'
    },
    {
      id: 'decor_rug_200', code: 'HLI200', category: 'decor', name: 'Halı / Kilim (200×300)',
      w: 2000, d: 3000, h: 16, z: 0, minW: 800, maxW: 4000, minD: 1200, maxD: 5000, minH: 8, maxH: 30,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'rug', desc: 'Salon ve yatak odası halısı'
    },
    {
      id: 'decor_stool', code: 'TAB1', category: 'decor', name: 'Bar Taburesi (Ada Oturma)',
      w: 420, d: 420, h: 760, z: 0, minW: 350, maxW: 550, minD: 350, maxD: 550, minH: 600, maxH: 850,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'bar_stool', desc: 'Ada önüne yerleştirilen ahşap/metal bar taburesi'
    },
    {
      id: 'decor_coffee', code: 'KAH1', category: 'coffee', name: 'Espresso Makinesi & Fincan Seti',
      w: 320, d: 340, h: 360, z: 900, minW: 250, maxW: 450, minD: 250, maxD: 450, minH: 250, maxH: 450,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'coffee_station', desc: 'Tezgah üstü kahve köşesi dekor objesi'
    },
    /* --- Kahve Köşesi & Kurumsal Çay/Kahve İstasyonu Modülleri --- */
    {
      id: 'coffee_station_320', code: 'KHV320', category: 'coffee', name: 'Kahve Köşesi 4 Bölmeli (320×60×90)',
      w: 3200, d: 600, h: 780, z: 120, minW: 1600, maxW: 4800, minD: 450, maxD: 850, minH: 680, maxH: 1050,
      doorCount: 4, drawerCount: 4, shelfCount: 4, dividerCount: 3, hasPlinth: true, countertopEligible: true,
      appliance: null, desc: '4×80 cm bölmeli, üst çekmece bantlı ve tezgâhlı uzun kahve köşesi'
    },
    {
      id: 'coffee_station_220', code: 'KHV220', category: 'coffee', name: 'Kurumsal Çay & Kahve İstasyonu (220×70×90)',
      w: 2200, d: 700, h: 780, z: 120, minW: 1600, maxW: 3200, minD: 550, maxD: 900, minH: 700, maxH: 1000,
      doorCount: 3, drawerCount: 1, shelfCount: 3, dividerCount: 2, hasPlinth: true, countertopEligible: true,
      appliance: null, desc: 'Makine alanı + damacana çekmecesi + atık bölmeli kurumsal istasyon'
    },
    {
      id: 'coffee_station_160', code: 'KHV160', category: 'coffee', name: 'Çift Bölmeli Kahve & Çay Modülü (160×65×90)',
      w: 1600, d: 650, h: 780, z: 120, minW: 1200, maxW: 2400, minD: 500, maxD: 850, minH: 680, maxH: 1000,
      doorCount: 2, drawerCount: 0, shelfCount: 2, dividerCount: 1, hasPlinth: true, countertopEligible: true,
      appliance: null, desc: 'Modüler çift kapaklı çay/kahve servis alt modülü'
    },
    {
      id: 'coffee_bar_120', code: 'KHV120', category: 'coffee', name: 'Kompakt Ev Kahve Barı (120×55×90)',
      w: 1200, d: 550, h: 780, z: 120, minW: 800, maxW: 1800, minD: 400, maxD: 700, minH: 680, maxH: 1000,
      doorCount: 2, drawerCount: 1, shelfCount: 2, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      appliance: null, desc: 'Ev tipi şık kahve köşesi alt dolabı'
    },
    {
      id: 'coffee_panel_320', code: 'KHV-Ü320', category: 'coffee', name: 'Kahve Köşesi Işıklı Arka Pano & Raf (320)',
      w: 3200, d: 280, h: 1250, z: 900, minW: 1600, maxW: 4800, minD: 180, maxD: 400, minH: 800, maxH: 1600,
      doorCount: 0, drawerCount: 0, shelfCount: 1, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      openShelf: true, appliance: null, desc: 'Logo alanlı, LED raf aydınlatmalı 320 cm arka pano'
    },
    {
      id: 'coffee_panel_160', code: 'KHV-Ü160', category: 'coffee', name: 'Kahve Köşesi Arka Pano & Raf (160)',
      w: 1600, d: 280, h: 1250, z: 900, minW: 1000, maxW: 2400, minD: 180, maxD: 400, minH: 800, maxH: 1600,
      doorCount: 0, drawerCount: 0, shelfCount: 1, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      openShelf: true, appliance: null, desc: '160 cm modüler ışıklı arka pano ve fincan rafı'
    },
    {
      id: 'coffee_waste_40', code: 'KHV-AT40', category: 'coffee', name: 'Atık & Bardak Dispenser Modülü (40)',
      w: 400, d: 600, h: 780, z: 120, minW: 300, maxW: 650, minD: 450, maxD: 750, minH: 680, maxH: 950,
      doorCount: 1, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      appliance: null, desc: 'Tezgâh üstü çöp girişli çift atık ve dispenser ünitesi'
    },
    {
      id: 'coffee_dispenser_60', code: 'KHV-DM60', category: 'coffee', segment: 'kurumsal', name: 'Damacana Çekmecesi & Servis Modülü (60)',
      w: 600, d: 600, h: 780, z: 120, minW: 450, maxW: 900, minD: 500, maxD: 800, minH: 680, maxH: 950,
      doorCount: 0, drawerCount: 2, shelfCount: 1, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      appliance: null, desc: 'Ağır raylı damacana çekmecesi ve üst bardaklık nişi'
    },
    /* --- Kahve Köşem Gerçek Model Kataloğu (Ev / Ofis & Klinik / Kurumsal) --- */
    /* EV (90–170 cm MDF) */
    { id: 'kk_riva_90', code: 'RIVA 90', category: 'coffee', segment: 'ev', family: 'kemerli', name: 'Riva 90 Kemerli Sensör LED', w: 900, d: 450, h: 2050, z: 0, minW: 700, maxW: 1200, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 2, drawerCount: 1, shelfCount: 3, dividerCount: 0, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#EFECE6', body: '#D9CFC1' }, desc: 'Ev tipi kemerli niş, sensörlü LED aydınlatmalı kahve köşesi (90×45×205 cm)' },
    { id: 'kk_riva_130_sol', code: 'RIVA 130 SOL', category: 'coffee', segment: 'ev', family: 'kemerli', name: 'Riva 130 Sol Cam Vitrinli', w: 1300, d: 450, h: 2050, z: 0, minW: 1100, maxW: 1600, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#EFECE6', body: '#D9CFC1' }, desc: 'Sol cam vitrinli, kemerli niş ve fincan raflı MDF kahve köşesi (130×45×205 cm)' },
    { id: 'kk_riva_130_sag', code: 'RIVA 130 SAĞ', category: 'coffee', segment: 'ev', family: 'kemerli', name: 'Riva 130 Sağ Cam Vitrinli', w: 1300, d: 450, h: 2050, z: 0, minW: 1100, maxW: 1600, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#EFECE6', body: '#D9CFC1' }, desc: 'Sağ cam vitrinli, kemerli niş ve fincan raflı MDF kahve köşesi (130×45×205 cm)' },
    { id: 'kk_riva_170', code: 'RIVA 170', category: 'coffee', segment: 'ev', family: 'kemerli', name: 'Riva 170 Geniş Kemerli', w: 1700, d: 450, h: 2050, z: 0, minW: 1500, maxW: 2200, minD: 400, maxD: 600, minH: 1850, maxH: 2400, doorCount: 4, drawerCount: 2, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#EFECE6', body: '#D9CFC1' }, desc: 'Geniş kemerli, çift vitrinli ev tipi kahve köşesi (170×45×205 cm)' },
    { id: 'kk_arco_nero_170', code: 'ARCO NERO 170', category: 'coffee', segment: 'ev', family: 'kemerli', name: 'Arco Nero 170 Kemerli Çift Vitrinli', w: 1700, d: 450, h: 2050, z: 0, minW: 1500, maxW: 2200, minD: 400, maxD: 600, minH: 1850, maxH: 2400, doorCount: 4, drawerCount: 2, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#2B2F36', body: '#1F2328' }, desc: 'Antrasit/siyah kemerli çift vitrinli lüks ev kahve köşesi (170×45×205 cm)' },
    { id: 'kk_arco_dore_170', code: 'ARCO DORE 170', category: 'coffee', segment: 'ev', family: 'kemerli', name: 'Arco Dore 170 Kemerli Gold Detaylı', w: 1700, d: 450, h: 2050, z: 0, minW: 1500, maxW: 2200, minD: 400, maxD: 600, minH: 1850, maxH: 2400, doorCount: 4, drawerCount: 2, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#E8E0D2', body: '#C6A87D' }, desc: 'Sıcak bej ve gold detaylı kemerli çift vitrinli model (170×45×205 cm)' },
    { id: 'kk_pura_170', code: 'PURA 170', category: 'coffee', segment: 'ev', family: 'minimal', name: 'Pura 170 Minimal MDF', w: 1700, d: 450, h: 2050, z: 0, minW: 1500, maxW: 2200, minD: 400, maxD: 600, minH: 1850, maxH: 2400, doorCount: 4, drawerCount: 2, shelfCount: 4, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#F5F4F0', body: '#EAE6DF' }, desc: 'Kulpsuz düz hatlı minimal ev tipi kahve köşesi (170×45×205 cm)' },
    { id: 'kk_claro_90', code: 'CLARO 90', category: 'coffee', segment: 'ev', family: 'minimal', name: 'Claro 90 Kırık Beyaz', w: 900, d: 450, h: 2050, z: 0, minW: 700, maxW: 1200, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 2, drawerCount: 1, shelfCount: 3, dividerCount: 0, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#F3F1EB', body: '#E6E2D8' }, desc: 'Kırık beyaz kompakt minimal kahve köşesi (90×45×205 cm)' },
    { id: 'kk_claro_130_sol', code: 'CLARO 130 SOL', category: 'coffee', segment: 'ev', family: 'minimal', name: 'Claro 130 Sol Kırık Beyaz', w: 1300, d: 450, h: 2050, z: 0, minW: 1100, maxW: 1600, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#F3F1EB', body: '#E6E2D8' }, desc: 'Sol boy modüllü, kırık beyaz minimal kahve köşesi (130×45×205 cm)' },
    { id: 'kk_claro_130_sag', code: 'CLARO 130 SAĞ', category: 'coffee', segment: 'ev', family: 'minimal', name: 'Claro 130 Sağ Kırık Beyaz', w: 1300, d: 450, h: 2050, z: 0, minW: 1100, maxW: 1600, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#F3F1EB', body: '#E6E2D8' }, desc: 'Sağ boy modüllü, kırık beyaz minimal kahve köşesi (130×45×205 cm)' },
    { id: 'kk_claro_170', code: 'CLARO 170', category: 'coffee', segment: 'ev', family: 'minimal', name: 'Claro 170 Kırık Beyaz Geniş', w: 1700, d: 450, h: 2050, z: 0, minW: 1500, maxW: 2200, minD: 400, maxD: 600, minH: 1850, maxH: 2400, doorCount: 4, drawerCount: 2, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#F3F1EB', body: '#E6E2D8' }, desc: 'Geniş kırık beyaz minimal MDF kahve köşesi (170×45×205 cm)' },
    { id: 'kk_duna_90', code: 'DUNA 90', category: 'coffee', segment: 'ev', family: 'fugali', name: 'Duna 90 Dikey Fugalı Kum Beji', w: 900, d: 450, h: 2050, z: 0, minW: 700, maxW: 1200, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 2, drawerCount: 1, shelfCount: 3, dividerCount: 0, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#D8CCBB', body: '#C7B8A3' }, desc: 'Dikey fugalı kum beji kompakt ev kahve köşesi (90×45×205 cm)' },
    { id: 'kk_duna_130_sol', code: 'DUNA 130 SOL', category: 'coffee', segment: 'ev', family: 'fugali', name: 'Duna 130 Sol Dikey Fugalı', w: 1300, d: 450, h: 2050, z: 0, minW: 1100, maxW: 1600, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#D8CCBB', body: '#C7B8A3' }, desc: 'Sol dikey fugalı kum beji MDF kahve köşesi (130×45×205 cm)' },
    { id: 'kk_duna_130_sag', code: 'DUNA 130 SAĞ', category: 'coffee', segment: 'ev', family: 'fugali', name: 'Duna 130 Sağ Dikey Fugalı', w: 1300, d: 450, h: 2050, z: 0, minW: 1100, maxW: 1600, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#D8CCBB', body: '#C7B8A3' }, desc: 'Sağ dikey fugalı kum beji MDF kahve köşesi (130×45×205 cm)' },
    { id: 'kk_duna_170', code: 'DUNA 170', category: 'coffee', segment: 'ev', family: 'fugali', name: 'Duna 170 Dikey Fugalı Geniş', w: 1700, d: 450, h: 2050, z: 0, minW: 1500, maxW: 2200, minD: 400, maxD: 600, minH: 1850, maxH: 2400, doorCount: 4, drawerCount: 2, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#D8CCBB', body: '#C7B8A3' }, desc: 'Geniş dikey fugalı kum beji MDF kahve köşesi (170×45×205 cm)' },
    { id: 'kk_terra_130_sol', code: 'TERRA 130 SOL', category: 'coffee', segment: 'ev', family: 'fugali', name: 'Terra 130 Sol Toprak Tonu', w: 1300, d: 450, h: 2050, z: 0, minW: 1100, maxW: 1600, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#A98A73', body: '#8C6E58' }, desc: 'Toprak tonlarında sol yönlü ev kahve köşesi (130×45×205 cm)' },
    { id: 'kk_terra_130_sag', code: 'TERRA 130 SAĞ', category: 'coffee', segment: 'ev', family: 'fugali', name: 'Terra 130 Sağ Toprak Tonu', w: 1300, d: 450, h: 2050, z: 0, minW: 1100, maxW: 1600, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#A98A73', body: '#8C6E58' }, desc: 'Toprak tonlarında sağ yönlü ev kahve köşesi (130×45×205 cm)' },
    { id: 'kk_natura_90', code: 'NATURA 90', category: 'coffee', segment: 'ev', family: 'minimal', name: 'Natura 90 Doğal Ahşap', w: 900, d: 450, h: 2050, z: 0, minW: 700, maxW: 1200, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 2, drawerCount: 1, shelfCount: 3, dividerCount: 0, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#C19A6B', body: '#A67F52' }, desc: 'Doğal meşe/ahşap dokulu kompakt kahve köşesi (90×45×205 cm)' },
    { id: 'kk_natura_130_sol', code: 'NATURA 130 SOL', category: 'coffee', segment: 'ev', family: 'minimal', name: 'Natura 130 Sol Doğal Ahşap', w: 1300, d: 450, h: 2050, z: 0, minW: 1100, maxW: 1600, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#C19A6B', body: '#A67F52' }, desc: 'Doğal ahşap dokulu sol yönlü kahve köşesi (130×45×205 cm)' },
    { id: 'kk_natura_130_sag', code: 'NATURA 130 SAĞ', category: 'coffee', segment: 'ev', family: 'minimal', name: 'Natura 130 Sağ Doğal Ahşap', w: 1300, d: 450, h: 2050, z: 0, minW: 1100, maxW: 1600, minD: 380, maxD: 600, minH: 1850, maxH: 2400, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#C19A6B', body: '#A67F52' }, desc: 'Doğal ahşap dokulu sağ yönlü kahve köşesi (130×45×205 cm)' },
    { id: 'kk_natura_170', code: 'NATURA 170', category: 'coffee', segment: 'ev', family: 'minimal', name: 'Natura 170 Doğal Ahşap Geniş', w: 1700, d: 450, h: 2050, z: 0, minW: 1500, maxW: 2200, minD: 400, maxD: 600, minH: 1850, maxH: 2400, doorCount: 4, drawerCount: 2, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#C19A6B', body: '#A67F52' }, desc: 'Doğal ahşap dokulu geniş ev kahve köşesi (170×45×205 cm)' },
    /* KÜÇÜK OFİS & KLİNİK (80–180 cm) */
    { id: 'kk_pico_80', code: 'PICO 80', category: 'coffee', segment: 'ofis', family: 'kompakt', name: 'Pico 80 Kompakt Büro Ünitesi', w: 800, d: 500, h: 920, z: 0, minW: 600, maxW: 1100, minD: 450, maxD: 650, minH: 820, maxH: 1100, doorCount: 2, drawerCount: 1, shelfCount: 1, dividerCount: 0, hasPlinth: true, countertopEligible: true, defaultColors: { door: '#4B5563', body: '#374151' }, desc: 'Küçük ofis ve oda içi kompakt tezgâhlı kahve dolabı (80×50×92 cm)' },
    { id: 'kk_niche_90', code: 'NICHE 90', category: 'coffee', segment: 'ofis', family: 'kompakt', name: 'Niche 90 Klinik & Muayenehane', w: 900, d: 520, h: 1880, z: 0, minW: 750, maxW: 1200, minD: 450, maxD: 650, minH: 1700, maxH: 2200, doorCount: 2, drawerCount: 1, shelfCount: 3, dividerCount: 0, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#E5E7EB', body: '#D1D5DB' }, desc: 'Klinik ve muayenehane için hijyenik yüksek niş modül (90×52×188 cm)' },
    { id: 'kk_counter_100', code: 'COUNTER 100', category: 'coffee', segment: 'ofis', family: 'kompakt', name: 'Counter 100 VIP Karşılama', w: 1000, d: 550, h: 1080, z: 0, minW: 850, maxW: 1400, minD: 480, maxD: 700, minH: 900, maxH: 1200, doorCount: 2, drawerCount: 1, shelfCount: 2, dividerCount: 0, hasPlinth: true, countertopEligible: true, defaultColors: { door: '#374151', body: '#1F2937' }, desc: 'VIP müşteri karşılama ve bekleme alanı kahve bankosu (100×55×108 cm)' },
    { id: 'kk_solo_110', code: 'SOLO 110', category: 'coffee', segment: 'ofis', family: 'kompakt', name: 'Solo 110 Hukuk & Danışmanlık Barı', w: 1100, d: 550, h: 2040, z: 0, minW: 900, maxW: 1400, minD: 480, maxD: 700, minH: 1850, maxH: 2300, doorCount: 2, drawerCount: 2, shelfCount: 4, dividerCount: 0, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#6B4F3B', body: '#4A3628' }, desc: 'Hukuk ve mali müşavirlik ofisleri için dikey bar (110×55×204 cm)' },
    { id: 'kk_line_120', code: 'LINE 120', category: 'coffee', segment: 'ofis', family: 'kompakt', name: 'Line 120 Küçük Ofis İstasyonu', w: 1200, d: 550, h: 1980, z: 0, minW: 1000, maxW: 1600, minD: 480, maxD: 700, minH: 1800, maxH: 2300, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#CBD5E1', body: '#475569' }, desc: 'Küçük şirket ofisleri için dengeli servis istasyonu (120×55×198 cm)' },
    { id: 'kk_studio_140', code: 'STUDIO 140', category: 'coffee', segment: 'ofis', family: 'sogutucu', name: 'Studio 140 Soğutucu Nişli Ofis', w: 1400, d: 580, h: 2100, z: 0, minW: 1200, maxW: 1800, minD: 520, maxD: 750, minH: 1900, maxH: 2400, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#94A3B8', body: '#334155' }, desc: 'Mini buzdolabı nişli, depolamalı stüdyo kahve ünitesi (140×58×210 cm)' },
    { id: 'kk_flex_160', code: 'FLEX 160', category: 'coffee', segment: 'ofis', family: 'sogutucu', name: 'Flex 160 Coworking İstasyonu', w: 1600, d: 600, h: 2100, z: 0, minW: 1400, maxW: 2100, minD: 550, maxD: 780, minH: 1900, maxH: 2400, doorCount: 4, drawerCount: 2, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#64748B', body: '#1E293B' }, desc: 'Coworking ve paylaşımlı ofisler için esnek modül (160×60×210 cm)' },
    { id: 'kk_team_180', code: 'TEAM 180', category: 'coffee', segment: 'ofis', family: 'sogutucu', name: 'Team 180 Ekip & Ajans Barı', w: 1800, d: 620, h: 2200, z: 0, minW: 1600, maxW: 2400, minD: 550, maxD: 800, minH: 1950, maxH: 2500, doorCount: 4, drawerCount: 3, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#475569', body: '#1E293B' }, desc: 'Ajans ve orta ölçekli ekipler için geniş kahve barı (180×62×220 cm)' },
    /* KURUMSAL (140–260 cm) */
    { id: 'kk_linea_140', code: 'LINEA 140', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Linea 140 Kurumsal İstasyon', w: 1400, d: 600, h: 2150, z: 0, minW: 1200, maxW: 1900, minD: 550, maxD: 800, minH: 1950, maxH: 2500, doorCount: 3, drawerCount: 2, shelfCount: 4, dividerCount: 1, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#334155', body: '#1E293B' }, desc: 'Kompakt kurumsal çay ve kahve servis istasyonu (140×60×215 cm)' },
    { id: 'kk_serena_180', code: 'SERENA 180', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Serena 180 Klinik & Poliklinik', w: 1800, d: 620, h: 2150, z: 0, minW: 1600, maxW: 2400, minD: 550, maxD: 800, minH: 1950, maxH: 2500, doorCount: 4, drawerCount: 2, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#E2E8F0', body: '#64748B' }, desc: 'Klinik ve poliklinik bekleme salonları için kurumsal seri (180×62×215 cm)' },
    { id: 'kk_azur_180', code: 'AZUR 180', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Azur 180 Kurumsal Seri', w: 1800, d: 620, h: 2150, z: 0, minW: 1600, maxW: 2400, minD: 550, maxD: 800, minH: 1950, maxH: 2500, doorCount: 4, drawerCount: 2, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#3B556E', body: '#243447' }, desc: 'Mavi-gri kurumsal tonlarda yüksek kullanımlı istasyon (180×62×215 cm)' },
    { id: 'kk_rosso_200', code: 'ROSSO 200', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Rosso 200 Kurumsal İstasyon', w: 2000, d: 650, h: 2150, z: 0, minW: 1700, maxW: 2600, minD: 580, maxD: 850, minH: 1950, maxH: 2500, doorCount: 4, drawerCount: 3, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#7F3F38', body: '#2B2B2B' }, desc: 'Kurumsal lobi ve dinlenme alanları için 200 cm istasyon' },
    { id: 'kk_nota_200', code: 'NOTA 200', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Nota 200 Kurumsal İstasyon', w: 2000, d: 650, h: 2150, z: 0, minW: 1700, maxW: 2600, minD: 580, maxD: 850, minH: 1950, maxH: 2500, doorCount: 4, drawerCount: 3, shelfCount: 5, dividerCount: 2, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#3F444A', body: '#26292E' }, desc: 'Modern koyu gövdeli 200 cm kurumsal kahve istasyonu' },
    { id: 'kk_varenna_220', code: 'VARENNA 220', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Varenna 220 Kurumsal Plaza', w: 2200, d: 680, h: 2150, z: 0, minW: 1800, maxW: 2800, minD: 600, maxD: 850, minH: 1950, maxH: 2500, doorCount: 4, drawerCount: 3, shelfCount: 6, dividerCount: 3, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#8B5A2B', body: '#26292E' }, desc: 'Ahşap ve antrasit kombinli 220 cm plaza kahve istasyonu' },
    { id: 'kk_nord_220', code: 'NORD 220', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Nord 220 İskandinav Kurumsal', w: 2200, d: 680, h: 2150, z: 0, minW: 1800, maxW: 2800, minD: 600, maxD: 850, minH: 1950, maxH: 2500, doorCount: 4, drawerCount: 3, shelfCount: 6, dividerCount: 3, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#D6CFC2', body: '#A89F91' }, desc: 'Açık İskandinav tonlarında 220 cm kurumsal istasyon' },
    { id: 'kk_amber_220', code: 'AMBER 220', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Amber 220 Sıcak Meşe', w: 2200, d: 680, h: 2150, z: 0, minW: 1800, maxW: 2800, minD: 600, maxD: 850, minH: 1950, maxH: 2500, doorCount: 4, drawerCount: 3, shelfCount: 6, dividerCount: 3, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#B97A45', body: '#2D2D2D' }, desc: 'Sıcak meşe ve siyah gövdeli 220 cm kurumsal istasyon' },
    { id: 'kk_veloce_220', code: 'VELOCE 220', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Veloce 220 Hızlı Servis', w: 2200, d: 680, h: 2150, z: 0, minW: 1800, maxW: 2800, minD: 600, maxD: 850, minH: 1950, maxH: 2500, doorCount: 4, drawerCount: 3, shelfCount: 6, dividerCount: 3, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#4B5563', body: '#1F2937' }, desc: 'Yoğun kullanım için hızlı servis akışlı 220 cm istasyon' },
    { id: 'kk_miraj_220', code: 'MIRAJ 220', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Miraj 220 Kurumsal Vitrinli', w: 2200, d: 680, h: 2150, z: 0, minW: 1800, maxW: 2800, minD: 600, maxD: 850, minH: 1950, maxH: 2500, doorCount: 4, drawerCount: 3, shelfCount: 6, dividerCount: 3, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#6B7280', body: '#374151' }, desc: 'Geniş depolama ve teşhir alanlı 220 cm kurumsal seri' },
    { id: 'kk_monte_240', code: 'MONTE 240', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Monte 240 Kurumsal Plaza', w: 2400, d: 700, h: 2150, z: 0, minW: 2000, maxW: 3200, minD: 600, maxD: 900, minH: 1950, maxH: 2500, doorCount: 5, drawerCount: 3, shelfCount: 6, dividerCount: 3, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#5C4033', body: '#26292E' }, desc: 'Kurumsal plaza ve yönetim katı için 240 cm amiral istasyon' },
    { id: 'kk_verona_240', code: 'VERONA 240', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Verona 240 Lobi & Yönetici Katı', w: 2400, d: 700, h: 2150, z: 0, minW: 2000, maxW: 3200, minD: 600, maxD: 900, minH: 1950, maxH: 2500, doorCount: 5, drawerCount: 3, shelfCount: 6, dividerCount: 3, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#D5C7B2', body: '#3F3A34' }, desc: 'Lobi ve yönetici katları için prestijli 240 cm istasyon' },
    { id: 'kk_bosco_240', code: 'BOSCO 240', category: 'coffee', segment: 'kurumsal', family: 'kurumsal', name: 'Bosco 240 Doğal Ceviz', w: 2400, d: 700, h: 2150, z: 0, minW: 2000, maxW: 3200, minD: 600, maxD: 900, minH: 1950, maxH: 2500, doorCount: 5, drawerCount: 3, shelfCount: 6, dividerCount: 3, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#6E473B', body: '#2E2623' }, desc: 'Doğal ceviz kaplamalı 240 cm kurumsal kahve istasyonu' },
    { id: 'kk_campus_260', code: 'CAMPUS 260', category: 'coffee', segment: 'kurumsal', family: 'kampus', name: 'Campus 260 Yüksek Yoğunluklu', w: 2600, d: 700, h: 2150, z: 0, minW: 2200, maxW: 3600, minD: 600, maxD: 900, minH: 1950, maxH: 2500, doorCount: 6, drawerCount: 4, shelfCount: 8, dividerCount: 4, hasPlinth: true, countertopEligible: false, defaultColors: { door: '#374151', body: '#1F2937' }, desc: 'Çift sıralı çay/kahve, bardak dispenseri ve atık bölmeli kampüs serisi (260–360 cm)' },
    /* --- Dolap İçi Mutfak Aksesuarları (Bardak, Tabak, Çanak, Çömlek, Tencere, Tava) --- */
    {
      id: 'acc_glasses_set', code: 'BRDK1', category: 'decor', name: 'Bardak & Kupa Seti (6\'lı)',
      w: 280, d: 180, h: 120, z: 1470, minW: 150, maxW: 550, minD: 120, maxD: 300, minH: 80, maxH: 220,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'glasses_set', desc: 'Üst dolap rafı için su bardağı ve kupa seti'
    },
    {
      id: 'acc_plates_set', code: 'TBK1', category: 'decor', name: 'Tabak & Servis Seti (İstifli)',
      w: 280, d: 280, h: 160, z: 1470, minW: 180, maxW: 450, minD: 180, maxD: 400, minH: 80, maxH: 260,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'plates_set', desc: 'Dolap içi yemek ve servis tabağı istifi'
    },
    {
      id: 'acc_bowls_set', code: 'KSE1', category: 'decor', name: 'Çanak, Kase & Çömlek Seti',
      w: 260, d: 240, h: 150, z: 1470, minW: 150, maxW: 450, minD: 150, maxD: 350, minH: 90, maxH: 260,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'bowls_set', desc: 'Seramik ve ahşap çanak, kase, çömlek takımı'
    },
    {
      id: 'acc_pots_set', code: 'TNC1', category: 'decor', name: 'Tencere Takımı (3\'lü Çelik)',
      w: 420, d: 300, h: 210, z: 120, minW: 220, maxW: 650, minD: 200, maxD: 480, minH: 120, maxH: 320,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'pots_set', desc: 'Alt dolap ve derin çekmece için çelik/emaye tencere seti'
    },
    {
      id: 'acc_pans_set', code: 'TAV1', category: 'decor', name: 'Tava Seti (2\'li)',
      w: 360, d: 280, h: 100, z: 120, minW: 220, maxW: 550, minD: 200, maxD: 450, minH: 50, maxH: 180,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'pans_set', desc: 'Alt dolap ve çekmece içi kızartma/sote tava seti'
    },
    {
      id: 'acc_teapot_kettle', code: 'CYD1', category: 'decor', name: 'Çaydanlık & Kettle Seti',
      w: 240, d: 220, h: 280, z: 858, minW: 160, maxW: 360, minD: 160, maxD: 340, minH: 180, maxH: 360,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'kettle_set', desc: 'Tezgah üstü veya dolap içi çaydanlık ve su ısıtıcısı'
    },
    {
      id: 'acc_spice_jars', code: 'BHR1', category: 'decor', name: 'Baharatlık & Küçük Kavanoz Seti',
      w: 320, d: 120, h: 130, z: 1470, minW: 180, maxW: 600, minD: 80, maxD: 220, minH: 90, maxH: 200,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'spice_set', desc: 'Üst dolap veya baharatlık rafı için cam kavanoz seti'
    },
    {
      id: 'acc_storage_jars', code: 'KAV1', category: 'decor', name: 'Erzak Kavanozları (3\'lü Cam)',
      w: 340, d: 150, h: 220, z: 1470, minW: 180, maxW: 600, minD: 100, maxD: 280, minH: 140, maxH: 320,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'jars_set', desc: 'Kiler ve üst dolap için makarna/bakliyat cam kavanozları'
    },
    {
      id: 'acc_knife_board', code: 'BCK1', category: 'decor', name: 'Ahşap Bıçak Bloğu & Kesme Tahtası',
      w: 340, d: 240, h: 280, z: 858, minW: 200, maxW: 500, minD: 160, maxD: 380, minH: 160, maxH: 360,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'knife_board', desc: 'Tezgah üstü şef bıçağı bloğu ve kesme tahtası'
    },
    {
      id: 'acc_cutlery_tray', code: 'KSK1', category: 'decor', name: 'Çatal-Kaşık-Bıçak Organizeri',
      w: 480, d: 420, h: 55, z: 620, minW: 280, maxW: 900, minD: 320, maxD: 540, minH: 40, maxH: 90,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'cutlery_tray', desc: 'Çekmece içi bölmeli kaşıklık'
    },
    {
      id: 'acc_oil_bottles', code: 'YGB1', category: 'decor', name: 'Zeytinyağı & Sos Şişe Seti',
      w: 180, d: 140, h: 280, z: 120, minW: 120, maxW: 320, minD: 100, maxD: 260, minH: 180, maxH: 360,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'bottles_set', desc: 'Şişelik veya tezgah üstü yağ/sirke şişe seti'
    },
    {
      id: 'acc_blender_toaster', code: 'BLD1', category: 'decor', name: 'Blender & Tost Makinesi Seti',
      w: 380, d: 240, h: 340, z: 858, minW: 220, maxW: 550, minD: 180, maxD: 380, minH: 200, maxH: 420,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'blender_toaster', desc: 'Tezgah üstü küçük ev aleti seti'
    },
    {
      id: 'decor_plant', code: 'BTK1', category: 'decor', name: 'Seramik Saksıda Monstera Bitkisi',
      w: 340, d: 340, h: 680, z: 0, minW: 240, maxW: 550, minD: 240, maxD: 550, minH: 350, maxH: 1300,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'plant_pot', desc: 'İç mekan canlı yeşil saksı dekoru'
    },
    {
      id: 'decor_pendant', code: 'SRK1', category: 'decor', name: 'Sarkıt Lineer Avize (120)',
      w: 1200, d: 140, h: 650, z: 1850, minW: 500, maxW: 2200, minD: 100, maxD: 350, minH: 300, maxH: 1000,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isDecor: true, decorType: 'pendant_light', desc: 'Ada / masa üstü sıcak LED lineer sarkıt avize'
    },
    {
      id: 'filler_base', code: 'KPM-A', category: 'base', name: 'Alt Dolap Kapama / Kör Parça',
      w: 150, d: 580, h: 720, z: 100, minW: 18, maxW: 1500, minD: 18, maxD: 900, minH: 18, maxH: 2600,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: true,
      isFiller: true, desc: 'Alt dolap ve duvar/köşe boşluğu için özel ölçülü kör kapama parçası'
    },
    {
      id: 'filler_wall', code: 'KPM-Ü', category: 'wall', name: 'Üst Dolap Kapama / Kör Parça',
      w: 150, d: 330, h: 720, z: 1450, minW: 18, maxW: 1500, minD: 18, maxD: 600, minH: 18, maxH: 1500,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      hasCrown: true, isFiller: true, desc: 'Üst dolap kenarı veya kolon boşluğu için kör kapama parçası'
    },
    {
      id: 'filler_tall', code: 'KPM-B', category: 'tall', name: 'Boy Kapama / Bitiş Paneli',
      w: 100, d: 580, h: 2070, z: 100, minW: 18, maxW: 1200, minD: 18, maxD: 900, minH: 100, maxH: 2800,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: true, countertopEligible: false,
      hasCrown: true, isFiller: true, desc: 'Boy dolap / duvar arası tam boy kör kapama veya yan bitiş paneli'
    },
    {
      id: 'filler_panel', code: 'PNL-18', category: 'custom', name: 'Özel Düz Panel / Bitiş Levhası',
      w: 600, d: 18, h: 720, z: 100, minW: 18, maxW: 2800, minD: 16, maxD: 1200, minH: 18, maxH: 2800,
      doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0, hasPlinth: false, countertopEligible: false,
      isFiller: true, desc: 'İstenen en×kalınlık×boy ölçüsünde özel kapama / bitiş levhası'
    }
  ];

  function loadCustomModules() {
    try {
      const raw = global.localStorage.getItem(CUSTOM_STORAGE_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_e) {
      return [];
    }
  }

  function saveCustomModule(modSpec) {
    const list = loadCustomModules().filter((m) => m.id !== modSpec.id);
    list.unshift(modSpec);
    try {
      global.localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(list));
    } catch (_e) {}
    return list;
  }

  function deleteCustomModule(id) {
    const list = loadCustomModules().filter((m) => m.id !== id);
    try {
      global.localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(list));
    } catch (_e) {}
    return list;
  }

  function getAllModules() {
    return [...loadCustomModules(), ...MODULE_CATALOG];
  }

  function getById(id) {
    return getAllModules().find((m) => m.id === id) || null;
  }

  const PINNED_STORAGE_KEY = 'BUDEKA_PINNED_MODULES_V1';
  const DEFAULT_PINNED_IDS = ['base_1d_60', 'base_3dr_60', 'base_sink_80', 'wall_2d_80', 'base_corner_90', 'base_oven_60'];

  function getPinnedIds() {
    try {
      const raw = global.localStorage.getItem(PINNED_STORAGE_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) return arr;
      }
    } catch (_e) {}
    return [...DEFAULT_PINNED_IDS];
  }

  function pinModule(id) {
    const list = getPinnedIds().filter((x) => x !== id);
    list.unshift(id);
    try { global.localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(list)); } catch (_e) {}
    return list;
  }

  function unpinModule(id) {
    const list = getPinnedIds().filter((x) => x !== id);
    try { global.localStorage.setItem(PINNED_STORAGE_KEY, JSON.stringify(list)); } catch (_e) {}
    return list;
  }

  global.ADekoCatalog = {
    MODULE_CATEGORIES,
    MODULE_CATALOG,
    loadCustomModules,
    saveCustomModule,
    deleteCustomModule,
    getAllModules,
    getById,
    getPinnedIds,
    pinModule,
    unpinModule
  };
})(window);
