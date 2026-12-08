import unittest,struct,json,sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
import studio_cycles as c
def glb(doc):
    j=json.dumps(doc).encode();j+=b' '*((-len(j))%4);return struct.pack('<IIIII',0x46546c67,2,28+len(j),len(j),0x4e4f534a)+j+struct.pack('<II',0,0x004e4942)
class Cycles(unittest.TestCase):
    def test_validation(self):
        d={'asset':{'version':'2.0'},'meshes':[{}],'cameras':[{}]}
        self.assertEqual(c.validate(glb(d)),d)
        for bad in [{'buffers':[{'uri':'file:///etc/passwd'}]},{'images':[{'uri':'http://localhost/'}]},{'cameras':[]}]:
            with self.assertRaises(ValueError):c.validate(glb({**d,**bad}))
        with self.assertRaises(ValueError):c.validate(b'fake')
        with self.assertRaises(ValueError):c.render(glb(d),99999,1,32)
if __name__=='__main__':unittest.main()
