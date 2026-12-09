/**
 * BUDEKA Studio — ADeko 17/22, adekoCAM & SketchUp 2023 Etkileşimli Diyaloglar ve Sağ Tepsi (Default Tray)
 */
(function (global) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function createProUI(app, store) {
    const D = document;
    const S = global.BudekaProSuite;
    const el = (tag, cls, text) => {
      const n = D.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };

    function ensureDialog(id, wide) {
      let dlg = D.getElementById(id);
      if (!dlg) {
        dlg = el('dialog', 'studio-help' + (wide ? ' studio-pro-wide-dialog' : ''));
        dlg.id = id;
        D.body.append(dlg);
      }
      dlg.replaceChildren();
      return dlg;
    }

    function dialogHeader(dlg, titleText, subtitleText) {
      const head = el('div', 'pro-dlg-head');
      const left = el('div');
      left.append(el('h2', '', titleText));
      if (subtitleText) left.append(el('p', 'studio-note', subtitleText));
      const closeBtn = el('button', 'studio-btn', '✕ Kapat');
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', () => dlg.close());
      head.append(left, closeBtn);
      dlg.append(head);
    }

    // 3D ve 2D sahneden damlalık / nesneye ata yakalayıcı
    let pendingScenePickAction = null;
    if (app.scene3d) {
      app.scene3d.onModulePicked = (modId) => {
        if (!pendingScenePickAction) return false;
        const fn = pendingScenePickAction;
        pendingScenePickAction = null;
        D.body.classList.remove('pro-eyedropper-cursor');
        fn(modId);
        return true;
      };
    }

    // ==========================================================================
    // 1. + YENİ BOŞ SAYFA & HIZLI ODA ÖLÇÜSÜ MODALI (1 TIKLA ERİŞİM)
    // ==========================================================================
    function openQuickBlankPage() {
      const dlg = ensureDialog('studio-blank-page-dialog', false);
      dialogHeader(
        dlg,
        'Yeni Boş Sayfa & Hızlı Ölçü Girişi',
        'Tek tıkla tamamen boş çizim sayfası açabilir veya istediğiniz birimde (cm / mm / m) oda ölçülerini girerek hemen başlayabilirsiniz.'
      );

      let unit = store.ui.displayUnit || 'cm';
      let mode = 'measured_room'; // 'pure_blank' | 'measured_room'

      const modeRow = el('div', 'pro-segmented-bar');
      const btnMeasured = el('button', 'studio-btn active', '📐 Ölçülü Boş Oda (4 Duvar)');
      const btnPure = el('button', 'studio-btn', '📄 Tam Boş Tuval (0 Duvar — Serbest Çizim)');
      btnMeasured.type = 'button';
      btnPure.type = 'button';
      modeRow.append(btnMeasured, btnPure);
      dlg.append(modeRow);

      const bodyWrap = el('div', 'pro-dlg-section');
      dlg.append(bodyWrap);

      const presets = [
        { label: 'Standart Mutfak (380×300)', wMm: 3800, dMm: 3000, hMm: 2700 },
        { label: 'Geniş L/U Mutfak (440×340)', wMm: 4400, dMm: 3400, hMm: 2750 },
        { label: 'Kompakt Mutfak (300×240)', wMm: 3000, dMm: 2400, hMm: 2650 },
        { label: 'Banyo (240×200)', wMm: 2400, dMm: 2000, hMm: 2650 },
        { label: 'Giyinme Odası (320×240)', wMm: 3200, dMm: 2400, hMm: 2700 }
      ];

      let stateMm = { name: 'Yeni Tasarım', w: 3800, d: 3000, h: 2700, t: 150, addOpeningsMep: false, appendRoom: false };

      function renderBody() {
        bodyWrap.replaceChildren();
        btnMeasured.classList.toggle('active', mode === 'measured_room');
        btnPure.classList.toggle('active', mode === 'pure_blank');

        const nameField = el('label', 'prop-field', 'Sayfa / Proje Adı');
        const nameInp = el('input', 'studio-search');
        nameInp.value = stateMm.name;
        nameInp.addEventListener('input', () => { stateMm.name = nameInp.value; });
        nameField.append(nameInp);
        bodyWrap.append(nameField);

        if (mode === 'pure_blank') {
          const info = el('div', 'pro-callout-card');
          info.innerHTML = '<strong>Tam Boş Çizim Tuvali:</strong> Sahnede hiçbir duvar veya mobilya olmadan sıfırdan başlar. <b>Duvar (W)</b>, <b>Dikdörtgen</b>, <b>Çizgi</b> veya alt sağdaki <b>Ölçüler (VCB)</b> kutusuyla serbestçe çizim yapabilirsiniz.';
          bodyWrap.append(info);
          return;
        }

        // Birim seçici + hazır oda butonları
        const unitBar = el('div', 'pro-unit-row');
        unitBar.append(el('strong', '', 'Ölçü Birimi:'));
        for (const u of ['cm', 'mm', 'm']) {
          const ub = el('button', 'studio-btn' + (unit === u ? ' active' : ''), u.toUpperCase());
          ub.type = 'button';
          ub.addEventListener('click', () => {
            unit = u;
            store.setUI({ displayUnit: u }, 'unit_changed');
            renderBody();
          });
          unitBar.append(ub);
        }
        bodyWrap.append(unitBar);

        const presetRow = el('div', 'pro-chip-row');
        for (const pr of presets) {
          const pb = el('button', 'studio-btn pro-chip-btn', pr.label);
          pb.type = 'button';
          pb.addEventListener('click', () => {
            stateMm.w = pr.wMm;
            stateMm.d = pr.dMm;
            stateMm.h = pr.hMm;
            stateMm.name = pr.label.split(' (')[0];
            renderBody();
          });
          presetRow.append(pb);
        }
        bodyWrap.append(presetRow);

        const grid = el('div', 'studio-edit-grid');
        const makeDimInput = (key, label) => {
          const wrap = el('label', 'prop-field', `${label} (${unit})`);
          const inp = el('input', 'studio-search');
          inp.type = 'number';
          inp.step = unit === 'm' ? '0.01' : (unit === 'cm' ? '0.5' : '1');
          inp.value = S.toDisplayUnit(stateMm[key], unit);
          inp.addEventListener('input', () => {
            const mm = S.fromDisplayUnit(inp.value, unit);
            if (Number.isFinite(mm) && mm > 0) stateMm[key] = mm;
          });
          wrap.append(inp);
          grid.append(wrap);
        };
        makeDimInput('w', 'İç Genişlik — En');
        makeDimInput('d', 'İç Derinlik — Boy');
        makeDimInput('h', 'Net Tavan Yüksekliği');
        makeDimInput('t', 'Duvar Kalınlığı');
        bodyWrap.append(grid);

        const chkWrap = el('div', 'pro-check-stack');
        const lblMep = el('label', 'pro-check-item');
        const chkMep = el('input');
        chkMep.type = 'checkbox';
        chkMep.checked = stateMm.addOpeningsMep;
        chkMep.addEventListener('change', () => { stateMm.addOpeningsMep = chkMep.checked; });
        lblMep.append(chkMep, el('span', '', 'Kapı, Pencere ve ADeko Tesisat Referanslarını (Atık Su + Baca) otomatik yerleştir'));

        const lblApp = el('label', 'pro-check-item');
        const chkApp = el('input');
        chkApp.type = 'checkbox';
        chkApp.checked = stateMm.appendRoom;
        chkApp.addEventListener('change', () => { stateMm.appendRoom = chkApp.checked; });
        lblApp.append(chkApp, el('span', '', 'Mevcut sayfayı silmeden yanına yeni mahal olarak ekle'));

        chkWrap.append(lblMep, lblApp);
        bodyWrap.append(chkWrap);
      }

      btnMeasured.addEventListener('click', () => { mode = 'measured_room'; renderBody(); });
      btnPure.addEventListener('click', () => { mode = 'pure_blank'; renderBody(); });

      const errNote = el('p', 'studio-note pro-err-text');
      const foot = el('div', 'pro-dlg-foot');
      const cancelB = el('button', 'studio-btn', 'Vazgeç');
      cancelB.type = 'button';
      cancelB.addEventListener('click', () => dlg.close());

      const createB = el('button', 'studio-primary', '✨ Yeni Sayfayı Aç');
      createB.type = 'button';
      createB.addEventListener('click', () => {
        try {
          errNote.textContent = '';
          if (mode === 'pure_blank') {
            const p = global.ADekoWizards.buildHomeDemo();
            for (const k of ['walls', 'openings', 'columns', 'mepPoints', 'modules', 'dimensions', 'cadEntities', 'solids', 'lights', 'workItems', 'guides']) {
              p[k] = [];
            }
            p.roomMeta = {};
            delete p.commercial;
            delete p.operations;
            delete p.detachedRoomMeta;
            p.meta.name = (stateMm.name || 'Yeni Boş Sayfa').trim();
            store.loadProjectObject(p);
            app.setViewMode('2d');
            app.canvas2d?.fitView();
            dlg.close();
            app.toast('Tam boş çizim sayfası açıldı — Duvar (W) veya Dikdörtgen ile başlayabilirsiniz.');
            return;
          }

          if (stateMm.w < 300 || stateMm.d < 300 || stateMm.h < 500 || stateMm.t < 30) {
            throw new Error('Lütfen geçerli oda ölçüleri girin (en az 30×30 cm).');
          }
          const proj = global.ADekoWizards.buildEmptyRoomProject({
            name: (stateMm.name || 'Yeni Oda').trim(),
            width: stateMm.w,
            depth: stateMm.d,
            height: stateMm.h,
            thickness: stateMm.t
          });
          if (stateMm.addOpeningsMep && proj.walls.length === 4) {
            const [d1, d2, d3] = proj.walls;
            const winW = Math.min(1200, Math.max(500, Math.round(stateMm.w * 0.34)));
            const winOff = Math.round(stateMm.w * 0.5 - winW / 2 + stateMm.t / 2);
            proj.openings.push(
              { id: global.ADekoWizards.uid('op'), wallId: d1.id, type: 'window', offsetMm: winOff, widthMm: winW, heightMm: 1250, sillMm: 950, label: 'Pencere' },
              { id: global.ADekoWizards.uid('op'), wallId: d3.id, type: 'door', offsetMm: Math.max(150, Math.round(stateMm.w * 0.2)), widthMm: Math.min(900, Math.round(stateMm.w * 0.45)), heightMm: 2100, sillMm: 0, label: 'Oda Kapısı' }
            );
            proj.mepPoints.push(
              { id: global.ADekoWizards.uid('mep'), wallId: d1.id, type: 'water', offsetMm: Math.round(winOff + winW / 2), zMm: 520, label: 'Gelen/Giden Atık Su (Pencere Aksı)' },
              { id: global.ADekoWizards.uid('mep'), wallId: d2.id, type: 'flue', offsetMm: Math.round(stateMm.d * 0.55), zMm: 2150, label: 'Baca (Davlumbaz Aksı)' }
            );
          }

          if (stateMm.appendRoom && store.project.walls.length) {
            const dx = Math.max(...store.project.walls.map((w) => Math.max(w.x1, w.x2) + (w.thickness || 150) / 2))
              - Math.min(...proj.walls.map((w) => Math.min(w.x1, w.x2) - (w.thickness || 150) / 2)) + 600;
            store.mutate((cur) => {
              for (const w of proj.walls) {
                w.x1 += dx; w.x2 += dx;
                cur.walls.push(w);
              }
              for (const op of proj.openings) cur.openings.push(op);
              for (const mp of proj.mepPoints) cur.mepPoints.push(mp);
            }, { reason: 'quick_room_appended' });
          } else {
            store.loadProjectObject(proj);
          }
          app.setViewMode('2d');
          app.canvas2d?.fitView();
          app.scene3d?.setCameraPreset('iso');
          dlg.close();
          app.toast(`Yeni sayfa hazır (${S.formatLength(stateMm.w, unit)} × ${S.formatLength(stateMm.d, unit)})`);
        } catch (err) {
          errNote.textContent = err.message;
        }
      });

      foot.append(cancelB, createB);
      dlg.append(errNote, foot);
      renderBody();
      if (!dlg.open) dlg.showModal();
    }

    // ==========================================================================
    // 2. ADEKO 22 GÖVDE & ARKALIK AYARLARI (KANALLI / FATURALI / ÇAKMA)
    // ==========================================================================
    function openCarcassConfigurator() {
      let mod = store.ui.selectedType === 'module' ? store.getSelectedEntity() : null;
      if (!mod) {
        mod = (store.project.modules || []).find((m) => !m.isDecor && !m.isStandaloneAppliance) || null;
        if (mod) store.select('module', mod.id);
      }
      if (!mod || mod.isDecor || mod.isStandaloneAppliance) {
        app.toast('Gövde ve arkalık ayarı için sahnede en az bir dolap modülü bulunmalıdır.');
        return;
      }

      const dlg = ensureDialog('studio-adeko22-carcass', true);
      dialogHeader(
        dlg,
        `ADeko 22 Gövde & Arkalık Yapılandırma — ${mod.code} (${mod.name})`,
        'Kanallı, Faturalı veya Çakma arkalık seçimi; Üst/Alt birleşim, Pl. ayak ve Minifiks adım (e) ayarları 2D plan kesitini, 3D karkası, kesim listesini ve CNC kanal/delik kodlarını anında günceller.'
      );

      const unit = store.ui.displayUnit || 'cm';
      const draftMod = JSON.parse(JSON.stringify(mod));
      draftMod.carcassConfig = S.normalizeCarcassConfig(draftMod, store.project.companySettings);

      const layout = el('div', 'pro-carcass-layout');
      const leftCol = el('div', 'pro-carcass-col');
      const midCol = el('div', 'pro-carcass-center');
      const rightCol = el('div', 'pro-carcass-col');
      layout.append(leftCol, midCol, rightCol);
      dlg.append(layout);

      const forms = [
        { id: 'rect', label: 'Standart Dikdörtgen Gövde' },
        { id: 'corner_l', label: '90° L-Köşe Gövde' },
        { id: 'angled_45', label: '45° Açılı Köşe Gövde' },
        { id: 'chamfer_front', label: 'Ön Pahlı / Eğik Gövde' }
      ];

      const backTypes = [
        { id: 'kanalli', label: 'Kanallı (Freze Kanalda)', desc: '0.8 cm arkalık yan dikme kanalına girer (D = 1.6 cm içerlek)' },
        { id: 'faturali', label: 'Faturalı (L-Faturada)', desc: '0.8×0.8 cm arka iç L-faturaya sıfır oturur' },
        { id: 'cakma', label: 'Çakma (Arkadan Çakma)', desc: 'Arka cumbalara dıştan tam boy çakılır (kanalsız)' },
        { id: 'yok', label: 'Arkalıksız (Açık)', desc: 'Evye / ankastre havalandırmalı açık gövde' }
      ];

      const joineryOpts = [
        { id: 'SIDE_OVER_TOP', label: 'Yan Dikmeler Tam Boy (Tabla Arada)' },
        { id: 'TOP_OVER_SIDE', label: 'Tabla Yan Dikmelere Biner' },
        { id: 'MITER_45', label: '45° Gönye Birleşim' }
      ];

      function renderCarcassSVG(cg) {
        const cfg = cg.cfg;
        // Üstten büyütülmüş ADeko 22 arka köşe kesit diyagramı + tam dolap şeması
        const insetPx = cfg.backType === 'kanalli' ? Math.min(48, Math.round(cfg.backInsetMm * 1.8)) : 0;
        const groovePx = (cfg.backType === 'kanalli' || cfg.backType === 'faturali') ? Math.min(16, Math.round(cfg.backGrooveMm * 1.4)) : 0;
        const backThickPx = 12;
        const sideThickPx = 28;

        let backRectSvg = '';
        if (cfg.backType === 'kanalli') {
          backRectSvg = `<rect x="${70 + sideThickPx - groovePx}" y="${42 + insetPx}" width="${220 - 2 * sideThickPx + 2 * groovePx}" height="${backThickPx}" fill="#9333EA" fill-opacity="0.82" stroke="#581C87" stroke-width="1.6" />
            <line x1="52" y1="42" x2="52" y2="${42 + insetPx}" stroke="#DC2626" stroke-width="1.5" />
            <text x="46" y="${44 + insetPx / 2}" font-size="10" font-weight="700" text-anchor="end" fill="#DC2626">D=${(cfg.backInsetMm / 10).toFixed(1)}cm</text>`;
        } else if (cfg.backType === 'faturali') {
          backRectSvg = `<rect x="${70 + sideThickPx - groovePx}" y="42" width="${220 - 2 * sideThickPx + 2 * groovePx}" height="${backThickPx}" fill="#9333EA" fill-opacity="0.82" stroke="#581C87" stroke-width="1.6" />`;
        } else if (cfg.backType === 'cakma') {
          backRectSvg = `<rect x="70" y="30" width="220" height="${backThickPx}" fill="#9333EA" fill-opacity="0.82" stroke="#581C87" stroke-width="1.6" />`;
        }

        const legsSvg = cfg.hasLegs
          ? `<circle cx="106" cy="76" r="11" fill="none" stroke="#475569" stroke-width="1.6" stroke-dasharray="3,2"/>
             <circle cx="254" cy="76" r="11" fill="none" stroke="#475569" stroke-width="1.6" stroke-dasharray="3,2"/>
             <circle cx="106" cy="184" r="11" fill="none" stroke="#475569" stroke-width="1.6" stroke-dasharray="3,2"/>
             <circle cx="254" cy="184" r="11" fill="none" stroke="#475569" stroke-width="1.6" stroke-dasharray="3,2"/>`
          : '';

        return `
          <svg viewBox="0 0 360 245" style="width:100%;max-height:235px;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:10px">
            <text x="180" y="18" font-size="11" font-weight="700" text-anchor="middle" fill="#1E293B">2D Üst Plan Kesiti · ${esc(cfg.backType.toUpperCase())} ARKALIK</text>
            <!-- Sol ve Sağ Yan Dikmeler (18mm) -->
            <rect x="70" y="42" width="${sideThickPx}" height="168" fill="#E2E8F0" stroke="#1E293B" stroke-width="1.8" />
            <rect x="${290 - sideThickPx}" y="42" width="${sideThickPx}" height="168" fill="#E2E8F0" stroke="#1E293B" stroke-width="1.8" />
            <!-- Ön Kapak Hattı -->
            <rect x="71" y="212" width="218" height="10" rx="2" fill="#CBD5E1" stroke="#0F172A" stroke-width="1.4" />
            ${legsSvg}
            ${backRectSvg}
            <!-- Ölçü Etiketleri -->
            <text x="180" y="238" font-size="11" font-weight="700" text-anchor="middle" fill="#1F6B5C">Genişlik: ${S.formatLength(cg.W, unit)} · İç: ${S.formatLength(cg.innerW, unit)}</text>
            <text x="304" y="128" font-size="10.5" font-weight="700" fill="#1E40AF">Derinlik: ${S.formatLength(cg.D, unit)}</text>
            <text x="304" y="144" font-size="10" fill="#6D28D9">Arkalık: ${cg.backW}×${cg.backH} mm</text>
            <text x="304" y="160" font-size="10" fill="#475569">Raf Der.: ${cg.shelfDepth} mm</text>
          </svg>
        `;
      }

      function renderAll() {
        const cg = S.computeCarcassGeometry(draftMod, store.project.companySettings);
        const cfg = draftMod.carcassConfig;

        // Sol Sütun: Gövde Formu & Ana Ebatlar
        leftCol.replaceChildren(el('h3', 'pro-sec-h3', '1. Gövde Formu & Ebatlar'));
        for (const f of forms) {
          const b = el('button', 'studio-btn studio-full' + (cfg.bodyForm === f.id ? ' active' : ''), f.label);
          b.type = 'button';
          b.addEventListener('click', () => { cfg.bodyForm = f.id; renderAll(); });
          leftCol.append(b);
        }

        const dimBox = el('div', 'pro-dim-stack');
        for (const [k, label] of [['w', 'Genişlik (En)'], ['h', 'Yükseklik (Boy)'], ['d', 'Derinlik (Depth)']]) {
          const fld = el('label', 'prop-field', `${label} (${unit})`);
          const inp = el('input', 'studio-search');
          inp.type = 'number';
          inp.step = unit === 'cm' ? '0.5' : '1';
          inp.value = S.toDisplayUnit(draftMod[k], unit);
          inp.addEventListener('change', () => {
            const mm = S.fromDisplayUnit(inp.value, unit);
            if (Number.isFinite(mm) && mm >= 150 && mm <= 3200) {
              draftMod[k] = mm;
              renderAll();
            }
          });
          fld.append(inp);
          dimBox.append(fld);
        }
        leftCol.append(dimBox);

        // Orta Sütun: Canlı Kesit SVG + Arkalık Seçim Kartları + Canlı Kesim Özeti
        midCol.replaceChildren(el('h3', 'pro-sec-h3', '2. Arkalık Ayarları & Canlı Kesit'));
        const svgWrap = el('div');
        svgWrap.innerHTML = renderCarcassSVG(cg);
        midCol.append(svgWrap);

        const btGrid = el('div', 'studio-edit-grid');
        for (const bt of backTypes) {
          const card = el('button', 'studio-btn pro-choice-card' + (cfg.backType === bt.id ? ' active' : ''));
          card.type = 'button';
          card.append(el('strong', '', bt.label), el('small', '', bt.desc));
          card.addEventListener('click', () => {
            cfg.backType = bt.id;
            draftMod.hasBack = bt.id !== 'yok';
            if (bt.id === 'kanalli' && !cfg.backInsetMm) cfg.backInsetMm = 16;
            if ((bt.id === 'kanalli' || bt.id === 'faturali') && !cfg.backGrooveMm) cfg.backGrooveMm = 8;
            renderAll();
          });
          btGrid.append(card);
        }
        midCol.append(btGrid);

        if (cfg.backType === 'kanalli' || cfg.backType === 'faturali') {
          const subGrid = el('div', 'studio-edit-grid');
          if (cfg.backType === 'kanalli') {
            const fInset = el('label', 'prop-field', 'Arka İçerlek Mesafesi D (mm)');
            const iInset = el('input', 'studio-search');
            iInset.type = 'number'; iInset.min = '8'; iInset.max = '45'; iInset.value = cfg.backInsetMm;
            iInset.addEventListener('change', () => { cfg.backInsetMm = Math.max(8, Math.min(45, Number(iInset.value) || 16)); renderAll(); });
            fInset.append(iInset);
            subGrid.append(fInset);
          }
          const fGrv = el('label', 'prop-field', 'Kanal / Fatura Derinliği (mm)');
          const iGrv = el('input', 'studio-search');
          iGrv.type = 'number'; iGrv.min = '4'; iGrv.max = '14'; iGrv.value = cfg.backGrooveMm;
          iGrv.addEventListener('change', () => { cfg.backGrooveMm = Math.max(4, Math.min(14, Number(iGrv.value) || 8)); renderAll(); });
          fGrv.append(iGrv);
          subGrid.append(fGrv);
          midCol.append(subGrid);
        }

        // Sağ Sütun: Üst/Alt Birleşim, Pl. Ayak, Panel Kalınlığı ve Bağlayıcı (Minifiks e adımı)
        rightCol.replaceChildren(el('h3', 'pro-sec-h3', '3. Birleşim, Ayak & Bağlayıcı'));
        const makeSel = (label, cur, list, onChg) => {
          const fld = el('label', 'prop-field', label);
          const sel = el('select', 'studio-search');
          for (const it of list) {
            const o = el('option', '', it.label);
            o.value = it.id;
            sel.append(o);
          }
          sel.value = cur;
          sel.addEventListener('change', () => { onChg(sel.value); renderAll(); });
          fld.append(sel);
          rightCol.append(fld);
        };

        makeSel('Üst Birleşim', cfg.topJoinery, joineryOpts, (v) => { cfg.topJoinery = v; });
        makeSel('Alt Birleşim', cfg.bottomJoinery, joineryOpts, (v) => { cfg.bottomJoinery = v; });

        const legRow = el('div', 'studio-edit-grid');
        const legToggle = el('label', 'prop-field', 'Pl. Ayak');
        const legSel = el('select', 'studio-search');
        legSel.innerHTML = '<option value="1">Var (4/6 Ayak)</option><option value="0">Yok</option>';
        legSel.value = cfg.hasLegs ? '1' : '0';
        legSel.addEventListener('change', () => { cfg.hasLegs = legSel.value === '1'; renderAll(); });
        legToggle.append(legSel);

        const legH = el('label', 'prop-field', 'Ayak Yüksekliği (mm)');
        const legHInp = el('input', 'studio-search');
        legHInp.type = 'number'; legHInp.value = cfg.legHeightMm;
        legHInp.addEventListener('change', () => { cfg.legHeightMm = Math.max(0, Number(legHInp.value) || 100); renderAll(); });
        legH.append(legHInp);
        legRow.append(legToggle, legH);
        rightCol.append(legRow);

        const boardRow = el('div', 'studio-edit-grid');
        const fBt = el('label', 'prop-field', 'Panel Kalınlığı (mm)');
        const iBt = el('input', 'studio-search');
        iBt.type = 'number'; iBt.min = '12'; iBt.max = '36'; iBt.value = cfg.boardThickMm;
        iBt.addEventListener('change', () => { cfg.boardThickMm = Math.max(12, Math.min(36, Number(iBt.value) || 18)); renderAll(); });
        fBt.append(iBt);

        const fStepE = el('label', 'prop-field', 'Bağlayıcı Adımı e (mm)');
        const iStepE = el('input', 'studio-search');
        iStepE.type = 'number'; iStepE.min = '50'; iStepE.max = '400'; iStepE.value = cfg.cncVars.e;
        iStepE.addEventListener('change', () => { cfg.cncVars.e = Math.max(50, Math.min(400, Number(iStepE.value) || 150)); renderAll(); });
        fStepE.append(iStepE);
        boardRow.append(fBt, fStepE);
        rightCol.append(boardRow);

        const summary = el('div', 'pro-callout-card');
        summary.innerHTML = `<strong>Hesaplanan Karkas Özeti:</strong><br>
          • Yan Dikmeler: <b>${cg.sideH} × ${cg.bodyD} × ${cg.T} mm</b> (2 ad)<br>
          • Üst / Alt Tabla: <b>${cg.topW} / ${cg.bottomW} × ${cg.bodyD} mm</b><br>
          • Arkalık: <b>${cfg.backType === 'yok' ? 'Yok' : `${cg.backH} × ${cg.backW} × ${cg.BT} mm`}</b><br>
          • Bağlayıcı: Köşe başına <b>${cg.connectorsPerJoint} adet</b> (${cfg.connectorType.toUpperCase()})`;
        rightCol.append(summary);
      }

      const foot = el('div', 'pro-dlg-foot');
      const btnApplyOne = el('button', 'studio-primary', '✓ Seçili Modüle Uygula');
      btnApplyOne.type = 'button';
      btnApplyOne.addEventListener('click', () => {
        store.mutate((proj) => {
          const target = (proj.modules || []).find((m) => m.id === mod.id);
          if (!target) return;
          target.w = draftMod.w;
          target.h = draftMod.h;
          target.d = draftMod.d;
          target.hasBack = draftMod.carcassConfig.backType !== 'yok';
          target.hasPlinth = draftMod.carcassConfig.hasLegs;
          target.carcassConfig = JSON.parse(JSON.stringify(draftMod.carcassConfig));
        }, { reason: 'adeko22_carcass_single' });
        dlg.close();
        app.toast(`${mod.code}: ADeko 22 Gövde & ${draftMod.carcassConfig.backType.toUpperCase()} arkalık uygulandı.`);
      });

      const btnApplyAll = el('button', 'studio-btn studio-btn-featured', 'Tüm Dolaplara Uygula (Proje Geneli)');
      btnApplyAll.type = 'button';
      btnApplyAll.addEventListener('click', () => {
        let count = 0;
        store.mutate((proj) => {
          for (const m of proj.modules || []) {
            if (m.isDecor || m.isStandaloneAppliance) continue;
            const clonedCfg = JSON.parse(JSON.stringify(draftMod.carcassConfig));
            if (m.appliance === 'sink') clonedCfg.backType = 'yok';
            m.hasBack = clonedCfg.backType !== 'yok';
            if (m.category === 'base') m.hasPlinth = clonedCfg.hasLegs;
            m.carcassConfig = clonedCfg;
            count++;
          }
        }, { reason: 'adeko22_carcass_all' });
        dlg.close();
        app.toast(`${count} dolaba ADeko 22 ${draftMod.carcassConfig.backType.toUpperCase()} arkalık ve birleşim kuralı uygulandı.`);
      });

      foot.append(btnApplyAll, btnApplyOne);
      dlg.append(foot);
      renderAll();
      if (!dlg.open) dlg.showModal();
    }

    // ==========================================================================
    // 3. ADEKO 17 OTOMATİK MUTFAK PARAMETRELERİ & ALTERNATİF YERLEŞİM DÖNGÜSÜ
    // ==========================================================================
    function openAutoKitchenDialog() {
      const dlg = ensureDialog('studio-adeko17-autokitchen', true);
      dialogHeader(
        dlg,
        'ADeko 17 Otomatik Mutfak Parametreleri & Alternatif Seçici',
        'Duvarlardaki Atık Su (veya pencere merkezi) ile Baca/Doğalgaz noktalarını referans alarak çalışma üçgeni kurar. "Sonraki Alternatif" ile yerleşimler arasında canlı geçiş yapabilirsiniz.'
      );

      const params = Object.assign({}, S.DEFAULT_AUTO_KITCHEN_PARAMS);
      let alternatives = [];
      let altIndex = 0;
      const backupModules = JSON.parse(JSON.stringify(store.project.modules || []));
      let committed = false;

      const waterCount = (store.project.mepPoints || []).filter((m) => m.type === 'water').length;
      const flueCount = (store.project.mepPoints || []).filter((m) => m.type === 'flue' || m.type === 'gas').length;
      const winCount = (store.project.openings || []).filter((o) => o.type === 'window').length;

      const mepBanner = el('div', 'pro-callout-card');
      mepBanner.innerHTML = `<strong>Algılanan Mimari & Tesisat Referansları:</strong>
        Duvar: <b>${(store.project.walls || []).length}</b> ·
        Atık Su: <b>${waterCount ? waterCount + ' nokta' : (winCount ? 'Pencere merkezi referanslı' : 'Otomatik')}</b> ·
        Baca / Gaz: <b>${flueCount ? flueCount + ' nokta' : 'Otomatik'}</b>`;
      dlg.append(mepBanner);

      const grid = el('div', 'studio-edit-grid');

      // Sol: Görsel Cephe Kuralları SVG + Buzdolabı Ayarları
      const leftPane = el('div', 'pro-dlg-section');
      leftPane.innerHTML = `
        <svg viewBox="0 0 340 155" style="width:100%;background:#F8FAFC;border:1px solid #CBD5E1;border-radius:9px;margin-bottom:8px">
          <!-- Üst dolaplar + Davlumbaz + Baca -->
          <rect x="20" y="22" width="52" height="112" fill="#CBD5E1" stroke="#334155" stroke-width="1.5"/>
          <text x="46" y="80" font-size="10" font-weight="700" text-anchor="middle" fill="#0F172A">BZD</text>
          <rect x="78" y="24" width="76" height="40" fill="#E6F3EE" stroke="#1F6B5C" stroke-width="1.4"/>
          <text x="116" y="47" font-size="9.5" font-weight="700" text-anchor="middle" fill="#1F6B5C">ÜST / KALKAR</text>
          <rect x="236" y="14" width="16" height="24" fill="#7C3AED"/>
          <path d="M222 54 L266 54 L254 38 L234 38 Z" fill="#64748B"/>
          <text x="244" y="11" font-size="8.5" font-weight="700" text-anchor="middle" fill="#6D28D9">BACA</text>
          <!-- Alt dolaplar: Evye (Su) --- Mesafe --- Ocak -->
          <rect x="78" y="88" width="56" height="46" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
          <text x="106" y="114" font-size="9.5" font-weight="700" text-anchor="middle" fill="#0369A1">EVYE (SU)</text>
          <rect x="136" y="88" width="78" height="46" fill="#FEF3C7" stroke="#B45309" stroke-width="1.4"/>
          <text x="175" y="114" font-size="9" font-weight="700" text-anchor="middle" fill="#92400E">HAZIRLIK ≥60cm</text>
          <rect x="216" y="88" width="56" height="46" fill="#FEE2E2" stroke="#DC2626" stroke-width="1.5"/>
          <text x="244" y="114" font-size="9.5" font-weight="700" text-anchor="middle" fill="#B91C1C">OCAK/FIRIN</text>
          <rect x="274" y="88" width="46" height="46" fill="#F1F5F9" stroke="#475569" stroke-width="1.4"/>
          <line x1="76" y1="85" x2="322" y2="85" stroke="#0F766E" stroke-width="3"/>
        </svg>
      `;

      const fChk = el('label', 'pro-check-item');
      const fInp = el('input'); fInp.type = 'checkbox'; fInp.checked = params.includeFridge;
      fInp.addEventListener('change', () => { params.includeFridge = fInp.checked; recomputeAlts(); });
      fChk.append(fInp, el('span', '', 'Buzdolabı Kabini Ekle (BZD)'));
      leftPane.append(fChk);

      const fRow = el('div', 'studio-edit-grid');
      const fwFld = el('label', 'prop-field', 'Buzdolabı Genişliği (mm)');
      const fwInp = el('input', 'studio-search'); fwInp.type = 'number'; fwInp.value = params.fridgeWidthMm;
      fwInp.addEventListener('change', () => { params.fridgeWidthMm = Math.max(600, Math.min(1000, Number(fwInp.value) || 800)); recomputeAlts(); });
      fwFld.append(fwInp);

      const fsFld = el('label', 'prop-field', 'Yerleşim Konumu');
      const fsSel = el('select', 'studio-search');
      fsSel.innerHTML = '<option value="auto">Otomatik</option><option value="left">Sol Baş</option><option value="right">Sağ Baş</option>';
      fsSel.value = params.fridgeSide;
      fsSel.addEventListener('change', () => { params.fridgeSide = fsSel.value; recomputeAlts(); });
      fsFld.append(fsSel);
      fRow.append(fwFld, fsFld);
      leftPane.append(fRow);

      // Sağ: Tamamlayıcı Elemanlar & Boşluk Parametreleri
      const rightPane = el('div', 'pro-dlg-section');
      rightPane.append(el('h3', 'pro-sec-h3', 'Yerleştirilecek Tamamlayıcılar'));
      const compDefs = [
        ['autoCountertop', 'Tezgah (Otomatik Kesim & Evye/Ocak Eviyesi)'],
        ['autoPlinth', 'Baza Profili'],
        ['autoCrown', 'Üst Dolap Taç Profili'],
        ['autoBacksplash', 'Tezgah Arası Seramik'],
        ['underCabinetLed', 'Dolap Altı Işık Bandı (LED)'],
        ['includeAppliances', 'Ankastre Bulaşık Makinesi & Davlumbaz']
      ];
      for (const [key, label] of compDefs) {
        const row = el('label', 'pro-check-item');
        const chk = el('input'); chk.type = 'checkbox'; chk.checked = !!params[key];
        chk.addEventListener('change', () => { params[key] = chk.checked; recomputeAlts(); });
        row.append(chk, el('span', '', label));
        rightPane.append(row);
      }

      const clrRow = el('div', 'studio-edit-grid');
      const c1 = el('label', 'prop-field', 'Kapı/Pencere Yan Boşluğu (mm)');
      const c1Inp = el('input', 'studio-search'); c1Inp.type = 'number'; c1Inp.value = params.doorWindowClearanceMm;
      c1Inp.addEventListener('change', () => { params.doorWindowClearanceMm = Math.max(0, Number(c1Inp.value) || 100); recomputeAlts(); });
      c1.append(c1Inp);

      const c2 = el('label', 'prop-field', 'Min. Evye-Ocak Arası (mm)');
      const c2Inp = el('input', 'studio-search'); c2Inp.type = 'number'; c2Inp.value = params.minSinkStoveDistMm;
      c2Inp.addEventListener('change', () => { params.minSinkStoveDistMm = Math.max(300, Number(c2Inp.value) || 600); recomputeAlts(); });
      c2.append(c2Inp);
      clrRow.append(c1, c2);
      rightPane.append(clrRow);

      grid.append(leftPane, rightPane);
      dlg.append(grid);

      const altStatus = el('div', 'pro-alt-banner');
      dlg.append(altStatus);

      function applyPreviewAlternative(idx) {
        if (!alternatives.length) {
          altStatus.textContent = 'Bu duvar ölçülerinde otomatik yerleşim üretilemedi (en az 160 cm duvar gerekir).';
          return;
        }
        altIndex = ((idx % alternatives.length) + alternatives.length) % alternatives.length;
        const alt = alternatives[altIndex];
        altStatus.innerHTML = `<strong>${esc(alt.title)} (${altIndex + 1} / ${alternatives.length})</strong><br><span>${esc(alt.summary)}</span>`;
        store.mutate((proj) => {
          proj.modules = JSON.parse(JSON.stringify(alt.modules));
          proj.globalStyle.autoCountertop = params.autoCountertop;
          proj.globalStyle.autoPlinth = params.autoPlinth;
          proj.globalStyle.autoCrown = params.autoCrown;
          proj.globalStyle.autoBacksplash = params.autoBacksplash;
          proj.globalStyle.underCabinetLed = params.underCabinetLed;
        }, { history: false, reason: 'autokitchen_preview' });
        app.canvas2d?.fitView();
        app.canvas2d?.requestDraw();
        app.scene3d?.requestRebuild();
      }

      function recomputeAlts() {
        alternatives = S.generateAutoKitchenAlternatives(store.project, params);
        applyPreviewAlternative(0);
      }

      dlg.addEventListener('close', () => {
        if (!committed) {
          store.mutate((proj) => { proj.modules = backupModules; }, { history: false, reason: 'autokitchen_revert' });
        }
      });

      const foot = el('div', 'pro-dlg-foot');
      const btnNextAlt = el('button', 'studio-btn studio-btn-featured', '↻ Sonraki Alternatif Yerleşim (Hayır / Değiştir)');
      btnNextAlt.type = 'button';
      btnNextAlt.addEventListener('click', () => applyPreviewAlternative(altIndex + 1));

      const btnCancel = el('button', 'studio-btn', 'İptal (Eski Haline Dön)');
      btnCancel.type = 'button';
      btnCancel.addEventListener('click', () => dlg.close());

      const btnAccept = el('button', 'studio-primary', '✓ Bu Yerleşimi Onayla (Evet)');
      btnAccept.type = 'button';
      btnAccept.addEventListener('click', () => {
        if (!alternatives.length) { dlg.close(); return; }
        const chosen = alternatives[altIndex];
        // Önce yedeği koyup tek temiz undo kaydıyla seçimi işle
        store.mutate((proj) => { proj.modules = backupModules; }, { history: false, reason: 'autokitchen_prep' });
        store.mutate((proj) => {
          proj.modules = JSON.parse(JSON.stringify(chosen.modules));
          proj.globalStyle.autoCountertop = params.autoCountertop;
          proj.globalStyle.autoPlinth = params.autoPlinth;
          proj.globalStyle.autoCrown = params.autoCrown;
          proj.globalStyle.autoBacksplash = params.autoBacksplash;
          proj.globalStyle.underCabinetLed = params.underCabinetLed;
        }, { history: true, reason: 'autokitchen_committed' });
        committed = true;
        dlg.close();
        app.toast(`${chosen.title} onaylandı (${chosen.modules.length} modül).`);
      });

      foot.append(btnCancel, btnNextAlt, btnAccept);
      dlg.append(foot);
      recomputeAlts();
      if (!dlg.open) dlg.showModal();
    }

    // ==========================================================================
    // 4. ADEKO 17 MALZEME, KAPAK & KULP YÖNETİCİSİ (KATMANA ATA / NESNEYE ATA)
    // ==========================================================================
    function openMaterialManager() {
      const dlg = ensureDialog('studio-adeko17-materials', true);
      dialogHeader(
        dlg,
        'ADeko 17 Malzeme, Kapak & Kulp Yöneticisi',
        '"Katmana Ata" tüm projedeki ilgili katmanı tek tıkla günceller; "Nesneye Ata" yalnızca seçili dolaba özel malzeme/kapak atar; "Sahneden Seç" tıkladığınız dolabın malzemesini kopyalar.'
      );

      const M = global.ADekoMaterials;
      let activeTab = 'door_color'; // 'door_color' | 'door_style' | 'body' | 'handle' | 'counter' | 'floor'
      let assignScope = store.ui.materialAssignScope || 'layer'; // 'layer' | 'object'
      let query = '';

      const topControls = el('div', 'pro-mat-toolbar');
      const scopeGroup = el('div', 'pro-segmented-bar');
      const btnLayer = el('button', 'studio-btn' + (assignScope === 'layer' ? ' active' : ''), '🗂 Katmana Ata (Tüm Proje)');
      const btnObj = el('button', 'studio-btn' + (assignScope === 'object' ? ' active' : ''), '🎯 Nesneye Ata (Seçili Dolap)');
      const btnPick = el('button', 'studio-btn studio-btn-featured', '🧪 Sahneden Seç (Damlalık)');
      btnLayer.type = 'button'; btnObj.type = 'button'; btnPick.type = 'button';

      btnLayer.addEventListener('click', () => { assignScope = 'layer'; store.ui.materialAssignScope = 'layer'; refresh(); });
      btnObj.addEventListener('click', () => { assignScope = 'object'; store.ui.materialAssignScope = 'object'; refresh(); });
      btnPick.addEventListener('click', () => {
        dlg.close();
        D.body.classList.add('pro-eyedropper-cursor');
        app.setViewMode(store.ui.viewMode === '2d' ? 'split' : store.ui.viewMode);
        app.toast('Damlalık aktif: 3D sahnede malzemesini kopyalamak istediğiniz dolaba tıklayın…');
        pendingScenePickAction = (pickedModId) => {
          const pm = (store.project.modules || []).find((x) => x.id === pickedModId);
          if (!pm) return;
          store.select('module', pm.id);
          app.toast(`${pm.code} malzemesi seçildi (${pm.doorStyleOverride || store.project.globalStyle.doorStyleId})`);
          openMaterialManager();
        };
      });

      scopeGroup.append(btnLayer, btnObj, btnPick);

      const searchInp = el('input', 'studio-search');
      searchInp.type = 'search';
      searchInp.placeholder = 'Üretici, doku veya renk ara (Kastamonu, Meşe, Kaşmir, Lake, Calacatta…)';
      searchInp.addEventListener('input', () => { query = searchInp.value.trim().toLocaleLowerCase('tr'); refresh(); });
      topControls.append(scopeGroup, searchInp);
      dlg.append(topControls);

      const tabBar = el('div', 'pro-segmented-bar');
      const tabs = [
        ['door_color', 'Kapak Rengi / Panel'],
        ['door_style', 'Kapak Modeli (CNC)'],
        ['body', 'Gövde Malzemesi'],
        ['handle', 'Kulp Kütüphanesi'],
        ['counter', 'Tezgah'],
        ['floor', 'Zemin / Duvar']
      ];
      const gridWrap = el('div', 'pro-swatch-grid');
      dlg.append(tabBar, gridWrap);

      function applyMaterialChoice(tab, item) {
        const selMod = store.ui.selectedType === 'module' ? store.getSelectedEntity() : null;
        if (assignScope === 'object' && ['door_color', 'door_style', 'body', 'handle'].includes(tab)) {
          if (!selMod) {
            app.toast('Nesneye atamak için önce bir dolap seçin (veya "Katmana Ata" modunu kullanın).');
            return;
          }
          store.mutate((proj) => {
            const m = proj.modules.find((x) => x.id === selMod.id);
            if (!m) return;
            m.customColors = Object.assign({}, m.customColors || {});
            if (tab === 'door_color') m.customColors.door = item.color;
            else if (tab === 'door_style') m.doorStyleOverride = item.id;
            else if (tab === 'body') m.customColors.body = item.color;
            else if (tab === 'handle') m.customColors.handle = item.color;
          }, { reason: 'adeko_object_material' });
          app.toast(`${selMod.code}: "${item.name}" yalnızca seçili nesneye atandı.`);
        } else {
          store.mutate((proj) => {
            const gs = proj.globalStyle;
            if (tab === 'door_color') { gs.doorColorId = item.id; if (gs.customColors) delete gs.customColors.door; }
            else if (tab === 'door_style') {
              gs.doorStyleId = item.id;
              for (const m of proj.modules || []) m.doorStyleOverride = null;
            }
            else if (tab === 'body') { gs.bodyMaterialId = item.id; if (gs.customColors) delete gs.customColors.body; }
            else if (tab === 'handle') { gs.handleStyleId = item.id; if (gs.customColors) delete gs.customColors.handle; }
            else if (tab === 'counter') { gs.countertopMaterialId = item.id; if (gs.customColors) delete gs.customColors.counter; }
            else if (tab === 'floor') { gs.floorMaterialId = item.id; if (gs.customColors) delete gs.customColors.floor; }
          }, { reason: 'adeko_layer_material' });
          app.toast(`"${item.name}" proje katmanına atandı.`);
        }
        refresh();
      }

      function refresh() {
        btnLayer.classList.toggle('active', assignScope === 'layer');
        btnObj.classList.toggle('active', assignScope === 'object');
        tabBar.replaceChildren();
        for (const [id, label] of tabs) {
          const tb = el('button', 'studio-btn' + (activeTab === id ? ' active' : ''), label);
          tb.type = 'button';
          tb.addEventListener('click', () => { activeTab = id; refresh(); });
          tabBar.append(tb);
        }

        const gs = store.project.globalStyle || {};
        const sourceMap = {
          door_color: [M.DOOR_COLORS, gs.doorColorId],
          door_style: [M.DOOR_STYLES, gs.doorStyleId],
          body: [M.BODY_MATERIALS, gs.bodyMaterialId],
          handle: [M.HANDLE_STYLES, gs.handleStyleId],
          counter: [M.COUNTERTOP_MATERIALS, gs.countertopMaterialId],
          floor: [M.FLOOR_MATERIALS, gs.floorMaterialId]
        };
        const [items, curId] = sourceMap[activeTab];
        const filtered = (items || []).filter((it) => !query || (it.name + ' ' + it.id).toLocaleLowerCase('tr').includes(query));

        gridWrap.replaceChildren();
        for (const it of filtered) {
          const card = el('button', 'studio-btn pro-swatch-card' + (curId === it.id && assignScope === 'layer' ? ' active' : ''));
          card.type = 'button';
          const chip = el('span', 'pro-color-dot');
          chip.style.background = it.color || '#cbd5e1';
          const title = el('strong', '', it.name);
          const meta = el('small', '', it.m2Price ? `${it.m2Price} TL/m²` : (it.platePrice ? `${it.platePrice} TL/plaka` : (it.mtPrice ? `${it.mtPrice} TL/mt` : 'Standart')));
          card.append(chip, title, meta);
          card.addEventListener('click', () => applyMaterialChoice(activeTab, it));
          gridWrap.append(card);
        }
      }

      refresh();
      if (!dlg.open) dlg.showModal();
    }

    // ==========================================================================
    // 5. adekoCAM ÜRETİM STÜDYOSU (5-SÜTUNLU KANBAN + ÜRÜN / PARÇA / KAPAK)
    // ==========================================================================
    function openAdekoCamStudio(initialSubTab) {
      const dlg = ensureDialog('studio-adekocam-dialog', true);
      dialogHeader(
        dlg,
        'adekoCAM Üretim Stüdyosu — Ürün · Parça · Kapak · Kesim & Barkod Takip',
        '5 aşamalı adekoCAM iş akışı: modül tip doğrulamalı Ürün Arayüzü (CNC a..h delik adımı), hafızalı 4-kenar bantlı Parça Arayüzü, CNC Kapak Arayüzü ve çizgi desenli operatör barkod etiketleri.'
      );

      let subTab = initialSubTab || 'urun'; // 'urun' | 'parca' | 'kapak' | 'kesim_etiket'
      let rememberedEdgeBand = '0.8'; // adekoCAM hafızalı kenar bandı kalınlığı!
      let selectedPartIdx = 0;

      const stages = [
        ['projeler', '1. Projeler [+]'],
        ['kesim', '2. Kesim Planı'],
        ['isler', '3. İşler (Takım Yolu / NC)'],
        ['takip', '4. Takip (Barkod Etiket)'],
        ['bitenler', '5. Bitenler ✓']
      ];

      const kanbanBar = el('div', 'pro-kanban-strip');
      const subNav = el('div', 'pro-segmented-bar');
      const contentBox = el('div', 'pro-cam-body');
      dlg.append(kanbanBar, subNav, contentBox);

      function ensureBatchRows() {
        if (!Array.isArray(store.project.camBatchModules) || !store.project.camBatchModules.length) {
          store.project.camBatchModules = [
            { id: 'bm_1', typeCode: 'A2K', w: 800, h: 720, d: 580, qty: 1, cncE: 150, cncC: 50, backType: 'kanalli' },
            { id: 'bm_2', typeCode: 'AECD', w: 600, h: 720, d: 580, qty: 1, cncE: 150, cncC: 50, backType: 'kanalli' },
            { id: 'bm_3', typeCode: 'E2K', w: 800, h: 720, d: 330, qty: 1, cncE: 150, cncC: 50, backType: 'kanalli' }
          ];
        }
        if (!Array.isArray(store.project.camCustomParts) || !store.project.camCustomParts.length) {
          store.project.camCustomParts = [
            { id: 'cp_1', moduleCode: 'RAF-EK', partName: 'Serbest Raf Tablası', group: 'body', material: 'Beyaz MDFLAM (18mm)', thickness: 18, lengthMm: 764, widthMm: 540, qty: 2, edges: ['0.8', '-', '-', '-'], grainLock: true }
          ];
        }
        if (!Array.isArray(store.project.camDoorOrders) || !store.project.camDoorOrders.length) {
          store.project.camDoorOrders = [
            { id: 'cd_1', modelId: 'KLASIK1', modelName: 'KLASİK 1', widthMm: 397, heightMm: 716, qty: 2, thickness: 18, material: 'İpek Kaşmir Lake (CNC)', grainLock: false }
          ];
        }
      }

      function renderCam() {
        ensureBatchRows();
        const curStage = store.project.camStage || 'projeler';

        kanbanBar.replaceChildren();
        for (const [sid, slabel] of stages) {
          const sb = el('button', 'pro-kanban-step' + (curStage === sid ? ' active' : ''), slabel);
          sb.type = 'button';
          sb.addEventListener('click', () => {
            store.mutate((p) => { p.camStage = sid; }, { history: false, reason: 'cam_stage' });
            if (sid === 'kesim' || sid === 'isler' || sid === 'takip') subTab = 'kesim_etiket';
            renderCam();
          });
          kanbanBar.append(sb);
        }

        subNav.replaceChildren();
        for (const [tid, tlabel] of [
          ['urun', '📦 Ürün Arayüzü (Modül & CNC a..e)'],
          ['parca', '🪵 Parça Arayüzü (Hafızalı 4-Kenar KB)'],
          ['kapak', '🚪 Kapak Arayüzü (CNC Modeller)'],
          ['kesim_etiket', '🏷 Kesim Planı, G-Code & Operatör Barkod']
        ]) {
          const tb = el('button', 'studio-btn' + (subTab === tid ? ' active' : ''), tlabel);
          tb.type = 'button';
          tb.addEventListener('click', () => { subTab = tid; renderCam(); });
          subNav.append(tb);
        }

        contentBox.replaceChildren();

        if (subTab === 'urun') {
          const wrap = el('div', 'pro-cam-split');
          const libCol = el('div', 'pro-cam-lib');
          libCol.append(el('h3', 'pro-sec-h3', 'Parametrik Modül Tipleri'));
          for (const tp of S.ADEKO_TYPE_CODES) {
            const b = el('button', 'studio-btn pro-type-pill', `${tp.code} — ${tp.label}`);
            b.type = 'button';
            b.addEventListener('click', () => {
              store.project.camBatchModules.push({
                id: global.ADekoWizards.uid('bm'),
                typeCode: tp.code,
                w: tp.defaultW,
                h: tp.defaultH,
                d: tp.defaultD,
                qty: 1,
                cncE: 150,
                cncC: 50,
                backType: tp.code === 'EVK' ? 'yok' : 'kanalli'
              });
              renderCam();
            });
            libCol.append(b);
          }

          const tblCol = el('div', 'pro-cam-main');
          tblCol.append(el('p', 'studio-note', 'Tip kodu doğrulandığında yeşil olur. Minifiks adım değişkeni "e" (ör: 150 mm → 100 mm) küçültüldüğünde yan dikme bağlantı delik sayısı otomatik artar.'));

          const tbl = el('table', 'studio-table');
          tbl.innerHTML = '<thead><tr><th>#</th><th>Tip Kodu</th><th>Durum</th><th>En (mm)</th><th>Boy (mm)</th><th>Der. (mm)</th><th>Adet</th><th>Arkalık</th><th>CNC e (mm)</th><th>Delik/Köşe</th><th></th></tr></thead>';
          const tb = el('tbody');
          store.project.camBatchModules.forEach((row, idx) => {
            const matched = S.resolveAdekoType(row.typeCode);
            const holesPerCorner = Math.max(2, Math.floor(((row.d - 18) - 2 * (row.cncC || 50)) / Math.max(45, row.cncE || 150)) + 2);
            const tr = el('tr');

            const tdNo = el('td', '', String(idx + 1));
            const tdCode = el('td');
            const inpCode = el('input', 'studio-search');
            inpCode.style.width = '78px';
            inpCode.value = row.typeCode;
            inpCode.addEventListener('change', () => {
              row.typeCode = inpCode.value.trim().toUpperCase();
              const m2 = S.resolveAdekoType(row.typeCode);
              if (m2) { row.w = m2.defaultW; row.h = m2.defaultH; row.d = m2.defaultD; }
              renderCam();
            });
            tdCode.append(inpCode);

            const tdBadge = el('td');
            const badge = el('span', matched ? 'pro-valid-badge ok' : 'pro-valid-badge err', matched ? `✓ ${matched.code}` : '✕ Tanımsız');
            tdBadge.append(badge);

            const numCell = (key, wPx) => {
              const td = el('td');
              const inp = el('input', 'studio-search');
              inp.type = 'number'; inp.style.width = wPx + 'px'; inp.value = row[key];
              inp.addEventListener('change', () => { row[key] = Math.max(1, Number(inp.value) || row[key]); renderCam(); });
              td.append(inp);
              return td;
            };

            const tdBack = el('td');
            const selBack = el('select', 'studio-search');
            selBack.style.width = '98px';
            for (const [bv, bl] of [['kanalli', 'Kanallı'], ['faturali', 'Faturalı'], ['cakma', 'Çakma'], ['yok', 'Yok']]) {
              const o = el('option', '', bl); o.value = bv; selBack.append(o);
            }
            selBack.value = row.backType || 'kanalli';
            selBack.addEventListener('change', () => { row.backType = selBack.value; renderCam(); });
            tdBack.append(selBack);

            const tdHoles = el('td', '', `${holesPerCorner} delik`);
            const tdDel = el('td');
            const delB = el('button', 'studio-btn studio-btn-danger', '−');
            delB.type = 'button';
            delB.addEventListener('click', () => { store.project.camBatchModules.splice(idx, 1); renderCam(); });
            tdDel.append(delB);

            tr.append(tdNo, tdCode, tdBadge, numCell('w', 72), numCell('h', 72), numCell('d', 72), numCell('qty', 54), tdBack, numCell('cncE', 70), tdHoles, tdDel);
            tb.append(tr);
          });
          tbl.append(tb);
          tblCol.append(tbl);

          const actRow = el('div', 'pro-dlg-foot');
          const addRowBtn = el('button', 'studio-btn', '+ Yeni Ürün Satırı');
          addRowBtn.type = 'button';
          addRowBtn.addEventListener('click', () => {
            store.project.camBatchModules.push({ id: global.ADekoWizards.uid('bm'), typeCode: 'A1K', w: 450, h: 720, d: 580, qty: 1, cncE: 150, cncC: 50, backType: 'kanalli' });
            renderCam();
          });

          const pushToProjBtn = el('button', 'studio-primary', '🚀 PARÇALARI VE MODÜLLERİ PROJEYE EKLE');
          pushToProjBtn.type = 'button';
          pushToProjBtn.addEventListener('click', () => {
            let addedCount = 0;
            for (const row of store.project.camBatchModules) {
              const matched = S.resolveAdekoType(row.typeCode);
              if (!matched) continue;
              for (let q = 0; q < (row.qty || 1); q++) {
                const placed = store.addModuleFromCatalog(matched.catId);
                if (placed) {
                  store.mutate((p) => {
                    const t = p.modules.find((m) => m.id === placed.id);
                    if (!t) return;
                    t.w = row.w; t.h = row.h; t.d = row.d;
                    t.hasBack = row.backType !== 'yok';
                    t.carcassConfig = S.normalizeCarcassConfig({
                      w: row.w, h: row.h, d: row.d, hasPlinth: t.hasPlinth,
                      carcassConfig: { backType: row.backType, cncVars: { a: 32, b: 37, c: row.cncC || 50, d: 32.6, e: row.cncE || 150, r: 10, h: 14 } }
                    }, p.companySettings);
                  }, { history: false, reason: 'adekocam_batch_push' });
                  addedCount++;
                }
              }
            }
            app.toast(`${addedCount} parametrik modül ve CNC delik reçetesi projeye eklendi.`);
            subTab = 'kesim_etiket';
            renderCam();
          });
          actRow.append(addRowBtn, pushToProjBtn);
          tblCol.append(actRow);

          wrap.append(libCol, tblCol);
          contentBox.append(wrap);
          return;
        }

        if (subTab === 'parca') {
          const wrap = el('div', 'pro-cam-split');
          const kbCol = el('div', 'pro-cam-lib');
          kbCol.append(el('h3', 'pro-sec-h3', 'Hafızalı 4-Kenar Bant Kutusu'));
          kbCol.append(el('p', 'studio-note', 'Önce bant kalınlığını seçin, ardından parçanın Üst / Sol / Sağ / Alt kenarına tıklayarak tek tıkla atayın.'));

          const memBar = el('div', 'pro-chip-row');
          for (const thick of ['0.4', '0.8', '1.0', '2']) {
            const mb = el('button', 'studio-btn' + (rememberedEdgeBand === thick ? ' active' : ''), `${thick} mm PVC`);
            mb.type = 'button';
            mb.addEventListener('click', () => { rememberedEdgeBand = thick; renderCam(); });
            memBar.append(mb);
          }
          kbCol.append(memBar);

          const curPart = store.project.camCustomParts[selectedPartIdx] || store.project.camCustomParts[0];
          if (curPart) {
            const box4 = el('div', 'pro-edge-box');
            const edgeNames = [['Üst Kenar (Boy)', 0], ['Alt Kenar (Boy)', 1], ['Sol Kenar (En)', 2], ['Sağ Kenar (En)', 3]];
            for (const [elabel, eIdx] of edgeNames) {
              const val = curPart.edges[eIdx] || '-';
              const eb = el('button', 'studio-btn studio-full' + (val !== '-' ? ' active' : ''), `${elabel}: ${val === '-' ? 'Bantsız (-)' : val + ' mm'}`);
              eb.type = 'button';
              eb.addEventListener('click', () => {
                store.mutate((p) => {
                  const target = p.camCustomParts[selectedPartIdx] || p.camCustomParts[0];
                  if (!target) return;
                  target.edges[eIdx] = target.edges[eIdx] === rememberedEdgeBand ? '-' : rememberedEdgeBand;
                }, { reason: 'cam_edge_toggle' });
                renderCam();
              });
              box4.append(eb);
            }
            kbCol.append(box4);
            const prevWrap = el('div');
            prevWrap.innerHTML = S.renderOperatorLabelSVG(curPart);
            kbCol.append(prevWrap);
          }

          const tblCol = el('div', 'pro-cam-main');
          const tbl = el('table', 'studio-table');
          tbl.innerHTML = '<thead><tr><th>#</th><th>Parça Adı</th><th>Boy (mm)</th><th>En (mm)</th><th>Adet</th><th>Malzeme</th><th>KB (Ü/A/S/D)</th><th>Suyolu</th><th>İşlem</th></tr></thead>';
          const tb = el('tbody');
          store.project.camCustomParts.forEach((cp, idx) => {
            const tr = el('tr', idx === selectedPartIdx ? 'pro-row-selected' : '');
            tr.addEventListener('click', () => { selectedPartIdx = idx; renderCam(); });

            const mkInput = (key, type, wPx) => {
              const td = el('td');
              const inp = el('input', 'studio-search');
              inp.type = type; inp.style.width = wPx + 'px'; inp.value = cp[key];
              inp.addEventListener('click', (ev) => ev.stopPropagation());
              inp.addEventListener('change', () => {
                store.mutate((p) => {
                  p.camCustomParts[idx][key] = type === 'number' ? Math.max(1, Number(inp.value) || 1) : inp.value;
                }, { reason: 'cam_part_edit' });
                renderCam();
              });
              td.append(inp);
              return td;
            };

            const tdGrain = el('td');
            const chkG = el('input'); chkG.type = 'checkbox'; chkG.checked = !cp.grainLock;
            chkG.title = 'İşaretliyse plaka üzerinde 90° dönebilir';
            chkG.addEventListener('click', (ev) => ev.stopPropagation());
            chkG.addEventListener('change', () => {
              store.mutate((p) => { p.camCustomParts[idx].grainLock = !chkG.checked; }, { reason: 'cam_part_grain' });
              renderCam();
            });
            tdGrain.append(chkG);

            const tdAct = el('td');
            // adekoCAM [+] satır kopyalama: ebat ve malzemeyi kopyalar, KB'yi sıfırlar!
            const cloneB = el('button', 'studio-btn', '+ KB’siz Kopyala');
            cloneB.type = 'button';
            cloneB.title = 'adekoCAM [+]: Boy, En ve Malzemeyi kopyalar; Kenar Bandını (KB) kopyalamaz!';
            cloneB.addEventListener('click', (ev) => {
              ev.stopPropagation();
              store.mutate((p) => {
                p.camCustomParts.splice(idx + 1, 0, S.clonePartWithoutEdgeBanding(cp));
              }, { reason: 'cam_part_clone_nokb' });
              selectedPartIdx = idx + 1;
              renderCam();
            });
            const delB = el('button', 'studio-btn studio-btn-danger', '−');
            delB.type = 'button';
            delB.addEventListener('click', (ev) => {
              ev.stopPropagation();
              store.mutate((p) => { p.camCustomParts.splice(idx, 1); }, { reason: 'cam_part_del' });
              selectedPartIdx = 0;
              renderCam();
            });
            tdAct.append(cloneB, delB);

            tr.append(
              el('td', '', String(idx + 1)),
              mkInput('partName', 'text', 145),
              mkInput('lengthMm', 'number', 72),
              mkInput('widthMm', 'number', 72),
              mkInput('qty', 'number', 52),
              mkInput('material', 'text', 145),
              el('td', '', cp.edges.join(' / ')),
              tdGrain,
              tdAct
            );
            tb.append(tr);
          });
          tbl.append(tb);
          tblCol.append(tbl);

          const addNewB = el('button', 'studio-primary', '+ Yeni Serbest Parça Ekle');
          addNewB.type = 'button';
          addNewB.addEventListener('click', () => {
            store.mutate((p) => {
              p.camCustomParts.push({
                id: global.ADekoWizards.uid('cpart'),
                moduleCode: 'SERBEST',
                partName: 'Yan Kapama Paneli',
                group: 'body',
                material: 'Beyaz MDFLAM (18mm)',
                thickness: 18,
                lengthMm: 720,
                widthMm: 580,
                qty: 1,
                edges: ['-', '-', '-', '-'],
                grainLock: true
              });
            }, { reason: 'cam_part_new' });
            selectedPartIdx = store.project.camCustomParts.length - 1;
            renderCam();
          });
          tblCol.append(addNewB);

          wrap.append(kbCol, tblCol);
          contentBox.append(wrap);
          return;
        }

        if (subTab === 'kapak') {
          const cards = el('div', 'pro-door-model-grid');
          for (const dm of S.ADEKO_DOOR_MODELS) {
            const c = el('button', 'studio-btn pro-door-card');
            c.type = 'button';
            const r = dm.innerRadius || 0;
            const ins = dm.grooveInset || 0;
            const svg = ins > 0
              ? `<svg viewBox="0 0 80 104" style="width:62px;height:78px"><rect x="4" y="4" width="72" height="96" rx="2" fill="#F2E9DB" stroke="#6B5B4D" stroke-width="2"/><rect x="${4 + ins * 0.3}" y="${4 + ins * 0.3}" width="${72 - ins * 0.6}" height="${96 - ins * 0.6}" rx="${r * 0.4}" fill="none" stroke="#8A5525" stroke-width="1.6"/></svg>`
              : `<svg viewBox="0 0 80 104" style="width:62px;height:78px"><rect x="4" y="4" width="72" height="96" rx="2" fill="#E8EFF5" stroke="#3B5D7A" stroke-width="2"/>${dm.id === 'GOVA' ? '<line x1="6" y1="14" x2="74" y2="14" stroke="#1E3A8A" stroke-width="3"/>' : ''}</svg>`;
            const iconBox = el('div'); iconBox.innerHTML = svg;
            c.append(iconBox, el('strong', '', dm.name), el('small', '', dm.desc));
            c.addEventListener('click', () => {
              store.mutate((p) => {
                p.camDoorOrders.push({
                  id: global.ADekoWizards.uid('cdoor'),
                  modelId: dm.id,
                  modelName: dm.name,
                  widthMm: 397,
                  heightMm: 716,
                  qty: 2,
                  thickness: 18,
                  material: 'İpek Kaşmir MDF-Lake (18mm)',
                  grainLock: false
                });
                p.globalStyle.doorStyleId = dm.styleId;
              }, { reason: 'cam_door_order_added' });
              renderCam();
            });
            cards.append(c);
          }
          contentBox.append(el('p', 'studio-note', 'Modele tıklayarak hem proje kapak stilini güncelleyebilir hem de CNC kapak sipariş tablosuna satır ekleyebilirsiniz.'), cards);

          const tbl = el('table', 'studio-table');
          tbl.innerHTML = '<thead><tr><th>#</th><th>CNC Kapak Modeli</th><th>Boy (mm)</th><th>En (mm)</th><th>Adet</th><th>Malzeme</th><th></th></tr></thead>';
          const tb = el('tbody');
          store.project.camDoorOrders.forEach((cd, idx) => {
            const tr = el('tr');
            const delB = el('button', 'studio-btn studio-btn-danger', 'Sil');
            delB.type = 'button';
            delB.addEventListener('click', () => {
              store.mutate((p) => { p.camDoorOrders.splice(idx, 1); }, { reason: 'cam_door_del' });
              renderCam();
            });
            const tdDel = el('td'); tdDel.append(delB);
            tr.append(
              el('td', '', String(idx + 1)),
              el('td', '', cd.modelName),
              el('td', '', String(cd.heightMm)),
              el('td', '', String(cd.widthMm)),
              el('td', '', String(cd.qty)),
              el('td', '', cd.material),
              tdDel
            );
            tb.append(tr);
          });
          tbl.append(tb);
          contentBox.append(tbl);
          return;
        }

        // Kesim Planı, NC Kodu & Çizgi Desenli Operatör Barkod Etiketi
        let parts = [];
        let plates = [];
        try {
          parts = global.ADekoCAM.generateCutlist(store.project);
          plates = global.ADekoCAM.optimizePlates(parts, store.project.meta?.plateW || 2100, store.project.meta?.plateH || 2800, store.project.meta?.kerfMm ?? 4);
        } catch (err) {
          contentBox.append(el('p', 'studio-note pro-err-text', 'Kesim listesi uyarısı: ' + err.message));
          return;
        }

        const kpis = el('div', 'studio-metrics');
        const totalPanels = parts.reduce((s, p) => s + p.qty, 0);
        const avgEff = plates.length ? (100 - plates.reduce((s, pl) => s + pl.wastePct, 0) / plates.length).toFixed(1) : '0.0';
        for (const [k, v] of [
          ['Toplam Parça', `${totalPanels} adet`],
          ['Stok Plaka (2100×2800)', `${plates.length} plaka`],
          ['Plaka Verimliliği', `%${avgEff}`],
          ['Üretim Aşaması', stages.find((x) => x[0] === (store.project.camStage || 'projeler'))[1]]
        ]) {
          const mc = el('div', 'studio-metric');
          mc.append(el('small', '', k), el('strong', '', v));
          kpis.append(mc);
        }
        contentBox.append(kpis);

        const actionBar = el('div', 'pro-chip-row');
        const btnOpenFullCam = el('button', 'studio-primary', '📊 Tam Ekran Plaka & CNC Simülasyonunu Aç');
        btnOpenFullCam.type = 'button';
        btnOpenFullCam.addEventListener('click', () => { dlg.close(); app.openBTOOL('plates'); });

        const btnCsv = el('button', 'studio-btn', '📥 Kesim Listesi CSV İndir');
        btnCsv.type = 'button';
        btnCsv.addEventListener('click', () => app.exportCutlistCSV());

        const btnGcode = el('button', 'studio-btn studio-btn-featured', '⚙ Toplu ISO G-Code (.nc) İndir');
        btnGcode.type = 'button';
        btnGcode.addEventListener('click', () => {
          const nc = global.BUDEKA_CNC.exportBatchGCode(parts.slice(0, 40));
          const url = URL.createObjectURL(new Blob([nc], { type: 'text/plain;charset=utf-8' }));
          const a = el('a'); a.href = url; a.download = 'budeka-adekocam-batch.nc'; a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          app.toast('Toplu CNC ISO G-Code (.nc) indirildi.');
        });
        actionBar.append(btnOpenFullCam, btnCsv, btnGcode);
        contentBox.append(actionBar);

        const legend = el('p', 'studio-note', 'Operatör Barkod Etiketleri — Kenar bandı çizgi desenleri: Kalın Düz Kırmızı = 2.0mm · Çizgi-Nokta Mor = 1.0mm · Kesikli Mavi = 0.8mm · Noktalı Yeşil = 0.4mm');
        const lblGrid = el('div', 'pro-barcode-grid');
        for (const pt of parts.slice(0, 12)) {
          const card = el('div', 'pro-barcode-card');
          card.innerHTML = `
            <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:700">
              <span>${esc(pt.moduleCode)} · ${esc(pt.partName)}</span>
              <span>${pt.qty} Ad.</span>
            </div>
            ${S.renderOperatorLabelSVG(pt)}
            <div style="font-size:10.5px;color:#475569;display:flex;justify-content:space-between">
              <span>${esc(pt.material)}</span>
              <span>${pt.thickness} mm</span>
            </div>
          `;
          lblGrid.append(card);
        }
        contentBox.append(legend, lblGrid);
      }

      renderCam();
      if (!dlg.open) dlg.showModal();
    }

    // ==========================================================================
    // 6. SKETCHUP 2023 MODEL INFO, BİRİMLER, PURGE UNUSED & KISAYOL YÖNETİCİSİ
    // ==========================================================================
    function openModelInfoModal() {
      const dlg = ensureDialog('studio-sketchup-modelinfo', true);
      dialogHeader(
        dlg,
        'SketchUp Model Info & Tercihler (Birimler · İstatistikler · Kısayollar)',
        'Çalışma birimini (cm / mm / m) değiştirebilir, kullanılmayan çizim/rehber verilerini temizleyebilir (Purge Unused) ve klavye kısayollarını özelleştirebilirsiniz.'
      );

      let shortcuts = S.loadShortcuts();
      const grid = el('div', 'studio-edit-grid');

      // Sol: Units + Statistics + Purge Unused
      const left = el('div', 'pro-dlg-section');
      left.append(el('h3', 'pro-sec-h3', '1. Model Info — Units & İstatistikler'));

      const unitFld = el('label', 'prop-field', 'Aktif Ölçü Birimi (Units)');
      const unitSel = el('select', 'studio-search');
      for (const [uv, ul] of [['cm', 'Santimetre (cm) — Mobilya & İç Mimari'], ['mm', 'Milimetre (mm) — CNC & İmalat'], ['m', 'Metre (m) — Mimari Vaziyet']]) {
        const o = el('option', '', ul); o.value = uv; unitSel.append(o);
      }
      unitSel.value = store.ui.displayUnit || 'cm';
      unitSel.addEventListener('change', () => {
        store.setUI({ displayUnit: unitSel.value }, 'unit_changed');
        app.toast(`Ölçü birimi ${unitSel.value.toUpperCase()} olarak ayarlandı.`);
      });
      unitFld.append(unitSel);
      left.append(unitFld);

      const proj = store.project;
      const statsCard = el('div', 'pro-callout-card');
      const renderStats = (msg) => {
        statsCard.innerHTML = `<strong>Model İstatistikleri:</strong><br>
          • Kapalı Mahal: <b>${(store.rooms || []).length}</b> · Duvar: <b>${(proj.walls || []).length}</b><br>
          • Modül / Bileşen: <b>${(proj.modules || []).length}</b> · 3D Katı: <b>${(proj.solids || []).length}</b><br>
          • Yardımcı Rehber (Guide): <b>${(proj.guides || []).length}</b> · Sahne: <b>${(proj.scenes || []).length}</b>
          ${msg ? `<br><span style="color:#15803d;font-weight:700">${esc(msg)}</span>` : ''}`;
      };
      renderStats('');
      left.append(statsCard);

      const btnRow = el('div', 'studio-tool-grid');
      const btnPurge = el('button', 'studio-btn studio-btn-featured', '🧹 Purge Unused (Temizle)');
      btnPurge.type = 'button';
      btnPurge.addEventListener('click', () => {
        const res = S.purgeUnusedProjectData(store);
        renderStats(`Purge tamamlandı (${res.total} atıl kayıt temizlendi).`);
      });
      const btnClearGuides = el('button', 'studio-btn', '📏 Tüm Rehber Çizgilerini Sil');
      btnClearGuides.type = 'button';
      btnClearGuides.addEventListener('click', () => {
        const c = store.clearGuides();
        renderStats(`${c} adet yardımcı rehber çizgisi silindi.`);
      });
      btnRow.append(btnPurge, btnClearGuides);
      left.append(btnRow);

      // Sağ: SketchUp Preferences -> Özelleştirilebilir Kısayollar
      const right = el('div', 'pro-dlg-section');
      right.append(el('h3', 'pro-sec-h3', '2. Preferences — Klavye Kısayolları'));
      const scLabels = [
        ['select', 'Seç / Taşı (Select)'],
        ['wall', 'Duvar Çiz (Wall)'],
        ['pushpull', 'İt / Çek (Push/Pull)'],
        ['tape_guide', 'Şerit Metre / Rehber (Tape)'],
        ['measure', 'Ölçü Çizgisi (Dimension)'],
        ['line', '2D Çizgi (Line)'],
        ['rect', 'Dikdörtgen (Rectangle)'],
        ['circle', 'Daire (Circle)'],
        ['rotate90', '90° Döndür'],
        ['toggleDoors', 'Kapak Aç / Kapat (_LOPEN)']
      ];
      const scTable = el('table', 'studio-table');
      const tb = el('tbody');
      for (const [actionId, label] of scLabels) {
        const tr = el('tr');
        const tdKey = el('td');
        const inp = el('input', 'studio-search');
        inp.style.width = '56px';
        inp.style.textAlign = 'center';
        inp.style.fontWeight = '700';
        inp.maxLength = 1;
        inp.value = (shortcuts[actionId] || '').toUpperCase();
        inp.addEventListener('change', () => {
          const ch = inp.value.trim().toLowerCase();
          if (ch) {
            shortcuts[actionId] = ch;
            shortcuts = S.saveShortcuts(shortcuts);
            inp.value = ch.toUpperCase();
            app.toast(`${label} kısayolu "${ch.toUpperCase()}" olarak güncellendi.`);
          }
        });
        tdKey.append(inp);
        tr.append(el('td', '', label), tdKey);
        tb.append(tr);
      }
      scTable.append(tb);
      right.append(scTable);

      const scFoot = el('div', 'studio-tool-grid');
      const btnResetSc = el('button', 'studio-btn', 'Varsayılana Sıfırla');
      btnResetSc.type = 'button';
      btnResetSc.addEventListener('click', () => {
        shortcuts = S.saveShortcuts(S.DEFAULT_SHORTCUTS);
        dlg.close();
        openModelInfoModal();
      });
      const btnExportSc = el('button', 'studio-btn', 'Kısayolları İndir (.json)');
      btnExportSc.type = 'button';
      btnExportSc.addEventListener('click', () => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(shortcuts, null, 2)], { type: 'application/json' }));
        const a = el('a'); a.href = url; a.download = 'budeka-kisayollar.json'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      scFoot.append(btnResetSc, btnExportSc);
      right.append(scFoot);

      grid.append(left, right);
      dlg.append(grid);
      if (!dlg.open) dlg.showModal();
    }

    // ==========================================================================
    // 7. SKETCHUP SAĞ AKORDEON TEPSİ (DEFAULT TRAY) RENDERER
    // ==========================================================================
    function renderSketchUpTray(container) {
      if (!container) return;
      const unit = store.ui.displayUnit || 'cm';
      const activeTool = store.ui.activeTool || 'select';
      const inst = S.SKETCHUP_INSTRUCTOR[activeTool] || S.SKETCHUP_INSTRUCTOR.select;
      const sel = store.getSelectedEntity();
      const selType = store.ui.selectedType;
      const scenes = S.ensureDefaultScenes(store.project);

      container.replaceChildren();

      const makeTray = (title, openByDefault, buildBody) => {
        const det = el('details', 'pro-tray-accordion');
        if (openByDefault) det.open = true;
        const sum = el('summary', 'pro-tray-summary', title);
        const body = el('div', 'pro-tray-body');
        buildBody(body);
        det.append(sum, body);
        container.append(det);
      };

      // 1. Instructor (Canlı Araç Rehberi)
      makeTray('💡 Instructor (Canlı Araç Rehberi)', true, (b) => {
        b.append(el('strong', 'pro-inst-title', inst.title), el('p', 'studio-note', inst.steps));
        const ul = el('ul', 'pro-inst-list');
        for (const m of inst.modifiers) ul.append(el('li', '', m));
        b.append(ul);
      });

      // 2. Entity Info (Seçili Öğe Bilgisi)
      makeTray('📦 Entity Info (Öğe Bilgisi)', true, (b) => {
        if (!sel) {
          b.append(el('p', 'studio-note', `Seçili öğe yok. Toplam ${(store.project.walls || []).length} duvar, ${(store.project.modules || []).length} modül.`));
          return;
        }
        b.append(el('strong', '', `${(selType || '').toUpperCase()} · ${sel.code || sel.name || sel.id}`));
        if (selType === 'module') {
          b.append(el('p', 'studio-note', `Ebat: ${S.formatLength(sel.w, unit)} × ${S.formatLength(sel.d, unit)} × ${S.formatLength(sel.h, unit)} · Arkalık: ${(sel.carcassConfig && sel.carcassConfig.backType) ? sel.carcassConfig.backType.toUpperCase() : 'Standart'}`));
          const bCarcass = el('button', 'studio-btn studio-btn-featured studio-full', '⚙ ADeko 22 Gövde & Arkalık Ayarları');
          bCarcass.type = 'button';
          bCarcass.addEventListener('click', openCarcassConfigurator);
          b.append(bCarcass);
        } else if (selType === 'wall') {
          const wm = global.ADekoGeometry.wallMetrics(sel);
          b.append(el('p', 'studio-note', `Uzunluk: ${S.formatLength(wm.len, unit)} · Kalınlık: ${S.formatLength(sel.thickness || 150, unit)}`));
        }
      });

      // 3. Camera & Scenes (Standart Görünümler, İzdüşüm & Sahneler)
      makeTray('🎥 Kamera, Sahneler & Ölçek', true, (b) => {
        const projRow = el('div', 'studio-tool-grid');
        const isOrtho = store.ui.cameraProjection === 'orthographic';
        const bPersp = el('button', 'studio-btn' + (!isOrtho ? ' active' : ''), 'Perspektif');
        const bOrtho = el('button', 'studio-btn' + (isOrtho ? ' active' : ''), 'Paralel İzdüşüm');
        bPersp.type = 'button'; bOrtho.type = 'button';
        bPersp.addEventListener('click', () => { app.setViewMode('3d'); app.scene3d?.setProjectionMode('perspective'); renderSketchUpTray(container); });
        bOrtho.addEventListener('click', () => { app.setViewMode('3d'); app.scene3d?.setProjectionMode('orthographic'); renderSketchUpTray(container); });
        projRow.append(bPersp, bOrtho);
        b.append(projRow);

        const viewsGrid = el('div', 'pro-std-views-grid');
        for (const [vid, vlabel] of [['top', 'Üst'], ['front', 'Ön'], ['back', 'Arka'], ['left', 'Sol'], ['right', 'Sağ'], ['iso', 'İzo'], ['eye', 'Göz'], ['bottom', 'Alt']]) {
          const vb = el('button', 'studio-btn', vlabel);
          vb.type = 'button';
          vb.addEventListener('click', () => {
            app.setViewMode('3d');
            if (app.scene3d?.animateToPreset) app.scene3d.animateToPreset(vid);
            else app.scene3d?.setCameraPreset(vid);
          });
          viewsGrid.append(vb);
        }
        b.append(viewsGrid);

        const humanChk = el('label', 'pro-check-item');
        const hInp = el('input'); hInp.type = 'checkbox'; hInp.checked = !!store.ui.showHumanScale;
        hInp.addEventListener('change', () => {
          store.setUI({ showHumanScale: hInp.checked }, 'human_scale');
          app.scene3d?.requestRebuild();
        });
        humanChk.append(hInp, el('span', '', '180 cm İnsan Ölçeği Rehberini Göster'));
        b.append(humanChk);

        const sceneList = el('div', 'pro-scene-list');
        for (const sc of scenes) {
          const sb = el('button', 'studio-btn studio-full', `🎬 ${sc.name}`);
          sb.type = 'button';
          sb.addEventListener('click', () => activateScene(sc));
          sceneList.append(sb);
        }
        const addSc = el('button', 'studio-primary studio-full', '+ Mevcut Kadrajı Sahne Olarak Kaydet');
        addSc.type = 'button';
        addSc.addEventListener('click', () => {
          store.mutate((p) => {
            const list = S.ensureDefaultScenes(p);
            list.push({
              id: global.ADekoWizards.uid('sc'),
              name: `Sahne ${list.length + 1} (${store.ui.viewMode.toUpperCase()})`,
              viewMode: store.ui.viewMode,
              preset: 'iso',
              projection: store.ui.cameraProjection || 'perspective',
              renderMode: store.ui.renderMode || 'shaded'
            });
          }, { reason: 'scene_added' });
          renderSketchUpTray(container);
        });
        b.append(sceneList, addSc);
      });

      // 4. Tags / Layers (Katmanlar)
      makeTray('🏷 Tags / Katman Görünürlüğü', false, (b) => {
        for (const lyr of store.project.layers || []) {
          const row = el('label', 'pro-check-item');
          const chk = el('input'); chk.type = 'checkbox'; chk.checked = lyr.visible !== false;
          chk.addEventListener('change', () => store.toggleLayerProp(lyr.id, 'visible'));
          row.append(chk, el('span', '', lyr.name));
          b.append(row);
        }
      });
    }

    function activateScene(sc) {
      if (!sc) return;
      if (sc.renderMode) store.ui.renderMode = sc.renderMode;
      app.setViewMode(sc.viewMode || '3d');
      if (sc.viewMode === '3d' || sc.viewMode === 'split') {
        app.scene3d?.setProjectionMode(sc.projection || 'perspective');
        if (app.scene3d?.animateToPreset) app.scene3d.animateToPreset(sc.preset || 'iso');
        else app.scene3d?.setCameraPreset(sc.preset || 'iso');
      } else {
        app.canvas2d?.fitView();
        app.canvas2d?.requestDraw();
      }
      app.toast(`${sc.name} aktif edildi.`);
    }

    return {
      openQuickBlankPage,
      openCarcassConfigurator,
      openAutoKitchenDialog,
      openMaterialManager,
      openAdekoCamStudio,
      openModelInfoModal,
      renderSketchUpTray,
      activateScene
    };
  }

  global.BudekaProUI = createProUI;
})(typeof window !== 'undefined' ? window : globalThis);
