#!/usr/bin/env python3
"""Same-origin team project service. Bind loopback behind an HTTPS reverse proxy."""
import argparse, getpass, hashlib, hmac, json, os, re, secrets, sqlite3, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from contextlib import contextmanager
from urllib.parse import urlsplit, unquote

DB_PATH=os.environ.get('BUDEKA_DB_PATH','/var/lib/budeka/budeka.db')
HOST=os.environ.get('BUDEKA_API_HOST','127.0.0.1')
PORT=int(os.environ.get('BUDEKA_API_PORT','8787'))
MAX_BODY_BYTES=10*1024*1024
ROLES={'admin','editor','viewer'}
ID=re.compile(r'^[a-zA-Z0-9_-]{1,128}$')
@contextmanager
def db():
    c=sqlite3.connect(DB_PATH,timeout=15);c.row_factory=sqlite3.Row
    try:
        c.execute('PRAGMA foreign_keys=ON')
        with c:yield c
    finally:c.close()
def init_db():
    Path(DB_PATH).parent.mkdir(parents=True,exist_ok=True)
    with db() as c:
        c.execute('PRAGMA journal_mode=WAL')
        c.executescript("""
        CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY, salt TEXT NOT NULL, password TEXT NOT NULL, role TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, username TEXT NOT NULL REFERENCES users(name), expires INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS projects(id TEXT PRIMARY KEY,name TEXT NOT NULL,customer TEXT DEFAULT '',modules_count INTEGER DEFAULT 0,data_json TEXT NOT NULL,updated_at INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS members(project_id TEXT NOT NULL REFERENCES projects(id), username TEXT NOT NULL REFERENCES users(name), role TEXT NOT NULL,PRIMARY KEY(project_id,username));
        CREATE TABLE IF NOT EXISTS revisions(project_id TEXT NOT NULL,revision INTEGER NOT NULL,data_json TEXT NOT NULL,username TEXT NOT NULL,created INTEGER NOT NULL,PRIMARY KEY(project_id,revision));
        """)
        columns={r['name'] for r in c.execute('PRAGMA table_info(projects)')}
        if 'owner' not in columns:c.execute('ALTER TABLE projects ADD COLUMN owner TEXT')
        if 'revision' not in columns:c.execute('ALTER TABLE projects ADD COLUMN revision INTEGER NOT NULL DEFAULT 1')
        if 'archived' not in columns:c.execute('ALTER TABLE projects ADD COLUMN archived INTEGER NOT NULL DEFAULT 0')
_LOGIN_LOCK=threading.Lock()
_LOGIN_FAILS={}
def password_hash(password,salt):
    return hashlib.pbkdf2_hmac('sha256',password.encode(),bytes.fromhex(salt),600000).hex()
def add_user(name,password,role):
    if not ID.fullmatch(name) or role not in ROLES or not 12<=len(password)<=256:raise ValueError('Username, role or password invalid (12–256 characters)')
    salt=secrets.token_hex(16)
    with db() as c:c.execute('INSERT INTO users VALUES(?,?,?,?)',(name,salt,password_hash(password,salt),role))
def token_hash(token):return hashlib.sha256(token.encode()).hexdigest()
def role_for(c,user,p):
    if user['role']=='admin':return 'admin'
    if user['name']==p['owner']:return 'editor' if user['role']=='editor' else 'viewer'
    m=c.execute('SELECT role FROM members WHERE project_id=? AND username=?',(p['id'],user['name'])).fetchone()
    if not m:return None
    return 'editor' if m['role']=='editor' and user['role']=='editor' else 'viewer'
class APIError(Exception):
    def __init__(self,code,message):self.code=code;self.message=message
class BudekaHandler(BaseHTTPRequestHandler):
    def log_message(self,*_):pass
    def send_json(self,code,payload):
        body=json.dumps(payload,ensure_ascii=False,allow_nan=False).encode()
        self.send_response(code);self.send_header('Content-Type','application/json; charset=utf-8');self.send_header('Content-Length',str(len(body)));self.send_header('Cache-Control','no-store');self.send_header('X-Content-Type-Options','nosniff');self.end_headers();self.wfile.write(body)
    def body(self):
        if self.headers.get('Content-Type','').split(';')[0]!='application/json':raise APIError(415,'JSON gerekli')
        try:n=int(self.headers.get('Content-Length','0'))
        except ValueError:raise APIError(400,'Geçersiz uzunluk')
        if not 0<n<=MAX_BODY_BYTES:raise APIError(413,'Dosya boyutu sınırı')
        try:p=json.loads(self.rfile.read(n),parse_constant=lambda _:(_ for _ in ()).throw(ValueError()))
        except (ValueError,UnicodeError,RecursionError):raise APIError(400,'Geçersiz JSON')
        if not isinstance(p,dict):raise APIError(400,'JSON nesnesi gerekli')
        return p
    def user(self,c):
        auth=self.headers.get('Authorization','')
        if not auth.startswith('Bearer ') or len(auth)>200:raise APIError(401,'Oturum gerekli')
        u=c.execute('SELECT u.name,u.role FROM sessions s JOIN users u ON u.name=s.username WHERE s.token=? AND s.expires>?',(token_hash(auth[7:]),int(time.time()))).fetchone()
        if not u:raise APIError(401,'Oturum geçersiz')
        return u
    def dispatch(self,method):
        try:
            path=urlsplit(self.path).path
            with db() as c:
                if path=='/api/health' and method=='GET':return self.send_json(200,{'ok':True,'engine':'budeka-team-v1'})
                if path=='/api/login' and method=='POST':
                    p=self.body();name=p.get('username');pw=p.get('password')
                    if not isinstance(name,str) or not isinstance(pw,str) or len(pw)>256:raise APIError(401,'Giriş başarısız')
                    ip=self.headers.get('X-Forwarded-For','').split(',')[0].strip() or self.client_address[0]
                    rk=f'{ip}:{name}';now=int(time.time())
                    with _LOGIN_LOCK:
                        fails=[t for t in _LOGIN_FAILS.get(rk,()) if now-t<900]
                        _LOGIN_FAILS[rk]=fails
                        if len(fails)>=8:raise APIError(429,'Çok fazla hatalı deneme; lütfen 15 dakika bekleyin')
                    u=c.execute('SELECT * FROM users WHERE name=?',(name,)).fetchone()
                    digest=password_hash(pw,u['salt'] if u else '0'*32)
                    if not u or not hmac.compare_digest(digest,u['password']):
                        with _LOGIN_LOCK:_LOGIN_FAILS.setdefault(rk,[]).append(now)
                        raise APIError(401,'Giriş başarısız')
                    with _LOGIN_LOCK:_LOGIN_FAILS.pop(rk,None)
                    token=secrets.token_urlsafe(32);c.execute('DELETE FROM sessions WHERE expires<=?',(now,));c.execute('INSERT INTO sessions VALUES(?,?,?)',(token_hash(token),name,now+28800));c.commit()
                    return self.send_json(200,{'ok':True,'token':token,'username':name,'role':u['role']})
                u=self.user(c)
                if path=='/api/me' and method=='GET':return self.send_json(200,{'ok':True,**dict(u)})
                if path=='/api/logout' and method=='POST':
                    c.execute('DELETE FROM sessions WHERE token=?',(token_hash(self.headers['Authorization'][7:]),));c.commit();return self.send_json(200,{'ok':True})
                if path=='/api/projects' and method=='GET':
                    results=[]
                    for p in c.execute('SELECT id,name,customer,modules_count,updated_at,owner,revision FROM projects WHERE COALESCE(archived,0)=0 ORDER BY updated_at DESC'):
                        role=role_for(c,u,p)
                        if role:results.append({**dict(p),'access':role})
                    return self.send_json(200,{'ok':True,'projects':results})
                if path=='/api/projects' and method=='POST':
                    p=self.body();pid=p.get('id');data=p.get('data');expected=p.get('revision')
                    if not isinstance(pid,str) or not ID.fullmatch(pid) or not isinstance(data,dict) or not isinstance(data.get('walls'),list) or not isinstance(data.get('modules'),list) or not isinstance(expected,int) or isinstance(expected,bool) or expected<0:raise APIError(400,'Geçersiz proje veya revizyon')
                    if u['role']=='viewer':raise APIError(403,'Yalnızca okuma yetkisi')
                    name=str(p.get('name') or 'Adsız Proje')[:200];customer=str(p.get('customer') or '')[:200];raw=json.dumps(data,ensure_ascii=False,allow_nan=False);now=int(time.time())
                    c.execute('BEGIN IMMEDIATE')
                    old=c.execute('SELECT * FROM projects WHERE id=?',(pid,)).fetchone()
                    if old:
                        if role_for(c,u,old) not in ('admin','editor'):raise APIError(403,'Proje yazma yetkisi yok')
                        if old['revision']!=expected:raise APIError(409,'Proje başka bir kullanıcı tarafından değiştirildi; güncel kopyayı açın')
                        c.execute('INSERT OR IGNORE INTO revisions VALUES(?,?,?,?,?)',(pid,expected,old['data_json'],old['owner'] or 'legacy',now))
                        rev=expected+1
                        c.execute('UPDATE projects SET name=?,customer=?,modules_count=?,data_json=?,updated_at=?,revision=? WHERE id=?',(name,customer,len(data['modules']),raw,now,rev,pid))
                    else:
                        if expected!=0:raise APIError(409,'Yeni proje revizyonu sıfır olmalı')
                        rev=1;c.execute('INSERT INTO projects(id,name,customer,modules_count,data_json,updated_at,owner,revision) VALUES(?,?,?,?,?,?,?,?)',(pid,name,customer,len(data['modules']),raw,now,u['name'],rev))
                    c.commit();return self.send_json(200,{'ok':True,'id':pid,'revision':rev,'updated_at':now})
                if path.startswith('/api/projects/'):
                    bits=path.split('/');pid=unquote(bits[3])
                    p=c.execute('SELECT * FROM projects WHERE id=?',(pid,)).fetchone()
                    role=role_for(c,u,p) if p else None
                    if not role:raise APIError(404,'Proje bulunamadı')
                    if len(bits)==4 and method=='GET':
                        return self.send_json(200,{'ok':True,'id':pid,'revision':p['revision'],'access':role,'data':json.loads(p['data_json'])})
                    if len(bits)==5 and bits[4]=='members' and method=='POST':
                        if u['role']!='admin' and p['owner']!=u['name']:raise APIError(403,'Üye yönetim yetkisi yok')
                        v=self.body();name=v.get('username');access=v.get('role')
                        if not isinstance(name,str) or access not in ('editor','viewer','remove') or not c.execute('SELECT 1 FROM users WHERE name=?',(name,)).fetchone():raise APIError(400,'Geçersiz üye')
                        if access=='remove':c.execute('DELETE FROM members WHERE project_id=? AND username=?',(pid,name))
                        else:c.execute('INSERT INTO members VALUES(?,?,?) ON CONFLICT(project_id,username) DO UPDATE SET role=excluded.role',(pid,name,access))
                        c.commit();return self.send_json(200,{'ok':True})
                    if len(bits)==5 and bits[4]=='archive' and method=='POST':
                        if u['role']!='admin' and p['owner']!=u['name']:raise APIError(403,'Arşivleme yetkisi yok')
                        v=self.body();arch=0 if v.get('archived') is False else 1
                        c.execute('UPDATE projects SET archived=? WHERE id=?',(arch,pid));c.commit()
                        return self.send_json(200,{'ok':True,'archived':bool(arch)})
                raise APIError(404,'İşlem bulunamadı')
        except APIError as e:self.send_json(e.code,{'ok':False,'error':e.message})
        except (sqlite3.Error,ValueError,TypeError,OverflowError,RecursionError):self.send_json(500,{'ok':False,'error':'Sunucu işlemi tamamlanamadı'})
    def do_GET(self):self.dispatch('GET')
    def do_POST(self):self.dispatch('POST')
    def do_DELETE(self):self.send_json(405,{'ok':False,'error':'Silme devre dışı; proje geçmişi korunur'})
if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--create-user');parser.add_argument('--role',choices=sorted(ROLES),default='editor');args=parser.parse_args()
    init_db()
    if args.create_user:
        a=getpass.getpass('Parola: ');b=getpass.getpass('Tekrar: ')
        if a!=b:raise SystemExit('Parolalar eşleşmiyor')
        add_user(args.create_user,a,args.role);print('Kullanıcı oluşturuldu')
    else:
        if HOST not in ('127.0.0.1','::1'):raise SystemExit('API yalnızca loopback üzerinde; dış erişim için HTTPS reverse proxy kullanın')
        print(f'BUDEKA Team API: {HOST}:{PORT}',flush=True);ThreadingHTTPServer((HOST,PORT),BudekaHandler).serve_forever()
