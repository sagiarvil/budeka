/**
 * BUDEKA CAD/CAM — Ana Uygulama Orkestratörü (2D/3D, Özel Modül Editörü, CNC Delik/G-Code, Barkod & Teklif)
 */
(function (global) {
  'use strict';

  function escHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtTL(val) {
    return new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(Math.round(val || 0)) + ' TL';
  }

  function downloadFile(filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function renderBarcodeBarsSVG(codeStr) {
    let x = 2;
    const bars = [];
    for (let i = 0; i < codeStr.length; i++) {
      const ch = codeStr.charCodeAt(i);
      const w1 = (ch % 3) + 1;
      const g1 = ((ch >> 2) % 2) + 1;
      const w2 = ((ch >> 3) % 2) + 1;
      bars.push(`<rect x="${x}" y="0" width="${w1}" height="24" fill="#0F172A"/>`);
      x += w1 + g1;
      bars.push(`<rect x="${x}" y="0" width="${w2}" height="24" fill="#0F172A"/>`);
      x += w2 + 2;
    }
    return `<svg viewBox="0 0 ${Math.max(80, x)} 26" style="height:24px;width:100%;max-width:150px">${bars.join('')}</svg>`;
  }

  function getModuleThumbSVG(m) {
    if (m.isDecor) {
      return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1E3A8A" stroke-width="1.8"><circle cx="12" cy="12" r="7"/><path d="M12 5v14M5 12h14"/></svg>`;
    }
    if (m.corner === 'L') {
      return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1E3A8A" stroke-width="1.8"><path d="M3 3h18v7h-11v11H3z"/></svg>`;
    }
    if (m.appliance === 'sink') {
      return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#0369A1" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="2"/><rect x="6" y="7" width="8" height="9" rx="1"/><circle cx="17" cy="11" r="1.5"/></svg>`;
    }
    if (m.appliance === 'oven_hob') {
      return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#B91C1C" stroke-width="1.8"><rect x="3" y="4" width="18" height="16" rx="1"/><rect x="6" y="9" width="12" height="8" rx="1"/><circle cx="8" cy="6.5" r="0.8"/><circle cx="12" cy="6.5" r="0.8"/><circle cx="16" cy="6.5" r="0.8"/></svg>`;
    }
    if (m.drawerCount > 0 && !m.doorCount) {
      return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1E3A8A" stroke-width="1.8"><rect x="4" y="4" width="16" height="16" rx="1"/><path d="M4 9h16M4 15h16M10 6.5h4M10 12h4M10 17.5h4"/></svg>`;
    }
    if (m.sliding) {
      return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1E3A8A" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="1"/><path d="M12 3v18M7 10l2 2-2 2M17 10l-2 2 2 2"/></svg>`;
    }
    return `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#1E3A8A" stroke-width="1.8"><rect x="4" y="4" width="16" height="16" rx="1"/>${m.doorCount >= 2 ? '<path d="M12 4v16"/>' : '<circle cx="17" cy="12" r="1"/>'}</svg>`;
  }

  class BUDEKAApp {
    constructor() {
      this.store = new global.ADekoStore();
      this.catalogFilter = { category: 'all', query: '' };
      this.camTab = 'cutlist'; // 'cutlist' | 'plates' | 'cnc' | 'labels' | 'hardware' | 'quote'
      this.selectedCncPartIdx = 0;
      this.canvas2d = null;
      this.scene3d = null;
      this._toastTimer = null;

      this._initViews();
      this._bindGlobalEvents();
      this._renderAll('init');

      this.store.subscribe((_s, reason) => {
        if (reason === 'project_loaded' || reason === 'undo' || reason === 'redo') this.scene3d?.resetMeasurement();
        if (reason === 'drag_module' || reason === 'drag_column' || reason === 'drag_opening' || reason === 'drag_elev') {
          this.canvas2d && this.canvas2d.requestDraw();
          this.scene3d && this.scene3d.requestRebuild();
          this._updateStatusCounts();
          return;
        }
        if (reason === 'selection') {
          this.canvas2d && this.canvas2d.requestDraw();
          this.scene3d && this.scene3d.updateSelectionHighlight();
          this._renderInspector();
          return;
        }
        this._renderAll(reason);
      });
    }

    _initViews() {
      const c2d = document.getElementById('cad-canvas-2d');
      const m3d = document.getElementById('scene-3d-mount');
      this.canvas2d = new global.ADekoCanvas2D(c2d, this.store, 'plan');
      this.canvas2d.setContextMenuHandler((x, y, mod) => this._showContextMenu(x, y, mod));
      global.BudekaCadPro?.loadCustomBlocks?.();
      global.BudekaCadPro?.initAutoBackup?.(this.store);
      try {
        this.scene3d = new global.ADekoScene3D(m3d, this.store);
      } catch (err) {
        console.warn('WebGL başlatılamadı:', err);
        m3d.innerHTML = '<div style="padding:24px;color:#334155">3D WebGL görünümü tarayıcınızda etkin değil; 2D Plan, Cephe ve CAM ekranı tam aktif.</div>';
      }
    }

    toast(msg) {
      const logEl = document.getElementById('cmd-log-line');
      if (logEl) logEl.textContent = msg;
      const el = document.getElementById('toast-banner');
      if (!el) return;
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
    }

    _bindGlobalEvents() {
      this._initMenus();
      this._initCommandLine();
      this._initSketchUpVCB();
      this._renderPinnedModules();
      window.addEventListener('click', (e) => {
        const ctx = document.getElementById('context-menu');
        if (ctx && !ctx.contains(e.target)) ctx.classList.add('hidden');
        const menuDrop = document.getElementById('menu-dropdown');
        const menuBar = document.getElementById('main-menu-bar');
        if (menuDrop && !menuDrop.contains(e.target) && menuBar && !menuBar.contains(e.target)) {
          menuDrop.classList.add('hidden');
          document.querySelectorAll('.menu-trigger').forEach((t) => t.classList.remove('open'));
        }
      });

      window.addEventListener('keydown', (e) => {
        const tag = (e.target && e.target.tagName) || '';
        const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);

        if (!isInput && this.canvas2d && this.canvas2d.handleKeyDown(e)) {
          e.preventDefault();
          return;
        }
        if (!isInput && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
          e.preventDefault();
          if (this.store.undo()) this.toast('Son işlem geri alındı');
          return;
        }
        if (!isInput && (e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
          e.preventDefault();
          if (this.store.redo()) this.toast('İşlem yinelendi');
          return;
        }
        if (isInput) return;

        if (e.key === 'Delete' || e.key === 'Backspace') {
          if (this.deleteSelectedOrMulti()) {
            e.preventDefault();
          }
        } else if (e.key === 'F8') {
          e.preventDefault();
          this.store.setUI({ orthoEnabled: !this.store.ui.orthoEnabled });
        } else if (e.key === 'F3' || e.key === 'F9') {
          e.preventDefault();
          this.store.setUI({ snapEnabled: !this.store.ui.snapEnabled });
        } else if (e.key.toLowerCase() === 'o' && !e.metaKey && !e.ctrlKey) {
          this.store.toggleDoorsGlobal();
        } else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) {
          this.store.rotateSelected(90);
        }
      });

      const titleInput = document.getElementById('project-title-input');
      if (titleInput) {
        titleInput.addEventListener('change', (e) => {
          this.store.mutate((proj) => { proj.meta.name = e.target.value.trim() || 'Adsız Proje'; });
        });
      }

      const searchIn = document.getElementById('catalog-search-input');
      if (searchIn) {
        searchIn.addEventListener('input', (e) => {
          this.catalogFilter.query = e.target.value.trim().toLowerCase();
          this._renderCatalog();
        });
      }

      const presetSel = document.getElementById('preset-select');
      if (presetSel) {
        const presets = global.ADekoWizards.getPresetProjects();
        presetSel.innerHTML = '<option value="">Hazır Şablon Yükle…</option>' +
          presets.map((p) => `<option value="${escHtml(p.id)}">${escHtml(p.name)}</option>`).join('');
        presetSel.addEventListener('change', (e) => {
          const found = presets.find((p) => p.id === e.target.value);
          if (found) {
            if (!global.confirm('Mevcut proje değiştirilecek. JSON yedeğinizi aldıysanız devam edin.')) {e.target.value='';return;}
            this.store.loadProjectObject(found.build());
            this.canvas2d && this.canvas2d.fitView();
            this.scene3d && this.scene3d.setCameraPreset('iso');
            this.toast('Şablon yüklendi: ' + found.name);
            e.target.value = '';
          }
        });
      }

      const fileInput = document.getElementById('open-project-input');
      if (fileInput) {
        fileInput.addEventListener('change', (e) => {
          const f = e.target.files && e.target.files[0];
          if (!f) return;
          const reader = new FileReader();
          reader.onload = () => {
            try {
              const obj = JSON.parse(reader.result);
              if (!obj || !Array.isArray(obj.walls) || !Array.isArray(obj.modules)) {
                throw new Error('Geçersiz BUDEKA proje dosyası');
              }
              this.store.loadProjectObject(obj);
              this.canvas2d && this.canvas2d.fitView();
              this.scene3d && this.scene3d.setCameraPreset('iso');
              this.toast('Proje yüklendi: ' + (obj.meta && obj.meta.name || f.name));
            } catch (err) {
              this.toast('Dosya okunamadı: ' + err.message);
            }
          };
          reader.readAsText(f);
          e.target.value = '';
        });
      }

      const dxfInput = document.getElementById('import-dxf-input');
      if (dxfInput) {
        dxfInput.addEventListener('change', async (e) => {
          const f = e.target.files && e.target.files[0];
          if (!f) return;
          const applyDxfText = (dxfText) => {
            try {
              const res = global.ADekoCAM.importDXF(dxfText);
              if (!res.walls.length && !res.columns.length) {
                throw new Error('DXF içinde duvar çizgisi (LINE/LWPOLYLINE) bulunamadı');
              }
              this.store.mutate((proj) => {
                proj.walls = res.walls;
                proj.columns = res.columns;
                proj.openings = [];
                proj.modules = [];
                proj.mepPoints = [];
              }, { reason: 'dxf_imported' });
              this.setViewMode('2d');
              this.canvas2d && this.canvas2d.fitView();
              this.toast(`DXF içe aktarıldı: ${res.walls.length} duvar, ${res.columns.length} kolon (×${res.scale})`);
            } catch (err) {
              this.toast('DXF okunamadı: ' + err.message);
            }
          };
          if (/\.dwg$/i.test(f.name) && global.BudekaProSuite?.convertOrExtractDwgToDxf) {
            this.toast('AutoCAD DWG altlığı çözümleniyor…');
            const conv = await global.BudekaProSuite.convertOrExtractDwgToDxf(f);
            if (conv.ok && conv.dxf) applyDxfText(conv.dxf);
            else this.toast(conv.message || 'DWG dönüştürülemedi');
          } else {
            const reader = new FileReader();
            reader.onload = () => applyDxfText(reader.result);
            reader.readAsText(f);
          }
          e.target.value = '';
        });
      }
    }

    _initSketchUpVCB() {
      const vcb = document.getElementById('sketchup-vcb-input');
      if (!vcb) return;
      vcb.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const raw = vcb.value.trim();
        if (!raw || !global.BudekaProSuite) return;
        const unit = this.store.ui.displayUnit || 'cm';
        const parsed = global.BudekaProSuite.parseVCB(raw, unit);
        if (!parsed) {
          this.toast('Ölçü formatı anlaşılamadı (ör: 380;300, 80, *3 veya /3)');
          return;
        }
        // 1. SketchUp Çoğaltma (*3) ve Eşit Bölme (/3)
        if (parsed.kind === 'array_mul' || parsed.kind === 'array_div') {
          const added = global.BudekaProSuite.applyLinearArray(this.store, this.store.ui.lastMoveInfo, parsed.kind, parsed.count);
          if (added > 0) {
            this.toast(`SketchUp Dizi Kopyalama (${raw}): ${added} adet modül eşit aralıkla yerleştirildi.`);
          } else {
            this.toast('Dizi kopyalama (*3 veya /3) için önce bir modülü sürükleyerek taşıyın veya Ctrl+Sürükle ile kopyalayın.');
          }
          vcb.value = '';
          vcb.blur();
          return;
        }
        // 2. Aktif çizim taslağı varsa ona uygula
        if (this.canvas2d) {
          const c2 = this.canvas2d;
          if (c2.wallDraft && parsed.kind === 'single') {
            c2.wallDraft.typedDigits = String(parsed.mm);
            c2._finishLinearDraft('wall');
            vcb.value = ''; vcb.blur();
            return;
          }
          if (c2.guideDraft && parsed.kind === 'single') {
            c2.guideDraft.typedDigits = String(parsed.mm);
            c2._finishLinearDraft('tape_guide');
            vcb.value = ''; vcb.blur();
            return;
          }
          if (c2.measureDraft && parsed.kind === 'single') {
            c2.measureDraft.typedDigits = String(parsed.mm);
            c2._finishLinearDraft('measure');
            vcb.value = ''; vcb.blur();
            return;
          }
          if (c2.cadDraft && c2.cadDraft.tool === 'rect' && parsed.kind === 'pair') {
            this.store.addCadEntity({
              type: 'rect',
              x1: c2.cadDraft.x1,
              y1: c2.cadDraft.y1,
              x2: c2.cadDraft.x1 + parsed.aMm,
              y2: c2.cadDraft.y1 + parsed.bMm
            });
            c2.cadDraft = null;
            this.setActiveTool('select');
            vcb.value = ''; vcb.blur();
            return;
          }
        }
        // 3. Seçili öğe varsa boyutlandır, yoksa En;Boy girilmişse yeni ölçülü oda kur
        const sel = this.store.getSelectedEntity();
        const selType = this.store.ui.selectedType;
        if (sel && selType === 'module') {
          this.store.mutate((proj) => {
            const m = proj.modules.find((x) => x.id === sel.id);
            if (!m) return;
            if (parsed.kind === 'single') m.w = Math.max(150, Math.min(3200, parsed.mm));
            else if (parsed.kind === 'pair') { m.w = Math.max(150, parsed.aMm); m.d = Math.max(120, parsed.bMm); }
            else if (parsed.kind === 'triple') { m.w = Math.max(150, parsed.aMm); m.d = Math.max(120, parsed.bMm); m.h = Math.max(200, parsed.cMm); }
          }, { reason: 'vcb_resize_module' });
          this.toast(`${sel.code} ölçüsü VCB üzerinden güncellendi.`);
        } else if (sel && selType === 'wall' && parsed.kind === 'single') {
          this.store.mutate((proj) => {
            const w = proj.walls.find((x) => x.id === sel.id);
            if (!w || parsed.mm < 300) return;
            const wm = global.ADekoGeometry.wallMetrics(w);
            w.x2 = Math.round(w.x1 + wm.tx * parsed.mm);
            w.y2 = Math.round(w.y1 + wm.ty * parsed.mm);
          }, { reason: 'vcb_resize_wall' });
          this.toast('Duvar uzunluğu VCB üzerinden güncellendi.');
        } else if (sel && (selType === 'cad' || selType === 'solid') && parsed.kind === 'single') {
          const res = global.BudekaProSuite.applyPushPull(this.store, { type: selType, entity: sel }, parsed.mm);
          this.toast(res.message);
        } else if (parsed.kind === 'pair' || parsed.kind === 'triple') {
          const wMm = Math.max(500, parsed.aMm);
          const dMm = Math.max(500, parsed.bMm);
          const hMm = parsed.kind === 'triple' ? Math.max(1800, parsed.cMm) : 2700;
          const proj = global.ADekoWizards.buildEmptyRoomProject({ name: 'Hızlı Ölçülü Oda', width: wMm, depth: dMm, height: hMm, thickness: 150 });
          this.store.loadProjectObject(proj);
          this.canvas2d?.fitView();
          this.toast(`VCB ile ${global.BudekaProSuite.formatLength(wMm, unit)} × ${global.BudekaProSuite.formatLength(dMm, unit)} oda oluşturuldu.`);
        }
        vcb.value = '';
        vcb.blur();
      });
    }

    _initMenus() {
      const MENUS = {
        dosya: [
          { label: 'Yeni Boş Sayfa & Hızlı Oda Ölçüsü…', sc: 'Ctrl+N', fn: () => this.proUI ? this.proUI.openQuickBlankPage() : this.openRoomWizard() },
          { label: 'Yeni Oda / 4 Duvar Çizim Sihirbazı…', fn: () => this.openRoomWizard() },
          { label: 'Proje Aç (.bdk.json)…', sc: 'Ctrl+O', fn: () => document.getElementById('open-project-input')?.click() },
          { label: 'Kaydet (.bdk.json)', sc: 'Ctrl+S', fn: () => this.saveProjectJSON() },
          { label: 'Merkezi proje arşivi', fn: () => this.openCloudProjects() },
          { sep: true },
          { label: 'AutoCAD DXF İçe Aktar (.dxf)…', fn: () => document.getElementById('import-dxf-input')?.click() },
          { label: 'AutoCAD DXF İhracı (.dxf)', fn: () => this.exportDXF() },
          { label: '3D Sahne İhracı (.glb)', fn: () => this.export3D('glb') },
          { label: '3D Model İhracı (.obj)', fn: () => this.export3D('obj') },
          { label: '3D Baskı / CAD (.stl)', fn: () => this.export3D('stl') },
          { label: 'Teknik Pafta PDF İndir (.pdf)', fn: () => this.exportLayoutPDF() },
          { label: 'CSV Kesim Listesi (.csv)', fn: () => this.exportCutlistCSV() },
          { label: 'Yazdır / PDF Teklif', sc: 'Ctrl+P', fn: () => window.print() }
        ],
        duzen: [
          { label: 'Geri Al', sc: 'Ctrl+Z', fn: () => this.store.undo() },
          { label: 'Yinele', sc: 'Ctrl+Y', fn: () => this.store.redo() },
          { sep: true },
          { label: 'Seçili Modülü Çoğalt', fn: () => this.store.duplicateSelected() },
          { label: 'Seçili Öğeyi Sil', sc: 'Del', fn: () => this.store.deleteSelected() }
        ],
        gorunum: [
          { label: '2D + 3D Bölünmüş Görünüm', fn: () => this.setViewMode('split') },
          { label: '2D Kuşbakışı Plan', fn: () => this.setViewMode('2d') },
          { label: 'Duvar Cephe Görünüşü', fn: () => this.setViewMode('elevation') },
          { label: '3D Perspektif Sahne', fn: () => this.setViewMode('3d') },
          { sep: true },
          { label: 'Ekrana Sığdır', fn: () => { this.canvas2d.fitView(); this.canvas2d.requestDraw(); } },
          { label: '3D İzometrik Kamera', fn: () => this.scene3d && this.scene3d.setCameraPreset('iso') },
          { label: '3D İnsan Göz Hizası', fn: () => this.scene3d && this.scene3d.setCameraPreset('eye') }
        ],
        cizim: [
          { label: 'Dikdörtgen 4 Duvar (Oda Sihirbazı)', fn: () => this.openRoomWizard() },
          { label: 'Genel Duvar Çizer', fn: () => this.setActiveTool('wall') },
          { label: 'Kolon Ekle (Otomatik Kertme)', fn: () => this.setActiveTool('column') },
          { label: 'Kapı Yerleştir', fn: () => this.setActiveTool('door') },
          { label: 'Pencere Yerleştir', fn: () => this.setActiveTool('window') },
          { sep: true },
          { label: '2D Çizgi (LINE)', fn: () => this.setActiveTool('line') },
          { label: 'Çoklu Çizgi (POLYLINE)', fn: () => this.setActiveTool('polyline') },
          { label: 'Dikdörtgen (REC)', fn: () => this.setActiveTool('rect') },
          { label: 'Daire (CIRCLE)', fn: () => this.setActiveTool('circle') },
          { label: 'Yay (ARC)', fn: () => this.setActiveTool('arc') },
          { label: 'Alan Tarama (HATCH)', fn: () => this.setActiveTool('hatch') },
          { label: 'Mimari Yazı / Not (TEXT)', fn: () => this.setActiveTool('text') },
          { sep: true },
          { label: 'Seçili 2D Şekli 3D Yükselt (EXTRUDE)', fn: () => this.openExtrudeModal() },
          { label: 'Odaya Asma Tavan + Gizli LED Ekle', fn: () => this.addDropCeilingToActiveRoom() },
          { label: 'Tavan Spot Işık Yerleştir', fn: () => this.setActiveTool('light') },
          { sep: true },
          { label: 'SketchUp Push/Pull (İt / Çek · P)', sc: 'P', fn: () => this.setActiveTool('pushpull') },
          { label: 'SketchUp Şerit Metre / Rehber Çizgisi', sc: 'T', fn: () => this.setActiveTool('tape_guide') },
          { sep: true },
          { label: 'Gelen / Giden Atık Su Tesisatı', fn: () => this.setActiveTool('mep_water') },
          { label: 'Baca (Davlumbaz / Ocak Aksı)', fn: () => this.setActiveTool('mep_flue') },
          { label: 'Doğalgaz Noktası', fn: () => this.setActiveTool('mep_gas') },
          { label: 'Elektrik Prizi', fn: () => this.setActiveTool('mep_socket') }
        ],
        yerlestir: [
          { label: 'Alt Dolap Listesi…', fn: () => this.openModuleDialog('base') },
          { label: 'Üst Dolap Listesi…', fn: () => this.openModuleDialog('wall') },
          { label: 'Boy & Kiler Dolapları…', fn: () => this.openModuleDialog('tall') },
          { label: 'Ankastre & Beyaz Eşya…', fn: () => this.openModuleDialog('appliance') },
          { label: 'Ada & Bar Üniteleri…', fn: () => this.openModuleDialog('island') },
          { label: 'Gardırop & Ray Dolap…', fn: () => this.openModuleDialog('wardrobe') },
          { label: 'Banyo & TV Üniteleri…', fn: () => this.openModuleDialog('bath') },
          { label: 'Dekor & Aydınlatma…', fn: () => this.openModuleDialog('decor') },
          { sep: true },
          { label: 'ADeko 17 Otomatik Mutfak Parametreleri & Alternatifler…', fn: () => this.proUI ? this.proUI.openAutoKitchenDialog() : this.runMagicAutoKitchen('kitchen') },
          { label: 'Hızlı Tek Tık Otomatik Mutfak', fn: () => this.runMagicAutoKitchen('kitchen') },
          { label: 'Sihirli Otomatik Gardırop Yerleşimi', fn: () => this.runMagicAutoKitchen('wardrobe') }
        ],
        degistir: [
          { label: 'Seçili Modülü Duvara Yasla', fn: () => this.contextAction('snap') },
          { label: '90° Döndür', sc: 'R', fn: () => this.store.rotateSelected(90) },
          { label: 'Menteşe Yönünü Çevir', fn: () => this.store.mirrorSelected() },
          { label: 'Kapakları Aç / Kapat', fn: () => this.store.toggleDoorsGlobal() },
          { sep: true },
          { label: 'Budama (TRIM)', fn: () => this.setActiveTool('trim') },
          { label: 'Uzat (EXTEND)', fn: () => this.setActiveTool('extend') },
          { label: 'Seçili 2D Çizimi Ofsetle', fn: () => this.runCadOffset() },
          { label: 'Seçili Duvarı Ofsetle (OFFSET)', fn: () => this.runWallOffset() },
          { label: 'Duvar Köşelerini Birleştir (FILLET)', fn: () => this.runWallFillet() },
          { sep: true },
          { label: 'Seçili Modülleri Üste Hizala', fn: () => this.runAlign('top') },
          { label: 'Seçili Modülleri Sıfır Boşluk Birleştir', fn: () => this.runAlign('pack_flush') },
          { label: 'Seçili Modülleri Eşit Dağıt', fn: () => this.runAlign('distribute_x') }
        ],
        olcu: [
          { label: 'İki Nokta Arası Ölçü Çiz', fn: () => this.setActiveTool('measure') },
          { label: 'Otomatik Ölçüleri Göster / Gizle', fn: () => this.store.setUI({ showDimensions: !this.store.ui.showDimensions }) }
        ],
        gosterim: [
          { label: 'Katı Gösterim (Shaded)', fn: () => this.setRenderMode('shaded') },
          { label: 'Tel Kafes (Wireframe)', fn: () => this.setRenderMode('wireframe') },
          { label: 'İç Görünüm (Kapaksız)', fn: () => this.setRenderMode('inside') },
          { label: 'Foto-Render Stüdyo', fn: () => this.setRenderMode('render') },
          { sep: true },
          { label: 'Render Fotoğrafı İndir (PNG)', fn: () => this.downloadRenderPNG() }
        ],
        ayarlar: [
          { label: 'ADeko 22 Gövde & Arkalık Ayarları (Kanallı/Faturalı/Çakma)…', fn: () => this.proUI?.openCarcassConfigurator() },
          { label: 'ADeko 17 Malzeme & Kapak Yöneticisi (Katman/Nesne)…', fn: () => this.proUI?.openMaterialManager() },
          { label: 'SketchUp Model Info, Birimler & Kısayollar…', fn: () => this.proUI?.openModelInfoModal() },
          { sep: true },
          { label: 'Katman Yöneticisi (LAYERS)…', fn: () => this.openLayersModal() },
          { label: 'Firma Ayarları (Standart Ölçüler)…', fn: () => this.openCompanySettings() },
          { label: 'Tek Tuşla Giydirme & Malzemeler', fn: () => this.toggleRightPanel('style', true) },
          { label: 'Özel Modül Tanımla (Modül Yaratıcı)', fn: () => this.openModuleBuilder() },
          { sep: true },
          { label: 'Otomatik Tezgah Aç/Kapat', fn: () => this.toggleGlobalFlag('autoCountertop') },
          { label: 'Otomatik Baza Aç/Kapat', fn: () => this.toggleGlobalFlag('autoPlinth') },
          { label: 'Otomatik Taç Aç/Kapat', fn: () => this.toggleGlobalFlag('autoCrown') }
        ],
        sorgu: [
          { label: 'adekoCAM — Ürün / Parça / Kapak Üretim Stüdyosu…', fn: () => this.proUI?.openAdekoCamStudio('urun') },
          { sep: true },
          { label: 'BTOOL — Kesim & Maliyet Listesi', fn: () => this.openBTOOL('cutlist') },
          { label: '2D Plaka Kesim Optimizasyonu', fn: () => this.openBTOOL('plates') },
          { label: 'CNC Delik & MPR / CIX / G-Code', fn: () => this.openBTOOL('cnc') },
          { label: 'Barkod Etiketler & Fire Stoğu', fn: () => this.openBTOOL('labels') },
          { label: 'Hırdavat & Ankastre Özeti', fn: () => this.openBTOOL('hardware') },
          { label: 'Müşteri Teklif Belgesi', fn: () => this.openBTOOL('quote') }
        ],
        pencere: [
          { label: 'Özellikler Panelini Aç / Gizle', fn: () => this.toggleRightPanel('properties') },
          { label: 'Giydirme Panelini Aç / Gizle', fn: () => this.toggleRightPanel('style') },
          { label: 'Modül Listesi Penceresi', fn: () => this.openModuleDialog('all') }
        ],
        yardim: [
          { label: 'Kısayol: F8 Dik Çizim · F9 Kenetle · R Döndür · Del Sil', fn: () => this.toast('Kısayollar: F8 Dik · F9 Snap · R Döndür · Ctrl+Z Geri Al') },
          { label: 'BUDEKA Pro v2.0 (ADeko 17 Pro Uyumlu)', fn: () => this.toast('BUDEKA Pro v2.0 — 2D/3D/BVH-CSG/CNC/DXF') }
        ]
      };

      const drop = document.getElementById('menu-dropdown');
      document.querySelectorAll('.menu-trigger').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const key = btn.dataset.menu;
          const items = MENUS[key] || [];
          const wasOpen = btn.classList.contains('open');
          document.querySelectorAll('.menu-trigger').forEach((t) => t.classList.remove('open'));
          if (wasOpen) {
            drop.classList.add('hidden');
            return;
          }
          btn.classList.add('open');
          const rect = btn.getBoundingClientRect();
          drop.style.left = Math.min(window.innerWidth - 230, rect.left) + 'px';
          drop.style.top = rect.bottom + 'px';
          drop.innerHTML = items.map((it, i) => it.sep
            ? '<div class="menu-drop-sep"></div>'
            : `<button class="menu-drop-btn" data-mi="${i}" type="button"><span>${escHtml(it.label)}</span>${it.sc ? `<span class="menu-shortcut">${escHtml(it.sc)}</span>` : ''}</button>`
          ).join('');
          drop.classList.remove('hidden');
          drop.querySelectorAll('.menu-drop-btn').forEach((b) => {
            b.addEventListener('click', () => {
              drop.classList.add('hidden');
              document.querySelectorAll('.menu-trigger').forEach((t) => t.classList.remove('open'));
              const item = items[Number(b.dataset.mi)];
              if (item && item.fn) item.fn();
            });
          });
        });
      });
    }

    _initCommandLine() {
      const inp = document.getElementById('cmd-input');
      if (!inp) return;
      inp.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        const cmd = inp.value.trim().toLowerCase();
        inp.value = '';
        if (!cmd) return;
        if (cmd === 'duvar' || cmd === 'wall') this.setActiveTool('wall');
        else if (cmd === 'oda') this.openRoomWizard();
        else if (cmd === 'kapi' || cmd === 'kapı') this.setActiveTool('door');
        else if (cmd === 'olcu' || cmd === 'ölçü' || cmd === 'measure') this.setActiveTool('measure');
        else if (cmd === 'pencere') this.setActiveTool('window');
        else if (cmd === 'kolon') this.setActiveTool('column');
        else if (cmd === 'alt') this.openModuleDialog('base');
        else if (cmd === 'ust' || cmd === 'üst') this.openModuleDialog('wall');
        else if (cmd === 'boy') this.openModuleDialog('tall');
        else if (cmd === 'btool' || cmd === 'kesim') this.openBTOOL('cutlist');
        else if (cmd === 'plaka') this.openBTOOL('plates');
        else if (cmd === 'cnc') this.openBTOOL('cnc');
        else if (cmd === 'render') this.setRenderMode('render');
        else if (cmd === 'dxf') this.exportDXF();
        else if (cmd === 'dxfac') document.getElementById('import-dxf-input')?.click();
        else if (cmd === 'pafta' || cmd === 'layout') this.openLayoutPafta();
        else if (cmd === 'pdf') this.exportLayoutPDF();
        else if (cmd === 'offset') this.runWallOffset();
        else if (cmd === 'fillet') this.runWallFillet();
        else if (cmd === 'hizala') this.runAlign('top');
        else if (cmd === 'dagit') this.runAlign('distribute_x');
        else if (cmd === '2d') this.setViewMode('2d');
        else if (cmd === '3d') this.setViewMode('3d');
        else if (cmd === 'cephe') this.setViewMode('elevation');
        else if (cmd === 'line' || cmd === 'cizgi' || cmd === 'çizgi') this.setActiveTool('line');
        else if (cmd === 'pline' || cmd === 'polyline') this.setActiveTool('polyline');
        else if (cmd === 'rec' || cmd === 'rect' || cmd === 'dikdortgen') this.setActiveTool('rect');
        else if (cmd === 'circle' || cmd === 'daire') this.setActiveTool('circle');
        else if (cmd === 'arc' || cmd === 'yay') this.setActiveTool('arc');
        else if (cmd === 'trim' || cmd === 'buda') this.setActiveTool('trim');
        else if (cmd === 'extend' || cmd === 'uzat') this.setActiveTool('extend');
        else if (cmd === 'hatch' || cmd === 'tarama') this.setActiveTool('hatch');
        else if (cmd === 'text' || cmd === 'yazi' || cmd === 'yazı') this.setActiveTool('text');
        else if (cmd === 'extrude' || cmd === 'yukselt' || cmd === 'yükselt') this.openExtrudeModal();
        else if (cmd === 'tavan' || cmd === 'ceiling') this.addDropCeilingToActiveRoom();
        else if (cmd === 'isik' || cmd === 'ışık' || cmd === 'light') this.setActiveTool('light');
        else if (cmd === 'katman' || cmd === 'layer' || cmd === 'layers') this.openLayersModal();
        else if (cmd === 'glb') this.export3D('glb');
        else if (cmd === 'obj') this.export3D('obj');
        else if (cmd === 'stl') this.export3D('stl');
        else if (cmd === 'sihir' || cmd === 'magic') this.runMagicAutoKitchen('kitchen');
        else if (cmd === '_lopen' || cmd === 'lopen' || cmd === 'kapak') this.store.toggleDoorsGlobal();
        else if (cmd === 'arkalik' || cmd === 'arkalık' || cmd === 'govde' || cmd === 'gövde') this.proUI?.openCarcassConfigurator();
        else if (cmd === 'adekocam' || cmd === 'urun' || cmd === 'ürün') this.proUI?.openAdekoCamStudio('urun');
        else if (cmd === 'otomutfak' || cmd === 'alternatif') this.proUI?.openAutoKitchenDialog();
        else if (cmd === 'pushpull' || cmd === 'itcek') this.setActiveTool('pushpull');
        else if (cmd === 'rehber' || cmd === 'tape' || cmd === 'guide') this.setActiveTool('tape_guide');
        else if (cmd === 'baca' || cmd === 'flue') this.setActiveTool('mep_flue');
        else if (cmd === 'firma' || cmd === 'ayarlar') this.openCompanySettings();
        else if (global.BudekaAutoCAD && this.canvas2d?.cadDraft && (cmd.startsWith('@') || /^\-?\d+([.,]\d+)?[,;]\-?\d+/.test(cmd))) {
          const draft = this.canvas2d.cadDraft;
          const pt = global.BudekaAutoCAD.parseCoordinate(cmd, { x: draft.x1, y: draft.y1 }, this.store.ui.displayUnit || 'mm');
          if (pt && (draft.tool === 'line' || draft.tool === 'polyline')) {
            if (draft.tool === 'line') {
              this.store.addCadEntity({ type: 'line', x1: draft.x1, y1: draft.y1, x2: pt.x, y2: pt.y });
              draft.x1 = pt.x; draft.y1 = pt.y; draft.x2 = pt.x; draft.y2 = pt.y;
            } else {
              draft.points.push(pt);
              draft.x1 = pt.x; draft.y1 = pt.y; draft.x2 = pt.x; draft.y2 = pt.y;
            }
            this.canvas2d.requestDraw();
            this.toast(`AutoCAD koordinat: (${Math.round(pt.x)}, ${Math.round(pt.y)}) mm`);
          }
        } else if (cmd === 'acadmode' || cmd === 'modelspace') {
          const next = !this.store.ui.autocadMode;
          this.store.setUI({ autocadMode: next });
          this.setViewMode('2d');
          this.toast(next ? 'AutoCAD Model Space (#212830) aktif' : 'Klasik Beyaz Pafta aktif');
        } else if (global.BudekaAutoCAD?.resolveCommand(cmd)) {
          const resolved = global.BudekaAutoCAD.resolveCommand(cmd);
          if (resolved === 'autocad_hub') {
            this.store.setUI({ autocadMode: true });
            this.setViewMode('2d');
            global.BudekaAutoCAD.openAutoCadDialog(this, this.store);
          } else if (resolved === 'cad_blocks') {
            global.BudekaCadBlocks?.openBlockLibraryDialog?.(this, this.store);
          } else if (['cad_move', 'cad_copy', 'cad_rotate', 'cad_mirror'].includes(resolved)) {
            this.setViewMode('2d');
            this.setActiveTool(resolved);
            this.toast(`Tuvalde 1. noktayı tıklayın (${resolved.replace('cad_', '').toUpperCase()})`);
          } else if (resolved.startsWith('cad_')) {
            this.store.setUI({ autocadMode: true });
            this.setViewMode('2d');
            global.BudekaAutoCAD.openAutoCadDialog(this, this.store);
          } else if (resolved === 'layers') {
            this.openLayersModal();
          } else if (resolved === 'offset') {
            if (this.store.ui.selectedType === 'wall') this.runWallOffset();
            else this.runCadOffset();
          } else if (resolved === 'fillet') {
            this.runWallFillet();
          } else {
            this.setActiveTool(resolved);
          }
        } else this.toast(`Komut anlaşıldı: "${cmd}" — (duvar, line/l, rec, c, tr, ex, mi, ro, ar, x, acad, nkba, dxf, glb)`);
        inp.blur();
      });
    }

    openModuleDialog(catId) {
      if (catId) this.catalogFilter.category = catId;
      this.selectedTileId = null;
      const modal = document.getElementById('module-dialog-modal');
      if (modal) modal.classList.remove('hidden');
      this._renderCatalog();
    }

    closeModuleDialog() {
      document.getElementById('module-dialog-modal')?.classList.add('hidden');
    }

    deleteSelectedCatalogModule() {
      const id = this.selectedTileId;
      if (!id) {
        this.toast('Silmek için önce bir modül seçin');
        return;
      }
      const mod = global.ADekoCatalog.getById(id);
      if (!mod || !mod.isCustom) {
        this.toast('Yalnızca "Özel Modüllerim" grubundaki modüller silinebilir');
        return;
      }
      global.ADekoCatalog.deleteCustomModule(id);
      this.selectedTileId = null;
      this._renderCatalog();
      this.toast(`Özel modül silindi: ${mod.code}`);
    }

    openCompanySettings() {
      const cs = this.store.project.companySettings || {
        upperHeightMm: 720,
        baseHeightMm: 720,
        plinthHeightMm: 120,
        countertopThickMm: 40,
        backsplashGapMm: 560,
        baseDepthMm: 580,
        upperDepthMm: 330,
        boardThickMm: 18,
        notchMode: 'auto'
      };
      const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = String(v); };
      setVal('cs-upper-h', cs.upperHeightMm);
      setVal('cs-base-h', cs.baseHeightMm);
      setVal('cs-plinth-h', cs.plinthHeightMm);
      setVal('cs-counter-t', cs.countertopThickMm);
      setVal('cs-backsplash-h', cs.backsplashGapMm);
      setVal('cs-base-d', cs.baseDepthMm);
      setVal('cs-upper-d', cs.upperDepthMm);
      setVal('cs-board-t', cs.boardThickMm);
      setVal('cs-notch-mode', cs.notchMode || 'auto');
      setVal('cs-joinery-rule', cs.joineryRule || 'TOP_OVER_SIDE');
      document.getElementById('company-settings-modal')?.classList.remove('hidden');
    }

    closeCompanySettings() {
      document.getElementById('company-settings-modal')?.classList.add('hidden');
    }

    applyCompanySettings() {
      const num = (id, def) => Math.max(1, Number(document.getElementById(id)?.value) || def);
      const next = {
        upperHeightMm: num('cs-upper-h', 720),
        baseHeightMm: num('cs-base-h', 720),
        plinthHeightMm: num('cs-plinth-h', 120),
        countertopThickMm: num('cs-counter-t', 40),
        backsplashGapMm: num('cs-backsplash-h', 560),
        baseDepthMm: num('cs-base-d', 580),
        upperDepthMm: num('cs-upper-d', 330),
        boardThickMm: num('cs-board-t', 18),
        notchMode: document.getElementById('cs-notch-mode')?.value || 'auto',
        joineryRule: document.getElementById('cs-joinery-rule')?.value || 'TOP_OVER_SIDE'
      };
      this.store.mutate((p) => {
        p.companySettings = next;
        p.globalStyle.boardThicknessMm = next.boardThickMm;
        p.globalStyle.countertopThicknessMm = next.countertopThickMm;
        p.globalStyle.plinthHeightMm = next.plinthHeightMm;
      }, { reason: 'company_settings' });
      this.closeCompanySettings();
      this.toast(`Firma Ayarları uygulandı (Üst: ${next.upperHeightMm}mm, Baza: ${next.plinthHeightMm}mm, Et: ${next.boardThickMm}mm)`);
    }

    openBTOOL(tabName) {
      if (tabName) this.camTab = tabName;
      this.setViewMode('cutlist');
      this._renderCAMWorkspace();
    }

    toggleGlobalFlag(key) {
      this.store.mutate((p) => {
        p.globalStyle[key] = p.globalStyle[key] === false;
      });
      this.toast(`Ayar güncellendi: ${key}`);
    }

    toggleRightPanel(tab, forceOpen) {
      const rp = document.getElementById('right-panel');
      if (!rp) return;
      if(document.body.classList.contains('studio-modern')){rp.classList.remove('mobile-open');if(forceOpen||(tab&&this.store.ui.activeRightTab!==tab))rp.classList.remove('collapsed');else rp.classList.toggle('collapsed');} else if (window.innerWidth <= 960) {
        if (forceOpen) rp.classList.add('mobile-open');
        else rp.classList.toggle('mobile-open');
      } else {
        if (forceOpen) rp.classList.remove('collapsed');
        else if (tab && this.store.ui.activeRightTab !== tab && !rp.classList.contains('collapsed')) {
          // sekme değiştir
        } else {
          rp.classList.toggle('collapsed');
        }
      }
      if (tab) this.setRightTab(tab);
      setTimeout(() => { this.canvas2d?.requestDraw(); this.scene3d?.resize(); }, 30);
    }

    setViewMode(mode) {
      this.store.setUI({ viewMode: mode }, 'viewmode');
      if (mode === 'elevation') {
        this.canvas2d && this.canvas2d.setMode('elevation');
      } else if (mode === '2d' || mode === 'split') {
        this.canvas2d && this.canvas2d.setMode('plan');
      }
      setTimeout(() => {
        this.canvas2d && this.canvas2d.requestDraw();
        this.scene3d && this.scene3d.resize();
      }, 30);
    }

    setActiveTool(tool) {
      if (document.activeElement && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
      if(this.store.ui.activeTool!==tool && this.canvas2d){this.canvas2d.wallDraft=null;this.canvas2d.measureDraft=null;this.canvas2d.cadDraft=null;}
      this.store.setUI({ activeTool: tool }, 'tool');
      this.scene3d?.setMeasureMode(tool === 'measure');
      const view = this.store.ui.viewMode;
      if (tool !== 'select' && ((view === '3d' && tool !== 'measure') || ['cutlist', 'layout', 'elevation'].includes(view))) {
        this.setViewMode('split');
      }
    }

    setRenderMode(mode) {
      this.store.setUI({ renderMode: mode }, 'rendermode');
      if (this.store.ui.viewMode === '2d' || this.store.ui.viewMode === 'elevation' || this.store.ui.viewMode === 'cutlist') {
        this.setViewMode('split');
      }
    }

    openRoomWizard() {
      document.getElementById('wiz-shape').value='O';
      document.getElementById('wiz-auto-place').checked=false;
      document.getElementById('wiz-target').value='append';
      document.getElementById('wiz-error').textContent='';
      const shapeField=document.getElementById('wiz-shape');
      shapeField.onchange=()=>{document.getElementById('wiz-survey').hidden=shapeField.value!=='Q';};shapeField.onchange();
      document.getElementById('room-wizard-modal')?.classList.remove('hidden');
      document.getElementById('wiz-w')?.focus();
    }

    closeRoomWizard() {
      document.getElementById('room-wizard-modal')?.classList.add('hidden');
    }

    applyRoomWizard() {
      const get=id=>document.getElementById(id);
      const err=get('wiz-error');
      const shape=get('wiz-shape').value,auto=get('wiz-auto-place').checked;
      const fields=['wiz-w','wiz-d','wiz-h','wiz-t'].map(get);
      if(fields.some(e=>!e.value.trim()||!e.validity.valid)){err.textContent='Ölçüleri izin verilen aralıkta, mm olarak girin.';return;}
      const [width,depth,height,thickness]=fields.map(e=>Number(e.value));
      const name=get('wiz-name').value.trim()||'Mahal';
      if(!['O','Q'].includes(shape)&&(!auto||width<1800||depth<1800||height<2200||thickness!==150)){err.textContent='Otomatik mutfak için onay, en az 1800×1800×2200 mm ve 150 mm duvar gerekir.';return;}
      const p=this.store.project;
      const append=get('wiz-target').value==='append';
      if(append&&!['O','Q'].includes(shape)){err.textContent='Mevcut projeye önce ölçülü boş mahal ekleyin; otomatik mutfak ayrı araçtır.';return;}
      if(!append&&(p.walls.length||p.modules.length||(p.workItems||[]).length)&&!global.confirm('Ayrı proje açılacak. Mevcut projeyi önce JSON olarak kaydedin. Devam edilsin mi?'))return;
      try{
        let next;
        if(shape==='Q'){
          const extras=['wiz-c','wiz-d4','wiz-diagonal'].map(get);
          if(extras.some(e=>!e.value.trim()||!e.validity.valid))throw new Error('D3, D4 ve köşegen ölçülerini kontrol edin.');
          next=global.ADekoWizards.buildSurveyRoom({name,a:width,b:depth,c:Number(extras[0].value),d:Number(extras[1].value),diagonal:Number(extras[2].value),height,thickness});
        }else if(shape==='O')next=global.ADekoWizards.buildEmptyRoomProject({name,width,depth,height,thickness});
        else next=global.ADekoWizards.generateAutoKitchenProject({shape,roomW:width,roomD:depth,roomH:height,name});
        if(append){const G=global.ADekoGeometry,oldRooms=this.store.rooms||[],metadata=new Map(oldRooms.map(r=>[r.boundaryKey,p.roomMeta?.[r.id]])),incoming=G.detectClosedRooms(next.walls);if(incoming.length!==1||!incoming[0].netPolygon)throw Error('Yeni mahal geometrisi doğrulanamadı');
          const dx=p.walls.length?Math.max(...p.walls.map(w=>Math.max(w.x1,w.x2)+(w.thickness||150)/2))-Math.min(...next.walls.map(w=>Math.min(w.x1,w.x2)-(w.thickness||150)/2))+500:0;
          const added=next.walls.map(w=>({...w,x1:w.x1+dx,x2:w.x2+dx})),walls=[...p.walls,...added],rooms=G.detectClosedRooms(walls),key=incoming[0].boundaryKey;if(rooms.length!==oldRooms.length+1||!rooms.some(r=>r.boundaryKey===key))throw Error('Mahal ekleme doğrulanamadı');metadata.set(key,{name});
          this.store.mutate(proj=>{proj.walls=walls;proj.rooms=rooms;proj.roomMeta=Object.fromEntries(rooms.filter(r=>metadata.get(r.boundaryKey)).map(r=>[r.id,metadata.get(r.boundaryKey)]));},{reason:'room_added'});this.store.setUI({activeRoomKey:key},'active_room');
        }else{this.store.loadProjectObject(next);this.store.setUI({activeRoomKey:this.store.rooms[0]?.boundaryKey||null},'active_room');}
        this.closeRoomWizard();
        this.setActiveTool('select');this.setViewMode('2d');
        this.canvas2d?.fitView();this.scene3d?.setCameraPreset('iso');
        this.toast(append?'Mevcut projeye ayrı ölçülü mahal eklendi':(['O','Q'].includes(shape)?'Ölçülü boş dört duvar oluşturuldu':'Otomatik mutfak oluşturuldu'));
      }catch(e){err.textContent=e.message;}
    }

    openModuleBuilder(presetCat) {
      const catEl = document.getElementById('mb-cat');
      const applyPreset = (cat) => {
        if (cat === 'filler') {
          if (document.getElementById('mb-code')) document.getElementById('mb-code').value = 'KPM-01';
          if (document.getElementById('mb-name')) document.getElementById('mb-name').value = 'Özel Kapama / Kör Parça';
          if (document.getElementById('mb-w')) document.getElementById('mb-w').value = '150';
          if (document.getElementById('mb-d')) document.getElementById('mb-d').value = '580';
          if (document.getElementById('mb-h')) document.getElementById('mb-h').value = '720';
          if (document.getElementById('mb-z')) document.getElementById('mb-z').value = '100';
          if (document.getElementById('mb-doors')) document.getElementById('mb-doors').value = '0';
          if (document.getElementById('mb-drawers')) document.getElementById('mb-drawers').value = '0';
          if (document.getElementById('mb-shelves')) document.getElementById('mb-shelves').value = '0';
          if (document.getElementById('mb-dividers')) document.getElementById('mb-dividers').value = '0';
        }
      };
      if (catEl && !catEl.dataset.fillerHooked) {
        catEl.dataset.fillerHooked = '1';
        catEl.addEventListener('change', () => applyPreset(catEl.value));
      }
      if (presetCat && catEl) {
        catEl.value = presetCat;
        applyPreset(presetCat);
      }
      document.getElementById('module-builder-modal')?.classList.remove('hidden');
    }

    closeModuleBuilder() {
      document.getElementById('module-builder-modal')?.classList.add('hidden');
    }

    saveAndPlaceCustomModule() {
      const code = (document.getElementById('mb-code').value || 'ÖZ-01').trim().toUpperCase();
      const name = (document.getElementById('mb-name').value || 'Özel Tasarım Dolap').trim();
      const cat = document.getElementById('mb-cat').value || 'base';
      const w=Number(document.getElementById('mb-w').value);if(!document.getElementById('mb-w').value.trim()||!Number.isFinite(w)||w<16||w>3200){this.toast('Geçersiz modül ölçüsü: W (16–3200 mm)');return;}
      const d=Number(document.getElementById('mb-d').value);if(!document.getElementById('mb-d').value.trim()||!Number.isFinite(d)||d<16||d>1300){this.toast('Geçersiz modül ölçüsü: D (16–1300 mm)');return;}
      const h=Number(document.getElementById('mb-h').value);if(!document.getElementById('mb-h').value.trim()||!Number.isFinite(h)||h<16||h>2800){this.toast('Geçersiz modül ölçüsü: H (16–2800 mm)');return;}
      const z=Number(document.getElementById('mb-z').value);if(!document.getElementById('mb-z').value.trim()||!Number.isFinite(z)||z<0||z>2500){this.toast('Geçersiz modül ölçüsü: Z (0–2500 mm)');return;}
      const doorCount = Math.max(0, Math.min(6, parseInt(document.getElementById('mb-doors').value, 10) || 0));
      const drawerCount = Math.max(0, Math.min(8, parseInt(document.getElementById('mb-drawers').value, 10) || 0));
      const shelfCount = Math.max(0, Math.min(10, parseInt(document.getElementById('mb-shelves').value, 10) || 0));
      const dividerCount = Math.max(0, Math.min(4, parseInt(document.getElementById('mb-dividers').value, 10) || 0));
      const glass = document.getElementById('mb-glass').checked;
      const sliding = document.getElementById('mb-sliding').checked;
      const isFiller = cat === 'filler' || w < 150 || d < 120 || h < 200;

      const spec = {
        id: 'custom_' + Date.now(),
        code,
        category: 'custom',
        name,
        w, d, h, z,
        minW: 16, maxW: 3200, minD: 16, maxD: 1300, minH: 16, maxH: 2800,
        doorCount, drawerCount, shelfCount, dividerCount,
        hasPlinth: z > 0 && z <= 200,
        countertopEligible: (cat === 'base' || cat === 'island' || (cat === 'filler' && d >= 450 && z > 0 && z <= 150)),
        hasCrown: cat === 'wall' || cat === 'tall',
        isFiller,
        glass, sliding,
        openShelf: !isFiller && doorCount === 0 && drawerCount === 0,
        desc: isFiller ? `Özel Kapama / Parça (${w}×${d}×${h})` : `Özel Modül (${w}×${d}×${h}, ${doorCount} Kapak, ${drawerCount} Çekmece, ${dividerCount} Bölme)`
      };

      global.ADekoCatalog.saveCustomModule(spec);
      this.catalogFilter.category = 'custom';
      this.closeModuleBuilder();
      let placed = this.store.addModuleFromCatalog(spec.id);
      if (!placed && global.BudekaProSuite?.findWallGaps) {
        for (const wall of this.store.project.walls || []) {
          const tier = z >= 1000 ? 'upper' : 'base';
          const gap = global.BudekaProSuite.findWallGaps(this.store.project, wall.id, { tier, minWidthMm: w }).find(Boolean);
          if (gap) {
            const gx = Math.round(gap.x);
            const gy = Math.round(gap.y);
            placed = this.store.addModuleFromCatalog(spec.id, gx, gy);
            break;
          }
        }
      }
      if (!placed) {
        const walls = this.store.project.walls || [];
        const cx = walls.length ? Math.round(walls.reduce((s, x) => s + (x.x1 + x.x2) / 2, 0) / walls.length) : 1200;
        const cy = walls.length ? Math.round(walls.reduce((s, x) => s + (x.y1 + x.y2) / 2, 0) / walls.length) : 1200;
        const modObj = global.ADekoWizards.createModuleFromCatalog(spec.id, { x: cx, y: cy, rotDeg: 0 });
        if (modObj) {
          this.store.mutate((p) => { p.modules.push(modObj); }, { reason: 'custom_module_center' });
          this.store.select('module', modObj.id);
          placed = modObj;
        }
      }
      this._renderCatalog();this.store.emit('custom_catalog');
      this.toast(placed?`Özel parça "${code}" (${w}×${d}×${h}) sahneye eklendi`:`Özel parça "${code}" kaydedildi`);
    }

    openHomeDemo() {
      if (!global.confirm('Örnek daire ayrı bir proje olarak açılacak. Önce mevcut projenizi JSON olarak kaydedin. Devam?')) return;
      this.store.loadProjectObject(global.ADekoWizards.buildHomeDemo());
      this.setViewMode('2d');this.canvas2d.fitView();this.scene3d?.setCameraPreset('iso');
      this.toast('Örnek daire açıldı');
    }

    showRoomReport() {
      let dialog=document.getElementById('studio-room-report');
      if(!dialog){dialog=document.createElement('dialog');dialog.id='studio-room-report';document.body.append(dialog);}
      dialog.replaceChildren();
      const title=document.createElement('h2');title.textContent='Mahal metrajı';dialog.append(title);
      const rooms=this.store.rooms||[];
      if(!rooms.length){const msg=document.createElement('p');msg.textContent='Kapalı mahal bulunamadı.';dialog.append(msg);}
      for(const room of rooms){
        const row=document.createElement('div');row.className='studio-room-row';
        const input=document.createElement('input');input.value=room.name;input.setAttribute('aria-label','Mahal adı');
        input.addEventListener('change',()=>this.store.mutate(p=>{p.roomMeta[room.id]={...(p.roomMeta[room.id]||{}),name:input.value.trim()||room.name};}));
        const label=document.createElement('span');label.textContent=room.netAreaM2==null?'Net alan doğrulanamadı':room.netAreaM2.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2})+' m² net';
        row.append(input,label);dialog.append(row);
      }
      const close=document.createElement('button');close.className='btn-primary-cad';close.textContent='Kapat';close.onclick=()=>dialog.close();dialog.append(close);if(!dialog.open)dialog.showModal();
    }

    runMagicAutoKitchen(mode) {
      const walls = this.store.project.walls || [];
      if (walls.length >= 1) {
        if ((this.store.rooms || []).length > 1) { this.toast('Çok odalı projede otomatik mutfak yerleşimi kapalı; modülleri oda içinde elle yerleştirin.'); return; }
        if ((this.store.project.modules || []).length && !global.confirm('Mevcut mobilya yerleşimi değiştirilecek. Devam edilsin mi?')) return;
        const draft=JSON.parse(JSON.stringify(this.store.project));
        let count=0;try{count=global.ADekoWizards.autoPopulateExistingRoom(draft,mode||'kitchen');}catch(e){this.toast(e.message);return;}
        if(count>0)this.store.mutate(proj=>{proj.modules=draft.modules;},{reason:'magic_auto_populate'});
        if (count > 0) {
          this.canvas2d && this.canvas2d.fitView();
          this.toast(`Mevcut duvarlara ${count} modül akıllı yerleştirildi!`);
          return;
        }
      }
      this.toast('Uygun yerleşim bulunamadı; mevcut proje korunuyor.');
    }

    saveProjectJSON() {
      const slug = (this.store.project.meta.name || 'budeka-proje').toLowerCase().replace(/[^a-z0-9]+/gi, '-');
      downloadFile(slug + '.bdk.json', JSON.stringify(this.store.project, null, 2), 'application/json');
      this.toast('Proje dosyası indirildi (.bdk.json)');
    }

    exportDXF() {
      const dxf = global.ADekoCAM.exportDXF(this.store.project, this.store.assemblies);
      downloadFile('budeka-plan.dxf', dxf, 'application/dxf');
      this.toast('AutoCAD DXF çizimi indirildi');
    }

    exportCutlistCSV() {
      let parts;try{parts=global.ADekoCAM.generateCutlist(this.store.project);}catch(e){this.toast('Kesim listesi engellendi: '+e.message);return;}
      const csv = global.ADekoCAM.exportCutlistCSV(parts);
      downloadFile('budeka-kesim-listesi.csv', csv, 'text/csv;charset=utf-8');
      this.toast('Kesim listesi CSV olarak indirildi');
    }

    downloadRenderPNG(width=1920,height=1080) {
      if(!this.scene3d){this.toast('WebGL kullanılamıyor');return;}
      const prev=this.store.ui.renderMode;
      try{
        this.store.setUI({renderMode:'render'},'rendermode');
        this.scene3d.rebuildScene();
        const dataUrl=this.scene3d.captureSnapshotPNG(1,width,height);
        if(!dataUrl.startsWith('data:image/png;base64,'))throw new Error('PNG oluşturulamadı');
        const a=document.createElement('a');a.href=dataUrl;a.download='budeka-'+width+'x'+height+'.png';a.click();
        this.toast(width+' × '+height+' PNG indirildi');
      }catch(e){this.toast('Görsel alınamadı: '+e.message);}
      finally{if(prev!=='render')this.store.setUI({renderMode:prev},'rendermode');}
    }

    _showContextMenu(clientX, clientY, mod) {
      const menu = document.getElementById('context-menu');
      if (!menu) return;
      menu.style.left = Math.min(window.innerWidth - 200, clientX) + 'px';
      menu.style.top = Math.min(window.innerHeight - 250, clientY) + 'px';
      menu.classList.remove('hidden');
      menu.dataset.moduleId = mod.id;
    }

    contextAction(act) {
      const menu = document.getElementById('context-menu');
      if (menu) menu.classList.add('hidden');
      if (act === 'rotate') this.store.rotateSelected(90);
      else if (act === 'snap') {
        this.store.mutate((proj) => {
          const m = proj.modules.find((x) => x.id === this.store.ui.selectedId);
          if (m) global.ADekoGeometry.snapModule(m, proj, { wallThreshold: 1200, moduleThreshold: 120 });
        });
      } else if (act === 'mirror') this.store.mirrorSelected();
      else if (act === 'duplicate') this.store.duplicateSelected();
      else if (act === 'carcass') {
        this.proUI?.openCarcassConfigurator();
      } else if (act === 'toggle_door') {
        if (this.scene3d && ['3d', 'split'].includes(this.store.ui.viewMode) && this.store.ui.selectedId) {
          this.scene3d.animateModuleDoorToggle(this.store.ui.selectedId);
        } else {
          this.store.mutate((proj) => {
            const m = proj.modules.find((x) => x.id === this.store.ui.selectedId);
            if (m) m.openAngle = (m.openAngle || 0) > 10 ? 0 : 65;
          });
        }
      } else if (act === 'delete') this.store.deleteSelected();
    }

    _renderAll() {
      const titleInput = document.getElementById('project-title-input');
      if (titleInput && document.activeElement !== titleInput) {
        titleInput.value = (this.store.project.meta && this.store.project.meta.name) || '';
      }
      this._renderToolbarState();
      const saveState = document.getElementById('studio-save-state');
      if (saveState) { saveState.textContent=this.store.storageError?'Yerel kayıt başarısız — JSON yedek alın':'Yerel kayıt hazır'; saveState.classList.toggle('save-error',!!this.store.storageError); }
      this._renderViewportLayout();
      this._renderCatalog();
      this._renderInspector();
      if (this.store.ui.viewMode === 'cutlist') {
        this._renderCAMWorkspace();
      }
      this.canvas2d && this.canvas2d.requestDraw();
      this.scene3d && this.scene3d.requestRebuild();
      this._updateStatusCounts();
    }

    _renderToolbarState() {
      const ui = this.store.ui;
      document.querySelectorAll('.tb-icon-btn[data-tool], .rail-btn[data-tool], .studio-btn[data-tool]').forEach((btn) => {
        const on = btn.dataset.tool === ui.activeTool;
        btn.classList.toggle('active', on);
        if (btn.classList.contains('studio-btn')) btn.setAttribute('aria-pressed', String(on));
      });
      document.querySelectorAll('[data-view]').forEach((btn) => {
        const on = btn.dataset.view === ui.viewMode;
        btn.classList.toggle('active', on);
        if (btn.classList.contains('studio-btn')) btn.setAttribute('aria-pressed', String(on));
      });
      document.querySelectorAll('[data-render]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.render === ui.renderMode);
      });
      const doorBtn = document.getElementById('btn-toggle-doors');
      if (doorBtn) doorBtn.classList.toggle('active', ui.doorsOpenGlobal);

      document.getElementById('pill-snap')?.classList.toggle('on', ui.snapEnabled);
      document.getElementById('pill-ortho')?.classList.toggle('on', ui.orthoEnabled);
      document.getElementById('pill-dims')?.classList.toggle('on', ui.showDimensions);
      document.getElementById('pill-grid')?.classList.toggle('on', ui.showGrid);

      const elevSel = document.getElementById('elevation-wall-select');
      if (elevSel) {
        elevSel.innerHTML = (this.store.project.walls || [])
          .map((w) => `<option value="${escHtml(w.id)}" ${w.id === ui.elevationWallId ? 'selected' : ''}>${escHtml(w.name || w.id)}</option>`)
          .join('');
        elevSel.classList.toggle('hidden', ui.viewMode !== 'elevation');
      }
    }

    _renderViewportLayout() {
      const vm = this.store.ui.viewMode;
      const splitEl = document.getElementById('split-container');
      const p2d = document.getElementById('pane-2d');
      const p3d = document.getElementById('pane-3d');
      const camEl = document.getElementById('cam-workspace');
      const label2d = document.getElementById('pane-2d-label');

      if (vm === 'cutlist' || vm === 'layout') {
        splitEl.classList.add('hidden');
        camEl.classList.remove('hidden');
      } else {
        camEl.classList.add('hidden');
        splitEl.classList.remove('hidden');
        if (vm === '2d' || vm === 'elevation') {
          p2d.classList.remove('hidden');
          p3d.classList.add('hidden');
          label2d.textContent = vm === 'elevation' ? '2D DUVAR CEPHESİ (MM)' : '2D CAD PLAN (MM)';
        } else if (vm === '3d') {
          p2d.classList.add('hidden');
          p3d.classList.remove('hidden');
        } else {
          p2d.classList.remove('hidden');
          p3d.classList.remove('hidden');
          label2d.textContent = '2D CAD PLAN (MM)';
        }
      }
    }

    _renderCatalog() {
      const catsEl = document.getElementById('catalog-cats');
      const listEl = document.getElementById('catalog-list');
      if (!catsEl || !listEl) return;

      catsEl.innerHTML = global.ADekoCatalog.MODULE_CATEGORIES.map((c) =>
        `<button class="adeko-group-item ${this.catalogFilter.category === c.id ? 'active' : ''}" data-cat="${escHtml(c.id)}" type="button">${escHtml(c.name)}</button>`
      ).join('');
      catsEl.querySelectorAll('.adeko-group-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.catalogFilter.category = btn.dataset.cat;
          this.selectedTileId = null;
          this._renderCatalog();
        });
      });

      const q = this.catalogFilter.query;
      const allItems = global.ADekoCatalog.getAllModules();
      const items = allItems.filter((m) => {
        const catOk = this.catalogFilter.category === 'all' || m.category === this.catalogFilter.category;
        const qOk = !q || m.name.toLowerCase().includes(q) || m.code.toLowerCase().includes(q) || (m.desc || '').toLowerCase().includes(q);
        return catOk && qOk;
      });

      if (!this.selectedTileId && items.length) this.selectedTileId = items[0].id;

      listEl.innerHTML = items.length ? items.map((m) => `
        <div class="adeko-mod-tile ${this.selectedTileId === m.id ? 'selected' : ''}" draggable="true" data-cat-id="${escHtml(m.id)}" title="${escHtml(m.desc)}">
          ${getModuleThumbSVG(m)}
          <div class="tile-code">${escHtml(m.code)}</div>
          <div class="tile-dims">${m.w}×${m.d}×${m.h}</div>
        </div>
      `).join('') : '<div style="padding:12px;color:#64748B;font-size:12px">Bu grupta modül yok. "Tanımla" ile özel modül oluşturabilirsiniz.</div>';

      listEl.querySelectorAll('.adeko-mod-tile').forEach((tile) => {
        tile.addEventListener('dragstart', (e) => {
          if (e.dataTransfer) e.dataTransfer.setData('text/adeko-module', tile.dataset.catId);
        });
        tile.addEventListener('click', () => {
          this.selectedTileId = tile.dataset.catId;
          listEl.querySelectorAll('.adeko-mod-tile').forEach((t) => t.classList.toggle('selected', t.dataset.catId === this.selectedTileId));
        });
        tile.addEventListener('dblclick', () => {
          this.store.addModuleFromCatalog(tile.dataset.catId);
          this.closeModuleDialog();
          this.toast('Modül sahneye yerleştirildi');
        });
      });

      const placeBtn = document.getElementById('mod-dlg-place-btn');
      if (placeBtn) {
        placeBtn.onclick = () => {
          const targetId = this.selectedTileId || (items[0] && items[0].id);
          if (targetId) {
            this.store.addModuleFromCatalog(targetId);
            this.closeModuleDialog();
            this.toast('Modül sahneye yerleştirildi');
          }
        };
      }
    }

    setRightTab(tab) {
      this.store.setUI({ activeRightTab: tab }, 'righttab');
      this._renderInspector();
    }

    _renderInspector() {
      const body = document.getElementById('inspector-body');
      if (!body) return;
      const tab = this.store.ui.activeRightTab;
      document.querySelectorAll('.insp-tab').forEach((t) => t.classList.toggle('active', t.dataset.insp === tab));

      if (tab === 'style') {
        this._renderStyleInspector(body);
        return;
      }
      if (tab === 'tray') {
        this.proUI?.renderSketchUpTray(body);
        return;
      }

      const selType = this.store.ui.selectedType;
      const entity = this.store.getSelectedEntity();
      let html = '';

      if (selType === 'module' && entity) {
        const notches = entity.notches || [];
        const walls = this.store.project.walls || [];
        const hostWall = walls.find((w) => w.id === entity.wallId) || null;
        let leftOffMm = '';
        let rightOffMm = '';
        if (hostWall && global.ADekoGeometry) {
          const wm = global.ADekoGeometry.wallMetrics(hostWall);
          const halfT = (hostWall.thickness || 150) / 2;
          const ix1 = hostWall.x1 + wm.nx * halfT;
          const iy1 = hostWall.y1 + wm.ny * halfT;
          const along = (entity.x - ix1) * wm.tx + (entity.y - iy1) * wm.ty;
          leftOffMm = Math.round((along - entity.w / 2) * 10) / 10;
          rightOffMm = Math.round((wm.len - (along + entity.w / 2)) * 10) / 10;
        }
        const freeMin = (entity.isFiller || entity.category === 'custom') ? 16 : null;
        const wCm = Math.round((entity.w / 10) * 10) / 10;
        const dCm = Math.round((entity.d / 10) * 10) / 10;
        const hCm = Math.round((entity.h / 10) * 10) / 10;
        html += `
          <div class="prop-section">
            <div class="prop-section-title">Seçili Modül · ${escHtml(entity.code)}</div>
            <div class="prop-field">
              <label>Modül Adı</label>
              <input id="prop-mod-name" value="${escHtml(entity.name)}" />
            </div>
            <div class="prop-row" style="background:#eff6ff;padding:6px;border-radius:6px;border:1px solid #bfdbfe;margin-bottom:6px;">
              <div class="prop-field"><label>En (cm)</label><input id="prop-mod-w-cm" type="number" step="0.5" min="${freeMin ? 1.6 : Math.round((entity.minW || 150) / 10)}" max="${Math.round((entity.maxW || 3200) / 10)}" value="${wCm}" /></div>
              <div class="prop-field"><label>Derinlik (cm)</label><input id="prop-mod-d-cm" type="number" step="0.5" min="${freeMin ? 1.6 : Math.round((entity.minD || 120) / 10)}" max="${Math.round((entity.maxD || 1300) / 10)}" value="${dCm}" /></div>
              <div class="prop-field"><label>Boy (cm)</label><input id="prop-mod-h-cm" type="number" step="0.5" min="${freeMin ? 1.6 : Math.round((entity.minH || 250) / 10)}" max="${Math.round((entity.maxH || 2800) / 10)}" value="${hCm}" /></div>
            </div>
            ${entity.isFiller ? `
            <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px;">
              ${[3, 5, 10, 15, 20].map((cm) => `<button type="button" class="btn-sec filler-cm-pill" data-cm="${cm}" style="padding:3px 7px;font-size:11px;">${cm} cm</button>`).join('')}
              <button type="button" class="btn-primary-cad" id="act-filler-autofit" style="flex:1;padding:4px 8px;font-size:11px;">Mıknatısla Boşluğu Doldur</button>
            </div>` : ''}
            <div class="prop-row">
              <div class="prop-field"><label>Genişlik W (mm)</label><input id="prop-mod-w" type="number" step="0.1" min="${freeMin || entity.minW || 150}" max="${entity.maxW || 3200}" value="${entity.w}" /></div>
              <div class="prop-field"><label>Derinlik D (mm)</label><input id="prop-mod-d" type="number" step="0.1" min="${freeMin || entity.minD || 120}" max="${entity.maxD || 1300}" value="${entity.d}" /></div>
            </div>
            <div class="prop-row">
              <div class="prop-field"><label>Yükseklik H (mm)</label><input id="prop-mod-h" type="number" step="0.1" min="${freeMin || entity.minH || 250}" max="${entity.maxH || 2800}" value="${entity.h}" /></div>
              <div class="prop-field"><label>Zemin Kotu Z (mm)</label><input id="prop-mod-z" type="number" step="0.1" min="0" max="2500" value="${entity.z || 0}" /></div>
            </div>
            ${walls.length ? `
            <div class="prop-field">
              <label>Bağlı Duvar</label>
              <select id="prop-mod-wall">
                <option value="">Serbest (Bağsız)</option>
                ${walls.map((w) => `<option value="${escHtml(w.id)}" ${w.id === entity.wallId ? 'selected' : ''}>${escHtml(w.name || w.id)}</option>`).join('')}
              </select>
            </div>
            ${hostWall ? `
            <div class="prop-row">
              <div class="prop-field"><label>Sol Baş Mesafe (mm)</label><input id="prop-mod-wall-off" type="number" step="10" min="0" value="${leftOffMm}" title="Duvar başlangıcından modülün sol kenarına uzaklık (ör. 90 cm = 900)" /></div>
              <div class="prop-field"><label>Sağ Uç Mesafe (mm)</label><input id="prop-mod-wall-end" type="number" step="10" min="0" value="${rightOffMm}" title="Modülün sağ kenarından duvar bitimine kalan mesafe" /></div>
            </div>` : ''}` : ''}
            <div class="prop-row">
              <div class="prop-field"><label>X (mm)</label><input id="prop-mod-x" type="number" step="0.1" value="${entity.x}" /></div>
              <div class="prop-field"><label>Y (mm)</label><input id="prop-mod-y" type="number" step="0.1" value="${entity.y}" /></div>
            </div>
            <div class="prop-row">
              <div class="prop-field"><label>Kapak Adedi</label><input id="prop-mod-doors" type="number" min="0" max="6" value="${entity.doorCount || 0}" /></div>
              <div class="prop-field"><label>Çekmece Adedi</label><input id="prop-mod-drawers" type="number" min="0" max="8" value="${entity.drawerCount || 0}" /></div>
            </div>
            <div class="prop-row">
              <div class="prop-field"><label>İç Raf</label><input id="prop-mod-shelves" type="number" min="0" max="10" value="${entity.shelfCount || 0}" /></div>
              <div class="prop-field"><label>Dikey Ara Bölme</label><input id="prop-mod-divs" type="number" min="0" max="4" value="${entity.dividerCount || 0}" /></div>
            </div>
            <div class="prop-row">
              <div class="prop-field"><label>Açı (°)</label><input id="prop-mod-rot" type="number" step="0.1" value="${entity.rotDeg || 0}" /></div>
              <div class="prop-field">
                <label>Menteşe Yönü</label>
                <select id="prop-mod-hinge">
                  <option value="L" ${entity.hingeSide !== 'R' ? 'selected' : ''}>Sol Menteşe</option>
                  <option value="R" ${entity.hingeSide === 'R' ? 'selected' : ''}>Sağ Menteşe</option>
                </select>
              </div>
            </div>
            <div class="prop-field">
              <label>Kapak / Çekmece Açıklığı: ${entity.openAngle || 0}°</label>
              <input id="prop-mod-open" type="range" min="0" max="90" value="${entity.openAngle || 0}" />
            </div>
            ${notches.length ? `<div class="issue-badge info">Kolon Kertmesi: ${notches.map((n) => `${escHtml(n.colLabel)} (${n.widthMm}×${n.depthMm})`).join(', ')}</div>` : ''}
            ${entity.slopeCut ? `<div class="issue-badge info">Çatı Eğim Kesimi: ${entity.slopeCut.leftMaxH}/${entity.slopeCut.rightMaxH} mm</div>` : ''}
            <div class="action-grid">
              <button class="btn-sec" id="act-snap-wall">Duvara Yasla</button>
              <button class="btn-sec" id="act-fill-gap">Kapama Ekle</button>
              <button class="btn-sec" id="act-rot-90">90° Döndür</button>
              <button class="btn-sec" id="act-dup-mod">Kopyala</button>
              <button class="btn-danger" id="act-del-ent">Sil</button>
            </div>
          </div>
        `;
      } else if (selType === 'wall' && entity) {
        const wm = global.ADekoGeometry.wallMetrics(entity);
        const h0 = entity.heightStartMm != null ? entity.heightStartMm : (entity.height || 2700);
        const h1 = entity.heightEndMm != null ? entity.heightEndMm : (entity.height || 2700);
        html += `
          <div class="prop-section">
            <div class="prop-section-title">Seçili Duvar · Eğimli / Yay Ayarları</div>
            <div class="prop-field"><label>Duvar Adı</label><input id="prop-wall-name" value="${escHtml(entity.name || '')}" /></div>
            <div class="prop-row">
              <div class="prop-field"><label>Uzunluk (mm)</label><input id="prop-wall-len" type="number" step="50" min="500" value="${Math.round(wm.len)}" /></div>
              <div class="prop-field"><label>Kalınlık (mm)</label><input id="prop-wall-t" type="number" step="10" min="80" max="400" value="${entity.thickness || 150}" /></div>
            </div>
            <div class="prop-row">
              <div class="prop-field"><label>Sol Yükseklik (mm)</label><input id="prop-wall-h0" type="number" step="50" min="1200" max="4500" value="${h0}" /></div>
              <div class="prop-field"><label>Sağ Yükseklik (mm)</label><input id="prop-wall-h1" type="number" step="50" min="1200" max="4500" value="${h1}" /></div>
            </div>
            <div class="prop-field">
              <label>Yay Kavis Bombesi (mm, 0=Düz)</label>
              <input id="prop-wall-curve" type="number" step="50" min="-1200" max="1200" value="${entity.curveMm || 0}" />
            </div>
            <div class="action-grid">
              <button class="btn-sec" id="act-wall-fill-gap">Kapama Ekle</button>
              <button class="btn-danger" id="act-del-ent">Duvarı Sil</button>
            </div>
          </div>
        `;
      } else if (selType === 'opening' && entity) {
        html += `
          <div class="prop-section">
            <div class="prop-section-title">${entity.type === 'door' ? 'Kapı' : 'Pencere'} Ölçüleri</div>
            <div class="prop-row">
              <div class="prop-field"><label>Genişlik (mm)</label><input id="prop-op-w" type="number" step="0.1" min="0.1" value="${entity.widthMm}" /></div>
              <div class="prop-field"><label>Yükseklik (mm)</label><input id="prop-op-h" type="number" step="0.1" min="0.1" value="${entity.heightMm}" /></div>
            </div>
            <div class="prop-row">
              <div class="prop-field"><label>Duvar Başlangıcı (mm)</label><input id="prop-op-off" type="number" step="0.1" min="0" value="${entity.offsetMm}" /></div>
              <div class="prop-field"><label>Parapet Kotu (mm)</label><input id="prop-op-sill" type="number" step="0.1" min="0" value="${entity.sillMm || 0}" /></div>
            </div>
            <button class="btn-danger" id="act-del-ent">Açıklığı Sil</button>
          </div>
        `;
      } else if (selType === 'column' && entity) {
        html += `
          <div class="prop-section">
            <div class="prop-section-title">Yapısal Kolon (${escHtml(entity.label || 'Kolon')})</div>
            <div class="prop-row">
              <div class="prop-field"><label>En (mm)</label><input id="prop-col-w" type="number" step="25" value="${entity.w}" /></div>
              <div class="prop-field"><label>Derinlik (mm)</label><input id="prop-col-d" type="number" step="25" value="${entity.d}" /></div>
            </div>
            <div class="prop-row">
              <div class="prop-field"><label>X (mm)</label><input id="prop-col-x" type="number" step="25" value="${entity.x}" /></div>
              <div class="prop-field"><label>Y (mm)</label><input id="prop-col-y" type="number" step="25" value="${entity.y}" /></div>
            </div>
            <button class="btn-danger" id="act-del-ent">Kolonu Sil</button>
          </div>
        `;
      } else if (selType === 'cad' && entity) {
        const canExtrude = !!global.ADekoGeometry.cadEntityToPolygon(entity);
        html += `
          <div class="prop-section">
            <div class="prop-section-title">2D CAD Elemanı (${escHtml(entity.type.toUpperCase())})</div>
            <div class="prop-field"><label>Çizgi / Dolgu Rengi</label><input id="prop-cad-color" type="color" value="${escHtml(entity.color || '#1D4ED8')}" /></div>
            ${entity.type === 'circle' ? `<div class="prop-field"><label>Yarıçap R (mm)</label><input id="prop-cad-r" type="number" step="10" min="20" value="${entity.r}" /></div>` : ''}
            ${entity.type === 'text' ? `<div class="prop-field"><label>Metin</label><input id="prop-cad-text" value="${escHtml(entity.text || '')}" /></div>` : ''}
            <div class="action-grid">
              ${canExtrude ? `<button class="btn-primary-cad" id="act-cad-extrude">3D Yükselt</button>` : ''}
              <button class="btn-sec" id="act-cad-offset">Ofsetle</button>
              <button class="btn-danger" id="act-del-ent">Sil</button>
            </div>
          </div>
        `;
      } else if (selType === 'solid' && entity) {
        html += `
          <div class="prop-section">
            <div class="prop-section-title">3D Mimari Katı (${escHtml(entity.kind || 'extrude')})</div>
            <div class="prop-field"><label>Katı Adı</label><input id="prop-sol-name" value="${escHtml(entity.name || '')}" /></div>
            <div class="prop-row">
              <div class="prop-field"><label>Yükseklik H (mm)</label><input id="prop-sol-h" type="number" step="10" min="10" value="${entity.heightMm || 200}" /></div>
              <div class="prop-field"><label>Kot Z (mm)</label><input id="prop-sol-z" type="number" step="10" min="0" value="${entity.zMm || 0}" /></div>
            </div>
            <div class="prop-row">
              <div class="prop-field"><label>Pah / Bevel (mm)</label><input id="prop-sol-bev" type="number" step="1" min="0" max="25" value="${entity.bevelMm || 0}" /></div>
              <div class="prop-field"><label>Renk</label><input id="prop-sol-color" type="color" value="${escHtml(entity.color || '#D7CFC4')}" /></div>
            </div>
            <button class="btn-danger" id="act-del-ent">3D Katıyı Sil</button>
          </div>
        `;
      } else if (selType === 'light' && entity) {
        html += `
          <div class="prop-section">
            <div class="prop-section-title">Spot / LED Işık Kaynağı</div>
            <div class="prop-field"><label>Işık Adı</label><input id="prop-lgt-name" value="${escHtml(entity.name || '')}" /></div>
            <div class="prop-row">
              <div class="prop-field"><label>Kot Z (mm)</label><input id="prop-lgt-z" type="number" step="50" value="${entity.zMm || 2620}" /></div>
              <div class="prop-field"><label>Şiddet</label><input id="prop-lgt-int" type="number" step="0.2" min="0.2" max="10" value="${entity.intensity || 2.2}" /></div>
            </div>
            <div class="prop-row">
              <div class="prop-field"><label>Açı (°)</label><input id="prop-lgt-ang" type="number" step="5" min="15" max="85" value="${entity.angleDeg || 48}" /></div>
              <div class="prop-field"><label>Işık Rengi</label><input id="prop-lgt-color" type="color" value="${escHtml(entity.color || '#FFF3D6')}" /></div>
            </div>
            <button class="btn-danger" id="act-del-ent">Işığı Sil</button>
          </div>
        `;
      } else {
        const rooms = this.store.rooms || [];
        html += `
          <div class="guide-card">
            <b>3 Adımda Hızlı Tasarım</b><br>
            1. <b>Oda Sihirbazı</b> veya <b>2D CAD</b> araçlarıyla mekanı çizin.<br>
            2. Modül dizin veya 2D şekli <b>3D Yükselt</b> ile modelledikten sonra Asma Tavan/Spot ekleyin.<br>
            3. Alt sekmeden <b>BTOOL Kesim &amp; CNC</b> açın.
          </div>
          <div class="prop-section">
            <div class="prop-section-title">Proje &amp; Sahne Özeti</div>
            <div class="prop-field">
              <label>Müşteri / Şantiye Adı</label>
              <input id="prop-meta-customer" value="${escHtml(this.store.project.meta.customer || '')}" />
            </div>
            <div style="font-size:12px;color:#475569;line-height:1.5">
              • Duvar: <b>${this.store.project.walls.length}</b> · Modül: <b>${this.store.project.modules.length}</b><br>
              • 2D CAD: <b>${(this.store.project.cadEntities || []).length}</b> · 3D Katı: <b>${(this.store.project.solids || []).length}</b> · Spot: <b>${(this.store.project.lights || []).length}</b><br>
              • Otomatik Tezgah: <b>${this.store.assemblies.countertops.length} parça</b>
              ${rooms.length ? `<br>• Mahaller: <b>${rooms.map((r) => `${escHtml(r.name)} (${r.netAreaM2==null?'net belirsiz':r.netAreaM2+' m² net'})`).join(', ')}</b>` : ''}
            </div>
          </div>
        `;
      }

      const issues = this.store.issues || [];
      html += `<div class="prop-section"><div class="prop-section-title">BUDEKA Teknik Denetim (${issues.length})</div>`;
      if (!issues.length) {
        html += `<div class="issue-badge ok">✓ Çakışma veya yerleşim hatası yok.</div>`;
      } else {
        html += issues.map((iss) => `<div class="issue-badge ${escHtml(iss.severity)}">${escHtml(iss.message)}</div>`).join('');
      }
      html += '</div>';

      body.innerHTML = html;
      this._bindInspectorInputs(selType, entity);
    }

    _bindInspectorInputs(selType, entity) {
      document.getElementById('act-del-ent')?.addEventListener('click', () => this.store.deleteSelected());

      if (selType === 'module' && entity) {
        const bindNum = (id, key) => {
          document.getElementById(id)?.addEventListener('change', (e) => {
            const val = Number(e.target.value);
            if (e.target.value.trim()==='' || !Number.isFinite(val) || !e.target.validity.valid) {e.target.value=entity[key]??0;this.toast('Geçersiz ölçü veya değer');return;}
            if(entity.panelConfig&&['w','d','h','doorCount','drawerCount','shelfCount','dividerCount'].includes(key)){try{const candidate={...entity,[key]:val};if(!global.BudekaFurniture.supports(candidate))throw Error('Özel panel düzeninde bu işlem desteklenmiyor');global.BudekaFurniture.panels(candidate,this.store.project.globalStyle||{},global.ADekoMaterials);}catch(err){e.target.value=entity[key]??0;this.toast(err.message+' — Panel ve raf düzenleyicisini kullanın.');return;}}
            this.store.mutate((p) => { const m=p.modules.find(x=>x.id===entity.id); if(m){m[key]=val;if(['x','y','rotDeg'].includes(key))m.wallId=null;} });
          });
        };
        bindNum('prop-mod-x','x');
        bindNum('prop-mod-y','y');
        bindNum('prop-mod-w', 'w');
        bindNum('prop-mod-d', 'd');
        bindNum('prop-mod-h', 'h');
        const bindCm = (id, key) => {
          document.getElementById(id)?.addEventListener('change', (e) => {
            const cm = Number(e.target.value);
            if (!Number.isFinite(cm) || cm < 1.6) { e.target.value = Math.round((entity[key] / 10) * 10) / 10; return; }
            const mm = Math.round(cm * 10);
            this.store.mutate((p) => {
              const m = p.modules.find((x) => x.id === entity.id);
              if (m) {
                m[key] = mm;
                if (key === 'w' && m.isFiller && this.store.ui.snapEnabled) {
                  global.ADekoGeometry.snapModule(m, p, { moduleThreshold: 150 });
                }
              }
            });
          });
        };
        bindCm('prop-mod-w-cm', 'w');
        bindCm('prop-mod-d-cm', 'd');
        bindCm('prop-mod-h-cm', 'h');
        document.querySelectorAll('.filler-cm-pill').forEach((btn) => {
          btn.addEventListener('click', () => {
            const mm = Math.round(Number(btn.dataset.cm) * 10);
            this.store.mutate((p) => {
              const m = p.modules.find((x) => x.id === entity.id);
              if (m) {
                m.w = mm;
                if (this.store.ui.snapEnabled) global.ADekoGeometry.snapModule(m, p, { moduleThreshold: 150 });
              }
            });
            this.toast(`Kapama eni ${btn.dataset.cm} cm olarak ayarlandı`);
          });
        });
        document.getElementById('act-filler-autofit')?.addEventListener('click', () => {
          let ok = false;
          let finalW = entity.w;
          this.store.mutate((p) => {
            const m = p.modules.find((x) => x.id === entity.id);
            if (m && global.ADekoGeometry?.autoFitFiller) {
              ok = global.ADekoGeometry.autoFitFiller(m, p);
              if (ok) finalW = m.w;
            }
          });
          this.toast(ok ? `Kapama mıknatısla ${(finalW / 10).toFixed(1)} cm boşluğa oturtuldu` : 'Boşluk bulunamadı — duvar yakınında deneyin');
        });
        bindNum('prop-mod-z', 'z');
        bindNum('prop-mod-doors', 'doorCount');
        bindNum('prop-mod-drawers', 'drawerCount');
        bindNum('prop-mod-shelves', 'shelfCount');
        bindNum('prop-mod-divs', 'dividerCount');
        bindNum('prop-mod-rot', 'rotDeg');
        document.getElementById('prop-mod-name')?.addEventListener('change', (e) => this.store.mutate((p) => { const m = p.modules.find((x) => x.id === entity.id); if (m) m.name = e.target.value; }));
        document.getElementById('prop-mod-hinge')?.addEventListener('change', (e) => this.store.mutate((p) => { const m = p.modules.find((x) => x.id === entity.id); if (m) m.hingeSide = e.target.value; }));
        document.getElementById('prop-mod-open')?.addEventListener('input', (e) => {
          this.store.mutate((p) => { const m = p.modules.find((x) => x.id === entity.id); if (m) m.openAngle = Number(e.target.value); }, { history: false, reason: 'open_angle' });
        });
        document.getElementById('act-snap-wall')?.addEventListener('click', () => this.contextAction('snap'));
        document.getElementById('act-fill-gap')?.addEventListener('click', () => this.proUI?.openFillerGapModal?.(entity.wallId || null));
        document.getElementById('prop-mod-wall')?.addEventListener('change', (e) => {
          const wid = e.target.value;
          if (!wid) {
            this.store.mutate((p) => { const m = p.modules.find((x) => x.id === entity.id); if (m) m.wallId = null; });
          } else if (global.BudekaProSuite?.placeModuleAtWallOffset) {
            global.BudekaProSuite.placeModuleAtWallOffset(this.store, entity.id, wid, 0, false);
          }
        });
        document.getElementById('prop-mod-wall-off')?.addEventListener('change', (e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v) && entity.wallId && global.BudekaProSuite?.placeModuleAtWallOffset) {
            global.BudekaProSuite.placeModuleAtWallOffset(this.store, entity.id, entity.wallId, v, false);
          }
        });
        document.getElementById('prop-mod-wall-end')?.addEventListener('change', (e) => {
          const v = Number(e.target.value);
          if (Number.isFinite(v) && entity.wallId && global.BudekaProSuite?.placeModuleAtWallOffset) {
            global.BudekaProSuite.placeModuleAtWallOffset(this.store, entity.id, entity.wallId, v, true);
          }
        });
        document.getElementById('act-rot-90')?.addEventListener('click', () => this.store.rotateSelected(90));
        document.getElementById('act-dup-mod')?.addEventListener('click', () => this.store.duplicateSelected());
      } else if (selType === 'wall' && entity) {
        document.getElementById('act-wall-fill-gap')?.addEventListener('click', () => this.proUI?.openFillerGapModal?.(entity.id));
        document.getElementById('prop-wall-name')?.addEventListener('change', (e) => this.store.mutate((p) => { const w = p.walls.find((x) => x.id === entity.id); if (w) w.name = e.target.value; }));
        document.getElementById('prop-wall-h0')?.addEventListener('change', (e) => this.store.mutate((p) => { const w = p.walls.find((x) => x.id === entity.id); if (w) { w.heightStartMm = Number(e.target.value) || 2700; w.height = Math.max(w.heightStartMm, w.heightEndMm || 2700); } }));
        document.getElementById('prop-wall-h1')?.addEventListener('change', (e) => this.store.mutate((p) => { const w = p.walls.find((x) => x.id === entity.id); if (w) { w.heightEndMm = Number(e.target.value) || 2700; w.height = Math.max(w.heightStartMm || 2700, w.heightEndMm); } }));
        document.getElementById('prop-wall-curve')?.addEventListener('change', (e) => this.store.mutate((p) => { const w = p.walls.find((x) => x.id === entity.id); if (w) w.curveMm = Number(e.target.value) || 0; }));
        document.getElementById('prop-wall-t')?.addEventListener('change', (e) => this.store.mutate((p) => { const w = p.walls.find((x) => x.id === entity.id); if (w) w.thickness = Number(e.target.value) || 150; }));
        document.getElementById('prop-wall-len')?.addEventListener('change', (e) => {
          const nextLen = Math.max(500, Number(e.target.value) || 2000);
          this.store.mutate((p) => {
            const w = p.walls.find((x) => x.id === entity.id);
            if (!w) return;
            const wm = global.ADekoGeometry.wallMetrics(w);
            w.x2 = w.x1 + wm.tx * nextLen;
            w.y2 = w.y1 + wm.ty * nextLen;
          });
        });
      } else if (selType === 'opening' && entity) {
        const bindOp=(id,key)=>document.getElementById(id)?.addEventListener('change',e=>{
          const v=Number(e.target.value),p=this.store.project,wall=p.walls.find(w=>w.id===entity.wallId),next={...entity,[key]:v};
          const wm=wall&&global.ADekoGeometry.wallMetrics(wall);
          const maxH=wall?Math.min(wall.heightStartMm??wall.height??2700,wall.heightEndMm??wall.height??2700):0;
          const overlap=p.openings.some(o=>o.id!==entity.id&&o.wallId===entity.wallId&&Math.min(o.offsetMm+o.widthMm,next.offsetMm+next.widthMm)-Math.max(o.offsetMm,next.offsetMm)>0.1&&Math.min((o.sillMm||0)+o.heightMm,(next.sillMm||0)+next.heightMm)-Math.max(o.sillMm||0,next.sillMm||0)>0.1);
          if(!e.target.value.trim()||!Number.isFinite(v)||!wm||next.widthMm<=0||next.heightMm<=0||next.offsetMm<0||(next.sillMm||0)<0||next.offsetMm+next.widthMm>wm.len+0.001||(next.sillMm||0)+next.heightMm>maxH+0.001||overlap){e.target.value=entity[key]??0;this.toast('Açıklık duvar sınırını aşıyor veya başka açıklıkla çakışıyor');return;}
          this.store.mutate(p=>{const o=p.openings.find(x=>x.id===entity.id);if(o)o[key]=v;});
        });
        bindOp('prop-op-w', 'widthMm');
        bindOp('prop-op-h', 'heightMm');
        bindOp('prop-op-off', 'offsetMm');
        bindOp('prop-op-sill', 'sillMm');
      } else if (selType === 'column' && entity) {
        const bindCol = (id, key) => document.getElementById(id)?.addEventListener('change', (e) => this.store.mutate((p) => { const c = p.columns.find((x) => x.id === entity.id); if (c) c[key] = Number(e.target.value) || 0; }));
        bindCol('prop-col-w', 'w');
        bindCol('prop-col-d', 'd');
        bindCol('prop-col-x', 'x');
        bindCol('prop-col-y', 'y');
      } else if (selType === 'cad' && entity) {
        document.getElementById('prop-cad-color')?.addEventListener('change', (e) => this.store.mutate((p) => { const c = (p.cadEntities || []).find((x) => x.id === entity.id); if (c) c.color = e.target.value; }));
        document.getElementById('prop-cad-r')?.addEventListener('change', (e) => this.store.mutate((p) => { const c = (p.cadEntities || []).find((x) => x.id === entity.id); if (c) c.r = Math.max(20, Number(e.target.value) || 100); }));
        document.getElementById('prop-cad-text')?.addEventListener('change', (e) => this.store.mutate((p) => { const c = (p.cadEntities || []).find((x) => x.id === entity.id); if (c) c.text = e.target.value; }));
        document.getElementById('act-cad-extrude')?.addEventListener('click', () => this.openExtrudeModal());
        document.getElementById('act-cad-offset')?.addEventListener('click', () => this.runCadOffset());
      } else if (selType === 'solid' && entity) {
        const bindSol = (id, key, isNum) => document.getElementById(id)?.addEventListener('change', (e) => this.store.mutate((p) => { const s = (p.solids || []).find((x) => x.id === entity.id); if (s) s[key] = isNum ? (Number(e.target.value) || 0) : e.target.value; }));
        bindSol('prop-sol-name', 'name', false);
        bindSol('prop-sol-h', 'heightMm', true);
        bindSol('prop-sol-z', 'zMm', true);
        bindSol('prop-sol-bev', 'bevelMm', true);
        bindSol('prop-sol-color', 'color', false);
      } else if (selType === 'light' && entity) {
        const bindLgt = (id, key, isNum) => document.getElementById(id)?.addEventListener('change', (e) => this.store.mutate((p) => { const l = (p.lights || []).find((x) => x.id === entity.id); if (l) l[key] = isNum ? (Number(e.target.value) || 0) : e.target.value; }));
        bindLgt('prop-lgt-name', 'name', false);
        bindLgt('prop-lgt-z', 'zMm', true);
        bindLgt('prop-lgt-int', 'intensity', true);
        bindLgt('prop-lgt-ang', 'angleDeg', true);
        bindLgt('prop-lgt-color', 'color', false);
      } else {
        document.getElementById('prop-meta-customer')?.addEventListener('change', (e) => {
          this.store.mutate((p) => { p.meta.customer = e.target.value; });
        });
      }
    }

    _renderStyleInspector(body) {
      const M = global.ADekoMaterials;
      const st = this.store.project.globalStyle;
      const opt = (list, selectedId) => list.map((x) => `<option value="${escHtml(x.id)}" ${x.id === selectedId ? 'selected' : ''}>${escHtml(x.name)}</option>`).join('');

      body.innerHTML = `
        <div class="prop-section">
          <div class="prop-section-title">Tek Tuşla Giydirme (BUDEKA Stil)</div>
          <div class="prop-field"><label>Kapak Modeli</label><select id="st-door-style">${opt(M.DOOR_STYLES, st.doorStyleId)}</select></div>
          <div class="prop-field">
            <label>Kapak Rengi / Kaplaması</label>
            <div class="swatch-grid">
              ${M.DOOR_COLORS.map((c) => `
                <button class="swatch-btn ${c.id === st.doorColorId ? 'active' : ''}" data-door-color="${escHtml(c.id)}" type="button">
                  <span class="swatch-dot" style="background:${escHtml(c.color)}"></span>
                  <span>${escHtml(c.name.split(' ').slice(0, 2).join(' '))}</span>
                </button>
              `).join('')}
            </div>
          </div>
          <div class="prop-field"><label>Gövde Malzemesi</label><select id="st-body-mat">${opt(M.BODY_MATERIALS, st.bodyMaterialId)}</select></div>
          <div class="prop-field"><label>Kulp Modeli</label><select id="st-handle">${opt(M.HANDLE_STYLES, st.handleStyleId)}</select></div>
          <div class="prop-field"><label>Hırdavat / Mekanizma Markası</label><select id="st-hw-brand">${opt(M.HARDWARE_BRANDS, st.hardwareBrandId)}</select></div>
        </div>
        <div class="prop-section">
          <div class="prop-section-title">Tezgah, Taç, Seramik &amp; Render Stüdyosu</div>
          <div class="prop-field"><label>Tezgah Malzemesi</label><select id="st-counter">${opt(M.COUNTERTOP_MATERIALS, st.countertopMaterialId)}</select></div>
          <div class="prop-field"><label>Tezgah Kenar Profili</label><select id="st-ct-profile">${opt(M.COUNTERTOP_PROFILES, st.countertopProfileId)}</select></div>
          <div class="prop-row">
            <div class="prop-field">
              <label>Tezgah Kalınlığı</label>
              <select id="st-ct-thick">
                <option value="38" ${st.countertopThickness === 38 ? 'selected' : ''}>38 mm Standart</option>
                <option value="20" ${st.countertopThickness === 20 ? 'selected' : ''}>20 mm Slim</option>
              </select>
            </div>
            <div class="prop-field"><label>Baza Yük. (mm)</label><input id="st-plinth-h" type="number" step="10" min="60" max="180" value="${st.plinthHeight || 100}" /></div>
          </div>
          <div class="prop-field"><label>Taç Profili</label><select id="st-crown-profile">${opt(M.CROWN_PROFILES, st.crownProfileId)}</select></div>
          <div class="prop-field"><label>Tezgah Arası Seramik / Panel</label><select id="st-backsplash">${opt(M.BACKSPLASH_MATERIALS, st.backsplashMaterialId)}</select></div>
          <div class="prop-field"><label>Zemin Dokusu</label><select id="st-floor">${opt(M.FLOOR_MATERIALS, st.floorMaterialId)}</select></div>
          <div class="prop-field"><label>Render Işık Atmosferi</label><select id="st-render-preset">${opt(M.RENDER_PRESETS, st.renderPresetId)}</select></div>
        </div>
        <div class="prop-section">
          <div class="prop-section-title">Otomatik Tamamlayıcılar</div>
          <label><input type="checkbox" id="st-auto-ct" ${st.autoCountertop !== false ? 'checked' : ''} /> Otomatik Tezgah + Evye/Ocak Kesimi</label>
          <label><input type="checkbox" id="st-auto-pl" ${st.autoPlinth !== false ? 'checked' : ''} /> Otomatik Baza</label>
          <label><input type="checkbox" id="st-auto-cr" ${st.autoCrown !== false ? 'checked' : ''} /> Otomatik Taç Profili</label>
          <label><input type="checkbox" id="st-auto-bs" ${st.autoBacksplash !== false ? 'checked' : ''} /> Otomatik Tezgah Arası</label>
          <label><input type="checkbox" id="st-auto-led" ${st.underCabinetLed !== false ? 'checked' : ''} /> Dolap Altı LED Aydınlatma</label>
          <label><input type="checkbox" id="st-auto-notch" ${st.autoColumnNotch !== false ? 'checked' : ''} /> Kolon Çarpışmasında Otomatik Kertme</label>
        </div>
      `;

      const bindSel = (id, key, num) => document.getElementById(id)?.addEventListener('change', (e) => {
        this.store.mutate((p) => { p.globalStyle[key] = num ? Number(e.target.value) : e.target.value; });
      });
      bindSel('st-door-style', 'doorStyleId');
      bindSel('st-body-mat', 'bodyMaterialId');
      bindSel('st-handle', 'handleStyleId');
      bindSel('st-hw-brand', 'hardwareBrandId');
      bindSel('st-counter', 'countertopMaterialId');
      bindSel('st-ct-profile', 'countertopProfileId');
      bindSel('st-ct-thick', 'countertopThickness', true);
      bindSel('st-plinth-h', 'plinthHeight', true);
      bindSel('st-crown-profile', 'crownProfileId');
      bindSel('st-backsplash', 'backsplashMaterialId');
      bindSel('st-floor', 'floorMaterialId');
      bindSel('st-render-preset', 'renderPresetId');

      body.querySelectorAll('[data-door-color]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.store.mutate((p) => { p.globalStyle.doorColorId = btn.dataset.doorColor; });
        });
      });

      const bindChk = (id, key) => document.getElementById(id)?.addEventListener('change', (e) => {
        this.store.mutate((p) => { p.globalStyle[key] = e.target.checked; });
      });
      bindChk('st-auto-ct', 'autoCountertop');
      bindChk('st-auto-pl', 'autoPlinth');
      bindChk('st-auto-cr', 'autoCrown');
      bindChk('st-auto-bs', 'autoBacksplash');
      bindChk('st-auto-led', 'underCabinetLed');
      bindChk('st-auto-notch', 'autoColumnNotch');
    }

    _renderCAMWorkspace() {
      const el = document.getElementById('cam-workspace');
      if (!el) return;
      const proj = this.store.project;
      let parts;try{parts=global.ADekoCAM.generateCutlist(proj);}catch(e){el.textContent='Kesim listesi engellendi: '+e.message;return;}
      const hardware = global.ADekoCAM.generateHardwareList(proj);
      const savedRemnants = global.BUDEKA_CNC.loadSavedRemnants();
      let plates;try{plates=global.ADekoCAM.optimizePlates(parts,proj.meta.plateW||2100,proj.meta.plateH||2800,proj.meta.kerfMm??4,{remnants:this.useSavedRemnants?savedRemnants:[]});}catch(e){el.replaceChildren();const msg=document.createElement('p');msg.textContent='Üretim planı engellendi: '+e.message;msg.style.padding='24px';el.append(msg);return;}
      let quote;try{quote=global.ADekoCAM.calculateQuote(proj,parts,hardware,plates,this.store.assemblies);}catch(e){el.textContent='Maliyet hesaplanamadı: '+e.message;return;}
      const remnants = global.BUDEKA_CNC.extractRemnantsFromPlates(plates);

      const totalPartsQty = parts.reduce((s, p) => s + p.qty, 0);
      const avgWaste = plates.length ? (plates.reduce((s, p) => s + p.wastePct, 0) / plates.length).toFixed(1) : '0.0';
      const guil = global.BudekaGuillotine?.optimizeGuillotine
        ? global.BudekaGuillotine.optimizeGuillotine(parts, {
            sheetW: proj.meta.plateW || 2100,
            sheetH: proj.meta.plateH || 2800,
            kerfMm: proj.meta.kerfMm ?? 4,
            remnants: this.useSavedRemnants ? savedRemnants : []
          })
        : null;

      let html = `
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
          <div>
            <h2 style="margin:0;font-size:17px">BUDEKA CAM — Kesim, 2D Optimizasyon, CNC Delik (.mpr/.cix/.nc) &amp; Teklif</h2>
            <div style="color:#64748B;font-size:12px">Proje: <b>${escHtml(proj.meta.name)}</b> · Plaka: ${proj.meta.plateW || 2100}×${proj.meta.plateH || 2800} mm · Testere Payı: ${proj.meta.kerfMm || 4} mm${guil ? ` · Giyotin Verimi: %${guil.efficiencyPct} (${guil.remnantsUsed} Fire)` : ''}</div>
          </div>
          <div class="no-print" style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="btn-sec" id="cam-csv-btn">CSV Kesim Listesi</button>
            <button class="btn-sec" id="cam-dxf-btn">DXF İndir</button>
            <button class="btn-sec" id="cam-pdf-btn">Vektör PDF İndir</button>
            <button class="btn-sec" id="cam-print-btn">Yazdır</button>
          </div>
        </div>
        <div class="kpi-grid">
          <div class="kpi-card"><div class="k-label">Toplam Kesim Parçası</div><div class="k-val">${totalPartsQty} Adet</div></div>
          <div class="kpi-card"><div class="k-label">Gereken Plaka</div><div class="k-val">${plates.length} Plaka</div></div>
          <div class="kpi-card"><div class="k-label">Ortalama Fire</div><div class="k-val">%${avgWaste}</div></div>
          <div class="kpi-card"><div class="k-label">Müşteri Teklifi (KDV Dahil)</div><div class="k-val" style="color:#1D4ED8">${fmtTL(quote.grandTotal)}</div></div>
        </div>
        <div class="cam-subtabs no-print">
          <button class="tool-btn ${this.camTab === 'cutlist' ? 'active' : ''}" data-camtab="cutlist">Parça Kesim Listesi (${parts.length})</button>
          <button class="tool-btn ${this.camTab === 'plates' ? 'active' : ''}" data-camtab="plates">2D Plaka &amp; Giyotin Kesim (${plates.length})</button>
          <button class="tool-btn ${this.camTab === 'cnc' ? 'active' : ''}" data-camtab="cnc">CNC Delik &amp; MPR/CIX/G-Code</button>
          <button class="tool-btn ${this.camTab === 'labels' ? 'active' : ''}" data-camtab="labels">Barkod Etiketler &amp; Fire Stoğu</button>
          <button class="tool-btn ${this.camTab === 'hardware' ? 'active' : ''}" data-camtab="hardware">Hırdavat &amp; Ankastre</button>
          <button class="tool-btn ${this.camTab === 'quote' ? 'active' : ''}" data-camtab="quote">Maliyet &amp; Müşteri Teklifi</button>
        </div>
      `;

      if (this.camTab === 'cutlist') {
        html += `
          <table class="cad-table">
            <thead>
              <tr>
                <th>Modül</th><th>Parça Adı</th><th>Malzeme</th><th class="num">Kal.</th>
                <th class="num">Boy</th><th class="num">En</th><th class="num">Adet</th>
                <th>Kenar Bandı</th><th class="num">PVC (m)</th><th>Not / Kertme</th><th class="no-print">CNC</th>
              </tr>
            </thead>
            <tbody>
              ${parts.map((p, idx) => `
                <tr>
                  <td><b>${escHtml(p.moduleCode)}</b></td>
                  <td>${escHtml(p.partName)}</td>
                  <td>${escHtml(p.material)}</td>
                  <td class="num">${p.thickness}</td>
                  <td class="num">${p.lengthMm}</td>
                  <td class="num">${p.widthMm}</td>
                  <td class="num"><b>${p.qty}</b></td>
                  <td>${escHtml(p.edgeLabel)}</td>
                  <td class="num">${p.edgeMeters.toFixed(2)}</td>
                  <td style="color:#B45309;font-weight:600">${escHtml(p.note)}</td>
                  <td class="no-print"><button class="btn-sec" data-cnc-idx="${idx}" type="button">CNC Aç</button></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `;
      } else if (this.camTab === 'plates') {
        html += `<div class="plates-grid">` + plates.map((pl) => {
          const rectsSvg = pl.rects.map((r, idx) => {
            const hue = (idx * 47) % 360;
            const cx = r.x + r.w / 2;
            const cy = r.y + r.h / 2;
            const vertical = r.h > r.w * 1.35;
            const span = vertical ? r.h : r.w;
            const thick = vertical ? r.w : r.h;
            const fs = Math.max(26, Math.min(46, Math.floor(thick * 0.28), Math.floor(span * 0.085)));
            const tr = vertical ? ` transform="rotate(-90 ${cx} ${cy})"` : '';
            return `
              <g>
                <rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="hsl(${hue}, 65%, 86%)" stroke="#1E293B" stroke-width="5" />
                ${thick >= 80 && span >= 180 ? `<text x="${cx}" y="${cy}"${tr} font-size="${fs}" font-weight="700" text-anchor="middle" dominant-baseline="middle" fill="#0F172A">${escHtml(r.code)} (${r.w}×${r.h})</text>` : ''}
              </g>
            `;
          }).join('');
          const steps = global.BUDEKA_CNC.buildGuillotineSteps(pl).slice(0, 6);
          return `
            <div class="plate-card">
              <div class="plate-card-head">
                <span>Plaka #${pl.plateNo} · ${escHtml(pl.materialName)}</span>
                <span>Fire: %${pl.wastePct}</span>
              </div>
              <svg class="plate-svg" viewBox="0 0 ${pl.width} ${pl.height}">${rectsSvg}</svg>
              <div style="margin-top:8px;font-size:11px;color:#334155;line-height:1.45">
                <b>Giyotin Kesim Sırası:</b><br>${steps.map((s) => escHtml(s)).join('<br>')}
              </div>
            </div>
          `;
        }).join('') + `</div>`;
      } else if (this.camTab === 'cnc') {
        const idx = Math.max(0, Math.min(parts.length - 1, this.selectedCncPartIdx || 0));
        const p = parts[idx];
        if (!p) {
          html += '<div>Parça bulunamadı.</div>';
        } else {
          const tp = global.BUDEKA_CNC.buildToolpathPreview(p);
          const cnc = tp.cnc;
          const inspection=global.BUDEKA_CNC.inspection(p);
          html += '<div style="padding:12px;background:#fff7e8;border:1px solid #ead6a8;border-radius:8px"><b>Makineye gönderilemez — operasyon taslağı</b><br>'+inspection.issues.map(x=>escHtml(x)).join('<br>')+'</div>';
          const pad = 40;
          const rapidSvg = tp.segments.filter((s) => s.mode === 'rapid').map((s) => `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="#94A3B8" stroke-width="1.4" stroke-dasharray="6,4" />`).join('');
          const contourSvg = tp.segments.filter((s) => s.mode === 'contour').map((s) => `<line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="#16A34A" stroke-width="3" stroke-dasharray="10,4" />`).join('');
          const holesSvg = cnc.holes.filter((h) => h.face === 'TOP').map((h) => {
            const col = h.d >= 30 ? '#DC2626' : (h.d >= 12 ? '#2563EB' : '#059669');
            return `<circle cx="${h.x}" cy="${h.y}" r="${Math.max(4, h.d / 2)}" fill="none" stroke="${col}" stroke-width="2.5" /><circle cx="${h.x}" cy="${h.y}" r="1.8" fill="${col}" />`;
          }).join('');
          const groovesSvg = cnc.grooves.map((g) => `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="rgba(245, 158, 11, 0.72)" stroke-width="${g.width}" stroke-linecap="butt" />`).join('');
          html += `
            <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:space-between;background:#F8FAFC;padding:10px;border:1px solid #CBD5E1;border-radius:8px">
              <div style="display:flex;gap:8px;align-items:center">
                <label><b>CNC Parçası:</b>
                  <select id="cnc-part-sel" class="tool-select">
                    ${parts.map((pt, i) => `<option value="${i}" ${i === idx ? 'selected' : ''}>${escHtml(pt.moduleCode)} · ${escHtml(pt.partName)} (${pt.lengthMm}×${pt.widthMm})</option>`).join('')}
                  </select>
                </label>
              </div>
              <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button class="btn-sec" id="cnc-dl-mpr" type="button">.mpr (Homag)</button>
                <button class="btn-sec" id="cnc-dl-cix" type="button">.cix (Biesse)</button>
                <button class="btn-sec" id="cnc-dl-xxl" type="button">.xxl (SCM)</button>
                <button class="btn-sec" id="cnc-dl-nc" type="button">.nc (G-Code)</button>
                <button class="tool-btn accent" id="cnc-inspection" type="button">Operasyon kontrol raporu (.json)</button>
                <button class="btn-sec" id="cnc-inspection-batch" type="button">Tüm parçaların kontrol raporu</button>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:1.2fr 1fr;gap:14px;align-items:start">
              <div style="border:1px solid #CBD5E1;border-radius:8px;padding:12px;background:#fff">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
                  <span style="font-weight:700">CNC Delik &amp; Takım Yolu (${cnc.lengthMm} × ${cnc.widthMm} × ${cnc.thickness} mm)</span>
                  <span style="font-size:11px;color:#059669;font-weight:700">Hızlı: ${(tp.rapidMm / 1000).toFixed(1)}m · Kesim: ${(tp.cutMm / 1000).toFixed(1)}m · ~${tp.estSeconds} sn</span>
                </div>
                <svg viewBox="${-pad} ${-pad} ${cnc.lengthMm + pad * 2} ${cnc.widthMm + pad * 2}" style="width:100%;max-height:360px;background:#F8FAFC;border:1px solid #CBD5E1">
                  <rect x="0" y="0" width="${cnc.lengthMm}" height="${cnc.widthMm}" fill="#FFFFFF" stroke="#0F172A" stroke-width="3" />
                  ${rapidSvg}
                  ${contourSvg}
                  ${groovesSvg}
                  ${holesSvg}
                </svg>
                <div style="font-size:11px;color:#475569;margin-top:6px">🔴 Ø35 Tas Menteşe · 🔵 Ø15 Minifiks · 🟢 Ø5/Ø8 Sistem-32 · 🟠 Kanal · 🟩 G41 Kontur · ⬜ G00 Hızlı Geçiş</div>
              </div>
              <table class="cad-table">
                <thead><tr><th>Operasyon</th><th>Yüz</th><th class="num">X</th><th class="num">Y</th><th class="num">Çap</th><th class="num">Der.</th></tr></thead>
                <tbody>
                  ${cnc.holes.map((h) => `<tr><td>${escHtml(h.kind)}</td><td>${escHtml(h.face)}</td><td class="num">${h.x}</td><td class="num">${h.y}</td><td class="num">Ø${h.d}</td><td class="num">${h.depth}</td></tr>`).join('')}
                  ${cnc.grooves.map((g) => `<tr><td>${escHtml(g.kind)}</td><td>TOP</td><td class="num">${g.x1}→${g.x2}</td><td class="num">${g.y1}</td><td class="num">${g.width}mm</td><td class="num">${g.depth}</td></tr>`).join('')}
                  ${!cnc.holes.length && !cnc.grooves.length ? '<tr><td colspan="6">Bu parça sadece ebatlama gerektirir.</td></tr>' : ''}
                </tbody>
              </table>
            </div>
          `;
        }
      } else if (this.camTab === 'labels') {
        html += `
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;background:#F8FAFC;padding:10px;border:1px solid #E2E8F0;border-radius:8px">
            <span>Plakalardan çıkan <b>${remnants.length}</b> adet kullanılabilir fire/artık parça (≥300×300 mm) tespit edildi. Kayıtlı Atölye Stoğu: <b>${savedRemnants.length}</b> adet.</span>
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap" class="no-print">
              <label style="font-size:12px;font-weight:600;display:flex;gap:4px;align-items:center"><input type="checkbox" id="cam-use-remnants" ${this.useSavedRemnants ? 'checked' : ''} /> Önce Fire Stoğunu Kullan</label>
              <button class="tool-btn accent" id="save-remnants-btn" type="button">Artık Parçaları Fire Stoğuna Kaydet</button>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px">
            ${parts.slice(0, 24).map((p, i) => `
              <div style="border:1px dashed #64748B;border-radius:6px;padding:8px;background:#fff">
                <div style="display:flex;justify-content:space-between;font-weight:800;font-size:12px"><span>${escHtml(p.moduleCode)}</span><span>#${i + 1} (${p.qty} Ad.)</span></div>
                <div style="font-size:11.5px;color:#334155">${escHtml(p.partName)}</div>
                <div style="font-family:var(--mono);font-weight:800;font-size:13px;margin:4px 0">${p.lengthMm} × ${p.widthMm} × ${p.thickness} mm</div>
                <div style="font-size:10.5px;color:#64748B;margin-bottom:4px">PVC: ${escHtml(p.edgeLabel)}</div>
                ${renderBarcodeBarsSVG(`BDK-${p.moduleCode}-${p.lengthMm}x${p.widthMm}`)}
              </div>
            `).join('')}
          </div>
          ${remnants.length ? `
            <h3 style="margin:10px 0 4px;font-size:13.5px">Kullanılabilir Artık Parça (Fire) Listesi</h3>
            <table class="cad-table">
              <thead><tr><th>Kaynak Plaka</th><th>Malzeme</th><th class="num">En (mm)</th><th class="num">Boy (mm)</th><th class="num">Alan (m²)</th></tr></thead>
              <tbody>${remnants.map((r) => `<tr><td>Plaka #${r.sourcePlate}</td><td>${escHtml(r.materialName)}</td><td class="num">${r.widthMm}</td><td class="num">${r.heightMm}</td><td class="num">${r.areaM2}</td></tr>`).join('')}</tbody>
            </table>
          ` : ''}
        `;
      } else if (this.camTab === 'hardware') {
        const brand = global.ADekoMaterials.byId(global.ADekoMaterials.HARDWARE_BRANDS, proj.globalStyle.hardwareBrandId);
        html += `
          <div style="padding:8px 12px;background:#EFF6FF;border:1px solid #BFDBFE;border-radius:8px;font-weight:600;color:#1E3A8A">
            Seçili Hırdavat Markası: ${escHtml(brand.name)}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">
            <table class="cad-table">
              <thead><tr><th>Hırdavat / Bağlantı Elemanı</th><th class="num">Adet / Set</th></tr></thead>
              <tbody>
                <tr><td>Frenli Tas Menteşe (Soft-Close)</td><td class="num">${hardware.hinges} Adet</td></tr>
                <tr><td>Tam Açılım Tandem Çekmece Rayı</td><td class="num">${hardware.tandemRunners} Takım</td></tr>
                <tr><td>Aventos Kalkar Kapak Mekanizması</td><td class="num">${hardware.aventosLifts} Set</td></tr>
                <tr><td>Seçili Kulp</td><td class="num">${hardware.handles} Adet</td></tr>
                <tr><td>Ayarlı Baza Ayağı (100/120mm)</td><td class="num">${hardware.plinthLegs} Adet</td></tr>
                <tr><td>Minifiks + Kavelye Bağlantı</td><td class="num">${hardware.minifix} Takım</td></tr>
                <tr><td>Üst Dolap Askı Elemanı</td><td class="num">${hardware.wallBrackets} Adet</td></tr>
                <tr><td>Köşe Sepet / Kiler Mekanizması</td><td class="num">${hardware.cornerMechanisms} Adet</td></tr>
              </tbody>
            </table>
            <table class="cad-table">
              <thead><tr><th>Modül</th><th>Evye / Ankastre Cihaz Özeti</th></tr></thead>
              <tbody>
                ${hardware.appliances.length ? hardware.appliances.map((a) => `<tr><td><b>${escHtml(a.code)}</b></td><td>${escHtml(a.name)}</td></tr>`).join('') : '<tr><td colspan="2">Ankastre veya evye eklenmedi.</td></tr>'}
              </tbody>
            </table>
          </div>
        `;
      } else {
        const showInternal = !!this.store.ui.showInternalCost;
        const marginFactor = 1 + quote.marginRate;
        html += `
          <div class="no-print" style="display:flex;gap:12px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:#F8FAFC;padding:10px;border:1px solid #E2E8F0;border-radius:8px">
            <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
              <label>Kâr Marjı (%): <input id="q-margin" type="number" min="0" max="200" value="${proj.meta.profitMargin != null ? proj.meta.profitMargin : 35}" style="width:70px;padding:4px" /></label>
              <label>KDV Oranı (%): <input id="q-vat" type="number" min="0" max="40" value="${proj.meta.vatRate != null ? proj.meta.vatRate : 20}" style="width:70px;padding:4px" /></label>
            </div>
            <label style="font-weight:600"><input type="checkbox" id="q-show-cost" ${showInternal ? 'checked' : ''} /> Atölye İç Maliyetini Göster (Yazdırmadan önce kapatınız)</label>
          </div>
          <table class="cad-table">
            <thead><tr><th>Teklif Kalemi</th><th>Miktar</th>${showInternal ? '<th class="num">İç Maliyet</th>' : ''}<th class="num">Müşteri Satış Tutarı</th></tr></thead>
            <tbody>
              ${quote.lines.map((l) => `<tr><td>${escHtml(l.item)}</td><td>${escHtml(l.qty)}</td>${showInternal ? `<td class="num">${fmtTL(l.cost)}</td>` : ''}<td class="num">${fmtTL(l.cost * marginFactor)}</td></tr>`).join('')}
              ${showInternal ? `<tr><td colspan="2"><b>Toplam Atölye Maliyeti</b></td><td class="num"><b>${fmtTL(quote.totalCost)}</b></td><td class="num"></td></tr>` : ''}
              <tr><td colspan="${showInternal ? 3 : 2}"><b>Ara Toplam (KDV Hariç)</b></td><td class="num"><b>${fmtTL(quote.netOffer)}</b></td></tr>
              <tr><td colspan="${showInternal ? 3 : 2}">KDV (%${Math.round(quote.vatRate * 100)})</td><td class="num">${fmtTL(quote.vatAmount)}</td></tr>
              <tr style="background:#EFF6FF"><td colspan="${showInternal ? 3 : 2}"><b>MÜŞTERİ TEKLİF TOPLAMI</b></td><td class="num" style="color:#1D4ED8"><b>${fmtTL(quote.grandTotal)}</b></td></tr>
            </tbody>
          </table>
        `;
      }

      el.innerHTML = html;
      el.querySelectorAll('[data-camtab]').forEach((b) => {
        b.addEventListener('click', () => {
          this.camTab = b.dataset.camtab;
          this._renderCAMWorkspace();
        });
      });
      el.querySelectorAll('[data-cnc-idx]').forEach((b) => {
        b.addEventListener('click', () => {
          this.selectedCncPartIdx = Number(b.dataset.cncIdx) || 0;
          this.camTab = 'cnc';
          this._renderCAMWorkspace();
        });
      });
      document.getElementById('cnc-part-sel')?.addEventListener('change', (e) => {
        this.selectedCncPartIdx = Number(e.target.value) || 0;
        this._renderCAMWorkspace();
      });
      document.getElementById('cnc-inspection')?.addEventListener('click',()=>{const pt=parts[this.selectedCncPartIdx||0];if(pt)downloadFile('budeka-operasyon-kontrol.json',JSON.stringify(global.BUDEKA_CNC.inspection(pt),null,2),'application/json');});
      document.getElementById('cnc-inspection-batch')?.addEventListener('click',()=>downloadFile('budeka-uretim-kontrol.json',JSON.stringify(parts.map(global.BUDEKA_CNC.inspection),null,2),'application/json'));
      const curPt=parts[Math.max(0,Math.min(parts.length-1,this.selectedCncPartIdx||0))];
      if(curPt){
        const slug=(curPt.moduleCode||'parca').replace(/[^a-z0-9_-]+/gi,'_');
        document.getElementById('cnc-dl-mpr')?.addEventListener('click',()=>downloadFile(`${slug}.mpr`,global.BUDEKA_CNC.exportHomagMPR(curPt),'text/plain;charset=utf-8'));
        document.getElementById('cnc-dl-cix')?.addEventListener('click',()=>downloadFile(`${slug}.cix`,global.BUDEKA_CNC.exportBiesseCIX(curPt),'text/plain;charset=utf-8'));
        document.getElementById('cnc-dl-xxl')?.addEventListener('click',()=>downloadFile(`${slug}.xxl`,global.BUDEKA_CNC.exportSCMXXL(curPt),'text/plain;charset=utf-8'));
        document.getElementById('cnc-dl-nc')?.addEventListener('click',()=>downloadFile(`${slug}.nc`,global.BUDEKA_CNC.exportISOGCode(curPt),'text/plain;charset=utf-8'));
      }
      document.getElementById('cam-use-remnants')?.addEventListener('change',(e)=>{this.useSavedRemnants=e.target.checked;this._renderCAMWorkspace();});
      document.getElementById('save-remnants-btn')?.addEventListener('click', () => {
        global.BUDEKA_CNC.saveRemnantsToStock(remnants);
        this.toast(`${remnants.length} artık parça fire stoğuna kaydedildi`);
        this._renderCAMWorkspace();
      });
      document.getElementById('cam-csv-btn')?.addEventListener('click', () => this.exportCutlistCSV());
      document.getElementById('cam-dxf-btn')?.addEventListener('click', () => this.exportDXF());
      document.getElementById('cam-pdf-btn')?.addEventListener('click', () => this.exportCamReportPDF(parts, plates, hardware, quote));
      document.getElementById('cam-print-btn')?.addEventListener('click', () => window.print());
      document.getElementById('q-margin')?.addEventListener('change', (e) => {
        this.store.mutate((p) => { p.meta.profitMargin = Number(e.target.value) || 0; });
      });
      document.getElementById('q-vat')?.addEventListener('change', (e) => {
        this.store.mutate((p) => { p.meta.vatRate = Number(e.target.value) || 0; });
      });
      document.getElementById('q-show-cost')?.addEventListener('change', (e) => {
        this.store.ui.showInternalCost = e.target.checked;
        this._renderCAMWorkspace();
      });
    }

    _updateStatusCounts() {
      const modCountEl = document.getElementById('status-counts');
      if (modCountEl) {
        const mc = (this.store.project.modules || []).length;
        const wc = (this.store.project.walls || []).length;
        const ic = (this.store.issues || []).length;
        modCountEl.textContent = `Duvar: ${wc} · Modül: ${mc} · Denetim: ${ic === 0 ? 'Temiz' : ic + ' Uyarı'}`;
      }
      const hintEl = document.getElementById('status-hint');
      if (hintEl) {
        const hints = {
          select: 'Seç / Taşı: Modülleri sürükleyince duvara ve komşuya otomatik yapışır. Boş alanda sürükleyerek pencere seçimi yapın.',
          wall: 'Duvar Çiz: Nokta tıkla veya klavyeden mm yazıp Enter tuşuna bas. Esc/Sağ tık bitirir.',
          door: 'Kapı Ekle: Duvar üzerine tıklayarak 900 mm kapı yerleştirin.',
          window: 'Pencere Ekle: Duvar üzerine tıklayarak 1200 mm pencere yerleştirin.',
          column: 'Kolon Ekle: Odaya yapısal kolon ekle (modüle temas ederse otomatik kertme uygular).',
          mep_water: 'Su & Gider: Duvara sıhhi tesisat noktası yerleştirin.',
          mep_gas: 'Doğalgaz: Duvara doğalgaz/ocak noktası yerleştirin.',
          mep_flue: 'Baca (ADeko MEP): Davlumbaz ve ocak referansı için duvara baca noktası yerleştirin.',
          mep_socket: 'Elektrik Prizi: Duvara priz noktası yerleştirin.',
          pushpull: 'SketchUp İt / Çek (P): 2D şekli 3D katıya yükseltin veya duvara tıklayarak pencere boşluğu açın.',
          tape_guide: 'SketchUp Şerit Metre (T): İlk noktayı tıklayıp mesafe girerek kesikli yardımcı rehber çizgisi oluşturun.',
          measure: 'Ölçü Çiz: İki nokta tıklayarak kalıcı mm ölçüsü ekleyin.',
          line: 'Çizgi (LINE): Başlangıç/bitiş tıkla veya mm yazıp Enter ile çiz. Esc bitirir.',
          polyline: 'Çoklu Çizgi (PLINE): Köşeleri tıkla. C ile kapat, Enter/Sağ tık bitirir.',
          rect: 'Dikdörtgen (REC): İki köşe tıklayın (sonra 3D Yükselt ile katıya çevirebilirsiniz).',
          circle: 'Daire (CIRCLE): Merkez tıkla, yarıçap belirle veya mm yazıp Enter tuşuna bas.',
          arc: 'Yay (ARC): Başlangıç, tepe ve bitiş noktalarını sırayla tıklayın.',
          trim: 'Budama (TRIM): Kesişen iki çizgiden budamak istediğiniz parçaya tıklayın.',
          extend: 'Uzat (EXTEND): En yakın duvar/çizgiye uzatmak istediğiniz çizgi ucuna tıklayın.',
          hatch: 'Tarama (HATCH): Oda veya kapalı bir 2D şeklin içine tıklayarak seramik/parke taraması atın.',
          text: 'Yazı (TEXT): Plan üzerine mimari not yerleştirmek için tıklayın.',
          light: 'Spot Işık: Tavan spotu yerleştirmek istediğiniz noktaya tıklayın.'
        };
        hintEl.textContent = hints[this.store.ui.activeTool] || '';
      }
    }

    toggleLeftRail() {
      const lr = document.getElementById('left-rail');
      if (!lr) return;
      const collapsed = lr.classList.toggle('collapsed');
      const btn = lr.querySelector('.rail-collapse-btn');
      if (btn) btn.textContent = collapsed ? '▶' : '◀';
      setTimeout(() => { this.canvas2d?.requestDraw(); this.scene3d?.resize(); }, 30);
    }

    _renderPinnedModules() {
      const el = document.getElementById('pinned-modules-list');
      if (!el) return;
      const ids = global.ADekoCatalog.getPinnedIds();
      const mods = ids.map((id) => global.ADekoCatalog.getById(id)).filter(Boolean);
      el.innerHTML = mods.length ? mods.map((m) => `
        <div class="pinned-mod-row">
          <button class="pinned-mod-place" type="button" onclick="window.BUDEKAAppInstance.placePinnedModule('${escHtml(m.id)}')" title="${escHtml(m.name)} (${m.w}×${m.d}×${m.h} mm) — Tıkla ve yerleştir">
            <strong>${escHtml(m.code)}</strong>
            <span>${m.w}×${m.h}</span>
          </button>
          <button class="pinned-mod-remove" type="button" onclick="window.BUDEKAAppInstance.unpinCatalogModule('${escHtml(m.id)}')" title="Sol panelden kaldır">×</button>
        </div>
      `).join('') : '<div style="font-size:10px;color:#64748B;padding:3px 4px">Sabit modül yok. "+ Ekle" ile ekleyin.</div>';
    }

    placePinnedModule(id) {
      const m = this.store.addModuleFromCatalog(id);
      if (m) this.toast(`Yerleştirildi: ${m.code} (${m.w}×${m.d}×${m.h} mm)`);
    }

    pinSelectedCatalogModule() {
      if (!this.selectedTileId) {
        this.toast('Önce listeden bir modül seçin');
        return;
      }
      const mod = global.ADekoCatalog.getById(this.selectedTileId);
      global.ADekoCatalog.pinModule(this.selectedTileId);
      this._renderPinnedModules();
      this.toast(`Sol panele eklendi: ${mod ? mod.code : this.selectedTileId}`);
    }

    unpinCatalogModule(id) {
      global.ADekoCatalog.unpinModule(id);
      this._renderPinnedModules();
      this.toast('Modül sol panelden kaldırıldı');
    }

    deleteSelectedOrMulti() {
      const multi = this.canvas2d && this.canvas2d.multiSelectedIds;
      if (multi && multi.length > 1) {
        const cnt = this.store.deleteModulesByIds(multi);
        this.canvas2d.multiSelectedIds = [];
        this.toast(`${cnt} seçili modül silindi`);
        return true;
      }
      if (this.store.deleteSelected()) {
        this.toast('Seçili öğe silindi');
        return true;
      }
      this.toast('Önce silinecek öğeyi seçin veya üstten "Sıfırla"ya basın');
      return false;
    }

    runWallOffset() {
      const val = window.prompt('Duvar ofset mesafesi (mm):', '2800');
      if (val === null) return;
      const dist = Number(val);
      if (!dist || Number.isNaN(dist)) {
        this.toast('Geçerli mm mesafesi girin');
        return;
      }
      const w = this.store.offsetSelectedWall(dist);
      if (w) this.toast(`Duvar ${dist} mm ofsetlendi`);
      else this.toast('Ofsetlenecek duvar bulunamadı');
    }

    runWallFillet() {
      const joined = this.store.filletWallCorners(600);
      this.toast(joined > 0 ? `${joined} duvar köşesi tam birleştirildi (FILLET)` : 'Birleştirilecek açık köşe bulunamadı');
    }

    runCadOffset() {
      if (this.store.ui.selectedType !== 'cad') {
        this.toast('Önce bir 2D CAD çizimi (çizgi, dikdörtgen, daire, polyline) seçin');
        return;
      }
      const val = window.prompt('2D Ofset mesafesi (mm):', '100');
      if (val === null) return;
      const dist = Number(val);
      if (!dist || Number.isNaN(dist)) return;
      const res = this.store.offsetSelectedCadEntity(dist);
      this.toast(res ? `2D çizim ${dist} mm ofsetlendi` : 'Ofset uygulanamadı');
    }

    openLayersModal() {
      const body = document.getElementById('layers-modal-body');
      const modal = document.getElementById('layers-modal');
      if (!body || !modal) return;
      const layers = this.store.project.layers || [];
      body.innerHTML = `
        <table class="cad-table">
          <thead><tr><th>Katman</th><th>Göster</th><th>Kilitle</th></tr></thead>
          <tbody>
            ${layers.map((l) => `
              <tr>
                <td><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${escHtml(l.color)};margin-right:6px"></span><b>${escHtml(l.name)}</b></td>
                <td><input type="checkbox" data-layer-vis="${escHtml(l.id)}" ${l.visible !== false ? 'checked' : ''} /></td>
                <td><input type="checkbox" data-layer-lock="${escHtml(l.id)}" ${l.locked ? 'checked' : ''} /></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
      body.querySelectorAll('[data-layer-vis]').forEach((chk) => {
        chk.addEventListener('change', () => this.store.toggleLayerProp(chk.dataset.layerVis, 'visible'));
      });
      body.querySelectorAll('[data-layer-lock]').forEach((chk) => {
        chk.addEventListener('change', () => this.store.toggleLayerProp(chk.dataset.layerLock, 'locked'));
      });
      modal.classList.remove('hidden');
    }

    closeLayersModal() {
      document.getElementById('layers-modal')?.classList.add('hidden');
    }

    openExtrudeModal() {
      const selType = this.store.ui.selectedType;
      const ent = this.store.getSelectedEntity();
      if (selType !== 'cad' || !ent || !global.ADekoGeometry.cadEntityToPolygon(ent)) {
        this.toast('Önce kapalı bir 2D şekil (Dikdörtgen, Daire veya kapalı Polyline) seçin');
        return;
      }
      document.getElementById('extrude-modal')?.classList.remove('hidden');
    }

    closeExtrudeModal() {
      document.getElementById('extrude-modal')?.classList.add('hidden');
    }

    applyExtrudeSolid() {
      const selId = this.store.ui.selectedId;
      const name = document.getElementById('ext-name')?.value?.trim() || 'Özel 3D Katı';
      const heightMm = Math.max(10, Number(document.getElementById('ext-h')?.value) || 750);
      const zMm = Math.max(0, Number(document.getElementById('ext-z')?.value) || 0);
      const bevelMm = Math.max(0, Number(document.getElementById('ext-bevel')?.value) || 0);
      const color = document.getElementById('ext-color')?.value || '#D7CFC4';
      const solid = this.store.addSolidFromCadEntity(selId, { name, heightMm, zMm, bevelMm, color });
      this.closeExtrudeModal();
      if (solid) {
        this.toast(`3D Katı oluşturuldu: ${solid.name} (${solid.heightMm} mm)`);
      }
    }

    addDropCeilingToActiveRoom() {
      const rooms = this.store.rooms || [];
      if (!rooms.length) {
        this.toast('Asma tavan için önce kapalı 4 duvarlı bir oda oluşturun');
        return;
      }
      const sol = this.store.addDropCeilingForRoom(rooms[0].id);
      if (sol) this.toast(`${rooms[0].name} için Gizli LED'li Asma Tavan oluşturuldu`);
    }

    async export3D(fmt) {
      if (!this.scene3d) return;
      this.scene3d.rebuildScene();
      const slug = (this.store.project.meta.name || 'budeka-sahne').toLowerCase().replace(/[^a-z0-9]+/gi, '-');
      try {
        if (fmt === 'obj') {
          const txt = this.scene3d.exportOBJ();
          downloadFile(`${slug}.obj`, txt, 'text/plain;charset=utf-8');
          this.toast('3D OBJ modeli indirildi (.obj)');
        } else if (fmt === 'stl') {
          const txt = this.scene3d.exportSTL();
          downloadFile(`${slug}.stl`, txt, 'text/plain;charset=utf-8');
          this.toast('3D STL modeli indirildi (.stl)');
        } else {
          const buf = await this.scene3d.exportGLB();
          const blob = new Blob([buf], { type: 'model/gltf-binary' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${slug}.glb`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          this.toast('3D GLB modeli indirildi (.glb)');
        }
      } catch (err) {
        this.toast('3D export hatası: ' + err.message);
      }
    }

    runAlign(mode) {
      const ids = (this.canvas2d && this.canvas2d.multiSelectedIds && this.canvas2d.multiSelectedIds.length >= 2)
        ? this.canvas2d.multiSelectedIds
        : [];
      if (ids.length < 2) {
        this.toast('Hizalama için 2D alanda boş yerden sürükleyerek en az 2 modül seçin');
        return;
      }
      const cnt = this.store.alignModules(ids, mode);
      this.toast(`${cnt} modül hizalandı (${mode})`);
    }

    openLayoutPafta() {
      this.setViewMode('layout');
      const camEl = document.getElementById('cam-workspace');
      if (!camEl) return;
      const p = this.store.project;
      let parts;try{parts=global.ADekoCAM.generateCutlist(p);}catch(e){camEl.textContent='Kesim listesi engellendi: '+e.message;return;}
      const hardware = global.ADekoCAM.generateHardwareList(p);
      let plates;try{plates=global.ADekoCAM.optimizePlates(parts,p.meta.plateW||2100,p.meta.plateH||2800,p.meta.kerfMm??4);}catch(e){camEl.textContent='Üretim planı engellendi: '+e.message;return;}
      let quote;try{quote=global.ADekoCAM.calculateQuote(p,parts,hardware,plates,this.store.assemblies);}catch(e){camEl.textContent='Maliyet hesaplanamadı: '+e.message;return;}
      const planImg = document.getElementById('cad-canvas-2d')?.toDataURL('image/png') || '';
      const today = new Date().toLocaleDateString('tr-TR');

      camEl.innerHTML = `
        <div class="cam-panel" style="max-width:1160px;margin:12px auto">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap">
            <div>
              <h3 style="margin:0;font-size:15px">BUDEKA — A3 Teknik Plan (ölçek PDF üzerinde)</h3>
              <div style="font-size:11px;color:#475569">Proje: ${escHtml(p.meta.name)} · Müşteri: ${escHtml(p.meta.customer || 'Belirtilmedi')} · Tarih: ${today}</div>
            </div>
            <div style="display:flex;gap:8px">
              <button class="btn-primary-cad" type="button" onclick="window.BUDEKAAppInstance.exportLayoutPDF()">Vektör / A3 PDF İndir (.pdf)</button>
              <button class="btn-sec" type="button" onclick="window.BUDEKAAppInstance.setViewMode('2d')">Model Sekmesine Dön</button>
            </div>
          </div>
          <div style="border:2px solid #0F172A;background:#FFFFFF;padding:12px">
            ${planImg ? `<img src="${planImg}" alt="2D Teknik Plan" style="width:100%;max-height:420px;object-fit:contain;border:1px solid #CBD5E1;background:#FFFFFF" />` : ''}
            <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px;margin-top:10px;border-top:2px solid #0F172A;padding-top:8px;font-size:11px">
              <div>
                <strong>YERLEŞİM MODÜL LİSTESİ (${p.modules.length} Modül)</strong>
                <div style="margin-top:4px;color:#334155">${p.modules.map((m) => `${escHtml(m.code)} (${m.w}×${m.d}×${m.h})`).join(' · ')}</div>
              </div>
              <div style="border-left:1px solid #CBD5E1;padding-left:10px">
                <div><strong>BUDEKA PRO ANTET</strong></div>
                <div>Duvar: ${p.walls.length} · Plaka: ${plates.length} adet</div>
                <div>Parça: ${parts.reduce((s, x) => s + x.qty, 0)} ad · Tahmini: ${Math.round(quote.grandTotal).toLocaleString('tr-TR')} TL</div>
              </div>
            </div>
          </div>
        </div>
      `;
    }

    exportLayoutPDF() {
      if(typeof global.jsPDF!=='function'){this.toast('PDF motoru yok');return;}
      const p=this.store.project,G=global.ADekoGeometry;
      const walls=p.walls||[],mods=p.modules||[];
      const pts=[];
      for(const w of walls){for(const s of G.getWallSegments(w)){pts.push({x:s.x1,y:s.y1},{x:s.x2,y:s.y2});}}
      // Use actual wall endpoints as well as object outlines for bounds.
      for(const w of walls)pts.push({x:w.x1,y:w.y1},{x:w.x2,y:w.y2});
      for(const m of mods)pts.push(...G.getModuleFootprintPoly(m));
      for(const c of p.columns||[])pts.push({x:c.x,y:c.y},{x:c.x+c.w,y:c.y+c.d});
      const finite=pts.filter(q=>Number.isFinite(q.x)&&Number.isFinite(q.y));
      if(!finite.length){this.toast('Pafta icin cizim yok');return;}
      const pad=Math.max(200,...walls.map(w=>(w.thickness||150)/2+100));
      const minX=Math.min(...finite.map(q=>q.x))-pad,maxX=Math.max(...finite.map(q=>q.x))+pad,minY=Math.min(...finite.map(q=>q.y))-pad,maxY=Math.max(...finite.map(q=>q.y))+pad;
      const scale=[10,20,25,50,100,200,500,1000].find(k=>(maxX-minX)/k<=380&&(maxY-minY)/k<=210);
      if(!scale){this.toast('Cizim A3 paftaya sigmiyor');return;}
      const doc=new global.jsPDF({orientation:'landscape',unit:'mm',format:'a3'});
      const x=v=>20+(v-minX)/scale,y=v=>35+(v-minY)/scale;
      const clean=s=>String(s??'').replace(/[ıİğĞüÜşŞöÖçÇ]/g,k=>({'ı':'i','İ':'I','ğ':'g','Ğ':'G','ü':'u','Ü':'U','ş':'s','Ş':'S','ö':'o','Ö':'O','ç':'c','Ç':'C'}[k])).replace(/[^\x20-\x7E]/g,' ');
      doc.setDrawColor(30,41,59);doc.setLineWidth(.25);doc.rect(10,10,400,277);doc.setFontSize(13);doc.text('BUDEKA STUDIO | '+clean(p.meta?.name||'Proje').slice(0,90),16,20);
      doc.setFontSize(9);doc.text('A3 | OLCEK 1:'+scale+' | mm | Vektor plan (baski %100, sayfaya sigdirma kapali)',16,27);
      // Structural wall centerlines at physical thickness; doors/windows shown on straight walls.
      for(const w of walls){
        const thickness=w.thickness||150;doc.setDrawColor(71,85,105);doc.setLineWidth(thickness/scale);
        const segs=G.getWallSegments(w);
        for(const s of segs){if([s.x1,s.y1,s.x2,s.y2].every(Number.isFinite))doc.line(x(s.x1),y(s.y1),x(s.x2),y(s.y2));}
        if(!segs.length)doc.line(x(w.x1),y(w.y1),x(w.x2),y(w.y2));
        if(!w.curveMm){const wm=G.wallMetrics(w);for(const o of p.openings||[]){if(o.wallId!==w.id)continue;const from=Math.max(0,o.offsetMm||0),to=Math.min(wm.len,from+(o.widthMm||0));if(to<=from)continue;const ax=w.x1+wm.tx*from,ay=w.y1+wm.ty*from,bx=w.x1+wm.tx*to,by=w.y1+wm.ty*to;doc.setDrawColor(255,255,255);doc.setLineWidth(thickness/scale+.15);doc.line(x(ax),y(ay),x(bx),y(by));if(o.type==='window'){doc.setDrawColor(55,120,160);doc.setLineWidth(.25);doc.line(x(ax),y(ay),x(bx),y(by));}}}
        doc.setFontSize(7);doc.setTextColor(71,85,105);doc.text(clean(w.name)+' '+(Math.round(G.wallMetrics(w).len*10)/10),x((w.x1+w.x2)/2)+2,y((w.y1+w.y2)/2)-2);
      }
      doc.setDrawColor(100,116,139);doc.setLineWidth(.25);
      for(const m of mods){const poly=G.getModuleFootprintPoly(m);if(poly.length<3)continue;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];doc.line(x(a.x),y(a.y),x(b.x),y(b.y));}doc.setFontSize(7);doc.text(clean(m.code||m.name),x(poly.reduce((s,q)=>s+q.x,0)/poly.length),y(poly.reduce((s,q)=>s+q.y,0)/poly.length),{align:'center'});}
      for(const c of p.columns||[])doc.rect(x(c.x),y(c.y),c.w/scale,c.d/scale);
      for(const r of this.store.rooms||[]){doc.setFontSize(8);doc.text(clean(r.name)+(r.netAreaM2==null?'':(' '+r.netAreaM2+' m2')),x(r.centroid.x),y(r.centroid.y),{align:'center'});}
      doc.setDrawColor(15,23,42);doc.setLineWidth(.3);doc.line(16,261,16+1000/scale,261);doc.text('1000 mm',16,258);doc.setFontSize(8);doc.text('Plan: duvar, aciklik, kolon, mobilya sinirlari. Uretim ve tesisat paftasi degildir.',16,275);
      doc.save((clean(p.meta?.name||'budeka').replace(/[^a-z0-9]+/gi,'-')||'budeka')+'-plan.pdf');this.toast('Olcekli vektor plan indirildi');
    }

    exportCamReportPDF(parts, plates, hardware, quote) {
      if(typeof global.jsPDF!=='function'){this.toast('PDF motoru yok');return;}
      const p=this.store.project;
      const clean=s=>String(s??'').replace(/[ıİğĞüÜşŞöÖçÇ]/g,k=>({'ı':'i','İ':'I','ğ':'g','Ğ':'G','ü':'u','Ü':'U','ş':'s','Ş':'S','ö':'o','Ö':'O','ç':'c','Ç':'C'}[k])).replace(/[^\x20-\x7E]/g,' ');
      const doc=new global.jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
      let y=18;
      doc.setFontSize(14);doc.text('BUDEKA CAM | KESIM & TEKLIF RAPORU',14,y);y+=7;
      doc.setFontSize(9);doc.text('Proje: '+clean(p.meta?.name||'Proje')+' | Plaka: '+plates.length+' Adet | Parca: '+parts.reduce((s,x)=>s+x.qty,0)+' Adet',14,y);y+=8;
      doc.setFontSize(11);doc.text('Musteri Teklif Ozeti',14,y);y+=6;doc.setFontSize(8.5);
      const mf=1+(quote?.marginRate||0);
      for(const l of (quote?.lines||[])){if(y>272){doc.addPage();y=18;}doc.text(clean(l.item).slice(0,55),14,y);doc.text(clean(l.qty),125,y);doc.text(clean(fmtTL(l.cost*mf)),195,y,{align:'right'});y+=5;}
      y+=3;doc.setFontSize(10);doc.text('GENEL TOPLAM (KDV DAHIL): '+clean(fmtTL(quote?.grandTotal||0)),14,y);y+=10;
      doc.setFontSize(11);doc.text('Kesim Listesi ('+parts.length+' Kalem)',14,y);y+=6;doc.setFontSize(8);
      for(const pt of parts){if(y>276){doc.addPage();y=18;}doc.text(clean(`${pt.moduleCode} | ${pt.partName}`).slice(0,50),14,y);doc.text(`${pt.lengthMm}x${pt.widthMm}x${pt.thickness} (${pt.qty} Ad.)`,120,y);doc.text(clean(pt.edgeLabel),195,y,{align:'right'});y+=4.8;}
      doc.save((clean(p.meta?.name||'budeka').replace(/[^a-z0-9]+/gi,'-')||'budeka')+'-kesim-teklif.pdf');
      this.toast('Kesim & teklif PDF raporu indirildi');
    }

    openCloudProjects() {
      this.teamUI?.open();
    }
  }

  global.addEventListener('DOMContentLoaded', () => {
    const app = new BUDEKAApp();
    global.BUDEKAAppInstance = app;
    global.ADekoAppInstance = app;
  });
})(window);
