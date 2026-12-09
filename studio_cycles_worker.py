"""Executed only by Blender; no user Python source."""
import bpy,sys
import _cycles
from importlib.util import find_spec
from mathutils import Vector
from pathlib import Path

# Distribution builds can ship NumPy separately from Blender's embedded Python.
if sys.platform == 'linux' and Path(bpy.app.binary_path).resolve().parent == Path('/usr/bin'):
    if find_spec('numpy') is None:
        sys.path.append('/usr/lib/python3/dist-packages')

source,target,width,height,samples=sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
s=bpy.context.scene
cameras=[o for o in s.objects if o.type=='CAMERA']
if len(cameras)!=1:raise RuntimeError('One render camera required')
s.camera=cameras[0]
s.render.engine='CYCLES'
s.cycles.device='CPU'
s.cycles.samples=int(samples)
s.cycles.use_denoising=bool(getattr(_cycles,'with_openimagedenoise',False))
s.cycles.max_bounces=12
s.cycles.diffuse_bounces=6
s.cycles.glossy_bounces=6
s.cycles.transmission_bounces=8
s.cycles.transparent_max_bounces=8
s.render.resolution_x=int(width);s.render.resolution_y=int(height);s.render.resolution_percentage=100
s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB'
s.render.film_transparent=False
s.world=bpy.data.worlds.new('BUDEKA world')
s.world.use_nodes=True
bg=s.world.node_tree.nodes.get('Background');bg.inputs['Color'].default_value=(.72,.80,1,1);bg.inputs['Strength'].default_value=.35
try:s.view_settings.view_transform='AgX'
except TypeError:s.view_settings.view_transform='Filmic'
# Add a physical softbox only when the scene marks an interior ceiling.
# This is a real emitter, not a composited or screen-space image.
markers=[o for o in s.objects if o.name.startswith('BUDEKA_RENDER_CEILING')]
if markers:
    ceiling=markers[0]
    corners=[ceiling.matrix_world@Vector(v) for v in ceiling.bound_box]
    z=max(v.z for v in corners)
    light=bpy.data.lights.new('Interior softbox','AREA');light.energy=160;light.shape='RECTANGLE';light.size=1.2;light.size_y=.8
    obj=bpy.data.objects.new('Interior softbox',light);s.collection.objects.link(obj)
    loc=s.camera.matrix_world.translation
    obj.location=(loc.x,loc.y,z-.08);obj.rotation_euler=(0,0,0)
s.render.filepath=target
bpy.ops.render.render(write_still=True)
