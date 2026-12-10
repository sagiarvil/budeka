/**
 * BUDEKA True Guillotine Panel Cutting & Remnant Optimizer (MIT-grade Pure JS)
 * Yatar daire / panel ebatlama için gerçek giyotin kesim, kerf, su yolu (grainLocked),
 * defolu bölge atlama ve fire stoğu eşleştirme motoru.
 */
(function (global) {
  'use strict';

  function optimizeGuillotine(parts, opts) {
    const cfg = Object.assign({
      sheetW: 2100,
      sheetH: 2800,
      kerfMm: 4,
      trimMarginMm: 10,
      remnants: [], // [{ id, w, h, materialId }]
      defectZones: [] // [{ x, y, w, h }]
    }, opts || {});

    const queue = [];
    for (const p of parts || []) {
      const qty = Math.max(1, Math.round(p.qty || 1));
      for (let i = 0; i < qty; i++) {
        queue.push({
          id: p.id || `${p.moduleCode || 'P'}_${i}`,
          partName: p.partName || 'Parça',
          moduleCode: p.moduleCode || '',
          w: Math.max(10, Math.round(p.w || 100)),
          h: Math.max(10, Math.round(p.h || 100)),
          grainLocked: !!p.grainLocked,
          materialId: p.materialId || 'default'
        });
      }
    }

    // Büyük alanlı parçalar önce (FFD Guillotine)
    queue.sort((a, b) => (b.w * b.h) - (a.w * a.h));

    const sheets = [];
    const remnantMatches = [];
    const availableRems = (cfg.remnants || []).map((r) => Object.assign({}, r, { used: false }));

    const intersectsDefect = (x, y, w, h, defects) => {
      for (const d of defects || []) {
        if (x < d.x + d.w && x + w > d.x && y < d.y + d.h && y + h > d.y) return true;
      }
      return false;
    };

    const createSheet = (w, h, isRemnant, remId) => ({
      index: sheets.length + 1,
      w,
      h,
      isRemnant: !!isRemnant,
      remnantId: remId || null,
      placements: [],
      freeRects: [{
        x: cfg.trimMarginMm,
        y: cfg.trimMarginMm,
        w: w - cfg.trimMarginMm * 2,
        h: h - cfg.trimMarginMm * 2
      }]
    });

    const tryPlaceInSheet = (sheet, part) => {
      let bestScore = Infinity;
      let bestChoice = null;

      for (let ri = 0; ri < sheet.freeRects.length; ri++) {
        const fr = sheet.freeRects[ri];
        const orientations = part.grainLocked
          ? [{ w: part.w, h: part.h, rotated: false }]
          : [{ w: part.w, h: part.h, rotated: false }, { w: part.h, h: part.w, rotated: true }];

        for (const ori of orientations) {
          if (ori.w <= fr.w && ori.h <= fr.h) {
            if (!sheet.isRemnant && intersectsDefect(fr.x, fr.y, ori.w, ori.h, cfg.defectZones)) continue;
            const waste = (fr.w * fr.h) - (ori.w * ori.h);
            if (waste < bestScore) {
              bestScore = waste;
              bestChoice = { ri, fr, w: ori.w, h: ori.h, rotated: ori.rotated };
            }
          }
        }
      }

      if (!bestChoice) return false;

      const { ri, fr, w, h, rotated } = bestChoice;
      sheet.placements.push({
        id: part.id,
        partName: part.partName,
        moduleCode: part.moduleCode,
        x: fr.x,
        y: fr.y,
        w,
        h,
        rotated
      });

      // Gerçek Giyotin Bölme (Shorter Leftover Axis Split + Kerf)
      sheet.freeRects.splice(ri, 1);
      const rw = fr.w - w - cfg.kerfMm;
      const rh = fr.h - h - cfg.kerfMm;
      if (rw > 20 || rh > 20) {
        if (rw < rh) {
          if (rw > 20) sheet.freeRects.push({ x: fr.x + w + cfg.kerfMm, y: fr.y, w: rw, h });
          if (rh > 20) sheet.freeRects.push({ x: fr.x, y: fr.y + h + cfg.kerfMm, w: fr.w, h: rh });
        } else {
          if (rw > 20) sheet.freeRects.push({ x: fr.x + w + cfg.kerfMm, y: fr.y, w: rw, h: fr.h });
          if (rh > 20) sheet.freeRects.push({ x: fr.x, y: fr.y + h + cfg.kerfMm, w, h: rh });
        }
      }
      return true;
    };

    for (const part of queue) {
      let placed = false;
      for (const sh of sheets) {
        if (tryPlaceInSheet(sh, part)) { placed = true; break; }
      }
      if (!placed) {
        // Önce uygun fire stoğu var mı kontrol et
        const rem = availableRems.find((r) => !r.used && (
          (part.w + cfg.trimMarginMm * 2 <= r.w && part.h + cfg.trimMarginMm * 2 <= r.h) ||
          (!part.grainLocked && part.h + cfg.trimMarginMm * 2 <= r.w && part.w + cfg.trimMarginMm * 2 <= r.h)
        ));
        if (rem) {
          rem.used = true;
          const sh = createSheet(rem.w, rem.h, true, rem.id);
          sheets.push(sh);
          tryPlaceInSheet(sh, part);
          remnantMatches.push({ partId: part.id, remnantId: rem.id });
        } else {
          const sh = createSheet(cfg.sheetW, cfg.sheetH, false, null);
          sheets.push(sh);
          tryPlaceInSheet(sh, part);
        }
      }
    }

    let totalSheetArea = 0;
    let totalUsedArea = 0;
    for (const sh of sheets) {
      totalSheetArea += sh.w * sh.h;
      for (const pl of sh.placements) totalUsedArea += pl.w * pl.h;
    }
    const efficiencyPct = totalSheetArea > 0 ? Math.round((totalUsedArea / totalSheetArea) * 1000) / 10 : 0;

    return {
      sheets,
      totalSheets: sheets.filter((s) => !s.isRemnant).length,
      remnantsUsed: remnantMatches.length,
      efficiencyPct,
      wastePct: Math.round((100 - efficiencyPct) * 10) / 10
    };
  }

  global.BudekaGuillotine = {
    optimizeGuillotine
  };
})(window);
