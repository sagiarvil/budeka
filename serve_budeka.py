#!/usr/bin/env python3
"""BUDEKA Studio, on loopback or behind its HTTPS proxy."""
import argparse
import functools
import http.server
import socketserver
import webbrowser
import json
import os
import re
import threading
import studio_assets
import studio_cycles
from urllib.parse import urlsplit, parse_qs
from prepare_studio_pro import available, prepare
from pathlib import Path
from backend import server as team

ROOT = Path(__file__).resolve().parent

class StudioHandler(http.server.SimpleHTTPRequestHandler):
    def _asset_json(self,code,data):
        raw=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(code);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
    def request_origin(self):
        host=self.headers.get('Host','')
        if host in (f'127.0.0.1:{self.server.server_address[1]}',f'localhost:{self.server.server_address[1]}'):
            return 'http://'+host
        return None
    def send_asset_file(self,path,content_type):
        try:
            with path.open('rb') as source:
                self.send_response(200);self.send_header('Content-Type',content_type)
                self.send_header('Content-Length',str(os.fstat(source.fileno()).st_size));self.end_headers()
                if self.command!='HEAD':self.copyfile(source,self.wfile)
        except (BrokenPipeError,ConnectionResetError):
            return
    def do_GET(self):
        if not self.request_origin():return self._asset_json(403,{'error':'BUDEKA adresi geçersiz'})
        path=urlsplit(self.path).path
        if path=='/api/render/status':return self._asset_json(200,{'cycles':bool(studio_cycles.executable())})
        if path=='/api/assets/catalog':
            try:return self._asset_json(200,{'rows':studio_assets.catalogue()})
            except Exception as e:return self._asset_json(503,{'error':str(e)})
        if path.startswith('/api/assets/model/'):
            try:
                p=studio_assets.model_path(path.rsplit('/',1)[-1])
                return self.send_asset_file(p,'model/gltf-binary')
            except (ValueError,FileNotFoundError):self._asset_json(404,{'error':'Yerel model bulunamadı'})
            return
        super().do_GET()
    def do_POST(self):
        origin=self.request_origin()
        if not origin or self.headers.get('Origin')!=origin:
            return self._asset_json(403,{'error':'Aynı kaynak gerekli'})
        path=urlsplit(self.path).path
        if path=='/api/cad/convert-dwg':
            import shutil, subprocess, tempfile
            try:
                n=int(self.headers.get('Content-Length','0'))
            except ValueError:
                return self._asset_json(400,{'error':'DWG boyutu geçersiz'})
            if not 16<=n<=50*1024*1024:return self._asset_json(400,{'error':'DWG boyutu geçersiz'})
            raw_dwg=self.rfile.read(n)
            dwg2dxf_bin=shutil.which('dwg2dxf')
            if dwg2dxf_bin:
                with tempfile.TemporaryDirectory() as td:
                    in_p=Path(td)/'input.dwg';out_p=Path(td)/'input.dxf'
                    in_p.write_bytes(raw_dwg)
                    subprocess.run([dwg2dxf_bin,'-o',str(out_p),str(in_p)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=25,check=False)
                    if out_p.is_file():
                        return self._asset_json(200,{'ok':True,'engine':'libredwg','dxf':out_p.read_text(encoding='latin1',errors='ignore')})
                return self._asset_json(422,{'error':'DWG dosyası DXF formatına çevrilemedi'})
            return self._asset_json(501,{'error':'Sunucuda libreDWG (apt install libredwg-tools) kurulu değil'})
        if path=='/api/render/cycles':
            if self.headers.get('Content-Type')!='model/gltf-binary':return self._asset_json(415,{'error':'GLB gerekli'})
            try:
                n=int(self.headers.get('Content-Length','0'))
                if not 28<=n<=studio_cycles.MAX_BYTES:raise ValueError('Sahne boyutu sınırı')
                q=parse_qs(urlsplit(self.path).query);w,h,s=(int(q[k][0]) for k in ('width','height','samples'))
                png=studio_cycles.render(self.rfile.read(n),w,h,s)
                self.send_response(200);self.send_header('Content-Type','image/png');self.send_header('Content-Length',str(len(png)));self.end_headers();self.wfile.write(png);return
            except Exception as e:return self._asset_json(400,{'error':str(e)})
        if path=='/api/ai/plan-from-image':
            if self.headers.get('Content-Type','').split(';')[0]!='application/json':
                return self._asset_json(415,{'error':'JSON gerekli'})
            try:
                n=int(self.headers.get('Content-Length','0'))
                if not 16<=n<=12*1024*1024:return self._asset_json(400,{'error':'Görsel boyutu sınırı'})
                body=json.loads(self.rfile.read(n))
                data_url=str(body.get('imageDataUrl') or '')
                if ';base64,' not in data_url:return self._asset_json(400,{'error':'Base64 görsel gerekli'})
                header_part,b64_part=data_url.split(';base64,',1)
                mime=header_part.replace('data:','') or 'image/jpeg'
                gemini_key=os.environ.get('GEMINI_API_KEY','').strip()
                openai_key=os.environ.get('OPENAI_API_KEY','').strip()
                if not gemini_key and not openai_key:
                    return self._asset_json(200,{'ok':False,'fallback':True,'reason':'vision_key_missing'})
                import urllib.request
                user_hint=str(body.get('userHint') or '').strip()[:300]
                prompt_txt=(
                    'Bu bir mimari oda krokisi, şantiye fotoğrafı, teknik çizim, özel mobilya/stand/istasyon veya PDF planıdır. '
                    'Kullanıcı notu: '+(user_hint or 'yok')+'. '
                    'Sadece geçerli JSON döndür: '
                    '{"kind":"furniture"|"room",'
                    '"title":"kısa Türkçe başlık",'
                    '"roomType":"kitchen"|"bath"|"bedroom"|"kids"|"living"|"empty",'
                    '"widthCm": sayı, "depthCm": sayı, "heightCm": sayı, '
                    '"shape": "rect"|"l_shape", '
                    '"backPanel": {"hCm": sayı, "colorHex": "#RRGGBB"} | null, '
                    '"modules":[{"name":"kısa Türkçe ad","wCm":sayı,"dCm":sayı,"hCm":sayı,"zCm":sayı,"xCm":sayı,"doors":sayı,"drawers":sayı,"colorHex":"#RRGGBB","bodyHex":"#RRGGBB"}], '
                    '"openings":[{"type":"door"|"window","widthCm": sayı}], '
                    '"notes": "kısa Türkçe özet"}. '
                    'Önemli: Fotoğraf 90°, 180° veya 270° yan/döndürülmüş olabilir! Önce çizimdeki yazı yönüne ve mobilya ergonomisine bakarak yatay/dikey ekseni zihninde düzelt. '
                    'Bir tezgâh, kahve köşesi, mutfak alt dolabı veya konsolda yükseklik normalde 75–110 cm (en fazla 220 cm boy dolap), genişlik ise 80–400 cm arasındadır. '
                    '250–400 cm gibi bir ölçü dikeyde görünüyorsa fotoğraf yan çekilmiştir: bu ölçü widthCm, 80–110 cm ise heightCm olmalıdır. '
                    'Çizimdeki her dikey bölmeyi/gözü soldan sağa modules listesine ayrı modül olarak xCm ile ekle (ör. 320 cm = 4×80 cm). '
                    'Üstte yatay çekmece bandı varsa drawers alanını 1 yap. Arka pano yoksa backPanel=null döndür. '
                    'Çizim beyaz kâğıda kalemle çizilmiş renksiz bir krokiyse colorHex/bodyHex için ASLA #FFFFFF/#F5F5F5 verme; kapakların, bölmelerin ve kulpların ayrışması için kontrastlı malzeme renkleri seç (ör. kapak #B08968 veya #52606D, gövde #2F3437). '
                    'Ölçü okunamıyorsa makul standart ölçü tahmini ver (ör. 320x60x90 veya 360x280x270).'
                )
                if gemini_key:
                    payload=json.dumps({
                        'contents':[{'parts':[
                            {'text':prompt_txt},
                            {'inline_data':{'mime_type':mime,'data':b64_part}}
                        ]}],
                        'generationConfig':{'response_mime_type':'application/json'}
                    }).encode('utf-8')
                    out=None; last_err=None
                    for g_model in ('gemini-3.5-flash-lite','gemini-3.8-flash'):
                        try:
                            req=urllib.request.Request(
                                f'https://generativelanguage.googleapis.com/v1beta/models/{g_model}:generateContent?key={gemini_key}',
                                data=payload,headers={'Content-Type':'application/json'},method='POST'
                            )
                            with urllib.request.urlopen(req,timeout=25) as resp:
                                out=json.loads(resp.read().decode('utf-8'))
                            break
                        except Exception as ge:
                            last_err=ge
                    if out is None:raise last_err or RuntimeError('Gemini Vision hatası')
                    txt=out['candidates'][0]['content']['parts'][0]['text']
                    parsed=self._normalize_vision_plan(json.loads(txt))
                    return self._asset_json(200,{'ok':True,'engine':'gemini-vision','plan':parsed})
                payload=json.dumps({
                    'model':'gpt-4o-mini',
                    'messages':[{'role':'user','content':[
                        {'type':'text','text':prompt_txt},
                        {'type':'image_url','image_url':{'url':data_url}}
                    ]}],
                    'response_format':{'type':'json_object'}
                }).encode('utf-8')
                req=urllib.request.Request(
                    'https://api.openai.com/v1/chat/completions',
                    data=payload,headers={'Content-Type':'application/json','Authorization':f'Bearer {openai_key}'},method='POST'
                )
                with urllib.request.urlopen(req,timeout=25) as resp:
                    out=json.loads(resp.read().decode('utf-8'))
                txt=out['choices'][0]['message']['content']
                parsed=self._normalize_vision_plan(json.loads(txt))
                return self._asset_json(200,{'ok':True,'engine':'openai-vision','plan':parsed})
            except Exception as e:
                return self._asset_json(200,{'ok':False,'fallback':True,'reason':str(e)})
        if path not in ('/api/assets/install','/api/assets/catalog'):return self._asset_json(404,{'error':'İşlem yok'})
        if self.headers.get('Content-Type','').split(';')[0]!='application/json':
            return self._asset_json(415,{'error':'JSON gerekli'})
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=4096:raise ValueError('İstek boyutu')
            body=json.loads(self.rfile.read(n))
            if path.endswith('/install'):return self._asset_json(200,studio_assets.install(body['id']))
            return self._asset_json(200,{'rows':studio_assets.catalogue(refresh=True)})
        except Exception as e:return self._asset_json(400,{'error':str(e)})
    def _normalize_vision_plan(self, parsed):
        if not isinstance(parsed, dict) or parsed.get('kind') != 'furniture':
            return parsed
        w_cm = float(parsed.get('widthCm') or 0)
        h_cm = float(parsed.get('heightCm') or 0)
        d_cm = float(parsed.get('depthCm') or 60)
        if h_cm >= 240 and 50 <= w_cm <= 135:
            parsed['widthCm'] = round(h_cm)
            parsed['heightCm'] = round(w_cm)
            w_cm, h_cm = parsed['widthCm'], parsed['heightCm']
            bp = parsed.get('backPanel')
            if isinstance(bp, dict) and float(bp.get('hCm') or 0) >= 200:
                parsed['backPanel'] = None
            new_mods = []
            cur_x = 0.0
            for m in (parsed.get('modules') or []):
                if isinstance(m, dict):
                    mw, mh = float(m.get('wCm') or 0), float(m.get('hCm') or 0)
                    if mh >= 200 and 50 <= mw <= 135:
                        m['wCm'] = round(mh)
                        m['hCm'] = round(mw)
                    m['xCm'] = round(cur_x)
                    cur_x += float(m.get('wCm') or 0)
                    new_mods.append(m)
            parsed['modules'] = new_mods
            parsed['notes'] = (str(parsed.get('notes') or '') + ' (Yan çekilmiş çizim otomatik 90° düzeltildi.)').strip()
        mods = parsed.get('modules') or []
        if w_cm >= 160 and h_cm <= 120 and len(mods) == 1 and float(mods[0].get('wCm') or 0) >= w_cm * 0.85:
            bays = max(2, min(6, round(w_cm / 80.0)))
            bay_w = round(w_cm / bays, 1)
            base_col = mods[0].get('colorHex') or '#4B5563'
            body_col = mods[0].get('bodyHex') or '#2F3437'
            parsed['modules'] = [
                {
                    'name': f'Bölme {i + 1}',
                    'wCm': bay_w,
                    'dCm': d_cm,
                    'hCm': max(68, h_cm - 12),
                    'zCm': 12,
                    'xCm': round(i * bay_w, 1),
                    'doors': 1,
                    'drawers': 1 if int(mods[0].get('drawers') or 0) > 0 else 0,
                    'colorHex': base_col,
                    'bodyHex': body_col
                }
                for i in range(bays)
            ]
        # Prevent white-on-white washout from pencil/pen sketches on white paper
        def _is_too_light(hx):
            s = str(hx or '').strip().lstrip('#')
            if len(s) != 6:
                return True
            try:
                r, g, b = int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16)
                return (0.299 * r + 0.587 * g + 0.114 * b) > 222
            except ValueError:
                return True
        for m in (parsed.get('modules') or []):
            if isinstance(m, dict):
                if _is_too_light(m.get('colorHex')) and _is_too_light(m.get('bodyHex')):
                    m['colorHex'] = '#B08968'
                    m['bodyHex'] = '#2F3437'
                elif _is_too_light(m.get('bodyHex')):
                    m['bodyHex'] = '#374151'
        bp = parsed.get('backPanel')
        if isinstance(bp, dict) and _is_too_light(bp.get('colorHex')):
            bp['colorHex'] = '#262B31'
        return parsed

    def translate_path(self,path):
        if urlsplit(path).path=='/vendor/three-bundle.js' and available():
            return str(ROOT/'vendor'/'three-pro-bundle.js')
        return super().translate_path(path)
    def end_headers(self):
        self.send_header('Cache-Control','no-cache, must-revalidate')
        super().end_headers()

def https_origin(value):
    parsed = urlsplit(value)
    if (parsed.scheme != 'https' or not parsed.hostname or parsed.username is not None or
            parsed.password is not None or parsed.path not in ('', '/') or parsed.query or parsed.fragment or
            not re.fullmatch(r'[a-z0-9][a-z0-9.-]*', parsed.hostname)):
        raise ValueError('BUDEKA_PUBLIC_ORIGIN geçerli bir HTTPS adresi olmalı')
    port = parsed.port
    return 'https://' + parsed.hostname + (f':{port}' if port not in (None, 443) else '')


class HostedStudioHandler(StudioHandler, team.BudekaHandler):
    """Expose the studio and team API on the same public origin."""
    login_slots = threading.BoundedSemaphore(4)
    render_slots = threading.BoundedSemaphore(1)
    dwg_slots = threading.BoundedSemaphore(2)
    public_files = re.compile(
        r'/(?:src/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.(?:css|js)'
        r'|assets/(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.(?:png|glb))'
    )
    thumbnail = re.compile(r'/asset_cache/([A-Za-z0-9_-]{1,100})\.png')
    shared_routes = {'/api/login', '/api/logout', '/api/me', '/api/projects'}

    def setup(self):
        super().setup()
        self.connection.settimeout(30)

    def request_origin(self):
        origin = self.server.public_origin
        authority = urlsplit(origin).netloc
        if self.headers.get('Host', '').lower() == authority:
            return origin
        return None

    def log_message(self, *_):
        pass

    def read_public(self, path):
        if path in ('/', '/index.html', '/manifest.webmanifest', '/sw.js', '/vendor/three-bundle.js') or self.public_files.fullmatch(path):
            if self.command == 'HEAD':
                super().do_HEAD()
            else:
                http.server.SimpleHTTPRequestHandler.do_GET(self)
            return True
        match = self.thumbnail.fullmatch(path)
        if match:
            try:
                self.send_asset_file(studio_assets.CACHE / (match[1] + '.png'), 'image/png')
            except FileNotFoundError:
                self.send_error(404)
            return True
        return False

    def do_GET(self):
        if not self.request_origin():
            return self._asset_json(403, {'error':'BUDEKA adresi geçersiz'})
        path = urlsplit(self.path).path
        if self.read_public(path):
            return
        if path == '/api/health':
            return self._asset_json(200, {
                'ok': True, 'mode': 'web', 'release': os.environ.get('BUDEKA_RELEASE', 'local'),
                'renderer': bool(studio_cycles.executable()),
            })
        if path == '/api/render/status':
            return self._asset_json(200, {'cycles':bool(studio_cycles.executable()), 'loginRequired':True})
        if path == '/api/assets/catalog' or path.startswith('/api/assets/model/'):
            return super().do_GET()
        if path in self.shared_routes or path.startswith('/api/projects/'):
            return self.dispatch('GET')
        self.send_error(404)

    def do_HEAD(self):
        if not self.request_origin():
            return self.send_error(403)
        if not self.read_public(urlsplit(self.path).path):
            self.send_error(404)

    def do_POST(self):
        origin = self.request_origin()
        if not origin or self.headers.get('Origin') != origin:
            return self._asset_json(403, {'error':'Aynı kaynak gerekli'})
        path = urlsplit(self.path).path
        if path == '/api/login':
            if not self.login_slots.acquire(blocking=False):
                return self._asset_json(429, {'error':'Giriş işlemi yoğun. Biraz sonra tekrar deneyin.'})
            try:
                return self.dispatch('POST')
            finally:
                self.login_slots.release()
        if path in self.shared_routes or path.startswith('/api/projects/'):
            return self.dispatch('POST')
        if path == '/api/ai/plan-from-image':
            if not (os.environ.get('GEMINI_API_KEY', '').strip() or os.environ.get('OPENAI_API_KEY', '').strip()):
                return self._asset_json(200, {'ok': False, 'fallback': True, 'reason': 'vision_key_missing'})
            import time as _t
            now_ts = _t.monotonic()
            ip = (self.headers.get('X-Forwarded-For') or self.client_address[0] or 'local').split(',')[0].strip()
            hits = getattr(self.server, '_ai_hits', None)
            if hits is None:
                hits = {}
                self.server._ai_hits = hits
            window = [t for t in hits.get(ip, []) if now_ts - t < 60.0]
            if len(window) >= 12:
                return self._asset_json(429, {'ok': False, 'fallback': True, 'reason': 'rate_limit', 'error': 'Dakikada en fazla 12 çizim okutabilirsiniz.'})
            window.append(now_ts)
            hits[ip] = window
            return super().do_POST()
        if path in ('/api/cad/convert-dwg', '/api/render/cycles', '/api/assets/install', '/api/assets/catalog'):
            try:
                with team.db() as connection:
                    self.user(connection)
            except team.APIError as exc:
                return self._asset_json(exc.code, {'error':'Projeler menüsünden merkezi oturum açın.'})
            if path == '/api/cad/convert-dwg':
                if not self.dwg_slots.acquire(blocking=False):
                    return self._asset_json(429, {'error':'Başka bir DWG dönüşümü sürüyor'})
                try:
                    return super().do_POST()
                finally:
                    self.dwg_slots.release()
            if path != '/api/render/cycles':
                return super().do_POST()
            if not self.render_slots.acquire(blocking=False):
                return self._asset_json(429, {'error':'Başka bir Cycles render işlemi sürüyor'})
            try:
                return super().do_POST()
            finally:
                self.render_slots.release()
        return self._asset_json(404, {'error':'İşlem yok'})


class LocalServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--port",type=int,default=8765)
    parser.add_argument("--bind",default="127.0.0.1",choices=("127.0.0.1","0.0.0.0"))
    parser.add_argument("--no-browser",action="store_true")
    parser.add_argument("--prepare-pro",action="store_true",help="Install pinned optional GLB/path tracing packages and build the offline bundle")
    parser.add_argument("--install-all-models",action="store_true",help="Download and verify every one of the 505 source GLBs before launch")
    args=parser.parse_args()
    public_url=os.environ.get('BUDEKA_PUBLIC_ORIGIN')
    try:
        origin=https_origin(public_url) if public_url else None
    except ValueError as exc:
        parser.error(str(exc))
    if not origin and args.bind!='127.0.0.1':
        parser.error('Dış dinleme için BUDEKA_PUBLIC_ORIGIN gerekli')
    if args.install_all_models:
        report=studio_assets.install_many("all",4,lambda s:print(s,flush=True))
        print(f'Doğrulanmış dosya: {report["downloaded"]}/505; kullanıma hazır: {report["installed"]}',flush=True)
        if report["installed"]!=505:raise SystemExit("505 model kurulumu eksik; aynı komutu yeniden çalıştırın.")
    if args.prepare_pro or not available():
        try:
            prepare()
        except Exception as exc:
            raise SystemExit(f'Pro kütüphaneleri yüklenemedi: {exc}. Node.js/npm ve ağ bağlantısını kontrol edin.') from exc
    print("Pro GPU/GLB:", "hazır" if available() else "kurulu değil (python3 serve_budeka.py --prepare-pro)",flush=True)
    if origin:
        team.init_db()
    handler=functools.partial(HostedStudioHandler if origin else StudioHandler,directory=str(ROOT))
    try:
        server=LocalServer((args.bind,args.port),handler)
    except OSError as exc:
        raise SystemExit(f"BUDEKA port {args.port} kullanılamıyor: {exc}. Rastgele port açılmadı; önce mevcut sunucuyu kontrol edin.")
    with server:
        server.public_origin=origin
        url=origin or f"http://127.0.0.1:{args.port}/index.html"
        print(f"BUDEKA Studio: {url}",flush=True)
        if not args.no_browser and not origin:
            webbrowser.open(url)
        try: server.serve_forever()
        except KeyboardInterrupt: print("\nKapatıldı.")

if __name__=="__main__": main()
