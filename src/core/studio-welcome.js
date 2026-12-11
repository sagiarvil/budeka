/**
 * BUDEKA Studio — Kurumsal & Simetrik Açılış Ekranı (Welcome Hub)
 * Kullanıcı dostu, dengeli 2x2 hızlı başlangıç mimarisi + hazır şablonlar + otomatik yedek kurtarma.
 */
(function (global) {
  'use strict';

  const HIDE_KEY = 'BUDEKA_HIDE_WELCOME_V1';

  function createSvg(d, color) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', color || '#0f766e');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
    return svg;
  }

  function openWelcomeHub(app, store, opts) {
    const force = !!(opts && opts.force);
    if (!force && (navigator.webdriver || localStorage.getItem(HIDE_KEY) === '1')) return;

    let dlg = document.getElementById('budeka-welcome-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'budeka-welcome-dialog';
      dlg.className = 'budeka-welcome-dlg';
      document.body.appendChild(dlg);
    }
    dlg.replaceChildren();

    const wrap = document.createElement('div');
    wrap.className = 'bw-shell';

    // 1. Kurumsal Üst Antet (Simetrik Başlık + Sürüm Rozeti)
    const head = document.createElement('header');
    head.className = 'bw-head';
    const brand = document.createElement('div');
    brand.className = 'bw-brand';
    const logo = document.createElement('div');
    logo.className = 'bw-logo';
    logo.textContent = 'B';
    const titleBox = document.createElement('div');
    const h1 = document.createElement('h1');
    h1.textContent = 'BUDEKA Studio';
    const sub = document.createElement('p');
    sub.textContent = '2D AutoCAD · 3D Mimari · CNC Üretim · İş Takibi';
    titleBox.append(h1, sub);
    brand.append(logo, titleBox);

    const badge = document.createElement('span');
    badge.className = 'bw-badge';
    badge.textContent = 'BUDEKA NX ENTERPRISE · CAD/BIM/CAM';
    head.append(brand, badge);
    wrap.appendChild(head);

    const bodyWrap = document.createElement('div');
    bodyWrap.className = 'bw-body';

    // 1b. 4-Motorlu Kurumsal Yetenek Şeridi (Simetrik 4x1)
    const pillars = document.createElement('div');
    pillars.className = 'bw-pillars';
    for (const [k, v] of [
      ['2D / DWG Motoru', 'AutoCAD + 32 Blok + IFC'],
      ['3D Görselleştirme', 'PBR + Cycles + 360° QR'],
      ['Mekân Zekâsı', 'Kiwi AI + 10 Çözüm/Boşluk'],
      ['Fabrika & CAM', 'Giyotin + MPR/CIX/NC']
    ]) {
      const pItem = document.createElement('div');
      pItem.className = 'bw-pillar';
      const pk = document.createElement('small');
      pk.textContent = k;
      const pv = document.createElement('strong');
      pv.textContent = v;
      pItem.append(pk, pv);
      pillars.appendChild(pItem);
    }
    bodyWrap.appendChild(pillars);

    // 2. Dengeli 2x2 Simetrik Ana Kartlar
    const grid = document.createElement('div');
    grid.className = 'bw-grid';

    const cards = [
      {
        title: 'Yeni Mimari / Tadilat Projesi',
        desc: '4 Duvar, L-Oda veya Boş Tuval ile hızlı röleve ve mutfak/banyo yerleşimi başlatın.',
        icon: 'M3 7l9-4 9 4v10l-9 4-9-4V7z M12 3v18',
        color: '#2dd4bf',
        onClick: () => {
          dlg.close();
          app.setViewMode('2d');
          app.openRoomWizard();
        }
      },
      {
        title: 'AutoCAD 2D & Model Space',
        desc: 'Orijinal koyu (#212830) AutoCAD çalışma alanı, 32 Teknik Blok ve NKBA denetimi.',
        icon: 'M4 20h16 M4 20V4 M8 16l8-8 M13 8h3v3',
        color: '#38bdf8',
        onClick: () => {
          store.setUI({ autocadMode: true });
          app.setViewMode('2d');
          dlg.close();
          global.BudekaAutoCAD?.openAutoCadDialog?.(app, store);
        }
      },
      {
        title: 'DXF / DWG / IFC (BIM) İçe Aktar',
        desc: 'Dışarıdan gelen AutoCAD (.dxf/.dwg) altlığını veya Revit/ArchiCAD (.ifc) modelini yükleyin.',
        icon: 'M12 3v12 M7 10l5 5 5-5 M4 20h16',
        color: '#a78bfa',
        onClick: () => {
          dlg.close();
          document.getElementById('import-dxf-input')?.click();
        }
      },
      {
        title: 'Merkezi Arşiv & Ekip Çalışması',
        desc: 'Bulut proje revizyonlarını açın, müşteri teklifi ve usta MEP paftalarını yönetin.',
        icon: 'M3 7h6l2 2h10v10H3V7z',
        color: '#f59e0b',
        onClick: () => {
          dlg.close();
          document.querySelector('.studio-project-menu summary')?.click();
        }
      }
    ];

    for (const c of cards) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bw-card';
      const icoWrap = document.createElement('span');
      icoWrap.className = 'bw-card-ico';
      icoWrap.appendChild(createSvg(c.icon, c.color));
      const body = document.createElement('div');
      body.className = 'bw-card-body';
      const t = document.createElement('strong');
      t.textContent = c.title;
      const d = document.createElement('span');
      d.textContent = c.desc;
      body.append(t, d);
      btn.append(icoWrap, body);
      btn.addEventListener('click', c.onClick);
      grid.appendChild(btn);
    }
    bodyWrap.appendChild(grid);

    // 3. Hazır Şablon Şeridi (Simetrik 6 Hap)
    const presets = global.ADekoWizards?.getPresetProjects?.() || [];
    if (presets.length) {
      const pSec = document.createElement('div');
      pSec.className = 'bw-presets';
      const pLbl = document.createElement('div');
      pLbl.className = 'bw-sec-label';
      pLbl.textContent = 'Hazır Şablon ile Hızlı Başla';
      const pRow = document.createElement('div');
      pRow.className = 'bw-preset-row';
      for (const pr of presets) {
        const pb = document.createElement('button');
        pb.type = 'button';
        pb.className = 'bw-preset-pill';
        pb.textContent = pr.name;
        pb.addEventListener('click', () => {
          store.loadProjectObject(pr.build());
          app.canvas2d?.fitView();
          dlg.close();
          app.toast(`Şablon yüklendi: ${pr.name}`);
        });
        pRow.appendChild(pb);
      }
      pSec.append(pLbl, pRow);
      bodyWrap.appendChild(pSec);
    }

    // 4. Alt Çubuk: Otomatik Yedek Kurtarma + "Bir daha gösterme" + Çalışma Alanına Geç
    const foot = document.createElement('footer');
    foot.className = 'bw-foot';

    const leftFoot = document.createElement('div');
    leftFoot.className = 'bw-foot-left';
    const chkLab = document.createElement('label');
    chkLab.className = 'bw-chk';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = localStorage.getItem(HIDE_KEY) === '1';
    chk.addEventListener('change', () => {
      if (chk.checked) localStorage.setItem(HIDE_KEY, '1');
      else localStorage.removeItem(HIDE_KEY);
    });
    chkLab.append(chk, document.createTextNode('Başlangıçta otomatik gösterme'));
    leftFoot.appendChild(chkLab);

    if (localStorage.getItem('BUDEKA_AUTOSAVE_BACKUP_V1')) {
      const recBtn = document.createElement('button');
      recBtn.type = 'button';
      recBtn.className = 'studio-btn';
      recBtn.textContent = 'Son Otomatik Yedeği Aç';
      recBtn.addEventListener('click', () => {
        try {
          const ts = global.BudekaCadPro.restoreAutoBackup(store);
          app.canvas2d?.fitView();
          dlg.close();
          app.toast(`Otomatik yedek yüklendi (${ts})`);
        } catch (err) { app.toast(err.message); }
      });
      leftFoot.appendChild(recBtn);
    }

    const goBtn = document.createElement('button');
    goBtn.type = 'button';
    goBtn.className = 'studio-primary bw-enter-btn';
    goBtn.textContent = 'Çalışma Alanına Geç →';
    goBtn.addEventListener('click', () => dlg.close());

    foot.append(leftFoot, goBtn);
    bodyWrap.appendChild(foot);
    wrap.appendChild(bodyWrap);

    dlg.appendChild(wrap);
    if (!dlg.open) dlg.showModal();
  }

  global.BudekaWelcome = {
    openWelcomeHub
  };
})(window);
