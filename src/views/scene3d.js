/**
 * ADeko Studio — Gerçek Zamanlı 3D WebGL (Three.js) Sahne, Parametrik Dolap & Şipşak Render Motoru
 */
(function (global) {
  'use strict';

  const S = 0.001; // mm -> metre

  class TextureFactory {
    constructor() {
      this.cache = new Map();
    }

    getWood(baseHex, darkHex, horizontal) {
      const key = `wood_${baseHex}_${darkHex}_${horizontal ? 1 : 0}`;
      if (this.cache.has(key)) return this.cache.get(key);
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = darkHex || '#7C542B';
      ctx.globalAlpha = 0.14;
      for (let i = 0; i < 120; i++) {
        const pos = (i / 120) * 512 + (Math.sin(i * 1.7) * 3);
        ctx.lineWidth = 1 + (i % 3);
        ctx.beginPath();
        if (horizontal) {
          ctx.moveTo(0, pos);
          ctx.bezierCurveTo(170, pos + Math.sin(i) * 8, 340, pos - Math.cos(i) * 8, 512, pos);
        } else {
          ctx.moveTo(pos, 0);
          ctx.bezierCurveTo(pos + Math.sin(i) * 8, 170, pos - Math.cos(i) * 8, 340, pos, 512);
        }
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      this.cache.set(key, tex);
      return tex;
    }

    getCountertop(mat) {
      const key = `ct_${mat.id}_${mat.color}_${mat.veinColor}_${mat.pattern}`;
      if (this.cache.has(key)) return this.cache.get(key);
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = mat.color;
      ctx.fillRect(0, 0, 512, 512);

      if (mat.pattern === 'marble') {
        ctx.strokeStyle = mat.veinColor || '#9CA3AF';
        for (let i = 0; i < 18; i++) {
          ctx.globalAlpha = 0.12 + (i % 3) * 0.06;
          ctx.lineWidth = 0.8 + (i % 4) * 0.9;
          ctx.beginPath();
          let x = (i * 57) % 512;
          let y = 0;
          ctx.moveTo(x, y);
          for (let s = 1; s <= 10; s++) {
            x += Math.sin(i * 2.1 + s) * 36;
            y = (s / 10) * 512;
            ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      } else if (mat.pattern === 'speckle') {
        for (let i = 0; i < 900; i++) {
          ctx.globalAlpha = 0.18 + (i % 5) * 0.06;
          ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : (mat.veinColor || '#6B7280');
          const rx = ((i * 73) % 512);
          const ry = ((i * 137) % 512);
          ctx.fillRect(rx, ry, 1 + (i % 3), 1 + (i % 3));
        }
      } else if (mat.pattern === 'wood') {
        return this.getWood(mat.color, mat.veinColor, true);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      this.cache.set(key, tex);
      return tex;
    }

    getBacksplash(mat) {
      const key = `bs_${mat.id}_${mat.color}_${mat.grout}_${mat.pattern}`;
      if (this.cache.has(key)) return this.cache.get(key);
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = mat.color;
      ctx.fillRect(0, 0, 512, 512);
      if (mat.pattern === 'subway') {
        ctx.strokeStyle = mat.grout || '#CBD5E1';
        ctx.lineWidth = 3;
        const rows = 8;
        const cols = 4;
        const rh = 512 / rows;
        const cw = 512 / cols;
        for (let r = 0; r < rows; r++) {
          const y = r * rh;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(512, y); ctx.stroke();
          const off = (r % 2) * (cw / 2);
          for (let col = 0; col <= cols; col++) {
            const x = (col * cw + off) % 512;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + rh); ctx.stroke();
          }
        }
      } else if (mat.pattern === 'marble') {
        return this.getCountertop({ id: 'bs_marble', color: mat.color, veinColor: mat.grout, pattern: 'marble' });
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(3, 1.2);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.cache.set(key, tex);
      return tex;
    }

    getFloor(mat) {
      const key = `fl_${mat.id}_${mat.color}_${mat.line}_${mat.pattern}`;
      if (this.cache.has(key)) return this.cache.get(key);
      const c = document.createElement('canvas');
      c.width = 512; c.height = 512;
      const ctx = c.getContext('2d');
      ctx.fillStyle = mat.color;
      ctx.fillRect(0, 0, 512, 512);
      if (mat.pattern === 'parquet') {
        ctx.strokeStyle = mat.line;
        ctx.lineWidth = 2;
        const rows = 8;
        const rh = 512 / rows;
        for (let r = 0; r < rows; r++) {
          ctx.fillStyle = r % 2 === 0 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.03)';
          ctx.fillRect(0, r * rh, 512, rh);
          ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(512, r * rh); ctx.stroke();
          const splitX = ((r * 173) % 400) + 56;
          ctx.beginPath(); ctx.moveTo(splitX, r * rh); ctx.lineTo(splitX, (r + 1) * rh); ctx.stroke();
        }
      } else if (mat.pattern === 'tile') {
        ctx.strokeStyle = mat.line;
        ctx.lineWidth = 3;
        ctx.strokeRect(1.5, 1.5, 254, 254);
        ctx.strokeRect(256, 1.5, 254, 254);
        ctx.strokeRect(1.5, 256, 254, 254);
        ctx.strokeRect(256, 256, 254, 254);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(5, 5);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.cache.set(key, tex);
      return tex;
    }

    getPBRBump(kind) {
      const key = `bump_${kind}`;
      if (this.cache.has(key)) return this.cache.get(key);
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 256, 256);
      if (kind === 'wood') {
        ctx.strokeStyle = '#606060';
        ctx.globalAlpha = 0.45;
        for (let i = 0; i < 64; i++) {
          const x = (i / 64) * 256;
          ctx.lineWidth = 1 + (i % 2);
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.bezierCurveTo(x + Math.sin(i) * 4, 85, x - Math.cos(i) * 4, 170, x, 256);
          ctx.stroke();
        }
      } else if (kind === 'tile' || kind === 'subway') {
        ctx.strokeStyle = '#2A2A2A';
        ctx.lineWidth = 3;
        const rows = kind === 'subway' ? 8 : 2;
        const cols = kind === 'subway' ? 4 : 2;
        const rh = 256 / rows;
        const cw = 256 / cols;
        for (let r = 0; r < rows; r++) {
          const y = r * rh;
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
          const off = kind === 'subway' ? (r % 2) * (cw / 2) : 0;
          for (let col = 0; col <= cols; col++) {
            const x = (col * cw + off) % 256;
            ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + rh); ctx.stroke();
          }
        }
      } else {
        for (let i = 0; i < 420; i++) {
          ctx.fillStyle = i % 2 === 0 ? '#929292' : '#6E6E6E';
          ctx.fillRect((i * 53) % 256, (i * 97) % 256, 2, 2);
        }
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
      if (kind === 'tile' || kind === 'subway') tex.repeat.set(4, 4);
      this.cache.set(key, tex);
      return tex;
    }
  }

  class ADekoScene3D {
    constructor(container, store) {
      this.container = container;
      this.store = store;
      this.texFactory = new TextureFactory();
      this.moduleMeshes = new Map();
      this.wallEntries = [];
      this.autoCutawayWalls = true;
      this.selectionBox = null;
      this.raycaster = new THREE.Raycaster();
      this.pointerDownPos = null;
      this.measurePoints = [];
      this.isDisposed = false;
      this._rebuildPending = false;
      this._dirtyWhileHidden = false;
      this._rafId = 0;
      this.__needsRender = true;
      this.keyState = {};

      this._initThree();
      this.rebuildScene();
      this.setCameraPreset('iso');
      this._scheduleFrame();
    }

    _initThree() {
      const w = Math.max(200, this.container.clientWidth || 800);
      const h = Math.max(200, this.container.clientHeight || 600);

      this.scene = new THREE.Scene();
      this.scene.background = new THREE.Color('#E9EEF4');

      this.perspCamera = new THREE.PerspectiveCamera(42, w / h, 0.05, 80);
      this.perspCamera.position.set(4.5, 3.2, 4.8);
      const halfFrustum = 3.2;
      this.orthoCamera = new THREE.OrthographicCamera(
        -halfFrustum * (w / h), halfFrustum * (w / h), halfFrustum, -halfFrustum, -40, 80
      );
      this.orthoCamera.position.copy(this.perspCamera.position);
      this.camera = this.perspCamera;
      this._camAnim = null;
      this._doorTweens = new Map();

      this.renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
      this.renderer.setSize(w, h);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.05;
      this.container.innerHTML = '';
      this.container.appendChild(this.renderer.domElement);

      // PMREM Çevre Yansıması
      try {
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.scene.environment = pmrem.fromScene(new window.RoomEnvironment(), 0.04).texture;
        this.scene.environmentIntensity = 0.55;
      } catch (_e) {
        // Fallback if PMREM fails in headless software WebGL
      }

      this.controls = new window.OrbitControls(this.camera, this.renderer.domElement);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.07;
      this.controls.maxPolarAngle = Math.PI * 0.495;
      this.controls.minDistance = 0.6;
      this.controls.maxDistance = 24;
      this.controls.addEventListener('change', () => { this._needsRender = true; this._scheduleFrame(); });

      // Işıklar
      this.hemiLight = new THREE.HemisphereLight(0xffffff, 0xcbd5e1, 0.72);
      this.scene.add(this.hemiLight);

      this.sunLight = new THREE.DirectionalLight(0xfff7ed, 1.35);
      this.sunLight.position.set(3.5, 5.8, 4.2);
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.camera.near = 0.5;
      this.sunLight.shadow.camera.far = 20;
      this.sunLight.shadow.camera.left = -6;
      this.sunLight.shadow.camera.right = 6;
      this.sunLight.shadow.camera.top = 6;
      this.sunLight.shadow.camera.bottom = -6;
      this.sunLight.shadow.bias = -0.0005;
      this.scene.add(this.sunLight);

      this.fillLight = new THREE.DirectionalLight(0xe0f2fe, 0.45);
      this.fillLight.position.set(-4, 3, -2);
      this.scene.add(this.fillLight);

      this.rootGroup = new THREE.Group();
      this.scene.add(this.rootGroup);
      this._initMeasurement();

      // 3D TransformControls Gizmo (Three.js Resmi Eksen Taşıma/Döndürme)
      this.transformControls = null;
      if (typeof window.TransformControls === 'function') {
        try {
          this.transformControls = new window.TransformControls(this.camera, this.renderer.domElement);
          this.transformControls.showY = false;
          this.transformControls.setSize(0.75);
          this.transformControls.addEventListener('change', () => { this._needsRender = true; this._scheduleFrame(); });
          this.transformControls.addEventListener('dragging-changed', (ev) => {
            if (this.controls) this.controls.enabled = !ev.value;
          });
          this.transformControls.addEventListener('mouseUp', () => {
            const obj = this.transformControls.object;
            if (!obj || !this.store.ui.selectedId) return;
            const modId = this.store.ui.selectedId;
            this.store.mutate((proj) => {
              const m = proj.modules.find((x) => x.id === modId);
              if (!m) return;
              m.x = Math.round(obj.position.x * 10000)/10;
              m.y = Math.round(obj.position.z * 10000)/10;
              m.wallId = null;
              if (this.store.ui.snapEnabled) global.ADekoGeometry.snapModule(m, proj);
            }, { reason: '3d_gizmo_move' });
          });
          const helper = this.transformControls.getHelper ? this.transformControls.getHelper() : this.transformControls;
          this.scene.add(helper);
        } catch (_e) {
          this.transformControls = null;
        }
      }

      // EffectComposer (Foto-Render Stüdyo Post-Processing)
      this.composer = null;
      if (window.ThreePost && window.ThreePost.EffectComposer) {
        try {
          this.composer = new window.ThreePost.EffectComposer(this.renderer);
          this.composer.addPass(new window.ThreePost.RenderPass(this.scene, this.camera));
          this.composer.addPass(new window.ThreePost.OutputPass());
        } catch (_e) {
          this.composer = null;
        }
      }

      // Seçim & Tıklama
      const dom = this.renderer.domElement;
      dom.addEventListener('pointerdown', (e) => {
        if (!e.isPrimary || e.button !== 0) return;
        this.pointerDownPos = { x: e.clientX, y: e.clientY };
      });
      dom.addEventListener('pointerup', (e) => {
        if (!this.pointerDownPos || !e.isPrimary || e.button !== 0) return;
        const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
        this.pointerDownPos = null;
        if (dist > 5) return;
        this._handlePick(e);
      });
      dom.addEventListener('pointercancel', () => { this.pointerDownPos = null; });

      // ADeko 17 & SketchUp 3D Çift Tık (_LOPEN Kapak Aç/Kapat Animasyonu) ve Sağ Tık Bağlam Menüsü
      dom.addEventListener('dblclick', (e) => {
        const hitModId = this._pickModuleIdAt(e);
        if (hitModId) {
          this.store.select('module', hitModId);
          this.animateModuleDoorToggle(hitModId);
        }
      });
      dom.addEventListener('contextmenu', (e) => {
        const hitModId = this._pickModuleIdAt(e);
        if (hitModId && global.BUDEKAAppInstance) {
          e.preventDefault();
          this.store.select('module', hitModId);
          const mod = (this.store.project.modules || []).find((m) => m.id === hitModId);
          if (mod) global.BUDEKAAppInstance._showContextMenu(e.clientX, e.clientY, mod);
        }
      });

      // ADeko 17 Fare Navigasyonu: Ctrl + Sol Sürükle = Orbit, Ctrl + Shift + Sol Sürükle = Zoom
      this._adekoNav = null;
      dom.addEventListener('pointerdown', (e) => {
        if (e.ctrlKey && e.shiftKey && e.button === 0) {
          this._adekoNav = { mode: 'zoom', startY: e.clientY, startDist: this.camera.position.distanceTo(this.controls.target) };
          if (this.controls) this.controls.enabled = false;
        }
      }, true);
      window.addEventListener('pointermove', (e) => {
        if (!this._adekoNav) return;
        const dy = e.clientY - this._adekoNav.startY;
        const factor = Math.max(0.25, Math.min(3.5, 1 + dy * 0.006));
        if (this.camera.isOrthographicCamera) {
          this.camera.zoom = Math.max(0.2, Math.min(6, 1 / factor));
          this.camera.updateProjectionMatrix();
        } else {
          const dir = this.camera.position.clone().sub(this.controls.target).normalize();
          this.camera.position.copy(this.controls.target).addScaledVector(dir, Math.max(0.6, Math.min(22, this._adekoNav.startDist * factor)));
        }
        this._needsRender = true;
      });
      window.addEventListener('pointerup', () => {
        if (this._adekoNav) {
          this._adekoNav = null;
          if (this.controls) this.controls.enabled = true;
        }
      });

      // Katalog sürükle-bırak 3D sahneye doğrudan bırakma
      dom.addEventListener('dragover', (e) => e.preventDefault());
      dom.addEventListener('drop', (e) => {
        e.preventDefault();
        const catId = e.dataTransfer && e.dataTransfer.getData('text/adeko-module');
        if (catId) {
          const rect = dom.getBoundingClientRect();
          if (!rect.width || !rect.height) return;
          const pointer = new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1, 1-(e.clientY-rect.top)/rect.height*2);
          this.raycaster.setFromCamera(pointer, this.camera);
          const hit = new THREE.Vector3();
          if (!this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0,1,0),0), hit)) return;
          this.store.addModuleFromCatalog(catId, Math.round(hit.x*10000)/10, Math.round(hit.z*10000)/10);
        }
      });

      // Resize observer
      if (typeof ResizeObserver !== 'undefined') {
        this._ro = new ResizeObserver(() => this.resize());
        this._ro.observe(this.container);
      }
      window.addEventListener('resize', () => this.resize());
    }

    resize() {
      if (this.isDisposed) return;
      const w = Math.max(100, this.container.clientWidth);
      const h = Math.max(100, this.container.clientHeight);
      const aspect = w / h;
      if (this.perspCamera) {
        this.perspCamera.aspect = aspect;
        this.perspCamera.updateProjectionMatrix();
      }
      if (this.orthoCamera) {
        const halfF = 3.2;
        this.orthoCamera.left = -halfF * aspect;
        this.orthoCamera.right = halfF * aspect;
        this.orthoCamera.top = halfF;
        this.orthoCamera.bottom = -halfF;
        this.orthoCamera.updateProjectionMatrix();
      }
      this.renderer.setSize(w, h);
      if (this.composer) this.composer.setSize(w, h);
      this._needsRender = true;
    }


    setSectionPlane(opts) {
      const o = Object.assign({ enabled: false, axis: 'y', ratio: 0.55, flip: false }, opts || {});
      this.sectionPlaneState = o;
      if (!this.renderer) return;
      if (!this._sectionHelperGroup) {
        this._sectionHelperGroup = new THREE.Group();
        this.scene.add(this._sectionHelperGroup);
      }
      while (this._sectionHelperGroup.children.length) {
        const ch = this._sectionHelperGroup.children.pop();
        if (ch.geometry) ch.geometry.dispose();
        if (ch.material) ch.material.dispose();
      }
      if (!o.enabled) {
        this.renderer.localClippingEnabled = false;
        this.renderer.clippingPlanes = [];
        this._needsRender = true;
        return;
      }
      const box = new THREE.Box3().setFromObject(this.rootGroup);
      if (box.isEmpty()) {
        box.min.set(-2, 0, -2);
        box.max.set(4, 2.8, 4);
      }
      const span = new THREE.Vector3();
      box.getSize(span);
      const center = new THREE.Vector3();
      box.getCenter(center);
      const sgn = o.flip ? 1 : -1;
      let normal, posVal, helperMesh;
      const mat = new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.11, side: THREE.DoubleSide, depthWrite: false });
      const edgeMat = new THREE.LineBasicMaterial({ color: 0x0284c7 });

      if (o.axis === 'x') {
        posVal = box.min.x + span.x * o.ratio;
        normal = new THREE.Vector3(sgn, 0, 0);
        const g = new THREE.PlaneGeometry(Math.max(2, span.z + 0.8), Math.max(2, span.y + 0.5));
        helperMesh = new THREE.Mesh(g, mat);
        helperMesh.rotation.y = Math.PI / 2;
        helperMesh.position.set(posVal, center.y, center.z);
        helperMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), edgeMat));
      } else if (o.axis === 'z') {
        posVal = box.min.z + span.z * o.ratio;
        normal = new THREE.Vector3(0, 0, sgn);
        const g = new THREE.PlaneGeometry(Math.max(2, span.x + 0.8), Math.max(2, span.y + 0.5));
        helperMesh = new THREE.Mesh(g, mat);
        helperMesh.position.set(center.x, center.y, posVal);
        helperMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), edgeMat));
      } else {
        posVal = box.min.y + Math.max(1.2, span.y) * o.ratio;
        normal = new THREE.Vector3(0, sgn, 0);
        const g = new THREE.PlaneGeometry(Math.max(2, span.x + 0.8), Math.max(2, span.z + 0.8));
        helperMesh = new THREE.Mesh(g, mat);
        helperMesh.rotation.x = -Math.PI / 2;
        helperMesh.position.set(center.x, posVal, center.z);
        helperMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g), edgeMat));
      }
      this._sectionHelperGroup.add(helperMesh);
      const plane = new THREE.Plane(normal, -sgn * posVal);
      this.renderer.localClippingEnabled = true;
      this.renderer.clippingPlanes = [plane];
      this._needsRender = true;
    }

    setSolarTime(opts) {
      if (!this.sunLight || !global.BudekaProSuite?.computeSolarDirection) return null;
      const o = Object.assign({ hour: 13.5, month: 6, northDeg: 0 }, this.solarState || {}, opts || {});
      this.solarState = o;
      const sol = global.BudekaProSuite.computeSolarDirection(o.hour, o.month, o.northDeg);
      this.sunLight.position.set(sol.x, sol.y, sol.z);
      this.sunLight.intensity = sol.intensity;
      this.sunLight.color.setHex(sol.colorHex);
      this._needsRender = true;
      return sol;
    }

    setProjectionMode(mode) {
      const wantOrtho = mode === 'orthographic';
      const nextCam = wantOrtho ? this.orthoCamera : this.perspCamera;
      if (!nextCam || this.camera === nextCam) return;
      nextCam.position.copy(this.camera.position);
      nextCam.quaternion.copy(this.camera.quaternion);
      if (wantOrtho) {
        const dist = Math.max(1.2, this.camera.position.distanceTo(this.controls.target));
        nextCam.zoom = Math.max(0.35, Math.min(5, 4.2 / dist));
      }
      nextCam.updateProjectionMatrix();
      this.camera = nextCam;
      if (this.controls) {
        this.controls.object = nextCam;
        this.controls.update();
      }
      if (this.transformControls) {
        this.transformControls.camera = nextCam;
      }
      if (this.composer && this.composer.passes && this.composer.passes[0]) {
        this.composer.passes[0].camera = nextCam;
      }
      this.store.ui.cameraProjection = wantOrtho ? 'orthographic' : 'perspective';
      this._needsRender = true;
    }

    animateModuleDoorToggle(modId) {
      const mod = (this.store.project.modules || []).find((m) => m.id === modId);
      if (!mod) return;
      const from = mod.openAngle || 0;
      const to = from > 10 ? 0 : 68;
      this._doorTweens.set(modId, { from, to, start: performance.now(), duration: 280 });
      this._needsRender = true;
    }

    _pickModuleIdAt(e) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.camera.updateMatrixWorld();
      this.raycaster.setFromCamera(ndc, this.camera);
      const hits = this.raycaster.intersectObjects(Array.from(this.moduleMeshes.values()), true);
      if (!hits.length) return null;
      let obj = hits[0].object;
      while (obj && !obj.userData.moduleId) obj = obj.parent;
      return (obj && obj.userData.moduleId) || null;
    }

    _handlePick(e) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const ndc = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.camera.updateMatrixWorld();
      this.raycaster.setFromCamera(ndc, this.camera);
      if (this.store.ui.activeTool === 'measure') {
        this._measureAt(e, rect);
        return;
      }
      const targets = Array.from(this.moduleMeshes.values());
      const hits = this.raycaster.intersectObjects(targets, true);
      if (hits.length > 0) {
        let obj = hits[0].object;
        while (obj && !obj.userData.moduleId) {
          obj = obj.parent;
        }
        if (obj && obj.userData.moduleId) {
          if (this.store.ui.activeTool === 'pushpull' && global.BudekaProSuite) {
            const mod = (this.store.project.modules || []).find((m) => m.id === obj.userData.moduleId);
            if (mod) {
              const vcbEl = document.getElementById('sketchup-vcb-input');
              const parsed = vcbEl && vcbEl.value.trim() ? global.BudekaProSuite.parseVCB(vcbEl.value, this.store.ui.displayUnit) : null;
              const nextH = (parsed && parsed.kind === 'single') ? parsed.mm : mod.h + 120;
              const res = global.BudekaProSuite.applyPushPull(this.store, { type: 'module', entity: mod }, nextH);
              global.BUDEKAAppInstance?.toast(res.message);
            }
            return;
          }
          if (typeof this.onModulePicked === 'function' && this.onModulePicked(obj.userData.moduleId)) {
            return;
          }
          this.store.select('module', obj.userData.moduleId);
          return;
        }
      }
      this.store.select(null, null);
    }

    _initMeasurement() {
      this.measureGeometry = new THREE.BufferGeometry();
      this.measureGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const style = { color: 0x1d4ed8, depthTest: false, depthWrite: false, toneMapped: false };
      const line = new THREE.Line(this.measureGeometry, new THREE.LineBasicMaterial(style));
      const points = new THREE.Points(this.measureGeometry, new THREE.PointsMaterial({ ...style, size: 8, sizeAttenuation: false }));
      for (const object of [line, points]) {
        object.frustumCulled = false;
        object.renderOrder = 1000;
      }
      this.measureGroup = new THREE.Group();
      this.measureGroup.add(line, points);
      this.measureGroup.visible = false;
      this.scene.add(this.measureGroup);
      this.measureReadout = document.createElement('output');
      this.measureReadout.className = 'studio-measure-3d';
      this.measureReadout.setAttribute('aria-live', 'polite');
      this.measureReadout.hidden = true;
      this.container.append(this.measureReadout);
    }

    resetMeasurement() {
      this.measurePoints.length = 0;
      this.measureGroup.visible = false;
      this.measureReadout.textContent = '3D ölçüm · İlk noktayı seçin';
      this._needsRender = true;
    }

    setMeasureMode(active) {
      if (!active || this.measureReadout.hidden) this.resetMeasurement();
      this.measureReadout.hidden = !active;
      this.renderer.domElement.classList.toggle('studio-measure-cursor', active);
      this.updateSelectionHighlight();
    }

    _measureAt(e, rect) {
      this._updateWallCutaways();
      this.scene.updateMatrixWorld(true);
      const meshes = [];
      this.rootGroup.traverseVisible((object) => {
        if (object.isMesh) meshes.push(object);
      });
      const hit = this.raycaster.intersectObjects(meshes, false).find(({ object, face }) => {
        const material = Array.isArray(object.material) ? object.material[face?.materialIndex] : object.material;
        return material?.visible !== false;
      });
      if (!hit) {
        this.measureReadout.textContent = 'Ölçüm için görünür bir yüzeye tıklayın';
        return;
      }
      let point = hit.point;
      if (this.store.ui.snapEnabled && hit.face) {
        let nearest = 12;
        const position = hit.object.geometry.getAttribute('position');
        for (const index of [hit.face.a, hit.face.b, hit.face.c]) {
          const vertex = new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(hit.object.matrixWorld);
          const projected = vertex.clone().project(this.camera);
          const x = rect.left + (projected.x + 1) * rect.width / 2;
          const y = rect.top + (1 - projected.y) * rect.height / 2;
          const distance = Math.hypot(e.clientX - x, e.clientY - y);
          if (projected.z >= -1 && projected.z <= 1 && distance < nearest) {
            point = vertex;
            nearest = distance;
          }
        }
      }
      if (this.measurePoints.length === 2) this.resetMeasurement();
      this.measurePoints.push(point);
      const positions = this.measureGeometry.getAttribute('position');
      this.measurePoints.forEach((p, i) => positions.setXYZ(i, p.x, p.y, p.z));
      positions.needsUpdate = true;
      this.measureGeometry.setDrawRange(0, this.measurePoints.length);
      this.measureGroup.visible = true;
      this._needsRender = true;
      if (this.measurePoints.length === 1) {
        this.measureReadout.textContent = '3D ölçüm · İkinci noktayı seçin';
        return;
      }
      const mm = this.measurePoints[0].distanceTo(this.measurePoints[1]) / S;
      const format = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
      this.measureReadout.textContent = `${format.format(mm)} mm (${format.format(mm / 10)} cm)`;
    }

    frameSelectedModule() {
      const object = this.moduleMeshes.get(this.store.ui.selectedId);
      if (!object) return false;
      const box = new THREE.Box3().setFromObject(object);
      if (box.isEmpty()) return false;
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      const halfY = THREE.MathUtils.degToRad(this.camera.fov / 2);
      const halfX = Math.atan(Math.tan(halfY) * this.camera.aspect);
      const distance = 1.15 * sphere.radius / Math.sin(Math.min(halfX, halfY));
      const direction = this.camera.position.clone().sub(this.controls.target).normalize();
      this.controls.target.copy(sphere.center);
      this.camera.position.copy(sphere.center).addScaledVector(direction, Math.max(this.controls.minDistance, distance));
      this.controls.update();
      return true;
    }

    setCameraPreset(preset) {
      const proj = this.store.project;
      let cx = 1.8, cz = 1.4, span=4;
      if (proj.walls && proj.walls.length) {
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (const w of proj.walls) {
          minX = Math.min(minX, w.x1, w.x2);
          maxX = Math.max(maxX, w.x1, w.x2);
          minY = Math.min(minY, w.y1, w.y2);
          maxY = Math.max(maxY, w.y1, w.y2);
        }
        cx = ((minX + maxX) / 2) * S;
        cz = ((minY + maxY) / 2) * S;
        span=Math.max(4,(maxX-minX)*S,(maxY-minY)*S);
      }
      let tx = cx, ty = 0.95, tz = cz;
      let px = cx, py = 1.45, pz = cz + 4.2;
      const dist = Math.max(4.2, span * 1.25);
      if (preset === 'eye') {
        px = cx - 0.5; py = 1.65; pz = cz + 2.5;
      } else if (preset === 'front') {
        px = cx; py = 1.35; pz = cz + dist;
      } else if (preset === 'back') {
        px = cx; py = 1.35; pz = cz - dist;
      } else if (preset === 'left') {
        px = cx - dist; py = 1.35; pz = cz;
      } else if (preset === 'right') {
        px = cx + dist; py = 1.35; pz = cz;
      } else if (preset === 'top') {
        px = cx; py = Math.max(6.2, span * 1.65); pz = cz + 0.05;
      } else if (preset === 'bottom') {
        px = cx; py = -Math.max(4.5, span * 1.2); pz = cz + 0.05;
      } else {
        // İzometrik ADeko / SketchUp açısı
        tx = cx + 0.25; ty = 0.95; tz = cz - 0.35;
        const factor = Math.max(1, span / 4);
        px = cx - 1.35 * factor; py = 0.95 + 1.6 * factor; pz = cz + 2.95 * factor;
      }
      this.controls.target.set(tx, ty, tz);
      this.camera.position.set(px, py, pz);
      if (this.camera.isOrthographicCamera) {
        this.camera.zoom = Math.max(0.45, Math.min(4.0, 4.4 / Math.max(2.5, span)));
        this.camera.updateProjectionMatrix();
      }
      this.controls.update();
      this._needsRender = true;
    }

    animateToPreset(preset, durationMs = 340) {
      const startPos = this.camera.position.clone();
      const startTarget = this.controls.target.clone();
      this.setCameraPreset(preset);
      const endPos = this.camera.position.clone();
      const endTarget = this.controls.target.clone();
      if (durationMs <= 0) return;
      this.camera.position.copy(startPos);
      this.controls.target.copy(startTarget);
      this._camAnim = { startPos, endPos, startTarget, endTarget, start: performance.now(), duration: durationMs };
      this._needsRender = true;
    }

    captureSnapshotPNG(scaleMult, targetWidth, targetHeight) {
      this._updateWallCutaways();
      const renderer=this.renderer, camera=this.camera, composer=this.composer;
      const previousSize=renderer.getSize(new THREE.Vector2()),previousPR=renderer.getPixelRatio(),previousAspect=camera.aspect;
      const measureVisible = this.measureGroup.visible;
      const mult=Math.max(1,Math.min(3,Number(scaleMult)||1.5));
      const width=targetWidth||Math.round(previousSize.x*mult),height=targetHeight||Math.round(previousSize.y*mult);
      if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width*height>10000000)throw new RangeError('Geçersiz görüntü boyutu');
      try{
        this.measureGroup.visible = false;
        renderer.setPixelRatio(1);renderer.setSize(width,height,false);
        camera.aspect=width/height;camera.updateProjectionMatrix();
        if(composer){composer.setPixelRatio(1);composer.setSize(width,height);}
        if(composer&&this.store.ui.renderMode==='render')composer.render();else renderer.render(this.scene,camera);
        return renderer.domElement.toDataURL('image/png');
      }finally{
        this.measureGroup.visible = measureVisible;
        renderer.setPixelRatio(previousPR);renderer.setSize(previousSize.x,previousSize.y,false);
        if(composer){composer.setPixelRatio(previousPR);composer.setSize(previousSize.x,previousSize.y);}
        camera.aspect=previousAspect;camera.updateProjectionMatrix();
        this._needsRender = true;
      }
    }

    exportOBJ() {
      if (!window.ThreeExporters || typeof window.ThreeExporters.OBJExporter !== 'function') {
        throw new Error('OBJExporter yüklenemedi');
      }
      const exporter = new window.ThreeExporters.OBJExporter();
      return exporter.parse(this.rootGroup);
    }

    exportSTL() {
      if (!window.ThreeExporters || typeof window.ThreeExporters.STLExporter !== 'function') {
        throw new Error('STLExporter yüklenemedi');
      }
      const exporter = new window.ThreeExporters.STLExporter();
      return exporter.parse(this.rootGroup, { binary: false });
    }

    exportGLB() {
      return new Promise((resolve, reject) => {
        if (!window.ThreeExporters || typeof window.ThreeExporters.GLTFExporter !== 'function') {
          reject(new Error('GLTFExporter yüklenemedi'));
          return;
        }
        const exporter = new window.ThreeExporters.GLTFExporter();
        exporter.parse(
          this.rootGroup,
          (res) => resolve(res),
          (err) => reject(err),
          { binary: true }
        );
      });
    }

    requestRebuild() {
      if (!this.container.clientWidth || !this.container.clientHeight) {
        this._dirtyWhileHidden = true;
        return;
      }
      this._dirtyWhileHidden = false;
      if (this._rebuildPending) return;
      this._rebuildPending = true;
      requestAnimationFrame(() => {
        this._rebuildPending = false;
        this.rebuildScene();
        this._needsRender = true;
        this._scheduleFrame();
      });
    }

    _disposeGroup(group) {
      group.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            if(obj.material.userData?.wallFinishTexture)obj.material.map?.dispose();
            obj.material.dispose();
          }
        }
      });
      while (group.children.length) group.remove(group.children[0]);
    }

    rebuildScene() {
      this._disposeGroup(this.rootGroup);
      this.moduleMeshes.clear();
      this.wallEntries = [];
      this.selectionBox = null;

      const proj = this.store.project;
      const ui = this.store.ui;
      const style = proj.globalStyle || {};
      const colorSignature=JSON.stringify([style.customColors,(proj.modules||[]).filter(m=>m.customColors).map(m=>[m.id,m.customColors])]);if(this._colorSignature!==colorSignature){for(const [key,tex] of this.texFactory.cache){if(/^(wood_|ct_|bs_|fl_)/.test(key)){tex.dispose();this.texFactory.cache.delete(key);}}this._colorSignature=colorSignature;}
      const isWire = ui.renderMode === 'wireframe';
      const isRender = ui.renderMode === 'render';
      const hideDoors = ui.renderMode === 'inside';
      const rPreset = global.ADekoMaterials.byId(global.ADekoMaterials.RENDER_PRESETS, style.renderPresetId);

      // Render modu & ışık atmosferi
      this.scene.background = new THREE.Color(isRender ? rPreset.bg : '#E9EEF4');
      this.sunLight.color.setHex(rPreset.sunHex);
      if (isRender) {
        this.renderer.toneMappingExposure = rPreset.exp * 1.1;
        this.sunLight.intensity = rPreset.sunInt * 1.15;
        this.hemiLight.intensity = rPreset.hemiInt;
      } else {
        this.renderer.toneMappingExposure = 1.05;
        this.sunLight.intensity = 1.3;
        this.hemiLight.intensity = 0.72;
      }

      const mats = this._createSceneMaterials(style, isWire);
      const layerVis = (id) => this.store.isLayerVisible(id);

      // 1. Zemin (Kapalı Oda Poligonları + Genel Döşeme)
      this._buildFloor(proj, mats.floorMat);

      // 2. Duvarlar + Kapı/Pencere Boşlukları (Eğimli & Kavisli Desteği)
      if (layerVis('walls')) {
        this._buildWalls(proj, mats.wallMat, isWire);
        this._buildColumns(proj, mats.wallMat, isWire);
      }
      if (layerVis('mep')) {
        this._buildMepPoints(proj, mats.inoxMat, isWire);
      }

      // 3b. Mimari 3D Katılar & Asma Tavanlar
      this._buildSolids(proj, mats, isWire, isRender);

      // 3c. İç Mekan Spot & LED Aydınlatmalar
      if (layerVis('lights') && !isWire) {
        this._buildCustomLights(proj, isRender);
      }

      // 4. Modüller
      if (layerVis('modules')) {
        for (const mod of proj.modules || []) {
          const grp = this._buildModule3D(mod, style, mats, isWire, hideDoors);
          grp.userData.moduleId = mod.id;
          this.moduleMeshes.set(mod.id, grp);
          this.rootGroup.add(grp);
        }
      }

      // 5. Otomatik Tamamlayıcılar (Tezgah, Baza, Taç, Tezgah Arası, LED)
      if (style.autoCountertop !== false) {
        this._buildCountertops(this.store.assemblies.countertops, mats.counterMat, isWire, style);
      }
      if (style.autoPlinth !== false) {
        this._buildSimpleRuns(this.store.assemblies.plinths, mats.plinthMat, isWire);
      }
      if (style.autoCrown !== false) {
        this._buildSimpleRuns(this.store.assemblies.crowns, mats.doorMat, isWire);
      }
      if (this.store.assemblies.endPanels?.length) {
        this._buildSimpleRuns(this.store.assemblies.endPanels, mats.doorMat, isWire);
      }
      if (style.autoBacksplash !== false) {
        this._buildSimpleRuns(this.store.assemblies.backsplashes, mats.backsplashMat, isWire);
      }
      if (style.underCabinetLed !== false && !isWire) {
        this._buildUnderCabinetLeds(proj);
      }

      // 5b. ADeko 17 3D Zemin Modül Kodu Etiketleri (BZD, EV80, FR60...)
      if (ui.show3DModuleCodes && !isRender && layerVis('modules')) {
        this._build3DModuleCodeLabels(proj);
      }

      // 5c. SketchUp 180 cm İnsan Ölçeği Rehber Figürü
      if (ui.showHumanScale && !isRender) {
        this._buildHumanScaleFigure(proj);
      }

      // 6. Seçili Modül Vurgusu
      this.updateSelectionHighlight();
    }

    _build3DModuleCodeLabels(proj) {
      for (const m of proj.modules || []) {
        if (m.isDecor || (m.z || 0) >= 1000) continue;
        const text = `${m.code || 'MOD'}`;
        const key = 'lbl3d_' + text;
        let tex = this.texFactory.cache.get(key);
        if (!tex) {
          const c = document.createElement('canvas');
          c.width = 160; c.height = 56;
          const ctx = c.getContext('2d');
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          ctx.strokeStyle = '#1f6b5c';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.roundRect(4, 4, 152, 48, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.font = '700 22px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, 80, 29);
          tex = new THREE.CanvasTexture(c);
          tex.colorSpace = THREE.SRGBColorSpace;
          this.texFactory.cache.set(key, tex);
        }
        const rad = -(m.rotDeg || 0) * Math.PI / 180;
        const frontDist = (m.d + 135) * S;
        const lx = m.x * S + Math.sin(-rad) * frontDist;
        const lz = m.y * S + Math.cos(-rad) * frontDist;
        const plane = new THREE.Mesh(
          new THREE.PlaneGeometry(0.32, 0.11),
          new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
        );
        plane.rotation.x = -Math.PI / 2;
        plane.rotation.z = rad;
        plane.position.set(lx, 0.008, lz);
        this.rootGroup.add(plane);
      }
    }

    _buildHumanScaleFigure(proj) {
      // SketchUp 180 cm (1.80m) mimari ölçek insan silüeti (oda girişine/köşesine yakın)
      let hx = 1.6, hz = 2.1;
      if (this.store.rooms && this.store.rooms[0] && this.store.rooms[0].centroid) {
        hx = this.store.rooms[0].centroid.x * S;
        hz = (this.store.rooms[0].centroid.y + 350) * S;
      } else if (proj.walls && proj.walls.length) {
        hx = ((proj.walls[0].x1 + proj.walls[0].x2) / 2) * S;
        hz = ((proj.walls[0].y1 + proj.walls[0].y2) / 2 + 1200) * S;
      }
      const fig = new THREE.Group();
      fig.position.set(hx, 0, hz);
      const coatMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.6 });
      const legMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.55 });
      // Bacaklar (0..0.88m)
      const legGeo = new THREE.CylinderGeometry(0.055, 0.048, 0.88, 12);
      const legL = new THREE.Mesh(legGeo, legMat); legL.position.set(-0.085, 0.44, 0);
      const legR = new THREE.Mesh(legGeo, legMat); legR.position.set(0.085, 0.44, 0);
      // Gövde (0.88..1.48m)
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.60, 14), coatMat);
      torso.position.set(0, 1.18, 0);
      // Baş (1.54..1.80m -> tam 180 cm tepe noktası!)
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), skinMat);
      head.position.set(0, 1.68, 0);
      // 180 cm taban halkası
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.22, 0.26, 24),
        new THREE.MeshBasicMaterial({ color: 0x2563eb, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.004;
      fig.add(legL, legR, torso, head, ring);
      this.rootGroup.add(fig);
    }

    updateSelectionHighlight() {
      this._needsRender = true;
      this._scheduleFrame();
      if (this.selectionBox) {
        this.rootGroup.remove(this.selectionBox);
        this.selectionBox.dispose();
        this.selectionBox = null;
      }
      if (this.transformControls) {
        this.transformControls.detach();
      }
      if (this.store.ui.activeTool === 'measure') return;
      if (this.store.ui.selectedType === 'module' && this.store.ui.selectedId) {
        const grp = this.moduleMeshes.get(this.store.ui.selectedId);
        if (grp) {
          this.selectionBox = new THREE.BoxHelper(grp, 0x2563eb);
          this.rootGroup.add(this.selectionBox);
          if (this.transformControls) {
            this.transformControls.attach(grp);
          }
        }
      }
    }

    _createSceneMaterials(style, isWire) {
      const M = global.ADekoMaterials;
      const C=global.BudekaColors,custom=C?.colors(style.customColors)||{},recolor=(cfg,k)=>C?C.recolor(cfg,custom[k]):cfg;
      const bodyCfg = recolor(M.byId(M.BODY_MATERIALS, style.bodyMaterialId),'body');
      const doorStyleCfg = M.byId(M.DOOR_STYLES, style.doorStyleId);
      const doorColorCfg = recolor(M.byId(M.DOOR_COLORS, style.doorColorId),'door');
      const handleCfg = recolor(M.byId(M.HANDLE_STYLES, style.handleStyleId),'handle');
      const counterCfg = recolor(M.byId(M.COUNTERTOP_MATERIALS, style.countertopMaterialId),'counter');
      const bsCfg = recolor(M.byId(M.BACKSPLASH_MATERIALS, style.backsplashMaterialId),'backsplash');
      const floorCfg = recolor(M.byId(M.FLOOR_MATERIALS, style.floorMaterialId),'floor');

      const bodyTex = bodyCfg.grain ? this.texFactory.getWood(bodyCfg.color, bodyCfg.grainDark, false) : null;
      const doorTex = doorColorCfg.grain ? this.texFactory.getWood(doorColorCfg.color, doorColorCfg.grainDark, false) : null;

      return {
        bodyCfg, doorStyleCfg, doorColorCfg, handleCfg, counterCfg,
        bodyMat: new THREE.MeshStandardMaterial({
          color: bodyTex ? 0xffffff : bodyCfg.color,
          map: bodyTex,
          bumpMap: bodyTex ? this.texFactory.getPBRBump('wood') : null,
          bumpScale: bodyTex ? 0.004 : 0,
          roughness: 0.55,
          metalness: 0.03,
          wireframe: isWire
        }),
        doorMat: new THREE.MeshStandardMaterial({
          color: doorTex ? 0xffffff : doorColorCfg.color,
          map: doorTex,
          bumpMap: doorTex ? this.texFactory.getPBRBump('wood') : null,
          bumpScale: doorTex ? 0.005 : 0,
          roughness: doorColorCfg.roughness || doorStyleCfg.roughness || 0.4,
          metalness: doorColorCfg.metalness || 0.03,
          wireframe: isWire
        }),
        glassMat: new THREE.MeshPhysicalMaterial({
          color: 0x334155,
          transparent: true,
          opacity: 0.42,
          roughness: 0.1,
          metalness: 0.1,
          wireframe: isWire
        }),
        mirrorMat: new THREE.MeshStandardMaterial({
          color: 0xdbeafe,
          roughness: 0.06,
          metalness: 0.92,
          wireframe: isWire
        }),
        handleMat: new THREE.MeshStandardMaterial({
          color: handleCfg.color,
          metalness: handleCfg.metalness,
          roughness: handleCfg.roughness,
          wireframe: isWire
        }),
        inoxMat: new THREE.MeshStandardMaterial({
          color: 0xd1d5db,
          metalness: 0.85,
          roughness: 0.25,
          wireframe: isWire
        }),
        darkGlassMat: new THREE.MeshStandardMaterial({
          color: 0x111827,
          metalness: 0.35,
          roughness: 0.14,
          wireframe: isWire
        }),
        counterMat: new THREE.MeshStandardMaterial({
          map: this.texFactory.getCountertop(counterCfg),
          bumpMap: this.texFactory.getPBRBump(counterCfg.pattern === 'wood' ? 'wood' : 'stone'),
          bumpScale: 0.0025,
          roughness: counterCfg.roughness,
          metalness: 0.04,
          wireframe: isWire
        }),
        backsplashMat: new THREE.MeshStandardMaterial({
          map: this.texFactory.getBacksplash(bsCfg),
          bumpMap: this.texFactory.getPBRBump(bsCfg.pattern === 'subway' ? 'subway' : 'stone'),
          bumpScale: 0.004,
          roughness: 0.28,
          metalness: 0.04,
          wireframe: isWire
        }),
        plinthMat: new THREE.MeshStandardMaterial({
          color: bodyCfg.id === 'mdf_white' ? '#334155' : bodyCfg.color,
          roughness: 0.5,
          metalness: 0.15,
          wireframe: isWire
        }),
        wallMat: new THREE.MeshStandardMaterial({
          color: custom.wall || style.wallColor || '#F3F4F6',
          bumpMap: this.texFactory.getPBRBump('stone'),
          bumpScale: 0.0012,
          roughness: 0.88,
          metalness: 0.0,
          wireframe: isWire
        }),
        floorMat: new THREE.MeshStandardMaterial({
          map: this.texFactory.getFloor(floorCfg),
          bumpMap: this.texFactory.getPBRBump(floorCfg.pattern === 'parquet' ? 'wood' : 'tile'),
          bumpScale: 0.0035,
          roughness: 0.58,
          metalness: 0.02,
          side: THREE.DoubleSide,
          wireframe: isWire
        })
      };
    }

    _buildFloor(proj, floorMat) {
      const rooms = this.store.rooms || [];
      if (rooms.length) {
        for (const room of rooms) {
          if (!room.polygon || room.polygon.length < 3) continue;
          const shape = new THREE.Shape();
          shape.moveTo(room.polygon[0].x * S, -room.polygon[0].y * S);
          for (let i = 1; i < room.polygon.length; i++) {
            shape.lineTo(room.polygon[i].x * S, -room.polygon[i].y * S);
          }
          shape.closePath();
          const geo = new THREE.ShapeGeometry(shape);
          geo.rotateX(-Math.PI / 2);
          let mat=floorMat;
          const cfg=proj.roomMeta?.[room.id]?.tile;
          if(cfg&&room.netPolygon&&global.BudekaTiles){
            try{
              global.BudekaTiles.validate(cfg);
              const key='roomtile_'+JSON.stringify(cfg);
              let tex=this.texFactory.cache.get(key);
              if(!tex){
                const c=document.createElement('canvas');c.width=512;c.height=cfg.pattern==='stagger'?1024:512;const ctx=c.getContext('2d');ctx.fillStyle=cfg.groutColor;ctx.fillRect(0,0,c.width,c.height);
                const tw=512*cfg.w/(cfg.w+cfg.grout),th=512*cfg.h/(cfg.h+cfg.grout);ctx.fillStyle=cfg.color;
                ctx.fillRect(0,0,tw,th);
                if(cfg.pattern==='stagger'){ctx.fillRect(-256,512,tw,th);ctx.fillRect(256,512,tw,th);}
                tex=new THREE.CanvasTexture(c);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.colorSpace=THREE.SRGBColorSpace;
                if(this.texFactory.cache.size<100)this.texFactory.cache.set(key,tex);
              }
              const x0=Math.min(...room.netPolygon.map(p=>p.x))*S,y0=Math.min(...room.netPolygon.map(p=>p.y))*S;
              const uv=geo.attributes.uv,pos=geo.attributes.position;for(let i=0;i<pos.count;i++)uv.setXY(i,(pos.getX(i)-x0)/(S*(cfg.w+cfg.grout)),(pos.getZ(i)-y0)/(S*(cfg.h+cfg.grout)*(cfg.pattern==='stagger'?2:1)));uv.needsUpdate=true;
              mat=new THREE.MeshStandardMaterial({map:tex,roughness:0.65,side:THREE.DoubleSide,wireframe:floorMat.wireframe});
            }catch(e){console.warn('Mahal seramiği:',e.message);}
          }
          if(!cfg&&!floorMat.wireframe&&room.boundaryKey){const m=global.BudekaPBR?.material(proj,'floor:'+room.boundaryKey,this);if(m){global.BudekaPBR.planar(geo,m,'floor');mat=m.mat;const tint=global.BudekaColors?.safe(proj.globalStyle?.customColors?.floor);if(tint)mat.color.set(tint);}}
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.y = 0.001;
          mesh.receiveShadow = true;
          mesh.userData.roomId = room.id;
          this.rootGroup.add(mesh);
        }
      }

      let minX = -500, maxX = 4500, minY = -500, maxY = 4000;
      if (proj.walls && proj.walls.length) {
        minX = Infinity; maxX = -Infinity; minY = Infinity; maxY = -Infinity;
        for (const w of proj.walls) {
          minX = Math.min(minX, w.x1, w.x2);
          maxX = Math.max(maxX, w.x1, w.x2);
          minY = Math.min(minY, w.y1, w.y2);
          maxY = Math.max(maxY, w.y1, w.y2);
        }
        minX -= 400; minY -= 400; maxX += 400; maxY += 400;
      }
      const wM = (maxX - minX) * S;
      const dM = (maxY - minY) * S;
      const geo = new THREE.PlaneGeometry(wM, dM);
      const baseFloorMat = rooms.length
        ? new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.9 })
        : floorMat;
      const mesh = new THREE.Mesh(geo, baseFloorMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.set(((minX + maxX) / 2) * S, 0, ((minY + maxY) / 2) * S);
      mesh.receiveShadow = true;
      this.rootGroup.add(mesh);
    }

    _buildSolids(proj, mats, isWire, isRender) {
      const layerVis = (id) => this.store.isLayerVisible(id);
      for (const sol of proj.solids || []) {
        if (!layerVis(sol.layer || 'solids')) continue;
        if (!sol.polygon || sol.polygon.length < 3) continue;
        const shape = new THREE.Shape();
        shape.moveTo(sol.polygon[0].x * S, -sol.polygon[0].y * S);
        for (let i = 1; i < sol.polygon.length; i++) {
          shape.lineTo(sol.polygon[i].x * S, -sol.polygon[i].y * S);
        }
        shape.closePath();

        for (const hole of sol.cutouts || []) {
          if (!hole || hole.length < 3) continue;
          const hPath = new THREE.Path();
          hPath.moveTo(hole[0].x * S, -hole[0].y * S);
          for (let i = 1; i < hole.length; i++) {
            hPath.lineTo(hole[i].x * S, -hole[i].y * S);
          }
          hPath.closePath();
          shape.holes.push(hPath);
        }

        const hM = Math.max(0.01, (sol.heightMm || 200) * S);
        const bevM = Math.max(0, (sol.bevelMm || 0) * S);
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth: hM,
          bevelEnabled: bevM > 0,
          bevelThickness: bevM,
          bevelSize: bevM,
          bevelSegments: bevM > 0 ? 2 : 0
        });
        geo.rotateX(-Math.PI / 2);
        if (typeof geo.computeBoundsTree === 'function') geo.computeBoundsTree();

        let mat;
        if (sol.kind === 'drop_ceiling' || sol.layer === 'ceiling') {
          mat = new THREE.MeshStandardMaterial({
            color: sol.color || '#F8FAFC',
            roughness: 0.72,
            metalness: 0.02,
            wireframe: isWire
          });
        } else if (sol.materialId === 'calacatta') {
          mat = mats.counterMat;
        } else if (sol.materialId === 'mdf_oak') {
          mat = mats.bodyMat;
        } else {
          mat = new THREE.MeshStandardMaterial({
            color: sol.color || '#CBD5E1',
            roughness: 0.48,
            metalness: 0.05,
            wireframe: isWire
          });
        }

        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = (sol.zMm || 0) * S;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.userData.solidId = sol.id;
        this.rootGroup.add(mesh);

        // Gizli ışık bandı (Asma tavan cove LED)
        if (sol.hasCoveLed && sol.cutouts && sol.cutouts[0] && !isWire) {
          const inner = sol.cutouts[0];
          const ledMat = new THREE.MeshBasicMaterial({ color: sol.ledColor || '#FFE8B8' });
          for (let i = 0; i < inner.length; i++) {
            const a = inner[i];
            const b = inner[(i + 1) % inner.length];
            const dx = (b.x - a.x) * S;
            const dz = (b.y - a.y) * S;
            const len = Math.hypot(dx, dz);
            if (len < 0.05) continue;
            const strip = new THREE.Mesh(new THREE.BoxGeometry(len, 0.012, 0.018), ledMat);
            strip.position.set(((a.x + b.x) / 2) * S, (sol.zMm || 2500) * S + 0.015, ((a.y + b.y) / 2) * S);
            strip.rotation.y = -Math.atan2(dz, dx);
            this.rootGroup.add(strip);
          }
          if (isRender) {
            const pm = global.ADekoGeometry.polygonMetrics(sol.polygon);
            const ptLight = new THREE.PointLight(sol.ledColor || '#FFE8B8', 0.9, 6);
            ptLight.position.set(pm.centroid.x * S, ((sol.zMm || 2500) - 80) * S, pm.centroid.y * S);
            this.rootGroup.add(ptLight);
          }
        }
      }
    }

    _buildCustomLights(proj, isRender) {
      for (const l of proj.lights || []) {
        const lx = l.x * S;
        const ly = (l.zMm || 2620) * S;
        const lz = l.y * S;
        const fixture = new THREE.Mesh(
          new THREE.CylinderGeometry(0.055, 0.065, 0.025, 16),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 })
        );
        fixture.position.set(lx, ly, lz);
        this.rootGroup.add(fixture);

        const bulb = new THREE.Mesh(
          new THREE.CylinderGeometry(0.042, 0.042, 0.008, 16),
          new THREE.MeshBasicMaterial({ color: l.color || '#FFF3D6' })
        );
        bulb.position.set(lx, ly - 0.012, lz);
        this.rootGroup.add(bulb);

        const spot = new THREE.SpotLight(
          l.color || '#FFF3D6',
          (l.intensity || 2.2) * (isRender ? 2.4 : 1.1),
          l.distanceM || 6,
          ((l.angleDeg || 48) * Math.PI) / 180,
          0.45,
          1.2
        );
        spot.position.set(lx, ly - 0.02, lz);
        spot.target.position.set(lx, 0, lz);
        spot.castShadow = !!isRender;
        this.rootGroup.add(spot);
        this.rootGroup.add(spot.target);
      }
    }

    _buildWalls(proj, wallMat, isWire) {
      const finishes=global.BudekaWallFinish?global.BudekaWallFinish.faces(proj):[];
      for (const baseWall of proj.walls || []) {
        const customColor=global.BudekaColors?.safe(baseWall.customColor),faceBaseMat=customColor?wallMat.clone():wallMat;if(customColor)faceBaseMat.color.set(customColor);
        const segs = global.ADekoGeometry.getWallSegments(baseWall);
        const isCurved = segs.length > 1;
        for (const wall of segs) {
          const wm = global.ADekoGeometry.wallMetrics(wall);
          const lenM = wm.len * S;
          const hStartM = (wall.heightStartMm != null ? wall.heightStartMm : (wall.height || 2700)) * S;
          const hEndM = (wall.heightEndMm != null ? wall.heightEndMm : (wall.height || 2700)) * S;
          const tM = (wall.thickness || 150) * S;

          const shape = new THREE.Shape();
          shape.moveTo(0, 0);
          shape.lineTo(lenM, 0);
          shape.lineTo(lenM, hEndM);
          shape.lineTo(0, hStartM);
          shape.closePath();

          const ops = isCurved ? [] : (proj.openings || []).filter((o) => o.wallId === baseWall.id);
          for (const op of ops) {
            const x0 = Math.max(0.02, op.offsetMm * S);
            const x1 = Math.min(lenM - 0.02, (op.offsetMm + op.widthMm) * S);
            const y0 = Math.max(0.0, (op.sillMm || 0) * S);
            const y1 = Math.min(Math.min(hStartM, hEndM) - 0.05, y0 + op.heightMm * S);
            if (x1 > x0 && y1 > y0) {
              const hole = new THREE.Path();
              hole.moveTo(x0, y0);
              hole.lineTo(x1, y0);
              hole.lineTo(x1, y1);
              hole.lineTo(x0, y1);
              hole.closePath();
              shape.holes.push(hole);
            }
          }

          const wallGroup = new THREE.Group();
          wallGroup.position.set(wall.x1 * S, 0, wall.y1 * S);
          wallGroup.rotation.y = -wm.angleDeg * Math.PI / 180;
          const miterPoly = !isCurved && !ops.length && Math.abs(hStartM - hEndM) < 1e-7 && global.ADekoGeometry.computeWallPolygon
            ? global.ADekoGeometry.computeWallPolygon(baseWall, proj.walls || [])
            : null;
          if (miterPoly) {
            const toUV = (pt) => [
              ((pt.x - wall.x1) * wm.tx + (pt.y - wall.y1) * wm.ty) * S,
              -((pt.x - wall.x1) * wm.nx + (pt.y - wall.y1) * wm.ny) * S
            ];
            const [ox1, oy1] = toUV(miterPoly.out1);
            const [ox2, oy2] = toUV(miterPoly.out2);
            const [ix2, iy2] = toUV(miterPoly.in2);
            const [ix1, iy1] = toUV(miterPoly.in1);
            const floorShape = new THREE.Shape();
            floorShape.moveTo(ox1, oy1);
            floorShape.lineTo(ox2, oy2);
            floorShape.lineTo(ix2, iy2);
            floorShape.lineTo(ix1, iy1);
            floorShape.closePath();
            const wallGeo = new THREE.ExtrudeGeometry(floorShape, { depth: hStartM, bevelEnabled: false });
            wallGeo.rotateX(-Math.PI / 2);
            const wallMesh = new THREE.Mesh(wallGeo, faceBaseMat);
            wallMesh.castShadow = true;
            wallMesh.receiveShadow = true;
            wallGroup.add(wallMesh);
          } else {
            // For flat, straight walls, subtract openings with exact rectangular strips.
            // Avoid the previous 20/50 mm trimming and floor-touching holes in a Shape.
            const exact=!isCurved&&Math.abs(hStartM-hEndM)<1e-7&&global.BudekaWallFinish&&ops.every(o=>[o.offsetMm,o.widthMm,o.heightMm,o.sillMm??0].every(Number.isFinite)&&o.offsetMm>=0&&o.widthMm>0&&o.heightMm>0&&(o.sillMm??0)>=0&&o.offsetMm+o.widthMm<=wm.len+1e-6&&(o.sillMm??0)+o.heightMm<=hStartM/S+1e-6);
            if(exact){
              const face={width:wm.len,height:hStartM/S,openings:ops.map(o=>({x0:o.offsetMm,x1:o.offsetMm+o.widthMm,z0:o.sillMm??0,z1:(o.sillMm??0)+o.heightMm}))};
              const mp=global.ADekoGeometry.computeWallPolygon?global.ADekoGeometry.computeWallPolygon(baseWall,proj.walls||[]):null;
              const toU=pt=>((pt.x-wall.x1)*wm.tx+(pt.y-wall.y1)*wm.ty);
              const toV=pt=>-((pt.x-wall.x1)*wm.nx+(pt.y-wall.y1)*wm.ny);
              const oStart=mp?toU(mp.out1):0,oEnd=mp?toU(mp.out2):wm.len,iStart=mp?toU(mp.in1):0,iEnd=mp?toU(mp.in2):wm.len;
              const oV1=mp?toV(mp.out1)*S:tM/2,oV2=mp?toV(mp.out2)*S:tM/2,iV1=mp?toV(mp.in1)*S:-tM/2,iV2=mp?toV(mp.in2)*S:-tM/2;
              for(const r of global.BudekaWallFinish.solidRects(face)){
                const atStart=r.x0<=0.5,atEnd=r.x1>=wm.len-0.5;
                if(mp&&(atStart||atEnd)){
                  const uo0=(atStart?oStart:Math.max(r.x0,oStart))*S,uo1=(atEnd?oEnd:Math.min(r.x1,oEnd))*S;
                  const ui0=(atStart?iStart:Math.max(r.x0,iStart))*S,ui1=(atEnd?iEnd:Math.min(r.x1,iEnd))*S;
                  if(Math.max(uo1-uo0,ui1-ui0)>1e-4&&(r.z1-r.z0)*S>1e-4){
                    const sp=new THREE.Shape();sp.moveTo(uo0,oV1);sp.lineTo(uo1,oV2);sp.lineTo(ui1,iV2);sp.lineTo(ui0,iV1);sp.closePath();
                    const g=new THREE.ExtrudeGeometry(sp,{depth:(r.z1-r.z0)*S,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,r.z0*S,0);
                    const msh=new THREE.Mesh(g,faceBaseMat);msh.castShadow=true;msh.receiveShadow=true;wallGroup.add(msh);
                  }
                }else{
                  this._addBox(wallGroup,(r.x1-r.x0)*S,(r.z1-r.z0)*S,tM,(r.x0+r.x1)*S/2,(r.z0+r.z1)*S/2,0,faceBaseMat,isWire);
                }
              }
            }else{
              const extrudeGeo=new THREE.ExtrudeGeometry(shape,{depth:tM,bevelEnabled:false});extrudeGeo.translate(0,0,-tM/2);const wallMesh=new THREE.Mesh(extrudeGeo,faceBaseMat);wallMesh.castShadow=true;wallMesh.receiveShadow=true;wallGroup.add(wallMesh);
            }
          }
          if(!isCurved&&!isWire)for(const face of finishes.filter(f=>f.wallId===baseWall.id)){const cfg=proj.wallFinishes?.[face.key];if(!cfg)continue;try{
            const plan=global.BudekaWallFinish.layout(face,cfg),canvas=document.createElement('canvas'),stagger=cfg.pattern==='stagger';canvas.width=256;canvas.height=stagger?512:256;const ctx=canvas.getContext('2d');ctx.fillStyle=cfg.groutColor;ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle=cfg.color;const tw=256*cfg.w/(cfg.w+cfg.grout),th=256*cfg.h/(cfg.h+cfg.grout);ctx.fillRect(0,canvas.height-th,tw,th);if(stagger){ctx.fillRect(-128,256-th,tw,th);ctx.fillRect(128,256-th,tw,th);}
            const tex=new THREE.CanvasTexture(canvas);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.colorSpace=THREE.SRGBColorSpace;const mat=new THREE.MeshStandardMaterial({map:tex,roughness:.6,side:THREE.DoubleSide});mat.userData.wallFinishTexture=true;
            const pos=[],uv=[];for(const r of plan.solid){const corners=[[r.x0,r.z0],[r.x1,r.z0],[r.x1,r.z1],[r.x0,r.z1]];for(const i of [0,1,2,0,2,3]){const [x,z]=corners[i];pos.push((face.start+x)*S,z*S,face.side*(tM/2+.001));uv.push(x/(cfg.w+cfg.grout),(z-cfg.lo)/((cfg.h+cfg.grout)*(stagger?2:1)));}}if(pos.length){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.computeVertexNormals();const mesh=new THREE.Mesh(geo,mat);mesh.receiveShadow=true;wallGroup.add(mesh);}else{tex.dispose();mat.dispose();}
          }catch(e){console.warn('Duvar kaplama:',e.message);}}
          if(!isCurved&&!isWire)for(const face of finishes.filter(f=>f.wallId===baseWall.id)){if(proj.wallFinishes?.[face.key])continue;const m=global.BudekaPBR?.material(proj,'wall:'+face.key,this);if(!m)continue;try{const pos=[];for(const r of global.BudekaWallFinish.solidRects(face)){const q=[[r.x0,r.z0],[r.x1,r.z0],[r.x1,r.z1],[r.x0,r.z1]];for(const i of [0,1,2,0,2,3])pos.push((face.start+q[i][0])*S,q[i][1]*S,face.side*(tM/2+.001));}if(pos.length){const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));geo.computeVertexNormals();global.BudekaPBR.planar(geo,m,'wall',face.start*S,0);const tint=customColor||global.BudekaColors?.safe(proj.globalStyle?.customColors?.wall);if(tint)m.mat.color.set(tint);wallGroup.add(new THREE.Mesh(geo,m.mat));}}catch(e){m.mat.dispose();console.warn(e.message);}}
          for (const op of ops) {
            const ow = op.widthMm * S;
            const oh = op.heightMm * S;
            const oz = (op.sillMm || 0) * S;
            const ox = op.offsetMm * S + ow / 2;
            if (op.type === 'window') {
              const frameMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, wireframe: isWire });
              const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.32, roughness: 0.08 });
              const glass = new THREE.Mesh(new THREE.BoxGeometry(ow - 0.06, oh - 0.06, 0.02), glassMat);
              glass.position.set(ox, oz + oh / 2, 0);
              wallGroup.add(glass);
              const sill = new THREE.Mesh(new THREE.BoxGeometry(ow + 0.06, 0.03, tM + 0.06), frameMat);
              sill.position.set(ox, oz + 0.015, 0);
              wallGroup.add(sill);
            } else {
              const doorLeafMat = new THREE.MeshStandardMaterial({ color: 0xd6cfc4, roughness: 0.5, wireframe: isWire });
              const leaf = new THREE.Mesh(new THREE.BoxGeometry(ow - 0.04, oh - 0.03, 0.045), doorLeafMat);
              leaf.position.set(ox, oz + oh / 2, 0);
              leaf.castShadow = true;
              wallGroup.add(leaf);
            }
          }

          this.rootGroup.add(wallGroup);
          this.wallEntries.push({
            group: wallGroup,
            midX: ((wall.x1 + wall.x2) / 2) * S,
            midZ: ((wall.y1 + wall.y2) / 2) * S,
            nx: wm.nx,
            nz: wm.ny
          });
        }
      }
    }

    _buildMepPoints(proj, inoxMat, isWire) {
      for (const mp of proj.mepPoints || []) {
        const wall = (proj.walls || []).find((w) => w.id === mp.wallId);
        if (!wall) continue;
        const wm = global.ADekoGeometry.wallMetrics(wall);
        const ht = (wall.thickness || 150) / 2;
        const wx = (wall.x1 + wm.nx * ht + wm.tx * mp.offsetMm) * S;
        const wz = (wall.y1 + wm.ny * ht + wm.ty * mp.offsetMm) * S;
        const wy = (mp.zMm || 520) * S;
        const color = mp.type === 'water' ? 0x0284c7 : (mp.type === 'gas' ? 0xea580c : 0x16a34a);
        const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, wireframe: isWire });
        const box = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.025), mat);
        box.position.set(wx, wy, wz);
        box.rotation.y = -wm.angleDeg * Math.PI / 180;
        this.rootGroup.add(box);
      }
    }

    _buildColumns(proj, wallMat, isWire) {
      const colMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78, wireframe: isWire });
      for (const col of proj.columns || []) {
        const w = col.w * S;
        const d = col.d * S;
        const h = (col.h || 2700) * S;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), colMat);
        mesh.position.set((col.x + col.w / 2) * S, (col.elevationMm || 0) * S + h / 2, (col.y + col.d / 2) * S);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.rootGroup.add(mesh);
      }
    }

    _addBox(parent, w, h, d, x, y, z, mat, isWire) {
      const geo = new THREE.BoxGeometry(w, h, d);
      if (geo.computeBoundsTree) geo.computeBoundsTree();
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      if (isWire) {
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(mesh.geometry),
          new THREE.LineBasicMaterial({ color: 0x334155 })
        );
        mesh.add(edges);
      }
      parent.add(mesh);
      return mesh;
    }

    _buildModule3D(mod, style, mats, isWire, hideDoors) {
      const grp = new THREE.Group();
      grp.position.set(mod.x * S, (mod.z || 0) * S, mod.y * S);
      grp.rotation.y = -(mod.rotDeg || 0) * Math.PI / 180;
      const C=global.BudekaColors,local=C?.colors(mod.customColors,C.moduleKeys)||{},custom={...(C?.colors(style.customColors)||{}),...local};
      if(C?.supported(mod)&&Object.keys(local).length){mats={...mats};for(const [key,cfgKey,matKey] of [['body','bodyCfg','bodyMat'],['door','doorColorCfg','doorMat'],['handle','handleCfg','handleMat']]){if(!local[key])continue;const cfg=C.recolor(mats[cfgKey],local[key]),mat=mats[matKey].clone();mat.map=cfg.grain?this.texFactory.getWood(cfg.color,cfg.grainDark,false):null;mat.color.set(mat.map?0xffffff:cfg.color);mats[cfgKey]=cfg;mats[matKey]=mat;}}

      if(mod.panelConfig&&global.BudekaFurniture){
        try{const M=global.ADekoMaterials,config=mod.panelConfig,panels=global.BudekaFurniture.panels(mod,style,M),body=C?C.recolor(M.byId(M.BODY_MATERIALS,config.bodyId),custom.body):M.byId(M.BODY_MATERIALS,config.bodyId),door=C?C.recolor(M.byId(M.DOOR_COLORS,config.doorId),custom.door):M.byId(M.DOOR_COLORS,config.doorId);
          const mat=(cfg,base)=>{const m=base.clone();m.map=cfg.grain?this.texFactory.getWood(cfg.color,cfg.grainDark,false):null;m.color.set(m.map?0xffffff:cfg.color);m.bumpMap=m.map?this.texFactory.getPBRBump('wood'):null;m.roughness=cfg.roughness||.55;return m;};const bodyPBR=!isWire&&global.BudekaPBR?.material(this.store.project,'body:'+mod.id,this),doorPBR=!isWire&&global.BudekaPBR?.material(this.store.project,'door:'+mod.id,this);const bm=bodyPBR?bodyPBR.mat:mat(body,mats.bodyMat),dm=doorPBR?doorPBR.mat:mat(door,mats.doorMat),backMat=mats.bodyMat.clone();backMat.map=null;backMat.bumpMap=null;backMat.color.set('#F3F4F6');if(bodyPBR&&custom.body)bm.color.set(custom.body);if(doorPBR&&custom.door)dm.color.set(custom.door);
          for(const p of panels){const pull=p.drawerIndex==null?0:Math.min(1,(mod.openAngle||0)/90)*(config.drawerDepth||0)*.72*S;if(p.group==='door'){if(hideDoors)continue;const pivot=new THREE.Group();if(p.kind==='drawerFront'){pivot.position.set(p.x*S,p.y*S,p.z*S+pull);this._buildStyledDoorLeaf(pivot,p.sx*S,p.sy*S,p.sz*S,0,0,0,'flat',dm,mats,isWire,'drawer');}else{const left=mod.doorCount===2?p.x<0:mod.hingeSide!=='R';pivot.position.set((p.x+(left?-p.sx/2:p.sx/2))*S,p.y*S,p.z*S);pivot.rotation.y=(left?-1:1)*(mod.openAngle||0)*Math.PI/180;this._buildStyledDoorLeaf(pivot,p.sx*S,p.sy*S,p.sz*S,(left?p.sx/2:-p.sx/2)*S,0,0,'flat',dm,mats,isWire,left?'right':'left',mod.category==='wall');}if(doorPBR)pivot.traverse(o=>{if(o.isMesh&&o.material===dm)global.BudekaPBR.boxUV(o.geometry,doorPBR);});grp.add(pivot);}else{const mesh=this._addBox(grp,p.sx*S,p.sy*S,p.sz*S,p.x*S,p.y*S,p.z*S+pull,p.group==='back'?backMat:bm,isWire);if(bodyPBR&&p.group!=='back')global.BudekaPBR.boxUV(mesh.geometry,bodyPBR);}}
        }catch(e){console.warn('Panel geometri hatası:',e.message);}return grp;
      }
      const W = mod.w * S;
      const D = mod.d * S;
      const H = mod.h * S;
      const t = 0.018;
      const doorT = 0.018;
      const bodyD = Math.max(0.1, D - doorT);

      // Imported model is actual GLB geometry; never substitute a pretend cabinet.
      if(mod.assetGLB||mod.assetRef){global.BudekaPro?.mount(grp,mod,()=>this.requestRebuild());return grp;}
      // 0. Dekor Objeleri
      if (mod.isDecor) {
        this._buildDecor3D(grp, mod, W, D, H, mats, isWire);
        return grp;
      }

      // 0a. Kapama / Kör Parça / Özel Bitiş Levhası
      if (mod.isFiller) {
        const fDoorT = Math.min(D, doorT);
        const fBodyD = Math.max(0, D - fDoorT);
        if (fBodyD > 0.002) {
          this._addBox(grp, W, H, fBodyD, 0, H / 2, fBodyD / 2, mats.bodyMat, isWire);
        }
        this._addBox(grp, W, H, fDoorT, 0, H / 2, fBodyD + fDoorT / 2, mats.doorMat, isWire);
        return grp;
      }

      // 0b. Eğimli Çatı Altı Kesimli Modül
      if(mod.slopeCut&&global.BudekaSlope){try{const design=global.BudekaSlope.layout(mod);for(const p of design.parts){if(p.group==='door'&&hideDoors)continue;const shape=new THREE.Shape();p.profileXY.forEach(([x,y],i)=>i?shape.lineTo(x*S,y*S):shape.moveTo(x*S,y*S));shape.closePath();const geo=new THREE.ExtrudeGeometry(shape,{depth:(p.z1-p.z0)*S,bevelEnabled:false});const mesh=new THREE.Mesh(geo,p.group==='door'?mats.doorMat:p.group==='back'?mats.bodyMat:mats.bodyMat);mesh.position.z=p.z0*S;mesh.castShadow=true;mesh.receiveShadow=true;grp.add(mesh);}return grp;}catch(e){console.warn('Eğimli panel:',e.message);}}
      if (mod.slopeCut) {
        const hL = Math.max(0,Math.min(mod.h, mod.slopeCut.leftMaxH)) * S;
        const hR = Math.max(0,Math.min(mod.h, mod.slopeCut.rightMaxH)) * S;
        const sh = new THREE.Shape();
        sh.moveTo(-W / 2, 0);
        sh.lineTo(W / 2, 0);
        sh.lineTo(W / 2, hR);
        sh.lineTo(-W / 2, hL);
        sh.closePath();
        const geo = new THREE.ExtrudeGeometry(sh, { depth: bodyD, bevelEnabled: false });
        const bodyMesh = new THREE.Mesh(geo, mats.bodyMat);
        bodyMesh.castShadow = true;
        bodyMesh.receiveShadow = true;
        grp.add(bodyMesh);
        if (!hideDoors && mod.doorCount > 0) {
          const dGeo = new THREE.ExtrudeGeometry(sh, { depth: doorT, bevelEnabled: false });
          const doorMesh = new THREE.Mesh(dGeo, mats.doorMat);
          doorMesh.position.z = bodyD;
          doorMesh.castShadow = true;
          grp.add(doorMesh);
        }
        return grp;
      }

      if(mod.appliance?.startsWith('fixture_')&&global.BudekaFixtures?.fixture(grp,mod))return grp;
      // 1. Bağımsız Beyaz Eşya (Buzdolabı / Duvar Davlumbazı)
      if (mod.isStandaloneAppliance) {
        if (mod.appliance === 'fridge') {
          this._addBox(grp, W, H, D - 0.04, 0, H / 2, (D - 0.04) / 2, mats.inoxMat, isWire);
          // Alt/Üst kapak ayrımı + dikey bar kulplar
          this._addBox(grp, W - 0.01, H * 0.62, 0.025, 0, H * 0.68, D - 0.015, mats.inoxMat, isWire);
          this._addBox(grp, W - 0.01, H * 0.35, 0.025, 0, H * 0.18, D - 0.015, mats.inoxMat, isWire);
          this._addBox(grp, 0.02, H * 0.42, 0.03, -W * 0.38, H * 0.68, D + 0.01, mats.handleMat, isWire);
          this._addBox(grp, 0.02, H * 0.24, 0.03, -W * 0.38, H * 0.18, D + 0.01, mats.handleMat, isWire);
        } else if (mod.appliance === 'wall_hood') {
          // T-Tipi Davlumbaz: Alt davlumbaz gövdesi + üst baca
          this._addBox(grp, W, 0.08, D, 0, 0.04, D / 2, mats.inoxMat, isWire);
          this._addBox(grp, W * 0.96, 0.02, D * 0.9, 0, 0.085, D * 0.48, mats.darkGlassMat, isWire);
          this._addBox(grp, 0.26, H - 0.09, 0.24, 0, 0.09 + (H - 0.09) / 2, 0.12, mats.inoxMat, isWire);
        }
        return grp;
      }

      // 2. Karkas (Gövde Panelleri — Kolon Kertmesi varsa arka köşeden kertilmiş gövde)
      const notches = mod.notches || [];
      const hasNotch = notches.length > 0;

      // Sol ve sağ yan dikme
      const leftNotch = notches.find((n) => n.u0 <= -mod.w / 2 + 40);
      const rightNotch = notches.find((n) => n.u1 >= mod.w / 2 - 40);
      const leftPanelD = leftNotch ? Math.max(0.08, bodyD - leftNotch.depthMm * S) : bodyD;
      const leftPanelZ = leftNotch ? leftNotch.depthMm * S + leftPanelD / 2 : bodyD / 2;
      const rightPanelD = rightNotch ? Math.max(0.08, bodyD - rightNotch.depthMm * S) : bodyD;
      const rightPanelZ = rightNotch ? rightNotch.depthMm * S + rightPanelD / 2 : bodyD / 2;

      if (mod.corner === 'L' && mod.armDepth) {
        const a = Math.min(mod.armDepth, mod.w - 150, mod.d - 150) * S;
        // L köşe gövde bloğu
        this._addBox(grp, W, H, a - doorT, 0, H / 2, (a - doorT) / 2, mats.bodyMat, isWire);
        this._addBox(grp, a - doorT, H, D - a, -W / 2 + (a - doorT) / 2, H / 2, a + (D - a) / 2, mats.bodyMat, isWire);
      } else if (hasNotch && global.ThreeBVHCSG && !isWire) {
        // Gerçek three-bvh-csg Katı Boolean Kolon Kertme Geometrisi
        try {
          const { Evaluator, Brush, SUBTRACTION } = global.ThreeBVHCSG;
          const ev = new Evaluator();
          let shellBrush = new Brush(new THREE.BoxGeometry(W, H, bodyD), mats.bodyMat);
          shellBrush.position.set(0, H / 2, bodyD / 2);
          shellBrush.updateMatrixWorld();

          const cavityBrush = new Brush(new THREE.BoxGeometry(W - 2 * t, H - 2 * t, bodyD - 0.014), mats.bodyMat);
          cavityBrush.position.set(0, H / 2, bodyD / 2 + 0.01);
          cavityBrush.updateMatrixWorld();
          shellBrush = ev.evaluate(shellBrush, cavityBrush, SUBTRACTION);

          for (const n of notches) {
            const nw = (n.widthMm + 4) * S;
            const nd = (n.depthMm + 4) * S;
            const nBrush = new Brush(new THREE.BoxGeometry(nw, H + 0.02, nd), mats.bodyMat);
            nBrush.position.set(((n.u0 + n.u1) / 2) * S, H / 2, ((n.v0 + n.v1) / 2) * S);
            nBrush.updateMatrixWorld();
            shellBrush = ev.evaluate(shellBrush, nBrush, SUBTRACTION);
          }
          shellBrush.castShadow = true;
          shellBrush.receiveShadow = true;
          shellBrush.userData.isCSG = true;
          if (shellBrush.geometry && shellBrush.geometry.computeBoundsTree) {
            shellBrush.geometry.computeBoundsTree();
          }
          grp.add(shellBrush);
          const innerD = Math.max(0.12, bodyD - Math.max(...notches.map((n) => n.depthMm)) * S);
          const innerZ = bodyD - innerD / 2;
          for (let s = 1; s <= (mod.shelfCount || 0); s++) {
            const sy = (H / ((mod.shelfCount || 0) + 1)) * s;
            this._addBox(grp, W - 2 * t - 0.004, t, innerD - 0.03, 0, sy, innerZ + 0.01, mats.bodyMat, isWire);
          }
        } catch (_csgErr) {
          this._addBox(grp, t, H, leftPanelD, -W / 2 + t / 2, H / 2, leftPanelZ, mats.bodyMat, isWire);
          this._addBox(grp, t, H, rightPanelD, W / 2 - t / 2, H / 2, rightPanelZ, mats.bodyMat, isWire);
        }
      } else {
        // Sol dikme
        this._addBox(grp, t, H, leftPanelD, -W / 2 + t / 2, H / 2, leftPanelZ, mats.bodyMat, isWire);
        // Sağ dikme
        this._addBox(grp, t, H, rightPanelD, W / 2 - t / 2, H / 2, rightPanelZ, mats.bodyMat, isWire);
        // Alt tabla
        const innerD = hasNotch ? Math.max(0.12, bodyD - Math.max(...notches.map((n) => n.depthMm)) * S) : bodyD;
        const innerZ = bodyD - innerD / 2;
        this._addBox(grp, W - 2 * t, t, innerD, 0, t / 2, innerZ, mats.bodyMat, isWire);

        // Üst tabla veya kayıt
        if (mod.topRailOnly) {
          this._addBox(grp, W - 2 * t, t, 0.09, 0, H - t / 2, bodyD - 0.045, mats.bodyMat, isWire);
          this._addBox(grp, W - 2 * t, t, 0.09, 0, H - t / 2, bodyD - innerD + 0.045, mats.bodyMat, isWire);
        } else {
          this._addBox(grp, W - 2 * t, t, innerD, 0, H - t / 2, innerZ, mats.bodyMat, isWire);
        }

        // Arkalık (ADeko 22 Kanallı / Faturalı / Çakma gerçek 3D konumu)
        if (mod.hasBack !== false && !hasNotch) {
          const bCfg = mod.carcassConfig;
          if (!bCfg || bCfg.backType !== 'yok') {
            const bt = ((bCfg && bCfg.backThickMm) || 8) * S;
            if (bCfg && bCfg.backType === 'cakma') {
              this._addBox(grp, W - 0.002, H - 0.002, bt, 0, H / 2, bt / 2, mats.bodyMat, isWire);
            } else if (bCfg && bCfg.backType === 'faturali') {
              const g = ((bCfg.backGrooveMm) || 8) * S;
              this._addBox(grp, W - 2 * t + 2 * g - 0.002, H - 2 * t + 2 * g - 0.002, bt, 0, H / 2, bt / 2, mats.bodyMat, isWire);
            } else {
              const inset = ((bCfg && bCfg.backInsetMm) != null ? bCfg.backInsetMm : 12) * S;
              const g = ((bCfg && bCfg.backGrooveMm) || 8) * S;
              this._addBox(grp, W - 2 * t + (bCfg ? 2 * g - 0.002 : 0), H - 2 * t + (bCfg ? 2 * g - 0.002 : 0), bt, 0, H / 2, inset + bt / 2, mats.bodyMat, isWire);
            }
          }
        }

        if (mod.cellTree && global.BudekaProSuite?.compileCellTree) {
          const ct = global.BudekaProSuite.compileCellTree(mod, this.store.project);
          if (ct) {
            for (const b of ct.boxes3d) {
              if (b.kind === 'cell_door') continue;
              const bMat = b.matRole === 'inox' ? mats.inoxMat : (b.matRole === 'door' ? mats.doorMat : mats.bodyMat);
              this._addBox(grp, b.sx * S, b.sy * S, b.sz * S, b.x * S, b.y * S, b.z * S, bMat, isWire);
            }
          }
        } else {
          // İç raflar
          const shelves = mod.shelfCount || 0;
          for (let s = 1; s <= shelves; s++) {
            const sy = (H / (shelves + 1)) * s;
            this._addBox(grp, W - 2 * t - 0.004, t, innerD - 0.03, 0, sy, innerZ + 0.01, mats.bodyMat, isWire);
          }

          // Dikey ara bölmeler
          const divs = mod.dividerCount || 0;
          for (let dv = 1; dv <= divs; dv++) {
            const dx = -W / 2 + (W / (divs + 1)) * dv;
            this._addBox(grp, t, H - 2 * t, innerD - 0.02, dx, H / 2, innerZ, mats.bodyMat, isWire);
          }

          // Gardırop askı borusu
          if (mod.category === 'wardrobe') {
            this._addBox(grp, W - 2 * t - 0.02, 0.022, 0.022, 0, H * 0.78, bodyD * 0.5, mats.inoxMat, isWire);
          }
        }
      }

      // 3. Ankastre Fırın / Mikrodalga Nişi
      if (mod.appliance === 'oven_hob') {
        // Fırın gövde içi
        this._addBox(grp, W - 0.04, 0.58, 0.02, 0, H - 0.30, bodyD + 0.006, mats.darkGlassMat, isWire);
        this._addBox(grp, W - 0.08, 0.02, 0.035, 0, H - 0.14, bodyD + 0.025, mats.inoxMat, isWire);
      } else if (mod.appliance === 'tall_oven_mw') {
        this._addBox(grp, W - 0.04, 0.59, 0.02, 0, 1.05, bodyD + 0.006, mats.darkGlassMat, isWire);
        this._addBox(grp, W - 0.04, 0.38, 0.02, 0, 1.56, bodyD + 0.006, mats.darkGlassMat, isWire);
      } else if (mod.appliance === 'fridge_cabinet') {
        // Buzdolabı kabini içinde inox buzdolabı + sadece üst dolap kapakları
        this._addBox(grp, W - 0.045, 1.72, D - 0.08, 0, 0.88, (D - 0.08) / 2, mats.inoxMat, isWire);
      } else if (mod.appliance === 'built_hood') {
        // Gömme aspiratör inox alt panel + emiş ızgarası + LED şerit
        this._addBox(grp, W - 0.04, 0.032, bodyD * 0.72, 0, 0.016, bodyD * 0.48, mats.inoxMat, isWire);
        this._addBox(grp, Math.max(0.18, W - 0.14), 0.008, bodyD * 0.42, 0, -0.002, bodyD * 0.48, mats.handleMat, isWire);
        this._addBox(grp, 0.18, H * 0.72, 0.18, 0, H * 0.48, bodyD * 0.35, mats.inoxMat, isWire);
      } else if (mod.appliance === 'dishwasher') {
        // Ankastre bulaşık makinesi üst kumanda bandı ve iç hazne kontrastı
        this._addBox(grp, W - 0.01, 0.09, 0.012, 0, H - 0.048, bodyD + doorT + 0.004, mats.inoxMat, isWire);
        this._addBox(grp, W * 0.36, 0.014, 0.018, 0, H - 0.048, bodyD + doorT + 0.014, mats.handleMat, isWire);
      } else if (mod.appliance === 'washer') {
        // Çamaşır + kurutma kulesi tambur halkaları
        for (const wz of [0.46, 1.32]) {
          this._addBox(grp, W - 0.07, 0.78, D - 0.09, 0, wz, (D - 0.09) / 2, mats.inoxMat, isWire);
          const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.025, 20), mats.darkGlassMat);
          drum.rotation.x = Math.PI / 2;
          drum.position.set(0, wz, D - 0.085);
          grp.add(drum);
        }
      }
      if (mod.pullOut) {
        // Çekilir tel kiler rafları
        const pullZ = ((mod.openAngle || 0) / 65) * Math.min(0.42, bodyD * 0.75);
        for (let r = 0; r < Math.min(5, mod.shelfCount || 4); r++) {
          const ry = 0.18 + r * ((H - 0.32) / Math.max(1, Math.min(5, mod.shelfCount || 4) - 1));
          this._addBox(grp, W - 0.07, 0.024, bodyD * 0.8, 0, ry, bodyD * 0.5 + pullZ, mats.inoxMat, isWire);
        }
      }
      if (mod.blindCorner) {
        // Kör köşe sabit ön kapama paneli (1/2 bölme)
        this._addBox(grp, W * 0.44, H - 0.004, doorT, -W * 0.27, H / 2, bodyD + doorT / 2, mats.doorMat, isWire);
      }

      // 4. Evye ve Ocak Tezgah Üstü Detayları (modül h üstüne oturur)
      if (mod.appliance === 'sink') {
        const sw = Math.min(W - 0.08, 0.74);
        const ctTop = H + (style.countertopThickness || 38) * S;
        // Evye çelik çerçeve & hazne
        global.BudekaFixtures.basin(grp,sw+0.08,D,ctTop,mats.inoxMat,mats.inoxMat,'steel');
      } else if (mod.appliance === 'oven_hob') {
        const ctTop = H + (style.countertopThickness || 38) * S;
        this._addBox(grp, 0.58, 0.012, 0.50, 0, ctTop + 0.006, D * 0.5, mats.darkGlassMat, isWire);
        const ocakPts = [[-0.14, 0.38], [0.14, 0.38], [-0.14, 0.62], [0.14, 0.62]];
        for (const [ox, oz] of ocakPts) {
          this._addBox(grp, 0.14, 0.008, 0.14, ox, ctTop + 0.014, D * oz, mats.handleMat, isWire);
        }
      } else if (mod.appliance === 'bath_sink') {
        const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.12, metalness: 0.05 });
        ceramicMat.side=THREE.DoubleSide;global.BudekaFixtures.integratedBasin(grp,W+0.01,D+0.01,H+0.04,ceramicMat,mats.inoxMat);
      }

      if (hideDoors || mod.openShelf) {
        if (hideDoors) return grp;
      }

      // 5. Kapaklar & Çekmeceler
      const openDeg = mod.openAngle || 0;
      const openRad = openDeg * Math.PI / 180;
      const gap = 0.003;
      const doorMat = mod.mirrorFront ? mats.mirrorMat : (mod.glass ? mats.glassMat : mats.doorMat);
      const styleId = mod.doorStyleOverride || style.doorStyleId || 'flat';

      if (mod.cellTree && !mod.sliding && global.BudekaProSuite?.compileCellTree) {
        const ct = global.BudekaProSuite.compileCellTree(mod, this.store.project);
        for (const b of (ct ? ct.boxes3d : [])) {
          if (b.kind !== 'cell_door') continue;
          const dw = b.sx * S, dh = b.sy * S;
          const pivot = new THREE.Group();
          if (b.hinge === 'UP') {
            pivot.position.set(b.x * S, b.y * S + dh / 2, b.z * S);
            pivot.rotation.x = -openRad * 0.75;
            this._buildStyledDoorLeaf(pivot, dw, dh, doorT, 0, -dh / 2, 0, styleId, doorMat, mats, isWire, 'horizontal');
          } else {
            const isLeft = b.hinge !== 'R';
            pivot.position.set(b.x * S + (isLeft ? -dw / 2 : dw / 2), b.y * S, b.z * S);
            pivot.rotation.y = isLeft ? -openRad : openRad;
            this._buildStyledDoorLeaf(pivot, dw, dh, doorT, isLeft ? dw / 2 : -dw / 2, 0, 0, styleId, doorMat, mats, isWire, isLeft ? 'right' : 'left', mod.z >= 1000);
          }
          grp.add(pivot);
        }
      } else if (mod.sliding && mod.doorCount >= 2) {
        // Sürgü kapaklı gardırop
        const dw = W / mod.doorCount + 0.02;
        for (let i = 0; i < mod.doorCount; i++) {
          const slideOff = i === 0 ? (openDeg / 65) * (dw * 0.7) : 0;
          const dx = -W / 2 + (i + 0.5) * (W / mod.doorCount) + slideOff;
          const dz = bodyD + (i % 2 === 0 ? 0.009 : 0.029);
          this._buildStyledDoorLeaf(grp, dw, H - gap, doorT, dx, H / 2, dz, styleId, doorMat, mats, isWire, 'vertical');
        }
      } else if (mod.drawerCount > 0 && mod.doorCount === 0 && mod.appliance !== 'oven_hob') {
        // Çekmeceli modüller
        const dc = mod.drawerCount;
        const dh = (H - gap * (dc + 1)) / dc;
        for (let i = 0; i < dc; i++) {
          const dy = gap + dh / 2 + i * (dh + gap);
          const pullZ = i === dc - 1 ? (openDeg / 65) * 0.28 : 0;
          this._buildStyledDoorLeaf(grp, W - gap * 2, dh, doorT, 0, dy, bodyD + doorT / 2 + pullZ, styleId, doorMat, mats, isWire, 'drawer');
        }
      } else if (mod.doorCount > 0 && !mod.corner) {
        const dc = mod.doorCount;
        let doorY0 = 0;
        let doorH = H;
        if (mod.appliance === 'fridge_cabinet') {
          doorY0 = 1.74;
          doorH = Math.max(0.25, H - 1.74);
        } else if (mod.appliance === 'tall_oven_mw') {
          // Sadece alt çekmece ve üst kapak
          this._buildStyledDoorLeaf(grp, W - gap * 2, 0.34, doorT, 0, 0.17, bodyD + doorT / 2, styleId, doorMat, mats, isWire, 'drawer');
          this._buildStyledDoorLeaf(grp, W - gap * 2, 0.34, doorT, 0, 0.52, bodyD + doorT / 2, styleId, doorMat, mats, isWire, 'drawer');
          doorY0 = 1.78;
          doorH = Math.max(0.25, H - 1.78);
        }

        if (mod.liftDoor) {
          // Kalkar kapak (yatay pivot)
          const halfH = (doorH - gap * 2) / 2;
          for (let i = 0; i < 2; i++) {
            const pivot = new THREE.Group();
            pivot.position.set(0, doorY0 + doorH - gap - (i === 0 ? 0 : halfH), bodyD + doorT / 2);
            pivot.rotation.x = i === 0 ? -openRad * 0.85 : openRad * 0.35;
            this._buildStyledDoorLeaf(pivot, W - gap * 2, halfH, doorT, 0, -halfH / 2, 0, styleId, doorMat, mats, isWire, 'horizontal');
            grp.add(pivot);
          }
        } else if (mod.blindCorner) {
          const dw = Math.max(0.32, W * 0.54 - gap * 2);
          const isLeftHinge = mod.hingeSide !== 'R';
          const hingeX = W / 2 - dw - gap + (isLeftHinge ? 0 : dw);
          const pivot = new THREE.Group();
          pivot.position.set(hingeX, doorY0 + doorH / 2, bodyD + doorT / 2);
          pivot.rotation.y = isLeftHinge ? -openRad : openRad;
          this._buildStyledDoorLeaf(pivot, dw, doorH - gap * 2, doorT, isLeftHinge ? dw / 2 : -dw / 2, 0, 0, styleId, doorMat, mats, isWire, isLeftHinge ? 'right' : 'left', mod.z >= 1000);
          grp.add(pivot);
        } else {
          const dw = (W - gap * (dc + 1)) / dc;
          for (let i = 0; i < dc; i++) {
            const isLeftHinge = dc === 1 ? (mod.hingeSide !== 'R') : (i === 0);
            const hingeX = -W / 2 + gap + i * (dw + gap) + (isLeftHinge ? 0 : dw);
            const pivot = new THREE.Group();
            pivot.position.set(hingeX, doorY0 + doorH / 2, bodyD + doorT / 2);
            pivot.rotation.y = isLeftHinge ? -openRad : openRad;
            const leafOffsetX = isLeftHinge ? dw / 2 : -dw / 2;
            const handleSide = isLeftHinge ? 'right' : 'left';
            this._buildStyledDoorLeaf(pivot, dw, doorH - gap * 2, doorT, leafOffsetX, 0, 0, styleId, doorMat, mats, isWire, handleSide, mod.z >= 1000);
            grp.add(pivot);
          }
        }
      } else if (mod.corner === 'L' && mod.armDepth) {
        const a = Math.min(mod.armDepth, mod.w - 150, mod.d - 150) * S;
        // L köşe kapakları (iki iç yüze kapak)
        this._buildStyledDoorLeaf(grp, W - a - gap * 2, H - gap * 2, doorT, a / 2, H / 2, a - doorT / 2, styleId, doorMat, mats, isWire, 'left');
      }

      return grp;
    }

    _buildStyledDoorLeaf(parent, w, h, t, x, y, z, styleId, doorMat, mats, isWire, handleMode, isUpper) {
      const leafGrp = new THREE.Group();
      leafGrp.position.set(x, y, z);

      if (styleId === 'shaker' && w > 0.16 && h > 0.16) {
        const f = 0.055;
        this._addBox(leafGrp, w - 2 * f, h - 2 * f, t * 0.65, 0, 0, -t * 0.12, doorMat, isWire);
        this._addBox(leafGrp, f, h, t, -w / 2 + f / 2, 0, 0, doorMat, isWire);
        this._addBox(leafGrp, f, h, t, w / 2 - f / 2, 0, 0, doorMat, isWire);
        this._addBox(leafGrp, w - 2 * f, f, t, 0, h / 2 - f / 2, 0, doorMat, isWire);
        this._addBox(leafGrp, w - 2 * f, f, t, 0, -h / 2 + f / 2, 0, doorMat, isWire);
      } else if (styleId === 'glass') {
        const f = 0.025;
        this._addBox(leafGrp, w - 2 * f, h - 2 * f, 0.006, 0, 0, 0, mats.glassMat, isWire);
        this._addBox(leafGrp, f, h, t, -w / 2 + f / 2, 0, 0, mats.handleMat, isWire);
        this._addBox(leafGrp, f, h, t, w / 2 - f / 2, 0, 0, mats.handleMat, isWire);
        this._addBox(leafGrp, w - 2 * f, f, t, 0, h / 2 - f / 2, 0, mats.handleMat, isWire);
        this._addBox(leafGrp, w - 2 * f, f, t, 0, -h / 2 + f / 2, 0, mats.handleMat, isWire);
      } else if (styleId === 'grooved' && w > 0.14) {
        this._addBox(leafGrp, w, h, t * 0.78, 0, 0, -t * 0.1, doorMat, isWire);
        const slatCount = Math.max(3, Math.floor(w / 0.045));
        const sw = w / slatCount - 0.004;
        for (let i = 0; i < slatCount; i++) {
          const sx = -w / 2 + (i + 0.5) * (w / slatCount);
          this._addBox(leafGrp, sw, h, t * 0.35, sx, 0, t * 0.32, doorMat, isWire);
        }
      } else {
        this._addBox(leafGrp, w, h, t, 0, 0, 0, doorMat, isWire);
      }

      // Kulp ekleme (jpull veya none hariç)
      if (mats.handleCfg.id !== 'none' && styleId !== 'jpull') {
        const hz = t / 2 + 0.012;
        if (handleMode === 'drawer' || handleMode === 'horizontal') {
          this._addBox(leafGrp, Math.min(0.18, w * 0.45), 0.014, 0.02, 0, handleMode === 'horizontal' ? -h / 2 + 0.05 : 0, hz, mats.handleMat, isWire);
        } else if (handleMode === 'left' || handleMode === 'right' || handleMode === 'vertical') {
          const hx = handleMode === 'left' ? -w / 2 + 0.035 : w / 2 - 0.035;
          const hy = h > 1.2
            ? Math.min(0.05, Math.max(-h / 2 + 0.25, -0.05))
            : (isUpper ? -h / 2 + 0.13 : h / 2 - 0.13);
          if (mats.handleCfg.id === 'knob') {
            this._addBox(leafGrp, 0.024, 0.024, 0.022, hx, hy, hz, mats.handleMat, isWire);
          } else {
            this._addBox(leafGrp, 0.014, h > 1.2 ? 0.24 : 0.16, 0.02, hx, hy, hz, mats.handleMat, isWire);
          }
        }
      }

      parent.add(leafGrp);
    }

    _buildDecor3D(grp, mod, W, D, H, mats, isWire) {
      const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35, wireframe: isWire });
      if (mod.decorType === 'bar_stool') {
        const seatMat = new THREE.MeshStandardMaterial({ color: 0x9a6f42, roughness: 0.55, wireframe: isWire });
        this._addBox(grp, W * 0.85, 0.045, D * 0.85, 0, H - 0.025, D / 2, seatMat, isWire);
        this._addBox(grp, 0.03, H - 0.04, 0.03, -W * 0.34, (H - 0.04) / 2, D * 0.16, darkMetal, isWire);
        this._addBox(grp, 0.03, H - 0.04, 0.03, W * 0.34, (H - 0.04) / 2, D * 0.16, darkMetal, isWire);
        this._addBox(grp, 0.03, H - 0.04, 0.03, -W * 0.34, (H - 0.04) / 2, D * 0.84, darkMetal, isWire);
        this._addBox(grp, 0.03, H - 0.04, 0.03, W * 0.34, (H - 0.04) / 2, D * 0.84, darkMetal, isWire);
      } else if (mod.decorType === 'coffee_station') {
        this._addBox(grp, W * 0.85, H * 0.85, D * 0.8, 0, H * 0.425, D / 2, mats.inoxMat, isWire);
        this._addBox(grp, W * 0.75, H * 0.2, D * 0.7, 0, H * 0.1, D * 0.58, darkMetal, isWire);
      } else if (mod.decorType === 'plant_pot') {
        const potMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65, wireframe: isWire });
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6f44, roughness: 0.5, wireframe: isWire });
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(W * 0.35, W * 0.28, H * 0.42, 16), potMat);
        pot.position.set(0, H * 0.21, D / 2);
        grp.add(pot);
        for (let i = 0; i < 5; i++) {
          const ang = (i / 5) * Math.PI * 2;
          const lf = new THREE.Mesh(new THREE.SphereGeometry(W * 0.24, 10, 8), leafMat);
          lf.scale.set(1.2, 0.45, 0.9);
          lf.position.set(Math.cos(ang) * W * 0.16, H * 0.62 + (i % 2) * 0.08, D / 2 + Math.sin(ang) * D * 0.16);
          grp.add(lf);
        }
      } else if (mod.decorType === 'pendant_light') {
        this._addBox(grp, W, 0.05, 0.07, 0, 0.025, D / 2, darkMetal, isWire);
        this._addBox(grp, 0.015, H - 0.05, 0.015, -W * 0.35, H / 2, D / 2, darkMetal, isWire);
        this._addBox(grp, 0.015, H - 0.05, 0.015, W * 0.35, H / 2, D / 2, darkMetal, isWire);
        if (!isWire) {
          const glow = new THREE.Mesh(new THREE.BoxGeometry(W * 0.95, 0.012, 0.04), new THREE.MeshBasicMaterial({ color: 0xfff3c4 }));
          glow.position.set(0, 0.0, D / 2);
          grp.add(glow);
        }
      }
    }

    _buildCountertops(countertops, counterMat, isWire, style) {
      for (const ct of countertops || []) {
        const W = ct.w * S;
        const D = ct.d * S;
        const H = ct.h * S;

        const shape = new THREE.Shape();
        shape.moveTo(-W / 2, 0);
        shape.lineTo(W / 2, 0);
        shape.lineTo(W / 2, -D);
        shape.lineTo(-W / 2, -D);
        shape.closePath();

        // Gerçek Evye & Ocak Boşlukları!
        for (const cut of ct.cutouts || []) {
          const cw = cut.cutW * S;
          const cd = cut.cutD * S;
          const cx = cut.uCenter * S;
          const cz = -cut.vCenter * S;
          const hole = new THREE.Path();
          hole.moveTo(cx - cw / 2, cz + cd / 2);
          hole.lineTo(cx + cw / 2, cz + cd / 2);
          hole.lineTo(cx + cw / 2, cz - cd / 2);
          hole.lineTo(cx - cw / 2, cz - cd / 2);
          hole.closePath();
          shape.holes.push(hole);
        }

        const isBullnose = style && style.countertopProfileId === 'bullnose';
        const geo = new THREE.ExtrudeGeometry(shape, {
          depth: H,
          bevelEnabled: true,
          bevelThickness: isBullnose ? 0.008 : 0.002,
          bevelSize: isBullnose ? 0.006 : 0.002,
          bevelSegments: isBullnose ? 3 : 1
        });
        geo.rotateX(-Math.PI / 2);
        const mesh = new THREE.Mesh(geo, counterMat);
        mesh.position.set(ct.x * S, ct.z * S, ct.y * S);
        mesh.rotation.y = -(ct.rotDeg || 0) * Math.PI / 180;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.rootGroup.add(mesh);

        // Şelale (Waterfall) yan iniş plakaları
        if (style && style.countertopProfileId === 'waterfall' && !ct.wallId) {
          const wfGrp = new THREE.Group();
          wfGrp.position.set(ct.x * S, 0, ct.y * S);
          wfGrp.rotation.y = -(ct.rotDeg || 0) * Math.PI / 180;
          this._addBox(wfGrp, H, ct.z * S, D, -W / 2 + H / 2, (ct.z * S) / 2, D / 2, counterMat, isWire);
          this._addBox(wfGrp, H, ct.z * S, D, W / 2 - H / 2, (ct.z * S) / 2, D / 2, counterMat, isWire);
          this.rootGroup.add(wfGrp);
        }

        // Süpürgelik (40mm)
        if (ct.hasUpstand) {
          const up = new THREE.Mesh(new THREE.BoxGeometry(W, 0.04, 0.018), counterMat);
          const grp = new THREE.Group();
          grp.position.set(ct.x * S, ct.z * S + H + 0.02, ct.y * S);
          grp.rotation.y = -(ct.rotDeg || 0) * Math.PI / 180;
          up.position.set(0, 0, 0.009);
          grp.add(up);
          this.rootGroup.add(grp);
        }
      }
    }

    _buildSimpleRuns(runs, mat, isWire) {
      for (const r of runs || []) {
        const grp = new THREE.Group();
        grp.position.set(r.x * S, r.z * S, r.y * S);
        grp.rotation.y = -(r.rotDeg || 0) * Math.PI / 180;
        this._addBox(grp, r.w * S, r.h * S, r.d * S, 0, (r.h * S) / 2, (r.d * S) / 2, mat, isWire);
        this.rootGroup.add(grp);
      }
    }

    _buildUnderCabinetLeds(proj) {
      const ledMat = new THREE.MeshBasicMaterial({ color: 0xfff3d6 });
      for (const m of proj.modules || []) {
        if (m.category === 'wall' && (m.z || 0) >= 1200) {
          const grp = new THREE.Group();
          grp.position.set(m.x * S, m.z * S - 0.004, m.y * S);
          grp.rotation.y = -(m.rotDeg || 0) * Math.PI / 180;
          const strip = new THREE.Mesh(new THREE.BoxGeometry((m.w - 40) * S, 0.006, 0.014), ledMat);
          strip.position.set(0, 0, 0.05);
          grp.add(strip);
          this.rootGroup.add(grp);
        }
      }
    }

    _updateWallCutaways() {
      if (!this.wallEntries.length) return;
      const cx = this.camera.position.x;
      const cz = this.camera.position.z;
      for (const entry of this.wallEntries) {
        if (!this.autoCutawayWalls) {
          entry.group.visible = true;
          continue;
        }
        // Tepe görünümünde tüm duvarları göster
        if (this.camera.position.y > 4.6) {
          entry.group.visible = true;
          continue;
        }
        const dot = (cx - entry.midX) * entry.nx + (cz - entry.midZ) * entry.nz;
        entry.group.visible = dot > -0.1;
      }
    }

    get _needsRender() {
      return !!this.__needsRender;
    }

    set _needsRender(v) {
      this.__needsRender = !!v;
      if (this.__needsRender && !this.isDisposed) this._scheduleFrame();
    }

    _scheduleFrame() {
      if (this.isDisposed || this._rafId) return;
      this._rafId = requestAnimationFrame(() => {
        this._rafId = 0;
        this._animate();
      });
    }

    _animate() {
      if (this.isDisposed) return;
      if (!this.container.clientWidth || !this.container.clientHeight || document.hidden) return;
      if (this._dirtyWhileHidden) {
        this._dirtyWhileHidden = false;
        this.rebuildScene();
      }
      if (this._camAnim) {
        const t = Math.min(1, (performance.now() - this._camAnim.start) / this._camAnim.duration);
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        this.camera.position.lerpVectors(this._camAnim.startPos, this._camAnim.endPos, ease);
        this.controls.target.lerpVectors(this._camAnim.startTarget, this._camAnim.endTarget, ease);
        if (t >= 1) this._camAnim = null;
        this._needsRender = true;
      }
      if (this._doorTweens && this._doorTweens.size) {
        const now = performance.now();
        let changed = false;
        for (const [modId, tw] of [...this._doorTweens.entries()]) {
          const t = Math.min(1, (now - tw.start) / tw.duration);
          const ease = 1 - Math.pow(1 - t, 3);
          const ang = Math.round(tw.from + (tw.to - tw.from) * ease);
          const mod = (this.store.project.modules || []).find((m) => m.id === modId);
          if (mod && mod.openAngle !== ang) {
            mod.openAngle = ang;
            changed = true;
          }
          if (t >= 1) this._doorTweens.delete(modId);
        }
        if (changed) this.rebuildScene();
        if (this._doorTweens.size) this._needsRender = true;
      }
      const dampingMoved = this.controls ? this.controls.update() : false;
      if (dampingMoved) this._needsRender = true;
      if (this._needsRender) {
        this._needsRender = false;
        this._updateWallCutaways();
        this.selectionBox?.update();
        if (this.composer && this.store.ui.renderMode === 'render') {
          this.composer.render();
        } else {
          this.renderer.render(this.scene, this.camera);
        }
      }
      if (this._needsRender || this._camAnim || (this._doorTweens && this._doorTweens.size) || dampingMoved) {
        this._scheduleFrame();
      }
    }

    dispose() {
      this.isDisposed = true;
      if (this._ro) this._ro.disconnect();
      this._disposeGroup(this.measureGroup);
      this.measureReadout.remove();
      this.renderer.dispose();
    }
  }

  global.ADekoScene3D = ADekoScene3D;
})(window);
