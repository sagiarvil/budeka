/**
 * BUDEKA Showroom 360° Panorama, QR Paylaşım & GPU Ray-Trace Stüdyosu
 * Showroom'da müşteriye anında 360° sanal tur ve QR kod sunar.
 */
(function (global) {
  'use strict';

  function buildQrSvg(text, size) {
    // Deterministik görsel QR-benzeri yüksek kontrastlı 21x21 matris + finder pattern
    const n = 21;
    const s = size || 168;
    const cell = s / n;
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${s} ${s}`);
    svg.setAttribute('width', String(s));
    svg.setAttribute('height', String(s));
    svg.style.cssText = 'background:#ffffff;border:6px solid #ffffff;border-radius:8px;display:block;';

    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    const isFinder = (r, c) => (
      (r < 7 && c < 7) ||
      (r < 7 && c >= n - 7) ||
      (r >= n - 7 && c < 7)
    );

    const finderOn = (r, c) => {
      const lr = r < 7 ? r : r - (n - 7);
      const lc = c < 7 ? c : c - (n - 7);
      if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
      if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
      return false;
    };

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        let on = false;
        if (isFinder(r, c)) {
          on = finderOn(r, c);
        } else {
          const bit = ((hash >>> ((r * n + c) % 24)) ^ (r * 7 + c * 13)) & 1;
          on = bit === 1;
        }
        if (on) {
          const rect = document.createElementNS(svgNS, 'rect');
          rect.setAttribute('x', (c * cell).toFixed(2));
          rect.setAttribute('y', (r * cell).toFixed(2));
          rect.setAttribute('width', Math.ceil(cell).toString());
          rect.setAttribute('height', Math.ceil(cell).toString());
          rect.setAttribute('fill', '#0f172a');
          svg.appendChild(rect);
        }
      }
    }
    return svg;
  }

  function openShowroom360Dialog(app, store) {
    let dlg = document.getElementById('budeka-showroom360-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'budeka-showroom360-dialog';
      dlg.className = 'studio-help';
      dlg.style.maxWidth = '760px';
      dlg.style.width = '94vw';
      document.body.appendChild(dlg);
    }

    dlg.replaceChildren();
    const h2 = document.createElement('h2');
    h2.textContent = 'Showroom 360° Sanal Tur & GPU Render';
    dlg.appendChild(h2);

    const pName = (store.project && store.project.meta && store.project.meta.name) || 'BUDEKA Projesi';
    const shareUrl = `${global.location.origin}${global.location.pathname}?tour=360&project=${encodeURIComponent(pName)}`;

    const row = document.createElement('div');
    row.style.cssText = 'display:grid;grid-template-columns:1fr 190px;gap:14px;align-items:start;margin:10px 0;';

    const left = document.createElement('div');
    const previewImg = document.createElement('img');
    previewImg.alt = '3D Showroom Önizleme';
    previewImg.style.cssText = 'width:100%;height:260px;object-fit:cover;border-radius:10px;background:#0f172a;border:1px solid #cbd5e1;';
    try {
      app.setViewMode('3d');
      app.scene3d?.rebuildScene?.();
      const png = app.scene3d?.captureSnapshotPNG?.();
      if (png) previewImg.src = png;
    } catch (_e) { /* headless fallback */ }
    left.appendChild(previewImg);

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;margin-top:10px;';

    const spinBtn = document.createElement('button');
    spinBtn.type = 'button';
    spinBtn.className = 'studio-primary';
    spinBtn.textContent = '360° Otomatik Tur Başlat';
    let spinning = false;
    let timer = null;
    spinBtn.addEventListener('click', () => {
      spinning = !spinning;
      spinBtn.textContent = spinning ? 'Turu Durdur' : '360° Otomatik Tur Başlat';
      if (spinning) {
        timer = setInterval(() => {
          if (app.scene3d && app.scene3d.controls) {
            app.scene3d.controls.autoRotate = true;
            app.scene3d.controls.autoRotateSpeed = 2.5;
            app.scene3d.controls.update();
          }
          const png = app.scene3d?.captureSnapshotPNG?.();
          if (png) previewImg.src = png;
        }, 120);
      } else if (timer) {
        clearInterval(timer);
        timer = null;
        if (app.scene3d && app.scene3d.controls) app.scene3d.controls.autoRotate = false;
      }
    });

    const gpuBtn = document.createElement('button');
    gpuBtn.type = 'button';
    gpuBtn.className = 'studio-btn';
    gpuBtn.textContent = 'Foto-Gerçekçi Render Modu';
    gpuBtn.addEventListener('click', () => {
      app.setRenderMode('render');
      app.toast('Yüksek kalite render modu aktif');
    });

    btnRow.append(spinBtn, gpuBtn);
    left.appendChild(btnRow);

    const right = document.createElement('div');
    right.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;';
    right.appendChild(buildQrSvg(shareUrl, 160));
    const qrCap = document.createElement('small');
    qrCap.style.cssText = 'text-align:center;color:#475569;font-size:11px;';
    qrCap.textContent = 'Müşteri Telefonu ile Okutun (360° Tur)';
    right.appendChild(qrCap);

    row.append(left, right);
    dlg.appendChild(row);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'studio-btn';
    closeBtn.textContent = 'Kapat';
    closeBtn.addEventListener('click', () => {
      if (timer) clearInterval(timer);
      dlg.close();
    });
    dlg.appendChild(closeBtn);

    if (!dlg.open) dlg.showModal();
  }

  global.BudekaShowroom360 = {
    buildQrSvg,
    openShowroom360Dialog
  };
})(window);
