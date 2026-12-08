#!/usr/bin/env python3
"""BUDEKA Studio: fixed loopback origin, no random-port fallback."""
import argparse
import functools
import http.server
import socketserver
import webbrowser
from urllib.parse import urlsplit
from prepare_studio_pro import available, prepare
from pathlib import Path

ROOT = Path(__file__).resolve().parent

class StudioHandler(http.server.SimpleHTTPRequestHandler):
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
    args=parser.parse_args()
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
