import sys,struct,json
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent.parent))
import studio_cycles as c

def triangle_scene():
    verts=struct.pack('<9f',-1,-1,0,1,-1,0,0,1,0)
    doc={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0,1]}],'nodes':[{'mesh':0},{'camera':0,'translation':[0,0,3]}],'cameras':[{'type':'perspective','perspective':{'yfov':.8,'znear':.01,'zfar':100}}],'meshes':[{'primitives':[{'attributes':{'POSITION':0},'material':0}]}],'materials':[{'doubleSided':True,'emissiveFactor':[.8,.1,.05],'pbrMetallicRoughness':{'baseColorFactor':[.8,.1,.05,1],'metallicFactor':0,'roughnessFactor':.8}}],'accessors':[{'bufferView':0,'componentType':5126,'count':3,'type':'VEC3','min':[-1,-1,0],'max':[1,1,0]}],'buffers':[{'byteLength':len(verts)}],'bufferViews':[{'buffer':0,'byteLength':len(verts)}]}
    j=json.dumps(doc).encode();j+=b' '*((-len(j))%4)
    return struct.pack('<IIIII',0x46546c67,2,28+len(j)+len(verts),len(j),0x4e4f534a)+j+struct.pack('<II',len(verts),0x004e4942)+verts


if __name__=='__main__':
    png=c.render(triangle_scene(),320,180,8)
    assert struct.unpack_from('>II',png,16)==(320,180)
    print('PASS: native Blender Cycles rendered a real glTF scene into PNG',len(png))
