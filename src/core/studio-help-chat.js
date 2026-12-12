(function (g) {
  'use strict';

  const STORAGE_HISTORY = 'budeka_help_chat_history_v2';
  const STORAGE_GAPS = 'budeka_help_chat_gaps_v2';
  const STORAGE_FEEDBACK = 'budeka_help_chat_fb_v2';

  /* ---------- 1. TURKISH NORMALIZATION, STEMMING & FUZZY ENGINE ---------- */
  const TR_MAP = {
    'ç': 'c', 'ğ': 'g', 'ı': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u',
    'Ç': 'c', 'Ğ': 'g', 'İ': 'i', 'I': 'i', 'Ö': 'o', 'Ş': 's', 'Ü': 'u',
    'â': 'a', 'Â': 'a', 'î': 'i', 'Î': 'i', 'û': 'u', 'Û': 'u'
  };

  function norm(str) {
    let s = String(str || '').replace(/[çğıöşüÇĞİIÖŞÜâÂîÎûÛ]/g, ch => TR_MAP[ch] || ch).toLowerCase();
    s = s.replace(/i\u0307/g, 'i').replace(/[^a-z0-9]+/g, ' ').trim();
    return s;
  }

  function tokenize(str) {
    return norm(str).split(' ').filter(t => t.length >= 2 || /^\d+$/.test(t));
  }

  // Lightweight Turkish suffix stripper (inspired by Snowball/Orama Turkish stemmer rules)
  const TR_SUFFIXES = [
    'lariyla', 'leriyle', 'larimiz', 'lerimiz', 'lariniz', 'leriniz',
    'lardan', 'lerden', 'larina', 'lerine', 'larini', 'lerini',
    'larin', 'lerin', 'larda', 'lerde', 'larga', 'lerge',
    'abilir', 'ebilir', 'iyoruz', 'uyoruz', 'yorum', 'yor',
    'maliyim', 'meliyim', 'acagim', 'ecegim', 'ayim', 'eyim',
    'mistir', 'mustur', 'tilar', 'tiler', 'dilar', 'diler',
    'lari', 'leri', 'lara', 'lere', 'ndan', 'nden', 'yla', 'yle',
    'mak', 'mek', 'sin', 'sun', 'imiz', 'umuz', 'iniz', 'unuz',
    'dan', 'den', 'tan', 'ten', 'nin', 'nun', 'lar', 'ler',
    'lik', 'luk', 'siz', 'suz', 'mis', 'mus', 'dir', 'tir',
    'da', 'de', 'ta', 'te', 'ya', 'ye', 'na', 'ne',
    'in', 'un', 'im', 'um', 'yi', 'yu', 'si', 'su', 'ki', 'ci', 'cu', 'li', 'lu'
  ];

  function stemTR(w) {
    let s = norm(w);
    if (s.length <= 4 || /^\d+$/.test(s)) return s;
    for (let pass = 0; pass < 2; pass++) {
      let stripped = false;
      for (const suf of TR_SUFFIXES) {
        if (s.length - suf.length >= 3 && s.endsWith(suf)) {
          s = s.slice(0, -suf.length);
          stripped = true;
          break;
        }
      }
      if (!stripped) break;
    }
    return s;
  }

  function skeleton(w) {
    return w.replace(/[aeiou]/g, '');
  }

  function damLev(a, b) {
    const la = a.length, lb = b.length;
    if (la === 0) return lb;
    if (lb === 0) return la;
    const d = Array.from({ length: la + 1 }, () => new Array(lb + 1));
    for (let i = 0; i <= la; i++) d[i][0] = i;
    for (let j = 0; j <= lb; j++) d[0][j] = j;
    for (let i = 1; i <= la; i++) {
      for (let j = 1; j <= lb; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        let v = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
          v = Math.min(v, d[i - 2][j - 2] + 1);
        }
        d[i][j] = v;
      }
    }
    return d[la][lb];
  }

  function dice(a, b) {
    if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
    const bg = new Map();
    for (let i = 0; i < a.length - 1; i++) {
      const k = a.slice(i, i + 2);
      bg.set(k, (bg.get(k) || 0) + 1);
    }
    let inter = 0;
    for (let i = 0; i < b.length - 1; i++) {
      const k = b.slice(i, i + 2);
      const c = bg.get(k) || 0;
      if (c > 0) { inter++; bg.set(k, c - 1); }
    }
    return (2 * inter) / ((a.length - 1) + (b.length - 1));
  }

  function tokenScore(qTok, kTok) {
    if (qTok === kTok) return 1.0;
    const qs = stemTR(qTok), ks = stemTR(kTok);
    if (qs.length >= 3 && ks.length >= 3 && qs === ks) return 0.96;

    if (qTok.length >= 3 && kTok.length >= 3) {
      if (kTok.startsWith(qTok) || qTok.startsWith(kTok)) {
        const ratio = Math.min(qTok.length, kTok.length) / Math.max(qTok.length, kTok.length);
        if (ratio >= 0.55) return 0.90;
      }
    }
    const maxLen = Math.max(qTok.length, kTok.length);
    if (maxLen <= 2) return 0;

    let best = 0;
    const dist = damLev(qTok, kTok);
    const maxDist = maxLen <= 4 ? 1 : (maxLen <= 7 ? 2 : 3);
    if (dist <= maxDist) {
      best = Math.max(best, Math.max(0.62, 0.94 - (dist / maxLen) * 0.72));
    }
    if (qs !== qTok || ks !== kTok) {
      const sMax = Math.max(qs.length, ks.length);
      if (sMax >= 3) {
        const sDist = damLev(qs, ks);
        if (sDist <= (sMax <= 4 ? 1 : 2)) {
          best = Math.max(best, Math.max(0.65, 0.92 - (sDist / sMax) * 0.68));
        }
      }
    }
    if (qTok.length >= 3 && kTok.length >= 4) {
      const sq = skeleton(qTok), sk = skeleton(kTok);
      if (sq.length >= 2 && sq === sk) best = Math.max(best, 0.84);
    }
    if (qTok.length >= 4 && kTok.length >= 4) {
      const d = dice(qTok, kTok);
      if (d >= 0.65) best = Math.max(best, d * 0.82);
    }
    return best;
  }

  /* ---------- 2. STOPWORDS ---------- */
  const STOP = new Set([
    've', 'veya', 'ile', 'icin', 'gibi', 'ama', 'fakat', 'ancak', 'mi', 'mu',
    'bir', 'bu', 'su', 'o', 'ben', 'sen', 'biz', 'siz', 'ne', 'nasil', 'nerede',
    'nereye', 'hangi', 'kac', 'var', 'yok', 'olur', 'oldu', 'yapiyorum', 'yapilir',
    'yapacam', 'yapacagim', 'yapmaliyim', 'yapayim', 'istiyorum', 'isterim', 'lazim',
    'gerek', 'gerekiyor', 'bilen', 'bilmiyorum', 'takildim', 'yardim', 'lutfen', 'acaba',
    'simdi', 'burada', 'sana', 'bana', 'onu', 'bunu', 'daha', 'cok', 'az', 'hemen', 'diye', 'seyi'
  ]);

  /* ---------- 3. SAFE DOM / ACTION HELPERS ---------- */
  function clickStage(stageId) {
    const btn = document.querySelector(`.studio-stage[data-stage="${stageId}"]`);
    if (btn) btn.click();
  }
  function clickSidebarBtn(textPart) {
    const target = norm(textPart);
    const found = Array.from(document.querySelectorAll('.studio-sidebar button')).find(b => norm(b.textContent).includes(target));
    if (found) found.click();
    return !!found;
  }
  function clickByText(selector, textPart) {
    const target = norm(textPart);
    const found = Array.from(document.querySelectorAll(selector)).find(b => norm(b.textContent).includes(target));
    if (found) found.click();
    return !!found;
  }

  /* ---------- 4. LOCAL TELEMETRY / GAP LOGGER (ZERO SERVER COST) ---------- */
  function readJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || 'null') ?? fallback; } catch (_) { return fallback; }
  }
  function writeJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }
  function logGap(query, reason) {
    const gaps = readJson(STORAGE_GAPS, []);
    gaps.unshift({ q: query, reason, ts: new Date().toISOString() });
    writeJson(STORAGE_GAPS, gaps.slice(0, 120));
  }
  function logFeedback(query, intentId, vote) {
    const fbs = readJson(STORAGE_FEEDBACK, []);
    fbs.unshift({ q: query, intentId, vote, ts: new Date().toISOString() });
    writeJson(STORAGE_FEEDBACK, fbs.slice(0, 200));
    if (vote === 'down') logGap(query, 'downvote:' + (intentId || 'none'));
  }

  /* ---------- 5. LIVE PROJECT HEALTH CHECK & ADVISOR ---------- */
  function inspectProject(store) {
    const p = store?.project || {};
    const walls = (p.walls || []).length;
    const openings = (p.openings || []).length;
    const mep = (p.mepPoints || []).length;
    const cols = (p.columns || []).length;
    const mods = p.modules || [];
    const base = mods.filter(m => m.category === 'base').length;
    const upper = mods.filter(m => m.category === 'wall' || m.category === 'tall').length;
    const advCount = store?.ui?.spaceAdvisorReport?.count || 0;
    const quotes = (p.commercial?.quotes || []).length;
    const workItems = (p.workItems || []).length;
    return { walls, openings, mep, cols, mods: mods.length, base, upper, advCount, quotes, workItems };
  }

  function buildHealthCheck(store, app) {
    const s = inspectProject(store);
    const lines = [
      `${s.walls >= 3 ? '✓' : '⚠'} Duvarlar: ${s.walls} adet`,
      `${s.openings > 0 ? '✓' : '○'} Kapı / Pencere: ${s.openings} adet`,
      `${s.cols > 0 ? '✓' : '○'} Kolon: ${s.cols} adet`,
      `${s.mods > 0 ? '✓' : '⚠'} Modül / Dolap: ${s.mods} (Alt: ${s.base}, Üst/Boy: ${s.upper})`,
      `${s.mep > 0 ? '✓' : '⚠'} Tesisat (Su/Priz/Baca): ${s.mep} nokta`,
      `${s.advCount === 0 ? '✓' : '⚠'} Köşe / Boşluk Önerisi: ${s.advCount === 0 ? 'Tam uyum' : s.advCount + ' adet bekliyor'}`,
      `${s.quotes > 0 ? '✓' : '○'} Müşteri Teklifi: ${s.quotes} adet`,
      `${s.workItems > 0 ? '✓' : '○'} İş Takibi Kalemi: ${s.workItems} adet`
    ];
    const actions = [];
    if (s.walls < 3) actions.push({ label: '4 Duvar Kur', run: () => app.openRoomWizard?.() });
    else if (s.mods === 0) actions.push({ label: 'Oto. Kurulum', run: () => { clickStage('furniture'); app.proUI?.openSmartSetupHub?.('kitchen'); } });
    if (s.base > 0 && s.upper === 0) actions.push({ label: 'Mimar Aklı Aç', run: () => g.BudekaArchitectCopilot?.openCopilotDialog?.(app, store) });
    if (s.advCount > 0) actions.push({ label: `Boşluk Çöz (${s.advCount})`, run: () => g.BudekaSpaceAdvisor?.openAdvisorDialog?.(app, store) });
    if (s.mep === 0 && s.mods > 0) actions.push({ label: 'Su / Gider Ekle', run: () => { clickStage('space'); app.setActiveTool?.('mep_water'); } });
    if (s.quotes === 0 && s.mods > 0) actions.push({ label: 'Teklif Oluştur', run: () => { clickStage('work'); clickSidebarBtn('Müşteri'); } });
    return {
      badge: 'Proje Denetimi',
      title: 'Canlı Proje Sağlık Raporu',
      answer: lines.join('\n'),
      actions: actions.slice(0, 4)
    };
  }

  function buildLiveAdvice(store, app) {
    const s = inspectProject(store);
    if (s.walls < 3) {
      return {
        badge: 'Canlı Öneri',
        title: 'Şu anki durum: Oda henüz kurulmamış',
        answer: 'Önce odanın duvarlarını ve ölçüsünü kurmalısın.\n\n1. Üstten "Yeni Oda"ya veya "Mekân → 4 Duvar"a bas.\n2. En, boy ve yüksekliği yazıp "Odayı Oluştur" de.',
        actions: [
          { label: '4 Duvar Sihirbazını Aç', run: () => app.openRoomWizard?.() },
          { label: 'Yeni Boş Sayfa / Ölçü', run: () => app.proUI?.openQuickBlankPage?.() },
          { label: 'Krokiden Oda Çıkar', run: () => g.BudekaCommandAI?.openPlanFromImageDialog?.(app, store) }
        ]
      };
    }
    if (s.openings === 0 && s.mods === 0) {
      return {
        badge: 'Canlı Öneri',
        title: `Şu anki durum: ${s.walls} duvar hazır, kapı/pencere/tesisat yok`,
        answer: 'Şimdi odanın sabitlerini ekle:\n\n1. Mekân sekmesinden Kapı, Pencere ve varsa Kolon koy.\n2. Su / Gider, Priz ve Baca / Gaz yerlerini işaretle.\n3. Bitince Mobilya sekmesine geçip dolapları diz.',
        actions: [
          { label: 'Kapı Ekle', run: () => { clickStage('space'); app.setActiveTool?.('door'); } },
          { label: 'Pencere Ekle', run: () => { clickStage('space'); app.setActiveTool?.('window'); } },
          { label: 'Su / Gider İşaretle', run: () => { clickStage('space'); app.setActiveTool?.('mep_water'); } },
          { label: 'Dolap Dizmeye Geç', run: () => clickStage('furniture') }
        ]
      };
    }
    if (s.mods === 0) {
      return {
        badge: 'Canlı Öneri',
        title: 'Şu anki durum: Oda hazır, henüz dolap yok',
        answer: 'Hızlıca başlamak için "Oto. Kurulum"u kullanabilir veya "Mobilya" sekmesinden Alt Dolaplar\'ı seçip duvara dizebilirsin.',
        actions: [
          { label: 'Oto. Kurulum Aç', run: () => { clickStage('furniture'); app.proUI?.openSmartSetupHub?.('kitchen'); } },
          { label: 'Mobilya Sekmesine Git', run: () => clickStage('furniture') },
          { label: 'Komutla Tasarla', run: () => g.BudekaCommandAI?.openCommandDialog?.(app, store) }
        ]
      };
    }
    if (s.base > 0 && s.upper === 0) {
      return {
        badge: 'Canlı Öneri',
        title: `Şu anki durum: ${s.mods} modül var (üst/boy dolap eksik)`,
        answer: 'Alt dolapları dizmişsin! Şimdi "Mimar Aklı" ile üst dolapları ve tesisat noktalarını tek tıkla otomatik çıkarabilirsin.',
        actions: [
          { label: 'Mimar Aklı\'nı Aç', run: () => g.BudekaArchitectCopilot?.openCopilotDialog?.(app, store) },
          { label: 'Mobilya > Üst Dolaplar', run: () => { clickStage('furniture'); clickByText('.studio-cat-pill', 'Üst Dolaplar'); } }
        ]
      };
    }
    if (s.advCount > 0) {
      return {
        badge: 'Canlı Öneri',
        title: `Şu anki durum: ${s.advCount} köşe / boşluk önerisi var`,
        answer: `Projende ${s.advCount} adet değerlendirilebilir boşluk veya köşe tespit edildi. "Boşluk Çöz" ile en iyi önerileri görüp tek tıkla uygulayabilirsin.`,
        actions: [
          { label: `Boşluk Çöz (${s.advCount})`, run: () => g.BudekaSpaceAdvisor?.openAdvisorDialog?.(app, store) },
          { label: 'Kapama Ekle', run: () => app.proUI?.openFillerGapModal?.() }
        ]
      };
    }
    if (s.mep === 0) {
      return {
        badge: 'Canlı Öneri',
        title: `Şu anki durum: ${s.mods} modül hazır, tesisat noktası yok`,
        answer: 'Ustaya ölçülü tesisat PDF\'i verebilmek için "Mimar Aklı" ile su/priz/baca noktalarını otomatik çıkarabilirsin.',
        actions: [
          { label: 'Mimar Aklı ile Tesisat Çıkar', run: () => g.BudekaArchitectCopilot?.openCopilotDialog?.(app, store) },
          { label: 'Malzeme & Renk Seç', run: () => clickStage('materials') }
        ]
      };
    }
    if (s.quotes === 0) {
      return {
        badge: 'Canlı Öneri',
        title: `Şu anki durum: Tasarım tamam (${s.mods} modül), teklif yok`,
        answer: 'Şimdi müşteriye 3D / 360° sunum yapabilir, PDF/kesim çıktıları alabilir veya "İş takibi"nden teklif oluşturup WhatsApp\'tan gönderebilirsin.',
        actions: [
          { label: '3D Sunum & 360° Tur', run: () => { app.setViewMode?.('3d'); clickStage('presentation'); } },
          { label: 'Teklif & Tahsilat Aç', run: () => { clickStage('work'); clickSidebarBtn('Müşteri'); } },
          { label: 'WhatsApp ile Gönder', run: () => g.BudekaWhatsApp?.openDialog?.(app, store) }
        ]
      };
    }
    return {
      badge: 'Canlı Öneri',
      title: 'Şu anki durum: Proje teslim aşamasında ✓',
      answer: 'Tasarım, tesisat ve teklif hazır görünüyor. Şimdi WhatsApp\'tan gönderebilir, CNC/kesim çıktısı alabilir veya projeni kaydedebilirsin.',
      actions: [
        { label: 'Teknik Teslim Sekmesi', run: () => clickStage('delivery') },
        { label: 'WhatsApp ile Gönder', run: () => g.BudekaWhatsApp?.openDialog?.(app, store) },
        { label: 'Kaydet (.bdk.json)', run: () => app.saveProjectJSON?.() }
      ]
    };
  }

  /* ---------- 6. LIVE CATALOG MODULE MATCHER (CODE + NATURAL LANGUAGE) ---------- */
  function searchCatalog(query) {
    const cat = g.ADekoCatalog?.getAllModules?.();
    if (!Array.isArray(cat) || !cat.length) return [];
    const qn = norm(query);
    const tokens = tokenize(query).filter(t => !STOP.has(t) && !/^(koy|ekle|yerlestir|at|getir|kur|nerede|nerde|bul|goster|dolap|dolabi|modul|modulu|lik|luk|cm|mm)$/.test(t));
    const widthMatch = qn.match(/\b(\d{2,3})\s*(?:lik|luk|cm|mm)?\b/);
    const wantedCm = widthMatch ? (Number(widthMatch[1]) >= 200 ? Number(widthMatch[1]) / 10 : Number(widthMatch[1])) : null;

    const results = [];
    for (const m of cat) {
      const codeN = norm(m.code || '');
      const nameN = norm(m.name || '');
      const descN = norm(m.desc || '');
      let score = 0;

      // Exact code match (highest confidence)
      if (codeN && codeN.length >= 2) {
        const re = new RegExp(`\\b${codeN}\\b`);
        if (re.test(qn)) score += 4.0;
        else if (tokens.some(t => t.length >= 3 && t === codeN)) score += 3.6;
      }

      // Natural language description matching (e.g. "80'lik evye dolabı", "ankastre fırın")
      let nlHits = 0;
      const targetWords = tokenize(nameN + ' ' + descN);
      for (const t of tokens) {
        if (/^\d+$/.test(t)) continue;
        let best = 0;
        for (const tw of targetWords) {
          const s = tokenScore(t, tw);
          if (s > best) best = s;
        }
        if (best >= 0.78) {
          score += best * 1.15;
          nlHits++;
        }
      }

      // Width bonus when paired with a keyword hit
      if (wantedCm && nlHits > 0 && Math.abs((m.w / 10) - wantedCm) <= 1) {
        score += 1.4;
      }

      if (score >= 1.7) results.push({ m, score });
    }
    results.sort((a, b) => b.score - a.score);
    return results.slice(0, 4).map(r => r.m);
  }

  /* ---------- 6B. DIRECT INSTRUCTION EXECUTOR (WITH QUESTION & SAFETY GUARDS) ---------- */
  const COLOR_MAP = [
    { id: 'lake_white', hex: '#F4F4F0', label: 'Beyaz', keys: ['beyaz', 'white', 'ak'] },
    { id: 'silk_anthracite', hex: '#374151', label: 'Antrasit', keys: ['antrasit', 'koyu gri', 'firtina', 'anthracite'] },
    { id: 'silk_cashmere', hex: '#CFC6B8', label: 'Kaşmir', keys: ['kasmir', 'cashmere'] },
    { id: 'sage_green', hex: '#7D9281', label: 'Adaçayı Yeşil', keys: ['adacayi', 'sage'] },
    { id: 'agt_sahra', hex: '#D8CCB8', label: 'Sahra Bej', keys: ['sahra', 'bej'] },
    { id: 'acrylic_cream', hex: '#EDE6D6', label: 'Krem', keys: ['krem', 'cream', 'ekru'] },
    { id: 'navy_blue', hex: '#23324A', label: 'Lacivert', keys: ['lacivert', 'navy', 'gece mavisi'] },
    { id: 'natural_oak', hex: '#B89464', label: 'Meşe', keys: ['mese', 'ahsap', 'oak'] },
    { id: 'american_walnut', hex: '#6B4A32', label: 'Ceviz', keys: ['ceviz', 'walnut'] },
    { id: 'cappuccino', hex: '#8F7B6C', label: 'Vizon / Kapuçino', keys: ['kapucino', 'vizon', 'cappuccino'] },
    { id: null, hex: '#1F2937', label: 'Siyah', keys: ['siyah', 'mat siyah', 'black'] },
    { id: null, hex: '#9CA3AF', label: 'Gri', keys: ['gri', 'gray', 'grey'] },
    { id: null, hex: '#3B6E4C', label: 'Yeşil', keys: ['yesil', 'green', 'zeytin'] },
    { id: null, hex: '#2563EB', label: 'Mavi', keys: ['mavi', 'blue'] },
    { id: null, hex: '#14B8A6', label: 'Turkuaz', keys: ['turkuaz', 'petrol'] },
    { id: null, hex: '#7A4E33', label: 'Kahverengi', keys: ['kahverengi', 'kahve'] },
    { id: null, hex: '#7F1D1D', label: 'Bordo', keys: ['bordo'] },
    { id: null, hex: '#DC2626', label: 'Kırmızı', keys: ['kirmizi', 'red'] },
    { id: null, hex: '#C69214', label: 'Hardal / Gold', keys: ['hardal', 'gold', 'altin', 'pirinc'] },
    { id: null, hex: '#EAB308', label: 'Sarı', keys: ['sari', 'yellow'] },
    { id: null, hex: '#E8B4BC', label: 'Pudra / Pembe', keys: ['pudra', 'pembe', 'pink'] },
    { id: null, hex: '#7E22CE', label: 'Mor / Lila', keys: ['mor', 'lila'] },
    { id: null, hex: '#B4B9C2', label: 'İnox / Gümüş', keys: ['inox', 'gumus', 'krom'] },
    { id: null, hex: '#B87333', label: 'Bakır', keys: ['bakir'] },
    { id: null, hex: '#EFECE6', label: 'Mermer Beyaz', keys: ['mermer', 'calacatta'] }
  ];

  function extractColor(raw) {
    const hexM = String(raw || '').match(/#[0-9a-f]{3,6}\b/i);
    if (hexM) {
      const h = g.BudekaColors?.safe?.(hexM[0]) || hexM[0].toUpperCase();
      return { id: null, hex: h, label: h };
    }
    const n = norm(raw);
    for (const c of COLOR_MAP) {
      for (const k of c.keys) {
        if (new RegExp(`\\b${norm(k)}\\b`).test(n)) return c;
      }
    }
    return null;
  }

  function applyTargetedColor(raw, app, store) {
    const n = norm(raw);
    const col = extractColor(raw);
    if (!col || !store?.mutate) return null;

    // Require either color assignment intent ("olsun/yap/boya/rengi/renk") OR a specific surface/category + color
    const hasSurface = /\b(alt\s*dolap\w*|ust\s*dolap\w*|boy\s*dolap\w*|kiler\w*|ada\w*|gardirop\w*|banyo\s*dolap\w*|govde\w*|kulp\w*|tezgah\s*arasi|seramik\w*|tezgah\w*|zemin\w*|yer\w*|duvar\w*|kapak\w*|bunu|secili\w*)\b/.test(n);
    const hasVerb = /\b(yap|olsun|boya|degistir|renk|rengi)\b/.test(n);
    if (!hasSurface && !hasVerb) return null;
    if (/\b(oda|mutfak|banyo|salon)\b/.test(n) && /(\d+)\s*[x*]\s*(\d+)/.test(n)) return null;

    const catTargets = [
      { re: /\balt\s*dolap\w*|\balt\s*kabin\w*/, cat: 'base', label: 'Alt dolaplar' },
      { re: /\bust\s*dolap\w*|\bust\s*kabin\w*/, cat: 'wall', label: 'Üst dolaplar' },
      { re: /\bboy\s*dolap\w*|\bkiler\w*/, cat: 'tall', label: 'Boy & kiler dolapları' },
      { re: /\bada\b|\bada\s*modul\w*/, cat: 'island', label: 'Ada modülleri' },
      { re: /\bgardirop\w*|\bray\s*dolap\w*/, cat: 'wardrobe', label: 'Gardırop dolapları' },
      { re: /\bbanyo\s*dolap\w*/, cat: 'bath', label: 'Banyo dolapları' }
    ];

    // 1) Specific module code in sentence (e.g. "EV80 yeşil olsun")
    const codeHit = (store.project?.modules || []).filter(m => m.code && new RegExp(`\\b${norm(m.code)}\\b`).test(n));
    if (codeHit.length) {
      store.mutate(p => {
        for (const t of codeHit) {
          const m = p.modules.find(x => x.id === t.id);
          if (m && (!g.BudekaColors || g.BudekaColors.supported(m))) {
            m.customColors = { ...(m.customColors || {}), door: col.hex };
          }
        }
      }, { reason: 'chat_color_code' });
      return {
        badge: 'Yapıldı ✓',
        title: `${codeHit.map(m => m.code).join(', ')} → ${col.label}`,
        answer: `${codeHit.length} modülün kapak rengi (${col.hex}) doğrudan uygulandı.`,
        intentId: 'cmd:color_code',
        actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }, { label: '3D Gör', run: () => app.setViewMode?.('3d') }]
      };
    }

    // 2) Category target (alt dolap / üst dolap / boy dolap / ada / gardırop / banyo)
    for (const ct of catTargets) {
      if (ct.re.test(n)) {
        const isBody = /\bgovde\w*/.test(n);
        const field = isBody ? 'body' : 'door';
        let count = 0;
        store.mutate(p => {
          for (const m of (p.modules || [])) {
            if (m.category === ct.cat && (!g.BudekaColors || g.BudekaColors.supported(m))) {
              m.customColors = { ...(m.customColors || {}), [field]: col.hex };
              count++;
            }
          }
        }, { reason: 'chat_color_cat' });
        if (count === 0) {
          return { badge: 'Bilgi', title: `${ct.label} bulunamadı`, answer: `Sahnede henüz ${ct.label.toLowerCase()} yok. Ekledikten sonra tekrar söyleyebilirsin.`, intentId: 'cmd:color_cat_empty', actions: [] };
        }
        return {
          badge: 'Yapıldı ✓',
          title: `${ct.label} → ${col.label}`,
          answer: `${count} adet modülün ${isBody ? 'gövde' : 'kapak'} rengi (${col.hex}) doğrudan uygulandı.`,
          intentId: 'cmd:color_cat:' + ct.cat,
          actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }, { label: '3D Gör', run: () => app.setViewMode?.('3d') }]
        };
      }
    }

    // 3) Selected module ("bunu yeşil yap", "seçili dolap krem olsun")
    const sel = store.getSelectedEntity?.();
    if (/\b(bunu|secili\w*)\b/.test(n) && sel && store.ui?.selectedType === 'module') {
      const isBody = /\bgovde\w*/.test(n);
      const field = isBody ? 'body' : 'door';
      store.mutate(p => {
        const m = p.modules.find(x => x.id === sel.id);
        if (m) m.customColors = { ...(m.customColors || {}), [field]: col.hex };
      }, { reason: 'chat_color_sel' });
      return {
        badge: 'Yapıldı ✓',
        title: `${sel.code || 'Seçili modül'} → ${col.label}`,
        answer: `${isBody ? 'Gövde' : 'Kapak'} rengi (${col.hex}) uygulandı.`,
        intentId: 'cmd:color_sel',
        actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }]
      };
    }

    // 4) Global surface targets (tezgah arası, tezgah, kulp, gövde, zemin, duvar, kapak)
    const globals = [
      { re: /\btezgah\s*arasi\b|\bbacksplash\b/, key: 'backsplash', label: 'Tezgah arası' },
      { re: /\btezgah\w*/, key: 'counter', label: 'Tezgah' },
      { re: /\bkulp\w*/, key: 'handle', label: 'Kulplar' },
      { re: /\bgovde\w*/, key: 'body', label: 'Gövdeler' },
      { re: /\bzemin\w*|\byer\b/, key: 'floor', label: 'Zemin' },
      { re: /\bduvar\w*/, key: 'wall', label: 'Duvarlar' },
      { re: /\bkapak\w*/, key: 'door', label: 'Tüm kapaklar' }
    ];
    for (const gt of globals) {
      if (gt.re.test(n)) {
        store.mutate(p => {
          p.globalStyle = { ...(p.globalStyle || {}) };
          p.globalStyle.customColors = { ...(p.globalStyle.customColors || {}), [gt.key]: col.hex };
          if (gt.key === 'door' && col.id) p.globalStyle.doorColorId = col.id;
          if (gt.key === 'wall') p.globalStyle.wallColor = col.hex;
        }, { reason: 'chat_color_global' });
        return {
          badge: 'Yapıldı ✓',
          title: `${gt.label} → ${col.label}`,
          answer: `Rengi (${col.hex}) projeye doğrudan uygulandı.`,
          intentId: 'cmd:color_' + gt.key + ':' + (col.id || col.hex),
          actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }, { label: '3D Gör', run: () => app.setViewMode?.('3d') }]
        };
      }
    }

    // 5) Fallback: if user just said "antrasit yap" / "beyaz olsun" apply to door
    if (hasVerb && col.id) {
      store.mutate(p => {
        p.globalStyle = { ...(p.globalStyle || {}), doorColorId: col.id };
        p.globalStyle.customColors = { ...(p.globalStyle.customColors || {}), door: col.hex };
      }, { reason: 'chat_color' });
      return {
        badge: 'Yapıldı ✓',
        title: `Kapak rengi → ${col.label}`,
        answer: `Tüm dolap kapaklarına (${col.hex}) uygulandı.`,
        intentId: 'cmd:color:' + col.id,
        actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }, { label: '3D Gör', run: () => app.setViewMode?.('3d') }]
      };
    }
    return null;
  }

  function isQuestionText(raw) {
    const n = norm(raw);
    if (String(raw).includes('?')) return true;
    return /\b(nasil|nerede|nerde|nereye|hangi|neden|niye|ne\s+yap|ne\s+edeyim|kac|var\s+mi|yok\s+mu|olur\s+mu|nedir|kimsin|oneri|tavsiye|takildim|yardim)\b/.test(n);
  }

  function trySingleCommand(raw, app, store) {
    if (isQuestionText(raw)) return null;
    const n = norm(raw);

    // 1) Room dimension design command -> delegate to BudekaCommandAI
    const hasDimRoom = /(\d+(?:[.,]\d+)?)\s*[x*]\s*(\d+(?:[.,]\d+)?)/.test(n) && /\b(oda|mutfak|banyo|salon|mekan|ciz|kur|yap|olustur)\b/.test(n);
    if (hasDimRoom && g.BudekaCommandAI?.executeCommand) {
      const res = g.BudekaCommandAI.executeCommand(raw, app, store);
      if (res && res.ok) {
        return {
          badge: 'Yapıldı ✓',
          title: 'Talimat uygulandı',
          answer: res.summary || 'İşlem tamamlandı.',
          intentId: 'cmd:room',
          actions: [
            { label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() },
            { label: '2D + 3D Gör', run: () => app.setViewMode?.('split') },
            { label: 'Oto. Kurulum Aç', run: () => { clickStage('furniture'); app.proUI?.openSmartSetupHub?.('kitchen'); } }
          ]
        };
      }
    }

    // 2) Live Selected-Entity Context Commands (Module, Wall, Opening)
    const sel = store?.getSelectedEntity?.();
    const selType = store?.ui?.selectedType;
    if (/^(secili\s*ne|bunun\s*olcusu(\s*ne)?|seciliyi\s*goster|bilgi)$/.test(n)) {
      if (!sel) return { badge: 'Bilgi', title: 'Seçili öğe yok', answer: 'Planda veya 3D sahnede bir dolap, duvar ya da kapıya tıkla.', intentId: 'cmd:sel_info', actions: [] };
      const dim = selType === 'module' ? `${(sel.w / 10).toFixed(1)} × ${(sel.d / 10).toFixed(1)} × ${(sel.h / 10).toFixed(1)} cm`
        : selType === 'opening' ? `${(sel.widthMm / 10).toFixed(1)} × ${(sel.heightMm / 10).toFixed(1)} cm`
        : selType === 'wall' ? `Kalınlık: ${(sel.thickness || 150) / 10} cm · Yükseklik: ${(sel.height || 2700) / 10} cm`
        : '';
      return { badge: 'Canlı Bilgi', title: `Seçili: ${sel.code || sel.name || selType}`, answer: `${sel.name || sel.code || selType}${dim ? '\nÖlçü: ' + dim : ''}`, intentId: 'cmd:sel_info', actions: [] };
    }
    const growMatch = n.match(/^(?:bunu\s*|seciliyi\s*|genisligi\s*)?(\d+(?:[.,]\d+)?)\s*(cm|mm)?\s*(buyut|genislet|kucult|daralt)$/);
    if (growMatch) {
      if (!sel || !['module', 'opening'].includes(selType)) return { badge: 'Bilgi', title: 'Önce bir dolap veya kapı/pencere seç', answer: 'Boyutlandırmak istediğin öğeye tıkla.', intentId: 'cmd:resize', actions: [] };
      const rawVal = parseFloat(growMatch[1].replace(',', '.'));
      const deltaMm = growMatch[2] === 'mm' ? rawVal : rawVal * 10;
      const signed = /kucult|daralt/.test(growMatch[3]) ? -deltaMm : deltaMm;
      if (selType === 'module') {
        const nextW = Math.max(120, Math.round(sel.w + signed));
        store.mutate(p => { const m = p.modules.find(x => x.id === sel.id); if (m) m.w = nextW; }, { reason: 'chat_resize_delta' });
        return { badge: 'Yapıldı ✓', title: `${sel.code || 'Modül'} güncellendi`, answer: `Yeni genişlik: ${(nextW / 10).toFixed(1)} cm (${nextW} mm).`, intentId: 'cmd:resize', actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }] };
      }
      const nextW = Math.max(200, Math.round(sel.widthMm + signed));
      store.mutate(p => { const o = p.openings.find(x => x.id === sel.id); if (o) o.widthMm = nextW; }, { reason: 'chat_opening_delta' });
      return { badge: 'Yapıldı ✓', title: 'Açıklık güncellendi', answer: `Yeni genişlik: ${(nextW / 10).toFixed(1)} cm.`, intentId: 'cmd:resize', actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }] };
    }
    const setWMatch = n.match(/^(?:bunu|seciliyi|genisligi|enini|kapiyi|pencereyi|duvari)\s*(\d+(?:[.,]\d+)?)\s*(cm|mm)?\s*(?:yap|olsun)$/);
    if (setWMatch) {
      if (!sel || !['module', 'opening', 'wall'].includes(selType)) return { badge: 'Bilgi', title: 'Önce bir öğe seç', answer: 'Genişliğini ayarlamak istediğin dolap, kapı/pencere veya duvara tıkla.', intentId: 'cmd:set_w', actions: [] };
      const rawVal = parseFloat(setWMatch[1].replace(',', '.'));
      const nextMm = Math.max(120, Math.round(setWMatch[2] === 'mm' ? rawVal : rawVal * 10));
      if (selType === 'module') {
        store.mutate(p => { const m = p.modules.find(x => x.id === sel.id); if (m) m.w = nextMm; }, { reason: 'chat_resize_abs' });
        return { badge: 'Yapıldı ✓', title: `${sel.code || 'Modül'} genişliği ${(nextMm / 10).toFixed(1)} cm yapıldı`, answer: `Ölçü: ${(nextMm / 10).toFixed(1)} × ${(sel.d / 10).toFixed(1)} × ${(sel.h / 10).toFixed(1)} cm`, intentId: 'cmd:set_w', actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }] };
      }
      if (selType === 'opening') {
        store.mutate(p => { const o = p.openings.find(x => x.id === sel.id); if (o) o.widthMm = Math.max(200, nextMm); }, { reason: 'chat_opening_abs' });
        return { badge: 'Yapıldı ✓', title: `Açıklık genişliği ${(nextMm / 10).toFixed(1)} cm yapıldı`, answer: 'Gerekirse Ctrl+Z ile geri alabilirsin.', intentId: 'cmd:set_w', actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }] };
      }
      if (g.BudekaProSuite?.resizeWallSmart) {
        g.BudekaProSuite.resizeWallSmart(store, sel.id, nextMm, sel.thickness || 150, sel.height || 2700);
        app.canvas2d?.requestDraw?.();
        return { badge: 'Yapıldı ✓', title: `Duvar uzunluğu ${(nextMm / 10).toFixed(1)} cm yapıldı`, answer: 'Gerekirse Ctrl+Z ile geri alabilirsin.', intentId: 'cmd:set_w', actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }] };
      }
    }

    // 2B) Instant Tile / Ceramic Calculator right inside chat ("60x60 15 m2 fayans", "12 m2 zemin karo")
    const tileAreaMatch = n.match(/(\d+(?:[.,]\d+)?)\s*(?:m2|metrekare)/);
    if (tileAreaMatch && /\b(karo|fayans|seramik|parke|zemin)\b/.test(n)) {
      const areaM2 = parseFloat(tileAreaMatch[1].replace(',', '.'));
      const sz = n.match(/(\d{2,3})\s*[x*]\s*(\d{2,3})/);
      const twCm = sz ? Number(sz[1]) : 60;
      const thCm = sz ? Number(sz[2]) : 60;
      const tileM2 = (twCm / 100) * (thCm / 100);
      const firePct = 10;
      const netCount = Math.ceil(areaM2 / tileM2);
      const withFire = Math.ceil(netCount * (1 + firePct / 100));
      const boxCount = Math.ceil(withFire / 4);
      return {
        badge: 'Hesaplandı ✓',
        title: `Seramik Hesabı (${twCm}×${thCm} cm · ${areaM2} m²)`,
        answer: `• Net adet: ${netCount} karo\n• +%${firePct} fire ile: ${withFire} karo\n• Kutu (4'lü örnek): ${boxCount} kutu\n\nOda zeminine döşemek için alttaki butona basabilirsin.`,
        intentId: 'cmd:tile_calc',
        actions: [{ label: 'Zemin Karo Aracını Aç', run: () => { clickStage('materials'); clickSidebarBtn('Zemin Karo'); } }]
      };
    }

    // 2D) Relative shift / move commands ("bunu sağa 20 cm kaydır", "sola 10 cm taşı", "yukarı 5 cm")
    const moveM = n.match(/^(?:bunu\s*|seciliyi\s*)?(saga|sola|ileri|geri|yukari|asagi)\s*(\d+(?:[.,]\d+)?)\s*(cm|mm)?\s*(?:kaydir|tasi|cek|gotur|it)?$/);
    if (moveM) {
      if (!sel || selType !== 'module') return { badge: 'Bilgi', title: 'Önce bir ürün seç', answer: 'Kaydırmak istediğin dolap veya mobilyaya tıkla.', intentId: 'cmd:move', actions: [] };
      const rawV = parseFloat(moveM[2].replace(',', '.'));
      const dMm = Math.round(moveM[3] === 'mm' ? rawV : rawV * 10);
      const dir = moveM[1];
      store.mutate(p => {
        const m = p.modules.find(x => x.id === sel.id);
        if (!m) return;
        if (dir === 'saga') m.x = (m.x || 0) + dMm;
        else if (dir === 'sola') m.x = (m.x || 0) - dMm;
        else if (dir === 'ileri') m.y = (m.y || 0) + dMm;
        else if (dir === 'geri') m.y = (m.y || 0) - dMm;
        else if (dir === 'yukari') m.z = (m.z || 0) + dMm;
        else if (dir === 'asagi') m.z = Math.max(0, (m.z || 0) - dMm);
      }, { reason: 'chat_move' });
      return { badge: 'Yapıldı ✓', title: `${sel.code || 'Modül'} ${dir} ${(dMm / 10).toFixed(1)} cm kaydırıldı`, answer: 'Geri almak için Ctrl+Z veya butona basabilirsin.', intentId: 'cmd:move', actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }] };
    }

    // 2E) Bulk count placement with collision-free wall alignment ("2 tane sandalye ekle", "3 adet bar taburesi koy")
    const bulkM = n.match(/^(\d{1,2})\s*(?:tane|adet)?\s+(.+?)\s+(ekle|koy|yerlestir|kur)$/);
    if (bulkM && Number(bulkM[1]) >= 2 && Number(bulkM[1]) <= 12) {
      const cnt = Number(bulkM[1]);
      const prodTxt = bulkM[2].trim();
      const alias = findAliasInText(prodTxt);
      const catItem = alias ? (g.ADekoCatalog?.getAllModules?.() || []).find(m => m.id === alias.targetId) : (searchCatalog(prodTxt)[0] || null);
      if (catItem) {
        store.mutate(p => {
          if (!Array.isArray(p.modules)) p.modules = [];
          const wMax = (p.walls || []).reduce((mx, w) => Math.max(mx, w.x1 || 0, w.x2 || 0), 4000);
          for (let i = 0; i < cnt; i++) {
            const x = findNextFreeX(p.modules, catItem.w || 500, 400, wMax);
            const placed = makeModFromCat(catItem.id, x, 400, 0, { z: catItem.z ?? 0 });
            if (placed) p.modules.push(placed);
          }
        }, { reason: 'chat_bulk_place' });
        app.setViewMode?.('3d');
        return { badge: 'Yapıldı ✓', title: `${cnt} adet ${catItem.name} eklendi`, answer: `Kod: ${catItem.code}. Çakışma olmadan yan yana hizalandı.`, intentId: 'cmd:bulk_place', actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }] };
      }
    }
    const workAddMatch = String(raw || '').trim().match(/^(?:i[sş]|tadilat)\s*ekle\s+(.{2,80})$/i);
    if (workAddMatch && store?.mutate) {
      const title = workAddMatch[1].trim();
      const newId = g.ADekoWizards?.uid?.('work') || ('work_' + Date.now());
      const item = g.BudekaWork?.item ? g.BudekaWork.item(newId, { category: 'Genel', name: title, unit: 'adet' }) : { id: newId, category: 'Genel', name: title, unit: 'adet', qty: 1, status: 'Planlandı' };
      store.mutate(p => { if (!Array.isArray(p.workItems)) p.workItems = []; p.workItems.push(item); }, { reason: 'chat_work_add' });
      return {
        badge: 'Yapıldı ✓',
        title: `İş kalemi eklendi: ${title}`,
        answer: 'İş takibi listene eklendi. Birim fiyat, sorumlu ve termin girmek için listeyi açabilirsin.',
        intentId: 'cmd:work_add',
        actions: [
          { label: 'İş Takibi Sekmesini Aç', run: () => clickStage('work') },
          { label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }
        ]
      };
    }
    if (/^(duvara\s*yasla|yasla|snap)$/.test(n)) {
      if (!sel || selType !== 'module') return { badge: 'Bilgi', title: 'Önce bir dolap seç', answer: 'Duvara yaslamak istediğin dolaba tıkla.', intentId: 'cmd:snap', actions: [] };
      app.contextAction?.('snap');
      return { badge: 'Yapıldı ✓', title: `${sel.code || 'Modül'} duvara yaslandı`, answer: 'Gerekirse Ctrl+Z ile geri alabilirsin.', intentId: 'cmd:snap', actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }] };
    }
    if (/(mentese|yonunu|ayna|mirror).*(cevir|degistir)$|^mentese\s*cevir$/.test(n)) {
      if (!sel || selType !== 'module') return { badge: 'Bilgi', title: 'Önce bir dolap seç', answer: 'Menteşe yönünü çevirmek istediğin dolaba tıkla.', intentId: 'cmd:mirror', actions: [] };
      store.mirrorSelected?.();
      return { badge: 'Yapıldı ✓', title: 'Menteşe yönü çevrildi', answer: `${sel.code || 'Modül'} kapak açılış yönü değiştirildi.`, intentId: 'cmd:mirror', actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }] };
    }

    // 3) Targeted or global color application ("alt dolap antrasit, üst dolap beyaz, tezgah mermer")
    const colorRes = applyTargetedColor(raw, app, store);
    if (colorRes) return colorRes;

    // 4) Instant safe commands
    if (/^(geri\s*al|undo)$/.test(n)) {
      const ok = store?.undo?.();
      return { badge: 'Yapıldı ✓', title: ok ? 'Son işlem geri alındı' : 'Geri alınacak işlem yok', answer: ok ? 'İstersen "yinele" yazarak ileri alabilirsin.' : 'Önce bir değişiklik yapmış olman gerekiyor.', intentId: 'cmd:undo', actions: [] };
    }
    if (/^(yinele|ileri\s*al|redo)$/.test(n)) {
      const ok = store?.redo?.();
      return { badge: 'Yapıldı ✓', title: ok ? 'İşlem yinelendi' : 'Yinelenecek işlem yok', answer: ok ? 'İleri alındı.' : 'Önce bir geri alma işlemi yapılmalı.', intentId: 'cmd:redo', actions: [] };
    }
    if (/^(2d\s*\+?\s*3d|split)\s*(ac|goster|gec)?$/.test(n)) {
      app.setViewMode?.('split');
      return { badge: 'Yapıldı ✓', title: '2D + 3D bölünmüş görünüm açıldı', answer: 'Solda planı, sağda 3D sahneyi görebilirsin.', intentId: 'cmd:split', actions: [] };
    }
    if (/^3d\s*(ac|goster|gec)$|^3d$/.test(n)) {
      app.setViewMode?.('3d');
      return { badge: 'Yapıldı ✓', title: '3D sahneye geçildi', answer: 'Fareyle sürükleyerek odanın içinde dönebilirsin.', intentId: 'cmd:3d', actions: [] };
    }
    if (/^2d\s*(ac|goster|gec)$|^2d$/.test(n)) {
      app.setViewMode?.('2d');
      return { badge: 'Yapıldı ✓', title: '2D plan görünümüne geçildi', answer: 'Yukarıdan plan düzenlemesi yapabilirsin.', intentId: 'cmd:2d', actions: [] };
    }
    if (/^(sigdir|ekrana\s*sigdir|ortala|fit)$/.test(n)) {
      app.canvas2d?.fitView?.();
      app.scene3d?.setCameraPreset?.('iso');
      return { badge: 'Yapıldı ✓', title: 'Görünüm ekrana sığdırıldı', answer: 'Plan ve 3D kamera ortalandı.', intentId: 'cmd:fit', actions: [] };
    }
    if (/(seciliyi|modulu|bunu)?\s*(90\s*)?(dondur|cevir)$/.test(n)) {
      const ok = store?.rotateSelected?.(90);
      return { badge: ok ? 'Yapıldı ✓' : 'Bilgi', title: ok ? 'Seçili öğe 90° döndürüldü' : 'Önce bir öğe seçmelisin', answer: ok ? 'Bir daha döndürmek için R tuşuna basabilirsin.' : 'Planda döndürmek istediğin dolaba tıkla.', intentId: 'cmd:rotate', actions: ok ? [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }] : [] };
    }
    if (/^(kopyala|cogalt|seciliyi\s*kopyala)$/.test(n)) {
      const ok = store?.duplicateSelected?.();
      return { badge: ok ? 'Yapıldı ✓' : 'Bilgi', title: ok ? 'Seçili öğe kopyalandı' : 'Önce bir öğe seçmelisin', answer: ok ? 'Kopyayı istediğin yere sürükleyebilirsin.' : 'Planda kopyalamak istediğin dolaba tıkla.', intentId: 'cmd:dup', actions: ok ? [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }] : [] };
    }
    if (/^(kaydet|projeyi\s*kaydet|save)$/.test(n)) {
      app.saveProjectJSON?.();
      return { badge: 'Yapıldı ✓', title: 'Proje indirildi (.bdk.json)', answer: 'Dosya Windows İndirilenler klasörüne kaydedildi.', intentId: 'cmd:save', actions: [] };
    }
    const accMap = [
      { re: /\b(bardak|kupa|fincan)\w*/, id: 'acc_glasses_set', target: 'wall' },
      { re: /\b(tabak|servis)\w*/, id: 'acc_plates_set', target: 'wall' },
      { re: /\b(canak|comlek|kase)\w*/, id: 'acc_bowls_set', target: 'wall' },
      { re: /\btencere\w*/, id: 'acc_pots_set', target: 'base' },
      { re: /\btava\w*/, id: 'acc_pans_set', target: 'base' },
      { re: /\b(caydanlik|kettle|su isitici)\w*/, id: 'acc_teapot_kettle', target: 'base' },
      { re: /\bbaharat\w*/, id: 'acc_spice_jars', target: 'wall' },
      { re: /\b(kavanoz|erzak)\w*/, id: 'acc_storage_jars', target: 'wall' },
      { re: /\b(bicak|kesme tahta)\w*/, id: 'acc_knife_board', target: 'base' },
      { re: /\b(kasiklik|catal|kasik)\w*/, id: 'acc_cutlery_tray', target: 'base' },
      { re: /\b(sise|zeytinyagi|yag|sirke)\w*/, id: 'acc_oil_bottles', target: 'base' },
      { re: /\b(blender|tost)\w*/, id: 'acc_blender_toaster', target: 'base' },
      { re: /\bkahve\w*/, id: 'decor_coffee', target: 'base' }
    ];
    const wantsIntoCab = /\b(dolap\w*|ic\w*|rafl?\w*)\b/.test(n) && /\b(ekle|koy|yerlestir|diz|doldur|at)\b/.test(n);
    const matchedAccs = wantsIntoCab ? accMap.filter(a => a.re.test(n)) : [];
    if (matchedAccs.length || /(?:dolap\s*ic\w*|icini|raflari)\s*(doldur|aksesuar\w*|esya\w*)|\b(aksesuar|bardak|tabak|tencere|canak|comlek)\w*\s*(doldur|yerlestir|diz)/.test(n)) {
      const mods = store.project?.modules || [];
      const bases = mods.filter(m => m.category === 'base' && !m.isDecor && !m.isStandaloneAppliance);
      const uppers = mods.filter(m => m.category === 'wall' && !m.isDecor);
      if (!bases.length && !uppers.length) {
        return { badge: 'Bilgi', title: 'Önce mutfak dolabı ekle', answer: 'Dolap içlerine aksesuar eklemek için sahnede en az bir alt veya üst dolap olmalı.', intentId: 'cmd:fill_empty', actions: [{ label: 'Mobilya Sekmesi', run: () => clickStage('furniture') }] };
      }
      const forceBase = /\balt\s*dolap\w*/.test(n);
      const forceWall = /\bust\s*dolap\w*/.test(n);
      const added = [];
      store.mutate(p => {
        const pushAcc = (catId, target, zOff) => {
          const xOff = Math.round(Math.max(30, ((target.w || 600) - 280) / 2));
          const acc = makeModFromCat(catId, (target.x || 0) + xOff, (target.y || 0) + Math.min(80, Math.round((target.d || 330) * 0.2)), target.rotDeg || 0, { z: (target.z || 0) + zOff });
          if (acc) { p.modules.push(acc); added.push(acc.code); }
        };
        if (matchedAccs.length) {
          for (const item of matchedAccs) {
            const pool = forceBase ? bases : forceWall ? uppers : (item.target === 'wall' ? (uppers.length ? uppers : bases) : (bases.length ? bases : uppers));
            pool.slice(0, 4).forEach(m => pushAcc(item.id, m, item.target === 'wall' ? 36 : 24));
            for (const m of pool) m.openAngle = 65;
          }
        } else {
          const upperCycle = ['acc_glasses_set', 'acc_plates_set', 'acc_bowls_set', 'acc_spice_jars', 'acc_storage_jars'];
          uppers.slice(0, 5).forEach((m, i) => pushAcc(upperCycle[i % upperCycle.length], m, 36));
          const baseCycle = ['acc_pots_set', 'acc_pans_set', 'acc_oil_bottles', 'acc_pots_set'];
          bases.slice(0, 4).forEach((m, i) => pushAcc(baseCycle[i % baseCycle.length], m, 24));
          for (const m of p.modules) { if (m.category === 'base' || m.category === 'wall') m.openAngle = 65; }
        }
      }, { reason: 'chat_fill_accessories' });
      store.ui.doorsOpenGlobal = true;
      app.setViewMode?.('3d');
      return {
        badge: 'Yapıldı ✓',
        title: `Dolap içlerine ${added.length} aksesuar eklendi`,
        answer: `Eklenenler: ${added.join(', ')}\nKapaklar (65°) açıldı, böylece eklenen aksesuarları 3D sahnede görebilirsin.`,
        intentId: 'cmd:fill_accessories',
        actions: [
          { label: 'Kapakları Kapat', run: () => store.toggleDoorsGlobal?.(false) },
          { label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }
        ]
      };
    }
    if (/(?:tum\s+|butun\s+)?kapak\w*\s*(ac|arala|kapat)$|\b(kapaklari|kapklari|kapak)\s*(ac|kapat)\b/.test(n)) {
      const wantOpen = !/\bkapat\b/.test(n);
      const isBase = /\balt\s*dolap\w*/.test(n);
      const isWall = /\bust\s*dolap\w*/.test(n);
      const isSel = /\b(bunun|secili\w*)\b/.test(n);
      if (isSel && sel && selType === 'module') {
        store.mutate(p => { const m = p.modules.find(x => x.id === sel.id); if (m) m.openAngle = wantOpen ? 65 : 0; }, { reason: 'chat_door_sel' });
        if (store.ui?.viewMode === '2d') app.setViewMode?.('3d');
        return { badge: 'Yapıldı ✓', title: `${sel.code || 'Modül'} kapağı ${wantOpen ? 'açıldı (65°)' : 'kapatıldı'}`, answer: wantOpen ? 'Kapatmak için "kapağını kapat" yazabilirsin.' : 'Kapak kapalı konuma getirildi.', intentId: 'cmd:door_sel', actions: [{ label: wantOpen ? 'Kapat' : 'Aç', run: () => store.mutate(p => { const m = p.modules.find(x => x.id === sel.id); if (m) m.openAngle = wantOpen ? 0 : 65; }) }] };
      }
      if (isBase || isWall) {
        const cat = isBase ? 'base' : 'wall';
        let cnt = 0;
        store.mutate(p => { for (const m of (p.modules || [])) { if (m.category === cat) { m.openAngle = wantOpen ? 65 : 0; cnt++; } } }, { reason: 'chat_door_cat' });
        if (store.ui?.viewMode === '2d') app.setViewMode?.('3d');
        return { badge: 'Yapıldı ✓', title: `${isBase ? 'Alt' : 'Üst'} dolap kapakları ${wantOpen ? 'açıldı (65°)' : 'kapatıldı'}`, answer: `${cnt} modül güncellendi.`, intentId: 'cmd:door_cat', actions: [{ label: wantOpen ? 'Tümünü Kapat' : 'Tümünü Aç', run: () => store.toggleDoorsGlobal?.(!wantOpen) }] };
      }
      store.toggleDoorsGlobal?.(wantOpen);
      if (store.ui?.viewMode === '2d') app.setViewMode?.('3d');
      return {
        badge: 'Yapıldı ✓',
        title: wantOpen ? 'Tüm dolap kapakları açıldı (65°)' : 'Tüm dolap kapakları kapatıldı',
        answer: wantOpen ? 'Kapaklar açık konuma getirildi. Kapatmak için "kapakları kapat" yazabilirsin.' : 'Tüm kapaklar kapalı konuma (0°) getirildi.',
        intentId: wantOpen ? 'cmd:doors_open' : 'cmd:doors_close',
        actions: [{ label: wantOpen ? 'Kapakları Kapat' : 'Kapakları Aç', run: () => store.toggleDoorsGlobal?.(!wantOpen) }]
      };
    }
    if (/^(?:cycles\s*)?render\s*(yap|al|ac|baslat|goster)?$|^fotograf\s*(cek|al)$|^3d\s*goruntu(\s*al)?$/.test(n)) {
      app.setViewMode?.('3d');
      app.setRenderMode?.('render');
      clickStage('presentation');
      const wantsCycles = /cycles/.test(n);
      if (wantsCycles) clickSidebarBtn('Cycles Render');
      return {
        badge: 'Yapıldı ✓',
        title: wantsCycles ? 'Cycles Render açıldı' : '3D Işıklı Render modu açıldı',
        answer: 'Sahne render önizleme moduna geçti. Stüdyo kalitesinde fotoğraf için aşağıdan seçebilirsin.',
        intentId: 'cmd:render',
        actions: [
          { label: 'Cycles Render (Stüdyo)', run: () => { clickStage('presentation'); clickSidebarBtn('Cycles Render'); } },
          { label: 'Hızlı PNG İndir', run: () => { clickStage('presentation'); clickSidebarBtn('3D Görüntü'); } }
        ]
      };
    }
    if (/^(ic\s*gorunum|kapaksiz)\s*(ac|goster)?$/.test(n)) {
      app.setViewMode?.('3d');
      app.setRenderMode?.('inside');
      return { badge: 'Yapıldı ✓', title: 'İç görünüm (kapaksız) açıldı', answer: 'Normal görünüme dönmek için "Katı" seç.', intentId: 'cmd:inside', actions: [{ label: 'Normal (Katı) Gösterim', run: () => app.setRenderMode?.('shaded') }] };
    }
    if (/^(whatsapp|wp)\s*(ac|gonder)?$/.test(n)) {
      g.BudekaWhatsApp?.openDialog?.(app, store);
      return { badge: 'Yapıldı ✓', title: 'WhatsApp gönderim ekranı açıldı', answer: 'Şablonu seçip doğrudan gönderebilirsin.', intentId: 'cmd:wp', actions: [] };
    }
    if (/^(a3\s*)?(plan\s*)?pdf\s*(indir|al|olustur)$/.test(n)) {
      app.exportLayoutPDF?.();
      return { badge: 'Yapıldı ✓', title: 'A3 Plan PDF indirildi', answer: 'Dosya Windows İndirilenler klasörüne kaydedildi.', intentId: 'cmd:pdf', actions: [] };
    }
    if (/^dxf\s*(indir|al|aktar)$/.test(n)) {
      app.exportDXF?.();
      return { badge: 'Yapıldı ✓', title: 'AutoCAD DXF indirildi', answer: 'Dosya Windows İndirilenler klasörüne kaydedildi.', intentId: 'cmd:dxf', actions: [] };
    }
    if (/^(kesim\s*)?csv\s*(indir|al)$/.test(n)) {
      app.exportCutlistCSV?.();
      return { badge: 'Yapıldı ✓', title: 'Kesim CSV (Excel) indirildi', answer: 'Microsoft Excel ile çift tıklayıp açabilirsin.', intentId: 'cmd:csv', actions: [] };
    }

    // 5) Safety-gated destructive action
    if (/^(sil|seciliyi\s*sil|kaldir)$/.test(n)) {
      return {
        badge: 'Onay Gerekli',
        title: 'Seçili öğeyi silmek istiyor musun?',
        answer: 'Yanlışlıkla silinmemesi için aşağıdaki butona tıklamanı bekliyorum.',
        intentId: 'cmd:delete_confirm',
        actions: [{ label: 'Evet, Seçiliyi Sil (Del)', run: () => app.deleteSelectedOrMulti?.() }]
      };
    }
    return null;
  }

  /* ---------- 6D. GENERAL REMOVE & REPLACE ENGINE ("duşakabini kaldır, yerine küvet koy") ---------- */
  const ENTITY_ALIASES = [
    { re: /\b(dusakabin\w*|dus\w*|walkin|kabin\w*)\b/, match: m => /shower|dus/.test(norm((m.appliance || '') + ' ' + m.name)), targetId: 'shower_90', label: 'Duşakabin' },
    { re: /\bkuvet\w*/, match: m => /bath|kuvet/.test(norm((m.appliance || '') + ' ' + m.name)) && !/sink|lavabo|wc|klozet|towel|havlupan|shower|dus/.test(norm((m.appliance || '') + ' ' + m.name)), targetId: 'bath_170', label: 'Küvet' },
    { re: /\b(klozet\w*|tuvalet\w*|wc)\b/, match: m => /wc|klozet/.test(norm((m.appliance || '') + ' ' + m.name)), targetId: 'wc_floor', label: 'Klozet' },
    { re: /\blavabo\w*/, match: m => /sink|lavabo|vessel/.test(norm((m.appliance || '') + ' ' + m.name)) && !/evye/.test(norm(m.name)), targetId: 'bath_vanity_100', label: 'Lavabo' },
    { re: /\b(havlupan\w*|radyator\w*|petek\w*)\b/, match: m => /towel|havlupan|radiator|petek/.test(norm((m.appliance || '') + ' ' + (m.decorType || '') + ' ' + m.name)), targetId: 'decor_radiator_120', label: 'Radyatör / Petek' },
    { re: /\bran[zs]a\w*/, match: m => /bunk|ranza/.test(norm(m.id + ' ' + m.name)), targetId: 'bed_bunk_90', label: 'Ranza' },
    { re: /\b(cift\s*kisilik\s*)?(baza\w*|yatak\w*|karyola\w*)\b/, match: m => /bed|yatak|baza|ranza/.test(norm(m.id + ' ' + m.name)), targetId: 'bed_double_160', label: 'Baza + Yatak' },
    { re: /\bkomodin\w*/, match: m => /nightstand|komodin/.test(norm(m.id + ' ' + m.name)), targetId: 'bed_nightstand_50', label: 'Komodin' },
    { re: /\bsifonyer\w*/, match: m => /dresser|sifonyer/.test(norm(m.id + ' ' + m.name)), targetId: 'bed_dresser_100', label: 'Şifonyer' },
    { re: /\bl[\s-]*koltuk\w*/, match: m => /sofa_l|l-koltuk/.test(norm(m.id + ' ' + m.name)), targetId: 'living_sofa_l', label: 'L-Koltuk' },
    { re: /\b(koltuk\w*|kanepe\w*)\b/, match: m => /sofa|koltuk|kanepe/.test(norm(m.id + ' ' + m.name)), targetId: 'living_sofa_3s', label: 'Koltuk / Kanepe' },
    { re: /\bberjer\w*/, match: m => /armchair|berjer/.test(norm(m.id + ' ' + m.name)), targetId: 'living_armchair_85', label: 'Berjer' },
    { re: /\bsehpa\w*/, match: m => /coffee_table|sehpa/.test(norm(m.id + ' ' + m.name)), targetId: 'living_coffee_table', label: 'Orta Sehpa' },
    { re: /\byemek\s*masa\w*/, match: m => /dining|yemek/.test(norm(m.id + ' ' + m.name)), targetId: 'living_dining_160', label: 'Yemek Masası' },
    { re: /\b(calisma\s*)?masa\w*/, match: m => /desk|masa/.test(norm(m.id + ' ' + m.name)), targetId: 'living_desk_120', label: 'Masa' },
    { re: /\bsandalye\w*/, match: m => /chair|sandalye/.test(norm(m.id + ' ' + m.name)), targetId: 'living_chair_48', label: 'Sandalye' },
    { re: /\bkitaplik\w*/, match: m => /bookcase|kitaplik/.test(norm(m.id + ' ' + m.name)), targetId: 'living_bookcase_80', label: 'Kitaplık' },
    { re: /\b(gardirop\w*|gardrop\w*)\b/, match: m => /wardrobe|gardirop/.test(norm(m.category + ' ' + m.name)), targetId: 'wardrobe_slide_180', label: 'Gardırop' },
    { re: /\b(buzdolabi\w*|dolap\s*buz)\b/, match: m => /fridge|buzdolabi/.test(norm((m.appliance || '') + ' ' + m.name)), targetId: 'app_fridge_75', label: 'Buzdolabı' },
    { re: /\b(bulasik\w*)\b/, match: m => /dishwasher|bulasik/.test(norm((m.appliance || '') + ' ' + m.name)), targetId: 'base_dw_60', label: 'Bulaşık Makinesi' },
    { re: /\b(camasir\w*|kurutma\w*)\b/, match: m => /washer|dryer|camasir|kurutma/.test(norm((m.appliance || '') + ' ' + m.name)), targetId: 'app_dryer_60', label: 'Çamaşır / Kurutma' },
    { re: /\bfirin\w*/, match: m => /oven|firin/.test(norm((m.appliance || '') + ' ' + m.name)), targetId: 'base_oven_60', label: 'Ankastre Fırın' },
    { re: /\bmikrodalga\w*/, match: m => /microwave|mikrodalga/.test(norm(m.id + ' ' + m.name)), targetId: 'app_microwave_60', label: 'Mikrodalga' },
    { re: /\bdavlumbaz\w*/, match: m => /hood|davlumbaz/.test(norm((m.appliance || '') + ' ' + m.name)), targetId: 'app_hood_60', label: 'Davlumbaz' },
    { re: /\bevye\w*/, match: m => /sink|evye/.test(norm((m.appliance || '') + ' ' + m.name)) && !/bath/.test(norm(m.category)), targetId: 'base_sink_80', label: 'Evye' },
    { re: /\bklima\w*/, match: m => /ac_unit|klima/.test(norm((m.decorType || '') + ' ' + m.name)), targetId: 'decor_ac_90', label: 'Klima' },
    { re: /\bhali\w*/, match: m => /rug|hali/.test(norm((m.decorType || '') + ' ' + m.name)), targetId: 'decor_rug_200', label: 'Halı' },
    { re: /\btv\w*/, match: m => /tv_console|tv\s/.test(norm(m.id + ' ' + m.name)), targetId: 'tv_console_200', label: 'TV Ünitesi' }
  ];

  function findAliasInText(text) {
    const n = norm(text);
    for (const a of ENTITY_ALIASES) {
      if (a.re.test(n)) return a;
    }
    return null;
  }

  function tryReplaceOrRemove(raw, app, store) {
    if (isQuestionText(raw) || !store?.mutate) return null;
    const n = norm(raw);

    // A) Replace pattern: "X kaldır, yerine Y koy" OR "X yerine Y koy" OR "X sil Y ekle"
    let remText = '', addText = '';
    const m1 = n.match(/(.+?)\s*(?:kaldir|sil|cikar|at)?\s*(?:,|;|ve)?\s*yerine\s+(.+?)\s*(?:koy|ekle|yerlestir|kur|tak|olsun|yap)?$/);
    if (m1) {
      remText = m1[1].trim();
      addText = m1[2].trim();
    }
    if (remText && addText) {
      const remAlias = findAliasInText(remText);
      const addAlias = findAliasInText(addText);
      const addCat = addAlias ? (g.ADekoCatalog?.getAllModules?.() || []).find(m => m.id === addAlias.targetId) : (searchCatalog(addText)[0] || null);
      if (!addCat) return null;
      const mods = store.project?.modules || [];
      const toRemove = mods.filter(m =>
        (remAlias && remAlias.match(m)) ||
        (m.code && new RegExp(`\\b${norm(m.code)}\\b`).test(remText)) ||
        norm(m.name || '').includes(remText) ||
        (remText.length >= 4 && tokenize(remText).every(t => tokenize(m.name || '').some(mw => tokenScore(t, mw) >= 0.78)))
      );
      if (!toRemove.length) {
        return {
          badge: 'Bilgi',
          title: `Sahnede "${remAlias ? remAlias.label : remText}" bulunamadı`,
          answer: `Değiştirmek için sahnede önce o ürün olmalı. İstersen doğrudan "${addCat.code}" (${addCat.name}) ekleyebilirim.`,
          intentId: 'cmd:replace_miss',
          actions: [{ label: `${addCat.code} Ekle`, run: () => { store.addModuleFromCatalog?.(addCat.id); app.setViewMode?.('3d'); } }]
        };
      }
      const anchor = toRemove[0];
      const remIds = new Set(toRemove.map(m => m.id));
      const newMod = makeModFromCat(addCat.id, anchor.x || 0, anchor.y || 0, anchor.rotDeg || 0, { z: addCat.z ?? 0 });
      store.mutate(p => {
        p.modules = (p.modules || []).filter(m => !remIds.has(m.id));
        if (newMod) p.modules.push(newMod);
      }, { reason: 'chat_replace' });
      app.setViewMode?.('3d');
      return {
        badge: 'Yapıldı ✓',
        title: `${anchor.name || anchor.code} → ${newMod.name}`,
        answer: `${toRemove.length} adet kaldırıldı ve aynı konuma ${newMod.code} (${(newMod.w / 10)}×${(newMod.d / 10)} cm) yerleştirildi.`,
        intentId: 'cmd:replace_ok',
        actions: [
          { label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() },
          { label: '90° Döndür (R)', run: () => { store.selectEntity?.('module', newMod.id); store.rotateSelected?.(90); } }
        ]
      };
    }

    // C) Swap two modules' exact positions: "X ile Y yer değiştir", "A ile B'nin yerini değiştir"
    const swapM = n.match(/(.+?)\s+ile\s+(.+?)(?:nin|nun|in|un)?\s*yer(?:ini|lerini)?\s*degistir/);
    if (swapM) {
      const aTxt = swapM[1].trim(), bTxt = swapM[2].trim();
      const mods = store.project?.modules || [];
      const findOne = txt => {
        const al = findAliasInText(txt);
        return mods.find(m =>
          (al && al.match(m)) ||
          (m.code && new RegExp(`\\b${norm(m.code)}\\b`).test(txt)) ||
          (txt.length >= 3 && tokenize(txt).every(t => tokenize(m.name || '').some(mw => tokenScore(t, mw) >= 0.78)))
        );
      };
      const mA = findOne(aTxt), mB = findOne(bTxt);
      if (mA && mB && mA.id !== mB.id) {
        const posA = { x: mA.x || 0, y: mA.y || 0, rotDeg: mA.rotDeg || 0 };
        const posB = { x: mB.x || 0, y: mB.y || 0, rotDeg: mB.rotDeg || 0 };
        store.mutate(p => {
          const a = p.modules.find(x => x.id === mA.id);
          const b = p.modules.find(x => x.id === mB.id);
          if (a && b) {
            a.x = posB.x; a.y = posB.y; a.rotDeg = posB.rotDeg;
            b.x = posA.x; b.y = posA.y; b.rotDeg = posA.rotDeg;
          }
        }, { reason: 'chat_swap' });
        app.setViewMode?.('3d');
        return {
          badge: 'Yapıldı ✓',
          title: `${mA.code || mA.name} ⇄ ${mB.code || mB.name} yer değiştirdi`,
          answer: 'İki ürünün konumları birebir takas edildi.',
          intentId: 'cmd:swap_ok',
          actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }]
        };
      }
      return { badge: 'Bilgi', title: 'Yer değiştirilecek iki ürün bulunamadı', answer: 'Örnek: "duşakabin ile klozet yer değiştir" veya "A60 ile EV80 yer değiştir".', intentId: 'cmd:swap_miss', actions: [] };
    }

    // D) Handle style / enable / disable commands ("kulp yap", "kulpları siyah yap", "kulpsuz yap")
    if (/\bkulp(su|suz|lar|lari|u)?\b/.test(n) && /\b(yap|olsun|ekle|tak|koy|degistir|yok|kaldir|sil)\b/.test(n) && !/\byerine\b/.test(n)) {
      let hid = 'bar_inox', hLabel = 'Paslanmaz Bar Kulp', hHex = '#B4B9C2';
      if (/\b(kulpsuz|yok|kaldir|sil)\b/.test(n)) { hid = 'none'; hLabel = 'Kulpsuz (Bas-Aç)'; hHex = ''; }
      else if (/\b(siyah|black)\b/.test(n)) { hid = 'bar_black'; hLabel = 'Mat Siyah Bar Kulp'; hHex = '#1F2937'; }
      else if (/\b(gold|altin|pirinc)\b/.test(n)) { hid = 'gold_edge'; hLabel = 'Gold Profil Kulp'; hHex = '#C69214'; }
      else if (/\b(dugme|knob|antik|yuvarlak)\b/.test(n)) { hid = 'knob'; hLabel = 'Antik Düğme Kulp'; hHex = '#8B6F47'; }
      store.mutate(p => {
        p.globalStyle = { ...(p.globalStyle || {}), handleStyleId: hid };
        p.globalStyle.customColors = { ...(p.globalStyle.customColors || {}) };
        if (hHex) p.globalStyle.customColors.handle = hHex;
        else delete p.globalStyle.customColors.handle;
      }, { reason: 'chat_handle_style' });
      app.setViewMode?.('3d');
      return {
        badge: 'Yapıldı ✓',
        title: `Kulplar: ${hLabel}`,
        answer: hid === 'none' ? 'Tüm kapaklardan kulplar kaldırıldı.' : 'Boy/gardırop kapaklarında ergonomik bel hizasında, alt dolaplarda üstte, üst dolaplarda altta konumlandırıldı.',
        intentId: 'cmd:handle:' + hid,
        actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }]
      };
    }

    // E) Standalone "yer değiştir" without specifying pair
    if (/^yer\s*degistir$|^yerini\s*degistir$/.test(n)) {
      return {
        badge: 'Bilgi',
        title: 'Hangi iki ürünü yer değiştireyim?',
        answer: 'Örnek yazabilirsin:\n• "duşakabin ile klozet yer değiştir"\n• "EV80 ile A60 yer değiştir"\nVeya tek bir ürünü taşımak için seçip: "bunu sağa 20 cm kaydır"',
        intentId: 'cmd:swap_help',
        actions: []
      };
    }

    // B) Named remove pattern: "duşakabini kaldır", "küveti sil", "halıyı kaldır"
    const mRem = n.match(/^(.+?)\s+(kaldir|sil|cikar)$/);
    if (mRem && !/^(seciliyi|bunu|onu|hepsini|tumunu)$/.test(mRem[1].trim())) {
      const remTextB = mRem[1].trim();
      const remAlias = findAliasInText(remTextB);
      const mods = store.project?.modules || [];
      const toRemove = mods.filter(m =>
        (remAlias && remAlias.match(m)) ||
        (m.code && new RegExp(`\\b${norm(m.code)}\\b`).test(remTextB))
      );
      if (toRemove.length) {
        const remIds = new Set(toRemove.map(m => m.id));
        store.mutate(p => { p.modules = (p.modules || []).filter(m => !remIds.has(m.id)); }, { reason: 'chat_remove_named' });
        return {
          badge: 'Yapıldı ✓',
          title: `${toRemove.length} adet kaldırıldı`,
          answer: `Kaldırılanlar: ${toRemove.map(m => m.code || m.name).join(', ')}`,
          intentId: 'cmd:remove_named',
          actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }]
        };
      }
    }
    return null;
  }

  function tryCoffeeModelCommand(raw, app, store) {
    if (!store || !g.ADekoCatalog?.getAllModules) return null;
    const n = norm(raw);
    if (!n || n.length < 4) return null;
    const models = g.ADekoCatalog.getAllModules().filter(m => m.category === 'coffee' && String(m.id || '').startsWith('kk_'));
    if (!models.length) return null;
    const sorted = models.slice().sort((a, b) => norm(b.code).length - norm(a.code).length);
    let hit = null;
    for (const m of sorted) {
      const codeN = norm(m.code);
      if (codeN && (n === codeN || n.includes(codeN))) { hit = m; break; }
    }
    if (!hit) return null;
    const isBuildRoom = /\b(kur|tasarla|olustur|ac|hazirla|yap)\b/.test(n);
    const cols = hit.defaultColors ? { ...hit.defaultColors } : {};
    if (isBuildRoom && g.ADekoWizards?.buildEmptyRoomProject) {
      const roomW = Math.max(2200, hit.w + 1000);
      const roomD = Math.max(2000, hit.d + 1600);
      const proj = g.ADekoWizards.buildEmptyRoomProject({ name: hit.name, width: roomW, depth: roomD, height: 2700, thickness: 150 });
      const sx = Math.max(0, Math.round((roomW - hit.w) / 2));
      const baseMod = { ...hit, id: g.ADekoWizards.uid('mod'), catalogId: hit.id, x: sx, y: 120, z: 0, rotDeg: 0, wallId: null, customColors: cols };
      const mods = [baseMod];
      const coffeeDecor = g.ADekoCatalog.getAllModules().find(x => x.id === 'decor_coffee');
      if (coffeeDecor) {
        const dz = hit.h <= 1200 ? hit.h : 900;
        mods.push({ ...coffeeDecor, id: g.ADekoWizards.uid('mod'), catalogId: coffeeDecor.id, x: sx + Math.round(hit.w * 0.35), y: 200, z: dz, rotDeg: 0, wallId: null });
      }
      proj.modules = mods;
      proj.globalStyle = { ...(proj.globalStyle || {}), customColors: { ...(proj.globalStyle?.customColors || {}), wall: '#F5F4F0', floor: '#E5DCCF', counter: '#D6D2CA' } };
      store.loadProjectObject(proj);
      app.setViewMode?.('split');
      setTimeout(() => { app.canvas2d?.fitView?.(); app.scene3d?.setCameraPreset?.('front'); }, 90);
      return {
        badge: 'Kahve Köşesi',
        title: `${hit.code} 3D sahnede kuruldu`,
        answer: `${hit.name} (${hit.w / 10}×${hit.d / 10}×${hit.h / 10} cm) için ${roomW / 10}×${roomD / 10} cm oda oluşturulup merkeze yerleştirildi.`,
        intentId: 'cmd:coffee_model_room',
        actions: [
          { label: '→ 3D Gör', run: () => app.setViewMode?.('3d') },
          { label: '→ A3 Plan PDF', run: () => app.proUI?.openPdfExport?.() }
        ]
      };
    }
    const placed = store.addModuleFromCatalog?.(hit.id);
    if (!placed) return null;
    const roomW = store.project?.room?.width || 3600;
    const existing = (store.project?.modules || []).filter(x => x.id !== placed.id);
    const nx = findNextFreeX(existing, hit.w, 120, roomW);
    store.mutate(p => {
      const t = p.modules.find(x => x.id === placed.id);
      if (t) {
        t.x = nx;
        t.y = 120;
        t.z = 0;
        if (Object.keys(cols).length) t.customColors = { ...(t.customColors || {}), ...cols };
      }
    }, { reason: 'chat_coffee_model_add' });
    app.setViewMode?.('split');
    setTimeout(() => { app.canvas2d?.fitView?.(); }, 60);
    return {
      badge: 'Eklendi',
      title: `${hit.code} sahneye eklendi`,
      answer: `${hit.name} (${hit.w / 10}×${hit.d / 10}×${hit.h / 10} cm) duvar boyunca hizalanarak yerleştirildi.`,
      intentId: 'cmd:coffee_model_add',
      actions: [
        { label: '→ Geri Al (Ctrl+Z)', run: () => store.undo?.() },
        { label: '→ 3D Gör', run: () => app.setViewMode?.('3d') }
      ]
    };
  }

  function tryDirectCommand(raw, app, store) {
    if (isQuestionText(raw)) return null;
    const coffeeRes = tryCoffeeModelCommand(raw, app, store);
    if (coffeeRes) return coffeeRes;
    // Check full-sentence replace/remove BEFORE splitting on comma ("duşakabini kaldır, yerine küvet koy")
    const repRes = tryReplaceOrRemove(raw, app, store);
    if (repRes) return repRes;
    const clauses = String(raw || '').split(/\s*(?:;|,|\n|\bve\b)\s*/i).map(x => x.trim()).filter(Boolean);
    if (clauses.length <= 1) return trySingleCommand(raw, app, store);
    const done = [];
    let actions = [];
    for (const c of clauses) {
      const r = trySingleCommand(c, app, store);
      if (r) {
        done.push('✓ ' + r.title);
        if (r.actions?.length && actions.length < 3) actions = actions.concat(r.actions).slice(0, 3);
      }
    }
    if (!done.length) return null;
    return {
      badge: `Yapıldı (${done.length})`,
      title: `${done.length} talimat uygulandı`,
      answer: done.join('\n'),
      intentId: 'cmd:multi',
      actions
    };
  }

  /* ---------- 6C. GUIDED INTERACTIVE ROOM DESIGN WIZARD (IN-CHAT) ---------- */
  const WIZARD_THEMES = [
    { key: 'pudra', label: 'Pudra / Krem', wall: '#FBF4F5', door: '#E8B4BC', body: '#F4F4F0', rug: '#EDE6D6' },
    { key: 'adacayi', label: 'Adaçayı / Meşe', wall: '#F3F6F2', door: '#7D9281', body: '#B89464', rug: '#D8CCB8' },
    { key: 'mavi', label: 'Mavi / Beyaz', wall: '#F1F6FA', door: '#2563EB', body: '#F4F4F0', rug: '#D8E3EE' },
    { key: 'hardal', label: 'Hardal / Beyaz', wall: '#FBF8EF', door: '#C69214', body: '#F4F4F0', rug: '#E8DFCA' },
    { key: 'antrasit', label: 'Antrasit / Meşe', wall: '#F3F4F6', door: '#374151', body: '#B89464', rug: '#9CA3AF' },
    { key: 'vizon', label: 'Vizon / Krem', wall: '#F7F4F0', door: '#8F7B6C', body: '#EDE6D6', rug: '#CFC6B8' }
  ];

  function findNextFreeX(existingMods, w, rowY, roomMaxW) {
    const row = (existingMods || []).filter(m => Math.abs((m.y || 0) - rowY) < 400 && !m.isDecor);
    if (!row.length) return 180;
    const maxRight = Math.max(...row.map(m => (m.x || 0) + (m.w || 600)));
    const nextX = maxRight + 20;
    if (roomMaxW && nextX + w > roomMaxW - 100) return 180;
    return nextX;
  }

  function detectRoomWizardType(raw) {
    const n = norm(raw);
    if (isQuestionText(raw)) return null;
    if (!/\b(yap|tasarla|kur|olustur|hazirla|do[sş]e|diz)\b/.test(n)) return null;
    if (/\b(vovuk|cocuk|bebek|genc|kiz|oglan)\s*odas?\w*/.test(n) || (/\b(vovuk|cocuk|bebek|genc)\b/.test(n) && /\b(oda\w*|yap|tasarla|kur)\b/.test(n))) {
      return { type: 'kids', label: 'Çocuk / Genç Odası', defaultSize: [360, 300], bedChoices: ['Tek kişilik baza', 'Ranza'] };
    }
    if (/\byatak\s*odas?\w*/.test(n) || /\bebevyn\w*\s*odas?\w*/.test(n)) {
      return { type: 'bedroom', label: 'Yatak Odası', defaultSize: [400, 360], bedChoices: ['Çift kişilik baza (160)'] };
    }
    if (/\bsalon\b|\boturma\s*odas?\w*/.test(n)) {
      return { type: 'living', label: 'Salon / Oturma Odası', defaultSize: [480, 380], bedChoices: ['L-Koltuk', '3\'lü Kanepe'] };
    }
    if (/\bmutfak\b/.test(n) && !/(\d+)\s*[x*]\s*(\d+)/.test(n)) {
      return { type: 'kitchen', label: 'Mutfak', defaultSize: [380, 300], bedChoices: ['Düz Mutfak', 'L-Tipi', 'Ada Mutfak'] };
    }
    if (/\bbanyo\b/.test(n) && !/(\d+)\s*[x*]\s*(\d+)/.test(n)) {
      return { type: 'bath', label: 'Banyo', defaultSize: [240, 200], bedChoices: ['Duşakabinli', 'Küvetli'] };
    }
    if (/\bkahve\s*(kosesi|istasyonu|bari)\b|\bkahve\b/.test(n) && !/(\d+)\s*[x*]\s*(\d+)/.test(n)) {
      return { type: 'coffee', label: 'Kahve Köşesi', defaultSize: [320, 220], bedChoices: ['4 Bölmeli (320 cm)', 'Kurumsal (220 cm)', 'Kompakt (120 cm)'] };
    }
    return null;
  }

  function makeModFromCat(catId, x, y, rotDeg, overrides) {
    const all = g.ADekoCatalog?.getAllModules?.() || [];
    const base = all.find(m => m.id === catId || m.code === catId);
    if (!base) return null;
    const uid = g.ADekoWizards?.uid?.('mod') || ('mod_' + Math.random().toString(36).slice(2, 9));
    return {
      ...base,
      id: uid,
      catalogId: base.id,
      x: Math.round(x),
      y: Math.round(y),
      z: overrides?.z ?? base.z ?? 0,
      rotDeg: rotDeg || 0,
      wallId: null,
      ...(overrides || {})
    };
  }

  function executeRoomWizard(wiz, app, store) {
    const [wCm, dCm] = wiz.size || [360, 300];
    const wMm = Math.max(2400, Math.round(wCm * 10));
    const dMm = Math.max(2200, Math.round(dCm * 10));
    const theme = wiz.theme || WIZARD_THEMES[1];

    const proj = g.ADekoWizards?.buildEmptyRoomProject?.({
      name: wiz.label + ' (' + wCm + '×' + dCm + ' cm)',
      width: wMm,
      depth: dMm,
      height: 2700,
      thickness: 150
    });
    if (!proj) return { ok: false, msg: 'Oda oluşturulamadı.' };

    proj.globalStyle = {
      ...(proj.globalStyle || {}),
      wallColor: theme.wall,
      customColors: {
        ...(proj.globalStyle?.customColors || {}),
        wall: theme.wall,
        door: theme.door,
        body: theme.body,
        floor: '#E5DCCF'
      }
    };

    const mods = [];
    const cDoor = { door: theme.door, body: theme.body };
    const cBody = { door: theme.body, body: theme.body };
    const cRug = { door: theme.rug, body: theme.rug };

    if (wiz.type === 'kids') {
      const useBunk = /ranza/i.test(wiz.layout || '');
      const bedId = useBunk ? 'bed_bunk_90' : 'bed_single_100';
      mods.push(makeModFromCat(bedId, 250, 120, 0, { customColors: cDoor }));
      mods.push(makeModFromCat('bed_nightstand_50', useBunk ? 1310 : 1360, 120, 0, { customColors: cBody }));
      mods.push(makeModFromCat('wardrobe_hinged_100', wMm - 1100, 120, 0, { customColors: cDoor }));
      mods.push(makeModFromCat('living_desk_120', 220, dMm - 720, 180, { customColors: cBody }));
      mods.push(makeModFromCat('living_chair_48', 580, dMm - 1220, 0, { customColors: cDoor }));
      mods.push(makeModFromCat('living_bookcase_80', Math.max(1500, wMm - 950), dMm - 500, 180, { customColors: cBody }));
      mods.push(makeModFromCat('decor_rug_200', Math.round((wMm - Math.min(2000, wMm - 600)) / 2), Math.round(dMm * 0.42), 90, { w: Math.min(1800, dMm - 900), d: Math.min(2200, wMm - 900), z: 0, customColors: cRug }));
    } else if (wiz.type === 'bedroom') {
      const bedX = Math.round((wMm - 1680) / 2);
      mods.push(makeModFromCat('bed_double_160', bedX, 120, 0, { customColors: cDoor }));
      mods.push(makeModFromCat('bed_nightstand_50', Math.max(80, bedX - 540), 120, 0, { customColors: cBody }));
      mods.push(makeModFromCat('bed_nightstand_50', Math.min(wMm - 580, bedX + 1720), 120, 0, { customColors: cBody }));
      mods.push(makeModFromCat('wardrobe_slide_180', 180, dMm - 760, 180, { customColors: cDoor }));
      mods.push(makeModFromCat('bed_dresser_100', Math.max(2060, wMm - 1150), dMm - 620, 180, { customColors: cBody }));
      mods.push(makeModFromCat('decor_rug_200', Math.round((wMm - 2000) / 2), Math.round(dMm * 0.45), 90, { w: Math.min(1600, dMm - 1200), d: Math.min(2200, wMm - 800), z: 0, customColors: cRug }));
    } else if (wiz.type === 'living') {
      const useL = /l[\s-]?koltuk/i.test(wiz.layout || '');
      mods.push(makeModFromCat(useL ? 'living_sofa_l' : 'living_sofa_3s', 350, 160, 0, { customColors: cDoor }));
      mods.push(makeModFromCat('living_coffee_table', Math.round((wMm - 1100) / 2), 1450, 0, { customColors: cBody }));
      mods.push(makeModFromCat('tv_console_200', Math.round((wMm - 2000) / 2), dMm - 560, 180, { customColors: cBody }));
      mods.push(makeModFromCat('living_armchair_85', wMm - 1020, 1180, 270, { customColors: cDoor }));
      mods.push(makeModFromCat('living_bookcase_80', 160, dMm - 500, 180, { customColors: cBody }));
      mods.push(makeModFromCat('decor_rug_200', Math.round((wMm - 2000) / 2), 1080, 90, { w: Math.min(1800, dMm - 1300), d: Math.min(2600, wMm - 900), z: 0, customColors: cRug }));
    } else if (wiz.type === 'kitchen') {
      const isIsland = /ada/i.test(wiz.layout || '');
      const isL = /l[\s-]?tipi/i.test(wiz.layout || '');
      let cx = 160;
      const put = (id, y = 120, rot = 0, cols = cDoor) => { const m = makeModFromCat(id, cx, y, rot, { customColors: cols }); if (m) { mods.push(m); if (y === 120) cx += m.w + 10; } };
      put('app_fridge_75', 120, 0, cBody);
      put('base_sink_80', 120, 0, cDoor);
      put('base_dw_60', 120, 0, cDoor);
      put('base_oven_60', 120, 0, cDoor);
      if (cx + 600 < wMm) put('base_1d_60', 120, 0, cDoor);
      mods.push(makeModFromCat('wall_2d_80', 920, 120, 0, { z: 1450, customColors: cBody }));
      mods.push(makeModFromCat('wall_hood_60', 2340, 120, 0, { z: 1590, customColors: cBody }));
      if (isL) mods.push(makeModFromCat('base_2d_80', wMm - 900, 920, 270, { customColors: cDoor }));
      if (isIsland && dMm >= 2800) mods.push(makeModFromCat('island_180', Math.round((wMm - 1800) / 2), Math.round(dMm * 0.52), 0, { customColors: cDoor }));
      proj.globalStyle.customColors.counter = '#EFECE6';
    } else if (wiz.type === 'coffee') {
      const is220 = /220|kurumsal/i.test(wiz.layout || '');
      const is120 = /120|kompakt/i.test(wiz.layout || '');
      const mainId = is220 ? 'coffee_station_220' : is120 ? 'coffee_bar_120' : 'coffee_station_320';
      const panelId = is220 ? 'coffee_panel_160' : 'coffee_panel_320';
      const mainW = is220 ? 2200 : is120 ? 1200 : 3200;
      const sx = Math.max(0, Math.round((wMm - mainW) / 2));
      mods.push(makeModFromCat(mainId, sx, 120, 0, { customColors: cDoor }));
      if (!is120) mods.push(makeModFromCat(panelId, sx, 120, 0, { z: 900, customColors: { door: '#24292E', body: '#24292E' } }));
      mods.push(makeModFromCat('decor_coffee', sx + Math.round(mainW * 0.3), 260, 0, { z: 900 }));
      mods.push(makeModFromCat('acc_glasses_set', sx + Math.round(mainW * 0.6), 240, 0, { z: 900 }));
      proj.globalStyle.customColors.counter = '#C8C5BE';
    } else if (wiz.type === 'bath') {
      const useTub = /k[üu]vet/i.test(wiz.layout || '');
      mods.push(makeModFromCat(useTub ? 'bath_170' : 'shower_90', 120, 120, 0, { customColors: cBody }));
      mods.push(makeModFromCat('wc_floor', Math.max(1200, wMm - 600), 120, 0, { customColors: cBody }));
      mods.push(makeModFromCat('bath_vanity_100', 180, Math.max(900, dMm - 620), 180, { customColors: cDoor }));
      mods.push(makeModFromCat('bath_mirror_100', 180, Math.max(900, dMm - 300), 180, { z: 1200, customColors: cBody }));
      mods.push(makeModFromCat('bath_towel_50', Math.max(1300, wMm - 650), Math.max(900, dMm - 260), 180, { z: 750, customColors: cBody }));
    }

    proj.modules = mods.filter(Boolean);
    store.loadProjectObject(proj);
    app.setViewMode?.('split');
    setTimeout(() => { app.canvas2d?.fitView?.(); app.scene3d?.setCameraPreset?.('iso'); }, 80);
    return { ok: true, count: proj.modules.length, name: proj.meta?.name || wiz.label };
  }

  /* ---------- 7. ENTERPRISE KNOWLEDGE BASE (56 INTENTS) ---------- */
  const KB = [
    {
      id: 'project_health',
      title: 'Proje Sağlık Kontrolü',
      phrases: ['eksik var mi', 'proje kontrol', 'hata var mi', 'kontrol et', 'denetle', 'rapor ver', 'durum ne'],
      kw: ['eksik', 'kontrol', 'denetle', 'hata', 'durum', 'ozet', 'saglik', 'tamammi', 'bitimi'],
      dynamic: 'health'
    },
    {
      id: 'next_step',
      title: 'Sıradaki Adım / Canlı Öneri',
      phrases: ['ne yapmaliyim', 'ne yapayim', 'onerin nedir', 'siradaki adim', 'nereden baslayim', 'takildim', 'simdi ne', 'napmaliyim', 'napcam', 'ne edeyim', 'rehberlik', 'sonra ne'],
      kw: ['oneri', 'onerin', 'tavsiye', 'takildim', 'basla', 'baslangic', 'siradaki', 'rehber', 'yardim', 'cozum', 'sira', 'ilerle', 'devam', 'kayboldum', 'kafam', 'karisti', 'bilmiyorum'],
      dynamic: 'advice'
    },
    {
      id: 'greeting',
      title: 'Merhaba! Nasıl yardımcı olabilirim?',
      phrases: ['iyi gunler', 'kolay gelsin', 'merhaba cansel', 'selamun aleykum'],
      kw: ['selam', 'merhaba', 'slm', 'mrb', 'gunaydin', 'cansel', 'naber', 'kimsin', 'hey', 'hello', 'hi'],
      answer: 'Merhaba! Ben BUDEKA Yardım Asistanı.\nEksik harf, yazım hatası veya ekli Türkçe cümlelerle sorabilirsin. Ayrıca doğrudan modül kodu (ör: "EV80 koy", "A60 nerede") veya "eksik var mı?" yazabilirsin.',
      actions: () => [
        { label: 'Projemi Kontrol Et', run: (_a, _s, ui) => ui.ask('eksik var mı?') },
        { label: 'Sıradaki Adım Öner', run: (_a, _s, ui) => ui.ask('ne yapmalıyım') },
        { label: 'Oda Nasıl Açılır?', run: (_a, _s, ui) => ui.ask('yeni oda') }
      ]
    },
    {
      id: 'new_room',
      title: 'Yeni Oda Açma / 4 Duvar Kurma',
      phrases: ['yeni oda', 'bos sayfa', '4 duvar', 'dort duvar', 'oda olustur', 'oda ac', 'oda kur', 'sifirdan basla'],
      kw: ['yeni', 'oda', 'duvar', 'sihirbaz', 'bos', 'sayfa', 'tuval', 'dikdortgen', 'kurulum', 'baslat'],
      answer: '1. Üst sağdaki "Yeni Oda" butonuna veya "Mekân → 4 Duvar"a tıkla.\n2. İç genişlik, iç derinlik ve tavan yüksekliğini yaz.\n3. "Odayı Oluştur"a bas.',
      actions: (app) => [
        { label: '4 Duvar Sihirbazını Aç', run: () => app.openRoomWizard?.() },
        { label: 'Yeni Boş Sayfa & Ölçü', run: () => app.proUI?.openQuickBlankPage?.() }
      ]
    },
    {
      id: 'l_room',
      title: 'L-Tipi veya Nişli Oda Kurma',
      phrases: ['l oda', 'l tipi', 'nisli oda', 'l seklinde', 'girintili oda'],
      kw: ['nis', 'nisli', 'girinti', 'cikinti', 'kose', 'ltipi', 'loda'],
      answer: '"Projeler → L-Tipi / nişli oda kur" yolunu izle ya da Gelişmiş araçları açıp "Mekân → L-Oda / Niş" butonuna tıkla.',
      actions: (app) => [{ label: 'L-Tipi / Nişli Oda Aç', run: () => app.proUI?.openQuickBlankPage?.('l_room') }]
    },
    {
      id: 'draw_wall',
      title: 'Duvar Çizme',
      phrases: ['duvar ciz', 'duvar ekle', 'tek duvar'],
      kw: ['duvar', 'ciz', 'duvr', 'dvr', 'bolme', 'wall'],
      answer: '1. "Mekân" sekmesine geç (veya klavyeden W tuşuna bas).\n2. "Duvar Çiz" butonuna tıkla.\n3. Planda başlangıç ve bitiş noktalarına tıkla; bitince Esc tuşuna bas.',
      actions: (app) => [{ label: 'Duvar Çiz Aracını Aç', run: () => { clickStage('space'); app.setActiveTool?.('wall'); } }]
    },
    {
      id: 'opening_door',
      title: 'Kapı Ekleme',
      phrases: ['kapi ekle', 'kapi koy', 'oda kapisi', 'giris kapisi'],
      kw: ['kapi', 'giris', 'door', 'kanat', 'kasa', 'esik'],
      answer: '1. "Mekân → Kapı" butonuna tıkla.\n2. Planda duvarın üzerine tıklayıp bırak.\n3. Genişliğini değiştirmek için kapıyı seçip üstteki ölçü kutusunu kullan.',
      actions: (app) => [{ label: 'Kapı Aracını Seç', run: () => { clickStage('space'); app.setActiveTool?.('door'); } }]
    },
    {
      id: 'opening_window',
      title: 'Pencere Ekleme',
      phrases: ['pencere ekle', 'pencere koy', 'cam ekle', 'balkon kapisi'],
      kw: ['pencere', 'penere', 'pncr', 'cam', 'window', 'dograma', 'balkon'],
      answer: '1. "Mekân → Pencere" butonuna tıkla.\n2. Planda duvarın üzerine tıklayıp bırak.\n3. Parapet (yerden yükseklik) ve en/boy için pencereyi seçip üstteki ölçü kutusuna yaz.',
      actions: (app) => [{ label: 'Pencere Aracını Seç', run: () => { clickStage('space'); app.setActiveTool?.('window'); } }]
    },
    {
      id: 'column_notch',
      title: 'Kolon Ekleme (Otomatik Kertme)',
      phrases: ['kolon ekle', 'kolon koy', 'otomatik kertme', 'kiris ekle'],
      kw: ['kolon', 'sutun', 'kertme', 'kiris', 'column', 'beam', 'perde'],
      answer: '"Mekân → Kolon" aracını seçip plandaki köşeye veya duvara tıkla. Dolaplar kolona değdiğinde otomatik kertme yapar.\nKiriş için sağ üstten "Gelişmiş araçlar → Kiriş Ekle"yi kullan.',
      actions: (app) => [{ label: 'Kolon Aracını Seç', run: () => { clickStage('space'); app.setActiveTool?.('column'); } }]
    },
    {
      id: 'mep_water',
      title: 'Su ve Gider Tesisatı Ekleme',
      phrases: ['su tesisati', 'gider noktasi', 'pis su', 'temiz su', 'musluk yeri'],
      kw: ['su', 'gider', 'tesisat', 'musluk', 'evye', 'pis', 'boru', 'mep'],
      answer: '"Mekân → Su / Gider" butonuna tıkla ve planda duvarın üzerine yerleştir. Alt dolapları dizdikten sonra "Mimar Aklı" evye/bulaşık makinesinden otomatik çıkarır.',
      actions: (app, store) => [
        { label: 'Su / Gider Aracını Seç', run: () => { clickStage('space'); app.setActiveTool?.('mep_water'); } },
        { label: 'Mimar Aklı Aç', run: () => g.BudekaArchitectCopilot?.openCopilotDialog?.(app, store) }
      ]
    },
    {
      id: 'mep_socket',
      title: 'Elektrik Prizi Ekleme',
      phrases: ['elektrik prizi', 'priz ekle', 'priz koy', 'priz yeri'],
      kw: ['priz', 'przi', 'elektrik', 'kablo', 'anahtar', 'socket', 'fis', '16a', 'tesisat'],
      answer: '"Mekân → Priz" butonuna tıkla, duvarın üzerine yerleştir. Alt dolaplar diziliyse "Mimar Aklı" cihaz prizlerini otomatik önerir.',
      actions: (app) => [{ label: 'Priz Aracını Seç', run: () => { clickStage('space'); app.setActiveTool?.('mep_socket'); } }]
    },
    {
      id: 'mep_flue_gas',
      title: 'Baca / Davlumbaz / Doğalgaz',
      phrases: ['baca cikisi', 'davlumbaz bacasi', 'dogalgaz hatti', 'gaz borusu'],
      kw: ['baca', 'davlumbaz', 'dogalgaz', 'gaz', 'aspirator', 'ocak', 'kombi', 'havalandirma', 'flue'],
      answer: 'Baca ve gaz için "Mekân → Baca / Gaz" butonuna tıkla. Doğalgaz için "Gelişmiş araçlar → Doğalgaz" mevcut. Ocak eklediysen "Mimar Aklı" bacayı otomatik önerir.',
      actions: (app, store) => [
        { label: 'Baca / Gaz Aracını Seç', run: () => { clickStage('space'); app.setActiveTool?.('mep_flue'); } },
        { label: 'Mimar Aklı Aç', run: () => g.BudekaArchitectCopilot?.openCopilotDialog?.(app, store) }
      ]
    },
    {
      id: 'renovation_demolish',
      title: 'Yıkılacak / Yeni Duvar & Tadilat Özeti',
      phrases: ['yikim yeni', 'yikilacak duvar', 'yeni duvar', 'tadilat ozeti', 'ev tadilati'],
      kw: ['yikim', 'ykm', 'yikilacak', 'kirma', 'kirmizi', 'yesil', 'yeni', 'duvar', 'tadilat', 'renovasyon', 'metraj', 'orulecek'],
      answer: '1. Önce planda duvarı seç.\n2. "Mekân → Yıkım / Yeni"ye her bastığında duvar değişir: Normal → Kırmızı (yıkılacak) → Yeşil (yeni örülecek).\n3. "Tadilat Özeti" ile toplam metrajı görürsün.',
      actions: (app) => [{ label: 'Tadilat Özetini Aç', run: () => { clickStage('space'); app.proUI?.openRenovationDialog?.(); } }]
    },
    {
      id: 'drop_ceiling',
      title: 'Asma Tavan & Gizli LED',
      phrases: ['asma tavan', 'gizli led', 'kartonpiyer tavan', 'tavan ekle'],
      kw: ['tavan', 'asma', 'led', 'kartonpiyer', 'alcipan', 'gergi', 'ceiling'],
      answer: '"Mekân → Asma Tavan" butonuna tıkla; aktif odaya gizli LED\'li asma tavan otomatik eklenir.',
      actions: (app) => [{ label: 'Asma Tavan Ekle', run: () => app.addDropCeilingToActiveRoom?.() }]
    },
    {
      id: 'autocad_2d',
      title: 'AutoCAD 2D, Model Space & 2D Bloklar',
      phrases: ['autocad 2d', 'model space', 'koyu arka plan', '2d blok', 'nkba kontrol'],
      kw: ['autocad', 'acad', 'modelspace', 'blok', 'sembol', 'siyah', 'beyaz', 'pafta', 'nkba', 'koridor', 'ergonomi'],
      answer: '"Mekân" sekmesinde:\n• "AutoCAD 2D": Teknik çizim + koridor/tesisat kontrolü.\n• "2D Bloklar": 32 hazır teknik sembol.\n• "Model Space": Beyaz pafta ↔ Koyu AutoCAD ekranı.',
      actions: (app, store) => [
        { label: 'AutoCAD 2D Stüdyo', run: () => { store.setUI({ autocadMode: true }); app.setViewMode?.('2d'); g.BudekaAutoCAD?.openAutoCadDialog?.(app, store); } },
        { label: '2D Blok Kütüphanesi', run: () => { app.setViewMode?.('2d'); g.BudekaCadBlocks?.openBlockLibraryDialog?.(app, store); } }
      ]
    },
    {
      id: 'cad_draw_tools',
      title: '2D Çizim Araçları & 3D Katı Yükseltme',
      phrases: ['cizgi ciz', 'dikdortgen ciz', 'daire ciz', '3d yukselt', '3d kati', 'buda trim'],
      kw: ['cizgi', 'line', 'dikdortgen', 'daire', 'circle', 'ofset', 'offset', 'yay', 'arc', 'trim', 'buda', 'uzat', 'extend', 'extrude', 'yukselt', 'kati', 'polyline', 'rehber'],
      answer: '"Mekân" sekmesinde Çizgi (L), Dikdörtgen (K), Daire (C), Ofset ve Ölçü (M) bulunur.\nÇoklu Çizgi, Yay, Buda (Trim), Uzat (Extend), Rehber (T) ve 3D Katı için sağ üstten "Gelişmiş araçlar"ı aç.',
      actions: (app) => [
        { label: 'Mekân Sekmesi', run: () => clickStage('space') },
        { label: '3D Katı (Extrude)', run: () => app.openExtrudeModal?.() }
      ]
    },
    {
      id: 'site_keypad',
      title: 'Röleve Klavyesi (Şantiye)',
      phrases: ['roleve klavyesi', 'santiye olcu', 'dokunmatik klavye'],
      kw: ['roleve', 'santiye', 'klavye', 'dokunmatik', 'tablet'],
      answer: 'Sağ üstten "Gelişmiş araçlar"ı açıp "Mekân → Röleve Klavyesi"ne tıklayarak büyük dokunmatik ölçü klavyesini açabilirsin.',
      actions: (app) => [{ label: 'Röleve Klavyesini Aç', run: () => g.BudekaCadPro?.openTouchMeasureKeypad?.(app) }]
    },
    {
      id: 'auto_setup',
      title: 'Otomatik Kurulum (Mutfak / Banyo / Gardırop)',
      phrases: ['otomatik kurulum', 'hazir mutfak', 'otomatik mutfak', 'sihirli yerlesim', 'oto kurulum', 'banyo kur', 'gardirop kur'],
      kw: ['oto', 'otomatik', 'hazir', 'sihirli', 'kurulum', 'mutfak', 'banyo', 'gardirop', 'vestiyer', 'giyinme', 'salon', 'tv'],
      answer: '"Mobilya → Oto. Kurulum" butonuna tıkla. Mutfak, Banyo veya Gardırop/Yaşam sekmesini seçip tek tıkla komple odayı kurabilirsin.',
      actions: (app) => [
        { label: 'Oto. Mutfak', run: () => { clickStage('furniture'); app.proUI?.openSmartSetupHub?.('kitchen'); } },
        { label: 'Oto. Banyo', run: () => { clickStage('furniture'); app.proUI?.openSmartSetupHub?.('bath'); } },
        { label: 'Oto. Dolap', run: () => { clickStage('furniture'); app.proUI?.openSmartSetupHub?.('furniture'); } }
      ]
    },
    {
      id: 'place_modules',
      title: 'Dolap & Beyaz Eşya Yerleştirme',
      phrases: ['alt dolap', 'ust dolap', 'boy dolap', 'beyaz esya', 'dolap ekle', 'dolap koy', 'modul ekle', 'ada mutfak', 'bulasik makinesi', 'buzdolabi koy'],
      kw: ['dolap', 'dloap', 'dlp', 'modul', 'mobilya', 'alt', 'ust', 'boy', 'kiler', 'ankastre', 'firin', 'ocak', 'buzdolabi', 'bulasik', 'camasir', 'evye', 'ada', 'bar', 'klozet', 'dus', 'kuvet', 'gardirop', 'ray'],
      answer: '1. "Mobilya" sekmesine git.\n2. Kategoriyi (Alt Dolaplar, Üst Dolaplar, Boy & Kiler, Beyaz Eşya…) seç.\n3. Karta tıkla veya sahneye sürükle. (Örn: bu chat\'e direkt "EV80 koy" da yazabilirsin!)',
      actions: () => [
        { label: 'Alt Dolaplar', run: () => { clickStage('furniture'); clickByText('.studio-cat-pill', 'Alt Dolaplar'); } },
        { label: 'Üst Dolaplar', run: () => { clickStage('furniture'); clickByText('.studio-cat-pill', 'Üst Dolaplar'); } },
        { label: 'Boy & Kiler', run: () => { clickStage('furniture'); clickByText('.studio-cat-pill', 'Boy & Kiler'); } },
        { label: 'Beyaz Eşya', run: () => { clickStage('furniture'); clickByText('.studio-cat-pill', 'Beyaz Eşya'); } }
      ]
    },
    {
      id: 'kroki_import',
      title: 'Krokiden / Fotoğraftan Oda Çıkarma',
      phrases: ['krokiden oda', 'kagit cizim', 'fotograftan oda', 'kroki yukle', 'el cizimi'],
      kw: ['kroki', 'kagit', 'fotograf', 'resim', 'altlik', 'eskiz', 'tara', 'foto'],
      answer: '"Mobilya → Krokiden Oda" (veya üstteki "Komut") butonuna tıkla. Kâğıt çizimini veya şantiye fotoğrafını yükleyip altlık olarak odayı kurabilirsin.',
      actions: (app, store) => [{ label: 'Krokiden Oda Aç', run: () => g.BudekaCommandAI?.openPlanFromImageDialog?.(app, store) }]
    },
    {
      id: 'ai_command',
      title: 'Türkçe Komutla Tasarlama',
      phrases: ['komutla tasarla', 'yaziyla oda', 'yazarak ciz', 'turkce komut'],
      kw: ['komut', 'yazarak', 'cumle', 'asistan', 'soyle', 'prompt', 'yapay'],
      answer: 'Üstteki "Komut" butonuna (veya "Mobilya → Komutla Tasarla") bas. İstediğin oda ve dolapları düz Türkçe cümleyle yazıp oluşturabilirsin.',
      actions: (app, store) => [{ label: 'Komutla Tasarla Aç', run: () => g.BudekaCommandAI?.openCommandDialog?.(app, store) }]
    },
    {
      id: 'space_advisor',
      title: 'Mekân Zekâsı & Köşe / Ölü Boşluk Çözümleri',
      phrases: ['bosluk coz', 'mekan zekasi', 'kose dolabi', 'olu bosluk', 'lemans', 'sihirli kose', 'kose ne yapayim'],
      kw: ['kose', 'zeka', 'lemans', 'sihirli', 'doner', 'space', 'olu', 'oneri', 'bosluk', 'coz'],
      answer: 'Üstteki "Boşluk Çöz" veya "Mobilya → Mekân Zekâsı"na tıkla. LeMans, Sihirli Köşe, 45° Çapraz, Döner Sepet gibi 10 hazır mimari çözümden birini seçip uygula.',
      actions: (app, store) => [{ label: 'Mekân Zekâsı Aç', run: () => g.BudekaSpaceAdvisor?.openAdvisorDialog?.(app, store) }]
    },
    {
      id: 'architect_copilot',
      title: 'Mimar Aklı (Üst Dolap & Tesisat Otomasyonu)',
      phrases: ['mimar akli', 'otomatik ust dolap', 'otomatik tesisat'],
      kw: ['mimar', 'akli', 'copilot', 'otomatik', 'ust', 'tesisat', 'oner'],
      answer: 'Alt dolapları dizdikten sonra üst çubuktaki "Mimar Aklı" butonuna bas. Üst dolapları, davlumbazı ve su/priz/baca noktalarını otomatik önerip ekler.',
      actions: (app, store) => [{ label: 'Mimar Aklı Aç', run: () => g.BudekaArchitectCopilot?.openCopilotDialog?.(app, store) }]
    },
    {
      id: 'filler_gap',
      title: 'Kapama / Kör Parça Ekleme',
      phrases: ['kapama ekle', 'bosluk kaldi', 'duvar boslugu', 'kor parca', 'boslugu kapat', 'arada bosluk'],
      kw: ['kapama', 'kor', 'bosluk', 'aralik', 'kapat', 'filler', 'bant', 'kulp', 'payi'],
      answer: '"Mobilya → Kapama Ekle" butonuna bas; duvar ve köşe boşluklarına otomatik veya özel santim ölçülü kapama ekler.\nEkledikten sonra kapamaya tıklayıp üstteki ölçü kutusundan En/Boy (cm) ayarlayabilirsin.',
      actions: (app) => [{ label: 'Kapama Ekle Aç', run: () => app.proUI?.openFillerGapModal?.() }]
    },
    {
      id: 'cell_splitter',
      title: 'Hücre İçi Bölme',
      phrases: ['hucre ici', 'dolap ici bol', 'ic bolme'],
      kw: ['hucre', 'ici', 'bol', 'bolme', 'bolucu', 'splitter'],
      answer: 'Önce dolabı seç, sonra "Mobilya → Hücre İçi Böl" butonuna bas. Dolabın içini hücre hücre ayırabilirsin.',
      actions: (app) => [{ label: 'Hücre İçi Böl Aç', run: () => app.proUI?.openCellSplitterModal?.() }]
    },
    {
      id: 'carcass_config',
      title: 'Gövde & Arkalık Ayarları',
      phrases: ['govde arkalik', 'arkalik ayari', 'govde ayari', 'binis kurali'],
      kw: ['govde', 'arkalik', 'kalinlik', 'binis', 'carcass', 'kanalli', 'gecmeli'],
      answer: '"Mobilya → Gövde/Arkalık" butonuna tıkla. Gövde kalınlığı, arkalık tipi ve birleşim kuralını buradan değiştirirsin.',
      actions: (app) => [{ label: 'Gövde / Arkalık Aç', run: () => app.proUI?.openCarcassConfigurator?.() }]
    },
    {
      id: 'panel_shelf',
      title: 'Raf, Ara Bölme ve Çekmece Düzenleme',
      phrases: ['raf ekle', 'cekmece yuksekligi', 'panel raf', 'raf ayari', 'ara bolme'],
      kw: ['raf', 'raflar', 'cekmece', 'klapa', 'panel', 'ray', 'dikme', 'kutu'],
      answer: '1. Planda düz kapaklı veya çekmeceli bir dolaba tıkla.\n2. "Mobilya → Panel / Raf" (veya "Malzeme → Dolap Yüzey") butonuna bas.\n3. Raf, ara bölme ve çekmece yüksekliklerini düzenleyip "Uygula" de.',
      actions: () => [{ label: 'Panel / Raf Aç', run: () => { clickStage('furniture'); clickSidebarBtn('Panel / Raf'); } }]
    },
    {
      id: 'custom_module',
      title: 'Özel Ölçülü Modül / Parça Tanımlama',
      phrases: ['ozel parca', 'ozel modul', 'serbest olcu', 'katalogda yok'],
      kw: ['ozel', 'serbest', 'tanimla', 'custom', 'levha', 'parca'],
      answer: '"Mobilya → Özel Parça" butonuna tıkla. Kod, en, boy, derinlik, yerden yükseklik, kapak/çekmece/raf sayısını girip "Kataloğa Kaydet ve Yerleştir"e bas.',
      actions: (app) => [{ label: 'Özel Parça Aç', run: () => app.openModuleBuilder?.() }]
    },
    {
      id: 'real_3d_library',
      title: 'Gerçek 3D Model Kütüphanesi (500+ Model)',
      phrases: ['3d kutuphane', 'gercek 3d', 'koltuk ekle', 'masa ekle', 'yatak ekle', 'dekor ekle'],
      kw: ['kutuphane', '3d', 'koltuk', 'kanepe', 'masa', 'sandalye', 'yatak', 'avize', 'lamba', 'bitki', 'dekor', 'aksesuar', 'glb', 'model'],
      answer: '"Mobilya → 3D Kütüphane" butonuna tıkla. 500\'den fazla gerçekçi 3D mobilya, dekor, lamba ve cihaz arasından arayıp sahneye ekleyebilirsin.',
      actions: () => [{ label: '3D Kütüphaneyi Aç', run: () => { clickStage('furniture'); clickSidebarBtn('3D Kütüphane'); } }]
    },
    {
      id: 'colors_materials',
      title: 'Renk, Kapak ve Kartela Değiştirme',
      phrases: ['renk degistir', 'kapak rengi', 'dolap rengi', 'renk kodu', 'hex rgb', 'malzeme degistir', 'boya rengi'],
      kw: ['renk', 'rengi', 'rng', 'kapak', 'kabak', 'kartela', 'hex', 'rgb', 'boya', 'mat', 'parlak', 'giydirme', 'malzeme', 'desen', 'lak', 'akrilik', 'mdf', 'suntalam'],
      answer: '"Malzeme" sekmesine geç:\n• "Kartela": Hazır kapak/gövde kartelası.\n• "HEX / RGB": Özel renk kodu gir.\n• "Giydirme": Sağ panelden tek tıkla renk, kapak ve zemin değiştir.',
      actions: (app) => [
        { label: 'Malzeme Sekmesi', run: () => clickStage('materials') },
        { label: 'Kartela Aç', run: () => app.proUI?.openMaterialManager?.() },
        { label: 'Giydirme Paneli', run: () => app.toggleRightPanel?.('style', true) }
      ]
    },
    {
      id: 'pbr_textures',
      title: 'PBR Gerçekçi Doku (Ahşap / Mermer / Taş)',
      phrases: ['pbr doku', 'ahsap doku', 'mermer doku', 'gercekci yuzey'],
      kw: ['pbr', 'doku', 'ahsap', 'mese', 'ceviz', 'mermer', 'granit', 'tas', 'beton', 'texture'],
      answer: '"Malzeme → PBR Doku" butonuna tıkla. Işığı gerçekçi yansıtan ahşap, mermer, taş ve beton yüzey dokularını seçebilirsin.',
      actions: () => [{ label: 'PBR Doku Aç', run: () => { clickStage('materials'); clickSidebarBtn('PBR Doku'); } }]
    },
    {
      id: 'floor_tiles',
      title: 'Zemin Seramiği / Fayans & Kutu Hesabı',
      phrases: ['zemin karo', 'yer seramigi', 'fayans hesabi', 'kac kutu', 'derz hesabi', 'yer fayansi'],
      kw: ['zemin', 'yer', 'karo', 'fayans', 'faynas', 'seramik', 'derz', 'kutu', 'fire', 'parke', 'doseme', 'tile'],
      answer: '"Malzeme → Zemin Karo"ya tıkla. Oda seç, karo en/boy (mm), derz, fire (%) ve kutu adedini gir.\nProgram kaç m², kaç tam + kesim ve kaç kutu gerektiğini otomatik hesaplar.',
      actions: () => [{ label: 'Zemin Karo Aç', run: () => { clickStage('materials'); clickSidebarBtn('Zemin Karo'); } }]
    },
    {
      id: 'wall_tiles',
      title: 'Duvar Seramiği & Cephe PDF',
      phrases: ['duvar karo', 'duvar seramigi', 'tezgah arasi', 'cephe pdf', 'duvar fayansi'],
      kw: ['duvar', 'karo', 'fayans', 'seramik', 'tezgaharasi', 'cephe', 'elevation'],
      answer: '"Malzeme → Duvar Karo" (veya "Teknik teslim → Cephe PDF") butonuna tıkla. Duvar seramiklerini düzenleyip ölçekli cephe PDF\'i alabilirsin.',
      actions: () => [{ label: 'Duvar Karo Aç', run: () => { clickStage('materials'); clickSidebarBtn('Duvar Karo'); } }]
    },
    {
      id: 'hatch',
      title: 'Alan Tarama (Hatch)',
      phrases: ['alan tarama', 'tarama ciz'],
      kw: ['tarama', 'hatch', 'tarali', 'desen'],
      answer: '"Malzeme → Tarama" aracını seçip 2D planda taramak istediğin kapalı alana tıkla.',
      actions: (app) => [{ label: 'Tarama Aracı', run: () => { clickStage('materials'); app.setActiveTool?.('hatch'); } }]
    },
    {
      id: 'dimensions_unit',
      title: 'Ölçü Değiştirme & Birim (CM / MM / M)',
      phrases: ['olcu degistir', 'birim degistir', 'cm mm', 'dolap olcusu', 'boyut degistir', 'genislik degistir'],
      kw: ['olcu', 'olcmek', 'cm', 'mm', 'metre', 'santim', 'boyut', 'en', 'boy', 'yukseklik', 'derinlik', 'vcb', 'birim'],
      answer: '1. Hızlı çubuktaki "CM | MM | M" butonundan birimi seç.\n2. Bir dolap, duvar veya kapıya tıkla.\n3. Ortadaki "En × Boy × Yük." kutularına yeni ölçüyü yazıp Enter\'a bas.',
      actions: (app) => [{ label: 'Ölçü Çiz Aracı', run: () => app.setActiveTool?.('measure') }]
    },
    {
      id: 'views_camera',
      title: '2D / 3D Görünüm & Kamera Açıları',
      phrases: ['3d gorunum', '2d plan', 'goz hizasi', 'ekrana sigdir', 'ustten bak', 'karsidan bak', 'bolunmus ekran'],
      kw: ['kamera', 'aci', 'bakis', 'perspektif', 'goz', 'ustten', 'karsidan', 'cephe', 'sigdir', 'zoom', 'yakinlastir', 'uzaklastir', '2d', '3d', 'split', 'gorunum', 'izo'],
      answer: 'Sağ üst hızlı çubuktan "2D", "2D+3D", "3D" veya "Cephe"ye bas. "Sığdır" tüm çizimi ekrana ortalar.\nEk açılar (Perspektif, Göz Hizası, Üstten, Karşıdan) "Sunum" sekmesinde.',
      actions: (app) => [
        { label: '2D Plan', run: () => app.setViewMode?.('2d') },
        { label: '2D + 3D', run: () => app.setViewMode?.('split') },
        { label: 'Göz Hizası', run: () => { app.setViewMode?.('3d'); app.scene3d?.setCameraPreset?.('eye'); } },
        { label: 'Sığdır', run: () => app.canvas2d?.fitView?.() }
      ]
    },
    {
      id: 'inside_doors',
      title: 'Dolap Kapaklarını Açma / İç Görünüm',
      phrases: ['ic gorunum', 'kapak ac', 'kapaksiz goster', 'icine bak'],
      kw: ['kapaksiz', 'icini', 'acik', 'mentese', 'lopen'],
      answer: '"Sunum → İç Görünüm" butonuna basınca kapaklar gizlenir ve iç raflar görünür. Normal görünüm için "Katı"ya bas.',
      actions: (app) => [
        { label: 'İç Görünüm', run: () => { app.setViewMode?.('3d'); app.setRenderMode?.('inside'); } },
        { label: 'Normal (Katı)', run: () => app.setRenderMode?.('shaded') }
      ]
    },
    {
      id: 'section_3d',
      title: 'Canlı 3D Kesit & Kesit PDF',
      phrases: ['3d kesit', 'kesit pdf', 'dusey kesit', 'kesit al'],
      kw: ['kesit', 'dilim', 'section', 'dusey', 'kes'],
      answer: 'Canlı kesit için "Sunum → 3D Kesit"e bas. Kağıt çıktı için "Teknik teslim → Kesit PDF"e tıkla.',
      actions: () => [
        { label: '3D Kesit Aç / Kapat', run: () => { clickStage('presentation'); clickSidebarBtn('3D Kesit'); } },
        { label: 'Kesit PDF Aç', run: () => { clickStage('delivery'); clickSidebarBtn('Kesit PDF'); } }
      ]
    },
    {
      id: 'sun_lights',
      title: 'Güneş Saati, Gölge & Spot Işık',
      phrases: ['gunes saati', 'spot isik', 'isik ekle', 'golge ayari'],
      kw: ['gunes', 'golge', 'isik', 'spot', 'aydinlatma', 'lamba', 'saat', 'karanlik', 'aydinlik', 'parlak'],
      answer: '"Sunum" sekmesinde "Güneş Saati" sabah/öğle/akşam gölgesini değiştirir, "Spot Işık" tavana LED/spot ekler.',
      actions: () => [
        { label: 'Güneş Saatini Değiştir', run: () => { clickStage('presentation'); clickSidebarBtn('Güneş Saati'); } },
        { label: 'Spot Işık Seç', run: () => { clickStage('presentation'); clickSidebarBtn('Spot Işık'); } }
      ]
    },
    {
      id: 'render_cycles_gpu',
      title: 'Fotoğraf Kalitesinde Render (Cycles / GPU / PNG)',
      phrases: ['cycles render', 'gpu render', '3d goruntu', 'fotograf al', 'render al', 'png indir', 'resim indir'],
      kw: ['render', 'rnder', 'cycles', 'gpu', 'pathtrace', 'png', 'fotograf', 'gorsel', 'kaliteli', '4k', 'hd'],
      answer: '"Sunum" sekmesinde:\n• "Cycles Render": En gerçekçi stüdyo fotoğrafı (sunucu, oturum açık olmalı).\n• "GPU Render": Bilgisayarda hızlı fiziksel render.\n• "3D Görüntü": Anında Full HD / 4K PNG.',
      actions: () => [
        { label: 'Cycles Render', run: () => { clickStage('presentation'); clickSidebarBtn('Cycles Render'); } },
        { label: '3D Görüntü (PNG)', run: () => { clickStage('presentation'); clickSidebarBtn('3D Görüntü'); } }
      ]
    },
    {
      id: 'showroom_360',
      title: '360° Sanal Tur & QR Kod',
      phrases: ['360 tur', 'sanal tur', 'qr kod', 'telefondan gez'],
      kw: ['360', 'qr', 'sanal', 'tur', 'showroom', 'panorama', 'telefon', 'okut'],
      answer: '"Sunum → 360° Tur & QR" butonuna tıkla. Müşterin telefon kamerasıyla QR kodu okutup odayı 360° gezebilir.',
      actions: (app, store) => [{ label: '360° Tur & QR Aç', run: () => g.BudekaShowroom360?.openShowroom360Dialog?.(app, store) }]
    },
    {
      id: 'arch_sheet_pdf',
      title: 'Antetli Mimari Pafta & A3 Plan PDF',
      phrases: ['antetli pafta', 'a3 plan', 'plan pdf', 'pdf indir', 'yazdir'],
      kw: ['antetli', 'antet', 'pafta', 'a3', 'pdf', 'yazdir', 'baski', 'cikti', 'print', 'plan'],
      answer: '"Teknik teslim" sekmesinde:\n• "Antetli Pafta": Firma başlıklı A3 mimari pafta.\n• "A3 Plan PDF": Ölçekli kat planı PDF\'i.',
      actions: (app) => [
        { label: 'Antetli Pafta', run: () => app.proUI?.openArchitecturalSheetModal?.() },
        { label: 'A3 Plan PDF İndir', run: () => app.exportLayoutPDF?.() }
      ]
    },
    {
      id: 'mep_pdf',
      title: 'Usta İçin Ölçülü Tesisat PDF (MEP)',
      phrases: ['mep usta', 'usta pdf', 'tesisat pdf', 'olculu cephe', 'tesisatciya'],
      kw: ['usta', 'tesisatci', 'elektrikci', 'mep', 'kot', 'kotlu', 'su', 'priz', 'baca'],
      answer: '"Teknik teslim → MEP Usta PDF" butonuna tıkla. Su, gider, priz ve baca noktalarının kotlu duvar cephe PDF\'i İndirilenler\'e iner.',
      actions: () => [{ label: 'MEP Usta PDF İndir', run: () => { clickStage('delivery'); clickSidebarBtn('MEP Usta PDF'); } }]
    },
    {
      id: 'cam_cnc_barcode',
      title: 'adekoCAM, 4-Kenar Bandı, Barkod & CNC',
      phrases: ['4 kenar', 'barkod cnc', 'g code', 'kenar bandi', 'atolye cikti'],
      kw: ['cam', 'adekocam', 'cnc', 'barkod', 'etiket', 'bant', 'bantlama', 'kb', 'gcode', 'mpr', 'cix', 'delik', 'atolye', 'makine'],
      answer: '"Teknik teslim" sekmesinde:\n• "adekoCAM": Üretim stüdyosu.\n• "4-Kenar KB": Kenar bantlama hafızası.\n• "Barkod / CNC": Etiket, barkod ve G-Code / MPR / CIX.',
      actions: (app) => [
        { label: 'adekoCAM Aç', run: () => app.proUI?.openAdekoCamStudio?.('urun') },
        { label: '4-Kenar KB', run: () => app.proUI?.openAdekoCamStudio?.('parca') },
        { label: 'Barkod / CNC', run: () => app.proUI?.openAdekoCamStudio?.('kesim_etiket') }
      ]
    },
    {
      id: 'cutlist_plates',
      title: 'Kesim Listesi, Plaka Optimizasyonu & Excel CSV',
      phrases: ['kesim listesi', 'plaka opt', 'plaka optimizasyonu', 'kesim csv', 'excel kesim'],
      kw: ['kesim', 'plaka', 'optimizasyon', 'fire', 'tabaka', 'btool', 'csv', 'excel', 'liste', 'marangoz'],
      answer: '"Teknik teslim" sekmesinde:\n• "Kesim Listesi": Tüm parçaların boy × en × kalınlık tablosu.\n• "Plaka Opt.": En az fire ile kesim yerleşimi.\n• "Kesim CSV": Microsoft Excel\'de açılır.',
      actions: (app) => [
        { label: 'Kesim Listesi', run: () => app.openBTOOL?.('cutlist') },
        { label: 'Plaka Opt.', run: () => app.openBTOOL?.('plates') },
        { label: 'Kesim CSV İndir', run: () => app.exportCutlistCSV?.() }
      ]
    },
    {
      id: 'hardware_bom',
      title: 'Hırdavat Listesi (Menteşe / Ray / Kulp / Ayak)',
      phrases: ['hirdavat bom', 'hirdavat listesi', 'satin alma', 'kac mentese', 'kac kulp'],
      kw: ['hirdavat', 'bom', 'mentese', 'ray', 'kulp', 'ayak', 'vida', 'aksesuar', 'satin'],
      answer: '"Teknik teslim → Hırdavat BOM" butonuna tıkla. Alınacak menteşe, ray, ayak ve kulp adetlerini hazır çıkarır.',
      actions: (app) => [{ label: 'Hırdavat BOM Aç', run: () => app.proUI?.openHardwareBomModal?.() || app.openBTOOL?.('hardware') }]
    },
    {
      id: 'slope_panel',
      title: 'Eğimli Panel (Çatı Altı Dolap)',
      phrases: ['egimli panel', 'cati alti', 'egimli dolap'],
      kw: ['egimli', 'egim', 'cati', 'slope'],
      answer: 'Eğimli modüllerin parça geometrisini JSON olarak indirmek için "Teknik teslim → Eğimli Panel" butonuna tıkla.',
      actions: () => [{ label: 'Eğimli Panel Raporu', run: () => { clickStage('delivery'); clickSidebarBtn('Eğimli Panel'); } }]
    },
    {
      id: 'room_m2',
      title: 'Mahal Alanları (m²) Raporu',
      phrases: ['mahaller m2', 'kac metrekare', 'oda alani', 'm2 raporu'],
      kw: ['m2', 'metrekare', 'alan', 'mahal', 'rapor'],
      answer: '"Teknik teslim → Mahaller m²" butonuna basarak her odanın net metrekaresini görebilirsin.',
      actions: (app) => [{ label: 'Mahaller m² Raporu', run: () => app.showRoomReport?.() }]
    },
    {
      id: 'dxf_dwg',
      title: 'AutoCAD DXF / DWG İçe-Dışa Aktar',
      phrases: ['dxf indir', 'dxf ice aktar', 'dwg ac', 'autocad dosyasi'],
      kw: ['dxf', 'dwg', 'ifc', 'bim', 'aktar', 'import', 'export', 'dosya'],
      answer: '• Dışa aktarmak için: "Teknik teslim → AutoCAD DXF".\n• İçe aktarmak için: "Projeler → DWG / DXF içe aktar".',
      actions: (app) => [
        { label: 'AutoCAD DXF İndir', run: () => app.exportDXF?.() },
        { label: 'DWG / DXF İçe Aktar', run: () => document.querySelector('#import-dxf-input')?.click() }
      ]
    },
    {
      id: 'whatsapp',
      title: 'WhatsApp ile Gönderme',
      phrases: ['whatsapp gonder', 'wp gonder', 'musteriye gonder', 'ustaya gonder'],
      kw: ['whatsapp', 'wp', 'watsap', 'whatsap', 'gonder', 'paylas', 'yolla', 'mesaj'],
      answer: 'Sağ üstteki yeşil "WhatsApp" butonuna (veya "Teknik teslim → WhatsApp Gönder") tıkla. Hazır şablonu seç ve gönder.',
      actions: (app, store) => [{ label: 'WhatsApp Aç', run: () => g.BudekaWhatsApp?.openDialog?.(app, store) }]
    },
    {
      id: 'work_commercial',
      title: 'Müşteri, Teklif, Fiyat, KDV & Tahsilat',
      phrases: ['teklif hazirla', 'fiyat ver', 'tahsilat gir', 'odeme kaydet', 'musteri ekle', 'kalan bakiye'],
      kw: ['teklif', 'teklf', 'tklf', 'fiyat', 'maliyet', 'satis', 'para', 'odeme', 'tahsilat', 'kapora', 'bakiye', 'kdv', 'musteri', 'tl', 'hesap', 'kar', 'fark'],
      answer: '"İş takibi → Müşteri / teklif / tahsilat" butonuna bas:\n1. Müşteri adı ve KDV oranını gir.\n2. "Yeni teklif oluştur"a bas.\n3. Onay gelince "Tahsilatı kaydet" ile ödenen/kalan bakiyeyi takip et.',
      actions: () => [
        { label: 'Müşteri / Teklif / Tahsilat', run: () => { clickStage('work'); clickSidebarBtn('Müşteri'); } },
        { label: 'Teknik Teklif (BTOOL)', run: () => g.BUDEKAAppInstance?.openBTOOL?.('quote') }
      ]
    },
    {
      id: 'turnkey_ops',
      title: 'Anahtar Teslim, Sözleşme, Garanti & Şantiye',
      phrases: ['anahtar teslim', 'sozlesme no', 'garanti bitisi', 'santiye yonetimi'],
      kw: ['anahtar', 'teslim', 'sozlesme', 'garanti', 'santiye', 'hakedis', 'operasyon'],
      answer: '"İş takibi → Anahtar teslim yönetimi" butonuna tıkla. Sözleşme no, ödeme planı ve garanti bitiş tarihini buradan yönetirsin.',
      actions: () => [{ label: 'Anahtar Teslim Yönetimi', run: () => { clickStage('work'); clickSidebarBtn('Anahtar teslim'); } }]
    },
    {
      id: 'takeoff_workitems',
      title: 'İş Kalemleri, Metraj Bağlama & Excel CSV',
      phrases: ['metraj bagla', 'is kalemi', 'standart tadilat', 'excel indir'],
      kw: ['kalem', 'metraj', 'termin', 'sorumlu', 'durum', 'excel', 'csv', 'plan'],
      answer: '"İş takibi" sekmesinde "Tasarım metrajı bağla", "Standart tadilat kalemleri", "Yeni iş kalemi" ve "Excel uyumlu CSV indir" yer alır.',
      actions: () => [{ label: 'İş Takibi Sekmesi', run: () => clickStage('work') }]
    },
    {
      id: 'save_load_archive',
      title: 'Kaydetme, Dosya Açma & Merkezi Arşiv',
      phrases: ['nasil kaydedilir', 'proje kaydet', 'proje ac', 'merkezi arsiv', 'yedek al', 'dosya kayboldu'],
      kw: ['kaydet', 'kayit', 'kydt', 'save', 'yedek', 'arsiv', 'merkezi', 'sunucu', 'ekip', 'yukle', 'indir', 'json', 'bdk', 'ortak'],
      answer: '• Bilgisayara kaydet: Ctrl + S (.bdk.json dosyası İndirilenler\'e iner).\n• Geri aç: Ctrl + O.\n• Ekiple ortak: "Projeler → Merkezi proje arşivi".\n• Yedek: "Projeler → Arşive anlık yedek".',
      actions: (app) => [
        { label: 'Kaydet (Ctrl+S)', run: () => app.saveProjectJSON?.() },
        { label: 'Merkezi Arşiv', run: () => app.teamUI?.open?.() },
        { label: 'Dosya Aç (Ctrl+O)', run: () => document.querySelector('#open-project-input')?.click() }
      ]
    },
    {
      id: 'undo_redo_delete',
      title: 'Geri Al, Yinele, Sil, Kopyala, Döndür',
      phrases: ['geri al', 'yanlis yaptim', 'nasil silinir', 'nasil dondurulur', 'geri don', 'modulu cogalt'],
      kw: ['geri', 'undo', 'redo', 'yinele', 'sil', 'slin', 'delete', 'del', 'kaldir', 'yanlis', 'bozuldu', 'kopyala', 'cogalt', 'dondur', 'cevir', 'rotate'],
      answer: '• Yanlış yaptın: Ctrl + Z (Geri Al), ileri almak için Ctrl + Y (Yinele).\n• Sil: Öğeyi seç ve Delete (Del) tuşuna bas.\n• Döndür: Öğeyi seç ve R tuşuna bas.\n• Kaybolursan: Sarı "← Geri" butonuna bas.',
      actions: (app, store) => [
        { label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() },
        { label: 'Seçiliyi Sil (Del)', run: () => app.deleteSelectedOrMulti?.() },
        { label: '90° Döndür (R)', run: () => store?.rotateSelected?.(90) }
      ]
    },
    {
      id: 'shortcuts_fullscreen',
      title: 'Kısayollar, Tam Ekran & Gelişmiş Araçlar',
      phrases: ['tam ekran', 'kisayol tuslari', 'gelismis araclar', 'zeka kapat', 'ekran buyut'],
      kw: ['kisayol', 'tus', 'tam', 'ekran', 'f11', 'esc', 'f8', 'f3', 'f9', 'gelismis', 'buyut'],
      answer: '• Tam ekran: F11 veya sağ üstteki "Tam ekran" butonu (çıkmak için Esc).\n• Windows tuşları: Ctrl+S Kaydet · Ctrl+Z Geri Al · Ctrl+Y Yinele · V Seç · W Duvar · M Ölç · R Döndür · Del Sil · Esc Seç.',
      actions: () => [{ label: 'Kısayol Tablosu', run: () => clickByText('.win-title-right button', 'Kısayollar') }]
    }
  ];

  /* ---------- 8. SCORING ENGINE ---------- */
  function searchKB(query) {
    const qNorm = norm(query);
    if (!qNorm) return [];
    const rawTokens = tokenize(query);
    const tokens = rawTokens.filter(t => !STOP.has(t));
    const useTokens = tokens.length ? tokens : rawTokens;

    const scored = [];
    for (const item of KB) {
      let score = 0;

      for (const ph of (item.phrases || [])) {
        const pn = norm(ph);
        if (!pn) continue;
        if (qNorm.includes(pn)) {
          score += 2.6;
        } else {
          const pToks = pn.split(' ');
          let hits = 0;
          for (const pt of pToks) {
            let best = 0;
            for (const qt of rawTokens) best = Math.max(best, tokenScore(qt, pt));
            if (best >= 0.72) hits += best;
          }
          if (hits >= pToks.length * 0.78) {
            score += 1.45 * (hits / pToks.length);
          }
        }
      }

      let kwHits = 0;
      for (const qt of useTokens) {
        let best = 0;
        for (const kw of (item.kw || [])) {
          const kn = norm(kw);
          const s = item.id === 'greeting' ? (qt === kn ? 1.0 : 0) : tokenScore(qt, kn);
          if (s > best) best = s;
        }
        if (best >= 0.62) {
          score += best;
          kwHits++;
        }
      }

      const tToks = tokenize(item.title).filter(t => !STOP.has(t));
      for (const qt of useTokens) {
        let best = 0;
        for (const tt of tToks) best = Math.max(best, tokenScore(qt, tt));
        if (best >= 0.74) score += best * 0.45;
      }

      if (useTokens.length >= 2 && kwHits >= 2) score += 0.35;

      if (score >= 0.62) scored.push({ item, score });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored;
  }

  /* ---------- 9. ENTERPRISE UI ---------- */
  function injectStyles() {
    if (document.getElementById('bdk-help-styles')) return;
    const css = `
      .bdk-help-fab {
        position: fixed; right: 16px; bottom: 42px; z-index: 950;
        display: inline-flex; align-items: center; gap: 7px;
        padding: 9px 15px; border: 1px solid #0F766E; border-radius: 999px;
        background: #0D1F1A; color: #FFFFFF; font: 600 13px/1 'Inter', system-ui, sans-serif;
        box-shadow: 0 8px 24px rgba(13, 31, 26, 0.28); cursor: pointer;
        transition: transform 0.16s ease, background 0.16s ease;
      }
      .bdk-help-fab:hover { background: #0F766E; transform: translateY(-2px); }
      .bdk-help-fab-dot {
        width: 8px; height: 8px; border-radius: 50%; background: #34D399;
        box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.25);
      }
      .bdk-help-panel {
        position: fixed; right: 16px; bottom: 88px; z-index: 960;
        width: 390px; max-width: calc(100vw - 24px);
        height: 550px; max-height: calc(100vh - 130px);
        display: flex; flex-direction: column; background: #FFFFFF;
        border: 1px solid #CBD5E1; border-radius: 14px;
        box-shadow: 0 22px 54px rgba(15, 23, 42, 0.24); overflow: hidden;
        font-family: 'Inter', system-ui, sans-serif;
      }
      .bdk-help-panel.hidden { display: none; }
      .bdk-help-head {
        display: flex; align-items: center; justify-content: space-between;
        padding: 11px 13px; background: #0D1F1A; color: #FFFFFF;
      }
      .bdk-help-head-title { display: flex; flex-direction: column; gap: 2px; }
      .bdk-help-head-title strong { font-size: 13.5px; font-weight: 700; }
      .bdk-help-head-title span { font-size: 11px; color: #99F6E4; }
      .bdk-help-hbtns { display: flex; gap: 5px; align-items: center; }
      .bdk-help-hbtn {
        min-width: 28px; height: 28px; padding: 0 6px;
        border: 1px solid rgba(255,255,255,0.22); border-radius: 7px;
        background: transparent; color: #FFFFFF; font-size: 12px; cursor: pointer;
      }
      .bdk-help-hbtn:hover { background: rgba(255,255,255,0.16); }
      .bdk-help-menu {
        display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 12px;
        background: #F1F5F9; border-bottom: 1px solid #CBD5E1;
      }
      .bdk-help-menu.hidden { display: none; }
      .bdk-help-msgs {
        flex: 1; overflow-y: auto; padding: 12px; background: #F8FAFC;
        display: flex; flex-direction: column; gap: 10px;
      }
      .bdk-msg {
        max-width: 92%; padding: 9px 11px; border-radius: 11px;
        font-size: 12.5px; line-height: 1.48; white-space: pre-line; word-break: break-word;
      }
      .bdk-msg.user {
        align-self: flex-end; background: #0F766E; color: #FFFFFF; border-bottom-right-radius: 3px;
      }
      .bdk-msg.bot {
        align-self: flex-start; background: #FFFFFF; color: #0F172A;
        border: 1px solid #E2E8F0; border-bottom-left-radius: 3px;
        box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
      }
      .bdk-msg-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
      .bdk-msg-title { font-size: 12.5px; font-weight: 700; color: #0D1F1A; }
      .bdk-badge {
        flex: 0 0 auto; padding: 2px 6px; border-radius: 999px;
        background: #ECFDF5; color: #065F46; border: 1px solid #A7F3D0;
        font-size: 10px; font-weight: 600;
      }
      .bdk-msg-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
      .bdk-act-btn {
        padding: 5px 9px; border: 1px solid #0F766E; border-radius: 7px;
        background: #ECFDF5; color: #065F46; font: 600 11.5px/1.2 'Inter', system-ui, sans-serif;
        cursor: pointer;
      }
      .bdk-act-btn:hover { background: #0F766E; color: #FFFFFF; }
      .bdk-msg-foot {
        display: flex; align-items: center; justify-content: flex-end; gap: 6px;
        margin-top: 6px; padding-top: 5px; border-top: 1px solid #F1F5F9;
        opacity: 0.35; transition: opacity 0.15s ease;
      }
      .bdk-msg.bot:hover .bdk-msg-foot, .bdk-msg.bot:focus-within .bdk-msg-foot { opacity: 1; }
      body:not(.studio-advanced) .bdk-dev-only { display: none !important; }
      .bdk-mini-btn {
        padding: 2px 6px; border: 1px solid #E2E8F0; border-radius: 5px;
        background: #FFFFFF; color: #475569; font-size: 10.5px; cursor: pointer;
      }
      .bdk-mini-btn:hover { border-color: #0F766E; color: #065F46; }
      .bdk-mini-btn.active { background: #ECFDF5; border-color: #0F766E; color: #065F46; }
      .bdk-help-chips {
        display: flex; gap: 6px; padding: 8px 10px 6px; overflow-x: auto;
        background: #FFFFFF; border-top: 1px solid #E2E8F0; scrollbar-width: none;
      }
      .bdk-help-chips::-webkit-scrollbar { display: none; }
      .bdk-chip {
        flex: 0 0 auto; padding: 4px 9px; border: 1px solid #CBD5E1; border-radius: 999px;
        background: #F8FAFC; color: #1E293B; font: 500 11.5px/1.2 'Inter', system-ui, sans-serif;
        cursor: pointer; white-space: nowrap;
      }
      .bdk-chip:hover { border-color: #0F766E; background: #ECFDF5; color: #065F46; }
      .bdk-help-form { display: flex; gap: 6px; padding: 8px 10px 10px; background: #FFFFFF; }
      .bdk-help-input {
        flex: 1; padding: 8px 11px; border: 1px solid #CBD5E1; border-radius: 8px;
        font: 400 12.5px/1.3 'Inter', system-ui, sans-serif; color: #0F172A; outline: none;
      }
      .bdk-help-input:focus { border-color: #0F766E; box-shadow: 0 0 0 2px rgba(15, 118, 110, 0.16); }
      .bdk-help-send {
        padding: 0 14px; border: none; border-radius: 8px; background: #0F766E;
        color: #FFFFFF; font: 600 12.5px/1 'Inter', system-ui, sans-serif; cursor: pointer;
      }
      .bdk-help-send:hover { background: #0D1F1A; }
      .bdk-help-mic {
        width: 34px; border: 1px solid #CBD5E1; border-radius: 8px;
        background: #F8FAFC; color: #0F172A; font-size: 14px; cursor: pointer;
      }
      .bdk-help-mic:hover { border-color: #0F766E; background: #ECFDF5; }
      .bdk-help-mic.listening {
        border-color: #DC2626; background: #FEE2E2; color: #B91C1C;
        animation: bdkPulse 1s infinite;
      }
      @keyframes bdkPulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.06)} }
      .bdk-help-attach {
        width: 34px; border: 1px solid #CBD5E1; border-radius: 8px;
        background: #F8FAFC; color: #0F172A; font-size: 14px; cursor: pointer;
      }
      .bdk-help-attach:hover { border-color: #0F766E; background: #ECFDF5; }
      .bdk-attach-bar {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        padding: 5px 10px; background: #ECFDF5; border-top: 1px solid #A7F3D0;
        font-size: 11.5px; color: #065F46; font-weight: 600;
      }
      .bdk-attach-bar.hidden { display: none; }
      .bdk-plan-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; margin-top: 7px; }
      .bdk-plan-grid label { display: flex; flex-direction: column; gap: 2px; font-size: 10.5px; color: #475569; font-weight: 600; }
      .bdk-plan-grid input, .bdk-plan-type {
        width: 100%; box-sizing: border-box; padding: 4px 6px;
        border: 1px solid #CBD5E1; border-radius: 6px; font-size: 12px; color: #0F172A;
      }
      .bdk-plan-type { margin-top: 6px; }
    `;
    const style = document.createElement('style');
    style.id = 'bdk-help-styles';
    style.textContent = css;
    document.head.appendChild(style);
  }

  function mount() {
    const app = g.BUDEKAAppInstance;
    if (!app || document.getElementById('bdk-help-fab')) return;
    const store = app.store;
    injectStyles();

    const fab = document.createElement('button');
    fab.id = 'bdk-help-fab';
    fab.className = 'bdk-help-fab';
    fab.type = 'button';
    fab.setAttribute('aria-label', 'BUDEKA Yardım Sohbeti');
    fab.innerHTML = '<span class="bdk-help-fab-dot" aria-hidden="true"></span><span>Yardım Chat</span>';

    const panel = document.createElement('section');
    panel.id = 'bdk-help-panel';
    panel.className = 'bdk-help-panel hidden';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'BUDEKA Kurumsal Yardım ve Öneri Asistanı');

    const head = document.createElement('div');
    head.className = 'bdk-help-head';
    head.innerHTML = '<div class="bdk-help-head-title"><strong>BUDEKA Yardım Asistanı</strong><span>Çevrimdışı · Türkçe Akıllı Arama</span></div>';

    const hbtns = document.createElement('div');
    hbtns.className = 'bdk-help-hbtns';
    const menuBtn = document.createElement('button');
    menuBtn.className = 'bdk-help-hbtn'; menuBtn.type = 'button'; menuBtn.textContent = '⋯'; menuBtn.title = 'Sohbet ayarları & analiz';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'bdk-help-hbtn'; closeBtn.type = 'button'; closeBtn.textContent = '×'; closeBtn.setAttribute('aria-label', 'Kapat');
    hbtns.append(menuBtn, closeBtn);
    head.appendChild(hbtns);

    const menu = document.createElement('div');
    menu.className = 'bdk-help-menu hidden';
    const clearBtn = document.createElement('button');
    clearBtn.className = 'bdk-mini-btn'; clearBtn.type = 'button'; clearBtn.textContent = 'Sohbeti Temizle';
    const exportBtn = document.createElement('button');
    exportBtn.className = 'bdk-mini-btn bdk-dev-only'; exportBtn.type = 'button'; exportBtn.textContent = 'Eksik Soru Raporu (JSON)';
    const resetGapBtn = document.createElement('button');
    resetGapBtn.className = 'bdk-mini-btn bdk-dev-only'; resetGapBtn.type = 'button'; resetGapBtn.textContent = 'Analizi Sıfırla';
    menu.append(clearBtn, exportBtn, resetGapBtn);

    const msgs = document.createElement('div');
    msgs.className = 'bdk-help-msgs';
    msgs.setAttribute('aria-live', 'polite');

    const chips = document.createElement('div');
    chips.className = 'bdk-help-chips';
    ['Ne yapmalıyım?', 'Çocuk odası yap', 'Kapakları aç', 'Eksik var mı?', 'Kaydet'].forEach(q => {
      const c = document.createElement('button');
      c.type = 'button'; c.className = 'bdk-chip'; c.textContent = q;
      c.addEventListener('click', () => ask(q));
      chips.appendChild(c);
    });

    const form = document.createElement('form');
    form.className = 'bdk-help-form';
    const attachBar = document.createElement('div');
    attachBar.className = 'bdk-attach-bar hidden';
    const attachLabel = document.createElement('span');
    const attachClear = document.createElement('button');
    attachClear.type = 'button'; attachClear.className = 'bdk-mini-btn'; attachClear.textContent = '×';
    attachBar.append(attachLabel, attachClear);

    const fileInput = document.createElement('input');
    fileInput.id = 'bdk-help-file'; fileInput.type = 'file'; fileInput.hidden = true;
    fileInput.accept = 'image/png,image/jpeg,image/webp,application/pdf,.png,.jpg,.jpeg,.pdf';

    const attachBtn = document.createElement('button');
    attachBtn.id = 'bdk-help-attach'; attachBtn.className = 'bdk-help-attach'; attachBtn.type = 'button';
    attachBtn.title = 'Kroki yükle (PNG, JPG, PDF)'; attachBtn.setAttribute('aria-label', 'Kroki yükle');
    attachBtn.textContent = '📎';

    const input = document.createElement('input');
    input.className = 'bdk-help-input'; input.type = 'text';
    input.placeholder = 'Konuş, yaz veya 📎 kroki (PNG/JPG/PDF) ekle...'; input.autocomplete = 'off';
    const micBtn = document.createElement('button');
    micBtn.id = 'bdk-help-mic'; micBtn.className = 'bdk-help-mic'; micBtn.type = 'button';
    micBtn.title = 'Sesli komut (Türkçe)'; micBtn.setAttribute('aria-label', 'Sesli komut');
    micBtn.textContent = '🎤';
    const send = document.createElement('button');
    send.className = 'bdk-help-send'; send.type = 'submit'; send.textContent = 'Sor';
    form.append(fileInput, attachBtn, input, micBtn, send);

    let pendingAttachment = null;
    function clearAttachment() {
      pendingAttachment = null;
      fileInput.value = '';
      attachBar.classList.add('hidden');
    }
    attachBtn.addEventListener('click', () => fileInput.click());
    attachClear.addEventListener('click', clearAttachment);
    fileInput.addEventListener('change', () => {
      const f = fileInput.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = () => {
        pendingAttachment = { name: f.name, type: f.type || '', dataUrl: String(reader.result || '') };
        attachLabel.textContent = `📎 ${f.name} — not yazıp "Sor"a bas`;
        attachBar.classList.remove('hidden');
        input.focus();
      };
      reader.readAsDataURL(f);
    });

    const SpeechRec = g.SpeechRecognition || g.webkitSpeechRecognition;
    let activeRec = null;
    micBtn.addEventListener('click', () => {
      if (!SpeechRec) {
        addBotMessage({ badge: 'Bilgi', title: 'Sesli komut desteklenmiyor', text: 'Microsoft Edge veya Google Chrome güncel sürümünde mikrofonla konuşabilirsin.' });
        return;
      }
      if (activeRec) { try { activeRec.stop(); } catch (_) {} return; }
      const rec = new SpeechRec();
      rec.lang = 'tr-TR';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      activeRec = rec;
      micBtn.classList.add('listening');
      rec.onresult = ev => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript) { input.value = ''; ask(transcript); }
      };
      rec.onerror = () => app.toast?.('Mikrofon erişilemedi veya ses algılanamadı');
      rec.onend = () => { activeRec = null; micBtn.classList.remove('listening'); };
      try { rec.start(); } catch (_) { activeRec = null; micBtn.classList.remove('listening'); }
    });

    panel.append(head, menu, msgs, chips, attachBar, form);
    document.body.append(fab, panel);

    let wizard = null;
    let history = [];
    try { history = JSON.parse(sessionStorage.getItem(STORAGE_HISTORY) || '[]'); } catch (_) {}
    function persistHistory(entry) {
      history.push(entry);
      if (history.length > 30) history = history.slice(-30);
      try { sessionStorage.setItem(STORAGE_HISTORY, JSON.stringify(history)); } catch (_) {}
    }

    function addUserMessage(text, skipSave) {
      const box = document.createElement('div');
      box.className = 'bdk-msg user';
      box.textContent = text;
      msgs.appendChild(box);
      msgs.scrollTop = msgs.scrollHeight;
      if (!skipSave) persistHistory({ role: 'user', text });
    }

    function addBotMessage(opts, skipSave) {
      const { title, text, badge, actions, related, query, intentId } = opts;
      const box = document.createElement('div');
      box.className = 'bdk-msg bot';

      if (title || badge) {
        const top = document.createElement('div');
        top.className = 'bdk-msg-top';
        const t = document.createElement('strong');
        t.className = 'bdk-msg-title';
        t.textContent = title || '';
        top.appendChild(t);
        if (badge) {
          const b = document.createElement('span');
          b.className = 'bdk-badge';
          b.textContent = badge;
          top.appendChild(b);
        }
        box.appendChild(top);
      }

      const body = document.createElement('div');
      body.textContent = text;
      box.appendChild(body);

      if (actions && actions.length) {
        const wrap = document.createElement('div');
        wrap.className = 'bdk-msg-actions';
        actions.forEach(a => {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'bdk-act-btn';
          b.textContent = '→ ' + a.label;
          b.addEventListener('click', () => {
            try { a.run(app, store, api); } catch (e) { app.toast?.(e.message); }
          });
          wrap.appendChild(b);
        });
        box.appendChild(wrap);
      }

      if (related && related.length) {
        const rel = document.createElement('div');
        rel.className = 'bdk-msg-actions';
        related.forEach(r => {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'bdk-chip'; b.textContent = r.title;
          b.addEventListener('click', () => ask(r.title));
          rel.appendChild(b);
        });
        box.appendChild(rel);
      }

      if (query) {
        const foot = document.createElement('div');
        foot.className = 'bdk-msg-foot';
        const copy = document.createElement('button');
        copy.type = 'button'; copy.className = 'bdk-mini-btn'; copy.textContent = 'Kopyala';
        copy.addEventListener('click', () => {
          navigator.clipboard?.writeText((title ? title + '\n' : '') + text).then(() => { copy.textContent = 'Kopyalandı'; setTimeout(() => { copy.textContent = 'Kopyala'; }, 1200); }).catch(() => {});
        });
        const up = document.createElement('button');
        up.type = 'button'; up.className = 'bdk-mini-btn'; up.textContent = '👍'; up.title = 'İşime yaradı';
        const down = document.createElement('button');
        down.type = 'button'; down.className = 'bdk-mini-btn'; down.textContent = '👎'; down.title = 'Eksik / yanlış';
        up.addEventListener('click', () => { up.classList.add('active'); down.classList.remove('active'); logFeedback(query, intentId, 'up'); });
        down.addEventListener('click', () => { down.classList.add('active'); up.classList.remove('active'); logFeedback(query, intentId, 'down'); });
        foot.append(copy, up, down);
        box.appendChild(foot);
      }

      msgs.appendChild(box);
      msgs.scrollTop = msgs.scrollHeight;
      if (!skipSave) persistHistory({ role: 'bot', title, text, badge });
    }

    function ask(rawText) {
      const q = String(rawText || '').trim();
      if (!q) return;
      addUserMessage(q);

      // -1) Active interactive room design wizard
      if (wizard) {
        const n = norm(q);
        if (/^(iptal|vazgec|cikis|dur|kapat)$/.test(n)) {
          wizard = null;
          addBotMessage({ badge: 'İptal', title: 'Oda sihirbazı kapatıldı', text: 'Başka bir şey sormak veya yeni oda başlatmak istersen yazabilirsin.' });
          return;
        }
        if (wizard.step === 'size') {
          const sm = n.match(/(\d{2,3}(?:[.,]\d+)?)\s*[x*]\s*(\d{2,3}(?:[.,]\d+)?)/);
          if (sm) {
            const w = parseFloat(sm[1].replace(',', '.'));
            const d = parseFloat(sm[2].replace(',', '.'));
            wizard.size = [w < 20 ? Math.round(w * 100) : Math.round(w), d < 20 ? Math.round(d * 100) : Math.round(d)];
            wizard.step = 'theme';
            addBotMessage({
              badge: 'Adım 2 / 3',
              title: `Ölçü alındı: ${wizard.size[0]} × ${wizard.size[1]} cm`,
              text: 'Hangi renk temasını istersin? (Aşağıdan seçebilir veya kendi rengini yazabilirsin)',
              actions: WIZARD_THEMES.map(t => ({ label: t.label, run: () => ask(t.label) }))
            });
            return;
          }
          addBotMessage({
            badge: 'Adım 1 / 3',
            title: 'Oda ölçüsünü 360x300 gibi yaz',
            text: 'Örnek hazır ölçüler:',
            actions: ['360x300', '400x320', '300x260', '450x350'].map(sz => ({ label: sz + ' cm', run: () => ask(sz) }))
          });
          return;
        }
        if (wizard.step === 'theme') {
          const col = extractColor(q);
          const preset = WIZARD_THEMES.find(t => norm(t.label).includes(n) || n.includes(t.key));
          wizard.theme = preset || (col ? { key: 'custom', label: col.label, wall: '#F8F6F2', door: col.hex, body: '#F4F4F0', rug: '#E5DDD0' } : WIZARD_THEMES[1]);
          wizard.step = 'layout';
          addBotMessage({
            badge: 'Adım 3 / 3',
            title: `Renk seçildi: ${wizard.theme.label}`,
            text: `${wizard.label} için hangi ana yerleşimi istersin?`,
            actions: wizard.bedChoices.map(ch => ({ label: ch, run: () => ask(ch) }))
          });
          return;
        }
        if (wizard.step === 'layout') {
          wizard.layout = q;
          wizard.step = 'confirm';
          addBotMessage({
            badge: 'Onay',
            title: `${wizard.label} Tasarım Özeti`,
            text: `• Ölçü: ${wizard.size[0]} × ${wizard.size[1]} cm\n• Renk: ${wizard.theme.label}\n• Yerleşim: ${wizard.layout}\n\nHer şey hazırsa "TAMAM, Tasarla!" butonuna bas veya "tamam" yaz.`,
            actions: [
              { label: 'TAMAM, Tasarla!', run: () => ask('tamam') },
              { label: 'İptal', run: () => ask('iptal') }
            ]
          });
          return;
        }
        if (wizard.step === 'confirm') {
          if (/^(tamam|evet|ok|olur|olustur|tasarla|yap|basla|onay)/.test(n)) {
            const done = executeRoomWizard(wizard, app, store);
            wizard = null;
            if (done.ok) {
              addBotMessage({
                badge: 'Tasarlandı ✓',
                title: `${done.name} hazır!`,
                text: `${done.count} adet mobilya/modül seçtiğin renklerle yerleştirildi ve 2D+3D görünüm açıldı.\nİstersen devamında "duvarı krem yap", "EV80 koy" veya "3d aç" yazabilirsin.`,
                actions: [
                  { label: '3D Sahneye Geç', run: () => app.setViewMode?.('3d') },
                  { label: 'Göz Hizası', run: () => { app.setViewMode?.('3d'); app.scene3d?.setCameraPreset?.('eye'); } },
                  { label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }
                ]
              });
            } else {
              addBotMessage({ badge: 'Hata', title: 'Oda oluşturulamadı', text: done.msg });
            }
            return;
          }
        }
      }

      // 0A) Start guided room wizard if user asks "bana çocuk odası / vovuk odası / yatak odası / salon yap"
      const wizStart = detectRoomWizardType(q);
      if (wizStart) {
        wizard = { ...wizStart, step: 'size', size: null, theme: null, layout: null };
        addBotMessage({
          badge: 'Adım 1 / 3',
          title: `${wizStart.label} tasarlayalım!`,
          text: 'Önce odanın ölçüsü nedir? (Örn: 360x300 yaz veya aşağıdan seç — iptal için "iptal" yaz)',
          actions: [
            { label: `${wizStart.defaultSize[0]}×${wizStart.defaultSize[1]} cm`, run: () => ask(`${wizStart.defaultSize[0]}x${wizStart.defaultSize[1]}`) },
            { label: '300×260 cm', run: () => ask('300x260') },
            { label: '420×340 cm', run: () => ask('420x340') },
            { label: '480×380 cm', run: () => ask('480x380') }
          ]
        });
        return;
      }

      // 0B) Direct imperative command execution (with question & safety guards)
      const cmdRes = tryDirectCommand(q, app, store);
      if (cmdRes) {
        addBotMessage({ ...cmdRes, text: cmdRes.answer, query: q });
        return;
      }

      // 1) Direct catalog module code match (e.g. "EV80 koy", "A60 nerede")
      const catHits = searchCatalog(q);
      if (catHits.length) {
        const wantsPlace = !isQuestionText(q) && /\b(koy|ekle|yerlestir|at|getir|kur)\b/.test(norm(q));
        if (wantsPlace && catHits.length === 1) {
          const m = catHits[0];
          clickStage('furniture');
          const placed = store.addModuleFromCatalog?.(m.id);
          addBotMessage({
            badge: placed ? 'Yapıldı ✓' : 'Katalog',
            title: placed ? `${m.code} sahneye yerleştirildi` : `${m.code} bulundu`,
            text: `${m.code} — ${m.name} (${m.w / 10}×${m.d / 10}×${m.h / 10} cm)`,
            query: q,
            intentId: 'catalog_place:' + m.code,
            actions: placed
              ? [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }, { label: '90° Döndür (R)', run: () => store?.rotateSelected?.(90) }]
              : [{ label: `${m.code} Yerleştir`, run: () => { clickStage('furniture'); store.addModuleFromCatalog?.(m.id); } }]
          });
          return;
        }
        const list = catHits.map(m => `• ${m.code} — ${m.name} (${m.w / 10}×${m.d / 10}×${m.h / 10} cm)`).join('\n');
        addBotMessage({
          badge: 'Katalog',
          title: `${catHits.length} modül bulundu`,
          text: list,
          query: q,
          intentId: 'catalog:' + catHits[0].code,
          actions: catHits.slice(0, 3).map(m => ({
            label: `${m.code} Yerleştir`,
            run: () => {
              clickStage('furniture');
              const placed = store.addModuleFromCatalog?.(m.id);
              app.toast?.(placed ? `${m.name} yerleştirildi` : 'Sahneye sürükleyerek yerleştirin');
            }
          }))
        });
        return;
      }

      // 2) Intent KB matching
      const hits = searchKB(q);
      if (!hits.length) {
        logGap(q, 'no_match');
        const live = buildLiveAdvice(store, app);
        addBotMessage({
          badge: 'Öneri',
          title: 'Tam eşleşme bulamadım, bunu kontrol edelim:',
          text: 'Soruyu daha sade yazabilirsin (ör: "oda", "kapak", "renk", "kesim", "pdf", "fiyat", "EV80").\n\n' + live.answer,
          actions: live.actions,
          query: q,
          intentId: 'fallback'
        });
        return;
      }

      const top = hits[0].item;
      const score = hits[0].score;
      const badge = score >= 1.5 ? 'Tam Eşleşme' : 'Yakın Eşleşme';
      const related = hits.slice(1, 3).filter(h => h.score >= 0.72).map(h => h.item);

      if (top.dynamic === 'health') {
        const hc = buildHealthCheck(store, app);
        addBotMessage({ ...hc, text: hc.answer, related, query: q, intentId: top.id });
        return;
      }
      if (top.dynamic === 'advice') {
        const live = buildLiveAdvice(store, app);
        addBotMessage({ ...live, text: live.answer, related, query: q, intentId: top.id });
        return;
      }

      const acts = typeof top.actions === 'function' ? top.actions(app, store, api) : [];
      addBotMessage({ title: top.title, text: top.answer, badge, actions: acts, related, query: q, intentId: top.id });
    }

    const api = {
      open: () => { panel.classList.remove('hidden'); input.focus(); },
      close: () => panel.classList.add('hidden'),
      ask,
      search: searchKB,
      searchCatalog,
      getGaps: () => readJson(STORAGE_GAPS, []),
      getFeedback: () => readJson(STORAGE_FEEDBACK, []),
      kbCount: KB.length
    };
    g.BudekaHelpChat = api;

    // Restore session history or show welcome
    if (history.length) {
      history.forEach(h => h.role === 'user' ? addUserMessage(h.text, true) : addBotMessage(h, true));
    } else {
      addBotMessage({
        badge: 'Hazır',
        title: 'Hoş geldin! 👋',
        text: 'Eksik harf, ekli Türkçe veya yazım hatasıyla yazabilirsin.\nÖrnek: "EV80 koy", "dloap rengi", "eksik var mı?", "ustaya pdf".',
        actions: [
          { label: 'Projemi Kontrol Et', run: () => ask('eksik var mı?') },
          { label: 'Sıradaki Adım', run: () => ask('ne yapmalıyım') }
        ]
      }, true);
    }

    fab.addEventListener('click', () => panel.classList.contains('hidden') ? api.open() : api.close());
    closeBtn.addEventListener('click', () => api.close());
    menuBtn.addEventListener('click', () => menu.classList.toggle('hidden'));
    clearBtn.addEventListener('click', () => {
      history = [];
      try { sessionStorage.removeItem(STORAGE_HISTORY); } catch (_) {}
      msgs.replaceChildren();
      menu.classList.add('hidden');
      addBotMessage({ badge: 'Temizlendi', title: 'Yeni Sohbet', text: 'Nasıl yardımcı olabilirim?' }, true);
    });
    exportBtn.addEventListener('click', () => {
      const payload = { exportedAt: new Date().toISOString(), gaps: readJson(STORAGE_GAPS, []), feedback: readJson(STORAGE_FEEDBACK, []) };
      const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a'); a.href = url; a.download = 'budeka-yardim-analiz.json'; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      menu.classList.add('hidden');
    });
    resetGapBtn.addEventListener('click', () => {
      localStorage.removeItem(STORAGE_GAPS);
      localStorage.removeItem(STORAGE_FEEDBACK);
      app.toast?.('Yardım analizi sıfırlandı');
      menu.classList.add('hidden');
    });
    function renderPlanControlCard(fileInfo, hintText, apiRes) {
      const plan = apiRes?.plan || {};
      const hintNorm = norm(hintText);
      const customMods = Array.isArray(plan.modules) ? plan.modules.filter(m => m && Number(m.wCm) > 0) : [];
      const isCustomFurniture = plan.kind === 'furniture' && customMods.length > 0;
      const guessedType = plan.roomType
        || (/\bmutfak\b/.test(hintNorm) ? 'kitchen' : /\bbanyo\b/.test(hintNorm) ? 'bath' : /\byatak\b/.test(hintNorm) ? 'bedroom' : /\b(vovuk|cocuk|bebek|genc)\b/.test(hintNorm) ? 'kids' : /\bsalon\b/.test(hintNorm) ? 'living' : 'empty');
      const box = document.createElement('div');
      box.className = 'bdk-msg bot';
      const top = document.createElement('div');
      top.className = 'bdk-msg-top';
      const t = document.createElement('strong'); t.className = 'bdk-msg-title';
      t.textContent = apiRes?.ok ? (plan.title || `Çizim Okundu (${apiRes.engine || 'Vision'})`) : `Kroki Kontrol Ekranı (${fileInfo.name})`;
      const badge = document.createElement('span'); badge.className = 'bdk-badge';
      badge.textContent = apiRes?.ok ? (isCustomFurniture ? `Özel 3D (${customMods.length} modül)` : 'AI Okudu') : (apiRes?.status === 401 ? 'Oturum Gerekli' : 'Kontrol & Kur');
      top.append(t, badge);
      const note = document.createElement('div');
      note.textContent = apiRes?.ok
        ? (isCustomFurniture
          ? customMods.map(m => `• ${m.name} (${Math.round(m.wCm)}×${Math.round(m.dCm || 60)}×${Math.round(m.hCm || 78)} cm)`).join('\n') + (plan.notes ? '\n\n' + plan.notes : '')
          : (plan.notes || 'Ölçüleri kontrol edip tek tıkla 3D odayı kurabilirsin.'))
        : (apiRes?.status === 401
          ? 'Vision AI ile otomatik okuma için önce merkezi oturum açmalısın.'
          : (apiRes?.reason === 'vision_key_missing'
            ? 'Sunucuda Vision anahtarı yok. Ölçüleri girip hemen 3D odayı kurabilirsin.'
            : `Otomatik okuma tamamlanamadı (${apiRes?.reason || 'bilinmiyor'}). Ölçüleri kontrol edip kurabilirsin.`));
      const acts = document.createElement('div'); acts.className = 'bdk-msg-actions';

      if (apiRes?.status === 401) {
        const loginBtn = document.createElement('button');
        loginBtn.type = 'button'; loginBtn.className = 'bdk-act-btn'; loginBtn.textContent = '→ Oturum Aç (Projeler)';
        loginBtn.addEventListener('click', () => app.teamUI?.open?.());
        acts.appendChild(loginBtn);
      }

      if (apiRes?.ok && isCustomFurniture) {
        const applyCustomFurniture = (overrideW, overrideD, overrideH) => {
          const origW = Number(plan.widthCm) || customMods.reduce((s, m) => s + Number(m.wCm || 0), 0) || 320;
          const targetW = overrideW > 0 ? overrideW : origW;
          const scaleX = targetW / origW;
          const targetD = overrideD > 0 ? overrideD : (Number(plan.depthCm) || 70);
          const targetH = overrideH > 0 ? overrideH : (Number(plan.heightCm) || 215);
          const totalW = Math.max(2400, Math.round(targetW * 10) + 1600);
          const totalD = Math.max(2800, Math.round(targetD * 10) + 2200);
          const roomH = Math.max(2700, Math.round(targetH * 10) + 600);
          const proj = g.ADekoWizards?.buildEmptyRoomProject?.({
            name: plan.title || 'Çizimden 3D Model',
            width: totalW, depth: totalD, height: roomH, thickness: 150
          });
          if (!proj) return 0;
          const startX = Math.round((totalW - (targetW * 10)) / 2);
          let curX = startX;
          const built = [];
          customMods.forEach((m, idx) => {
            const wMm = Math.max(150, Math.round(Number(m.wCm || 60) * scaleX * 10));
            const dMm = Math.max(120, Math.round((overrideD > 0 ? targetD : Number(m.dCm || targetD)) * 10));
            const hMm = Math.max(120, Math.round((overrideH > 0 ? Math.max(50, targetH - (Number(m.zCm ?? 12) > 0 ? 12 : 0)) : Number(m.hCm || 78)) * 10));
            const zMm = Math.max(0, Math.round(Number(m.zCm ?? 12) * 10));
            const xMm = m.xCm != null ? startX + Math.round(Number(m.xCm) * scaleX * 10) : curX;
            curX = xMm + wMm;
            const doorHex = g.BudekaColors?.safe?.(m.colorHex) || '#B08968';
            const bodyHex = g.BudekaColors?.safe?.(m.bodyHex) || '#2F3437';
            built.push({
              id: g.ADekoWizards?.uid?.('mod') || ('mod_' + Date.now() + '_' + idx),
              catalogId: 'custom_vision',
              code: 'ÇZ-' + (idx + 1),
              name: String(m.name || ('Modül ' + (idx + 1))),
              category: zMm >= 1200 ? 'wall' : 'base',
              w: wMm, d: dMm, h: hMm, x: xMm, y: 120, z: zMm, rotDeg: 0, wallId: null,
              minW: 100, maxW: 5000, minD: 100, maxD: 2000, minH: 100, maxH: 3500,
              doorCount: Number.isFinite(Number(m.doors)) ? Math.max(0, Math.min(4, Number(m.doors))) : 2,
              drawerCount: Number.isFinite(Number(m.drawers)) ? Math.max(0, Math.min(6, Number(m.drawers))) : 0,
              shelfCount: 1, dividerCount: 0, hasPlinth: zMm <= 150, countertopEligible: zMm < 1100,
              customColors: { door: doorHex, body: bodyHex }
            });
          });
          if (plan.backPanel && Number(plan.backPanel.hCm) > 0 && Number(plan.backPanel.hCm) <= 180) {
            const bpH = Math.round(Number(plan.backPanel.hCm) * 10);
            const bpHex = g.BudekaColors?.safe?.(plan.backPanel.colorHex) || '#24292E';
            built.push({
              id: g.ADekoWizards?.uid?.('mod') || ('bp_' + Date.now()),
              catalogId: 'custom_vision_panel',
              code: 'PANO', name: 'Arka Pano', category: 'wall',
              w: Math.round(targetW * 10), d: 40, h: bpH,
              x: startX, y: 120, z: 900, rotDeg: 0, wallId: null,
              minW: 100, maxW: 6000, minD: 20, maxD: 300, minH: 100, maxH: 3500,
              doorCount: 0, drawerCount: 0, shelfCount: 0, dividerCount: 0,
              hasPlinth: false, countertopEligible: false,
              customColors: { door: bpHex, body: bpHex }
            });
          }
          proj.modules = built;
          proj.globalStyle = { ...(proj.globalStyle || {}), customColors: { ...(proj.globalStyle?.customColors || {}), counter: '#3F464E', floor: '#DDD4C6', wall: '#E5E7EB' } };
          store.loadProjectObject(proj);
          app.setViewMode?.('split');
          setTimeout(() => { app.canvas2d?.fitView?.(); app.scene3d?.setCameraPreset?.('front'); }, 100);
          return built.length;
        };

        // Parse optional dimensions from user hint text ("320x60x90")
        const dm = String(hintText || '').match(/(\d{2,3})\s*[x×*]\s*(\d{2,3})(?:\s*[x×*]\s*(\d{2,3}))?/i);
        const autoW = dm ? Number(dm[1]) : Number(plan.widthCm || 320);
        const autoD = dm ? Number(dm[2]) : Number(plan.depthCm || 70);
        const autoH = dm && dm[3] ? Number(dm[3]) : Number(plan.heightCm || 215);
        const countBuilt = applyCustomFurniture(autoW, autoD, autoH);
        badge.textContent = `Modellendi (${countBuilt} parça)`;
        const flipBtn = document.createElement('button');
        flipBtn.type = 'button'; flipBtn.className = 'bdk-act-btn'; flipBtn.textContent = '↺ En↔Yük. Çevir';
        flipBtn.addEventListener('click', () => {
          const nw = Number(oH.i.value) || autoH;
          const nh = Number(oW.i.value) || autoW;
          oW.i.value = String(nw);
          oH.i.value = String(nh);
          const c = applyCustomFurniture(nw, Number(oD.i.value) || autoD, nh);
          badge.textContent = `Çevrildi (${c} parça)`;
        });
        acts.appendChild(flipBtn);

        const gridOpt = document.createElement('div'); gridOpt.className = 'bdk-plan-grid';
        const mkO = (lbl, val) => { const l = document.createElement('label'); l.textContent = lbl; const i = document.createElement('input'); i.type = 'number'; i.value = String(Math.round(Number(val) || 0)); l.appendChild(i); return { l, i }; };
        const oW = mkO('En (cm)', autoW), oD = mkO('Derinlik (cm)', autoD), oH = mkO('Yüks. (cm)', autoH);
        gridOpt.append(oW.l, oD.l, oH.l);

        const updBtn = document.createElement('button');
        updBtn.type = 'button'; updBtn.className = 'bdk-act-btn'; updBtn.textContent = '→ Ölçüyü Güncelle (İsteğe Bağlı)';
        updBtn.addEventListener('click', () => {
          applyCustomFurniture(Number(oW.i.value) || autoW, Number(oD.i.value) || autoD, Number(oH.i.value) || autoH);
          app.toast?.('3D model yeni ölçülerle güncellendi');
        });
        const v3Btn = document.createElement('button');
        v3Btn.type = 'button'; v3Btn.className = 'bdk-act-btn'; v3Btn.textContent = '→ 3D Tam Gör';
        v3Btn.addEventListener('click', () => app.setViewMode?.('3d'));
        const uBtn = document.createElement('button');
        uBtn.type = 'button'; uBtn.className = 'bdk-act-btn'; uBtn.textContent = '→ Geri Al (Ctrl+Z)';
        uBtn.addEventListener('click', () => store?.undo?.());
        acts.append(updBtn, v3Btn, uBtn);
        box.append(top, note, gridOpt, acts);
        msgs.appendChild(box);
        msgs.scrollTop = msgs.scrollHeight;
        return;
      }

      const selType = document.createElement('select'); selType.className = 'bdk-plan-type';
      [['empty', 'Boş Oda (Sadece Duvarlar)'], ['bath', 'Banyo'], ['kitchen', 'Mutfak'], ['kids', 'Çocuk / Genç Odası'], ['bedroom', 'Yatak Odası'], ['living', 'Salon']].forEach(([v, lbl]) => {
        const o = document.createElement('option'); o.value = v; o.textContent = lbl; selType.appendChild(o);
      });
      selType.value = guessedType;
      const grid = document.createElement('div'); grid.className = 'bdk-plan-grid';
      const mk = (lbl, val) => {
        const l = document.createElement('label'); l.textContent = lbl;
        const i = document.createElement('input'); i.type = 'number'; i.value = String(Math.round(Number(val) || 0));
        l.appendChild(i); return { l, i };
      };
      const fW = mk('En (cm)', plan.widthCm || 360);
      const fD = mk('Derinlik (cm)', plan.depthCm || 280);
      const fH = mk('Tavan (cm)', plan.heightCm || 270);
      grid.append(fW.l, fD.l, fH.l);

      const buildBtn = document.createElement('button');
      buildBtn.type = 'button'; buildBtn.className = 'bdk-act-btn'; buildBtn.textContent = '→ 3D Odayı Kur';
      buildBtn.addEventListener('click', () => {
        const wCm = Math.max(120, Number(fW.i.value) || 360);
        const dCm = Math.max(120, Number(fD.i.value) || 280);
        const hCm = Math.max(200, Number(fH.i.value) || 270);
        const rType = selType.value;
        if (rType === 'empty') {
          const proj = g.ADekoWizards?.buildEmptyRoomProject?.({
            name: 'Krokiden Oda (' + wCm + '×' + dCm + ' cm)',
            width: wCm * 10, depth: dCm * 10, height: hCm * 10, thickness: 150
          });
          if (proj) {
            store.loadProjectObject(proj);
            app.setViewMode?.('split');
            setTimeout(() => app.canvas2d?.fitView?.(), 80);
          }
        } else {
          const labels = { bath: 'Banyo', kitchen: 'Mutfak', kids: 'Çocuk / Genç Odası', bedroom: 'Yatak Odası', living: 'Salon' };
          executeRoomWizard({ type: rType, label: labels[rType] || rType, size: [wCm, dCm], theme: WIZARD_THEMES[1], layout: hintText || '' }, app, store);
        }
        addBotMessage({ badge: 'Kuruldu ✓', title: `${wCm}×${dCm} cm 3D oda kuruldu`, text: 'Ölçüleri veya renkleri değiştirmek için doğrudan yazabilirsin.', actions: [{ label: 'Geri Al (Ctrl+Z)', run: () => store?.undo?.() }, { label: '3D Gör', run: () => app.setViewMode?.('3d') }] });
      });
      acts.appendChild(buildBtn);
      box.append(top, note, selType, grid, acts);
      msgs.appendChild(box);
      msgs.scrollTop = msgs.scrollHeight;
    }

    async function handleAttachedPlan(att, hintText) {
      addUserMessage(`📎 ${att.name}${hintText ? '\n' + hintText : ''}`);
      const waitBox = document.createElement('div');
      waitBox.className = 'bdk-msg bot';
      waitBox.textContent = '⏳ Çizim analiz ediliyor…';
      msgs.appendChild(waitBox);
      msgs.scrollTop = msgs.scrollHeight;
      let res = null;
      try {
        const headers = { 'Content-Type': 'application/json', ...(app.teamUI?.authHeaders?.() || {}) };
        const resp = await fetch('/api/ai/plan-from-image', {
          method: 'POST', headers,
          body: JSON.stringify({ imageDataUrl: att.dataUrl, userHint: hintText || '' })
        });
        res = await resp.json().catch(() => null);
        if (res && !resp.ok) res.status = resp.status;
      } catch (_) {
        res = { ok: false, fallback: true, reason: 'network_error' };
      }
      waitBox.remove();
      renderPlanControlCard(att, hintText, res);
    }

    form.addEventListener('submit', e => {
      e.preventDefault();
      const val = input.value.trim(); input.value = '';
      if (pendingAttachment) {
        const att = pendingAttachment; clearAttachment();
        handleAttachedPlan(att, val);
        return;
      }
      ask(val);
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !panel.classList.contains('hidden')) api.close();
    });
  }

  g.BudekaHelpChatEngine = { norm, tokenize, stemTR, damLev, dice, skeleton, isQuestionText, tryDirectCommand, searchKB, searchCatalog, KB };

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(mount, 0));
    else setTimeout(mount, 0);
  }
})(typeof window !== 'undefined' ? window : globalThis);
