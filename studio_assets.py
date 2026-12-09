"""Poly Haven CC0 model cache. No external paths or arbitrary URLs accepted."""
import hashlib,json,re,struct,threading,time,urllib.request,urllib.parse,os,tempfile
from functools import lru_cache
from pathlib import Path
ROOT=Path(__file__).resolve().parent
CACHE=Path(os.environ.get('BUDEKA_ASSET_CACHE',ROOT/'asset_cache')).resolve()
MAX_MODEL=32*1024*1024
MAX_DISK=4*1024**3
MAX_PINNED_TRIANGLES=1_000_000
ASSET_ID=re.compile(r'^[A-Za-z0-9_-]{1,100}$')
HASH=re.compile(r'^[a-f0-9]{64}$')
LOCK=threading.RLock()
HOSTS={'api.polyhaven.com','dl.polyhaven.org','dl.polyhaven.com','cdn.polyhaven.com','raw.githubusercontent.com'}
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
def _poly_catalogue(refresh=False):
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

# Pinned, independently redistributable binary GLB catalogue. No source API
# request is needed to open the catalogue or to place the bundled models.
BUNDLED=ROOT/'assets'/'polyhaven'
INTERIOR_PACKS={'furniture','decorative-props','food-kitchenware','nature-plants'}
PACK_NAMES={'furniture':'Mobilya','decorative-props':'Dekorasyon / aydınlatma','food-kitchenware':'Mutfak gereçleri','nature-plants':'Bitkiler / doğal nesneler','nature-rocks':'Taş / peyzaj','industrial-containers':'Endüstriyel','maritime-structures':'Deniz / dış mekân','urban-street':'Kent mobilyası','workshop-tools':'Atölye'}
def manifest():
    file=BUNDLED/'manifest.json'
    if not file.is_file():return None
    data=json.loads(file.read_text(encoding='utf-8'))
    if data.get('source')!='Papyszoo/CC0-Public-Domain-Models' or not re.fullmatch(r'[a-f0-9]{40}',data.get('commit','')) or data.get('license')!='CC0-1.0':
        raise ValueError('Sabit varlık manifesti geçersiz')
    return data
def source_url(data,path):
    if not re.fullmatch(r'packs/polyhaven-[a-z-]+/models/[A-Za-z0-9_-]+/[A-Za-z0-9_-]+\.(glb|png)',path):
        raise ValueError('Sabit kaynak yolu geçersiz')
    return 'https://raw.githubusercontent.com/'+data['source']+'/'+data['commit']+'/'+path
def glb_info(raw,max_triangles=500_000):
    if not 28<=len(raw)<=MAX_MODEL or struct.unpack_from('<III',raw)!=(0x46546c67,2,len(raw)):
        raise ValueError('GLB 2.0 başlığı geçersiz')
    size,kind=struct.unpack_from('<II',raw,12)
    if kind!=0x4e4f534a or size<2 or size%4 or 28+size>len(raw):raise ValueError('GLB JSON bölümü geçersiz')
    doc=json.loads(raw[20:20+size])
    n,kind=struct.unpack_from('<II',raw,20+size)
    if kind!=0x004e4942 or size+n+28!=len(raw):raise ValueError('GLB ikili bölümü geçersiz')
    if doc.get('asset',{}).get('version')!='2.0' or not doc.get('meshes') or len(doc.get('nodes',[]))>3000:
        raise ValueError('GLB geometri sınırları')
    if any('uri' in x for x in doc.get('buffers',[])+doc.get('images',[])):
        raise ValueError('Harici bağımlılık bulundu')
    if any(x in ('KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu') for x in doc.get('extensionsRequired',[])):
        raise ValueError('Desteklenmeyen sıkıştırma')
    triangles=0
    access=doc.get('accessors',[])
    for mesh in doc['meshes']:
        for primitive in mesh.get('primitives',[]):
            if primitive.get('mode',4)!=4:raise ValueError('Üçgen mesh gerekli')
            idx=primitive.get('indices',primitive.get('attributes',{}).get('POSITION'))
            if not isinstance(idx,int) or not 0<=idx<len(access):raise ValueError('Geçersiz mesh erişimi')
            triangles+=access[idx]['count']//3
    if not 0<triangles<=max_triangles:raise ValueError('Model üçgen sınırı aşıldı')
    return {'triangles':triangles,'textures':len(doc.get('textures',[])),'materials':len(doc.get('materials',[]))}
def source_hash(raw,item):
    if len(raw)!=item['size'] or hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()!=item['gitSha']:
        raise ValueError('Kaynak Git blob özeti uyuşmuyor')
    if len(raw)<28 or struct.unpack_from('<III',raw)!=(0x46546c67,2,len(raw)):
        raise ValueError('GLB 2.0 başlığı geçersiz')
    return hashlib.sha256(raw).hexdigest()
def source_verify(raw,item):
    return source_hash(raw,item),glb_info(raw,MAX_PINNED_TRIANGLES)
def original_path(item):
    return CACHE/'originals'/(item['id']+'.glb')
@lru_cache(maxsize=1024)
def checked_original(path,size,mtime,ctime,expected_size,expected_sha):
    return source_hash(Path(path).read_bytes(),{'size':expected_size,'gitSha':expected_sha})
def check_original(item):
    p=original_path(item)
    try:
        s=p.stat()
        if s.st_size!=item['size']:return None
        return checked_original(str(p),s.st_size,s.st_mtime_ns,s.st_ctime_ns,item['size'],item['gitSha'])
    except (OSError,ValueError,struct.error):return None
@lru_cache(maxsize=2048)
def checked_file(path,size,mtime,ctime,expected_size,expected_sha):
    raw=Path(path).read_bytes()
    return source_verify(raw,{'size':expected_size,'gitSha':expected_sha})
def check_path(path,item):
    try:
        stat=path.stat()
        if stat.st_size!=item['size']:return None
        return checked_file(str(path),stat.st_size,stat.st_mtime_ns,stat.st_ctime_ns,item['size'],item['gitSha'])
    except (OSError,ValueError,KeyError,IndexError,TypeError,struct.error):
        return None
def pinned_rows(data,items=None):
    result=[]
    for item in (data['models'] if items is None else items):
        key=item['id']
        if not ASSET_ID.fullmatch(key):raise ValueError('Geçersiz manifest kimliği')
        local=BUNDLED/(key+'.glb');verified=check_path(local,item);row={'id':key,'name':key.replace('_',' '),'category':PACK_NAMES.get(item['pack'],item['pack']),'pack':item['pack'],'tags':item['pack']+' '+key,'source':'https://polyhaven.com/a/'+key,'license':'CC0-1.0','author':'Poly Haven','provider':'Poly Haven','quality':'PBR / kaynak GLB','size':item['size'],'interior':item['pack'] in INTERIOR_PACKS,'installed':False}
        if not verified:
            try:
                meta=json.loads((CACHE/(key+'.pinned.json')).read_text(encoding='utf-8'));h=meta['hash']
                if HASH.fullmatch(h):
                    local=CACHE/(h+'.glb');v=check_path(local,item)
                    if v and v[0]==h:verified=v
            except (OSError,ValueError,TypeError,KeyError):pass
        if not verified:verified=check_path(original_path(item),item)
        if verified:row.update(installed=True,downloaded=True,hash=verified[0],**verified[1])
        elif check_original(item):
            row.update(downloaded=True,installed=False)
            try:glb_info(original_path(item).read_bytes(),MAX_PINNED_TRIANGLES)
            except (ValueError,KeyError,TypeError,IndexError,struct.error) as exc:row['compatibilityError']=str(exc)
        thumb=BUNDLED/(key+'.png')
        if thumb.is_file():row['thumbnail']='/assets/polyhaven/'+key+'.png'
        elif (CACHE/(key+'.png')).is_file():row['thumbnail']='/asset_cache/'+key+'.png'
        elif item.get('thumbnailPath'):row['thumbnail']=source_url(data,item['thumbnailPath'])
        result.append(row)
    return sorted(result,key=lambda x:(not x['installed'],not x['interior'],x['pack'],x['name']))
def catalogue(refresh=False):
    data=manifest()
    if data:
        if refresh:checked_file.cache_clear();checked_original.cache_clear()
        rows=pinned_rows(data)
        # Preserve old already-downloaded API models (including source variants).
        old=CACHE/'catalog.json'
        if old.is_file():
            try:
                seen={x['id'] for x in rows}
                rows.extend(x for x in _poly_catalogue(False) if x.get('installed') and x['id'] not in seen)
            except (OSError,ValueError,KeyError):pass
        return rows
    return _poly_catalogue(refresh)
def disk_used():
    return sum(x.stat().st_size for x in CACHE.rglob('*.glb'))
def install_pinned(data,item):
    key=item['id']
    with LOCK:
        row=pinned_rows(data,[item])[0]
        if row['installed'] or row.get('downloaded'):return row
    # Network I/O outside the lock; atomic verified writes under the lock.
    raw=fetch(source_url(data,item['path']),MAX_MODEL)
    h=source_hash(raw,item)
    try:info=glb_info(raw,MAX_PINNED_TRIANGLES);error=None
    except (ValueError,KeyError,TypeError,IndexError,struct.error) as exc:info={};error=str(exc)
    with LOCK:
        p=original_path(item) if error else CACHE/(h+'.glb')
        if not p.exists() and disk_used()+len(raw)>MAX_DISK:
            raise ValueError('Yerel kütüphane 4 GB sınırı')
        atomic(p,raw)
        if not error:
            atomic(CACHE/(key+'.pinned.json'),json.dumps({'hash':h,'id':key,'gitSha':item['gitSha']}).encode())
    if item.get('thumbnailPath'):
        try:
            thumb=fetch(source_url(data,item['thumbnailPath']),256*1024)
            if thumb.startswith(b'\x89PNG\r\n\x1a\n'):
                atomic(CACHE/(key+'.png'),thumb);row['thumbnail']='/asset_cache/'+key+'.png'
        except (OSError,ValueError):pass
    return {**row,'downloaded':True,'installed':not bool(error),**({'compatibilityError':error} if error else {'hash':h,**info})}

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
    data=manifest()
    item=next((x for x in data['models'] if x['id']==asset_id),None) if data else None
    if item:return install_pinned(data,item)
    with LOCK:
        row=next((x for x in _poly_catalogue() if x['id']==asset_id),None)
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
    if not p.is_file():
        data=manifest()
        for item in (data or {}).get('models',[]):
            for local in (BUNDLED/(item['id']+'.glb'),original_path(item)):
                v=check_path(local,item)
                if v and v[0]==hash_value:return local
        raise FileNotFoundError('Model bu cihazda kurulu değil')
    return p

def full_report(data=None):
    data=data or manifest()
    if not data:raise ValueError('505 model kaynak manifesti eksik')
    rows=pinned_rows(data)
    return {'catalogue':len(rows),'downloaded':sum(bool(r.get('downloaded')) for r in rows),'installed':sum(bool(r.get('installed')) for r in rows),'bytes':sum(r['size'] for r in rows if r.get('downloaded')),'missing':[r['id'] for r in rows if not r.get('downloaded')],'incompatible':[{'id':r['id'],'reason':r.get('compatibilityError','Yerleştirme doğrulanmadı')} for r in rows if r.get('downloaded') and not r.get('installed')]}
def install_many(scope='all',workers=4,progress=print):
    from concurrent.futures import ThreadPoolExecutor,as_completed
    import shutil
    data=manifest()
    if not data or len(data['models'])!=505 or len({x['id'] for x in data['models']})!=505:
        raise ValueError('Tam 505 benzersiz model manifesti gerekli')
    if scope not in ('all','interior') or not 1<=workers<=8:raise ValueError('Geçersiz kurulum ayarı')
    rows=pinned_rows(data)
    selected=[r for r in rows if scope=='all' or r['interior']]
    pending=[r for r in selected if not r.get('downloaded')]
    needed=sum(r['size'] for r in pending)
    CACHE.mkdir(parents=True,exist_ok=True)
    if needed and (shutil.disk_usage(CACHE).free<needed+128*1024**2 or disk_used()+needed>MAX_DISK):
        raise ValueError('Tam kurulum için yerel disk alanı yetersiz')
    items={x['id']:x for x in data['models']}
    failures={}
    def job(r):
        last=None
        for attempt in range(3):
            try:return install_pinned(data,items[r['id']])
            except (OSError,ValueError,RuntimeError) as e:
                last=e
                if attempt<2:time.sleep(2**attempt)
        raise last
    progress(f'{len(selected)} model; {len(pending)} eksik; {needed/1024**2:.1f} MiB indirilecek')
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures={pool.submit(job,r):r['id'] for r in pending}
        for done,future in enumerate(as_completed(futures),1):
            key=futures[future]
            try:
                r=future.result()
                progress(f'[{done}/{len(pending)}] '+('HAZIR' if r['installed'] else 'ARŞİVLENDİ / uyumsuz')+' '+key)
            except Exception as e:
                failures[key]=str(e);progress(f'[{done}/{len(pending)}] HATA {key}: {e}')
    checked_file.cache_clear();checked_original.cache_clear()
    report=full_report(data)
    report['failures']=failures
    atomic(CACHE/'full-library-report.json',json.dumps(report,ensure_ascii=False,indent=2).encode())
    return report
def main():
    import argparse
    parser=argparse.ArgumentParser(description='BUDEKA doğrulanmış 505 model kütüphanesi')
    parser.add_argument('--install',choices=['interior','all'])
    parser.add_argument('--workers',type=int,default=4,choices=range(1,9))
    parser.add_argument('--verify',action='store_true')
    parser.add_argument('--require-full',action='store_true')
    args=parser.parse_args()
    if args.install:report=install_many(args.install,args.workers,lambda s:print(s,flush=True))
    else:
        checked_file.cache_clear();checked_original.cache_clear()
        report=full_report()
    print(json.dumps(report,ensure_ascii=False),flush=True)
    if report.get('failures') or (args.require_full and (report['downloaded']!=505 or report['installed']!=505)):raise SystemExit(1)
if __name__=='__main__':main()
