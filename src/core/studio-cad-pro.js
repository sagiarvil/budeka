/**
 * BUDEKA Field-Pro & Architectural Extensions
 * 1. Katmanlı DXF/DWG Altlık (XREF) İçe Aktarımı
 * 2. Kullanıcı Özel Blok Oluşturma (BLOCK)
 * 3. Usta İçin Tek Tık MEP Kotlu Cephe Paftası (PDF)
 * 4. Şantiye Tablet Dokunmatik Ölçü Klavyesi & Otomatik Yedekleme
 */
(function (global) {
  'use strict';

  const CUSTOM_BLOCKS_KEY = 'BUDEKA_CUSTOM_BLOCKS_V1';
  const AUTOBACKUP_KEY = 'BUDEKA_AUTOSAVE_BACKUP_V1';

  /**
   * Dışarıdan gelen DXF içeriğini mevcut duvar/modülleri silmeden
   * XREF_ALTLIK katmanına vektörel 2D CAD altlığı olarak aktarır.
   */
  function importDXFAsUnderlay(dxfText, store) {
    if (!dxfText || typeof dxfText !== 'string') throw new Error('Boş DXF içeriği');
    const ParserCtor = global.DxfParser || (global.DxfKit && global.DxfKit.DxfParser);
    let parsed = null;
    if (typeof ParserCtor === 'function') {
      try {
        const p = new ParserCtor();
        parsed = p.parseSync(dxfText);
      } catch (_e) {
        parsed = null;
      }
    }

    const entities = [];
    const uid = () => global.ADekoWizards.uid('xref');

    if (parsed && Array.isArray(parsed.entities)) {
      for (const e of parsed.entities) {
        const lyr = 'XREF_ALTLIK';
        if (e.type === 'LINE' && Array.isArray(e.vertices) && e.vertices.length >= 2) {
          entities.push({
            id: uid(), type: 'line', layer: lyr, color: '#64748B',
            x1: Math.round(e.vertices[0].x), y1: Math.round(-e.vertices[0].y),
            x2: Math.round(e.vertices[1].x), y2: Math.round(-e.vertices[1].y)
          });
        } else if ((e.type === 'LWPOLYLINE' || e.type === 'POLYLINE') && Array.isArray(e.vertices) && e.vertices.length >= 2) {
          entities.push({
            id: uid(), type: 'polyline', layer: lyr, color: '#64748B',
            points: e.vertices.map((v) => ({ x: Math.round(v.x), y: Math.round(-v.y) })),
            closed: !!(e.shape || e.closed)
          });
        } else if (e.type === 'CIRCLE' && e.center) {
          entities.push({
            id: uid(), type: 'circle', layer: lyr, color: '#64748B',
            cx: Math.round(e.center.x), cy: Math.round(-e.center.y),
            r: Math.max(5, Math.round(e.radius || 50))
          });
        } else if (e.type === 'ARC' && e.center) {
          entities.push({
            id: uid(), type: 'arc', layer: lyr, color: '#64748B',
            cx: Math.round(e.center.x), cy: Math.round(-e.center.y),
            r: Math.max(5, Math.round(e.radius || 50)),
            startAngle: -(e.endAngle || 0), endAngle: -(e.startAngle || 0)
          });
        } else if (e.type === 'TEXT' || e.type === 'MTEXT') {
          const pos = e.position || e.startPoint;
          if (!pos) continue;
          entities.push({
            id: uid(), type: 'text', layer: lyr, color: '#94A3B8',
            x: Math.round(pos.x), y: Math.round(-pos.y),
            text: String(e.text || '').replace(/\\P/g, ' ').slice(0, 60),
            sizeMm: Math.max(60, Math.round(e.textHeight || 100))
          });
        }
      }
    }

    if (!entities.length) {
      throw new Error('DXF altlığında desteklenen vektör (LINE/POLYLINE/CIRCLE/ARC/TEXT) bulunamadı');
    }

    store.mutate((proj) => {
      if (!Array.isArray(proj.layers)) proj.layers = [];
      if (!proj.layers.some((l) => l.id === 'XREF_ALTLIK')) {
        proj.layers.push({ id: 'XREF_ALTLIK', name: 'XREF_ALTLIK (Mimari Altlık)', color: '#64748B', visible: true, locked: false, lineType: 'solid' });
      }
      if (!Array.isArray(proj.cadEntities)) proj.cadEntities = [];
      proj.cadEntities.push(...entities);
    }, { reason: 'dxf_xref_imported' });

    return entities.length;
  }

  /**
   * Seçili 2D CAD objesini özel kullanıcı bloğu olarak kaydeder ve BudekaCadBlocks'a ekler.
   */
  function createCustomBlockFromSelection(store, blockName) {
    const sel = store.getSelectedEntity();
    if (!sel || store.ui.selectedType !== 'cad') {
      throw new Error('Önce plandan bir 2D CAD objesi seçin');
    }
    const cleanName = String(blockName || 'Özel Blok').trim() || 'Özel Blok';
    const center = global.BudekaAutoCAD.getEntityCenter(sel);
    const prims = [];

    if (sel.type === 'line') {
      prims.push({ type: 'line', x1: sel.x1 - center.x, y1: sel.y1 - center.y, x2: sel.x2 - center.x, y2: sel.y2 - center.y });
    } else if (sel.type === 'rect') {
      prims.push({ type: 'rect', x1: sel.x1 - center.x, y1: sel.y1 - center.y, x2: sel.x2 - center.x, y2: sel.y2 - center.y });
    } else if (sel.type === 'circle' || sel.type === 'arc') {
      prims.push(Object.assign({}, sel, { cx: sel.cx - center.x, cy: sel.cy - center.y }));
    } else if (sel.type === 'polyline' && Array.isArray(sel.points)) {
      prims.push({
        type: 'polyline',
        points: sel.points.map((p) => ({ x: p.x - center.x, y: p.y - center.y })),
        closed: !!sel.closed
      });
    } else if (sel.type === 'block' && global.BudekaCadBlocks?.getWorldPrimitives) {
      for (const p of global.BudekaCadBlocks.getWorldPrimitives(sel)) {
        if (p.type === 'line') prims.push({ type: 'line', x1: p.x1 - center.x, y1: p.y1 - center.y, x2: p.x2 - center.x, y2: p.y2 - center.y });
        else if (p.type === 'circle') prims.push({ type: 'circle', cx: p.cx - center.x, cy: p.cy - center.y, r: p.r });
        else if (p.type === 'polyline') prims.push({ type: 'polyline', points: p.points.map((q) => ({ x: q.x - center.x, y: q.y - center.y })), closed: !!p.closed });
      }
    }

    if (!prims.length) throw new Error('Bu obje bloğa dönüştürülemiyor');

    const id = 'usr_' + Date.now().toString(36);
    const def = {
      id,
      category: 'architectural',
      code: 'USR-' + String((global.BudekaCadBlocks?.BLOCK_CATALOG?.length || 32) + 1),
      name: cleanName,
      layer: sel.layer || 'cad2d',
      color: sel.color || '#38BDF8',
      custom: true,
      primitivesData: prims,
      primitives: () => prims
    };

    if (global.BudekaCadBlocks?.BLOCK_CATALOG) {
      global.BudekaCadBlocks.BLOCK_CATALOG.push(def);
    }

    try {
      const saved = JSON.parse(localStorage.getItem(CUSTOM_BLOCKS_KEY) || '[]');
      saved.push({ id: def.id, category: def.category, code: def.code, name: def.name, layer: def.layer, color: def.color, primitivesData: prims });
      localStorage.setItem(CUSTOM_BLOCKS_KEY, JSON.stringify(saved));
    } catch (_e) { /* storage quota ignore */ }

    return def;
  }

  function loadCustomBlocks() {
    if (!global.BudekaCadBlocks?.BLOCK_CATALOG) return 0;
    try {
      const saved = JSON.parse(localStorage.getItem(CUSTOM_BLOCKS_KEY) || '[]');
      let count = 0;
      for (const item of saved) {
        if (!global.BudekaCadBlocks.BLOCK_CATALOG.some((b) => b.id === item.id)) {
          global.BudekaCadBlocks.BLOCK_CATALOG.push({
            id: item.id,
            category: item.category || 'architectural',
            code: item.code || 'USR',
            name: item.name,
            layer: item.layer || 'cad2d',
            color: item.color || '#38BDF8',
            custom: true,
            primitives: () => item.primitivesData || []
          });
          count++;
        }
      }
      return count;
    } catch (_e) {
      return 0;
    }
  }

  /**
   * Usta İçin Tek Tık MEP Kotlu Cephe Paftası (PDF)
   * Her duvar için modülleri ve MEP noktalarını (yerden AFF & soldan mesafe cm) çizer.
   */
  function generateMepElevationPDF(project) {
    const jsPDFCtor = (global.jspdf && global.jspdf.jsPDF) || global.jsPDF;
    if (!jsPDFCtor) throw new Error('jsPDF kütüphanesi yüklenmedi');

    const doc = new jsPDFCtor({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const walls = (project && project.walls) || [];
    const mods = (project && project.modules) || [];
    const mep = (project && project.mepPoints) || [];
    const targetWalls = walls.filter((w) =>
      mods.some((m) => m.wallId === w.id) || mep.some((p) => p.wallId === w.id)
    );
    const list = targetWalls.length ? targetWalls : walls.slice(0, 1);
    if (!list.length) throw new Error('Pafta üretilecek duvar bulunamadı');

    const mepDefaultAff = {
      socket: 1050,
      water: 550,
      drain: 500,
      gas: 1100,
      flue: 2250
    };

    list.forEach((wall, idx) => {
      if (idx > 0) doc.addPage('a4', 'landscape');
      const wLen = Math.max(1000, Math.round(Math.hypot(wall.x2 - wall.x1, wall.y2 - wall.y1)));
      const wH = wall.heightMm || 2700;

      // Başlık Anteti
      doc.setFontSize(13);
      doc.text(`BUDEKA — USTA MEP KOTLU CEPHE PAFTASI (${wall.name || wall.id})`, 14, 14);
      doc.setFontSize(9);
      doc.text(`Proje: ${(project.meta && project.meta.name) || 'Proje'} · Duvar: ${Math.round(wLen / 10)} cm x ${Math.round(wH / 10)} cm · Birim: cm (AFF: Yerden Kot)`, 14, 20);

      // Çizim Ölçeği
      const ox = 20, oy = 165;
      const maxWmm = 250, maxHmm = 125;
      const sc = Math.min(maxWmm / wLen, maxHmm / wH);

      // Duvar Çerçevesi
      doc.setDrawColor(30, 41, 59);
      doc.setLineWidth(0.5);
      doc.rect(ox, oy - wH * sc, wLen * sc, wH * sc);

      // Duvara ait modüller
      const wm = global.ADekoGeometry.wallMetrics(wall);
      for (const m of mods) {
        if (m.wallId !== wall.id) continue;
        const along = (m.x - wall.x1) * wm.tx + (m.y - wall.y1) * wm.ty;
        const left = Math.max(0, along - (m.w || 600) / 2);
        const mz = m.z || 0;
        const mh = m.h || 720;
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.3);
        doc.rect(ox + left * sc, oy - (mz + mh) * sc, (m.w || 600) * sc, mh * sc);
        doc.setFontSize(7);
        doc.text(`${m.code || ''} (${Math.round((m.w || 600) / 10)})`, ox + (left + (m.w || 600) * 0.15) * sc, oy - (mz + mh * 0.5) * sc);
      }

      // MEP Noktaları + Kot Çizgileri
      const wallMep = mep.filter((p) => p.wallId === wall.id);
      let rowY = 176;
      doc.setFontSize(8.5);
      doc.text('MEP NOKTA LİSTESİ (Soldan Mesafe & Yerden AFF Kotu):', 14, rowY);
      rowY += 5;

      wallMep.forEach((pt, i) => {
        const offMm = Math.round(pt.offsetMm || 0);
        const affMm = Math.round(pt.elevationMm != null ? pt.elevationMm : (mepDefaultAff[pt.type] || 550));
        const px = ox + offMm * sc;
        const py = oy - affMm * sc;

        doc.setDrawColor(220, 38, 38);
        doc.setFillColor(220, 38, 38);
        doc.circle(px, py, 1.8, 'F');
        // Soldan & yerden ölçü kılavuzu
        doc.setLineWidth(0.2);
        doc.line(px, py, px, oy);
        doc.line(ox, py, px, py);
        doc.setFontSize(7.5);
        doc.text(`M${i + 1}:${pt.type.toUpperCase()} (${Math.round(offMm / 10)}/${Math.round(affMm / 10)}cm)`, px + 2, py - 2);

        if (rowY < 198) {
          doc.text(`• M${i + 1} [${pt.type.toUpperCase()}]: Soldan ${Math.round(offMm / 10)} cm · Yerden (AFF) ${Math.round(affMm / 10)} cm`, 16, rowY);
          rowY += 4.5;
        }
      });
    });

    doc.save('budeka-usta-mep-cephe-paftasi.pdf');
    return list.length;
  }

  /**
   * Şantiye Tablet / Mobil Dokunmatik Röleve Ölçü Klavyesi
   */
  function openTouchMeasureKeypad(app) {
    let pad = document.getElementById('budeka-touch-keypad');
    if (pad) { pad.remove(); return; }

    pad = document.createElement('div');
    pad.id = 'budeka-touch-keypad';
    pad.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:9998;width:228px;background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:12px;padding:10px;box-shadow:0 16px 36px rgba(0,0,0,.35);';

    const hdr = document.createElement('div');
    hdr.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:12px;font-weight:700;';
    hdr.textContent = 'Şantiye Röleve Klavyesi (mm)';
    const closeX = document.createElement('button');
    closeX.type = 'button';
    closeX.textContent = '✕';
    closeX.style.cssText = 'background:transparent;border:0;color:#94a3b8;font-size:14px;cursor:pointer;';
    closeX.addEventListener('click', () => pad.remove());
    hdr.appendChild(closeX);
    pad.appendChild(hdr);

    const grid = document.createElement('div');
    grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px;';
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '←', 'Enter'];
    for (const k of keys) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = k === 'Enter' ? 'ONAYLA (Enter)' : k;
      b.style.cssText = `padding:10px 6px;border-radius:8px;border:1px solid #334155;background:${k === 'Enter' ? '#16a34a' : '#1e293b'};color:#fff;font-weight:700;font-size:14px;cursor:pointer;${k === 'Enter' ? 'grid-column:span 3;' : ''}`;
      b.addEventListener('click', () => {
        const keyVal = k === '←' ? 'Backspace' : k;
        app.canvas2d?.handleKeyDown({ key: keyVal, preventDefault: () => {} });
      });
      grid.appendChild(b);
    }
    pad.appendChild(grid);
    document.body.appendChild(pad);
  }

  function initAutoBackup(store) {
    if (!store || store._autoBackupInit) return;
    store._autoBackupInit = true;
    let timer = null;
    store.subscribe(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        try {
          localStorage.setItem(AUTOBACKUP_KEY, JSON.stringify({
            ts: new Date().toISOString(),
            project: store.project
          }));
        } catch (_e) { /* quota ignore */ }
      }, 1500);
    });
  }

  function restoreAutoBackup(store) {
    try {
      const raw = localStorage.getItem(AUTOBACKUP_KEY);
      if (!raw) throw new Error('Kayıtlı otomatik yedek bulunamadı');
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.project) throw new Error('Yedek verisi bozuk');
      store.loadProjectObject(parsed.project);
      return parsed.ts || '';
    } catch (err) {
      throw new Error(err.message || 'Yedek yüklenemedi');
    }
  }

  global.BudekaCadPro = {
    importDXFAsUnderlay,
    createCustomBlockFromSelection,
    loadCustomBlocks,
    generateMepElevationPDF,
    openTouchMeasureKeypad,
    initAutoBackup,
    restoreAutoBackup
  };
})(window);
