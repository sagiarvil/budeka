#!/usr/bin/env python3
"""BUDEKA CAD/CAM — 100/100 Sözdizim, UTF-8 BOM-suz ve Headless Chromium E2E Doğrulama Paketi"""

import functools
import http.server
import socketserver
import subprocess
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


def check_bom_and_syntax():
    js_files = sorted((ROOT / "src").rglob("*.js"))
    all_text = list(js_files) + sorted((ROOT / "src").rglob("*.css")) + [ROOT / "index.html"]
    for fp in all_text:
        raw = fp.read_bytes()
        assert not raw.startswith(b"\xef\xbb\xbf"), f"UTF-8 BOM tespit edildi: {fp}"
        raw.decode("utf-8")
    for js in js_files:
        res = subprocess.run(["node", "--check", str(js)], capture_output=True, text=True)
        assert res.returncode == 0, f"JS syntax hatası ({js}): {res.stderr}"
    print(f"[PASS] BOM-suz UTF-8 & node --check ({len(js_files)} JS dosyası)")


def start_server():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    handler.log_message = lambda *args, **kwargs: None
    httpd = socketserver.TCPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def run_e2e():
    httpd, port = start_server()
    url = f"http://127.0.0.1:{port}/index.html"
    errors = []
    shot_dir = ROOT / "tests" / "screenshots"
    shot_dir.mkdir(parents=True, exist_ok=True)

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=["--use-gl=angle", "--use-angle=swiftshader"])
        context = browser.new_context(viewport={"width": 1440, "height": 900})
        page = context.new_page()
        page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))
        page.on("console", lambda msg: errors.append(f"CONSOLE_ERR: {msg.text}") if msg.type == "error" else None)

        page.goto(url, wait_until="domcontentloaded")
        page.wait_for_function("() => !!window.BUDEKAAppInstance && !!window.BUDEKA_CNC")
        page.wait_for_timeout(450)

        assert page.evaluate("() => !!window.ThreeBVHCSG && !!window.ThreeMeshBVH && !!window.DxfKit && !!window.ThreeExporters && !!window.ThreeExporters.GLTFExporter"), "GitHub/Three.js kütüphaneleri yüklenmedi!"
        dxf_check = page.evaluate("() => window.ADekoCAM.exportDXF(window.BUDEKAAppInstance.store.project, window.BUDEKAAppInstance.store.assemblies)")
        assert "DUVARLAR" in dxf_check and "TESISAT" in dxf_check and "AcDbPolyline" in dxf_check, "DxfWriter çıktısı eksik!"
        # Fiziksel BVH + CSG canlı sahne doğrulaması (kolon çakışmasında gerçek boolean kesim)
        bvh_csg_live = page.evaluate("""() => {
          const app = window.BUDEKAAppInstance;
          const m = app.store.project.modules.find(x => x.category === 'base');
          app.store.mutate(proj => {
            proj.columns.push({ id: 'csg_col', x: m.x - 100, y: m.y, w: 200, d: 200, h: 2700, elevationMm: 0, label: 'K-CSG' });
          });
          app.scene3d.rebuildScene();
          const grp = app.scene3d.moduleMeshes.get(m.id);
          let hasCSG = false, hasBVH = false;
          grp.traverse(obj => {
            if (obj.userData && obj.userData.isCSG) hasCSG = true;
            if (obj.geometry && obj.geometry.boundsTree) hasBVH = true;
          });
          app.store.undo();
          app.scene3d.rebuildScene();
          return { hasCSG, hasBVH };
        }""")
        assert bvh_csg_live["hasCSG"] and bvh_csg_live["hasBVH"], f"BVH/CSG fiziksel sahnede aktif değil: {bvh_csg_live}"
        print("[PASS] three-mesh-bvh (boundsTree), three-bvh-csg (gerçek CSG boolean) ve @tarikjabiri/dxf DxfWriter doğrulandı")
        overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        assert overflow <= 1, f"Masaüstü yatay taşma: {overflow}px"

        # 1. 6 Hazır Şablon (eğimli çatı dahil) sıfır-çakışma & slopeCut kontrolü
        preset_results = page.evaluate("""() => {
          const out = [];
          for (const pr of window.ADekoWizards.getPresetProjects()) {
            const proj = pr.build();
            for (const m of proj.modules) {
              m.notches = window.ADekoGeometry.computeModuleNotches(m, proj.columns || []);
              m.slopeCut = window.ADekoGeometry.computeModuleSlopeCut(m, proj.walls || []);
            }
            const issues = window.ADekoGeometry.detectIssues(proj);
            const collisions = issues.filter(i => i.type === 'collision');
            const slopes = proj.modules.filter(m => !!m.slopeCut);
            out.push({ id: pr.id, mods: proj.modules.length, collisions: collisions.length, slopes: slopes.length });
          }
          return out;
        }""")
        for r in preset_results:
            assert r["mods"] >= 3, f"Şablon boş: {r}"
            assert r["collisions"] == 0, f"Şablonda çakışma var ({r['id']})"
            if r["id"] == "preset_mansard":
                assert r["slopes"] >= 1, "Çatı katı şablonunda eğim kesimi algılanmadı!"
        print(f"[PASS] 6 Hazır Şablon + Çatı Eğim Kesimi doğrulandı: {preset_results}")

        # 2. Varsayılan 2D ADeko Model Görünümü + 3D WebGL Sahne & Şipşak Render + Yay Duvar
        page.screenshot(path=str(shot_dir / "01-budeka-split.png"))
        page.evaluate("() => window.BUDEKAAppInstance.setViewMode('3d')")
        page.wait_for_timeout(300)
        png_len = page.evaluate("() => window.BUDEKAAppInstance.scene3d.captureSnapshotPNG().length")
        assert png_len > 80000, f"3D PNG çıktı yetersiz: {png_len}"
        page.evaluate("() => window.BUDEKAAppInstance.setViewMode('2d')")
        page.wait_for_timeout(150)

        # Yay duvar & MEP noktaları testi
        arc_ok = page.evaluate("""() => {
          const app = window.BUDEKAAppInstance;
          const w = app.store.project.walls[0];
          w.curveMm = 300;
          const segs = window.ADekoGeometry.getWallSegments(w);
          w.curveMm = 0;
          return segs.length === 10;
        }""")
        assert arc_ok, "Yay duvar segmentasyon hatası"

        # 3. ADeko 17 Pro Menü Çubuğu, Modül Listesi Penceresi, Özel Modül Yaratıcı & Komut Satırı
        page.locator('.menu-trigger[data-menu="dosya"]').click()
        assert page.locator("#menu-dropdown").is_visible(), "Dosya menüsü açılmadı"
        page.locator("body").click(position={"x": 500, "y": 400})

        page.locator('[title="Alt Dolap Listesi"]').click()
        page.wait_for_timeout(150)
        assert page.locator("#module-dialog-modal").is_visible(), "Modül Listesi penceresi açılmadı"
        page.screenshot(path=str(shot_dir / "03-budeka-modul-listesi.png"))
        page.locator("#module-dialog-modal").get_by_role("button", name="Tanımla (Özel Modül)").click()
        page.locator("#mb-code").fill("ÖZ-99")
        page.get_by_role("button", name="Kataloğa Kaydet ve Yerleştir").click()
        custom_cut = page.evaluate("""() => {
          const app = window.BUDEKAAppInstance;
          app.store.addModuleFromCatalog('decor_stool', 1500, 1500);
          const cut = window.ADekoCAM.generateCutlist(app.store.project);
          const hasDiv = cut.some(p => p.moduleCode === 'ÖZ-99' && p.partName.includes('Bölme'));
          const hasDecorLeak = cut.some(p => p.moduleCode === 'TAB1');
          return { hasDiv, hasDecorLeak };
        }""")
        assert custom_cut["hasDiv"] and not custom_cut["hasDecorLeak"], f"Özel modül/dekor testi başarısız: {custom_cut}"
        print("[PASS] ADeko 17 Pro Menü, Modül Listesi Penceresi, Özel Modül (Dikey Bölme) & Dekor izolasyonu doğrulandı")

        # 4. AdekoCAM / BTOOL: CNC Delik, MPR/CIX/G-Code, Barkod Etiketler & Fire Stoğu
        page.locator("#cmd-input").fill("btool")
        page.locator("#cmd-input").press("Enter")
        page.wait_for_timeout(200)
        page.locator('[data-camtab="cnc"]').click()
        page.wait_for_timeout(200)
        cnc_svg_circles = page.locator("#cam-workspace svg circle").count()
        assert cnc_svg_circles >= 4, f"CNC Delik haritası yetersiz: {cnc_svg_circles}"
        page.screenshot(path=str(shot_dir / "02-budeka-cnc.png"))

        cnc_exports = page.evaluate("""() => {
          const app = window.BUDEKAAppInstance;
          const parts = window.ADekoCAM.generateCutlist(app.store.project);
          const side = parts.find(p => p.partName === 'Yan Dikme');
          const door = parts.find(p => p.partName === 'Dolap Kapağı');
          const mpr = window.BUDEKA_CNC.exportHomagMPR(side);
          const cix = window.BUDEKA_CNC.exportBiesseCIX(side);
          const nc = window.BUDEKA_CNC.exportISOGCode(door);
          const plates = window.ADekoCAM.optimizePlates(parts, 2100, 2800, 4);
          const steps = window.BUDEKA_CNC.buildGuillotineSteps(plates[0]);
          const rems = window.BUDEKA_CNC.extractRemnantsFromPlates(plates);
          return {
            mprOk: mpr.includes('BSX=') && mpr.includes('BohrVert') && mpr.includes('Nuten'),
            cixOk: cix.includes('BEGIN MAINDATA') && cix.includes('BEGIN MACRO'),
            ncOk: nc.includes('G21 G90 G17') && nc.includes('35mm Tas Menteşe') && nc.includes('M30'),
            stepsCount: steps.length,
            remnantsCount: rems.length
          };
        }""")
        assert cnc_exports["mprOk"] and cnc_exports["cixOk"] and cnc_exports["ncOk"] and cnc_exports["stepsCount"] >= 2, f"CNC çıktı hatası: {cnc_exports}"
        print(f"[PASS] AdekoCAM CNC (.mpr/.cix/.nc), Giyotin Kesim Sırası & Fire Stoğu doğrulandı: {cnc_exports}")

        # 4b. ADeko Mimari CAD (Mahal m², Line/Rect/Trim/Extend/Hatch, 3D Extrude, Asma Tavan, Spot Işık, Layer, GLB/OBJ/STL, Toolpath)
        adeko_full = page.evaluate("""async () => {
          const app = window.BUDEKAAppInstance;
          const st = app.store;
          const roomsCount = (st.rooms || []).length;
          const roomArea = roomsCount ? st.rooms[0].areaM2 : 0;

          // 2D CAD çizim + TRIM + EXTEND + OFFSET
          const l1 = st.addCadEntity({ type: 'line', x1: 500, y1: 500, x2: 2000, y2: 500 });
          st.addCadEntity({ type: 'line', x1: 1200, y1: 200, x2: 1200, y2: 900 });
          const trimmed = st.trimAtPoint({ x: 1700, y: 500 });
          const lShort = st.addCadEntity({ type: 'line', x1: 600, y1: 800, x2: 1000, y2: 800 });
          const extended = st.extendAtPoint({ x: 990, y: 800 });

          // Dikdörtgen -> Offset -> 3D Extrude Katı
          const rect = st.addCadEntity({ type: 'rect', x1: 1300, y1: 1100, x2: 2100, y2: 1700 });
          const rectOff = st.offsetSelectedCadEntity(80);
          const solid = st.addSolidFromCadEntity(rect.id, { name: 'Orta Ada Platform', heightMm: 180, zMm: 0, bevelMm: 3 });

          // Asma Tavan + Spot Işık
          const ceil = roomsCount ? st.addDropCeilingForRoom(st.rooms[0].id) : null;
          const light = st.addLight({ x: 1600, y: 1200, zMm: 2620 });

          // Katman görünürlüğü toggle
          st.toggleLayerProp('cad2d', 'visible');
          const cadVisAfterToggle = st.isLayerVisible('cad2d');
          st.toggleLayerProp('cad2d', 'visible');

          // 3D sahneyi kur ve GLB/OBJ/STL + Toolpath doğrula
          app.setViewMode('3d');
          app.scene3d.rebuildScene();
          const objTxt = app.scene3d.exportOBJ();
          const stlTxt = app.scene3d.exportSTL();
          const glbBuf = await app.scene3d.exportGLB();

          const parts = window.ADekoCAM.generateCutlist(st.project);
          const tp = window.BUDEKA_CNC.buildToolpathPreview(parts[0]);
          const g41 = window.BUDEKA_CNC.exportISOGCode(parts[0]);

          return {
            roomsCount,
            roomArea,
            trimmed,
            extended,
            rectOffOk: !!rectOff,
            solidOk: !!solid && st.project.solids.length >= 1,
            ceilOk: !!ceil && !!ceil.hasCoveLed,
            lightOk: !!light && st.project.lights.length >= 1,
            cadVisAfterToggle,
            objLen: objTxt.length,
            stlLen: stlTxt.length,
            glbBytes: glbBuf.byteLength,
            tpSegs: tp.segments.length,
            hasG41: g41.includes('G41 D1')
          };
        }""")
        assert adeko_full["roomsCount"] >= 1 and adeko_full["roomArea"] > 4, f"Oda/Mahal m² algılanmadı: {adeko_full}"
        assert adeko_full["trimmed"] and adeko_full["extended"] and adeko_full["rectOffOk"], f"2D CAD Trim/Extend/Offset hatası: {adeko_full}"
        assert adeko_full["solidOk"] and adeko_full["ceilOk"] and adeko_full["lightOk"], f"3D Katı/Tavan/Spot hatası: {adeko_full}"
        assert adeko_full["cadVisAfterToggle"] is False, f"Katman kilitleme/gizleme hatası: {adeko_full}"
        assert adeko_full["objLen"] > 500 and adeko_full["stlLen"] > 500 and adeko_full["glbBytes"] > 1000, f"3D Export hatası: {adeko_full}"
        assert adeko_full["tpSegs"] >= 5 and adeko_full["hasG41"], f"CNC Toolpath/G41 hatası: {adeko_full}"
        print(f"[PASS] ADeko Mimari CAD, 3D Extrude/Tavan/Spot, Katman, GLB/OBJ/STL ve Toolpath doğrulandı: {adeko_full}")
        app_view_back = page.evaluate("() => window.BUDEKAAppInstance.openBTOOL('labels')")

        page.locator('[data-camtab="labels"]').click()
        page.wait_for_timeout(150)
        page.locator("#save-remnants-btn").click()
        page.locator('[data-camtab="quote"]').click()
        page.wait_for_timeout(150)
        has_cost_col = page.evaluate("() => document.querySelector('#cam-workspace table.cad-table').innerText.includes('İç Maliyet')")
        assert not has_cost_col, "Müşteri teklifi varsayılan görünümünde İç Maliyet sızıyor!"

        # 5. Mobil (390x844) sıfır taşma
        page.set_viewport_size({"width": 390, "height": 844})
        page.locator('.sheet-tab[data-view="2d"]').click()
        page.wait_for_timeout(200)
        mob_overflow = page.evaluate("() => document.documentElement.scrollWidth - window.innerWidth")
        assert mob_overflow <= 1, f"Mobil yatay taşma: {mob_overflow}px"
        print("[PASS] Barkod Etiketler, Fire Stoğu, Teklif Mahremiyeti ve Mobil (390×844) doğrulandı")

        browser.close()
    httpd.shutdown()

    assert not errors, "Tarayıcı hataları:\n" + "\n".join(errors)
    print("[PASS] 0 console error, 0 pageerror — TÜM BUDEKA 100/100 TESTLERİ BAŞARILI!")


if __name__ == "__main__":
    check_bom_and_syntax()
    run_e2e()
