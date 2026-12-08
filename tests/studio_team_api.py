import os, tempfile, threading, json, urllib.request, urllib.error, sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
with tempfile.TemporaryDirectory() as folder:
    os.environ['BUDEKA_DB_PATH']=folder+'/test.db'
    from backend import server as s
    s.init_db()
    for name,role in [('admin','admin'),('a','editor'),('b','editor'),('v','viewer')]:s.add_user(name,'Test-password-1234',role)
    srv=s.ThreadingHTTPServer(('127.0.0.1',0),s.BudekaHandler)
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    base=f'http://127.0.0.1:{srv.server_port}/api/'
    def call(path,body=None,token=None,status=200):
        req=urllib.request.Request(base+path,data=None if body is None else json.dumps(body).encode(),headers={**({'Content-Type':'application/json'} if body is not None else {}),**({'Authorization':'Bearer '+token} if token else {})})
        try:
            with urllib.request.urlopen(req) as r:assert r.status==status;return json.load(r)
        except urllib.error.HTTPError as e:assert e.code==status,(e.code,status,e.read());return json.load(e)
    call('projects',status=401)
    tokens={n:call('login',{'username':n,'password':'Test-password-1234'})['token'] for n in ['a','b','v','admin']}
    p={'id':'project1','revision':0,'name':'Daire','data':{'walls':[],'modules':[]}}
    assert call('projects',p,tokens['a'])['revision']==1
    assert call('projects',token=tokens['b'])['projects']==[]
    call('projects/project1',token=tokens['b'],status=404)
    call('projects/project1/members',{'username':'b','role':'editor'},tokens['a'])
    call('projects/project1/members',{'username':'v','role':'viewer'},tokens['a'])
    assert call('projects/project1',token=tokens['v'])['revision']==1
    p['revision']=1
    call('projects',p,tokens['v'],status=403)
    assert call('projects',p,tokens['b'])['revision']==2
    call('projects',p,tokens['a'],status=409)
    with s.db() as c:assert c.execute('SELECT COUNT(*) FROM revisions').fetchone()[0]==1
    call('projects/project1/members',{'username':'b','role':'remove'},tokens['a'])
    call('projects/project1',token=tokens['b'],status=404)
    call('logout',{},tokens['a']);call('projects',token=tokens['a'],status=401)
    srv.shutdown();srv.server_close()
print('PASS: authenticated project isolation, roles, grants, revocation, revision conflict and history')
