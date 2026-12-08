#!/usr/bin/env python3
"""BUDEKA Studio: fixed loopback origin, no random-port fallback."""
import argparse
import functools
import http.server
import socketserver
import webbrowser
import json
import studio_assets
import studio_cycles
from urllib.parse import urlsplit, parse_qs
from prepare_studio_pro import available, prepare
from pathlib import Path

ROOT = Path(__file__).resolve().parent

class StudioHandler(http.server.SimpleHTTPRequestHandler):
    def _asset_json(self,code,data):
        raw=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(code);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(raw)));self.end_headers();self.wfile.write(raw)
    def _local_host(self):
        host=self.headers.get('Host','')
        return host in (f'127.0.0.1:{self.server.server_address[1]}',f'localhost:{self.server.server_address[1]}')
    def do_GET(self):
        if not self._local_host():return self._asset_json(403,{'error':'Yerel sunucu adresi gerekli'})
        path=urlsplit(self.path).path
        if path=='/api/render/status':return self._asset_json(200,{'cycles':bool(studio_cycles.executable())})
        if path=='/api/assets/catalog':
            try:return self._asset_json(200,{'rows':studio_assets.catalogue()})
            except Exception as e:return self._asset_json(503,{'error':str(e)})
        if path.startswith('/api/assets/model/'):
            try:
                p=studio_assets.model_path(path.rsplit('/',1)[-1])
                self.send_response(200);self.send_header('Content-Type','model/gltf-binary');self.send_header('Content-Length',str(p.stat().st_size));self.end_headers()
                with p.open('rb') as source:self.copyfile(source,self.wfile)
            except (ValueError,FileNotFoundError):self._asset_json(404,{'error':'Yerel model bulunamadı'})
            return
        super().do_GET()
    def do_POST(self):
        if not self._local_host():return self._asset_json(403,{'error':'Yerel sunucu adresi gerekli'})
        path=urlsplit(self.path).path
        if path=='/api/render/cycles':
            if self.headers.get('Origin')!='http://'+self.headers.get('Host','') or self.headers.get('Content-Type')!='model/gltf-binary':return self._asset_json(403,{'error':'Aynı kaynak gerekli'})
            try:
                n=int(self.headers.get('Content-Length','0'))
                if not 28<=n<=studio_cycles.MAX_BYTES:raise ValueError('Sahne boyutu sınırı')
                q=parse_qs(urlsplit(self.path).query);w,h,s=(int(q[k][0]) for k in ('width','height','samples'))
                png=studio_cycles.render(self.rfile.read(n),w,h,s)
                self.send_response(200);self.send_header('Content-Type','image/png');self.send_header('Content-Length',str(len(png)));self.end_headers();self.wfile.write(png);return
            except Exception as e:return self._asset_json(400,{'error':str(e)})
        if path not in ('/api/assets/install','/api/assets/catalog'):return self._asset_json(404,{'error':'İşlem yok'})
        if self.headers.get('Origin')!='http://'+self.headers.get('Host','') or self.headers.get('Content-Type','').split(';')[0]!='application/json':
            return self._asset_json(403,{'error':'Aynı kaynak gerekli'})
        try:
            n=int(self.headers.get('Content-Length','0'))
            if not 0<n<=4096:raise ValueError('İstek boyutu')
            body=json.loads(self.rfile.read(n))
            if path.endswith('/install'):return self._asset_json(200,studio_assets.install(body['id']))
            return self._asset_json(200,{'rows':studio_assets.catalogue(refresh=True)})
        except Exception as e:return self._asset_json(400,{'error':str(e)})
    def translate_path(self,path):
        if urlsplit(path).path=='/vendor/three-bundle.js' and available():
            return str(ROOT/'vendor'/'three-pro-bundle.js')
        return super().translate_path(path)
    def end_headers(self):
        self.send_header('Cache-Control','no-cache')
        super().end_headers()

class LocalServer(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--port",type=int,default=8765)
    parser.add_argument("--no-browser",action="store_true")
    parser.add_argument("--prepare-pro",action="store_true",help="Install pinned optional GLB/path tracing packages and build the offline bundle")
    parser.add_argument("--install-all-models",action="store_true",help="Download and verify every one of the 505 source GLBs before launch")
    args=parser.parse_args()
    if args.install_all_models:
        report=studio_assets.install_many("all",4,lambda s:print(s,flush=True))
        print(f'Doğrulanmış dosya: {report["downloaded"]}/505; kullanıma hazır: {report["installed"]}',flush=True)
        if report["downloaded"]!=505:raise SystemExit("505 model kurulumu eksik; aynı komutu yeniden çalıştırın.")
    if args.prepare_pro or not available():
        try:
            prepare()
        except Exception as exc:
            raise SystemExit(f'Pro kütüphaneleri yüklenemedi: {exc}. Node.js/npm ve ağ bağlantısını kontrol edin.') from exc
    print("Pro GPU/GLB:", "hazır" if available() else "kurulu değil (python3 serve_budeka.py --prepare-pro)",flush=True)
    handler=functools.partial(StudioHandler,directory=str(ROOT))
    try:
        server=LocalServer(("127.0.0.1",args.port),handler)
    except OSError as exc:
        raise SystemExit(f"BUDEKA port {args.port} kullanılamıyor: {exc}. Rastgele port açılmadı; önce mevcut sunucuyu kontrol edin.")
    with server:
        url=f"http://127.0.0.1:{args.port}/index.html"
        print(f"BUDEKA Studio: {url}",flush=True)
        if not args.no_browser:
            webbrowser.open(url)
        try: server.serve_forever()
        except KeyboardInterrupt: print("\nKapatıldı.")

if __name__=="__main__": main()
