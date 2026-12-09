"""Local native Cycles renderer. Accepts only self-contained binary glTF."""
import json, os, shutil, struct, subprocess, tempfile, threading
from pathlib import Path
ROOT=Path(__file__).resolve().parent
LOCK=threading.Lock()
MAX_BYTES=64*1024*1024
def executable():
    candidates=[os.environ.get('BUDEKA_BLENDER'),shutil.which('blender'),'/Applications/Blender.app/Contents/MacOS/Blender']
    if os.name=='nt':
        candidates.extend(str(p) for p in sorted(Path(os.environ.get('ProgramFiles','C:/Program Files')).glob('Blender Foundation/Blender */blender.exe'),reverse=True))
    return next((str(Path(p).resolve()) for p in candidates if p and Path(p).is_file()),None)
def validate(raw):
    if not 28<=len(raw)<=MAX_BYTES:raise ValueError('Sahne boyutu geçersiz')
    magic,version,total,size,kind=struct.unpack_from('<IIIII',raw)
    if magic!=0x46546c67 or version!=2 or total!=len(raw) or kind!=0x4e4f534a or size>8*1024*1024 or size+28>len(raw):raise ValueError('Geçersiz GLB başlığı')
    doc=json.loads(raw[20:20+size])
    if doc.get('asset',{}).get('version')!='2.0' or any('uri' in x for x in doc.get('buffers',[])+doc.get('images',[])):raise ValueError('Dış kaynak bağlantısı olan sahne reddedildi')
    if not doc.get('meshes') or not doc.get('cameras') or len(doc.get('nodes',[]))>20000:raise ValueError('Kamera / geometri eksik veya sahne çok büyük')
    binary_size,binary_kind=struct.unpack_from('<II',raw,20+size)
    if binary_kind!=0x004e4942 or binary_size+28+size!=len(raw):raise ValueError('Geçersiz GLB veri bölümü')
    return doc
def render(raw,width,height,samples):
    if (width,height) not in {(320,180),(1280,720),(1920,1080),(3840,2160)} or samples not in {8,32,64,128,256}:raise ValueError('Geçersiz render ayarı')
    validate(raw)
    blender=executable()
    if not blender:raise RuntimeError('Blender kurulu değil. https://www.blender.org/download/ adresinden kurun.')
    if not LOCK.acquire(False):raise RuntimeError('Başka bir Cycles render işlemi sürüyor')
    try:
        with tempfile.TemporaryDirectory(prefix='budeka-cycles-') as d:
            source=Path(d)/'scene.glb';target=Path(d)/'render.png';log=Path(d)/'render.log'
            source.write_bytes(raw)
            env=os.environ.copy()
            for key in ('PYTHONHOME','PYTHONPATH','PYTHONUSERBASE'):env.pop(key,None)
            if os.name!='nt' and Path(blender).parent==Path('/usr/bin'):
                env.pop('LD_LIBRARY_PATH',None)
                env['PATH']=os.defpath
            with log.open('wb') as out:
                r=subprocess.run([blender,'--background','--factory-startup','--disable-autoexec','--python-exit-code','1','--python',str(ROOT/'studio_cycles_worker.py'),'--',str(source),str(target),str(width),str(height),str(samples)],stdout=out,stderr=subprocess.STDOUT,timeout=1800,env=env)
            if r.returncode or not target.is_file():
                tail=log.read_bytes()[-3000:].decode('utf-8','replace')
                raise RuntimeError('Cycles render başarısız: '+tail)
            png=target.read_bytes()
            if len(png)<100 or png[:8]!=b'\x89PNG\r\n\x1a\n' or struct.unpack_from('>II',png,16)!=(width,height):raise RuntimeError('Geçersiz Cycles PNG çıktısı')
            return png
    finally:LOCK.release()
