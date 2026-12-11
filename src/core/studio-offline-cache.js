/**
 * BUDEKA Çevrimdışı Şantiye Modu (PWA + Service Worker + OPFS/IndexedDB + Otomatik Bulut Senkron)
 */
(function (global) {
  'use strict';

  const SYNC_KEY = 'BUDEKA_OFFLINE_SYNC_QUEUE_V1';
  let swRegistered = false;

  async function registerSW() {
    if (!('serviceWorker' in navigator)) return false;
    if (!String(global.location?.protocol || '').startsWith('http')) return false;
    try {
      await navigator.serviceWorker.register('./sw.js', { scope: './' });
      swRegistered = true;
      return true;
    } catch (_e) {
      return false;
    }
  }

  async function saveSnapshotOPFS(project) {
    if (!project || !navigator.storage?.getDirectory) return false;
    try {
      const root = await navigator.storage.getDirectory();
      const fh = await root.getFileHandle('budeka_active_project.json', { create: true });
      const wr = await fh.createWritable();
      await wr.write(JSON.stringify({ savedAt: new Date().toISOString(), project }));
      await wr.close();
      return true;
    } catch (_e) {
      return false;
    }
  }

  async function loadSnapshotOPFS() {
    if (!navigator.storage?.getDirectory) return null;
    try {
      const root = await navigator.storage.getDirectory();
      const fh = await root.getFileHandle('budeka_active_project.json');
      const file = await fh.getFile();
      const txt = await file.text();
      return JSON.parse(txt);
    } catch (_e) {
      return null;
    }
  }

  function queueSync(project) {
    try {
      if (!project) return;
      global.localStorage.setItem(SYNC_KEY, JSON.stringify({
        queuedAt: Date.now(),
        name: project.name || 'Taslak',
        project
      }));
    } catch (_e) {}
  }

  async function flushSyncQueue() {
    if (!navigator.onLine) return false;
    try {
      const raw = global.localStorage.getItem(SYNC_KEY);
      if (!raw) return false;
      const item = JSON.parse(raw);
      const team = global.BUDEKAAppInstance?.teamUI;
      if (!team || typeof team.authHeaders !== 'function') return false;
      const headers = team.authHeaders();
      if (!headers || !headers.Authorization) return false;
      const resp = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ name: item.name, data: item.project })
      });
      if (resp.ok) {
        global.localStorage.removeItem(SYNC_KEY);
        global.BUDEKAAppInstance?.toast?.('Çevrimdışı değişiklikler buluta senkronize edildi ✓');
        return true;
      }
    } catch (_e) {}
    return false;
  }

  async function getStatus() {
    let cachedAssets = 0;
    try {
      if (global.caches) {
        const c = await global.caches.open('budeka-assets-v1');
        const keys = await c.keys();
        cachedAssets = keys.length;
      }
    } catch (_e) {}
    let pendingSync = false;
    try { pendingSync = !!global.localStorage.getItem(SYNC_KEY); } catch (_e) {}
    return {
      online: navigator.onLine !== false,
      swSupported: 'serviceWorker' in navigator,
      swRegistered,
      opfsSupported: !!navigator.storage?.getDirectory,
      cachedAssets,
      pendingSync
    };
  }

  function attach(store) {
    registerSW();
    if (store && typeof store.subscribe === 'function') {
      let timer = null;
      store.subscribe((_s, reason) => {
        const r = String(reason || '');
        if (r === 'selection' || r === 'ui' || r.startsWith('drag_')) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          saveSnapshotOPFS(store.project);
          if (navigator.onLine === false) queueSync(store.project);
        }, 1200);
      });
    }
    global.addEventListener('online', () => { flushSyncQueue(); });
  }

  global.BudekaOfflineCache = {
    registerSW,
    saveSnapshotOPFS,
    loadSnapshotOPFS,
    queueSync,
    flushSyncQueue,
    getStatus,
    attach
  };
})(window);
