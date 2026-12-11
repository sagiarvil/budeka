/**
 * BUDEKA Mimar Aklı (Predictive Architect Copilot)
 * "Leb demeden leblebiyi anlayan" bağlamsal mimari zekâ:
 * 1) Alt dolap sırasına göre üst dolapları + davlumbazı otomatik hizalar
 * 2) Evye / fırın / bulaşık / buzdolabı arkasına eksik MEP tesisat noktalarını (su, priz, baca) otomatik çıkarır
 * 3) Son eklenen modüle göre sıradaki mantıksal hamleyi 1-tık öneri olarak sunar
 */
(function (global) {
  'use strict';

  function autoAlignUppersFromBase(store) {
    const p = store.project;
    if (!p || !global.ADekoGeometry || !global.ADekoWizards) return 0;
    const G = global.ADekoGeometry;
    const W = global.ADekoWizards;
    let added = 0;

    const overlaps = (proj, cand) => {
      const ca = G.getModuleAABB(cand);
      const cz0 = cand.z || 0, cz1 = cz0 + (cand.h || 720);
      for (const other of proj.modules || []) {
        if (other.isDecor) continue;
        if (global.BudekaPlacement) {
          if (global.BudekaPlacement.overlap(cand, other)) return true;
        } else {
          const oz0 = other.z || 0, oz1 = oz0 + (other.h || 720);
          if (Math.min(cz1, oz1) - Math.max(cz0, oz0) <= 25) continue;
          const oa = G.getModuleAABB(other);
          if (Math.min(ca.maxX, oa.maxX) - Math.max(ca.minX, oa.minX) > 15 &&
              Math.min(ca.maxY, oa.maxY) - Math.max(ca.minY, oa.minY) > 15) return true;
        }
      }
      return false;
    };

    store.mutate((proj) => {
      const baseMods = (proj.modules || []).filter((m) => m.category === 'base' && m.wallId && !m.isFiller && !m.corner);
      for (const bm of baseMods) {
        const hasUpperAbove = (proj.modules || []).some(
          (u) => !u.isDecor && (u.z || 0) >= 1200 && u.wallId === bm.wallId && Math.hypot(u.x - bm.x, u.y - bm.y) < Math.max(bm.w, u.w) * 0.55
        );
        if (hasUpperAbove) continue;

        const isOven = bm.id.includes('oven') || String(bm.code || '').includes('FR');
        const isSink = bm.id.includes('sink') || String(bm.code || '').includes('EV');
        const catId = isOven ? 'app_hood_60' : (bm.w >= 750 ? 'wall_2d_80' : 'wall_1d_45');

        const m = W.createModuleFromCatalog(catId, { x: bm.x, y: bm.y });
        if (!m) continue;
        m.w = Math.min(m.maxW || 1200, Math.max(m.minW || 300, bm.w));
        m.z = isOven ? 1500 : 1450;
        m.wallId = bm.wallId;
        m.rotDeg = bm.rotDeg;
        if (isSink) m.name = `Bulaşıklık Üst Dolap (${Math.round(m.w / 10)} cm)`;
        if (!overlaps(proj, m)) {
          proj.modules.push(m);
          added++;
        }
      }
    }, { reason: 'copilot_align_uppers' });
    return added;
  }

  function autoGenerateMepFromModules(store) {
    const p = store.project;
    if (!p || !global.ADekoGeometry) return 0;
    const existing = p.mepPoints || [];
    const created = [];

    const hasNearby = (x, y, type) => existing.concat(created).some((pt) => pt.type === type && Math.hypot(pt.x - x, pt.y - y) < 420);

    for (const m of p.modules || []) {
      if (m.isDecor || !m.wallId) continue;
      const w = (p.walls || []).find((x) => x.id === m.wallId);
      if (!w) continue;
      const wm = global.ADekoGeometry.wallMetrics(w);
      const halfT = (w.thickness || 150) / 2;
      const ix1 = w.x1 + wm.nx * halfT;
      const iy1 = w.y1 + wm.ny * halfT;
      const along = (m.x - ix1) * wm.tx + (m.y - iy1) * wm.ty;
      const wx = Math.round(ix1 + wm.tx * along);
      const wy = Math.round(iy1 + wm.ty * along);

      const code = String(m.code || '').toUpperCase();
      const id = String(m.id || '').toLowerCase();

      if ((id.includes('sink') || id.includes('dw') || code.includes('EV') || code.includes('BM')) && !hasNearby(wx, wy, 'water')) {
        created.push({ id: `mep_w_${Date.now()}_${created.length}`, type: 'water', wallId: w.id, x: wx, y: wy, z: 520, label: 'Sıcak/Soğuk Su & Gider' });
      }
      if ((id.includes('oven') || id.includes('fridge') || id.includes('dw') || code.includes('FR') || code.includes('BZ')) && !hasNearby(wx, wy, 'socket')) {
        created.push({ id: `mep_s_${Date.now()}_${created.length}`, type: 'socket', wallId: w.id, x: wx, y: wy, z: id.includes('fridge') ? 450 : 650, label: 'Cihaz Prizi (16A)' });
      }
      if ((id.includes('hood') || code.includes('DV')) && !hasNearby(wx, wy, 'flue')) {
        created.push({ id: `mep_f_${Date.now()}_${created.length}`, type: 'flue', wallId: w.id, x: wx, y: wy, z: 2250, label: 'Davlumbaz Baca Çıkışı' });
      }
    }

    if (created.length) {
      store.mutate((proj) => {
        if (!Array.isArray(proj.mepPoints)) proj.mepPoints = [];
        for (const pt of created) proj.mepPoints.push(pt);
      }, { reason: 'copilot_mep' });
    }
    return created.length;
  }

  function detectNextPrediction(project) {
    const mods = project?.modules || [];
    const meps = project?.mepPoints || [];
    const hasOven = mods.some((m) => (m.id.includes('oven') || String(m.code || '').includes('FR')) && m.wallId);
    const hasHood = mods.some((m) => m.id.includes('hood') || String(m.code || '').includes('DV'));
    if (hasOven && !hasHood) {
      return {
        label: 'Fırın/Ocak eklendi → Üstüne Davlumbaz & Baca ekleyeyim mi?',
        btnText: '+ Davlumbaz Tamamla',
        run: (app, store) => {
          const n = autoAlignUppersFromBase(store);
          const m = autoGenerateMepFromModules(store);
          app.toast(`${n} üst/davlumbaz + ${m} tesisat noktası eklendi`);
        }
      };
    }
    const baseCount = mods.filter((m) => m.category === 'base' && m.wallId && !m.isFiller).length;
    const upperCount = mods.filter((m) => (m.z || 0) >= 1200 && m.wallId).length;
    if (baseCount >= 2 && upperCount === 0) {
      return {
        label: 'Alt dolaplar hazır → Üst dolapları alt sıraya göre otomatik dizeyim mi?',
        btnText: '+ Üst Sırayı Diz',
        run: (app, store) => {
          const n = autoAlignUppersFromBase(store);
          app.toast(n ? `${n} üst dolap alt sıraya hizalanarak eklendi` : 'Eklenecek uygun üst boşluk bulunamadı');
        }
      };
    }
    if (mods.length > 0 && meps.length === 0) {
      return {
        label: 'Evye/Fırın/Buzdolabı hazır → Usta için su & priz kotlarını otomatik çıkarayım mı?',
        btnText: '+ MEP Tesisat Çıkar',
        run: (app, store) => {
          const m = autoGenerateMepFromModules(store);
          app.toast(m ? `${m} tesisat (su/priz/baca) noktası otomatik yerleştirildi` : 'Yeni tesisat noktası gerekmedi');
        }
      };
    }
    return null;
  }

  function openCopilotDialog(app, store) {
    let dlg = document.getElementById('budeka-copilot-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'budeka-copilot-dialog';
      dlg.className = 'studio-help studio-pro-wide-dialog';
      document.body.appendChild(dlg);
    }

    function render() {
      const aiOn = global.BudekaSpaceAdvisor ? global.BudekaSpaceAdvisor.isAiEnabled() : true;
      dlg.replaceChildren();
      const head = document.createElement('div');
      head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:10px;';
      const h2 = document.createElement('h2');
      h2.style.cssText = 'margin:0;color:#0f172a;font-size:16px;';
      h2.textContent = 'BUDEKA Mimar Aklı — Tek Tıkla Tamamlama';

      const headBtns = document.createElement('div');
      headBtns.style.cssText = 'display:flex;align-items:center;gap:6px;';
      if (global.BudekaSpaceAdvisor?.setAiEnabled) {
        const aiBtn = document.createElement('button');
        aiBtn.type = 'button';
        aiBtn.className = 'studio-btn';
        aiBtn.style.cssText = aiOn
          ? 'background:#dcfce7;border-color:#16a34a;color:#14532d;font-weight:700;'
          : 'background:#fee2e2;border-color:#dc2626;color:#7f1d1d;font-weight:700;';
        aiBtn.textContent = aiOn ? 'Akıllı Öneriler: AÇIK' : 'Akıllı Öneriler: KAPALI';
        aiBtn.onclick = () => { global.BudekaSpaceAdvisor.setAiEnabled(store, app, !aiOn); render(); };
        headBtns.appendChild(aiBtn);
      }
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'studio-btn';
      closeBtn.textContent = 'Kapat';
      closeBtn.onclick = () => dlg.close();
      headBtns.appendChild(closeBtn);
      head.append(h2, headBtns);

      const guide = document.createElement('div');
      guide.style.cssText = 'background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:10px 12px;margin-bottom:10px;font-size:12px;color:#1e3a8a;line-height:1.5;';
      guide.innerHTML = [
        '<strong>Nasıl Kullanılır? (3 Kolay Adım)</strong>',
        '<div>1. Önce alt dolapları, fırını ve evyeyi duvarlara koyun.</div>',
        '<div>2. Aşağıdaki <strong>"Üst Dolapları Tamamla"</strong> ve <strong>"Su / Priz / Baca Çıkar"</strong> butonlarına basın; sistem hepsini hizalayıp eklesin.</div>',
        '<div>3. İstemediğiniz bir adım olursa <strong>Geri Al (Ctrl+Z)</strong> ile anında geri döndürün.</div>'
      ].join('');

      const grid = document.createElement('div');
      grid.style.cssText = 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;';

      const tools = [
        {
          title: '1. Alt Sıraya Göre Üst Dolapları Otomatik Diz',
          desc: 'Yerleştirdiğiniz alt dolapların ve fırının üstüne aynı genişlikte üst dolap ve davlumbazı tek tıkla hizalar.',
          btn: 'Üst Dolapları Tamamla',
          fn: () => {
            const cnt = autoAlignUppersFromBase(store);
            app.toast(cnt ? `${cnt} üst dolap / davlumbaz otomatik yerleştirildi` : 'Tüm alt dolapların üstü zaten dolu');
            render();
          }
        },
        {
          title: '2. Modüllerden MEP Tesisatını Otomatik Çıkar',
          desc: 'Evye, bulaşık, fırın, buzdolabı ve davlumbazın arkasına standart AFF kotlu su, 16A priz ve baca noktalarını ekler.',
          btn: 'Tesisat Noktalarını Üret',
          fn: () => {
            const cnt = autoGenerateMepFromModules(store);
            app.toast(cnt ? `${cnt} MEP tesisat noktası eklendi` : 'Eksik MEP noktası bulunamadı');
            render();
          }
        },
        {
          title: '3. Köşe & Ölü Boşlukları 10 Çözümle Kurtar',
          desc: 'Odadaki kalan boşlukları ve L-köşeleri tarayıp Kiwi Cassowary + 10 mimari alternatifle çözümler.',
          btn: 'Mekân Zekâsını Aç',
          fn: () => {
            dlg.close();
            global.BudekaSpaceAdvisor?.openAdvisorDialog?.(app, store);
          }
        },
        {
          title: '4. Tek Tıkla Müşteri & Şantiye Teslim Paketi',
          desc: 'A3 Plan PDF + MEP Usta Cephe Paftasını indirir ve WhatsApp gönderim ekranını hazırlar.',
          btn: 'Paketi Hazırla & WhatsApp',
          fn: () => {
            try { app.exportLayoutPDF?.(); } catch (_e) {}
            try { global.BudekaCadPro?.generateMepElevationPDF?.(store.project); } catch (_e) {}
            dlg.close();
            global.BudekaWhatsApp?.openDialog?.(app, store);
          }
        }
      ];

      for (const t of tools) {
        const card = document.createElement('div');
        card.style.cssText = 'border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:12px;display:flex;flex-direction:column;justify-content:space-between;gap:8px;';
        card.innerHTML = `<div><div style="font-size:13px;font-weight:800;color:#0f172a;">${t.title}</div><div style="font-size:11.5px;color:#475569;margin-top:4px;line-height:1.4;">${t.desc}</div></div>`;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'studio-primary';
        b.textContent = t.btn;
        b.onclick = t.fn;
        card.appendChild(b);
        grid.appendChild(card);
      }

      dlg.append(head, guide, grid);
    }

    render();
    if (!dlg.open) dlg.showModal();
  }

  global.BudekaArchitectCopilot = {
    autoAlignUppersFromBase,
    autoGenerateMepFromModules,
    detectNextPrediction,
    openCopilotDialog
  };
})(window);
