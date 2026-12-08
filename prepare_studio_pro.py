#!/usr/bin/env python3
"""Build an optional offline GPU and GLB bundle without modifying tracked files."""
import hashlib
import json
import os
import shutil
import subprocess
from pathlib import Path

ROOT=Path(__file__).resolve().parent
TARGET=ROOT/'vendor'/'three-pro-bundle.js'
STAMP=ROOT/'vendor'/'three-pro-bundle.stamp'
PACKAGES=['three-gpu-pathtracer@0.0.28','three@0.187.0','three-mesh-bvh@0.9.18','xatlas-web@0.1.0']

def fingerprint():
    h=hashlib.sha256()
    for path in ['package.json','package-lock.json','vendor/entry.js','vendor/pro-entry.js']:
        h.update((ROOT/path).read_bytes())
    h.update(json.dumps(PACKAGES).encode())
    return h.hexdigest()

def available():
    try:
        return TARGET.is_file() and TARGET.stat().st_size>100000 and STAMP.read_text().strip()==fingerprint()
    except OSError:
        return False

def prepare():
    if available():
        print('BUDEKA Pro bundle ready.')
        return
    npm=shutil.which('npm.cmd' if os.name=='nt' else 'npm')
    if not npm:
        raise RuntimeError('Node.js / npm gerekli. Önce Node.js kurun.')
    subprocess.run([npm,'ci','--no-audit','--no-fund'],cwd=ROOT,check=True)
    subprocess.run([npm,'install','--no-save','--package-lock=false','--no-audit','--no-fund',*PACKAGES],cwd=ROOT,check=True)
    exe=ROOT/'node_modules'/'esbuild'/'bin'/'esbuild'
    temp=TARGET.with_suffix('.tmp.js')
    try:
        subprocess.run([shutil.which('node') or 'node',str(exe),'vendor/pro-entry.js','--bundle','--minify','--format=iife','--outfile='+str(temp)],cwd=ROOT,check=True)
        if temp.stat().st_size<100000:
            raise RuntimeError('Pro paket boyutu doğrulanamadı')
        temp.replace(TARGET)
        STAMP.write_text(fingerprint())
    finally:
        if temp.exists(): temp.unlink()

if __name__=='__main__':prepare()
