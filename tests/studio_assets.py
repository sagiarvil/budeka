import unittest,struct,json,tempfile,hashlib,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
import studio_assets as a
class Assets(unittest.TestCase):
    def test_binary_pack(self):
        doc={'asset':{'version':'2.0'},'buffers':[{'uri':'mesh.bin','byteLength':12}],'bufferViews':[{'buffer':0,'byteLength':12}],'images':[{'uri':'texture.png'}]}
        png=b'\x89PNG\r\n\x1a\n'+b'123'
        blob=a.pack_glb(doc,{'mesh.bin':b'123456789012','texture.png':png})
        magic,version,total=struct.unpack_from('<III',blob)
        self.assertEqual((magic,version,total),(0x46546c67,2,len(blob)))
        size,_=struct.unpack_from('<II',blob,12);j=json.loads(blob[20:20+size])
        self.assertNotIn('uri',j['images'][0]);self.assertEqual(j['bufferViews'][1]['byteOffset'],12)
        self.assertEqual(blob[28+size+12:28+size+12+len(png)],png)
    def test_missing_dep_and_host(self):
        with self.assertRaises(ValueError):a.pack_glb({'asset':{'version':'2.0'},'buffers':[{'uri':'../../bad','byteLength':1}]},{})
        for url in ['http://dl.polyhaven.org/a','https://localhost/a','https://dl.polyhaven.org.evil.example/a']:
            with self.assertRaises(ValueError):a.check_url(url)
        with self.assertRaises(ValueError):a.model_path('../etc/passwd')
    def test_mock_install(self):
        old=a.CACHE;original=a.fetch
        with tempfile.TemporaryDirectory() as d:
            a.CACHE=Path(d)
            doc={'asset':{'version':'2.0'},'buffers':[{'uri':'mesh.bin','byteLength':12}]}
            def fetch(url,*args):
                if '/assets?' in url:return json.dumps({'test':{'name':'Test fixture','category':'Furniture'}}).encode()
                if '/files/' in url:return json.dumps({'gltf':{'1k':{'gltf':{'url':'https://dl.polyhaven.org/doc','include':{'mesh.bin':{'url':'https://dl.polyhaven.org/bin'}}}}}}}).encode()
                if url.endswith('/doc'):return json.dumps(doc).encode()
                if url.endswith('/bin'):return b'123456789012'
                raise AssertionError(url)
            a.fetch=fetch
            try:
                row=a.install('test')
                self.assertTrue(row['installed']);p=a.model_path(row['hash'])
                self.assertEqual(hashlib.sha256(p.read_bytes()).hexdigest(),row['hash'])
                self.assertEqual(a.install('test')['hash'],row['hash'])
                self.assertTrue(a.catalogue()[0]['installed'])
            finally:a.CACHE=old;a.fetch=original
if __name__=='__main__':unittest.main()
