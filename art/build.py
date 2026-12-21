# Pouls : l'hôpital du hero, reconstruit dans Blender à l'échelle réelle, puis rendu en isométrie exacte.
# Le plan vient du jeu lui-même (scene.json, exporté par le site) : mêmes murs, mêmes meubles, mêmes places.
#
#   blender -b --factory-startup -P art/build.py -- [--scale 4] [--samples 128] [--out art/out] [--save]
#
# Sorties : scene.png (couleur, fond transparent), depth.png (profondeur codée sur 16 bits, R = poids fort,
# G = poids faible), scene.json (où l'image se place dans le repère du jeu).
#
# Repères. Le jeu : x vers le bas à droite de l'écran, y vers le bas à gauche, z vers le haut ; une unité de jeu
# vaut 10 cm. Blender : X = x / 10, Y = -y / 10, Z en mètres. La caméra regarde selon (-1, -1, -1) du jeu :
# une isométrie vraie, la même que iso.js.
import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default):
    return type(default)(argv[argv.index(name) + 1]) if name in argv else default
HERE = os.path.dirname(os.path.abspath(__file__))
SCALE = arg("--scale", 4.0)          # pixels par unité de jeu dans l'image
SAMPLES = arg("--samples", 128)
OUT = os.path.abspath(arg("--out", os.path.join(HERE, "out")))
REGION = arg("--region", "")         # x0,y0,x1,y1 en unités de jeu : ne rendre qu'une partie (essais)
os.makedirs(OUT, exist_ok=True)
SC = json.load(open(os.path.join(HERE, "scene.json"), encoding="utf-8"))

U = 0.1                 # mètres par unité de jeu
WALL_H = .7             # les murs sont coupés à mi-hauteur, comme une maquette qu'on regarde d'en haut : on voit les gens dans les couloirs
CAP = 0.025             # la tranche du mur, en encre
COS30 = math.cos(math.pi / 6)

# ---------------------------------------------------------------- la scène vide
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col_main = bpy.data.collections.new("hopital"); scene.collection.children.link(col_main)
col_glass = bpy.data.collections.new("verre"); scene.collection.children.link(col_glass)

def W(x, y, z=0.0):
    return Vector((x * U, -y * U, z))

# ---------------------------------------------------------------- les matériaux
MATS = {}
def hexc(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in c) + (1.0,)
def mat(name, color, rough=.5, metal=0.0, emit=None, emit_s=0.0, alpha=1.0, trans=0.0, coat=0.0):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexc(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if coat: b.inputs["Coat Weight"].default_value = coat
    if emit: b.inputs["Emission Color"].default_value = hexc(emit); b.inputs["Emission Strength"].default_value = emit_s
    if trans: b.inputs["Transmission Weight"].default_value = trans
    if alpha < 1: b.inputs["Alpha"].default_value = alpha
    MATS[name] = m
    return m

# Le sol : un vinyle en lés de 60 cm, joints à peine visibles.
def floor_mat(name, color, joint="#DCE3E9", size=0.6):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; Lk = nt.links
    b = N["Principled BSDF"]; b.inputs["Roughness"].default_value = .32; b.inputs["Coat Weight"].default_value = .15
    tc = N.new("ShaderNodeTexCoord"); sep = N.new("ShaderNodeSeparateXYZ"); Lk.new(tc.outputs["Object"], sep.inputs[0])
    def line(axis):
        m1 = N.new("ShaderNodeMath"); m1.operation = "DIVIDE"; m1.inputs[1].default_value = size; Lk.new(sep.outputs[axis], m1.inputs[0])
        fr = N.new("ShaderNodeMath"); fr.operation = "FRACT"; Lk.new(m1.outputs[0], fr.inputs[0])
        pp = N.new("ShaderNodeMath"); pp.operation = "PINGPONG"; pp.inputs[1].default_value = .5; Lk.new(fr.outputs[0], pp.inputs[0])
        lt = N.new("ShaderNodeMath"); lt.operation = "LESS_THAN"; lt.inputs[1].default_value = .012; Lk.new(pp.outputs[0], lt.inputs[0])
        return lt
    mx = N.new("ShaderNodeMath"); mx.operation = "MAXIMUM"; Lk.new(line("X").outputs[0], mx.inputs[0]); Lk.new(line("Y").outputs[0], mx.inputs[1])
    mix = N.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs["A"].default_value = hexc(color); mix.inputs["B"].default_value = hexc(joint)
    Lk.new(mx.outputs[0], mix.inputs["Factor"]); Lk.new(mix.outputs["Result"], b.inputs["Base Color"])
    MATS[name] = m
    return m

M = {
    "wall": mat("mur", "#FBFCFD", .8), "cap": mat("tranche", "#1B2738", .7), "facade": mat("facade", "#F3F6F9", .8),
    "white": mat("blanc", "#F6F8FA", .35), "metal": mat("metal", "#C3CCD5", .3, .85), "steel": mat("inox", "#D9DFE5", .22, 1.0),
    "ink": mat("encre", "#2B3A4E", .5), "dark": mat("sombre", "#16202D", .45), "rubber": mat("caoutchouc", "#1F2833", .8),
    "cyan": mat("cyan", "#22D3EE", .4), "cyanD": mat("cyan profond", "#0891B2", .45), "teal": mat("tissu", "#3A8FA8", .85),
    "mattress": mat("matelas", "#E6EDF2", .7), "sheet": mat("drap", "#FFFFFF", .85), "blanket": mat("couverture", "#B9E5EE", .9), "blanketDim": mat("couverture grise", "#DDE4EA", .9),
    "screen": mat("ecran", "#0E1A26", .15, 0, "#0B3B4A", 1.5), "ecg": mat("trace", "#5EEAD4", .3, 0, "#5EEAD4", 6),
    "glass": mat("verre", "#E6FAFD", .08, 0, alpha=.22, trans=.6), "bag": mat("poche", "#E8FBFF", .1, 0, alpha=.6, trans=.6),
    "wood": mat("bois", "#E9DCC8", .6), "red": mat("rouge", "#E5484D", .4), "yellow": mat("jaune", "#F5C543", .5),
    "leaf": mat("feuillage", "#8CC9A8", .8), "leaf2": mat("feuillage clair", "#A9D9BE", .8), "trunk": mat("tronc", "#A28F7A", .9), "pot": mat("pot", "#EEF2F5", .5),
    "asphalt": mat("chaussee", "#CDD4DB", .9), "paint": mat("peinture", "#FFFFFF", .6), "kerb": mat("bordure", "#E7EBEF", .8),
    "box1": mat("carton", "#F1E6D2", .9), "box2": mat("bac", "#D6EEF5", .6),
}
FLOORS = {
    "in": floor_mat("sol", "#F7F8FA"), "cor": floor_mat("sol couloir", "#EEF2F5"), "wai": floor_mat("sol accueil", "#F4F1EE"),
    "crit": floor_mat("sol dechocage", "#F8ECEC", "#EBD5D5"), "uh": floor_mat("sol uhcd", "#EDF4F8"), "img": floor_mat("sol imagerie", "#F1F3F6"),
    "cc": floor_mat("sol consultation", "#F2F6F1"), "core": floor_mat("sol ascenseurs", "#E6EAEF", "#D3DAE1"),
    "walk": floor_mat("trottoir", "#E9EDF0", "#D7DDE3", .5),
}

# ---------------------------------------------------------------- les volumes
def link(o, glass=False):
    (col_glass if glass else col_main).objects.link(o)
    return o

def box(x0, y0, z0, x1, y1, z1, m, bevel=0.0, name="b", glass=False):
    """Une boîte en coordonnées de jeu (x, y en unités, z en mètres)."""
    a, b = W(min(x0, x1), max(y0, y1), min(z0, z1)), W(max(x0, x1), min(y0, y1), max(z0, z1))
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector(((v.co.x + .5) * (b.x - a.x) + a.x, (v.co.y + .5) * (b.y - a.y) + a.y, (v.co.z + .5) * (b.z - a.z) + a.z))
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); o.data.materials.append(m)
    if bevel > 0:
        md = o.modifiers.new("biseau", "BEVEL"); md.width = min(bevel, .45 * min(b.x - a.x, b.y - a.y, b.z - a.z)); md.segments = 3; md.limit_method = "ANGLE"
    return link(o, glass)

def cyl(x, y, z0, z1, r, m, axis="Z", name="c", verts=24, bevel=0.0):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=1.0)
    bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); o.data.materials.append(m)
    if axis == "Z":
        o.location = W(x, y, (z0 + z1) / 2); o.scale = (1, 1, z1 - z0)
    elif axis == "X":   # z0, z1 : bornes en x (unités de jeu) ; le cylindre est centré en (y, hauteur r0)
        o.rotation_euler = (0, math.pi / 2, 0); o.location = W((z0 + z1) / 2, y, x); o.scale = (1, 1, (z1 - z0) * U)
    elif axis == "Y":
        o.rotation_euler = (math.pi / 2, 0, 0); o.location = W(x, (z0 + z1) / 2, y); o.scale = (1, 1, (z1 - z0) * U)
    if bevel:
        md = o.modifiers.new("biseau", "BEVEL"); md.width = bevel; md.segments = 2; md.limit_method = "ANGLE"
    return link(o)

def sphere(x, y, z, r, m, sx=1, sy=1, sz=1, name="s"):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r)
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me); o.data.materials.append(m); o.location = W(x, y, z); o.scale = (sx, sy, sz)
    return link(o)

def torus(x, y, z, R, r, m, axis="X", name="t"):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=48, minor_segments=12, location=W(x, y, z), rotation=(0, math.pi / 2, 0) if axis == "X" else (math.pi / 2, 0, 0))
    o = bpy.context.active_object; o.data.materials.append(m)
    for c in o.users_collection: c.objects.unlink(o)
    for p in o.data.polygons: p.use_smooth = True
    return link(o)

def hsh(*v):
    h = 2166136261
    for c in repr(v).encode(): h = ((h ^ c) * 16777619) & 0xFFFFFFFF
    return h / 4294967296

# ---------------------------------------------------------------- le mobilier, à l'échelle réelle
def bed(x, y, dim=False):
    """Un lit d'hôpital, tête au nord (vers -y) : 90 × 190 cm, plan de couchage à 55 cm."""
    box(x + .8, y + 1.5, .16, x + 8.2, y + 17.5, .30, M["metal"], .01)                       # châssis
    box(x + 3.6, y + 6, .05, x + 5.4, y + 13, .18, M["ink"], .01)                             # colonne
    for (wx, wy) in ((x + 1.2, y + 2), (x + 7.8, y + 2), (x + 1.2, y + 17), (x + 7.8, y + 17)):
        cyl(wx, wy, 0, .1, .05, M["rubber"], verts=12); box(wx - .25, wy - .25, .1, wx + .25, wy + .25, .17, M["metal"])
    box(x + .4, y + .4, .30, x + 8.6, y + 18.6, .52, M["mattress"], .05)                     # matelas
    box(x + .3, y + .3, .40, x + 8.7, y + 18.7, .53, M["sheet"], .04)                         # drap
    box(x + 1.4, y + 1, .53, x + 7.6, y + 4.4, .64, M["sheet"], .06)                          # oreiller
    box(x + .1, y + 8.5, .44, x + 8.9, y + 18.8, .565, M["blanketDim" if dim else "blanket"], .03)  # couverture
    box(x + .2, y - .9, .2, x + 8.8, y - .1, .95, M["white"], .03)                            # tête de lit
    box(x + .2, y - .9, .88, x + 8.8, y - .1, .95, M["cyanD" if not dim else "metal"], .01)
    box(x + .4, y + 18.9, .25, x + 8.6, y + 19.5, .72, M["white"], .03)                       # pied de lit
    for sx in (x - .1, x + 9.1):                                                              # barrières
        box(sx - .15, y + 3, .6, sx + .15, y + 11, .64, M["metal"], .005)
        for py in (y + 3.4, y + 10.6): box(sx - .15, py - .15, .5, sx + .15, py + .15, .64, M["metal"])

def monitor(x, y):
    cyl(x, y, 0, .03, .26, M["ink"], verts=20); cyl(x, y, .03, 1.25, .022, M["metal"], verts=12)
    box(x - 2.6, y - .55, 1.18, x + 2.6, y + .55, 1.56, M["white"], .03)
    box(x - 2.2, y + .5, 1.22, x + 2.2, y + .62, 1.52, M["screen"], .005)
    for i, (a, b) in enumerate([(-1.8, -.6), (-.6, -.2), (-.2, .3), (.3, 1.8)]):
        zz = [1.36, 1.36, 1.44, 1.36][i]
        box(x + a, y + .62, zz - .006, x + b, y + .64, zz + .006, M["ecg"])
    box(x - 1.8, y + .62, 1.27, x - .4, y + .64, 1.29, M["cyan"])

def iv_pole(x, y):
    cyl(x, y, 0, .04, .25, M["ink"], verts=5); cyl(x, y, .04, 1.95, .012, M["steel"], verts=10)
    box(x - 1.6, y - .1, 1.9, x + 1.6, y + .1, 1.92, M["steel"])
    box(x + .4, y - .3, 1.55, x + 1.6, y + .3, 1.85, M["bag"], .02); cyl(x + 1, y, 1.0, 1.55, .004, M["bag"], verts=6)

def cabinet(x, y, w, d, sink=True, h=.9):
    front_y = w >= d
    box(x + .3, y + .3, 0, x + w - .3, y + d - .3, .1, M["dark"])                             # socle en retrait
    box(x, y, .1, x + w, y + d, h - .03, M["white"], .01)
    box(x - .1, y - .1, h - .03, x + w + .1, y + d + .1, h, M["metal"], .005)                 # plan de travail
    n = max(1, round((w if front_y else d) / 5))
    for i in range(n + 1):
        if front_y:
            px = x + i * w / n
            if 0 < i < n: box(px - .04, y + d, .12, px + .04, y + d + .02, h - .06, M["metal"])
            if i < n: box(x + (i + .5) * w / n - .8, y + d, h - .2, x + (i + .5) * w / n + .8, y + d + .25, h - .17, M["ink"])
        else:
            py = y + i * d / n
            if 0 < i < n: box(x + w, py - .04, .12, x + w + .02, py + .04, h - .06, M["metal"])
            if i < n: box(x + w, y + (i + .5) * d / n - .8, h - .2, x + w + .25, y + (i + .5) * d / n + .8, h - .17, M["ink"])
    if sink:
        if front_y: bx0, by0, bx1, by1 = x + 1, y + .9, x + w / 2 - .4, y + d - .9
        else: bx0, by0, bx1, by1 = x + .9, y + 1, x + w - .9, y + d / 2 - .4
        box(bx0, by0, h - .14, bx1, by1, h + .002, M["steel"], .02)
        fx, fy = (bx0 + bx1) / 2, by0 + .3 if front_y else (bx0 + .3, (by0 + by1) / 2)
        if front_y: cyl(fx, by0 + .3, h, h + .28, .015, M["steel"], verts=10); box(fx - .1, by0 + .3, h + .25, fx + .1, by0 + 1.6, h + .28, M["steel"])
        else: cyl(bx0 + .3, (by0 + by1) / 2, h, h + .28, .015, M["steel"], verts=10); box(bx0 + .3, (by0 + by1) / 2 - .1, h + .25, bx0 + 1.6, (by0 + by1) / 2 + .1, h + .28, M["steel"])

def shelf(x, y, w, d, h=1.55):
    for (px, py) in ((x + .2, y + .2), (x + w - .2, y + .2), (x + .2, y + d - .2), (x + w - .2, y + d - .2)):
        box(px - .2, py - .2, 0, px + .2, py + .2, h, M["metal"])
    levels = [.12, .5, .9, 1.3, h - .02]
    for z in levels: box(x, y, z - .025, x + w, y + d, z, M["white"], .003)
    along = w >= d
    for li, z in enumerate(levels[:-1]):
        u, L_ = .4, (w if along else d) - .4
        i = 0
        while u < L_ - 1.5:
            r = hsh(x, y, li, i); s = 2 + 3 * hsh(i, x, li)
            if r < .78:
                hh = .16 + .16 * hsh(li, i, y)
                mm = M["box1"] if r < .35 else M["box2"] if r < .6 else M["white"]
                if along: box(x + u, y + .4, z, x + u + s, y + d - .4, z + hh, mm, .01)
                else: box(x + .4, y + u, z, x + w - .4, y + u + s, z + hh, mm, .01)
            u += s + .4; i += 1

def bench(x, c, n=3):
    w = n * 6.2 + .4
    box(x + .4, c - .5, .3, x + w - .4, c + .5, .36, M["metal"])                                # poutre
    for lx in (x + 1, x + w - 1):
        box(lx - .3, c - 2, 0, lx + .3, c + 2, .3, M["metal"], .01)
    for i in range(n):
        sx = x + .2 + i * 6.2
        box(sx + .3, c - 2.4, .38, sx + 5.9, c + 2.6, .45, M["teal"], .04)                       # assise
        box(sx + .3, c - 3.0, .45, sx + 5.9, c - 2.4, .86, M["teal"], .04)                       # dossier
        if i: box(sx - .25, c - 2, .45, sx + .25, c + 2, .62, M["ink"], .02)                      # accoudoir

def stool(x, y):
    cyl(x, y, 0, .03, .22, M["ink"], verts=5); cyl(x, y, .03, .5, .025, M["steel"], verts=10); cyl(x, y, .5, .56, .19, M["dark"], verts=20, bevel=.02)

def plant(x, y):
    cyl(x, y, 0, .42, .17, M["pot"], verts=20, bevel=.02)
    for i in range(7):
        a = i * 2.4; rr = 1 + .6 * hsh(x, y, i)
        sphere(x + math.cos(a) * rr, y + math.sin(a) * rr, .62 + .3 * hsh(i, x, y), .22 + .06 * hsh(y, i), M["leaf" if i % 2 else "leaf2"], 1, 1, 1.25)

def tree(x, y):
    cyl(x, y, 0, 1.3, .09, M["trunk"], verts=10)
    for i, (dx, dy, z, r) in enumerate(((0, 0, 1.9, .9), (1.6, 1, 1.55, .62), (-1.3, .9, 1.7, .66), (.3, -1.4, 2.25, .58))):
        sphere(x + dx, y + dy, z, r, M["leaf" if i % 2 else "leaf2"])
    cyl(x, y, 0, .005, .55, M["kerb"], verts=20)

def chair(x, y):
    box(x - 2.6, y - 2.4, .1, x + 2.6, y + 2.6, .46, M["teal"], .06)
    box(x - 2.6, y - 3.4, .1, x + 2.6, y - 2.4, .88, M["teal"], .06)
    for sx in (x - 2.9, x + 2.6): box(sx, y - 3.2, .1, sx + .3, y + 2.4, .64, M["ink"], .03)
    for (px, py) in ((x - 2.2, y - 2.8), (x + 2.2, y - 2.8), (x - 2.2, y + 2.2), (x + 2.2, y + 2.2)): box(px - .2, py - .2, 0, px + .2, py + .2, .1, M["steel"])

def desk(x, y, w, d, h=.75):
    box(x, y, h - .03, x + w, y + d, h, M["wood"], .008)
    box(x + .2, y + .2, 0, x + .6, y + d - .2, h - .03, M["white"])
    box(x + w - .6, y + .2, 0, x + w - .2, y + d - .2, h - .03, M["white"])
    box(x + .6, y + .4, .3, x + w - .6, y + .7, h - .03, M["white"])

def counter(x, y, w, d, h=1.05):
    box(x, y, 0, x + w, y + d, h - .04, M["white"], .015)
    box(x - .2, y - .2, h - .04, x + w + .2, y + d + .2, h, M["wood"], .008)
    if w >= d: box(x, y + d, .1, x + w, y + d + .05, .18, M["cyanD"])
    else: box(x + w, y, .1, x + w + .05, y + d, .18, M["cyanD"])

def screen(x, y, zg, ax=True):
    h = 1.05 if zg > 4 else .75
    if ax:
        box(x - .6, y - .6, h, x + .6, y + .6, h + .015, M["ink"]); box(x - .15, y - .15, h, x + .15, y + .15, h + .14, M["ink"])
        box(x - 2.4, y - .2, h + .1, x + 2.4, y + .2, h + .4, M["dark"], .005); box(x - 2.2, y - .22, h + .12, x + 2.2, y - .19, h + .38, M["screen"])
    else:
        box(x - .6, y - .6, h, x + .6, y + .6, h + .015, M["ink"]); box(x - .15, y - .15, h, x + .15, y + .15, h + .14, M["ink"])
        box(x - .2, y - 2.4, h + .1, x + .2, y + 2.4, h + .4, M["dark"], .005); box(x - .22, y - 2.2, h + .12, x - .19, y + 2.2, h + .38, M["screen"])

def ct(x, y, big=False):
    """Le scanner (ou l'IRM) : l'anneau, et sa table qui sort vers l'ouest."""
    hgt = 1.9 if big else 1.75
    box(x, y, 0, x + (7 if big else 6), y + 22, hgt, M["white"], .18)
    cz = .98
    box(x + (7 if big else 6) - .5, y + 11 - .9, .2, x + (7 if big else 6) + .02, y + 11 + .9, .26, M["cyanD"])
    cyl(cz, y + 11, x - .05, x + (7 if big else 6) + .05, .36 if not big else .42, M["dark"], axis="X", verts=40)
    torus(x + (7 if big else 6) + .02, y + 11, cz, .4 if not big else .46, .05, M["metal"], "X")
    box(x - 4, y + 9, 0, x - 1, y + 13, .62, M["white"], .05)                                     # socle de la table
    box(x - 24, y + 8.2, .66, x + 2, y + 13.8, .74, M["white"], .06)                              # table
    box(x - 23, y + 8.8, .74, x + 1, y + 13.2, .8, M["mattress"], .04)

def xray(x, y):
    """La radio : table, colonne et tube au-dessus, statif mural."""
    box(x + 2, y + 1, 0, x + 6, y + 5, .65, M["white"], .05); box(x + 18, y + 1, 0, x + 22, y + 5, .65, M["white"], .05)
    box(x, y, .65, x + 24, y + 6, .74, M["white"], .05); box(x + 1, y + .6, .74, x + 23, y + 5.4, .79, M["mattress"], .03)

def xray_col(x, y):
    box(x, y, 0, x + 3.5, y + 6, 2.05, M["white"], .06)
    box(x - 14, y + 1.5, 1.62, x + .5, y + 4.5, 1.72, M["metal"], .03)                            # bras
    box(x - 17, y + .5, 1.35, x - 11, y + 5.5, 1.62, M["white"], .06)                             # tube
    box(x - 16, y + 1.5, 1.3, x - 12, y + 4.5, 1.35, M["dark"])

def bucky(x, y, w, d):
    box(x, y + d / 2 - 1.2, 0, x + w, y + d / 2 + 1.2, 1.85, M["metal"], .03)
    box(x + w - .2, y + 1, .9, x + w + 1, y + d - 1, 1.6, M["white"], .04)

def crash_cart(x, y, w, d):
    for (wx, wy) in ((x + .6, y + .6), (x + w - .6, y + .6), (x + .6, y + d - .6), (x + w - .6, y + d - .6)): cyl(wx, wy, 0, .08, .05, M["rubber"], verts=10)
    box(x, y, .08, x + w, y + d, .98, M["red"], .02)
    for z in (.3, .52, .74): box(x + w, y + .5, z, x + w + .03, y + d - .5, z + .02, M["dark"])
    box(x - .1, y - .1, .98, x + w + .1, y + d + .1, 1.0, M["ink"])
    box(x + .5, y + 1, 1.0, x + w - .5, y + 3.5, 1.22, M["yellow"], .03)                          # défibrillateur

def med_cart(x, y, w, d, h=.92):
    for (wx, wy) in ((x + .6, y + .6), (x + w - .6, y + .6), (x + .6, y + d - .6), (x + w - .6, y + d - .6)): cyl(wx, wy, 0, .08, .05, M["rubber"], verts=10)
    box(x, y, .08, x + w, y + d, h, M["white"], .02)
    for i in range(4):
        z = .2 + i * (h - .25) / 4
        if w >= d: box(x + .4, y + d, z, x + w - .4, y + d + .03, z + .02, M["cyanD"])
        else: box(x + w, y + .4, z, x + w + .03, y + d - .4, z + .02, M["cyanD"])

def lift(x, y, w, d):
    for i in (0, 1):
        cx, cy, cw, cd = x + 5, y + 4 + i * (d / 2 - 1), w - 12, d / 2 - 7
        box(cx, cy, 0, cx + cw, cy + cd, .012, M["steel"])
        a, b = cy + cd / 2 - 6, cy + cd / 2 + 6
        # Les portes palières sont dessinées par le jeu (elles s'ouvrent, se ferment) ; ici, seulement le seuil.
        box(x + w - .2, a, 0, x + w + .7, b, .02, M["dark"], .002)
        box(x + w + .7, b + .8, .95, x + w + .8, b + 1.6, 1.1, M["ink"])                         # boutons

def tv(x, y, w, d, zg):
    box(x, y, 1.3, x + w, y + d + .3, 1.95, M["dark"], .01); box(x + .3, y + d + .3, 1.34, x + w - .3, y + d + .32, 1.91, M["screen"])

def round_table(x, y, r):
    cyl(x, y, 0, .03, r * .3 * U, M["ink"], verts=24); cyl(x, y, .03, .7, .04, M["steel"], verts=10)
    cyl(x, y, .7, .74, r * U, M["wood"], verts=40, bevel=.01)

def bollard(x, y):
    cyl(x, y, 0, .9, .09, M["ink"], verts=16, bevel=.02); cyl(x, y, .78, .82, .092, M["yellow"], verts=16)

# ---------------------------------------------------------------- les murs
def wall(x0, y0, x1, y1, gaps=(), th=1.6):
    ax = y0 == y1; a1 = x1 if ax else y1; f = y0 if ax else x0
    u = (x0 if ax else y0) - th / 2
    cuts = sorted([(c - w / 2, c + w / 2) for c, w in gaps]) + [(a1 + th / 2, 0)]
    fac = th > 2
    for g0, g1 in cuts:
        if g0 - u > .2:
            if ax: X0_, Y0_, X1_, Y1_ = u, f - th / 2, g0, f + th / 2
            else: X0_, Y0_, X1_, Y1_ = f - th / 2, u, f + th / 2, g0
            box(X0_, Y0_, 0, X1_, Y1_, WALL_H, M["facade" if fac else "wall"], name="mur")
            box(X0_, Y0_, WALL_H, X1_, Y1_, WALL_H + CAP, M["cap"], name="tranche")
            box(X0_ - .02 if not ax else X0_, Y0_ - .02 if ax else Y0_, 0, X1_ + (.02 if not ax else 0), Y1_ + (.02 if ax else 0), .08, M["kerb"], name="plinthe")
        u = g1

def glass(x, y, w, d):
    box(x, y, 0, x + w, y + d, WALL_H, M["glass"], name="vitre", glass=True)
    box(x, y, WALL_H - .03, x + w, y + d, WALL_H, M["metal"], name="cadre")

# ---------------------------------------------------------------- les abords
def site(X0, Y0, X1, Y1, clear):
    o, rw, e = 34, 46, 160
    box(X0 - o - rw - e, Y0 - o - rw - e, -.05, X1 + o + rw + e, Y1 + o + rw + e, -.002, M["asphalt"], name="chaussee")
    box(X0 - o, Y0 - o, -.002, X1 + o, Y1 + o, .12, FLOORS["walk"], name="trottoir")
    box(X0 - o - .6, Y0 - o - .6, -.002, X1 + o + .6, Y1 + o + .6, .1, M["kerb"], name="bordure")
    dash = 10
    for (xa, ya, xb, yb) in ((X0 - o - rw / 2, Y0 - e, X0 - o - rw / 2, Y1 + e), (X0 - e, Y0 - o - rw / 2, X1 + e, Y0 - o - rw / 2),
                             (X0 - e, Y1 + o + rw / 2, X1 + e, Y1 + o + rw / 2), (X1 + o + rw / 2, Y0 - e, X1 + o + rw / 2, Y1 + e)):
        L_ = math.hypot(xb - xa, yb - ya); n = int(L_ / (2 * dash))
        for i in range(n):
            t0, t1 = i * 2 * dash / L_, (i * 2 * dash + dash) / L_
            ax_, ay_, bx_, by_ = xa + (xb - xa) * t0, ya + (yb - ya) * t0, xa + (xb - xa) * t1, ya + (yb - ya) * t1
            if xa == xb: box(ax_ - .4, ay_, -.002, ax_ + .4, by_, .003, M["paint"], name="ligne")
            else: box(ax_, ay_ - .4, -.002, bx_, ay_ + .4, .003, M["paint"], name="ligne")
    free = lambda x, y: all(math.hypot(x - cx, y - cy) > r for cx, cy, r in clear)
    x = X0 - 20
    while x <= X1 + 20:
        if free(x, Y0 - 22): tree(x, Y0 - 22)
        if free(x, Y1 + 22): tree(x, Y1 + 22)
        x += 38
    y = Y0 + 18
    while y <= Y1 - 10:
        if free(X0 - 22, y): tree(X0 - 22, y)
        if free(X1 + 22, y): tree(X1 + 22, y)
        y += 38
    # L'aire des ambulances, et le totem URGENCES.
    # Les deux aires des ambulances, sur le parvis : chacune 2,1 × 7,4 m et, derrière, la zone de déchargement hachurée.
    Y_ = lambda a, b, c, d: box(a, b, .12, c, d, .126, M["yellow"], name="aire")
    for cy in (38, -62):
        ax0, ay0, ax1, ay1 = X0 - 33.6, cy - 44, X0 - 12.6, cy + 30
        for (a, b, c, d) in ((ax0, ay0, ax0 + .8, ay1), (ax1 - .8, ay0, ax1, ay1), (ax0, ay0, ax1, ay0 + .8), (ax0, ay1 - .8, ax1, ay1), (ax0, ay0 + 16, ax1, ay0 + 16.8)):
            Y_(a, b, c, d)
        for i in range(7):
            y_ = ay0 + 2 + i * 2.2
            Y_(ax0 + 1.6, y_, ax1 - 1.6, y_ + .8)
    box(X0 - 24, -26, 0, X0 - 22, -22, 2.4, M["white"], .03, name="totem"); box(X0 - 22.05, -25.6, 1.7, X0 - 21.95, -22.4, 2.3, M["red"], name="croix")

def zebra(x, y, w, d):
    u = y + 2
    while u < y + d - 2:
        box(x, u, -.002, x + w, u + 3, .004, M["paint"], name="passage"); u += 6

# ---------------------------------------------------------------- le plan
Z_FLOOR = {"in": 0.0, "cor": .001, "wai": .002, "crit": .002, "uh": .002, "img": .002, "cc": .002, "core": .003}
def generic(cls, x, y, w, d, h, z=0, r=0):
    if cls == "glass": return glass(x, y, w, d)
    if cls == "scr": return tv(x, y, w, d, z)
    if h >= 11: return xray_col(x, y)
    if h >= 9: return bucky(x, y, w, d)
    if abs(h - 4.2) < .01: return counter(x, y, w, d)
    if abs(h - 3.6) < .01:
        if w == 24 and d == 6: return xray(x, y)
        return desk(x, y, w, d)
    if abs(h - 4.4) < .01: return crash_cart(x, y, w, d)
    if abs(h - 4) < .01: return med_cart(x, y, w, d)
    if abs(h - 3) < .01: return box(x, y, 0, x + w, y + d, .55, M["box1"], .02)
    return box(x, y, z * .2, x + w, y + d, (z + h) * .2, M["white"], .02)

for p in SC["props"]:
    t, a = p["t"], p["a"]
    if t == "site": site(*a[:4], a[4])
    elif t == "zebra": zebra(*a)
    elif t == "floor":
        cls, x, y, w, d = a
        box(x, y, -.01, x + w, y + d, Z_FLOOR.get(cls, 0) + .121, FLOORS.get(cls, FLOORS["in"]), name="sol " + cls)
    elif t == "wall": wall(a[0], a[1], a[2], a[3], a[4] if len(a) > 4 else [], a[5] if len(a) > 5 else 1.6)
    elif t == "slide":
        ax, f, frm = a[0], a[1], a[2]; ln = a[3] if len(a) > 3 else 11.5
        glass(frm, f + .8, ln, .6) if ax else glass(f + .8, frm, .6, ln)
    elif t == "bench": bench(*a)
    elif t == "screen": screen(*a)
    elif t == "stool": stool(a[0], a[1])
    elif t == "plant": plant(*a)
    elif t == "cabinet":
        x, y, w, d = a[:4]; sink = a[5] if len(a) > 5 else True
        cabinet(x, y, w, d, sink)
    elif t == "shelf": shelf(*a[:4])
    elif t == "ivPole": iv_pole(a[0], a[1])
    elif t == "monitor": monitor(a[0], a[1])
    elif t == "bedUnit": bed(a[0], a[1], len(a) > 2 and "dim" in a[2])
    elif t == "chair": chair(*a)
    elif t == "scanner": ct(*a)
    elif t == "lift": lift(*a)
    elif t == "tree": tree(*a)
    elif t == "S": generic(*a)
    elif t == "C":
        cls, x, y, r = a[:4]
        bollard(x, y) if r < 2 else round_table(x, y, r)
    elif t == "G": ct(a[1]["x"], a[1]["y"], True)

# Le sol du bâtiment est posé sur le trottoir (12 cm) : tout ce qui est dedans est relevé d'autant.
FL = .121
for o in col_main.objects:
    if not o.name.startswith(("chaussee", "trottoir", "bordure", "ligne", "passage", "sol ", "aire")): o.location.z += FL
for o in col_glass.objects: o.location.z += FL

# ---------------------------------------------------------------- la caméra : l'isométrie du jeu
R = Vector((1, 1, 0)).normalized(); UP = Vector((-1, 1, 2)).normalized(); BACK = Vector((1, -1, 1)).normalized()
PX_PER_M = SCALE * 10 * 2 / math.sqrt(2) * COS30
x0, y0, x1, y1 = [float(v) for v in (REGION.split(",") if REGION else SC["bounds"])]
corners = [(x0, y0), (x1, y0), (x0, y1), (x1, y1)]
ux = [(x - y) * COS30 for x, y in corners]; uy = [(x + y) / 2 for x, y in corners]
ux0, ux1, uy0, uy1 = min(ux), max(ux), min(uy) - 4, max(uy) + 2      # un peu de marge en haut pour ce qui dépasse
Wpx, Hpx = math.ceil((ux1 - ux0) * SCALE), math.ceil((uy1 - uy0) * SCALE)
uxc, uyc = (ux0 + ux1) / 2, (uy0 + uy1) / 2
gx = (uxc / COS30 + 2 * uyc) / 2; gy = (2 * uyc - uxc / COS30) / 2      # le point au sol qui tombe au centre
target = W(gx, gy, 0)
cam_d = bpy.data.cameras.new("iso"); cam_d.type = "ORTHO"; cam_d.ortho_scale = max(Wpx, Hpx) / PX_PER_M
cam_d.clip_start = .1; cam_d.clip_end = 400
cam = bpy.data.objects.new("iso", cam_d); scene.collection.objects.link(cam)
cam.matrix_world = Matrix((R, UP, BACK)).transposed().to_4x4(); cam.location = target + BACK * 150
scene.camera = cam
scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = Wpx, Hpx, 100

# ---------------------------------------------------------------- la lumière
world = bpy.data.worlds.new("ciel"); scene.world = world; world.use_nodes = True
bg = world.node_tree.nodes["Background"]; bg.inputs[0].default_value = hexc("#EAF2F8"); bg.inputs[1].default_value = .9
sun_d = bpy.data.lights.new("soleil", "SUN"); sun_d.energy = 3.2; sun_d.angle = math.radians(4); sun_d.color = (1, .98, .95)
sun = bpy.data.objects.new("soleil", sun_d); scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(42), 0, math.radians(-28))

# ---------------------------------------------------------------- le rendu
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"; prefs.get_devices()
for d in prefs.devices: d.use = d.type == "OPTIX"
scene.cycles.device = "GPU"; scene.cycles.samples = SAMPLES; scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.render.film_transparent = True
scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Punchy"; scene.view_settings.exposure = .45
# Le trait d'encre, comme sur les personnages : un style dessin animé, des volumes lisibles.
scene.render.use_freestyle = True; scene.render.line_thickness_mode = "ABSOLUTE"; scene.render.line_thickness = 1.2
fs = scene.view_layers[0].freestyle_settings; fs.crease_angle = math.radians(120)
ls = fs.linesets[0] if fs.linesets else fs.linesets.new("trait")
if ls.linestyle is None: ls.linestyle = bpy.data.linestyles.new("encre")
ls.select_silhouette = ls.select_border = ls.select_crease = ls.select_external_contour = True
ls.linestyle.color = (.07, .1, .16); ls.linestyle.alpha = .55; ls.linestyle.thickness = 1.2
scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_mode = "RGBA"
scene.render.filepath = os.path.join(OUT, "scene.png")
bpy.ops.render.render(write_still=True)
scene.render.use_freestyle = False

# La profondeur : chaque surface peint sa clé x + y + z (en unités de jeu), sans lissage ni verre.
# Plus la clé est grande, plus la surface est proche de l'œil. Un personnage debout en (x, y) a, à hauteur h,
# la clé x + y + h : le jeu compare les deux, pixel par pixel.
dm = bpy.data.materials.new("profondeur"); dm.use_nodes = True
nt = dm.node_tree; N = nt.nodes; Lk = nt.links; N.clear()
geo = N.new("ShaderNodeNewGeometry"); sep = N.new("ShaderNodeSeparateXYZ"); Lk.new(geo.outputs["Position"], sep.inputs[0])
a1 = N.new("ShaderNodeMath"); a1.operation = "SUBTRACT"; Lk.new(sep.outputs[0], a1.inputs[0]); Lk.new(sep.outputs[1], a1.inputs[1])
a2 = N.new("ShaderNodeMath"); a2.operation = "ADD"; Lk.new(a1.outputs[0], a2.inputs[0]); Lk.new(sep.outputs[2], a2.inputs[1])
a3 = N.new("ShaderNodeMath"); a3.operation = "ADD"; a3.inputs[1].default_value = 100.0; Lk.new(a2.outputs[0], a3.inputs[0])
em = N.new("ShaderNodeEmission"); Lk.new(a3.outputs[0], em.inputs[1]); em.inputs[0].default_value = (1, 1, 1, 1)
out = N.new("ShaderNodeOutputMaterial"); Lk.new(em.outputs[0], out.inputs[0])
scene.view_layers[0].material_override = dm
for o in col_glass.objects: o.hide_render = True
scene.world = None
sun.hide_render = True
scene.cycles.samples = 1; scene.cycles.use_denoising = False; scene.cycles.filter_width = .01
scene.view_settings.view_transform = "Standard"; scene.view_settings.look = "None"; scene.view_settings.exposure = 0
scene.render.image_settings.file_format = "OPEN_EXR"; scene.render.image_settings.color_depth = "32"; scene.render.image_settings.color_mode = "RGBA"
scene.render.filepath = os.path.join(OUT, "depth.exr")
bpy.ops.render.render(write_still=True)

import numpy as np
img = bpy.data.images.load(os.path.join(OUT, "depth.exr"))
px = np.array(img.pixels[:], dtype=np.float32).reshape(Hpx, Wpx, 4)[::-1]
key = (px[..., 0] - 100.0) / U                                   # mètres -> unités de jeu
cov = px[..., 3] > .5
K0 = -600.0                                            # clé = (valeur codée) / 32 + K0 ; 0 = rien
enc = np.where(cov, np.clip((key - K0) * 32, 1, 65535), 0).astype(np.uint16)
rgba = np.zeros((Hpx, Wpx, 4), dtype=np.float32)
rgba[..., 0] = (enc >> 8) / 255.0; rgba[..., 1] = (enc & 255) / 255.0; rgba[..., 3] = 1.0
dimg = bpy.data.images.new("depth", Wpx, Hpx, alpha=True, float_buffer=False)
dimg.colorspace_settings.name = "Non-Color"
dimg.pixels = rgba[::-1].ravel()
dimg.filepath_raw = os.path.join(OUT, "depth.png"); dimg.file_format = "PNG"; dimg.save()
json.dump({"scale": SCALE, "ux0": ux0, "uy0": uy0, "w": Wpx, "h": Hpx, "k0": K0, "kq": 32}, open(os.path.join(OUT, "scene.json"), "w"))
print("RENDU", Wpx, Hpx, "objets", len(col_main.objects))
if "--save" in argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "hopital.blend"))
