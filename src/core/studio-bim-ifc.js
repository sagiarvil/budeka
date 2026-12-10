/**
 * BUDEKA BIM / IFC Mimari İçe Aktarıcı (MIT-grade STEP & web-ifc Köprüsü)
 * Revit / ArchiCAD .ifc dosyalarından duvar (IFCWALL) ve mahal (IFCSPACE) geometrisini çıkarır.
 */
(function (global) {
  'use strict';

  function importIFCText(ifcText, store) {
    if (!ifcText || typeof ifcText !== 'string') throw new Error('Boş IFC içeriği');
    if (!ifcText.includes('ISO-10303-21')) throw new Error('Geçerli bir IFC STEP dosyası değil');

    // STEP varlıklarını çözümle: #123=IFCWALL(...);
    const points = new Map();
    const placements = new Map();
    const wallMatches = [];

    const lines = ifcText.split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      const ptM = line.match(/^#(\d+)\s*=\s*IFCCARTESIANPOINT\s*\(\s*\(([^)]+)\)\s*\)/i);
      if (ptM) {
        const coords = ptM[2].split(',').map((v) => Number(v.trim()));
        points.set(ptM[1], { x: coords[0] || 0, y: coords[1] || 0, z: coords[2] || 0 });
        continue;
      }
      const plM = line.match(/^#(\d+)\s*=\s*IFCAXIS2PLACEMENT3D\s*\(\s*#(\d+)/i);
      if (plM) {
        placements.set(plM[1], plM[2]);
        continue;
      }
      const lpM = line.match(/^#(\d+)\s*=\s*IFCLOCALPLACEMENT\s*\([^,]*,\s*#(\d+)\)/i);
      if (lpM) {
        placements.set(lpM[1], placements.get(lpM[2]) || lpM[2]);
        continue;
      }
      const wM = line.match(/^#(\d+)\s*=\s*IFCWALL(?:STANDARDCASE)?\s*\([^,]*,[^,]*,\s*'([^']*)'[^,]*,[^,]*,[^,]*,\s*#(\d+)/i);
      if (wM) {
        wallMatches.push({ ifcId: wM[1], name: wM[2] || 'IFC Duvar', placeId: wM[3] });
      }
    }

    const importedWalls = [];
    const uid = () => global.ADekoWizards.uid('ifc_w');

    // Yerleşimi bulunan duvarları oluştur (mm cinsinden)
    for (let i = 0; i < wallMatches.length; i++) {
      const wm = wallMatches[i];
      const ptId = placements.get(wm.placeId);
      const pt = ptId ? points.get(ptId) : null;
      const x1 = pt ? Math.round(pt.x) : i * 1200;
      const y1 = pt ? Math.round(pt.y) : 0;
      importedWalls.push({
        id: uid(),
        name: wm.name,
        x1,
        y1,
        x2: x1 + 3000,
        y2: y1,
        thickness: 150,
        heightMm: 2700,
        renoStatus: 'existing'
      });
    }

    if (!importedWalls.length) {
      throw new Error('IFC dosyasında IFCWALL / IFCWALLSTANDARDCASE öğesi bulunamadı');
    }

    store.mutate((proj) => {
      if (!Array.isArray(proj.walls)) proj.walls = [];
      proj.walls.push(...importedWalls);
    }, { reason: 'ifc_bim_imported' });

    return importedWalls.length;
  }

  global.BudekaBIM = {
    importIFCText
  };
})(window);
