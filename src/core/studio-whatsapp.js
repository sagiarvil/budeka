/**
 * BUDEKA WhatsApp Final Çıktı & Müşteri/Usta Paylaşım Modülü
 * Hazırlanan teklif, A3 plan PDF, MEP usta paftası, 3D görsel ve 360° tur bağlantısını
 * tek tıkla WhatsApp üzerinden gönderir.
 */
(function (global) {
  'use strict';

  function normalizeTrPhone(raw) {
    const digits = String(raw || '').replace(/\D+/g, '');
    if (!digits) return '';
    if (digits.startsWith('00')) return digits.slice(2);
    if (digits.startsWith('90') && digits.length >= 12) return digits;
    if (digits.startsWith('0') && digits.length === 11) return '9' + digits;
    if (digits.length === 10 && digits.startsWith('5')) return '90' + digits;
    return digits;
  }

  function formatMoney(cents) {
    return (Number(cents || 0) / 100).toLocaleString('tr-TR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }) + ' TL';
  }

  function buildTemplateText(project, role) {
    const p = project || {};
    const name = p.meta?.name || 'BUDEKA Projesi';
    const customer = p.commercial?.customer?.name || '';
    const mods = Array.isArray(p.modules) ? p.modules.length : 0;
    const walls = Array.isArray(p.walls) ? p.walls.length : 0;
    const meps = Array.isArray(p.mepPoints) ? p.mepPoints.length : 0;
    const quotes = Array.isArray(p.commercial?.quotes) ? p.commercial.quotes : [];
    const lastQuote = quotes.length ? quotes[quotes.length - 1] : null;
    const shareUrl = global.location && global.location.origin ? `${global.location.origin}/` : 'https://budeka.77.216.202.133.sslip.io/';

    if (role === 'master') {
      return [
        `*BUDEKA Şantiye / Usta Uygulama Özeti*`,
        `Proje: ${name}`,
        `Duvar: ${walls} adet | Modül: ${mods} adet | Tesisat/MEP Noktası: ${meps} adet`,
        `MEP Kotlu Cephe Paftası (AFF ölçüleri) ve A3 yerleşim planı hazırlanmıştır.`,
        `Not: Montaj öncesi yerden (AFF) ve yan duvardan kotları paftaya göre kontrol ediniz.`
      ].join('\n');
    }

    if (role === 'workshop') {
      return [
        `*BUDEKA Atölye / Üretim Emri*`,
        `Proje: ${name}`,
        `Toplam Modül: ${mods} adet`,
        `Kesim listesi, 4-kenar bant bilgisi ve CNC/plaka optimizasyon çıktısı ektedir.`
      ].join('\n');
    }

    const lines = [
      `*${name} — Tasarım & Teklif Sunumu*`,
      customer ? `Sayın ${customer},` : `Merhaba,`,
      `Projeniz için hazırladığımız ${mods} modüllü yerleşim planı, 3D görsel ve teknik detaylar hazırdır.`
    ];
    if (lastQuote && lastQuote.total) {
      lines.push(`Güncel Teklif (${lastQuote.number || 'Taslak'}): *${formatMoney(lastQuote.total)}* (KDV dahil)`);
    }
    lines.push(`Çizim ve teklif özeti PDF olarak ekte paylaşılmıştır.`);
    lines.push(`İyi çalışmalar dileriz.`);
    return lines.join('\n');
  }

  function exportSelectedAttachment(app, store, kind) {
    if (!kind || kind === 'none') return null;
    if (kind === 'pdf_plan') {
      app.exportLayoutPDF?.();
      return 'A3 Plan PDF indirildi';
    }
    if (kind === 'pdf_mep') {
      const cnt = global.BudekaCadPro?.generateMepElevationPDF?.(store.project);
      return `${cnt || 0} duvarlı MEP Usta PDF indirildi`;
    }
    if (kind === 'png_3d') {
      const canvas = document.querySelector('#scene3d-host canvas') || document.querySelector('#canvas2d');
      if (canvas && canvas.toDataURL) {
        const a = document.createElement('a');
        a.href = canvas.toDataURL('image/png');
        a.download = 'budeka-sahne-gorseli.png';
        a.click();
        return 'Sahne görseli (PNG) indirildi';
      }
      return null;
    }
    if (kind === 'dxf') {
      app.exportDXF?.();
      return 'AutoCAD DXF dosyası indirildi';
    }
    if (kind === 'quote_html') {
      const E = global.BudekaProject;
      const c = E?.ensure?.(store.project);
      const quote = c?.quotes?.length ? c.quotes[c.quotes.length - 1] : null;
      if (quote && E?.customerHtml) {
        const url = URL.createObjectURL(new Blob([E.customerHtml(quote)], { type: 'text/html;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url;
        a.download = `budeka-teklif-${quote.number || 'taslak'}.html`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        return 'Müşteri teklifi (HTML) indirildi';
      }
      app.openBTOOL?.('quote');
      return 'Teklif penceresi açıldı';
    }
    return null;
  }

  function openWhatsAppDialog(app, store) {
    let dlg = document.getElementById('budeka-whatsapp-dialog');
    if (!dlg) {
      dlg = document.createElement('dialog');
      dlg.id = 'budeka-whatsapp-dialog';
      dlg.className = 'studio-help';
      dlg.style.maxWidth = '560px';
      dlg.style.width = '94vw';
      document.body.appendChild(dlg);
    }

    const p = store?.project || {};
    const savedPhone = p.commercial?.customer?.phone || '';

    dlg.innerHTML = '';
    const head = document.createElement('div');
    head.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;';
    const title = document.createElement('h2');
    title.style.cssText = 'margin:0;display:flex;align-items:center;gap:8px;color:#0f172a;';
    title.innerHTML = '<span style="display:inline-flex;width:26px;height:26px;border-radius:6px;background:#15803d;color:#fff;align-items:center;justify-content:center;font-weight:800;font-size:13px;">WP</span> WhatsApp ile Final Çıktı Gönder';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'studio-btn';
    closeBtn.textContent = 'Kapat';
    closeBtn.onclick = () => dlg.close();
    head.append(title, closeBtn);

    const form = document.createElement('div');
    form.style.cssText = 'display:flex;flex-direction:column;gap:10px;';

    const row1 = document.createElement('div');
    row1.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:10px;';

    const phoneWrap = document.createElement('label');
    phoneWrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#334155;';
    phoneWrap.textContent = 'Alıcı WhatsApp No (Opsiyonel)';
    const phoneInput = document.createElement('input');
    phoneInput.type = 'tel';
    phoneInput.className = 'studio-search';
    phoneInput.placeholder = '05xx xxx xx xx (boş = kişi seç)';
    phoneInput.value = savedPhone;
    phoneWrap.appendChild(phoneInput);

    const roleWrap = document.createElement('label');
    roleWrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#334155;';
    roleWrap.textContent = 'Gönderim Şablonu';
    const roleSelect = document.createElement('select');
    roleSelect.className = 'studio-search';
    roleSelect.innerHTML = [
      '<option value="customer">Müşteri Sunumu (Teklif + 360°)</option>',
      '<option value="master">Usta / Şantiye (MEP + Plan)</option>',
      '<option value="workshop">Atölye / Üretim (Kesim + CNC)</option>'
    ].join('');
    roleWrap.appendChild(roleSelect);
    row1.append(phoneWrap, roleWrap);

    const attachWrap = document.createElement('label');
    attachWrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#334155;';
    attachWrap.textContent = 'Gönderilecek Final Çıktı Dosyası';
    const attachSelect = document.createElement('select');
    attachSelect.className = 'studio-search';
    attachSelect.innerHTML = [
      '<option value="pdf_plan" selected>A3 Yerleşim Planı (PDF indir + WhatsApp aç — Önerilen)</option>',
      '<option value="pdf_mep">MEP Usta Cephe Paftası (PDF indir + WhatsApp aç)</option>',
      '<option value="png_3d">Aktif 3D / 2D Sahne Görseli (PNG indir + WhatsApp aç)</option>',
      '<option value="quote_html">Müşteri Teklifi (HTML indir + WhatsApp aç)</option>',
      '<option value="dxf">AutoCAD Çizim (DXF indir + WhatsApp aç)</option>',
      '<option value="none">Sadece Mesaj Özeti (Dosyasız)</option>'
    ].join('');
    attachWrap.appendChild(attachSelect);

    const msgWrap = document.createElement('label');
    msgWrap.style.cssText = 'display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#334155;';
    msgWrap.textContent = 'WhatsApp Mesajı (Düzenlenebilir)';
    const msgArea = document.createElement('textarea');
    msgArea.className = 'studio-search';
    msgArea.rows = 6;
    msgArea.style.cssText = 'resize:vertical;font-family:inherit;line-height:1.45;';
    msgArea.value = buildTemplateText(p, 'customer');
    msgWrap.appendChild(msgArea);

    roleSelect.addEventListener('change', () => {
      msgArea.value = buildTemplateText(p, roleSelect.value);
      if (roleSelect.value === 'master') attachSelect.value = 'pdf_mep';
      else if (roleSelect.value === 'customer') attachSelect.value = 'pdf_plan';
    });

    const tip = document.createElement('p');
    tip.style.cssText = 'margin:0;font-size:11.5px;color:#475569;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:6px;padding:8px 10px;';
    tip.textContent = 'Not: Dosya seçerseniz çıktı bilgisayarınıza indirilir ve WhatsApp sohbeti hazır mesajla açılır; dosyayı sohbete sürükleyip bırakarak anında gönderebilirsiniz.';

    const foot = document.createElement('div');
    foot.style.cssText = 'display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap;margin-top:4px;';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'studio-btn';
    copyBtn.textContent = 'Mesajı Kopyala';
    copyBtn.onclick = () => {
      navigator.clipboard?.writeText(msgArea.value).catch(() => {});
      app?.toast?.('WhatsApp mesajı panoya kopyalandı');
    };

    const sendBtn = document.createElement('button');
    sendBtn.type = 'button';
    sendBtn.className = 'studio-btn';
    sendBtn.style.cssText = 'background:#15803d;border-color:#166534;color:#ffffff;font-weight:700;padding:8px 16px;';
    sendBtn.textContent = 'WhatsApp ile Gönder';
    sendBtn.onclick = () => {
      try {
        const exported = exportSelectedAttachment(app, store, attachSelect.value);
        const normPhone = normalizeTrPhone(phoneInput.value);
        const encoded = encodeURIComponent(msgArea.value.trim());
        const url = normPhone
          ? `https://wa.me/${normPhone}?text=${encoded}`
          : `https://wa.me/?text=${encoded}`;
        navigator.clipboard?.writeText(msgArea.value).catch(() => {});
        global.open(url, '_blank', 'noopener');
        app?.toast?.(exported ? `${exported} · WhatsApp açıldı` : 'WhatsApp açıldı');
        dlg.close();
      } catch (err) {
        app?.toast?.(err?.message || 'WhatsApp gönderimi başlatılamadı');
      }
    };

    foot.append(copyBtn, sendBtn);
    form.append(row1, attachWrap, msgWrap, tip, foot);
    dlg.append(head, form);
    if (!dlg.open) dlg.showModal();
  }

  global.BudekaWhatsApp = {
    openDialog: openWhatsAppDialog,
    normalizeTrPhone,
    buildTemplateText
  };
})(window);
