"""Measured desk study. Run with Blender's bpy Python module; no generated imagery.

PYTHONPATH=/path/to/bpy python3 build_scene.py --width 2560 --samples 256 --state on
Geometry is in metres. The scene and camera projection are saved alongside the render.
"""
import argparse, json, math, os, random, re
from pathlib import Path
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

P = argparse.ArgumentParser()
P.add_argument('--width', type=int, default=1280)
P.add_argument('--samples', type=int, default=64)
P.add_argument('--state', choices=['on','off','clay'], default='on')
P.add_argument('--output', default=str(Path(__file__).resolve().parents[1] / 'renders'))
P.add_argument('--save-blend', action='store_true')
P.add_argument('--save-linear', action='store_true', help='Save scene-linear EXR for exposure and shadow grading')
args = P.parse_args()
ROOT = Path(__file__).resolve().parents[1]
TEX = ROOT / 'assets/textures'
OUT = Path(args.output); OUT.mkdir(parents=True, exist_ok=True)
random.seed(22)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.unit_settings.system = 'METRIC'
sc.render.engine = 'CYCLES'
sc.cycles.samples = args.samples
sc.cycles.use_adaptive_sampling = True
sc.cycles.adaptive_threshold = .012 if args.samples >= 128 else .035
sc.cycles.use_denoising = True
sc.cycles.denoiser = 'OPENIMAGEDENOISE'
sc.cycles.max_bounces = 16
sc.cycles.diffuse_bounces = 8
sc.cycles.glossy_bounces = 6
sc.cycles.transmission_bounces = 8
sc.cycles.transparent_max_bounces = 8
sc.cycles.sample_clamp_indirect = 10
sc.render.threads_mode = 'FIXED'; sc.render.threads = 6
sc.render.resolution_x = args.width
sc.render.resolution_y = round(args.width * 9 / 16)
sc.render.resolution_percentage = 100
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_mode = 'RGB'
sc.render.film_transparent = False
sc.view_settings.view_transform = 'AgX'
try: sc.view_settings.look = 'AgX - Medium Low Contrast'
except TypeError: pass
sc.view_settings.exposure = 2.0
sc.view_settings.gamma = 1.4  # Recover deep shadows without additional light sources.

def rgb(hex_value):
    h=hex_value.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in c)+(1,)

def mat(name, color, metallic=0, rough=.4, **values):
    m=bpy.data.materials.new(name); m.use_nodes=True
    b=m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=rgb(color)
    b.inputs['Metallic'].default_value=metallic; b.inputs['Roughness'].default_value=rough
    for k,v in values.items(): b.inputs[k].default_value=v
    return m

def noise_rough(m, scale, low, high, bump=0):
    n=m.node_tree.nodes; l=m.node_tree.links; b=n.get('Principled BSDF')
    noise=n.new('ShaderNodeTexNoise'); noise.inputs['Scale'].default_value=scale; noise.inputs['Detail'].default_value=3
    ramp=n.new('ShaderNodeMapRange'); ramp.inputs['To Min'].default_value=low; ramp.inputs['To Max'].default_value=high
    l.new(noise.outputs['Fac'],ramp.inputs['Value']); l.new(ramp.outputs['Result'],b.inputs['Roughness'])
    if bump:
        bumpn=n.new('ShaderNodeBump'); bumpn.inputs['Strength'].default_value=.22; bumpn.inputs['Distance'].default_value=bump
        l.new(noise.outputs['Fac'],bumpn.inputs['Height']); l.new(bumpn.outputs['Normal'],b.inputs['Normal'])

brass=mat('Aged polished brass','#B59B66',1,.28)
noise_rough(brass,130,.23,.32,.000025)
brass_dark=mat('Brass in recessed joints','#6B512C',1,.34)
aluminum=mat('Satin bead-blasted aluminum','#B9BEC4',1,.29,**{'Anisotropic':.35})
noise_rough(aluminum,440,.25,.32,.000006)
aluminum_edge=mat('Machined aluminum edge','#D0D3D7',1,.19)
glass_green=mat('Emerald cased glass, polished outer layer','#005319',0,.12,**{'IOR':1.5,'Coat Weight':0,'Coat Roughness':.12,'Transmission Weight':.94})
milk=bpy.data.materials.new('Opal glass liner, diffuse transmission');milk.use_nodes=True
mn=milk.node_tree.nodes;ml=milk.node_tree.links;mn.clear()
mo=mn.new('ShaderNodeOutputMaterial');md=mn.new('ShaderNodeBsdfDiffuse');mt=mn.new('ShaderNodeBsdfTranslucent');mm=mn.new('ShaderNodeMixShader')
md.inputs['Color'].default_value=rgb('#E8E7DD');mt.inputs['Color'].default_value=rgb('#E8E7DD');mm.inputs[0].default_value=.68
ml.new(md.outputs[0],mm.inputs[1]);ml.new(mt.outputs[0],mm.inputs[2]);ml.new(mm.outputs[0],mo.inputs['Surface'])
ivory=mat('Warm white keycap polymer','#EAE9E4',0,.28)
mouse_white=mat('Magic Mouse glazed crown','#EDEEEA',0,.20,**{'Coat Weight':.55,'Coat Roughness':.13})
ink=mat('Key legend printing','#414549',0,.8)
black=mat('Soft black rubber','#17191B',0,.63)
radio_mat=mat('Charcoal radio casing','#292B2D',0,.43)
noise_rough(radio_mat,320,.38,.48,.000015)
grille_mat=mat('Black painted perforated steel','#64676A',.4,.48)
glass_black=mat('Anti-reflective monitor glass','#080A0C',0,.16,**{'IOR':1.46,'Specular IOR Level':.20})
screen_mat=mat('Display glass below interactive overlay','#111820',0,.30,**{'Specular IOR Level':.07})
rubber=mat('Rubber feet and cable insulation','#0B0B0B',0,.78)
paper=mat('Uncoated ivory paper','#DCD6B7',0,.88)

def finish(o,name,material,smooth=False):
    o.name=name
    if material: o.data.materials.append(material)
    if smooth and hasattr(o.data,'polygons'):
        for p in o.data.polygons:p.use_smooth=True
    return o

def bevel(o,width=.002,segments=3):
    mod=o.modifiers.new('Real edge radius','BEVEL'); mod.width=width; mod.segments=segments
    mod.harden_normals=True
    wn=o.modifiers.new('Face-weighted normals','WEIGHTED_NORMAL'); wn.keep_sharp=True; wn.weight=40
    return o

def box(name,loc,size,material,edge=.002):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    o=bpy.context.object; o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    finish(o,name,material)
    if edge: bevel(o,edge)
    return o

def mesh(name,verts,faces,material,smooth=False):
    d=bpy.data.meshes.new(name);d.from_pydata(verts,[],faces);d.update()
    o=bpy.data.objects.new(name,d);sc.collection.objects.link(o)
    return finish(o,name,material,smooth)

def panel(name,loc,width,height,depth,radius,material,edge=.0006):
    points=[]
    for cx,cz,start in [(width/2-radius,height/2-radius,0),(-width/2+radius,height/2-radius,90),(-width/2+radius,-height/2+radius,180),(width/2-radius,-height/2+radius,270)]:
        for k in range(12):
            a=math.radians(start+k*90/11);points.append((cx+radius*math.cos(a),cz+radius*math.sin(a)))
    N=len(points)
    vs=[(x+loc[0],y+loc[1],z+loc[2]) for y in [-depth/2,depth/2] for x,z in points]
    fs=[tuple(range(N)),tuple(range(2*N-1,N-1,-1))]
    fs += [(i,(i+1)%N,(i+1)%N+N,i+N) for i in range(N)]
    o=mesh(name,vs,fs,material)
    if edge:bevel(o,edge,3)
    return o

def cyl(name,loc,radius,depth,material,rotation=(0,0,0),vertices=64):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius,depth=depth,location=loc,rotation=rotation)
    o=finish(bpy.context.object,name,material,True);bevel(o,min(.0006,depth*.15,radius*.08),3);return o

def sphere(name,loc,scale,material,segments=32,rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,radius=1,location=loc)
    o=bpy.context.object;o.scale=scale;return finish(o,name,material,True)

def tube(name,points,radius,material):
    cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.resolution_u=18;cu.bevel_depth=radius;cu.bevel_resolution=4
    sp=cu.splines.new('BEZIER');sp.bezier_points.add(len(points)-1)
    for p,co in zip(sp.bezier_points,points):p.co=co;p.handle_left_type='AUTO';p.handle_right_type='AUTO'
    o=bpy.data.objects.new(name,cu);sc.collection.objects.link(o);o.data.materials.append(material);return o

def lathe(name,xy,base,profile,material):
    N=128;vs=[]
    for radius,z in profile:
        for i in range(N):
            a=i*math.tau/N;vs.append((xy[0]+radius*math.cos(a),xy[1]+radius*math.sin(a),base+z))
    fs=[]
    for j in range(len(profile)-1):
        for i in range(N):fs.append((j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i))
    fs.extend([tuple(range(N-1,-1,-1)),tuple(range((len(profile)-1)*N,len(profile)*N))])
    return mesh(name,vs,fs,material,True)

def label(name,text,loc,size,material,rotation=(0,0,0),align='CENTER'):
    cu=bpy.data.curves.new(name,'FONT');cu.body=text;cu.size=size;cu.align_x=align;cu.align_y='CENTER';cu.resolution_u=8
    o=bpy.data.objects.new(name,cu);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=rotation;cu.materials.append(material);return o

def area(name,loc,target,power,size,color,shape='DISK',size_y=None):
    d=bpy.data.lights.new(name,'AREA');d.energy=power;d.shape=shape;d.size=size;d.color=color
    if size_y is not None:d.size_y=size_y
    o=bpy.data.objects.new(name,d);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler();return o

# Real photographic wood scan with a restrained, worn varnish layer.
wood=mat('Scanned dark wood, hand-rubbed varnish','#6F4729',0,.34,**{'Coat Weight':.04,'Coat Roughness':.4})
n=wood.node_tree.nodes;l=wood.node_tree.links;b=n.get('Principled BSDF')
tc=n.new('ShaderNodeTexCoord');mapping=n.new('ShaderNodeMapping');mapping.inputs['Scale'].default_value=(1.1097,.5935,1)
l.new(tc.outputs['UV'],mapping.inputs['Vector'])
for filename,socket,color in [('wood_table_large_diff_2k.jpg','Base Color',True),('wood_table_large_rough_2k.jpg','Roughness',False),('wood_table_large_nor_gl_2k.jpg','Normal',False)]:
    t=n.new('ShaderNodeTexImage');t.image=bpy.data.images.load(str(TEX/filename));t.image.colorspace_settings.name='sRGB' if color else 'Non-Color';l.new(mapping.outputs[0],t.inputs[0])
    if socket=='Roughness':
        r=n.new('ShaderNodeMapRange');r.inputs['To Min'].default_value=.44;r.inputs['To Max'].default_value=.63;l.new(t.outputs['Color'],r.inputs['Value']);l.new(r.outputs['Result'],b.inputs[socket])
    elif socket=='Normal':
        normal=n.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.30;l.new(t.outputs['Color'],normal.inputs['Color']);l.new(normal.outputs['Normal'],b.inputs[socket])
    else:l.new(t.outputs['Color'],b.inputs[socket])
desk_z=.73
desk=box('Solid worn oak desktop',(0,0,desk_z-.026),(1.72,.92,.052),wood,.005)
# UV top projects in physical tabletop coordinates, including the front edge.
uv=desk.data.uv_layers.active
for poly in desk.data.polygons:
    for li in poly.loop_indices:
        v=desk.data.vertices[desk.data.loops[li].vertex_index].co
        if abs(poly.normal.z)>.5:uv.data[li].uv=((v.x+.86)/1.72,(v.y+.46)/.92)
        elif abs(poly.normal.y)>.5:uv.data[li].uv=((v.x+.86)/1.72,(v.z+.026)/.052*.045)
        else:uv.data[li].uv=((v.y+.46)/.92,(v.z+.026)/.052*.045)

wall=mat('Charcoal lime plaster','#343632',0,.94)
n=wall.node_tree.nodes;l=wall.node_tree.links;b=n.get('Principled BSDF')
nt=n.new('ShaderNodeTexNoise');nt.inputs['Scale'].default_value=6;nt.inputs['Detail'].default_value=4
cr=n.new('ShaderNodeValToRGB');cr.color_ramp.elements[0].position=.15;cr.color_ramp.elements[0].color=rgb('#434439');cr.color_ramp.elements[1].position=.85;cr.color_ramp.elements[1].color=rgb('#626452')
l.new(nt.outputs['Fac'],cr.inputs[0]);l.new(cr.outputs['Color'],b.inputs['Base Color'])
fine=n.new('ShaderNodeTexNoise');fine.inputs['Scale'].default_value=430;fine.inputs['Detail'].default_value=2
bn=n.new('ShaderNodeBump');bn.inputs['Distance'].default_value=.0005;bn.inputs['Strength'].default_value=.18;l.new(fine.outputs['Fac'],bn.inputs['Height']);l.new(bn.outputs['Normal'],b.inputs['Normal'])
box('Plaster wall',(0,.52,1.5),(4,.08,3),wall,.001)

# An actual room returns the lamp's light to the objects. These passive surfaces
# are outside the camera frame: no hidden fill lights or emissive bounce cards.
room_paint=mat('Warm off-white room paint','#D6CDBB',0,.86)
ceiling_paint=mat('Matte white ceiling','#E4DFD4',0,.92)
floor_paint=mat('Light oak room floor','#B39B79',0,.72)
box('Room left wall',(-1.6,-1.1,1.35),(.08,3.2,2.7),room_paint,0)
box('Room right wall',(1.6,-1.1,1.35),(.08,3.2,2.7),room_paint,0)
box('Wall behind the viewer',(0,-2.75,1.35),(3.2,.08,2.7),room_paint,0)
box('Room ceiling',(0,-1.1,2.72),(3.2,3.35,.08),ceiling_paint,0)
box('Room floor',(0,-1.1,-.04),(3.2,3.35,.08),floor_paint,0)


# Compact turned brass banker's lamp, composed against the original reference.
lamp_start=set(bpy.data.objects)
LX,LY=-.480,.160
HX=LX+.035
LAMP_Z_SCALE=.92
profile=[(.065,0),(.096,0),(.099,.002),(.100,.005),(.100,.018),(.098,.021),(.096,.022),(.096,.024),(.087,.024),(.086,.026),(.086,.031),(.084,.033),(.075,.033),(.073,.035),(.073,.039),(.070,.041),(.060,.044),(.044,.052),(.030,.064),(.023,.078),(.019,.083)]
lathe('Brass base, continuous turned profile',(LX,LY),desk_z,[(r*.76,z*.9) for r,z in profile],brass)
cyl('Felt lamp foot',(LX,LY,desk_z+.001),.070,.002,rubber)
lathe('Stepped stem',(LX,LY),desk_z,[(.014,.078),(.014,.092),(.020,.097),(.020,.125),(.015,.130),(.012,.137),(.0055,.142),(.0055,.254),(.008,.258),(.008,.263),(.006,.267)],brass)
for z in [.098,.126]:cyl('Stem ferrule',(LX,LY,desk_z+z),.0205,.002,brass_dark)
tube('Curved brass yoke',[(HX-.114,LY,desk_z+.287),(HX-.108,LY+.055,desk_z+.275),(LX,LY+.061,desk_z+.267),(HX+.108,LY+.055,desk_z+.275),(HX+.114,LY,desk_z+.287)],.0045,brass)
for side in [-1,1]:
    cyl('Shade pivot boss',(HX+side*.114,LY,desk_z+.287),.008,.014,brass,(0,math.pi/2,0))
    cyl('Pivot screw head',(HX+side*.124,LY,desk_z+.287),.006,.003,brass_dark,(0,math.pi/2,0))
    box('Pivot screw slot',(HX+side*.126,LY,desk_z+.287),(.0006,.008,.0012),brass_dark,.0001)
vs=[];fs=[];RINGS=36;SEGS=128
for j in range(RINGS+1):
    theta=(j/RINGS)*(math.pi/2-.0001);rr=math.cos(theta)
    for i in range(SEGS):
        a=i*math.tau/SEGS
        x=.105*math.copysign(abs(math.cos(a))**.35,math.cos(a))*rr**.24
        y=.070*math.copysign(abs(math.sin(a))**.82,math.sin(a))*rr
        z=.275+.080*math.sin(theta)
        angle=math.radians(-5); yy=y*math.cos(angle)-(z-.287)*math.sin(angle); zz=y*math.sin(angle)+(z-.287)*math.cos(angle)+.287
        vs.append((HX+x,LY+yy,desk_z+zz))
for j in range(RINGS):
    for i in range(SEGS):fs.append((j*SEGS+i,j*SEGS+(i+1)%SEGS,(j+1)*SEGS+(i+1)%SEGS,(j+1)*SEGS+i))
shade=mesh('Cased glass shade, open underside',vs,fs,glass_green,True);shade.data.materials.append(milk)
solid=shade.modifiers.new('Glass wall 2.5 mm','SOLIDIFY');solid.thickness=.0025;solid.offset=-1;solid.material_offset=1;solid.material_offset_rim=1
be=shade.modifiers.new('Fire-polished rim','BEVEL');be.width=.001;be.segments=3
bulb=mat('Frosted warm LED glass','#FFDEB0',0,.4,**{'Emission Color':(1,.63,.30,1),'Emission Strength':10 if args.state!='off' else 0})
sphere('Frosted tubular lamp bulb',(HX,LY,desk_z+.292),(.069,.018,.018),bulb)
cyl('E27 socket',(HX+.073,LY,desk_z+.292),.018,.032,ivory,(0,math.pi/2,0))
if args.state!='off':area('Warm 2700K light inside the shade',(HX,LY,desk_z+.282),(HX,LY,desk_z),4.0,.15,(1,.67,.39),'RECTANGLE',.04)
for i in range(40):
    z=desk_z+.275-i*.0042
    sphere('Pull chain brass bead',(HX+.077,LY-.055,z),(.00145,)*3,brass,12,8)
    if i<39:cyl('Pull chain connector',(HX+.077,LY-.055,z-.0021),.00042,.002,brass,vertices=8)
lathe('Pull chain finial',(HX+.077,LY-.055),desk_z+.094,[(.002,0),(.003,.003),(.003,.010),(.002,.014)],brass)
tube('Lamp power cord',[(LX,LY+.08,desk_z+.007),(LX-.025,.26,desk_z+.003),(LX+.035,.40,desk_z+.003),(LX+.055,.52,.65)],.002,rubber)

# Match the shorter lamp in the original composition; retain a 3D chain in source.
from mathutils import Matrix
lamp_transform=Matrix.Translation((0,0,desk_z)) @ Matrix.Diagonal((1,1,LAMP_Z_SCALE,1)) @ Matrix.Translation((0,0,-desk_z))
for obj in set(bpy.data.objects)-lamp_start:
    obj.matrix_world=lamp_transform @ obj.matrix_world
    if obj.name.startswith('Pull chain'):obj.hide_render=True

# 27 inch iMac, dimensioned from Apple's specification: 65 x 51.6 x 20.3 cm.
MX,MY=.040,.155
body_bottom=desk_z+.071;body_top=desk_z+.516;body_c=(body_top+body_bottom)/2
panel('Aluminum unibody front',(MX,MY,body_c),.650,.445,.012,.017,aluminum,.0008)
panel('Curved rear enclosure',(MX,MY+.026,body_c+.007),.618,.405,.045,.025,aluminum,.005)
glass_c=body_top-.021-.168
panel('Black laminated front glass',(MX,MY-.0075,glass_c),.648,.378,.002,.010,glass_black,.00035)
screen_w,screen_h=.598,.336375
screen_cz=body_top-.023-screen_h/2
panel('Active display',(MX,MY-.0091,screen_cz),screen_w,screen_h,.0007,.0012,screen_mat,.0001)
sphere('Camera lens',(MX,MY-.0096,body_top-.012),(.0014,.0005,.0014),glass_black,24,12)
led=mat('Webcam indicator, unlit','#173520',0,.35)
sphere('Camera status dot',(MX+.008,MY-.0096,body_top-.012),(.0005,.00025,.0005),led,16,8)
# Stand is an actual bent metal strip, not a vertical block.
profile=[(-.082,.002,.082),(-.040,.006,.082),(.025,.011,.078),(.083,.030,.063),(.096,.073,.052),(.093,.126,.047),(.086,.181,.045)]
vs=[]
for y,z,half_w in profile:vs.extend([(MX-half_w,MY+y,desk_z+z),(MX+half_w,MY+y,desk_z+z)])
stand=mesh('Bent aluminum stand',vs,[(i,i+1,i+3,i+2) for i in range(0,len(vs)-2,2)],aluminum,True)
sol=stand.modifiers.new('Stand metal thickness','SOLIDIFY');sol.thickness=.004;sol.offset=-.5
bevel(stand,.003,5)
for x in [-.065,.065]:box('Stand rubber pad',(MX+x,MY-.048,desk_z+.001),(.016,.052,.002),rubber,.001)
# Visible rear cable exits toward the wall.
tube('iMac power cord',[(MX,MY+.06,desk_z+.17),(MX+.012,MY+.12,desk_z+.055),(MX+.03,.40,desk_z+.003),(MX+.02,.53,.60)],.0023,rubber)
# A discreet accurate apple silhouette on the chin, built from curves/meshes.
apple_black=mat('Polished dark logo','#161719',.5,.20)
logo_z=body_bottom+.031
# Trace the actual Apple mark as a flat inlaid mesh (Simple Icons, CC0).
svg=(TEX/'apple-mark.svg').read_text()
tokens=re.findall(r'[MmcCzZ]|[-+]?(?:\d*\.\d+|\d+)',re.search(r'<path d="([^"]+)"',svg).group(1))
cur=Vector((0.,0.));outline=[];i=0;command=None
def logo_outline(points):
    if len(points)>2:
        vs=[(MX+(x-12)*.00088,MY-.00665,logo_z+(12-y)*.00088) for x,y in points]
        mesh('Inlaid logo outline',vs,[tuple(range(len(vs)))],apple_black)
while i<len(tokens):
    if tokens[i].isalpha():command=tokens[i];i+=1
    if command in 'zZ':
        logo_outline(outline);outline=[];command=None;continue
    if command in 'Mm':
        if outline:logo_outline(outline);outline=[]
        pos=Vector((float(tokens[i]),float(tokens[i+1])));i+=2
        cur=cur+pos if command=='m' else pos;outline.append(tuple(cur))
    elif command in 'Cc':
        values=[float(v) for v in tokens[i:i+6]];i+=6
        p1,p2,p3=[Vector(values[k:k+2]) for k in (0,2,4)]
        if command=='c':p1+=cur;p2+=cur;p3+=cur
        for step in range(1,13):
            t=step/12;p=(1-t)**3*cur+3*(1-t)**2*t*p1+3*(1-t)*t*t*p2+t**3*p3
            outline.append(tuple(p))
        cur=p3
logo_outline(outline)

# Full-size Magic Keyboard with numeric keypad: 41.87 x 11.49 cm.
BODY_KX=MX;KX=BODY_KX-.06985;KY=-.080;KW,KD=.4187,.1149
verts=[(BODY_KX+x,KY+y,desk_z+z) for x,y,z in [(-KW/2,-KD/2,.0007),(KW/2,-KD/2,.0007),(KW/2,KD/2,.0007),(-KW/2,KD/2,.0007),(-KW/2,-KD/2,.0027),(KW/2,-KD/2,.0027),(KW/2,KD/2,.0089),(-KW/2,KD/2,.0089)]]
case=mesh('Magic Keyboard aluminum wedge',verts,[(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],aluminum);bevel(case,.0015,4)
rows=[
 [(s,1) for s in ['esc','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12','eject']],
 [(s,1) for s in ['`','1','2','3','4','5','6','7','8','9','0','-','=']]+[('delete',1.5)],
 [('tab',1.5)]+[(s,1) for s in ['Q','W','E','R','T','Y','U','I','O','P','[',']','\\']],
 [('caps',1.75)]+[(s,1) for s in ['A','S','D','F','G','H','J','K','L',';',"'"]]+[('return',1.75)],
 [('shift',2.25)]+[(s,1) for s in ['Z','X','C','V','B','N','M',',','.','/']]+[('shift',2.25)],
 [('control',1.5),('option',1.25),('command',1.5),('',6.0),('command',1.5),('option',1.25),('control',1.5)]
]
for ri,row in enumerate(rows):
    total=sum(w for _,w in row);unit=.268/total;left=KX-.134
    yy=KY+.045-ri*.018
    depth=.0125 if ri==0 else .0156
    for ki,(text,w) in enumerate(row):
        xx=left+unit*w/2;left+=unit*w
        surf=.0027+(yy-KY+KD/2)/KD*.0062
        key=box('Key '+(text or 'space'),(xx,yy,desk_z+surf+.0008),(unit*w-.0018,depth,.0015),ivory,.0007)
        if text:
            size=.0025 if ri==0 or len(text)>1 else .0035
            label('Printed '+text,text,(xx,yy,desk_z+surf+.00161),size,ink)
# Separate navigation cluster and numeric keypad, following Apple's top-down layout.
def extra_key(text,x,ri,width=.0162,depth=None,rowspan=1):
    yy=KY+.045-ri*.018-(rowspan-1)*.009
    depth=depth or (.0125 if ri==0 else .0156+(rowspan-1)*.018)
    surf=.0027+(yy-KY+KD/2)/KD*.0062
    box('Key '+text,(x,yy,desk_z+surf+.0008),(width,depth,.0015),ivory,.0007)
    label('Printed '+text,text,(x,yy,desk_z+surf+.00161),.0025 if len(text)>1 else .0035,ink)
nav_rows=[['F13','F14','F15'],['fn','home','pg up'],['del','end','pg dn']]
for ri,row in enumerate(nav_rows):
    for ci,text in enumerate(row):extra_key(text,BODY_KX+.083+ci*.018,ri)
extra_key('up',BODY_KX+.101,4)
for ci,text in enumerate(['left','down','right']):extra_key(text,BODY_KX+.083+ci*.018,5)
num_rows=[['F16','F17','F18','F19'],['clear','=','/','*'],['7','8','9','-'],['4','5','6','+'],['1','2','3',None],[None,None,'.',None]]
for ri,row in enumerate(num_rows):
    for ci,text in enumerate(row):
        if text:extra_key(text,BODY_KX+.141+ci*.018,ri)
extra_key('0',BODY_KX+.150,5,width=.0342)
extra_key('enter',BODY_KX+.195,4,rowspan=2)
for x in [-.18,.18]:
    for y in [-.043,.043]:cyl('Keyboard foot',(BODY_KX+x,KY+y,desk_z+.00055),.004,.0011,rubber,vertices=24)

# Magic Mouse: 11.35 x 5.71 x 2.16 cm, crowned multi-touch glass over a thin chassis.
UX,UY=.315,-.087
base_vs=[];base_n=96
for z in [.0018,.005]:
    for i in range(base_n):
        a=i*math.tau/base_n
        x=.0265*math.copysign(abs(math.cos(a))**.80,math.cos(a))
        y=.054*math.copysign(abs(math.sin(a))**.65,math.sin(a))
        base_vs.append((UX+x,UY+y,desk_z+z))
base_fs=[tuple(range(base_n-1,-1,-1)),tuple(range(base_n,base_n*2))]
base_fs += [(i,(i+1)%base_n,(i+1)%base_n+base_n,i+base_n) for i in range(base_n)]
base=mesh('Mouse contoured aluminum chassis',base_vs,base_fs,aluminum,True)
bevel(base,.0006,3)
vs=[];fs=[];N=96;R=30
for j in range(R+1):
    t=j/R*math.pi/2;rr=math.cos(t)
    for i in range(N):
        a=i*math.tau/N;x=.02855*math.copysign(abs(math.cos(a))**.80,math.cos(a))*rr;y=.05675*math.copysign(abs(math.sin(a))**.65,math.sin(a))*rr
        vs.append((UX+x,UY+y,desk_z+.004+.0176*math.sin(t)))
for j in range(R):
    for i in range(N):fs.append((j*N+i,j*N+(i+1)%N,(j+1)*N+(i+1)%N,(j+1)*N+i))
mouse=mesh('Seamless curved mouse crown',vs,fs,mouse_white,True)

# Real PAL BT proportions, with tuning scale, three controls, and perforated metal grille.
RX,RY=.460,.155;RW,RD,RH=.092,.115,.153;front=RY-RD/2-.001
box('PAL BT charcoal cabinet',(RX,RY,desk_z+RH/2+.002),(RW,RD,RH),radio_mat,.005)
for x in [-.031,.031]:box('Radio rubber foot',(RX+x,RY,desk_z+.001),(.015,.07,.002),rubber,.001)
cyl('Speaker cloth behind the grille',(RX,front-.0001,desk_z+.044),.030,.001,black,(math.pi/2,0,0))
# The perforations are geometry: a regular mesh of narrow metal webs over dark cloth.
vs=[];fs=[];pitch=.00155;hole=.00055
for iy in range(-20,21):
    for ix in range(-20,21):
        x=ix*pitch+(iy%2)*pitch*.5;z=iy*pitch*.866
        if x*x+z*z > .0289**2:continue
        start=len(vs);S=12
        for ring in [0,1]:
            for k in range(S):
                a=k*math.tau/S
                # Hexagonal tiles meet exactly; circular perforations do not overlap.
                r=hole if ring==0 else pitch*.5/max(abs(math.cos(a)),abs(math.cos(a-math.pi/3)),abs(math.cos(a+math.pi/3)))
                vs.append((RX+x+r*math.cos(a),front-.0013,desk_z+.044+z+r*math.sin(a)))
        for k in range(S):fs.append((start+k,start+S+k,start+S+(k+1)%S,start+(k+1)%S))
mesh('Perforated speaker grille',vs,fs,grille_mat)
bpy.ops.mesh.primitive_torus_add(major_radius=.0297,minor_radius=.0007,major_segments=128,minor_segments=12,location=(RX,front-.0012,desk_z+.044),rotation=(math.pi/2,0,0))
finish(bpy.context.object,'Round speaker grille rim',grille_mat,True)
for x,z,r in [(0,.117,.020),(-.032,.080,.0075),(.032,.080,.0075)]:
    cyl('Radio control bezel',(RX+x,front-.001,desk_z+z),r+.0015,.0015,aluminum_edge,(math.pi/2,0,0))
    cyl('Tuning knob' if r>.01 else 'Radio control knob',(RX+x,front-.004,desk_z+z),r,.006,radio_mat,(math.pi/2,0,0))
    box('Control position marker',(RX+x,front-.0072,desk_z+z+r*.75),(.0007,.0004,.003),ivory,.0001)
for i,f in enumerate(['88','90','92','94','96','98','100','102','104','106','108']):
    a=math.radians(155-i*13);x=RX+.026*math.cos(a);z=desk_z+.117+.026*math.sin(a)
    label('FM scale '+f,f,(x,front-.0009,z),.0021,ivory,(math.pi/2,0,0))
label('Radio maker','Tivoli Audio',(RX-.036,front-.0015,desk_z+.008),.0028,ivory,(math.pi/2,0,0),'LEFT')
label('Radio model','PAL BT',(RX+.037,front-.0015,desk_z+.008),.003,ivory,(math.pi/2,0,0),'RIGHT')
for x,t in [(-.032,'FM  AUX'),(.032,'VOL')]:label('Radio control label',t,(RX+x,front-.001,desk_z+.091),.0019,ivory,(math.pi/2,0,0))
sphere('Power indicator',(RX,front-.001,desk_z+.080),(.0008,.00035,.0008),glass_black,16,8)

# Subtle reflected light from the active LCD; the DOM is composited into this plane.
if args.state!='off':area('Faint LCD spill', (MX,MY-.02,screen_cz),(MX,-.35,desk_z),.12,.54,(.63,.76,1),'RECTANGLE',.28)

# The lamp and faint display spill are the only lighting sources.
# A zero-strength world removes all environment illumination and reflections.
world=bpy.data.worlds.new('Unlit room');world.use_nodes=True;sc.world=world
world.node_tree.nodes.get('Background').inputs['Color'].default_value=(0,0,0,1)
world.node_tree.nodes.get('Background').inputs['Strength'].default_value=0

camdata=bpy.data.cameras.new('Level desk portrait 70mm');cam=bpy.data.objects.new('Desk portrait camera',camdata);sc.collection.objects.link(cam)
cam.location=(0,-2.195,1.19);cam.rotation_euler=(math.pi/2,0,0)
camdata.type='PERSP';camdata.lens=70;camdata.shift_y=-.198;camdata.sensor_width=36;camdata.clip_start=.01;camdata.clip_end=30
camdata.dof.use_dof=True;camdata.dof.focus_distance=(Vector((MX,MY,1.0))-cam.location).length;camdata.dof.aperture_fstop=16
sc.camera=cam
bpy.context.view_layer.update()
corners=[(MX-screen_w/2,MY-.00955,screen_cz+screen_h/2),(MX+screen_w/2,MY-.00955,screen_cz+screen_h/2),(MX+screen_w/2,MY-.00955,screen_cz-screen_h/2),(MX-screen_w/2,MY-.00955,screen_cz-screen_h/2)]
def project(v):
    p=world_to_camera_view(sc,cam,Vector(v));return [p.x,1-p.y]
projection={'screen':[project(c) for c in corners],'lamp':project((HX+.077,LY-.055,desk_z+.185*LAMP_Z_SCALE)),'chain':{'anchor':project((HX+.077,LY-.055,desk_z+.275*LAMP_Z_SCALE)),'tip':project((HX+.077,LY-.055,desk_z+.101*LAMP_Z_SCALE))},'radio':project((RX,front,desk_z+.09)),'width':sc.render.resolution_x,'height':sc.render.resolution_y,'camera':{'position':list(cam.location),'lens':camdata.lens,'fstop':camdata.dof.aperture_fstop,'shift_y':camdata.shift_y,'rotation':list(cam.rotation_euler)},'state':args.state}
(OUT/'projection.json').write_text(json.dumps(projection,indent=2))
if args.state=='clay':
    clay=mat('Clay inspection','#B0B0B0',0,.7)
    sc.view_layers[0].material_override=clay
if args.save_blend:
    bpy.ops.file.pack_all()
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/'lucas-desk.blend'),compress=True)
sc.render.filepath=str(OUT/('desk-'+args.state+'-'+str(args.width)+'.png'))
print('SCENE_READY',len(bpy.data.objects),'objects',len(bpy.data.materials),'materials',flush=True)
bpy.ops.render.render(write_still=True)
print('RENDER_COMPLETE',sc.render.filepath,flush=True)
if args.save_linear:
    sc.render.image_settings.file_format='OPEN_EXR'
    sc.render.image_settings.color_depth='32'
    bpy.data.images['Render Result'].save_render(str(OUT/('desk-'+args.state+'-linear.exr')),scene=sc)
    print('LINEAR_SAVED',args.state,flush=True)

