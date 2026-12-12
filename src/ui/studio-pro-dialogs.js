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
    function openQuickBlankPage(initialMode) {
      const dlg = ensureDialog('studio-blank-page-dialog', false);
      dlg.classList.add('pro-visual-blank-dlg');
      dialogHeader(dlg, 'Yeni Sayfa & Oda Ölçüsü', '');

      let unit = store.ui.displayUnit || 'cm';
      let mode = (initialMode === 'l_room' || initialMode === 'lroom') ? 'l_room' : ((initialMode === 'pure_blank' || initialMode === 'blank') ? 'pure_blank' : 'measured_room');

      const modeRow = el('div', 'pro-mode-cards');
      const mkModeCard = (id, svgPath, label) => {
        const b = el('button', 'studio-btn pro-mode-card');
        b.type = 'button';
        b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${svgPath}</svg><span>${label}</span>`;
        b.addEventListener('click', () => { mode = id; renderBody(); });
        return b;
      };
      const btnPure = mkModeCard('pure_blank', '<rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 3"/><path d="M12 8v8M8 12h8"/>', 'Boş Tuval');
      const btnMeasured = mkModeCard('measured_room', '<rect x="3" y="5" width="18" height="14" rx="1"/><path d="M3 21h18M22 5v14"/>', '4 Duvar Oda');
      const btnLRoom = mkModeCard('l_room', '<path d="M3 4h11v6h7v10H3z"/>', 'L-Tipi / Nişli');
      modeRow.append(btnPure, btnMeasured, btnLRoom);
      dlg.append(modeRow);

      const bodyWrap = el('div', 'pro-dlg-section');
      dlg.append(bodyWrap);

      const presets = [
        { label: 'Mutfak 380×300', wMm: 3800, dMm: 3000, hMm: 2700 },
        { label: 'Geniş 440×340', wMm: 4400, dMm: 3400, hMm: 2750 },
        { label: 'Kompakt 300×240', wMm: 3000, dMm: 2400, hMm: 2650 },
        { label: 'Banyo 240×200', wMm: 2400, dMm: 2000, hMm: 2650 },
        { label: 'Giyinme 320×240', wMm: 3200, dMm: 2400, hMm: 2700 },
        { label: 'Kahve Köşesi 320×220', wMm: 3200, dMm: 2200, hMm: 2700 }
      ];

      const stateMm = {
        name: 'Yeni Tasarım',
        w: 3800,
        d: 3000,
        cutW: 1400,
        cutD: 1100,
        h: 2700,
        t: 150,
        addOpeningsMep: false,
        appendRoom: false
      };

      function buildBlueprintSVG() {
        if (mode === 'pure_blank') {
          return `<svg viewBox="0 0 240 165" class="pro-blueprint-svg">
            <rect x="12" y="12" width="216" height="141" rx="8" fill="#f8fafc" stroke="#94a3b8" stroke-dasharray="5 4" stroke-width="1.5"/>
            <circle cx="120" cy="76" r="18" fill="#e0f2fe" stroke="#0284c7" stroke-width="1.5"/>
            <path d="M120 68v16M112 76h16" stroke="#0284c7" stroke-width="2" stroke-linecap="round"/>
            <text x="120" y="118" text-anchor="middle" fill="#334155" font-size="11" font-weight="700">0 Duvar · Serbest Çizim</text>
          </svg>`;
        }
        const W = Math.max(600, stateMm.w);
        const Dp = Math.max(600, stateMm.d);
        const scale = Math.min(156 / W, 102 / Dp);
        const rw = Math.round(W * scale);
        const rd = Math.round(Dp * scale);
        const ox = Math.round((240 - rw) / 2);
        const oy = Math.round((152 - rd) / 2) + 4;
        const netM2 = mode === 'l_room'
          ? Math.max(0.5, (W * Dp - Math.min(W - 400, stateMm.cutW) * Math.min(Dp - 400, stateMm.cutD)) / 1e6)
          : (W * Dp) / 1e6;
        let shapeEl = `<rect x="${ox}" y="${oy}" width="${rw}" height="${rd}" fill="#ecfdf5" stroke="#0f766e" stroke-width="4"/>`;
        if (mode === 'l_room') {
          const cw = Math.round(Math.min(W - 400, stateMm.cutW) * scale);
          const cd = Math.round(Math.min(Dp - 400, stateMm.cutD) * scale);
          shapeEl = `<polygon points="${ox},${oy} ${ox + rw - cw},${oy} ${ox + rw - cw},${oy + cd} ${ox + rw},${oy + cd} ${ox + rw},${oy + rd} ${ox},${oy + rd}" fill="#ecfdf5" stroke="#0f766e" stroke-width="4" stroke-linejoin="miter"/>`;
        }
        return `<svg viewBox="0 0 240 165" class="pro-blueprint-svg">
          <rect x="4" y="4" width="232" height="157" rx="8" fill="#f8fafc" stroke="#e2e8f0"/>
          ${shapeEl}
          <text x="120" y="${oy + rd / 2 + 4}" text-anchor="middle" fill="#0f5132" font-size="12" font-weight="800">${netM2.toFixed(2)} m²</text>
          <text x="120" y="${Math.max(15, oy - 7)}" text-anchor="middle" fill="#0369a1" font-size="10.5" font-weight="700">${S.formatLength(W, unit)}</text>
          <text x="${Math.min(232, ox + rw + 8)}" y="${oy + rd / 2 + 4}" text-anchor="start" fill="#0369a1" font-size="10.5" font-weight="700">${S.formatLength(Dp, unit)}</text>
        </svg>`;
      }

      function renderBody() {
        bodyWrap.replaceChildren();
        btnPure.classList.toggle('active', mode === 'pure_blank');
        btnMeasured.classList.toggle('active', mode === 'measured_room');
        btnLRoom.classList.toggle('active', mode === 'l_room');

        const split = el('div', 'pro-blank-split');
        const previewHolder = el('div', 'pro-blueprint-box');
        previewHolder.innerHTML = buildBlueprintSVG();

        const controlsCol = el('div', 'pro-dlg-section');
        const topRow = el('div', 'pro-unit-row');
        const nameInp = el('input', 'studio-search');
        nameInp.value = stateMm.name;
        nameInp.placeholder = 'Sayfa adı';
        nameInp.style.flex = '1 1 130px';
        nameInp.addEventListener('input', () => { stateMm.name = nameInp.value; });
        topRow.append(nameInp);

        if (mode !== 'pure_blank') {
          const uPills = el('div', 'studio-unit-pills');
          for (const u of ['cm', 'mm', 'm']) {
            const ub = el('button', 'studio-unit-pill' + (unit === u ? ' active' : ''), u.toUpperCase());
            ub.type = 'button';
            ub.addEventListener('click', () => {
              unit = u;
              store.setUI({ displayUnit: u }, 'unit_changed');
              renderBody();
            });
            uPills.append(ub);
          }
          topRow.append(uPills);
        }
        controlsCol.append(topRow);

        if (mode !== 'pure_blank') {
          const presetRow = el('div', 'pro-chip-row');
          for (const pr of presets) {
            const pb = el('button', 'studio-btn pro-chip-btn', pr.label);
            pb.type = 'button';
            pb.addEventListener('click', () => {
              stateMm.w = pr.wMm;
              stateMm.d = pr.dMm;
              stateMm.h = pr.hMm;
              stateMm.name = pr.label.split(' ')[0];
              renderBody();
            });
            presetRow.append(pb);
          }
          controlsCol.append(presetRow);

          const grid = el('div', 'studio-edit-grid');
          const makeDimInput = (key, label) => {
            const wrap = el('label', 'prop-field', `${label} (${unit})`);
            const inp = el('input', 'studio-search');
            inp.type = 'number';
            inp.step = unit === 'm' ? '0.01' : (unit === 'cm' ? '0.5' : '1');
            inp.value = S.toDisplayUnit(stateMm[key], unit);
            inp.addEventListener('input', () => {
              const mm = S.fromDisplayUnit(inp.value, unit);
              if (Number.isFinite(mm) && mm > 0) {
                stateMm[key] = mm;
                previewHolder.innerHTML = buildBlueprintSVG();
              }
            });
            wrap.append(inp);
            grid.append(wrap);
          };
          makeDimInput('w', 'En');
          makeDimInput('d', 'Boy');
          if (mode === 'l_room') {
            makeDimInput('cutW', 'Köşe Kesinti En');
            makeDimInput('cutD', 'Köşe Kesinti Boy');
          }
          makeDimInput('h', 'Tavan');
          makeDimInput('t', 'Duvar');
          controlsCol.append(grid);

          const chkRow = el('div', 'pro-chip-row');
          const mkToggleChip = (key, text) => {
            const cb = el('button', 'studio-btn pro-chip-btn' + (stateMm[key] ? ' active' : ''), text);
            cb.type = 'button';
            cb.addEventListener('click', () => {
              stateMm[key] = !stateMm[key];
              cb.classList.toggle('active', stateMm[key]);
            });
            return cb;
          };
          if (mode === 'measured_room') {
            chkRow.append(mkToggleChip('addOpeningsMep', '+ Kapı/Pencere/Tesisat'));
          }
          chkRow.append(mkToggleChip('appendRoom', '+ Yan Mahal Olarak Ekle'));
          controlsCol.append(chkRow);
        }

        split.append(previewHolder, controlsCol);
        bodyWrap.append(split);
      }

      const errNote = el('p', 'studio-note pro-err-text');
      const foot = el('div', 'pro-dlg-foot');
      const cancelB = el('button', 'studio-btn', 'Vazgeç');
      cancelB.type = 'button';
      cancelB.addEventListener('click', () => dlg.close());

      const createB = el('button', 'studio-primary', 'Sayfayı Aç');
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
            app.toast('Boş tuval hazır');
            return;
          }

          if (stateMm.w < 300 || stateMm.d < 300 || stateMm.h < 500 || stateMm.t < 30) {
            throw new Error('Geçerli oda ölçüleri girin (en az 30×30 cm).');
          }
          const proj = mode === 'l_room'
            ? S.buildLShapedRoomProject({
                name: (stateMm.name || 'L-Tipi Oda').trim(),
                w1Mm: stateMm.w,
                d1Mm: stateMm.d,
                cutWMm: stateMm.cutW,
                cutDMm: stateMm.cutD,
                heightMm: stateMm.h,
                thicknessMm: stateMm.t
              })
            : global.ADekoWizards.buildEmptyRoomProject({
                name: (stateMm.name || 'Yeni Oda').trim(),
                width: stateMm.w,
                depth: stateMm.d,
                height: stateMm.h,
                thickness: stateMm.t
              });

          if (mode === 'measured_room' && stateMm.addOpeningsMep && proj.walls.length === 4) {
            const [d1, d2, d3] = proj.walls;
            const winW = Math.min(1200, Math.max(500, Math.round(stateMm.w * 0.34)));
            const winOff = Math.round(stateMm.w * 0.5 - winW / 2 + stateMm.t / 2);
            proj.openings.push(
              { id: global.ADekoWizards.uid('op'), wallId: d1.id, type: 'window', offsetMm: winOff, widthMm: winW, heightMm: 1250, sillMm: 950, label: 'Pencere' },
              { id: global.ADekoWizards.uid('op'), wallId: d3.id, type: 'door', offsetMm: Math.max(150, Math.round(stateMm.w * 0.2)), widthMm: Math.min(900, Math.round(stateMm.w * 0.45)), heightMm: 2100, sillMm: 0, label: 'Oda Kapısı' }
            );
            proj.mepPoints.push(
              { id: global.ADekoWizards.uid('mep'), wallId: d1.id, type: 'water', offsetMm: Math.round(winOff + winW / 2), zMm: 520, label: 'Atık Su' },
              { id: global.ADekoWizards.uid('mep'), wallId: d2.id, type: 'flue', offsetMm: Math.round(stateMm.d * 0.55), zMm: 2150, label: 'Baca' }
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
          app.toast(`${S.formatLength(stateMm.w, unit)} × ${S.formatLength(stateMm.d, unit)} sayfa açıldı`);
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

        // Kesim Planı, Kerf/Trim Ayarı, Doğrulanmış MPR/CIX/XXL/NC Post-Processor & Barkod Etiketi
        store.project.meta = store.project.meta || {};
        const curKerf = store.project.meta.kerfMm != null ? Number(store.project.meta.kerfMm) : 3.2;
        const curTrim = store.project.meta.trimMm != null ? Number(store.project.meta.trimMm) : 10;
        const curPlateSize = store.project.meta.platePreset || '2100x2800';
        const [pW, pH] = curPlateSize.split('x').map(Number);
        const curMachine = store.project.meta.cncProfile || 'homag_mpr';

        let parts = [];
        let plates = [];
        try {
          parts = global.ADekoCAM.generateCutlist(store.project);
          plates = global.ADekoCAM.optimizePlates(parts, pW || 2100, pH || 2800, curKerf, { trimMm: curTrim });
        } catch (err) {
          contentBox.append(el('p', 'studio-note pro-err-text', 'Kesim listesi uyarısı: ' + err.message));
          return;
        }

        const camCfgRow = el('div', 'pro-chip-row');
        const selPlate = el('select', 'studio-search'); selPlate.style.maxWidth = '215px';
        for (const [pv, pl] of [['2100x2800', 'Kastamonu/Yıldız 2100×2800'], ['1220x2800', 'AGT/Gizir Panel 1220×2800'], ['1830x3660', 'Çamsan Jumbo 1830×3660']]) {
          const o = el('option', '', pl); o.value = pv; selPlate.append(o);
        }
        selPlate.value = curPlateSize;
        selPlate.addEventListener('change', () => { store.project.meta.platePreset = selPlate.value; renderCam(); });

        const selKerf = el('select', 'studio-search'); selKerf.style.maxWidth = '155px';
        for (const [kv, kl] of [['3.2', 'Testere Kerf: 3.2 mm'], ['4', 'Testere Kerf: 4.0 mm'], ['4.4', 'Panel Ebatlama: 4.4 mm']]) {
          const o = el('option', '', kl); o.value = kv; selKerf.append(o);
        }
        selKerf.value = String(curKerf);
        selKerf.addEventListener('change', () => { store.project.meta.kerfMm = Number(selKerf.value); renderCam(); });

        const selTrim = el('select', 'studio-search'); selTrim.style.maxWidth = '155px';
        for (const [tv, tl] of [['10', 'Kenar Trim: 10 mm'], ['15', 'Kenar Trim: 15 mm'], ['0', 'Kenar Trim: 0 mm']]) {
          const o = el('option', '', tl); o.value = tv; selTrim.append(o);
        }
        selTrim.value = String(curTrim);
        selTrim.addEventListener('change', () => { store.project.meta.trimMm = Number(selTrim.value); renderCam(); });

        const selMach = el('select', 'studio-search'); selMach.style.maxWidth = '235px';
        for (const mp of Object.values(global.BUDEKA_CNC.MACHINE_PROFILES || {})) {
          const o = el('option', '', mp.name); o.value = mp.id; selMach.append(o);
        }
        selMach.value = curMachine;
        selMach.addEventListener('change', () => { store.project.meta.cncProfile = selMach.value; renderCam(); });

        const btnPostDl = el('button', 'studio-btn studio-btn-featured', '⚙ Seçili Makine Kodunu İndir');
        btnPostDl.type = 'button';
        btnPostDl.addEventListener('click', () => {
          const CNC = global.BUDEKA_CNC;
          const prof = CNC.MACHINE_PROFILES?.[curMachine] || { ext: 'nc', name: 'CNC' };
          const verified = parts.filter((pt) => pt.thickness >= 12).slice(0, 40).filter((pt) => CNC.verifyMachineProfile(pt, curMachine).machineReady);
          if (!verified.length) { app.toast('Doğrulanmış CNC parçası bulunamadı'); return; }
          const bundle = verified.map((pt, i) => {
            if (curMachine === 'homag_mpr') return `; === ${i + 1}: ${pt.moduleCode} ${pt.partName} ===\r\n` + CNC.exportHomagMPR(pt);
            if (curMachine === 'biesse_cix') return `; === ${i + 1}: ${pt.moduleCode} ${pt.partName} ===\r\n` + CNC.exportBiesseCIX(pt);
            if (curMachine === 'scm_xxl') return `; === ${i + 1}: ${pt.moduleCode} ${pt.partName} ===\r\n` + CNC.exportSCMXXL(pt);
            return CNC.exportISOGCode(pt);
          }).join('\r\n\r\n');
          const url = URL.createObjectURL(new Blob([bundle], { type: 'text/plain;charset=utf-8' }));
          const a = el('a'); a.href = url; a.download = `budeka-adekocam-${curMachine}.${prof.ext}`; a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          app.toast(`${verified.length} parça için ${prof.name} indirildi`);
        });
        camCfgRow.append(selPlate, selKerf, selTrim, selMach, btnPostDl);
        contentBox.append(camCfgRow);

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
    // 7. A3 ANTETLİ MİMARİ UYGULAMA PAFTASI (PLAN + METRAJ + POZ LİSTESİ + ERGONOMİ)
    // ==========================================================================
    function openArchitecturalSheetModal(initialMode) {
      const dlg = ensureDialog('studio-arch-sheet-dialog', true);
      dialogHeader(dlg, 'A3 Antetli Mimari & Usta Cephe Uygulama Paftası', '');
      const unit = store.ui.displayUnit || 'cm';
      const p = store.project;
      const rooms = store.rooms || [];
      const audit = S.auditArchitecturalErgonomics ? S.auditArchitecturalErgonomics(p) : { checks: [], score: 100 };
      let sheetMode = ['plan', 'elevation', 'both'].includes(initialMode) ? initialMode : 'both';
      let activeElevWallId = store.ui.elevationWallId || (p.walls && p.walls[0] && p.walls[0].id) || '';

      const metaBar = el('div', 'pro-chip-row');
      const modePills = el('div', 'studio-unit-pills');
      for (const [mId, mLbl] of [['both', 'Plan + Usta Cephe'], ['plan', 'Yalnız Plan'], ['elevation', 'Usta Cephe (3 Zincir)']]) {
        const mb = el('button', 'studio-unit-pill' + (sheetMode === mId ? ' active' : ''), mLbl);
        mb.type = 'button';
        mb.addEventListener('click', () => {
          sheetMode = mId;
          modePills.querySelectorAll('button').forEach((x, idx) => x.classList.toggle('active', ['both', 'plan', 'elevation'][idx] === sheetMode));
          renderSheet();
        });
        modePills.append(mb);
      }
      const wallSel = el('select', 'studio-search');
      wallSel.style.maxWidth = '155px';
      for (const w of (p.walls || []).filter((x) => x.renoStatus !== 'demolish')) {
        const o = el('option', '', `Cephe: ${w.name || w.id}`);
        o.value = w.id;
        wallSel.append(o);
      }
      wallSel.value = activeElevWallId;
      wallSel.addEventListener('change', () => { activeElevWallId = wallSel.value; renderSheet(); });
      metaBar.append(modePills, wallSel);
      const archIn = el('input', 'studio-search');
      archIn.placeholder = 'Mimar / Ofis Adı';
      archIn.value = p.meta?.designer || 'BUDEKA Mimarlık';
      archIn.style.maxWidth = '210px';
      const custIn = el('input', 'studio-search');
      custIn.placeholder = 'Müşteri / Proje';
      custIn.value = p.meta?.customer || p.meta?.name || 'Uygulama Projesi';
      custIn.style.maxWidth = '210px';
      const scaleSel = el('select', 'studio-search');
      scaleSel.style.maxWidth = '130px';
      for (const sc of ['1:20', '1:25', '1:50', '1:100']) {
        const o = el('option', '', 'Ölçek ' + sc);
        o.value = sc;
        scaleSel.append(o);
      }
      metaBar.append(archIn, custIn, scaleSel);
      dlg.append(metaBar);

      const sheetBox = el('div', 'pro-sheet-preview');
      dlg.append(sheetBox);

      function buildPlanSVG() {
        const walls = p.walls || [];
        if (!walls.length) {
          return '<svg viewBox="0 0 600 320"><rect width="600" height="320" fill="#fff"/><text x="300" y="160" text-anchor="middle" fill="#64748b" font-size="14">Çizimde henüz duvar yok</text></svg>';
        }
        const xs = walls.flatMap((w) => [w.x1, w.x2]);
        const ys = walls.flatMap((w) => [w.y1, w.y2]);
        const minX = Math.min(...xs) - 350, maxX = Math.max(...xs) + 350;
        const minY = Math.min(...ys) - 350, maxY = Math.max(...ys) + 350;
        const spanW = Math.max(1000, maxX - minX), spanH = Math.max(1000, maxY - minY);
        const sc = Math.min(540 / spanW, 280 / spanH);
        const tx = (x) => Math.round(30 + (x - minX) * sc);
        const ty = (y) => Math.round(20 + (y - minY) * sc);

        let svg = '<svg viewBox="0 0 600 320" style="width:100%;height:auto;background:#fff;border:1px solid #cbd5e1;border-radius:6px">';
        // Kuzey oku
        svg += '<g transform="translate(565,34)"><circle r="14" fill="#f8fafc" stroke="#334155"/><path d="M0 -10 L4 6 L0 2 L-4 6 Z" fill="#0f766e"/><text y="-16" text-anchor="middle" font-size="9" font-weight="700" fill="#0f172a">K</text></g>';
        for (const r of rooms) {
          if (r.netPolygon && r.netPolygon.length >= 3) {
            const pts = r.netPolygon.map((pt) => `${tx(pt.x)},${ty(pt.y)}`).join(' ');
            const cx = r.netPolygon.reduce((a, b) => a + b.x, 0) / r.netPolygon.length;
            const cy = r.netPolygon.reduce((a, b) => a + b.y, 0) / r.netPolygon.length;
            svg += `<polygon points="${pts}" fill="#f8faf9" stroke="#cbd5e1" stroke-width="1"/>`;
            svg += `<text x="${tx(cx)}" y="${ty(cy)}" text-anchor="middle" font-size="11" font-weight="700" fill="#0f172a">${esc(r.name)} (${(r.netAreaM2 || 0).toFixed(2)} m²)</text>`;
          }
        }
        const planCx = (minX + maxX) / 2, planCy = (minY + maxY) / 2;
        for (const m of p.modules || []) {
          const fp = global.ADekoGeometry?.getModuleFootprintPoly ? global.ADekoGeometry.getModuleFootprintPoly(m) : null;
          if (fp && fp.length >= 3) {
            const pts = fp.map((pt) => `${tx(pt.x)},${ty(pt.y)}`).join(' ');
            const mcx = fp.reduce((a, b) => a + b.x, 0) / fp.length;
            const mcy = fp.reduce((a, b) => a + b.y, 0) / fp.length;
            const isUpper = (m.z || 0) >= 1200;
            svg += `<polygon points="${pts}" fill="${isUpper ? 'rgba(219,234,254,0.55)' : '#ecfdf5'}" stroke="${isUpper ? '#2563eb' : '#0f766e'}" ${isUpper ? 'stroke-dasharray="3 2"' : ''} stroke-width="1.2"/>`;
            svg += `<text x="${tx(mcx)}" y="${ty(mcy) + 3}" text-anchor="middle" font-size="7.5" font-weight="700" fill="${isUpper ? '#1e40af' : '#064e3b'}">${esc(m.code || 'MOD')}</text>`;
          }
        }
        for (const w of walls) {
          const len = Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1));
          const wMidX = (w.x1 + w.x2) / 2, wMidY = (w.y1 + w.y2) / 2;
          let nx = wMidX - planCx, ny = wMidY - planCy;
          const nLen = Math.hypot(nx, ny) || 1;
          nx /= nLen; ny /= nLen;
          const isVert = Math.abs(w.y2 - w.y1) > Math.abs(w.x2 - w.x1);
          const lx = Math.round(tx(wMidX) + nx * (isVert ? 15 : 14)), ly = Math.round(ty(wMidY) + ny * (isVert ? 0 : 14));
          const rotAttr = isVert ? ` transform="rotate(${nx < 0 ? -90 : 90} ${lx} ${ly})"` : '';
          svg += `<line x1="${tx(w.x1)}" y1="${ty(w.y1)}" x2="${tx(w.x2)}" y2="${ty(w.y2)}" stroke="#1e293b" stroke-width="${Math.max(3, (w.thickness || 150) * sc)}" stroke-linecap="square"/>`;
          svg += `<text x="${lx}" y="${ly + 3}"${rotAttr} text-anchor="middle" font-size="8.5" font-weight="700" fill="#0369a1">${esc(w.name)} · ${S.formatLength(len, unit)}</text>`;
        }
        svg += '</svg>';
        return svg;
      }

      function renderSheet() {
        p.meta = p.meta || {};
        p.meta.designer = archIn.value;
        p.meta.customer = custIn.value;
        const today = new Date().toISOString().slice(0, 10);
        const totalM2 = rooms.reduce((a, r) => a + (r.netAreaM2 || 0), 0);
        sheetBox.innerHTML = `
          <div style="border:2px solid #1e293b;padding:12px;background:#fff;border-radius:8px;display:grid;gap:10px">
            <div style="display:grid;grid-template-columns:minmax(0,1.7fr) minmax(220px,1fr);gap:12px;align-items:start">
              <div style="display:grid;gap:8px">
                ${sheetMode !== 'elevation' ? buildPlanSVG() : ''}
                ${sheetMode !== 'plan' && S.buildMasterElevationSVG ? S.buildMasterElevationSVG(p, activeElevWallId, unit) : ''}
              </div>
              <div style="display:grid;gap:8px;font-size:11.5px">
                <div style="border:1px solid #cbd5e1;padding:8px;border-radius:6px">
                  <strong>MAHAL METRAJ TABLOSU (${totalM2.toFixed(2)} m²)</strong>
                  ${rooms.map((r) => `<div style="display:flex;justify-content:space-between;margin-top:4px"><span>${esc(r.name)}</span><b>${(r.netAreaM2 || 0).toFixed(2)} m²</b></div>`).join('') || '<div>Kapalı mahal yok</div>'}
                </div>
                <div style="border:1px solid #cbd5e1;padding:8px;border-radius:6px;max-height:145px;overflow:auto">
                  <strong>MODÜL POZ LİSTESİ (${(p.modules || []).length} Adet)</strong>
                  ${(p.modules || []).slice(0, 14).map((m, idx) => `<div style="display:flex;justify-content:space-between;margin-top:3px"><span>P${idx + 1} · ${esc(m.code)}</span><span>${S.toDisplayUnit(m.w, unit)}×${S.toDisplayUnit(m.d, unit)}×${S.toDisplayUnit(m.h, unit)} ${unit}</span></div>`).join('') || '<div>Modül yok</div>'}
                </div>
                <div style="border:1px solid #cbd5e1;padding:8px;border-radius:6px">
                  <strong>ERGONOMİ DENETİMİ (%${audit.score})</strong>
                  ${audit.checks.map((c) => `<div style="margin-top:3px;color:${c.ok ? '#166534' : '#b45309'}">${c.ok ? '✓' : '⚠'} ${esc(c.title)}: ${esc(c.detail)}</div>`).join('')}
                </div>
              </div>
            </div>
            <div style="border-top:2px solid #1e293b;padding-top:8px;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;font-size:11.5px">
              <div><small style="color:#64748b;display:block">PROJE / MÜŞTERİ</small><strong>${esc(custIn.value)}</strong></div>
              <div><small style="color:#64748b;display:block">MİMAR / OFİS</small><strong>${esc(archIn.value)}</strong></div>
              <div><small style="color:#64748b;display:block">ÖLÇEK & BİRİM</small><strong>${esc(scaleSel.value)} · ${unit.toUpperCase()}</strong></div>
              <div><small style="color:#64748b;display:block">TARİH & PAFTA NO</small><strong>${today} · A-101</strong></div>
            </div>
          </div>
        `;
      }

      for (const ctrl of [archIn, custIn, scaleSel]) ctrl.addEventListener('input', renderSheet);
      renderSheet();

      const foot = el('div', 'pro-dlg-foot');
      const dlHtml = el('button', 'studio-btn studio-btn-featured', 'Antetli HTML Pafta İndir');
      dlHtml.type = 'button';
      dlHtml.addEventListener('click', () => {
        const docHtml = `<!doctype html><html lang="tr"><meta charset="utf-8"><title>Mimari Pafta - ${esc(custIn.value)}</title><body style="font-family:system-ui,sans-serif;margin:18px">${sheetBox.innerHTML}</body></html>`;
        const url = URL.createObjectURL(new Blob([docHtml], { type: 'text/html;charset=utf-8' }));
        const a = el('a'); a.href = url; a.download = 'budeka-mimari-pafta-A101.html'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      const pdfBtn = el('button', 'studio-primary', 'A3 PDF İndir');
      pdfBtn.type = 'button';
      pdfBtn.addEventListener('click', () => { dlg.close(); app.exportLayoutPDF(); });
      const closeB = el('button', 'studio-btn', 'Kapat');
      closeB.type = 'button';
      closeB.addEventListener('click', () => dlg.close());
      foot.append(dlHtml, pdfBtn, closeB);
      dlg.append(foot);
      if (!dlg.open) dlg.showModal();
    }

    // ==========================================================================
    // 8. SKETCHUP SAĞ AKORDEON TEPSİ (DEFAULT TRAY — DÜŞÜK METİNLİ & GÖRSEL)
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

      // 1. Entity Info (Seçili Öğe & Anlık Ölçü)
      makeTray('📐 Öğe Bilgisi', true, (b) => {
        if (!sel) {
          const rCount = (store.rooms || []).length;
          const netSum = (store.rooms || []).reduce((a, r) => a + (r.netAreaM2 || 0), 0);
          b.append(el('div', 'pro-stat-strip', `${rCount} Mahal (${netSum.toFixed(2)} m²) · ${(store.project.walls || []).length} Duvar · ${(store.project.modules || []).length} Modül`));
          return;
        }
        b.append(el('strong', '', `${sel.code || sel.name || selType}`));
        if (selType === 'module') {
          const row = el('div', 'pro-inline-3');
          const mkIn = (k, lbl) => {
            const w = el('label', 'prop-field', `${lbl} (${unit})`);
            const inp = el('input', 'studio-search');
            inp.type = 'number'; inp.step = 'any';
            inp.value = S.toDisplayUnit(sel[k], unit);
            inp.addEventListener('change', () => {
              const mm = S.fromDisplayUnit(inp.value, unit);
              if (Number.isFinite(mm) && mm >= 80) {
                store.mutate((p) => { const m = p.modules.find((x) => x.id === sel.id); if (m) m[k] = mm; }, { reason: 'tray_mod_dim' });
              }
            });
            w.append(inp);
            return w;
          };
          row.append(mkIn('w', 'En'), mkIn('d', 'Der.'), mkIn('h', 'Boy'));
          b.append(row);
          const bCarcass = el('button', 'studio-btn studio-btn-featured studio-full', 'Gövde & Arkalık (ADeko 22)');
          bCarcass.type = 'button';
          bCarcass.addEventListener('click', openCarcassConfigurator);
          const bCells = el('button', 'studio-btn studio-full', '⊞ Hücre Bazlı İç Bölme');
          bCells.type = 'button';
          bCells.addEventListener('click', openCellSplitterModal);
          b.append(bCarcass, bCells);
        } else if (selType === 'wall') {
          const wm = global.ADekoGeometry.wallMetrics(sel);
          const row = el('div', 'studio-tool-grid');
          const lWrap = el('label', 'prop-field', `Boy (${unit})`);
          const lInp = el('input', 'studio-search');
          lInp.type = 'number'; lInp.step = 'any'; lInp.value = S.toDisplayUnit(wm.len, unit);
          const tWrap = el('label', 'prop-field', `Kalınlık (${unit})`);
          const tInp = el('input', 'studio-search');
          tInp.type = 'number'; tInp.step = 'any'; tInp.value = S.toDisplayUnit(sel.thickness || 150, unit);
          const applyW = () => S.resizeWallSmart(store, sel.id, S.fromDisplayUnit(lInp.value, unit), S.fromDisplayUnit(tInp.value, unit), sel.height || 2700);
          lInp.addEventListener('change', applyW);
          tInp.addEventListener('change', applyW);
          lWrap.append(lInp); tWrap.append(tInp);
          row.append(lWrap, tWrap);
          b.append(row);
          const rsRow = el('div', 'pro-inline-3');
          for (const [stId, stLbl, stCls] of [['existing', 'Mevcut', ''], ['demolish', 'Yıkılacak', 'pro-reno-dem'], ['new_wall', 'Yeni Duvar', 'pro-reno-new']]) {
            const curSt = sel.renoStatus || 'existing';
            const sb = el('button', `studio-btn ${stCls}` + (curSt === stId ? ' active' : ''), stLbl);
            sb.type = 'button';
            sb.addEventListener('click', () => {
              S.setWallRenovationStatus(store, sel.id, stId);
              app.canvas2d?.requestDraw();
              renderSketchUpTray(container);
            });
            rsRow.append(sb);
          }
          b.append(rsRow);
        } else if (selType === 'opening') {
          const flipB = el('button', 'studio-btn studio-btn-featured studio-full', '⇄ Kapı Açılış Yönünü Çevir');
          flipB.type = 'button';
          flipB.addEventListener('click', () => {
            const res = S.flipOpeningSwing(store, sel.id);
            if (res) app.toast(`Açılım: ${res.hingeSide === 'R' ? 'Sağ' : 'Sol'} · ${res.swingOut ? 'Dışa' : 'İçe'}`);
          });
          b.append(flipB);
        }
      });

      // 2. Canlı 3D Kesit Düzlemi & Güneş Gölgesi (SketchUp Section Plane + Shadows)
      makeTray('✂ 3D Kesit & ☀ Gölge', true, (b) => {
        const secState = Object.assign({ enabled: false, axis: 'y', ratio: 0.55, flip: false }, app.scene3d?.sectionPlaneState || {});
        const axisBar = el('div', 'pro-std-views-grid');
        for (const [ax, lbl] of [['off', 'Kapalı'], ['y', 'Plan Z'], ['x', 'Kesit X'], ['z', 'Kesit Y']]) {
          const active = ax === 'off' ? !secState.enabled : (secState.enabled && secState.axis === ax);
          const ab = el('button', 'studio-btn' + (active ? ' active' : ''), lbl);
          ab.type = 'button';
          ab.addEventListener('click', () => {
            if (ax === 'off') secState.enabled = false;
            else { secState.enabled = true; secState.axis = ax; if (store.ui.viewMode === '2d') app.setViewMode('3d'); }
            app.scene3d?.setSectionPlane(secState);
            renderSketchUpTray(container);
          });
          axisBar.append(ab);
        }
        b.append(axisBar);

        if (secState.enabled) {
          const slRow = el('div', 'pro-slider-row');
          const sl = el('input'); sl.type = 'range'; sl.min = '0.1'; sl.max = '0.95'; sl.step = '0.02'; sl.value = String(secState.ratio);
          sl.addEventListener('input', () => {
            secState.ratio = Number(sl.value);
            app.scene3d?.setSectionPlane(secState);
          });
          const flipBtn = el('button', 'studio-btn', '⇄');
          flipBtn.type = 'button'; flipBtn.title = 'Kesit yönünü ters çevir';
          flipBtn.addEventListener('click', () => {
            secState.flip = !secState.flip;
            app.scene3d?.setSectionPlane(secState);
          });
          slRow.append(el('small', '', 'Kesit:'), sl, flipBtn);
          b.append(slRow);
        }

        const solState = Object.assign({ hour: 13.5, month: 6, northDeg: 0 }, app.scene3d?.solarState || {});
        const sunRow = el('div', 'pro-slider-row');
        const sunLbl = el('small', '', `☀ ${Math.floor(solState.hour)}:00`);
        const sunSl = el('input'); sunSl.type = 'range'; sunSl.min = '7'; sunSl.max = '19'; sunSl.step = '0.5'; sunSl.value = String(solState.hour);
        sunSl.addEventListener('input', () => {
          solState.hour = Number(sunSl.value);
          const res = app.scene3d?.setSolarTime(solState);
          sunLbl.textContent = `☀ ${res ? res.label : Math.floor(solState.hour) + ':00'}`;
        });
        sunRow.append(sunLbl, sunSl);
        b.append(sunRow);
      });

      // 3. Mimari Ergonomi Denetimi
      if (S.auditArchitecturalErgonomics) {
        const audit = S.auditArchitecturalErgonomics(store.project);
        makeTray(`✓ Mimari Denetim (%${audit.score})`, true, (b) => {
          for (const c of audit.checks) {
            const pill = el('div', 'pro-audit-row ' + (c.ok ? 'is-ok' : 'is-warn'));
            pill.innerHTML = `<strong>${c.ok ? '✓' : '⚠'} ${esc(c.title)}</strong><span>${esc(c.detail)}</span>`;
            b.append(pill);
          }
        });
      }

      // 4. Kamera & Sahneler
      makeTray('🎥 Kamera & Sahneler', false, (b) => {
        const projRow = el('div', 'studio-tool-grid');
        const isOrtho = store.ui.cameraProjection === 'orthographic';
        const bPersp = el('button', 'studio-btn' + (!isOrtho ? ' active' : ''), 'Perspektif');
        const bOrtho = el('button', 'studio-btn' + (isOrtho ? ' active' : ''), 'Paralel');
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
        humanChk.append(hInp, el('span', '', '180 cm İnsan Ölçeği'));
        b.append(humanChk);

        const sceneList = el('div', 'pro-scene-list');
        for (const sc of scenes) {
          const sb = el('button', 'studio-btn studio-full', sc.name);
          sb.type = 'button';
          sb.addEventListener('click', () => activateScene(sc));
          sceneList.append(sb);
        }
        const addSc = el('button', 'studio-primary studio-full', '+ Sahne Kaydet');
        addSc.type = 'button';
        addSc.addEventListener('click', () => {
          store.mutate((p) => {
            const list = S.ensureDefaultScenes(p);
            list.push({
              id: global.ADekoWizards.uid('sc'),
              name: `Sahne ${list.length + 1}`,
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

      // 5. Katmanlar (Tags)
      makeTray('🏷 Katmanlar (Tags)', false, (b) => {
        for (const lyr of store.project.layers || []) {
          const row = el('label', 'pro-check-item');
          const chk = el('input'); chk.type = 'checkbox'; chk.checked = lyr.visible !== false;
          chk.addEventListener('change', () => store.toggleLayerProp(lyr.id, 'visible'));
          const dot = el('span', 'pro-layer-dot');
          dot.style.background = lyr.color || '#1f6b5c';
          row.append(chk, dot, el('span', '', lyr.name));
          b.append(row);
        }
      });

      // 6. Araç İpucu (Varsayılan kapalı -> sıfır metin kalabalığı)
      makeTray('💡 Araç İpucu', false, (b) => {
        b.append(el('strong', 'pro-inst-title', inst.title), el('p', 'studio-note', inst.steps));
      });
    }


    // ==========================================================================
    // 9. AKILLI ODA KURULUM MERKEZİ (MUTFAK · BANYO · GARDIROP / VESTİYER / TV)
    // ==========================================================================
    function openSmartSetupHub(initialTab) {
      const dlg = ensureDialog('studio-smart-setup-dialog', false);
      dlg.classList.add('pro-visual-blank-dlg');
      dialogHeader(dlg, 'Otomatik Oda & Mobilya Kurulumu', '');

      let tab = ['kitchen', 'bath', 'furniture'].includes(initialTab) ? initialTab : 'kitchen';
      const tabRow = el('div', 'pro-mode-cards');
      const mkTab = (id, svgP, label) => {
        const b = el('button', 'studio-btn pro-mode-card');
        b.type = 'button';
        b.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${svgP}</svg><span>${label}</span>`;
        b.addEventListener('click', () => { tab = id; renderHub(); });
        return b;
      };
      const bKit = mkTab('kitchen', '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 11h18M9 11v9M15 4v7"/>', 'Mutfak Kur');
      const bBath = mkTab('bath', '<path d="M4 12h16v5a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-5z"/><path d="M6 12V6a2 2 0 0 1 4 0v1"/>', 'Banyo Kur');
      const bFurn = mkTab('furniture', '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M12 3v18M9.5 11v2M14.5 11v2"/>', 'Gardırop / TV / Antre');
      tabRow.append(bKit, bBath, bFurn);
      dlg.append(tabRow);

      const body = el('div', 'pro-dlg-section');
      dlg.append(body);

      const ensureRoomIfEmpty = (wMm, dMm, name) => {
        if (!(store.project.walls || []).length) {
          const proj = global.ADekoWizards.buildEmptyRoomProject({ name, width: wMm, depth: dMm, height: 2700, thickness: 150 });
          store.loadProjectObject(proj);
        }
      };

      function makeCardGrid(cards) {
        const gWrap = el('div', 'studio-edit-grid');
        for (const c of cards) {
          const card = el('button', 'studio-btn pro-setup-card');
          card.type = 'button';
          card.innerHTML = `<strong>${esc(c.title)}</strong><span>${esc(c.sub)}</span>`;
          card.addEventListener('click', c.onClick);
          gWrap.append(card);
        }
        return gWrap;
      }

      function renderHub() {
        body.replaceChildren();
        bKit.classList.toggle('active', tab === 'kitchen');
        bBath.classList.toggle('active', tab === 'bath');
        bFurn.classList.toggle('active', tab === 'furniture');

        if (tab === 'kitchen') {
          ensureRoomIfEmpty(3800, 3000, 'Mutfak');
          const alts = S.generateAutoKitchenAlternatives(store.project, { includeFridge: true, fridgeWidthMm: 800 });
          const cards = alts.map((alt) => ({
            title: alt.title,
            sub: `${alt.modules.length} modül · Tezgâh, Baza, Taç ve Tesisat Hizalı`,
            onClick: () => {
              store.mutate((p) => {
                p.modules = alt.modules;
                p.globalStyle = Object.assign({}, p.globalStyle || {}, { autoCountertop: true, autoPlinth: true, autoCrown: true, autoBacksplash: true });
              }, { reason: 'smart_kitchen' });
              dlg.close();
              app.setViewMode('split');
              app.canvas2d?.fitView();
              app.toast(alt.title + ' uygulandı');
            }
          }));
          body.append(makeCardGrid(cards));
          const advBtn = el('button', 'studio-btn studio-full', 'Detaylı Mutfak Parametreleri (Buzdolabı Yönü / Boşluklar)…');
          advBtn.type = 'button';
          advBtn.addEventListener('click', () => { dlg.close(); openAutoKitchenDialog(); });
          body.append(advBtn);
        } else if (tab === 'bath') {
          const cards = [
            {
              title: 'Aile Banyosu + Çamaşır Kulesi',
              sub: '90×90 Duşakabin · Hilton Lavabo & LED Ayna · Asma Klozet · Çamaşır/Kurutma Kabini · Havlupan',
              onClick: () => {
                ensureRoomIfEmpty(2600, 2200, 'Banyo');
                const r = S.applyAutoBathroomLayout(store, 'family_laundry');
                dlg.close(); app.setViewMode('split'); app.canvas2d?.fitView();
                app.toast(`Banyo kuruldu (${r.count} modül + su/priz tesisatı)`);
              }
            },
            {
              title: 'Modern Walk-in Duşlu Banyo',
              sub: '120×90 Walk-in Cam Duş · Hilton Lavabo & LED Ayna · Asma Klozet · Boy Kirli Sepetli Dolap',
              onClick: () => {
                ensureRoomIfEmpty(2500, 2000, 'Banyo');
                const r = S.applyAutoBathroomLayout(store, 'walkin_modern');
                dlg.close(); app.setViewMode('split'); app.canvas2d?.fitView();
                app.toast(`Walk-in duşlu banyo kuruldu (${r.count} modül)`);
              }
            },
            {
              title: 'Kompakt Banyo / Misafir WC',
              sub: 'Hilton Lavabo Dolabı · LED Ayna · Gömme Rezervuarlı Asma Klozet · Su Tesisatı',
              onClick: () => {
                ensureRoomIfEmpty(1600, 1400, 'Misafir WC');
                const r = S.applyAutoBathroomLayout(store, 'compact_wc');
                dlg.close(); app.setViewMode('split'); app.canvas2d?.fitView();
                app.toast(`Misafir WC kuruldu (${r.count} modül)`);
              }
            }
          ];
          body.append(makeCardGrid(cards));
        } else {
          const cards = [
            {
              title: 'Duvardan Duvara Tam Sığan Gardırop',
              sub: 'Duvar net ölçüsünü otomatik okur; sıfır boşlukla sürgülü veya eşit kapaklı gardırop böler',
              onClick: () => {
                ensureRoomIfEmpty(3600, 3200, 'Yatak Odası');
                const r = S.applyAutoFurnitureLayout(store, 'wardrobe_wall');
                dlg.close(); app.setViewMode('split'); app.canvas2d?.fitView();
                app.toast(`Gardırop duvara tam sığdırıldı (${r.count} modül)`);
              }
            },
            {
              title: 'L-Tipi Giyinme Odası',
              sub: '95×95 L-Köşe Dolap + Açık Askı/Çekmece + Menteşeli Yan Modüller',
              onClick: () => {
                ensureRoomIfEmpty(3200, 2600, 'Giyinme Odası');
                const r = S.applyAutoFurnitureLayout(store, 'dressing_l');
                dlg.close(); app.setViewMode('split'); app.canvas2d?.fitView();
                app.toast(`L-Tipi giyinme odası kuruldu (${r.count} modül)`);
              }
            },
            {
              title: 'Antre Vestiyer & Ayakkabılık',
              sub: 'Giriş duvarına ortalı boy portmanto, ayakkabılık ve askılık ünitesi',
              onClick: () => {
                ensureRoomIfEmpty(2600, 1800, 'Antre');
                const r = S.applyAutoFurnitureLayout(store, 'vestiyer');
                dlg.close(); app.setViewMode('split'); app.canvas2d?.fitView();
                app.toast('Antre vestiyer yerleşimi tamamlandı');
              }
            },
            {
              title: 'Salon TV Ünitesi & Kitaplık',
              sub: 'Asma TV Alt Konsol + Kalkar Kapaklı Üst Raf + Yan Dekoratif Kitaplık',
              onClick: () => {
                ensureRoomIfEmpty(4400, 3600, 'Salon');
                const r = S.applyAutoFurnitureLayout(store, 'tv_wall');
                dlg.close(); app.setViewMode('split'); app.canvas2d?.fitView();
                app.toast(`Salon TV ünitesi kuruldu (${r.count} modül)`);
              }
            }
          ];
          body.append(makeCardGrid(cards));
        }
      }

      const foot = el('div', 'pro-dlg-foot');
      const closeB = el('button', 'studio-btn', 'Kapat');
      closeB.type = 'button';
      closeB.addEventListener('click', () => dlg.close());
      foot.append(closeB);
      dlg.append(foot);
      renderHub();
      if (!dlg.open) dlg.showModal();
    }

    // ==========================================================================
    // 10. EV TADİLATI: YIKIM / YENİ DUVAR PLANI & TEK TIK METRAJ / TEKLİF
    // ==========================================================================
    function openRenovationDialog() {
      const dlg = ensureDialog('studio-renovation-dialog', false);
      dlg.classList.add('pro-visual-blank-dlg');
      dialogHeader(dlg, 'Ev Tadilatı · Yıkım / Yeni Duvar & Metraj', '');
      const unit = store.ui.displayUnit || 'cm';

      const body = el('div', 'pro-dlg-section');
      dlg.append(body);

      function renderReno() {
        body.replaceChildren();
        const walls = store.project.walls || [];
        if (walls.length) {
          const wallBox = el('div', 'pro-reno-walls');
          for (const w of walls) {
            const row = el('div', 'pro-reno-wall-row');
            const len = Math.round(Math.hypot(w.x2 - w.x1, w.y2 - w.y1));
            row.append(el('strong', '', `${w.name || 'Duvar'} (${S.formatLength(len, unit)})`));
            const pills = el('div', 'studio-unit-pills');
            const cur = w.renoStatus || 'existing';
            for (const [id, lbl] of [['existing', 'Mevcut'], ['demolish', 'Yıkılacak'], ['new_wall', 'Yeni Duvar']]) {
              const b = el('button', 'studio-unit-pill' + (cur === id ? ' active reno-' + id : ''), lbl);
              b.type = 'button';
              b.addEventListener('click', () => {
                S.setWallRenovationStatus(store, w.id, id);
                app.canvas2d?.requestDraw();
                renderReno();
              });
              pills.append(b);
            }
            row.append(pills);
            wallBox.append(row);
          }
          body.append(wallBox);
        }

        const sum = S.computeRenovationSummary(store.project);
        const cards = el('div', 'pro-reno-metrics');
        const items = [
          ['Duvar Kırım / Yıkım', `${sum.demolishWallM2.toFixed(2)} m²`, `${sum.demolishCount} duvar`],
          ['Yeni Duvar / Alçıpan', `${sum.newWallM2.toFixed(2)} m²`, `${sum.newWallCount} duvar`],
          ['Zemin Seramik / Parke', `${sum.floorWithWasteM2.toFixed(2)} m²`, `Net ${sum.netFloorM2.toFixed(2)} m² + %10 fire`],
          ['Net Duvar Boya / Fayans', `${sum.netWallPaintTileM2.toFixed(2)} m²`, 'Kapı & pencere düşülmüş'],
          ['Doğrama & Tesisat', `${sum.doorCount} Kapı · ${sum.windowCount} Pencere`, `${sum.plumbingCount} Su · ${sum.electricCount} Elektrik · ${sum.gasFlueCount} Gaz/Baca`],
          ['Sabit Mobilya İmalatı', `${sum.totalModules} Modül (~${sum.estPlates18mm} Plaka)`, `Mutfak: ${sum.kitchenCount} · Banyo: ${sum.bathCount} · Dolap/TV: ${sum.furnitureCount}`]
        ];
        for (const [k, v, sub] of items) {
          const m = el('div', 'pro-reno-card');
          m.innerHTML = `<small>${esc(k)}</small><strong>${esc(v)}</strong><span>${esc(sub)}</span>`;
          cards.append(m);
        }
        body.append(cards);
      }

      const foot = el('div', 'pro-dlg-foot');
      const toWorkBtn = el('button', 'studio-primary', 'Metrajı İş Takibi & Teklife Aktar');
      toWorkBtn.type = 'button';
      toWorkBtn.addEventListener('click', () => {
        const count = S.transferRenovationToWorkItems(store);
        dlg.close();
        const workTab = D.querySelector('.studio-nav [data-stage="work"]');
        if (workTab) workTab.click();
        app.toast(`${count} tadilat iş kalemi teklife aktarıldı`);
      });
      const closeB = el('button', 'studio-btn', 'Kapat');
      closeB.type = 'button';
      closeB.addEventListener('click', () => dlg.close());
      foot.append(closeB, toWorkBtn);
      dlg.append(foot);
      renderReno();
      if (!dlg.open) dlg.showModal();
    }


    // ==========================================================================
    // 11. ADEKO HÜCRE BAZLI SERBEST DOLAP İÇİ BÖLÜCÜ (CELL TREE — MADDE 2)
    // ==========================================================================
    function openCellSplitterModal() {
      let mod = store.ui.selectedType === 'module' ? store.getSelectedEntity() : null;
      if (!mod) {
        mod = (store.project.modules || []).find((m) => !m.isDecor && !m.isStandaloneAppliance) || null;
        if (mod) store.select('module', mod.id);
      }
      if (!mod || mod.isDecor || mod.isStandaloneAppliance) {
        app.toast('Hücre içi bölme için sahnede bir dolap/gardırop seçin.');
        return;
      }

      const dlg = ensureDialog('studio-cell-splitter-dialog', true);
      dialogHeader(dlg, `Hücre Bazlı Dolap İçi Bölücü — ${mod.code} (${mod.w / 10}×${mod.h / 10} cm)`, '');

      let draftTree = mod.cellTree ? JSON.parse(JSON.stringify(mod.cellTree)) : S.createCellPreset(mod.category === 'wardrobe' ? 'wardrobe_hybrid' : (mod.category === 'bath' && mod.h > 1200 ? 'bath_laundry_tall' : 'single_default'));
      let selectedCellId = null;

      const presetRow = el('div', 'pro-chip-row');
      for (const [pid, plbl] of [
        ['wardrobe_hybrid', 'Gardırop (Askı+Çekmece / Raf + Yüklük)'],
        ['double_hang', 'Çift Askı + Yan Raf'],
        ['bath_laundry_tall', 'Banyo Boy (Kirli Sepeti + Raf)'],
        ['vestiyer_niche', 'Vestiyer (Boy Askı + Niş + Ayakkabılık)'],
        ['single_default', 'Sıfırla (Tek Hücre)']
      ]) {
        const pb = el('button', 'studio-btn pro-chip-btn', plbl);
        pb.type = 'button';
        pb.addEventListener('click', () => {
          draftTree = S.createCellPreset(pid);
          selectedCellId = null;
          renderSplitter();
        });
        presetRow.append(pb);
      }
      dlg.append(presetRow);

      const splitWrap = el('div', 'pro-blank-split');
      const svgBox = el('div', 'pro-blueprint-box');
      const ctrlBox = el('div', 'pro-dlg-section');
      splitWrap.append(svgBox, ctrlBox);
      dlg.append(splitWrap);

      const contentLabels = {
        shelves: 'Hareketli Raf',
        hang_drawers: 'Askı + Alt İç Çekmece',
        hang_single: 'Tek Askı Borusu',
        hang_double: 'Alt/Üst Çift Askı',
        drawers_inner: 'Çekmece Grubu',
        laundry_basket: 'Frenli Kirli Sepeti',
        open_niche: 'Açık Dekoratif Niş'
      };
      const doorLabels = {
        none: 'Kapaksız (Açık / Dış Sürgü)',
        left: 'Sol Menteşe Kapak',
        right: 'Sağ Menteşe Kapak',
        double: 'Çift Açılır Kapak',
        lift: 'Kalkar / Devrilir Makaslı',
        drawer_ext: 'Dış Çekmece Klapası'
      };

      function renderSplitter() {
        const previewMod = Object.assign({}, mod, { cellTree: draftTree });
        const compiled = S.compileCellTree(previewMod, store.project);
        const leaves = (compiled?.elevCells || []).filter((c) => c.kind === 'leaf');
        if (!selectedCellId || !leaves.some((l) => l.id === selectedCellId)) {
          selectedCellId = leaves[0]?.id || null;
        }

        // SVG Önden Hücre Şeması
        const W = mod.w, H = mod.h;
        const sc = Math.min(260 / W, 240 / H);
        const rw = W * sc, rh = H * sc;
        const ox = (290 - rw) / 2, oy = (265 - rh) / 2;
        const sx = (u) => ox + (W / 2 + u) * sc;
        const sy = (v) => oy + (H - v) * sc;

        svgBox.replaceChildren();
        const svgNS = 'http://www.w3.org/2000/svg';
        const svg = D.createElementNS(svgNS, 'svg');
        svg.setAttribute('viewBox', '0 0 290 265');
        svg.setAttribute('class', 'pro-blueprint-svg');
        const outer = D.createElementNS(svgNS, 'rect');
        for (const [k, v] of [['x', ox], ['y', oy], ['width', rw], ['height', rh], ['fill', '#e2e8f0'], ['stroke', '#0f172a'], ['stroke-width', '2']]) outer.setAttribute(k, String(v));
        svg.append(outer);

        for (const ec of (compiled?.elevCells || [])) {
          const cx = sx(ec.x0), cy = sy(ec.y1), cw = (ec.x1 - ec.x0) * sc, ch = (ec.y1 - ec.y0) * sc;
          if (ec.kind !== 'leaf') {
            const dRect = D.createElementNS(svgNS, 'rect');
            for (const [k, v] of [['x', cx], ['y', cy], ['width', Math.max(1.8, cw)], ['height', Math.max(1.8, ch)], ['fill', '#475569']]) dRect.setAttribute(k, String(v));
            svg.append(dRect);
          } else {
            const isSel = ec.id === selectedCellId;
            const gCell = D.createElementNS(svgNS, 'g');
            gCell.style.cursor = 'pointer';
            const r = D.createElementNS(svgNS, 'rect');
            for (const [k, v] of [['x', cx], ['y', cy], ['width', cw], ['height', ch], ['fill', isSel ? '#ccfbf1' : '#ffffff'], ['stroke', isSel ? '#0f766e' : '#94a3b8'], ['stroke-width', isSel ? '2.2' : '1']]) r.setAttribute(k, String(v));
            gCell.append(r);
            const t = D.createElementNS(svgNS, 'text');
            t.setAttribute('x', String(cx + cw / 2));
            t.setAttribute('y', String(cy + ch / 2 + 3));
            t.setAttribute('text-anchor', 'middle');
            t.setAttribute('font-size', '8.5');
            t.setAttribute('font-weight', '700');
            t.setAttribute('fill', isSel ? '#065f46' : '#334155');
            t.textContent = `${Math.round((ec.x1 - ec.x0) / 10)}×${Math.round((ec.y1 - ec.y0) / 10)}`;
            gCell.append(t);
            gCell.addEventListener('click', () => { selectedCellId = ec.id; renderSplitter(); });
            svg.append(gCell);
          }
        }
        svgBox.append(svg);

        // Sağ Kontrol Kolonu
        ctrlBox.replaceChildren();
        const activeLeaf = leaves.find((l) => l.id === selectedCellId);
        if (activeLeaf) {
          const head = el('strong', '', `Seçili Hücre: ${Math.round((activeLeaf.x1 - activeLeaf.x0) / 10)} × ${Math.round((activeLeaf.y1 - activeLeaf.y0) / 10)} cm`);
          const splitBtns = el('div', 'studio-tool-grid');
          const bSplitV = el('button', 'studio-btn studio-btn-featured', '┃ Dikey Böl (Dikme)');
          bSplitV.type = 'button';
          bSplitV.addEventListener('click', () => { S.splitCabinetCell(draftTree, activeLeaf.id, 'V', 0.5); renderSplitter(); });
          const bSplitH = el('button', 'studio-btn studio-btn-featured', '━ Yatay Böl (Tabla)');
          bSplitH.type = 'button';
          bSplitH.addEventListener('click', () => { S.splitCabinetCell(draftTree, activeLeaf.id, 'H', 0.5); renderSplitter(); });
          splitBtns.append(bSplitV, bSplitH);

          const fCont = el('label', 'prop-field', 'Hücre İç Donanımı');
          const sCont = el('select', 'studio-search');
          for (const [cid, clbl] of Object.entries(contentLabels)) { const o = el('option', '', clbl); o.value = cid; sCont.append(o); }
          sCont.value = activeLeaf.content || 'shelves';
          sCont.addEventListener('change', () => { S.updateCabinetCell(draftTree, activeLeaf.id, { content: sCont.value }); renderSplitter(); });
          fCont.append(sCont);

          const row2 = el('div', 'studio-edit-grid');
          const fCnt = el('label', 'prop-field', 'Raf / Çekmece Adedi');
          const iCnt = el('input', 'studio-search'); iCnt.type = 'number'; iCnt.min = '0'; iCnt.max = '8'; iCnt.value = String(activeLeaf.count ?? 2);
          iCnt.addEventListener('change', () => { S.updateCabinetCell(draftTree, activeLeaf.id, { count: Number(iCnt.value) }); renderSplitter(); });
          fCnt.append(iCnt);

          const fDoor = el('label', 'prop-field', 'Hücre Ön Kapağı');
          const sDoor = el('select', 'studio-search');
          for (const [did, dlbl] of Object.entries(doorLabels)) { const o = el('option', '', dlbl); o.value = did; sDoor.append(o); }
          sDoor.value = activeLeaf.doorMode || 'none';
          sDoor.addEventListener('change', () => { S.updateCabinetCell(draftTree, activeLeaf.id, { doorMode: sDoor.value }); renderSplitter(); });
          fDoor.append(sDoor);
          row2.append(fCnt, fDoor);

          const stat = el('div', 'pro-stat-strip', `Üretim: ${compiled.cutParts.reduce((a, p) => a + p.qty, 0)} iç/kapak parça · ${compiled.hw.hinges} menteşe · ${compiled.hw.tandemRunners} ray · ${compiled.hw.hangingRods} askı`);
          ctrlBox.append(head, splitBtns, fCont, row2, stat);
        }
      }

      const foot = el('div', 'pro-dlg-foot');
      const clearB = el('button', 'studio-btn', 'Standart Modüle Dön');
      clearB.type = 'button';
      clearB.addEventListener('click', () => {
        store.mutate((p) => { const t = p.modules.find((x) => x.id === mod.id); if (t) delete t.cellTree; }, { reason: 'cell_tree_cleared' });
        dlg.close(); app.toast('Standart modül yapısına dönüldü');
      });
      const applyB = el('button', 'studio-primary', 'Hücre Kurgusunu Uygula');
      applyB.type = 'button';
      applyB.addEventListener('click', () => {
        store.mutate((p) => {
          const t = p.modules.find((x) => x.id === mod.id);
          if (t) { delete t.panelConfig; t.cellTree = JSON.parse(JSON.stringify(draftTree)); }
        }, { reason: 'cell_tree_applied' });
        dlg.close();
        app.setViewMode('split');
        app.toast(`${mod.code} hücre bazlı iç kurgu 3D ve kesim listesine uygulandı`);
      });
      foot.append(clearB, applyB);
      dlg.append(foot);
      renderSplitter();
      if (!dlg.open) dlg.showModal();
    }

    // ==========================================================================
    // 12. ADEKO SATIN ALMA HIRDAVAT BOM & TEZGAH İMALAT REÇETESİ (MADDE 3 & 5)
    // ==========================================================================
    function openHardwareBomModal() {
      const dlg = ensureDialog('studio-hardware-bom-dialog', true);
      dialogHeader(dlg, 'Hırdavat Satın Alma Reçetesi (BOM) & Tezgâh İmalat Detayı', '');

      const body = el('div', 'pro-dlg-section');
      dlg.append(body);

      function renderBom() {
        body.replaceChildren();
        const style = store.project.globalStyle = store.project.globalStyle || {};
        const M = global.ADekoMaterials;
        const topControls = el('div', 'pro-chip-row');

        const brandSel = el('select', 'studio-search'); brandSel.style.maxWidth = '280px';
        for (const b of M.HARDWARE_BRANDS) { const o = el('option', '', b.name); o.value = b.id; brandSel.append(o); }
        brandSel.value = style.hardwareBrandId || M.HARDWARE_BRANDS[0].id;
        brandSel.addEventListener('change', () => {
          store.mutate((p) => { p.globalStyle.hardwareBrandId = brandSel.value; }, { reason: 'hw_brand' });
          renderBom();
        });

        const jointSel = el('select', 'studio-search'); jointSel.style.maxWidth = '230px';
        for (const [jv, jlbl] of [['butt_mason', 'Tezgâh Köşe: 90° Kurt Ağzı'], ['miter_45', 'Tezgâh Köşe: 45° Gönye Kesim']]) {
          const o = el('option', '', jlbl); o.value = jv; jointSel.append(o);
        }
        jointSel.value = style.countertopJointType || 'butt_mason';
        jointSel.addEventListener('change', () => {
          store.mutate((p) => { p.globalStyle.countertopJointType = jointSel.value; }, { reason: 'ct_joint' });
          renderBom();
        });
        topControls.append(brandSel, jointSel);
        body.append(topControls);

        const H = global.ADekoCAM.generateHardwareList(store.project);
        const asm = store.assemblies || global.ADekoGeometry.buildAutoAssemblies(store.project);

        // Tezgâh Plaka Parçaları & Görünen Yan Bitiş Panelleri Özeti
        const slabStrip = el('div', 'pro-stat-strip');
        const slabTxt = (asm.slabPieces || []).map((sp) => `Parça ${sp.pieceNo}: ${sp.lengthMm}×${sp.depthMm} mm (${sp.jointNote}${sp.cutouts ? ' · ' + sp.cutouts + ' CNC Evye/Ocak Deliği' : ''})`).join(' | ') || 'Tezgâh yok';
        const epCount = (asm.endPanels || []).length;
        slabStrip.textContent = `Tezgâh İmalat (Max Plaka ${asm.maxSlabMm || 3100} mm): ${slabTxt} · Görünen Yan Bitiş Dikmesi: ${epCount} adet`;
        body.append(slabStrip);

        // Hırdavat Tablosu
        const wrap = el('div', 'studio-table-wrap');
        const tbl = el('table', 'studio-table');
        const thead = el('tr');
        for (const h of ['SKU Kodu', 'Hırdavat / Aksesuar Kalemi', 'Marka', 'Miktar', 'Birim Fiyat', 'Toplam']) thead.append(el('th', '', h));
        tbl.append(thead);
        for (const it of H.bomItems || []) {
          const tr = el('tr');
          tr.append(
            el('td', '', it.sku),
            el('td', '', it.name),
            el('td', '', it.brand),
            el('td', '', `${it.qty} ${it.unit}`),
            el('td', '', `${it.unitPrice.toLocaleString('tr-TR')} TL`),
            el('td', '', `${it.totalPrice.toLocaleString('tr-TR')} TL`)
          );
          tbl.append(tr);
        }
        wrap.append(tbl);
        body.append(wrap);
        body.append(el('strong', '', `Toplam Hırdavat & Mekanizma Bütçesi: ${(H.bomTotalCost || 0).toLocaleString('tr-TR')} TL`));
      }

      const foot = el('div', 'pro-dlg-foot');
      const csvBtn = el('button', 'studio-btn studio-btn-featured', '📥 Satın Alma Hırdavat CSV İndir');
      csvBtn.type = 'button';
      csvBtn.addEventListener('click', () => {
        const H = global.ADekoCAM.generateHardwareList(store.project);
        const rows = [['SKU', 'Kalem', 'Marka', 'Miktar', 'Birim', 'Birim Fiyat (TL)', 'Toplam (TL)']];
        for (const x of H.bomItems || []) rows.push([x.sku, x.name, x.brand, x.qty, x.unit, x.unitPrice, x.totalPrice]);
        const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
        const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
        const a = el('a'); a.href = url; a.download = 'budeka-hirdavat-satin-alma-bom.csv'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
      const closeB = el('button', 'studio-primary', 'Kapat');
      closeB.type = 'button';
      closeB.addEventListener('click', () => dlg.close());
      foot.append(csvBtn, closeB);
      dlg.append(foot);
      renderBom();
      if (!dlg.open) dlg.showModal();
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
      app.toast(`${sc.name} aktif`);
    }

    // ==========================================================================
    // 11. DUVAR / KÖŞE BOŞLUK ALGILAMA & TEK TIK KAPAMA (KÖR PARÇA) SİHİRBAZI
    // ==========================================================================
    function openFillerGapModal(preferredWallId) {
      const dlg = ensureDialog('studio-filler-gap-modal', true);
      dialogHeader(
        dlg,
        'Kör Kapama & Kalan Boşluk Kapatma (Filler)',
        'Duvarlar ve köşe dönüşleri arasındaki standart dolap sığmayan açıklıkları tam ölçüsünde kapama / bitiş parçası ile kapatır.'
      );

      const selType = store.ui.selectedType;
      const selEnt = store.getSelectedEntity();
      const targetWallId = preferredWallId || (selType === 'wall' ? selEnt?.id : (selEnt?.wallId || null));
      let activeTier = 'base';
      const body = el('div', '');
      dlg.append(body);

      function renderBody() {
        body.replaceChildren();
        const tierRow = el('div', 'pro-btn-row');
        for (const [tid, lbl] of [['base', 'Alt Dolap Kotu (Z:100 · H:720)'], ['upper', 'Üst Dolap Kotu (Z:1450 · H:720)'], ['tall', 'Boy Dolap Kotu (Z:100 · H:2070)']]) {
          const b = el('button', tid === activeTier ? 'studio-primary' : 'studio-btn', lbl);
          b.type = 'button';
          b.addEventListener('click', () => { activeTier = tid; renderBody(); });
          tierRow.append(b);
        }
        body.append(tierRow);

        // Hızlı CM Kapama Oluşturucu (Doğrudan santim girip mıknatısla yerleştir)
        const quickCard = el('div', 'pro-callout-card');
        quickCard.style.margin = '10px 0';
        const qTitle = el('strong', '', 'Özel Santim (CM) ile Hızlı Kapama Oluştur');
        const qRow = el('div', 'pro-btn-row');
        qRow.style.marginTop = '8px';
        const mkCmIn = (lbl, val) => {
          const w = el('label', 'prop-field');
          w.style.cssText = 'flex:1;min-width:85px;';
          w.append(el('span', '', lbl));
          const inp = el('input', 'studio-search');
          inp.type = 'number';
          inp.step = '0.5';
          inp.min = '1.6';
          inp.value = String(val);
          w.append(inp);
          return { w, inp };
        };
        const defZ = activeTier === 'upper' ? 145 : 10;
        const defH = activeTier === 'tall' ? 207 : 72;
        const inW = mkCmIn('En (cm)', 10);
        const inD = mkCmIn('Derinlik (cm)', activeTier === 'upper' ? 34 : 58);
        const inH = mkCmIn('Boy (cm)', defH);
        const inZ = mkCmIn('Kot Z (cm)', defZ);
        const placeCmBtn = el('button', 'studio-primary', '+ CM Kapama Yerleştir');
        placeCmBtn.type = 'button';
        placeCmBtn.addEventListener('click', () => {
          const wMm = Math.max(16, Math.round(Number(inW.inp.value || 10) * 10));
          const dMm = Math.max(16, Math.round(Number(inD.inp.value || 58) * 10));
          const hMm = Math.max(16, Math.round(Number(inH.inp.value || 72) * 10));
          const zMm = Math.max(0, Math.round(Number(inZ.inp.value || 0) * 10));
          const fillerCatId = activeTier === 'upper' ? 'filler_wall' : (activeTier === 'tall' ? 'filler_tall' : 'filler_base');
          const placed = store.addModuleFromCatalog(fillerCatId);
          if (placed) {
            store.mutate((proj) => {
              const m = (proj.modules || []).find((x) => x.id === placed.id);
              if (m) {
                m.w = wMm;
                m.d = dMm;
                m.h = hMm;
                m.z = zMm;
                m.name = `Kör Kapama (${(wMm / 10).toFixed(1)}×${(dMm / 10).toFixed(1)}×${(hMm / 10).toFixed(1)} cm)`;
                global.ADekoGeometry?.snapModule?.(m, proj, { wallThreshold: 360, moduleThreshold: 150 });
              }
            });
            app.toast(`${(wMm / 10).toFixed(1)} cm kapama mıknatısla yerleştirildi.`);
            renderBody();
          }
        });
        qRow.append(inW.w, inD.w, inH.w, inZ.w, placeCmBtn);
        quickCard.append(qTitle, qRow);
        body.append(quickCard);

        const walls = store.project.walls || [];
        const orderedWalls = targetWallId
          ? [...walls.filter((w) => w.id === targetWallId), ...walls.filter((w) => w.id !== targetWallId)]
          : walls;

        const allGaps = [];
        for (const w of orderedWalls) {
          const wg = S.findWallGaps(store.project, w.id, { tier: activeTier, minWidthMm: 18 });
          for (const g of wg) allGaps.push(g);
        }

        if (!allGaps.length) {
          body.append(el('div', 'pro-callout-card', 'Seçili kotta duvarlar üzerinde ≥18 mm açık boşluk bulunamadı. İsterseniz aşağıdaki "Özel Ölçülü Parça Oluştur" ile istediğiniz W×D×H ölçüsünde parça tanımlayabilirsiniz.'));
        } else {
          const wrap = el('div', 'studio-table-wrap');
          const tbl = el('table', 'studio-table');
          const th = el('tr');
          for (const h of ['Duvar', 'Başlangıç (mm)', 'Bitiş (mm)', 'Kalan Boşluk', 'İşlem']) th.append(el('th', '', h));
          tbl.append(th);
          for (const g of allGaps) {
            const tr = el('tr');
            const actBtn = el('button', 'studio-primary', `✓ ${g.widthMm} mm Kapama Ekle`);
            actBtn.type = 'button';
            actBtn.addEventListener('click', () => {
              const placed = S.fillWallGapWithPanel(store, g);
              if (placed) {
                app.toast(`${g.wallName}: ${g.widthMm} mm kör kapama parçası yerleştirildi.`);
                renderBody();
              }
            });
            tr.append(
              el('td', '', g.wallName),
              el('td', '', `${g.startMm}`),
              el('td', '', `${g.endMm}`),
              el('td', '', `${g.widthMm} × ${g.dMm} × ${g.hMm} mm`),
              (() => { const td = el('td', ''); td.append(actBtn); return td; })()
            );
            tbl.append(tr);
          }
          wrap.append(tbl);
          body.append(wrap);
        }
      }

      const foot = el('div', 'pro-dlg-foot');
      const customBtn = el('button', 'studio-btn studio-btn-featured', '+ Özel Ölçülü Parça / Levha Tanımla');
      customBtn.type = 'button';
      customBtn.addEventListener('click', () => {
        dlg.close();
        app.openModuleBuilder('filler');
      });
      const fillAllBtn = el('button', 'studio-btn', 'Küçük Boşlukları (<450 mm) Otomatik Kapat');
      fillAllBtn.type = 'button';
      fillAllBtn.addEventListener('click', () => {
        let count = 0;
        for (const w of store.project.walls || []) {
          const smallGaps = S.findWallGaps(store.project, w.id, { tier: activeTier, minWidthMm: 18, maxWidthMm: 449 });
          for (const g of smallGaps) {
            if (S.fillWallGapWithPanel(store, g)) count++;
          }
        }
        renderBody();
        app.toast(count ? `${count} adet kalan boşluğa otomatik kapama eklendi.` : '450 mm altında açık boşluk bulunamadı.');
      });
      const closeBtn = el('button', 'studio-primary', 'Kapat');
      closeBtn.type = 'button';
      closeBtn.addEventListener('click', () => dlg.close());
      foot.append(customBtn, fillAllBtn, closeBtn);
      dlg.append(foot);
      renderBody();
      if (!dlg.open) dlg.showModal();
    }

    return {
      openQuickBlankPage,
      openCarcassConfigurator,
      openAutoKitchenDialog,
      openMaterialManager,
      openAdekoCamStudio,
      openModelInfoModal,
      openArchitecturalSheetModal,
      openSmartSetupHub,
      openRenovationDialog,
      openCellSplitterModal,
      openHardwareBomModal,
      openFillerGapModal,
      renderSketchUpTray,
      activateScene
    };
  }

  global.BudekaProUI = createProUI;
})(typeof window !== 'undefined' ? window : globalThis);
