#!/usr/bin/env python3
"""BUDEKA CAD/CAM — Yerel Web Sunucu & Tarayıcı Başlatıcı"""
import functools
import http.server
import socketserver
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def main():
    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT))
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        url = f"http://127.0.0.1:{port}/index.html"
        print(f"BUDEKA CAD/CAM çalışıyor: {url}")
        webbrowser.open(url)
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nKapatıldı.")


if __name__ == "__main__":
    main()
