"""Poly Haven CC0 model cache. No external paths or arbitrary URLs accepted."""
import hashlib,json,re,struct,threading,time,urllib.request,urllib.parse,os,tempfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
CACHE=ROOT/'asset_cache'
MAX_MODEL=32*1024*1024
MAX_DISK=4*1024**3
ASSET_ID=re.compile(r'^[A-Za-z0-9_-]{1,100}$')
HASH=re.compile(r'^[a-f0-9]{64}$')
LOCK=threading.RLock()
HOSTS={'api.polyhaven.com','dl.polyhaven.org','dl.polyhaven.com','cdn.polyhaven.com'}
class Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        check_url(newurl)
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def check_url(url):
    u=urllib.parse.urlsplit(url)
    if u.scheme!='https' or u.hostname not in HOSTS or u.username or u.password or u.port not in (None,443):
        raise ValueError('Kaynak adresi izinli değil')
def fetch(url,limit,descriptor=None):
    check_url(url)
    with urllib.request.build_opener(Redirect()).open(urllib.request.Request(url,headers={'User-Agent':'BUDEKA-Studio/1.0 (asset library)','Accept':'*/*'}),timeout=30) as r:
        check_url(r.geturl())
        raw=r.read(limit+1)
    if len(raw)>limit:raise ValueError('Dosya boyutu sınırı')
    if descriptor:
        if descriptor.get('size') is not None and len(raw)!=descriptor['size']:raise ValueError('Dosya boyutu eşleşmedi')
        if descriptor.get('md5') and hashlib.md5(raw).hexdigest()!=descriptor['md5'].lower():raise ValueError('Kaynak dosya özeti eşleşmedi')
    return raw
def atomic(path,data):
    path.parent.mkdir(parents=True,exist_ok=True)
    fd,name=tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd,'wb') as f:f.write(data)
        os.replace(name,path)
    finally:
        if os.path.exists(name):os.unlink(name)
def catalogue(refresh=False):
    with LOCK:
        p=CACHE/'catalog.json'
        if refresh or not p.exists():
            try:
                data=json.loads(fetch('https://api.polyhaven.com/assets?type=models',16*1024**2))
                if not isinstance(data,dict):raise ValueError('Katalog biçimi değişti')
                result=[]
                for key,x in data.items():
                    if not ASSET_ID.fullmatch(key) or not isinstance(x,dict):continue
                    cats=x.get('categories') or x.get('category') or ''
                    if isinstance(cats,list):cats=' / '.join(map(str,cats))
                    tag=' '.join(map(str,x.get('tags') or []))
                    # Broad model library: keep all genuine models, allow category/search filters.
                    thumb=x.get('thumbnail_url','')
                    try:check_url(thumb)
                    except (ValueError,TypeError):thumb=''
                    result.append({'id':key,'name':str(x.get('name') or key),'category':str(cats),'tags':tag,'thumbnail':thumb,'source':'https://polyhaven.com/a/'+key,'license':'CC0','author':', '.join(x.get('authors',{})) if isinstance(x.get('authors'),dict) else ''})
                if not result:raise ValueError('Katalog boş')
                atomic(p,json.dumps(result,ensure_ascii=False).encode())
            except Exception:
                if not p.exists():raise
                if refresh:raise
        rows=json.loads(p.read_text(encoding='utf-8'))
        for x in rows:
            manifest=CACHE/(x['id']+'.json')
            if manifest.exists():
                try:
                    meta=json.loads(manifest.read_text());h=meta['hash']
                    if HASH.fullmatch(h) and (CACHE/(h+'.glb')).is_file():x['installed']=True;x['hash']=h
                except (ValueError,KeyError,TypeError):pass
        return rows
def pack_glb(doc,dependencies):
    if doc.get('asset',{}).get('version')!='2.0':raise ValueError('glTF 2.0 gerekli')
    if len(doc.get('nodes',[]))>6000:raise ValueError('Model düğüm sınırı')
    if any(x in ('KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu') for x in doc.get('extensionsRequired',[])):raise ValueError('Desteklenmeyen sıkıştırma')
    data=bytearray();offsets=[]
    def append(raw):
        while len(data)%4:data.append(0)
        start=len(data);data.extend(raw)
        if len(data)>MAX_MODEL:raise ValueError('Model 32 MB sınırını aşıyor')
        return start
    def dep(uri):
        if not isinstance(uri,str) or uri not in dependencies:raise ValueError('Eksik veya tanımsız glTF bağımlılığı')
        return dependencies[uri]
    for b in doc.get('buffers',[]):
        raw=dep(b.get('uri'))
        if len(raw)!=b['byteLength']:raise ValueError('Buffer boyutu uyuşmuyor')
        offsets.append(append(raw))
    views=doc.setdefault('bufferViews',[])
    for v in views:
        v['byteOffset']=v.get('byteOffset',0)+offsets[v['buffer']];v['buffer']=0
    for img in doc.get('images',[]):
        if 'uri' not in img:continue
        uri=img.pop('uri');raw=dep(uri)
        if raw.startswith(b'\x89PNG\r\n\x1a\n'):mime='image/png'
        elif raw.startswith(b'\xff\xd8'):mime='image/jpeg'
        else:raise ValueError('Desteklenmeyen doku dosyası')
        idx=len(views);views.append({'buffer':0,'byteOffset':append(raw),'byteLength':len(raw)})
        img.update(bufferView=idx,mimeType=mime)
    doc['buffers']=[{'byteLength':len(data)}]
    while len(data)%4:data.append(0)
    raw=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    raw+=b' '*((-len(raw))%4)
    out=struct.pack('<III',0x46546c67,2,28+len(raw)+len(data))+struct.pack('<II',len(raw),0x4e4f534a)+raw+struct.pack('<II',len(data),0x004e4942)+data
    if len(out)>MAX_MODEL:raise ValueError('GLB 32 MB sınırı')
    return out
def install(asset_id):
    if not isinstance(asset_id,str) or not ASSET_ID.fullmatch(asset_id):raise ValueError('Geçersiz ürün kodu')
    with LOCK:
        row=next((x for x in catalogue() if x['id']==asset_id),None)
        if not row:raise ValueError('Katalogda model bulunamadı')
        if row.get('installed'):return row
        files=json.loads(fetch('https://api.polyhaven.com/files/'+asset_id,2*1024**2))
        formats=files.get('gltf',{})
        item=next((formats[k].get('gltf') for k in ['1k','2k','4k'] if isinstance(formats.get(k),dict) and isinstance(formats[k].get('gltf'),dict)),None)
        if not item:raise ValueError('Desteklenen glTF paketi yok')
        doc=json.loads(fetch(item['url'],2*1024**2,item))
        includes=item.get('include',{})
        deps={}
        total=0
        uris={x['uri'] for x in doc.get('buffers',[])+doc.get('images',[]) if 'uri' in x}
        for uri in sorted(uris):
            info=includes.get(uri) or includes.get(urllib.parse.unquote(uri))
            if not isinstance(info,dict):raise ValueError('Eksik bağımlılık: '+uri)
            data=fetch(info['url'],MAX_MODEL-total,info);total+=len(data);deps[uri]=data
        blob=pack_glb(doc,deps);h=hashlib.sha256(blob).hexdigest()
        if not (CACHE/(h+'.glb')).exists():
            if sum(p.stat().st_size for p in CACHE.glob('*.glb'))+len(blob)>MAX_DISK:raise ValueError('Yerel kütüphane 4 GB sınırı')
            atomic(CACHE/(h+'.glb'),blob)
        atomic(CACHE/(asset_id+'.json'),json.dumps({'hash':h,'id':asset_id,'source':row['source'],'license':'CC0'}).encode())
        return {**row,'installed':True,'hash':h}
def model_path(hash_value):
    if not isinstance(hash_value,str) or not HASH.fullmatch(hash_value):raise ValueError('Geçersiz model kimliği')
    p=CACHE/(hash_value+'.glb')
    if not p.is_file():raise FileNotFoundError('Model bu cihazda kurulu değil')
    return p
