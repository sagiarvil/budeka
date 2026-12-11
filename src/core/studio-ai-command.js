/**
 * BUDEKA Doğal Dil Tasarım Komut Motoru & Kroki/Fotoğraftan Oda Çıkarma
 * Çevrimdışı Türkçe NLP + Opsiyonel Sunucu Vision (/api/ai/plan-from-image)
 */
(function (global) {
  'use strict';

  function parseCmToMm(str, fallbackMm) {
    const m = String(str || '').match(/(\d+(?:[.,]\d+)?)\s*(cm|mm|m|metre)?/i);
    if (!m) return fallbackMm;
    const val = parseFloat(m[1].replace(',', '.'));
    if (!Number.isFinite(val) || val <= 0) return fallbackMm;
    const unit = (m[2] || 'cm').toLowerCase();
    if (unit === 'mm') return Math.round(val);
    if (unit === 'm' || unit === 'metre') return Math.round(val * 1000);
    return Math.round(val * 10);
  }

  function hasCollision(proj, cand) {
    const G = global.ADekoGeometry;
    const P = global.BudekaPlacement;
    const candTier = G?.getModuleTier ? G.getModuleTier(cand) : 'base';
    for (const other of (proj.modules || [])) {
      if (other.id === cand.id || other.isDecor) continue;
      if (P && typeof P.overlap === 'function') {
        if (P.overlap(cand, other, 12)) return true;
      } else if (G?.getModuleAABB && G?.tiersOverlap) {
        const oTier = G.getModuleTier ? G.getModuleTier(other) : 'base';
        if (!G.tiersOverlap(candTier, oTier)) continue;
        const a = G.getModuleAABB(cand);
        const b = G.getModuleAABB(other);
        if (a.minX < b.maxX - 10 && a.maxX > b.minX + 10 && a.minY < b.maxY - 10 && a.maxY > b.minY + 10) return true;
      }
    }
    return false;
  }

  function placeCatalogAlongWalls(proj, catalogId, customW, customLabel) {
    const G = global.ADekoGeometry;
    const W = global.ADekoWizards;
    if (!G || !W || !proj?.walls?.length) return null;
    const probe = W.createModuleFromCatalog(catalogId, { x: 0, y: 0 });
    if (!probe) return null;
    if (customW && customW >= 150) probe.w = customW;
    if (customLabel) probe.name = customLabel;
    const needW = probe.w || 600;

    for (const wall of proj.walls) {
      const wm = G.wallMetrics(wall);
      if (wm.len < needW + 100) continue;
      const halfT = (wall.thickness || 150) / 2;
      const ix1 = wall.x1 + wm.nx * halfT;
      const iy1 = wall.y1 + wm.ny * halfT;
      const step = 100;
      for (let along = needW / 2 + 40; along <= wm.len - needW / 2 - 40; along += step) {
        probe.x = Math.round(ix1 + wm.tx * along);
        probe.y = Math.round(iy1 + wm.ty * along);
        probe.wallId = wall.id;
        probe.rotDeg = wm.angleDeg;
        if (!hasCollision(proj, probe)) {
          proj.modules.push(probe);
          return probe;
        }
      }
    }
    return null;
  }

  function pickCatalogForPhrase(phrase) {
    const p = phrase.toLowerCase();
    if (/ada|island/.test(p)) return { id: 'island_180', name: 'Mutfak Adası', defW: 1800 };
    if (/bula[sş][ıi]k/.test(p)) return { id: 'app_dishwasher_60', name: 'Bulaşık Makinesi', defW: 600 };
    if (/evye|lavabo/.test(p)) return { id: 'base_sink_80', name: 'Evye Dolabı', defW: 800 };
    if (/buzdolab/.test(p)) return { id: 'app_fridge_70', name: 'Buzdolabı', defW: 700 };
    if (/f[ıi]r[ıi]n/.test(p)) return { id: 'app_oven_60', name: 'Ankastre Fırın', defW: 600 };
    if (/ocak/.test(p)) return { id: 'base_hob_80', name: 'Ocak Modülü', defW: 800 };
    if (/kiler|boy/.test(p)) return { id: 'tall_pantry_60', name: 'Boy Kiler', defW: 600 };
    if (/[üu]st\s*dolap|[üu]st\s*mod/.test(p)) return { id: 'wall_2d_80', name: 'Üst Dolap', defW: 800 };
    if (/[çc]ekmece/.test(p)) return { id: 'base_3dr_60', name: 'Çekmeceli Alt Dolap', defW: 600 };
    if (/[sş]i[sş]elik|baharat/.test(p)) return { id: 'base_bottle_20', name: 'Raylı Şişelik', defW: 200 };
    if (/alt\s*dolap|dolap|mod[üu]l/.test(p)) return { id: 'base_1d_45', name: 'Alt Dolap', defW: 600 };
    return null;
  }

  function executeSingleClause(clause, app, store) {
    const txt = String(clause || '').trim();
    if (!txt) return null;
    const low = txt.toLowerCase();

    // 1. Geri al
    if (/^geri\s*al$|\bundo\b/.test(low)) {
      const ok = store.undo?.();
      return { ok: !!ok, msg: ok ? 'Son işlem geri alındı' : 'Geri alınacak işlem yok' };
    }

    // 2. Görünüm / Araç geçişleri
    if (/3d\s*(a[çc]|g[öo]ster|ge[çc])|^3d$/.test(low)) {
      app?.setViewMode?.('3d');
      return { ok: true, msg: '3D gerçek zamanlı sahneye geçildi' };
    }
    if (/2d\s*(a[çc]|g[öo]ster|ge[çc])|^2d$/.test(low)) {
      app?.setViewMode?.('2d');
      return { ok: true, msg: '2D plan görünümüne geçildi' };
    }
    if (/kesim\s*listesi|optimi|cnc/.test(low)) {
      app?.openBTOOL?.('cutlist');
      return { ok: true, msg: 'Kesim listesi ve optimizasyon açıldı' };
    }

    // 3. Oda kurulumu: "420x310 oda çiz", "4.2 x 3.1 metre mutfak"
    const roomMatch = low.match(/(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)(?:\s*[x×*]\s*(\d+(?:[.,]\d+)?))?\s*(cm|mm|m|metre)?/);
    if (roomMatch && /oda|mutfak|banyo|salon|mekan|mek[âa]n|[çc]iz|kur|olu[sş]tur/.test(low)) {
      const unit = roomMatch[4] || (parseFloat(roomMatch[1].replace(',', '.')) <= 20 ? 'm' : 'cm');
      const wMm = parseCmToMm(roomMatch[1] + unit, 3600);
      const dMm = parseCmToMm(roomMatch[2] + unit, 2800);
      const hMm = roomMatch[3] ? parseCmToMm(roomMatch[3] + unit, 2700) : 2700;
      const proj = global.ADekoWizards?.buildEmptyRoomProject?.({
        name: 'Komutla Oda (' + Math.round(wMm / 10) + '×' + Math.round(dMm / 10) + ' cm)',
        width: wMm,
        depth: dMm,
        height: hMm,
        thickness: 150
      });
      if (proj) {
        store.loadProjectObject(proj);
        return { ok: true, msg: `${Math.round(wMm / 10)}×${Math.round(dMm / 10)} cm oda oluşturuldu` };
      }
    }

    // 4. Mimar Aklı & Mekân Zekâsı otomasyonları
    if (/[üu]st\s*dolap.*hizala|davlumbaz\s*ekle/.test(low)) {
      const res = global.BudekaArchitectCopilot?.autoAlignUppersFromBase?.(store, app);
      return { ok: true, msg: `Üst dolaplar hizalandı (${res?.added || 0} modül)` };
    }
    if (/tesisat|elektrik|priz|mep/.test(low)) {
      const res = global.BudekaArchitectCopilot?.autoGenerateMepFromModules?.(store, app);
      return { ok: true, msg: `MEP tesisat noktaları oluşturuldu (${res?.added || 0} nokta)` };
    }
    if (/bo[sş]luk.*([çc][öo]z|doldur)|k[öo][sş]e.*([çc][öo]z|doldur)/.test(low)) {
      global.BudekaSpaceAdvisor?.openAdvisorDialog?.(app, store);
      return { ok: true, msg: 'Mekân Zekâsı çözüm penceresi açıldı' };
    }

    // 5. Modül / Cihaz ekleme
    const cat = pickCatalogForPhrase(low);
    if (cat && /ekle|koy|yerle[sş]tir|at|kur/.test(low)) {
      const wMatch = low.match(/(\d+(?:[.,]\d+)?)\s*(cm|mm|m)\b/);
      const customW = wMatch ? parseCmToMm(wMatch[0], cat.defW) : null;
      let placed = null;
      store.mutate((proj) => {
        placed = placeCatalogAlongWalls(proj, cat.id, customW, customW ? `${cat.name} (${Math.round(customW / 10)} cm)` : cat.name);
      }, { reason: 'ai_command_add' });
      if (placed) {
        store.select?.('module', placed.id);
        return { ok: true, msg: `${placed.name || cat.name} (${Math.round(placed.w / 10)} cm) duvara yerleştirildi` };
      }
      return { ok: false, msg: `${cat.name} için duvarda çakışmasız boş yer bulunamadı` };
    }

    return { ok: false, msg: `Anlaşılamayan komut: "${txt}"` };
  }

  function executeCommand(text, app, store) {
    const raw = String(text || '').trim();
    if (!raw) return { ok: false, executed: [], summary: 'Komut boş.' };
    const clauses = raw.split(/\s*(?:,|;|\n|\bve\b)\s*/i).filter(Boolean);
    const executed = [];
    for (const c of clauses) {
      const r = executeSingleClause(c, app, store);
      if (r) executed.push(r);
    }
    const okCount = executed.filter((x) => x.ok).length;
    const summary = executed.map((x) => `${x.ok ? '✅' : '⚠️'} ${x.msg}`).join(' | ');
    app?.toast?.(summary);
    return { ok: okCount > 0, executed, summary };
  }

  async function requestPlanFromImage(dataUrl) {
    try {
      const resp = await fetch('/api/ai/plan-from-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: dataUrl })
      });
      return await resp.json();
    } catch (_e) {
      return { ok: false, fallback: true, reason: 'network_error' };
    }
  }

  function openPlanFromImageDialog(app, store) {
    let dlg = document.getElementById('budeka-plan-image-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'budeka-plan-image-dialog';
      dlg.className = 'studio-help studio-pro-wide-dialog';
      document.body.appendChild(dlg);
    }

    dlg.innerHTML = '';
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;';
    const h3 = document.createElement('h3');
    h3.textContent = 'Kroki / Şantiye Fotoğrafından Oda Çıkar';
    h3.style.margin = '0';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Kapat';
    closeBtn.onclick = () => dlg.close();
    head.append(h3, closeBtn);
    dlg.appendChild(head);

    const desc = document.createElement('p');
    desc.style.cssText = 'font-size:12px;color:#334155;margin:0 0 10px;';
    desc.textContent = 'El çizimi kroki veya şantiye fotoğrafı yükleyin. Sunucuda Vision API varsa ölçüleri otomatik okur; yoksa görseli 2D altlık yapar ve girdiğiniz net ölçülerle duvarları anında kurar.';
    dlg.appendChild(desc);

    const fileInp = document.createElement('input');
    fileInp.type = 'file';
    fileInp.accept = 'image/*';
    fileInp.style.marginBottom = '10px';
    dlg.appendChild(fileInp);

    const status = document.createElement('div');
    status.style.cssText = 'font-size:12px;font-weight:700;color:#0f172a;margin-bottom:10px;';
    dlg.appendChild(status);

    const form = document.createElement('div');
    form.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:12px;';
    const mkField = (lbl, val) => {
      const w = document.createElement('label');
      w.style.cssText = 'display:flex;flex-direction:column;gap:4px;font-size:11px;font-weight:700;color:#1e293b;';
      w.textContent = lbl;
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.value = String(val);
      inp.style.cssText = 'padding:6px 8px;border:1px solid #cbd5e1;border-radius:6px;font-size:13px;';
      w.appendChild(inp);
      return { w, inp };
    };
    const fW = mkField('Genişlik (cm)', 360);
    const fD = mkField('Derinlik (cm)', 280);
    const fH = mkField('Tavan Yüksekliği (cm)', 270);
    form.append(fW.w, fD.w, fH.w);
    dlg.appendChild(form);

    let lastDataUrl = null;
    fileInp.onchange = () => {
      const f = fileInp.files?.[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = async () => {
        lastDataUrl = String(reader.result || '');
        status.textContent = '⏳ Kroki analiz ediliyor...';
        const res = await requestPlanFromImage(lastDataUrl);
        if (res?.ok && res.plan) {
          if (res.plan.widthCm) fW.inp.value = String(Math.round(res.plan.widthCm));
          if (res.plan.depthCm) fD.inp.value = String(Math.round(res.plan.depthCm));
          if (res.plan.heightCm) fH.inp.value = String(Math.round(res.plan.heightCm));
          status.textContent = `✅ Vision AI okudu (${res.engine}): ${res.plan.notes || 'Ölçüler forma aktarıldı'}`;
        } else {
          status.textContent = 'ℹ️ Çevrimdışı/Yerel mod: Kroki altlık olarak hazır, ölçüleri kontrol edip "Odayı Kur" butonuna basın.';
        }
      };
      reader.readAsDataURL(f);
    };

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;';
    const buildBtn = document.createElement('button');
    buildBtn.type = 'button';
    buildBtn.className = 'studio-primary';
    buildBtn.textContent = 'Odayı Kur & Krokiyi Altlık Yap';
    buildBtn.onclick = () => {
      const wMm = Math.max(1200, Math.round(Number(fW.inp.value || 360) * 10));
      const dMm = Math.max(1200, Math.round(Number(fD.inp.value || 280) * 10));
      const hMm = Math.max(2000, Math.round(Number(fH.inp.value || 270) * 10));
      const proj = global.ADekoWizards?.buildEmptyRoomProject?.({
        name: `Kroki Oda (${Math.round(wMm / 10)}×${Math.round(dMm / 10)} cm)`,
        width: wMm, depth: dMm, height: hMm, thickness: 150
      });
      if (proj) {
        if (lastDataUrl && store.ui) store.ui.traceImageOverlay = { dataUrl: lastDataUrl, widthMm: wMm, depthMm: dMm };
        store.loadProjectObject(proj);
        app?.toast?.(`${Math.round(wMm / 10)}×${Math.round(dMm / 10)} cm oda kuruldu`);
        dlg.close();
      }
    };
    actions.appendChild(buildBtn);
    dlg.appendChild(actions);

    if (!dlg.open) dlg.showModal();
  }

  function openCommandDialog(app, store) {
    let dlg = document.getElementById('budeka-command-ai-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'budeka-command-ai-dialog';
      dlg.className = 'studio-help studio-pro-wide-dialog';
      document.body.appendChild(dlg);
    }

    dlg.innerHTML = '';
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;';
    const h3 = document.createElement('h3');
    h3.textContent = 'Komutla Tasarım & Kroki Asistanı';
    h3.style.margin = '0';
    const headBtns = document.createElement('div');
    headBtns.style.cssText = 'display:flex;gap:6px;';
    const krokiBtn = document.createElement('button');
    krokiBtn.type = 'button';
    krokiBtn.textContent = 'Krokiden Oda';
    krokiBtn.onclick = () => { dlg.close(); openPlanFromImageDialog(app, store); };
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'Kapat';
    closeBtn.onclick = () => dlg.close();
    headBtns.append(krokiBtn, closeBtn);
    head.append(h3, headBtns);
    dlg.appendChild(head);

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:8px;margin-bottom:10px;';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.placeholder = 'Örn: 400x300 oda çiz ve 60 cm alt dolap ekle, evye ekle, üst dolapları hizala';
    inp.style.cssText = 'flex:1;padding:8px 10px;border:1.5px solid #94a3b8;border-radius:6px;font-size:13px;';
    const runBtn = document.createElement('button');
    runBtn.type = 'button';
    runBtn.className = 'studio-primary';
    runBtn.textContent = 'Uygula';
    row.append(inp, runBtn);
    dlg.appendChild(row);

    const log = document.createElement('div');
    log.style.cssText = 'min-height:28px;font-size:12px;font-weight:700;color:#0f172a;margin-bottom:10px;padding:6px 8px;background:#f8fafc;border-radius:6px;border:1px solid #e2e8f0;';
    log.textContent = 'Hazır: Türkçe tasarım komutunuzu yazın veya aşağıdaki örneklerden birine tıklayın.';
    dlg.appendChild(log);

    const run = () => {
      const res = executeCommand(inp.value, app, store);
      log.textContent = res.summary;
    };
    runBtn.onclick = run;
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); run(); } };

    const samples = [
      '400x300 oda çiz',
      '60 cm alt dolap ekle, evye ekle, bulaşık makinesi ekle',
      'Üst dolapları hizala',
      'Tesisat çıkar',
      '200 cm ada ekle'
    ];
    const chips = document.createElement('div');
    chips.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';
    samples.forEach((s) => {
      const c = document.createElement('button');
      c.type = 'button';
      c.textContent = s;
      c.style.cssText = 'font-size:11px;padding:4px 8px;border-radius:6px;border:1px solid #cbd5e1;background:#ffffff;color:#0f172a;cursor:pointer;';
      c.onclick = () => { inp.value = s; run(); };
      chips.appendChild(c);
    });
    dlg.appendChild(chips);

    if (!dlg.open) dlg.showModal();
    setTimeout(() => inp.focus(), 40);
  }

  global.BudekaCommandAI = {
    executeCommand,
    requestPlanFromImage,
    openCommandDialog,
    openPlanFromImageDialog
  };
})(window);
