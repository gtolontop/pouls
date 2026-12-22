# Pouls : l'hôpital du hero, construit dans Blender en style dessin animé, puis exporté en maillages légers.
# Le plan vient du jeu lui-même (site/assets/hero/plan.js, écrit dans scene.json par export_plan.mjs) : mêmes murs, mêmes meubles, mêmes places.
#
#   blender -b --factory-startup -P art/build.py -- [--kit] [--out site/assets/art] [--samples 256] [--no-light] [--save]
#
# --kit : les salles du jeu, une par une (art/kit.json, écrit par export_plan.mjs), au lieu du plan des urgences. Sorties : kit.bin.gz,
# kit.json et une image de lumière par salle, dans art/out/kit/.
#
# Sorties : set.bin.gz et set.json (le décor, dessiné en direct comme les personnages : net à tous les zooms), et light.png
# (la lumière sur les sols vue de dessus, calculée par Cycles : ombres douces des murs, des meubles et des arbres).
#
# Repères. Le jeu : x vers le bas à droite de l'écran, y vers le bas à gauche, z vers le haut ; une unité de jeu
# vaut 10 cm. Blender : X = x / 10, Y = -y / 10, Z en mètres. Ce qui bouge est dans art/models.py.
import bpy, bmesh, gzip, json, math, os, struct, sys
from mathutils import Vector, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default):
    return type(default)(argv[argv.index(name) + 1]) if name in argv else default
HERE = os.path.dirname(os.path.abspath(__file__))
SAMPLES = arg("--samples", 256)
OUT = os.path.abspath(arg("--out", os.path.join(HERE, "..", "site", "assets", "art")))
os.makedirs(OUT, exist_ok=True)
KIT = "--kit" in argv
SC = json.load(open(os.path.join(HERE, "kit.json" if KIT else "scene.json"), encoding="utf-8"))

U = 0.1                 # mètres par unité de jeu
WALL_H = .62            # les murs sont coupés à mi-hauteur, comme une maquette qu'on regarde d'en haut : on voit les gens dans les couloirs
CAP = 0.05              # le dessus du mur, arrondi

# ---------------------------------------------------------------- la scène vide
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
col_main = bpy.data.collections.new("hopital"); scene.collection.children.link(col_main)
col_shade = bpy.data.collections.new("ombres"); scene.collection.children.link(col_shade)
col_glass = bpy.data.collections.new("verre"); scene.collection.children.link(col_glass)

def W(x, y, z=0.0):
    return Vector((x * U, -y * U, z))

# ---------------------------------------------------------------- les matériaux
MATS = {}
def hexc(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in c) + (1.0,)
def m(color, rough=.6, metal=0.0, emit=0.0, alpha=1.0):
    """Une matière par couleur."""
    key = (color, rough, metal, emit, alpha)
    if key in MATS: return MATS[key]
    mt = bpy.data.materials.new(color); mt.use_nodes = True; b = mt.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexc(color); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if emit: b.inputs["Emission Color"].default_value = hexc(color); b.inputs["Emission Strength"].default_value = emit
    if alpha < 1: b.inputs["Alpha"].default_value = alpha
    mt["c"] = color; mt["f"] = 1 if emit else 2 if rough < .4 or metal else 0; mt["a"] = alpha; MATS[key] = mt
    return mt

def floor_mat(a, b_, size=.6, kind="check"):
    """Un sol en damier doux (check), en lames (plank) ou uni à joints (tile)."""
    mt = bpy.data.materials.new("sol"); mt["c"], mt["c2"], mt["f"], mt["a"], mt["s"] = a, b_, {"check": 4, "plank": 5, "tile": 6}[kind], 1.0, size
    return mt                                             # le motif est dessiné par le jeu, donc toujours net

WHITE, CREAM, NAVY, STEEL = m("#FFFFFF", .5), m("#FFF7EA", .7), m("#34507A", .6), m("#C6D2DC", .35, .5)
DARK, RUBBER, WOOD, WOODD = m("#2B3D54", .5), m("#26323F", .8), m("#EFC48A", .6), m("#D79F5F", .6)
TEAL, SKY, CORAL, SUN, MINT, LILAC = m("#3FB8AF"), m("#5BB7E5"), m("#F4796B", .55), m("#FFCB47", .55), m("#8FDCB8"), m("#B7A3E8")
PEARL, INKBLUE, SCREEN, GLASS = m("#F4F7FA"), m("#14283F", .3), m("#7FE3F7", .3, 0, 1.2), m("#BFEAF7", .1, 0, 0, .35)
FLOORS = {
    "corridor": floor_mat("#F6F1E6", "#EFE8D9"), "hall": floor_mat("#FFEBCB", "#FCE1B8", .8), "tri": floor_mat("#FFE0C2", "#FFD6B0", .5), "lie": floor_mat("#FFE9D2", "#FCDFC2"),
    "crit": floor_mat("#FFD9D6", "#FBCBC8"), "box": floor_mat("#D3F2E8", "#C3EBDF"), "lab": floor_mat("#E6DEFA", "#DACFF5", .5), "poste": floor_mat("#D6ECFA", "#C6E3F6"),
    "platre": floor_mat("#FFE4C4", "#FBD8AF", .5), "pause": floor_mat("#E9CFA4", "#D2B07A", .22, "plank"), "uhcd": floor_mat("#DCE4FB", "#CDD8F8"), "radio": floor_mat("#E3DCF8", "#D7CDF3"),
    "scan": floor_mat("#E3DCF8", "#D7CDF3"), "cc": floor_mat("#DDF3D8", "#CDEBC7"), "lift": floor_mat("#D9E0E8", "#CBD4DE", .5), "linge": floor_mat("#E9EDF2", "#DCE3EA", .5), "wc": floor_mat("#D2EEF4", "#FFFFFF", .3),
    "bloc": floor_mat("#CDEBE4", "#BCE1D8", .5), "cardio": floor_mat("#FFE1E4", "#FBD2D8"), "geria": floor_mat("#E9CFA4", "#D2B07A", .22, "plank"), "pedia": floor_mat("#FFF0C2", "#FFE39A", .8), "mater": floor_mat("#FFE0EC", "#FBCFE0"),
    "psy": floor_mat("#E3EDC9", "#D3E1B1", .22, "plank"), "jour": floor_mat("#D6ECFA", "#C6E3F6"),
    "patio": floor_mat("#B4DE98", "#A6D48A", .8), "walk": floor_mat("#EFE7DA", "#D8CDBB", 1.0, "tile"),
}

# ---------------------------------------------------------------- les volumes
def link(o, glass=False):
    (col_shade if o.name.startswith("ombre") else col_glass if glass else col_main).objects.link(o)
    return o
def finish(bm, mt, name, bevel=0.0, seg=3, glass=False, smooth=True):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); o.data.materials.append(mt)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    if bevel:
        md = o.modifiers.new("b", "BEVEL"); md.width = bevel; md.segments = 1 if bevel < .02 else 2 if bevel < .05 else seg; md.limit_method = "ANGLE"; o.modifiers.new("n", "WEIGHTED_NORMAL")
    return link(o, glass)
def box(x0, y0, z0, x1, y1, z1, mt, bevel=.02, name="b", glass=False, seg=3):
    """Une boîte aux coins ronds, en coordonnées de jeu (x, y en unités, z en mètres)."""
    a, b = W(min(x0, x1), max(y0, y1), min(z0, z1)), W(max(x0, x1), min(y0, y1), max(z0, z1))
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0); s = b - a; c = (a + b) / 2
    for v in bm.verts: v.co = Vector((v.co.x * s.x + c.x, v.co.y * s.y + c.y, v.co.z * s.z + c.z))
    return finish(bm, mt, name, min(bevel, .3 * min(s)) if bevel else 0, seg, glass, bool(bevel))
def cyl(x, y, z0, z1, r, mt, axis="Z", name="c", verts=28, bevel=.012):
    """Axe Z : de z0 à z1. Axe X (ou Y) : x (ou y) est la hauteur, z0 et z1 les bornes le long de l'axe."""
    bm = bmesh.new(); L_ = (z1 - z0) if axis == "Z" else (z1 - z0) * U
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=L_)
    if axis == "Z": M_ = Matrix.Translation(W(x, y, (z0 + z1) / 2))
    elif axis == "X": M_ = Matrix.Translation(W((z0 + z1) / 2, y, x)) @ Matrix.Rotation(math.pi / 2, 4, "Y")
    else: M_ = Matrix.Translation(W(x, (z0 + z1) / 2, y)) @ Matrix.Rotation(math.pi / 2, 4, "X")
    bmesh.ops.transform(bm, matrix=M_, verts=bm.verts)
    return finish(bm, mt, name, bevel, 2)
def ball(x, y, z, r, mt, sx=1, sy=1, sz=1, name="s"):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2 if name == "ligne" else 3 if r > .1 else 2, radius=r); bmesh.ops.transform(bm, matrix=Matrix.Translation(W(x, y, z)) @ Matrix.Diagonal((sx, sy, sz, 1)), verts=bm.verts)
    return finish(bm, mt, name)
def torus(x, y, z, R_, r, mt):
    bpy.ops.mesh.primitive_torus_add(major_radius=R_, minor_radius=r, major_segments=48, minor_segments=14, location=W(x, y, z), rotation=(0, math.pi / 2, 0))
    o = bpy.context.active_object; o.data.materials.append(mt)
    for c in o.users_collection: c.objects.unlink(o)
    for p in o.data.polygons: p.use_smooth = True
    return link(o)
def text(s, x, y, z, size, mt, face="S"):
    """Des lettres en relief sur une face tournée vers nous (S : vers +y, E : vers +x)."""
    cu = bpy.data.curves.new("t", "FONT"); cu.body = s; cu.size = size; cu.extrude = .008; cu.align_x = "CENTER"; cu.align_y = "CENTER"; cu.offset = .006
    o = bpy.data.objects.new("texte", cu); o.data.materials.append(mt); o.location = W(x, y, z); o.rotation_euler = (math.pi / 2, 0, 0 if face == "S" else math.pi / 2)
    return link(o)
def hsh(*v):
    h = 2166136261
    for c in repr(v).encode(): h = ((h ^ c) * 16777619) & 0xFFFFFFFF
    return h / 4294967296
pick = lambda seq, *v: seq[int(hsh(*v) * len(seq)) % len(seq)]
def wheels(x, y, w, d, r=.055):
    for wx in (x + .8, x + w - .8):
        for wy in (y + .8, y + d - .8): ball(wx, wy, r, r, RUBBER)

# ---------------------------------------------------------------- le mobilier
def screen(x, y, h, face="N"):
    box(x - 1, y - .8, h, x + 1, y + .8, h + .025, DARK, .01); box(x - .22, y - .22, h, x + .22, y + .22, h + .16, DARK, .01)
    box(x - 2.6, y - .35, h + .12, x + 2.6, y + .35, h + .47, PEARL, .03)
    s = 1 if face == "S" else -1; f, ky = y + .36 * s, y + 2.2 * s
    box(x - 2.25, f - .04, h + .16, x + 2.25, f + .04, h + .43, SCREEN, .005)
    box(x - 1.7, ky - .55, h, x + 1.7, ky + .55, h + .02, WHITE, .008); box(x + 2.3, ky - .3, h, x + 2.8, ky + .3, h + .022, WHITE, .01)
def desk(x, y, w, d, h=.75):
    box(x, y, h - .06, x + w, y + d, h, WOOD, .025); box(x + w - 4.2, y + .7, .12, x + w - .9, y + d - .7, h - .08, WHITE, .02)
    for px in (x + .8, x + w - .8):
        for py in (y + .8, y + d - .8): cyl(px, py, 0, h - .05, .03, WHITE, verts=12)
    for z in (.28, .45): box(x + w - 3.2, y + d - .72, z, x + w - 1.9, y + d - .55, z + .025, SKY, .005)
def counter(x, y, w, d, h=1.02):
    long_x = w >= d
    box(x, y, 0, x + w, y + d, h - .06, WHITE, .05); box(x - .4, y - .4, h - .07, x + w + .4, y + d + .4, h, WOOD, .03)
    n = max(2, round((w if long_x else d) / 4))
    for i in range(n):                                                             # des lattes de couleur sur la façade
        c = pick([SKY, TEAL, MINT], x, y, i)
        if long_x: box(x + (i + .12) * w / n, y + d - .05, .1, x + (i + .88) * w / n, y + d + .16, h - .16, c, .02)
        else: box(x + w - .05, y + (i + .12) * d / n, .1, x + w + .16, y + (i + .88) * d / n, h - .16, c, .02)
    if long_x:
        cyl(x + 2.6, y + 1.8, h, h + .13, .045, SUN)
        for k in range(3): cyl(x + 2.4 + .25 * k, y + 1.6 + .25 * (k % 2), h + .1, h + .24 + .02 * k, .007, [CORAL, DARK, TEAL][k], verts=6, bevel=0)
def cabinet(x, y, w, d, kind="sink"):
    h = .88; along = w >= d; n = max(1, round(max(w, d) / 5))
    box(x + .3, y + .3, 0, x + w - .3, y + d - .3, .1, DARK, .01); box(x, y, .08, x + w, y + d, h - .04, WHITE, .03); box(x - .15, y - .15, h - .05, x + w + .15, y + d + .15, h, m("#DCE6EE"), .02)
    for i in range(n):
        c = pick([MINT, SKY, WHITE], x, i, y)
        if along: box(x + (i + .08) * w / n, y + d - .05, .14, x + (i + .92) * w / n, y + d + .12, h - .1, c, .02); box(x + (i + .5) * w / n - .6, y + d + .1, h - .2, x + (i + .5) * w / n + .6, y + d + .3, h - .165, NAVY, .01)
        else: box(x + w - .05, y + (i + .08) * d / n, .14, x + w + .12, y + (i + .92) * d / n, h - .1, c, .02)
    if kind == "coffee":
        box(x + 1, y + .6, h, x + 4, y + 3.6, h + .42, CORAL, .05); box(x + 1.5, y + 3.3, h + .05, x + 3.5, y + 4.0, h + .1, DARK, .01); cyl(x + 2.5, y + 3.6, h + .1, h + .19, .035, WHITE)
        for i in range(3): cyl(x + 6 + 1.3 * i, y + 2, h, h + .09, .04, pick([SUN, SKY, MINT, CORAL], i, x), verts=16)
        return
    sx, sy = x + min(w, 5) / 2, y + min(d, 5) / 2
    box(sx - 1.5, sy - 1.2, h - .06, sx + 1.5, sy + 1.2, h + .012, STEEL, .02); cyl(sx, sy - 1.3, h, h + .24, .02, STEEL, verts=10); box(sx - .2, sy - 1.4, h + .22, sx + .2, sy - .1, h + .26, STEEL, .01)
    if w > 8:
        for i, c in enumerate((SKY, CORAL, SUN)): box(x + w - 1.6 - i * 1.5, y + .7, h, x + w - .5 - i * 1.5, y + 1.9, h + .1 + .04 * (i % 2), c, .02)
def shelf(x, y, w, d, h=1.5):
    along = w >= d; lv = [.12, .5, .88, 1.26]
    for px in (x + .25, x + w - .25):
        for py in (y + .25, y + d - .25): cyl(px, py, 0, h, .022, STEEL, verts=8)
    for z in lv + [h]: box(x, y, z - .035, x + w, y + d, z, WHITE, .012)
    for li, z in enumerate(lv):
        u, L_, i = .5, (w if along else d) - .5, 0
        while u < L_ - 1.6:
            s = 1.8 + 1.8 * hsh(i, x, li, y); hh = .15 + .13 * hsh(li, i, y); c = pick([SKY, SUN, MINT, CORAL, WHITE, LILAC, WOOD], x, y, li, i)
            if hsh(x, y, li, i) < .86:
                if along: box(x + u, y + .5, z, x + min(u + s, L_), y + d - .5, z + hh, c, .03)
                else: box(x + .5, y + u, z, x + w - .5, y + min(u + s, L_), z + hh, c, .03)
            u += s + .35; i += 1
def bench(x, c, n=3):
    w = n * 6.2 + .4; box(x + .6, c - .4, .26, x + w - .6, c + .4, .33, STEEL, .02)
    for lx in (x + 1.6, x + w - 1.6): box(lx - .35, c - 2, 0, lx + .35, c + 2, .27, STEEL, .03)
    for i in range(n):
        sx = x + .2 + i * 6.2; mt = [SKY, TEAL, SKY][i % 3]
        box(sx + .3, c - 2.5, .34, sx + 5.9, c + 2.7, .45, mt, .05); box(sx + .3, c - 3.4, .4, sx + 5.9, c - 2.5, .84, mt, .05)
def chair(x, y, face="S"):
    box(x - 2.6, y - 2.4, .32, x + 2.6, y + 2.6, .45, SUN, .06); box(x - 2.6, y - 3.4, .34, x + 2.6, y - 2.4, .86, SUN, .06)
    for px in (-2, 2):
        for py in (-2.6, 2): cyl(x + px, y + py, 0, .34, .026, STEEL, verts=10)
def headwall(x, y, crit):
    """La gaine de tête de lit et ses prises de gaz."""
    box(x - 7, y - .4, .95, x + 7, y + .7, 1.2, CORAL if crit else TEAL, .04); box(x - 7, y + .6, 1.03, x + 7, y + .78, 1.1, WHITE, .01)
    for i, c in enumerate((WHITE, SUN, SKY, WHITE)): box(x - 4.9 + 3 * i, y + .7, 1.04, x - 4.1 + 3 * i, y + 1.1, 1.11, c, .02)
    for s in (-6, 6): box(x + s - .3, y - .3, 0, x + s + .3, y + .3, .95, WHITE, .02)
def monitor(x, y):
    """Le scope sur pied ; sa courbe est vivante."""
    cyl(x, y, 0, .05, .24, DARK, verts=24); cyl(x, y, .05, 1.2, .026, STEEL, verts=12); box(x - 2.9, y - .7, 1.13, x + 2.9, y + .7, 1.63, PEARL, .05); box(x - 2.5, y + .62, 1.19, x + 2.5, y + .76, 1.57, INKBLUE, .01)
    box(x - 1.4, y - .9, .7, x + 1.4, y + .9, .78, WHITE, .03)
def lamp(x, y):
    cyl(x, y, 0, .04, .2, DARK); cyl(x, y, .04, 1.72, .022, STEEL, verts=10); box(x - .3, y, 1.7, x + .3, y + 5, 1.75, STEEL, .02); cyl(x, y + 5.5, 1.6, 1.74, .2, WHITE, bevel=.04)
def rail(x, y0, y1):
    """Le rideau du box, tiré contre le mur."""
    y1 = y0 + 6.4; cyl(x, 1.57, y0 - 1.6, y1 + .3, .018, STEEL, "Y", verts=10); ball(x, y1 + .4, 1.57, .03, STEEL)
    for i in range(7): cyl(x + (.35 if i % 2 else -.35), y0 + .7 + i * .8, .2, 1.52, .055, SKY if i % 2 else m("#8FD0F0"), verts=12)
def bed(x, y):
    """Un lit de l'UHCD, tête au nord ; plan de couchage à 53 cm."""
    box(x + .8, y + 1, .18, x + 8.2, y + 18, .3, STEEL, .03); box(x + .4, y + .2, .3, x + 8.6, y + 18.8, .5, WHITE, .07); box(x + .2, y + 8.5, .36, x + 8.8, y + 19, .535, m("#8FB4F2"), .06); box(x + 1.4, y + 1, .47, x + 7.6, y + 4.6, .62, WHITE, .07)
    for yy, h in ((y - .9, .95), (y + 19, .7)): box(x, yy, .2, x + 9, yy + 1, h, m("#6C8FE0"), .05)
    wheels(x, y, 9, 19, .07)
def couch(x, y, w, d):
    """Le divan d'examen, en long, avec son papier blanc."""
    box(x, y, .38, x + w, y + d, .55, TEAL, .07); box(x + 5, y - .05, .5, x + w - .4, y + d + .05, .558, WHITE, .02); box(x + .4, y + .6, .52, x + 4, y + d - .6, .64, MINT, .06)
    for px in (x + 1.4, x + w - 1.4): box(px - .5, y + .8, 0, px + .5, y + d - .8, .4, WHITE, .04)
def crash(x, y, w, d):
    """Le chariot d'urgence, son défibrillateur dessus."""
    box(x, y, .09, x + w, y + d, .95, CORAL, .05); wheels(x, y, w, d)
    for z in (.24, .43, .62, .8): box(x + w - .05, y + .6, z, x + w + .15, y + d - .6, z + .12, m("#FF9A8D"), .02); box(x + w + .1, y + d / 2 - 1, z + .05, x + w + .28, y + d / 2 + 1, z + .08, WHITE, .01)
    box(x + .4, y + .8, .95, x + w - .4, y + 4.2, 1.2, SUN, .05); box(x + w - .5, y + 1.3, 1.0, x + w - .33, y + 3.4, 1.15, DARK, .01); cyl(x + 1.6, y + 6.4, .95, 1.2, .06, SKY)
def ct(x, y):
    """Le scanner : un anneau très rond, tourné vers l'est ; sa table et sa lumière sont vivantes."""
    cy = y + 11; bm = bmesh.new(); n = 48; an = [2 * math.pi * i / n for i in range(n)]
    sq = lambda a: (abs(math.cos(a)) ** 3.2 + abs(math.sin(a)) ** 3.2) ** (-1 / 3.2)
    outer = [(math.cos(a) * sq(a) * 1.02, max(-.93, math.sin(a) * sq(a) * .98) + .95) for a in an]; inner = [(math.cos(a) * .43, math.sin(a) * .43 + .98) for a in an]
    R4 = [[bm.verts.new(W(xx, cy - a * 10, b)) for a, b in prof] for xx, prof in ((x, outer), (x + 7, outer), (x + 7, inner), (x, inner))]
    for a, b in zip(R4, R4[1:] + R4[:1]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); finish(bm, WHITE, "anneau", .05, 4)
    torus(x + 7.02, cy, .98, .47, .045, LILAC); torus(x + 7.02, cy, .98, .72, .018, SKY); box(x + 7, y + 2, 1.5, x + 7.2, y + 5, 1.72, DARK, .01); box(x + 7.15, y + 2.3, 1.54, x + 7.26, y + 4.7, 1.68, SCREEN, 0)
    box(x + 12, cy - 2.4, 0, x + 30, cy + 2.4, .5, WHITE, .1); box(x + 12, cy - 2.5, .2, x + 30, cy + 2.5, .27, LILAC, .01)
def xray(x, y):
    """La radio : la table, la colonne et son bras ; le tube est vivant."""
    box(x + 1.2, y + 5, 0, x + 4.8, y + 19, .5, WHITE, .08); box(x, y, .58, x + 6, y + 24, .66, PEARL, .04); box(x + .5, y + .5, .64, x + 5.5, y + 23.5, .7, LILAC, .03)
    box(x + 10, y + 10, 0, x + 12.6, y + 14, 1.95, WHITE, .06); box(x + 3, y + 11, 1.76, x + 11, y + 13, 1.88, STEEL, .04)
def bench2(x, y, w, d): box(x, y, .1, x + w, y + d, .74, WHITE, .03); box(x - .2, y - .2, .74, x + w + .2, y + d + .2, .8, LILAC, .02)
def analyser(x, y):
    box(x, y, .8, x + 11, y + 5, 1.3, WHITE, .06); box(x + .8, y + 4.8, .92, x + 6, y + 5.1, 1.2, SCREEN, .02); box(x + 7, y + 4.8, .92, x + 10, y + 5.2, 1.0, LILAC, .02)
    for i in range(4): cyl(x + 7.4 + .75 * i, y + 5.2, .98, 1.08, .016, [CORAL, LILAC, CORAL, SUN][i], verts=8, bevel=0)
def fridge(x, y): box(x, y, 0, x + 7, y + 6, 1.55, WHITE, .06); box(x + .7, y + 5.9, .12, x + 6.3, y + 6.2, 1.45, m("#CFEFFA", .2), .03); box(x + 5.4, y + 6.1, .7, x + 5.8, y + 6.5, 1.05, STEEL, .01)
def vending(x, y):
    box(x, y, 0, x + 9.5, y + 6, 1.72, CORAL, .07); box(x + .8, y + 5.9, .5, x + 6.6, y + 6.15, 1.6, m("#FFF6DC", .4, 0, .9), .02); box(x + 7.2, y + 5.9, 1.0, x + 8.8, y + 6.2, 1.35, DARK, .02); box(x + .8, y + 5.9, .14, x + 6.6, y + 6.2, .38, DARK, .03)
    for r_ in range(4):
        box(x + .9, y + 6.1, .6 + .24 * r_, x + 6.5, y + 6.35, .62 + .24 * r_, WHITE, 0)
        for i in range(5): box(x + 1.2 + 1.06 * i, y + 6.12, .63 + .24 * r_, x + 1.95 + 1.06 * i, y + 6.42, .78 + .24 * r_, pick([SUN, SKY, MINT, CORAL, LILAC, TEAL], r_, i), .02)
    ball(x + 8, y + 6.2, .85, .05, SUN)
def fountain(x, y): box(x, y, 0, x + 4, y + 4, .95, WHITE, .05); cyl(x + 2, y + 2, .95, 1.4, .15, m("#7FD0F2", .1, 0, 0, .75), bevel=.04); box(x + 1, y + 3.9, .62, x + 3, y + 4.5, .68, SKY, .02)
def kids(x, y):
    """Le coin des enfants : un tapis rond, une petite table, des cubes."""
    for r_, z, c in ((.95, .02, "#FFB3A7"), (.66, .026, "#FFE08A"), (.36, .032, "#9FE0C4")): cyl(x, y, 0, z, r_, m(c), verts=48, bevel=.004)
    cyl(x + 3, y + 3.5, .03, .36, .035, WOODD); cyl(x + 3, y + 3.5, .34, .4, .3, SUN, bevel=.02); ball(x + 2.4, y + 3.2, .45, .055, CORAL); box(x + 3.4, y + 3.6, .4, x + 4.4, y + 4.6, .5, SKY, .015)
    for i, (dx, dy, c) in enumerate(((-6, 3, CORAL), (-4.4, 4.4, SKY), (-5.2, 3.7, SUN), (5, -5, TEAL))): z = .2 if i == 2 else .02; box(x + dx - .8, y + dy - .8, z, x + dx + .8, y + dy + .8, z + .16, c, .025)
def sink(x, y): box(x, y - 1.4, .7, x + 5, y + 1.8, .86, WHITE, .06); box(x + 1, y - .8, .84, x + 4, y + 1.0, .865, SKY, .02); cyl(x + 2.5, y + 1.2, .85, 1.05, .022, STEEL, verts=10); box(x + 2, y - .5, 0, x + 3, y + .6, .72, WHITE, .03)
def wccabin(x, y): box(x, y, 0, x + 11, y + 14, 1.75, m("#6CC3DC"), .06); box(x + 11, y + 2, .1, x + 11.2, y + 12, 1.62, m("#8AD3E8"), .02); text("WC", x + 11.3, y + 7, 1.1, .5, WHITE, "E"); text("WC", x + 5.5, y + 14.1, 1.1, .5, WHITE)
def rack(x, y): box(x, y, 0, x + 6, y + 3, .8, WOODD, .03); [box(x + .5 + 1.35 * i, y + 2.7, .3, x + 1.6 + 1.35 * i, y + 3.3, .74, pick([SKY, SUN, CORAL, MINT], i, 3), .01) for i in range(4)]
def callboard(x, y): cyl(x, y, 0, 1.5, .035, STEEL); box(x - 4.6, y - .5, 1.2, x + 4.6, y + .5, 1.8, DARK, .05); box(x - 4.1, y + .42, 1.27, x + 4.1, y + .56, 1.73, INKBLUE, .01)
# Le mobilier des autres services.
def mri(x, y):
    """L'IRM : un gros tunnel, plus long que le scanner."""
    cy = y + 11; bm = bmesh.new(); n = 48; an = [2 * math.pi * i / n for i in range(n)]; sq = lambda a: (abs(math.cos(a)) ** 4 + abs(math.sin(a)) ** 4) ** (-1 / 4)
    outer = [(math.cos(a) * sq(a) * .98, max(-.93, math.sin(a) * sq(a) * .92) + .95) for a in an]; inner = [(math.cos(a) * .4, math.sin(a) * .4 + .98) for a in an]
    R4 = [[bm.verts.new(W(xx, cy - a * 10, b)) for a, b in prof] for xx, prof in ((x - 1, outer), (x + 10.5, outer), (x + 10.5, inner), (x - 1, inner))]
    for a, b in zip(R4, R4[1:] + R4[:1]):
        for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); finish(bm, PEARL, "anneau", .09, 4)
    torus(x + 10.55, cy, .98, .45, .05, SKY); box(x + 2, cy + 9.1, .5, x + 8, cy + 9.35, .62, SKY, .02); box(x + 12, cy - 2.4, 0, x + 30, cy + 2.4, .5, WHITE, .1); box(x + 12, cy - 2.5, .2, x + 30, cy + 2.5, .27, SKY, .01)
def optable(x, y):
    """La table d'opération, étroite, sur son pied ; plan de couchage à 86 cm."""
    box(x - 2.4, y - 3, 0, x + 2.4, y + 4, .1, STEEL, .03); box(x - 1.3, y - 1.4, .08, x + 1.3, y + 2.2, .68, WHITE, .05); box(x - 2.7, y - 9.6, .68, x + 2.7, y + 9.6, .76, STEEL, .02); box(x - 2.6, y - 9.4, .74, x + 2.6, y + 9.4, .85, m("#2B8F8A"), .05); box(x - 1.8, y - 9.2, .83, x + 1.8, y - 6.2, .92, m("#57B8AE"), .05)
def oplight(x, y):
    """Le scialytique, sur son bras."""
    cyl(x, y, 0, .05, .24, DARK); cyl(x, y, .05, 2.05, .03, STEEL, verts=12); box(x, y - .3, 2.02, x + 6.2, y + .3, 2.08, STEEL, .02); box(x + 5.9, y, 2.02, x + 6.5, y + 9, 2.08, STEEL, .02)
    cyl(x + 6.2, y + 10.5, 1.88, 2.02, .36, WHITE, verts=36, bevel=.05); cyl(x + 6.2, y + 10.5, 1.86, 1.885, .29, m("#FFF3B0", .4, 0, 1.2), verts=30, bevel=0)
def anest(x, y): box(x - 2.8, y - 1.8, .08, x + 2.8, y + 1.8, .95, PEARL, .05); box(x - 2.2, y - 1.2, .95, x + 1.6, y + .8, 1.5, WHITE, .05); box(x - 1.8, y + .75, 1.08, x + 1.2, y + .92, 1.42, SCREEN, .01); cyl(x + 2.2, y + .8, .95, 1.25, .05, SKY); [box(x - 2.4, y + 1.75, z, x + 2.4, y + 1.95, z + .17, MINT, .02) for z in (.2, .43, .66)]; wheels(x - 2.8, y - 1.8, 5.6, 3.6)
def ventil(x, y): box(x - 1.8, y - 1.6, .1, x + 1.8, y + 1.6, .82, PEARL, .05); box(x - 1.9, y - 1, .86, x + 1.9, y + .8, 1.32, WHITE, .06); box(x - 1.5, y + .76, .93, x + 1.5, y + .92, 1.24, SCREEN, .01); cyl(x + 1.1, y + 1.7, .5, .74, .035, SKY, verts=12); wheels(x - 1.8, y - 1.6, 3.6, 3.2, .045)
def night(x, y):
    """La table de nuit : un verre, des fleurs ou un livre."""
    box(x, y, 0, x + 4.4, y + 4.4, .58, WOOD, .03); box(x + .5, y + 4.3, .3, x + 3.9, y + 4.6, .5, WHITE, .015); cyl(x + 3.3, y + 3.2, .58, .7, .025, m("#BFEAF7", .2), verts=12)
    if hsh(x, y) < .6:
        cyl(x + 1.5, y + 1.6, .58, .74, .04, SKY, verts=14)
        for i in range(5): a = i * 1.26; ball(x + 1.5 + math.cos(a) * .6, y + 1.6 + math.sin(a) * .6, .84 + .04 * (i % 2), .045, pick([CORAL, SUN, LILAC], x, i), name="ligne")
    else: box(x + .7, y + 1.2, .58, x + 2.3, y + 3.4, .61, CORAL, .005); box(x + .8, y + 1.3, .61, x + 2.4, y + 3.3, .635, SKY, .005)
def armchair(x, y):
    c, c2 = m("#C98F5A"), m("#B57A46"); box(x - 3, y - 2.6, .1, x + 3, y + 3, .45, c, .09); box(x - 3, y - 4, .1, x + 3, y - 2, .98, c2, .09)
    for s in (-3.8, 2.6): box(x + s, y - 3.6, .1, x + s + 1.2, y + 2.8, .62, c2, .06)
def recliner(x, y):
    """Le fauteuil de soin, à demi couché ; assise à 54 cm."""
    c, c2 = m("#5FA8D8"), m("#4A8FC0"); box(x - 2.8, y - 3, .16, x + 2.8, y + 3.4, .52, c, .1); box(x - 2.8, y - 6, .3, x + 2.8, y - 2.6, 1.12, c2, .12); box(x - 2.4, y + 3.2, .2, x + 2.4, y + 7.6, .44, c, .08); box(x - 1.8, y - 5.6, 1.0, x + 1.8, y - 3.2, 1.2, WHITE, .06)
    for s in (-3.9, 2.9): box(x + s, y - 3.4, .3, x + s + 1, y + 2.6, .72, WHITE, .05)
    wheels(x - 2.8, y - 4, 5.6, 9)
def dialyzer(x, y): box(x - 1.9, y - 2, .1, x + 1.9, y + 2, 1.3, PEARL, .06); box(x - 1.5, y + 1.95, .92, x + 1.5, y + 2.12, 1.22, SCREEN, .01); cyl(x - .8, y + 2.2, .42, .78, .05, CORAL, verts=16); cyl(x + .8, y + 2.2, .5, .7, .05, m("#C2323A"), verts=16); cyl(x + 1.5, y - 1, 1.3, 1.75, .014, STEEL, verts=8); box(x + .9, y - 1.3, 1.52, x + 2.1, y - .7, 1.74, m("#CFF3FF", .3), .02); wheels(x - 1.9, y - 2, 3.8, 4)
def drippole(x, y):
    cyl(x, y, 0, .04, .22, DARK, verts=20); cyl(x, y, .04, 1.75, .02, STEEL, verts=10); box(x - 1.6, y - .12, 1.7, x + 1.6, y + .12, 1.73, STEEL, .01); box(x - 1.1, y - .5, .85, x + 1.1, y + .7, 1.15, PEARL, .03); box(x - .8, y + .66, .95, x + .8, y + .8, 1.1, SCREEN, .005)
    for s, c in ((-1.3, "#F6C6F0"), (1.3, "#CFF3FF")): box(x + s - .6, y - .2, 1.4, x + s + .6, y + .25, 1.68, m(c, .3), .025)
def crib(x, y):
    """Le berceau transparent, sur roulettes."""
    box(x - 2.4, y - 3.6, .12, x + 2.4, y + 3.6, .5, WHITE, .04); box(x - 2.2, y - 3.4, .5, x + 2.2, y + 3.4, .62, m("#FFC4D8"), .04); wheels(x - 2.4, y - 3.6, 4.8, 7.2, .045)
    for a in ((x - 2.5, y - 3.7, x - 2.3, y + 3.7), (x + 2.3, y - 3.7, x + 2.5, y + 3.7), (x - 2.5, y - 3.7, x + 2.5, y - 3.5), (x - 2.5, y + 3.5, x + 2.5, y + 3.7)): box(a[0], a[1], .55, a[2], a[3], .82, GLASS, .008, glass=True)
def toys(x, y):
    box(x, y, 0, x + 12, y + 3.6, .52, WHITE, .03)
    for i in range(3): box(x + .4 + 3.9 * i, y + 3.4, .06, x + 3.7 + 3.9 * i, y + 3.8, .46, [CORAL, SKY, SUN][i], .03)
    ball(x + 2, y + 1.8, .66, .13, m("#B9834E")); ball(x + 2, y + 1.9, .86, .1, m("#B9834E")); [ball(x + 2 + s, y + 1.8, .95, .035, m("#B9834E"), name="ligne") for s in (-.8, .8)]; box(x + 5, y + 1, .52, x + 6.8, y + 2.8, .7, TEAL, .02); box(x + 5.3, y + 1.3, .7, x + 6.5, y + 2.5, .84, CORAL, .02); cyl(x + 9.5, y + 1.8, .52, .6, .12, LILAC); cyl(x + 9.5, y + 1.8, .6, .67, .09, SUN); cyl(x + 9.5, y + 1.8, .67, .73, .06, CORAL)
def bars(x, y):
    """Les barres parallèles."""
    box(x - 4.4, y - 1, 0, x + 4.4, y + 24, .02, m("#CFE0EA"), .005)
    for s in (-3.4, 3.4):
        for yy in (0, 11, 22): cyl(x + s, y + yy, 0, .82, .024, STEEL, verts=10)
        box(x + s - .28, y - .6, .81, x + s + .28, y + 22.6, .865, WOODD, .02)
def mat(x, y): box(x, y, 0, x + 9, y + 18, .38, WHITE, .04); box(x - .2, y - .2, .36, x + 9.2, y + 18.2, .47, m("#3FB8AF"), .04); box(x + 1.4, y + .6, .45, x + 7.6, y + 4, .56, WHITE, .05)
def ballBig(x, y): ball(x, y, .33, .33, m("#F28FB1", .35)); ball(x - 5.4, y + 1.6, .2, .2, m("#FFCB47", .35))
def bayslot(x, y):
    """Une place de brancard, peinte au sol, et ses prises au mur."""
    for sx in (x - 5.2, x + 5.2): box(sx - .25, y - 11, .121, sx + .25, y + 9, .13, SUN, 0, name="aire")
    if not KIT: box(x - 3.4, 98.6, .85, x + 3.4, 99.4, 1.05, TEAL, .03)
def scale(x, y): box(x, y, 0, x + 4, y + 3.4, .06, SKY, .02); cyl(x + 2, y + 3, .05, 1.0, .02, STEEL); box(x + 1, y + 2.6, .98, x + 3, y + 3.4, 1.12, WHITE, .02)
def micro(x, y): box(x - 1, y - 1, .75, x + 1, y + 1, .79, DARK, .02); cyl(x, y + .5, .79, 1.05, .03, DARK); cyl(x, y - .3, .9, 1.12, .035, WHITE, verts=12)
def pharma(x, y, w, d):
    box(x, y, 0, x + w, y + d, 1.35, WHITE, .05); n = 8
    for i in range(n):
        for z in (.15, .38, .61, .84, 1.07): box(x - .12, y + (i + .1) * d / n, z, x + .1, y + (i + .9) * d / n, z + .19, pick([MINT, SKY, WHITE, SUN, CORAL], i, z), .02)
    for i in range(5): box(x + .8, y + 2 + 5 * i, 1.35, x + 3.4, y + 4.6 + 5 * i, 1.52 + .05 * (i % 2), pick([SUN, SKY, CORAL, WOOD], i), .03)
def board(x, y):
    """Le tableau des patients, avec ses étiquettes de couleur."""
    for s in (-8, 8): cyl(x + s, y, 0, 1.6, .025, STEEL)
    box(x - 9, y - .3, 1.0, x + 9, y + .3, 1.65, WHITE, .03)
    for i in range(6):
        for j in range(3):
            if hsh(i, j) < .75: box(x - 8 + 2.7 * i, y + .28, 1.12 + .14 * j, x - 6 + 2.7 * i, y + .42, 1.2 + .14 * j, pick([SUN, MINT, CORAL, SKY], i, j), .01)
def roundtable(x, y, r): cyl(x, y, 0, .03, r * .055, DARK); cyl(x, y, .03, .7, .045, STEEL); cyl(x, y, .68, .75, r * U, WOOD, verts=44, bevel=.025); box(x - 2, y - 1, .75, x + 1, y + 1, .77, CORAL, .008); cyl(x + 2.4, y - 1.6, .75, .84, .04, SKY, verts=16)
def sofa(x, y):
    box(x - 5.5, y - 2.6, .1, x + 4.5, y + 3.2, .42, m("#8DBF6A"), .1); box(x - 5.5, y - 4.4, .1, x + 4.5, y - 2, .85, m("#7AAF57"), .1); box(x + .4, y - 1.6, .42, x + 3, y - .4, .72, SUN, .06)
    for sx in (x - 6, x + 3.4): box(sx, y - 4, .1, sx + 1.6, y + 3.2, .6, m("#7AAF57"), .08)
def linen(x, y):
    box(x, y, .1, x + 7, y + 5, .8, m("#A9C7E8"), .06); wheels(x, y, 7, 5)
    for i in range(3): ball(x + 1.6 + 1.9 * i, y + 2.5, .82, .13, WHITE, 1.1, 1.4, .7)
def shield(x, y, w=9): box(x, y, 0, x + w, y + .8, .85, WHITE, .02); box(x, y, .85, x + w, y + .8, 1.5, GLASS, .02, glass=True); box(x, y, 1.48, x + w, y + .8, 1.54, LILAC, .01)
def viewbox(x, y):
    box(x, y, .85, x + 9, y + .8, 1.4, DARK, .03); box(x + .5, y + .7, .92, x + 8.5, y + .92, 1.33, m("#E8F8FF", .5, 0, 1.4), .01)
    for i in (0, 1): box(x + 1.6 + 3.8 * i, y + .9, .96, x + 2.2 + 3.8 * i, y + 1.0, 1.28, m("#5C7D9C"), .01)
def poster(x, y): box(x, y, .62, x + 5, y + .5, 1.2, SUN, .02); ball(x + 2.5, y + .5, .92, .11, CORAL, 1, .3, 1)
def lift(x, y, w, d):
    box(x + 2, y + 2, 0, x + w - 2, y + d - 3, .03, m("#B8C4D0"), .01)
    for i in range(8): box(x + 3, y + 5 + 5 * i, .03, x + w - 3, y + 5.4 + 5 * i, .036, m("#9FB0C0"), 0)
    for sx in (x + 1.4, x + w - 2.2): box(sx, y + 4, .85, sx + .8, y + d - 6, .92, STEEL, .02)

# ---------------------------------------------------------------- les murs : épais, clairs, le dessus arrondi
def wall(x0, y0, x1, y1, gaps=(), th=1.6):
    ax = y0 == y1; a1 = x1 if ax else y1; f = y0 if ax else x0; u = (x0 if ax else y0) - th / 2; fac = th > 2; e = .16
    for g0, g1 in sorted([(c - w / 2, c + w / 2) for c, w in gaps]) + [(a1 + th / 2, 0)]:
        if g0 - u > .2:
            a, b, c, d = (u, f - th / 2, g0, f + th / 2) if ax else (f - th / 2, u, f + th / 2, g0)
            box(a, b, 0, c, d, WALL_H, m("#FFF3E0" if fac else "#FFFDF8", .8), .012, name="mur"); box(a - e, b - e, WALL_H, c + e, d + e, WALL_H + CAP, NAVY, .022, name="tranche")
            box(a - .1, b - .1, 0, c + .1, d + .1, .11, m("#E9A15B" if fac else "#9CCFD8", .7), .012, name="plinthe")
        u = g1

def facade(x0, y0, x1, y1, gaps=()):
    """Un mur de façade, qui descend jusqu'à l'herbe."""
    wall(x0, y0, x1, y1, gaps, 2.6); ax = y0 == y1; box(*((x0 - 1.4, y0 - 1.4, -.125, x1 + 1.4, y1 + 1.4) if ax else (x0 - 1.4, y0 - 1.4, -.125, x1 + 1.4, y1 + 1.4)), .004, m("#D9CFC0", .9), .01, name="socle")
def ombree(x0, y0, x1, y1): box(x0, y0, .004, x1, y1, .006, m("#16205A", 1, 0, 0, .2), 0, name="aire ombre portee", glass=True)

# ---------------------------------------------------------------- les abords : pelouse, trottoirs, rue
def site(X0, Y0, X1, Y1):
    big = 260; GR2 = m("#A3D689", .95)
    box(X0 - big, Y0 - big, -.3, min(X1 + big, 640), Y1 + big, -.01, m("#B9E3A0", .95), 0, name="chaussee")
    for i in range(420):                                                             # des touffes et des fleurs dans l'herbe
        x, y = X0 + 2 + (X1 + 116) * hsh("h", i), Y0 - 90 + 380 * hsh("v", i)
        if x < X1 + 8 and Y0 - 8 < y < Y1 + 8: continue
        if hsh(i, 7) < .6: ball(x, y, .0, .16, GR2, 1.5, 1.2, .35, name="ligne")
        else: ball(x, y, .06, .05, pick([WHITE, SUN, CORAL, LILAC], i), 1, 1, .7, name="ligne")
    def pave(a, b, c, d): box(a, b, -.01, c, d, .12, FLOORS["walk"], 0, name="trottoir")
    pave(X0 - 16, Y0 - big, X0 + 1, -30); pave(X0 - 16, 66, X0 + 1, Y1 + big); pave(X0 - 6, -30, X0 + 1, 66)      # abaissé devant les ambulances
    pave(X0, Y0 - 5, X1 + 5, Y0 + 1); pave(X0, Y1 - 1, X1 + 5, Y1 + 5); pave(X1 - 1, Y0 - 5, X1 + 5, Y1 + 5); pave(X0 - 116, Y0 - big, X0 - 100, Y1 + big)
    box(X0 - 98, Y0 - big, -.02, X0 - 16.6, Y1 + big, .004, m("#94A0B0", .95), 0, name="chaussee")
    box(X0 - 17, -30, -.02, X0 - 6, 66, .004, m("#94A0B0", .95), 0, name="chaussee")
    for a, b, c, d in ((-17.4, Y0 - big, -15.8, -28.6), (-17.4, 64.6, -15.8, Y1 + big), (-101.6, Y0 - big, -100, Y1 + big), (-17.4, -30.2, -5.8, -28.6), (-17.4, 64.6, -5.8, 66.2), (-7.2, -30, -5.6, 53), (-7.2, 69 - 3, -5.6, 66.2)): box(a, b, -.01, c, d, .13, CREAM, .02, name="bordure")
    y = Y0 - 130
    while y < Y1 + 160: box(X0 - 86.6, y, 0, X0 - 85.8, y + 9, .008, WHITE, 0, name="ligne"); y += 18
def dehors():
    """Le terrain du jeu : la rue à l'ouest, le trottoir abaissé devant les ambulances, l'herbe jusqu'au bout."""
    big = 640; GR2 = m("#A3D689", .95); a, b = -400, big
    box(-420, a, -.012, 640, b, -.01, m("#B9E3A0", .95), 0, name="chaussee")
    for i in range(760):
        x, y = 4 + 610 * hsh("h", i), -150 + 580 * hsh("v", i)
        if hsh(i, 7) < .6: ball(x, y, .0, .16, GR2, 1.5, 1.2, .35, name="ligne")
        else: ball(x, y, .06, .05, pick([WHITE, SUN, CORAL, LILAC], i), 1, 1, .7, name="ligne")
    for q in ((-16, a, 1, -30), (-16, 72, 1, b), (-6, -30, 1, 72), (-133, a, -117, b)): box(q[0], q[1], -.01, q[2], q[3], .12, FLOORS["walk"], 0, name="trottoir")
    box(-115, a, -.02, -16.6, b, .004, m("#94A0B0", .95), 0, name="chaussee"); box(-17, -30, -.02, -6, 72, .004, m("#94A0B0", .95), 0, name="chaussee")
    for q in ((-17.4, a, -15.8, -28.6), (-17.4, 70.6, -15.8, b), (-118.6, a, -117, b), (-17.4, -30.2, -5.8, -28.6), (-17.4, 70.6, -5.8, 72.2), (-7.2, -30, -5.6, 48.6), (-7.2, 69.4, -5.6, 72.2)): box(q[0], q[1], -.01, q[2], q[3], .13, CREAM, .02, name="bordure")
    y = -330
    while y < 560: box(-103.6, y, 0, -102.8, y + 9, .008, WHITE, 0, name="ligne"); y += 18
def bay(x, y):
    """Une aire d'ambulance peinte en jaune, l'arrière hachuré."""
    YL = m("#FFD35C", .8); z = .0085
    for a in ((x - 12.8, y - 36, x - 12, y + 33), (x + 12, y - 36, x + 12.8, y + 33), (x - 12.8, y - 36, x + 12.8, y - 35.2)): box(a[0], a[1], 0, a[2], a[3], z, YL, 0, name="aire")
    for i in range(6): box(x - 11, y + 34 + i * 2.6, 0, x + 11, y + 35.2 + i * 2.6, z, YL, 0, name="aire")
def zebra(x, y, w, d, u=-96):
    while u < -18: box(u, y - 1, 0, u + 4, y + d, .009, WHITE, 0, name="passage"); u += 7.4
def totem(x, y):
    box(x - 1.3, y - 6, 0, x + 1.3, y + 6, 2.3, CORAL, .08); box(x + 1.28, y - 2.8, 1.55, x + 1.5, y + 2.8, 1.8, WHITE, .02); box(x + 1.28, y - 1.25, 1.4, x + 1.5, y + 1.25, 1.95, WHITE, .02); text("URGENCES", x + 1.5, y, 1.08, .17, WHITE, "E")
def benchOut(x, y):
    for i in range(3): box(x - 2 + 1.5 * i, y - 8, .4, x - .8 + 1.5 * i, y + 8, .46, WOODD, .015)
    for yy in (y - 6, y + 6): box(x - 2, yy - .4, 0, x + 2.2, yy + .4, .42, DARK, .02)
    box(x - 3.2, y - 8, .55, x - 2.8, y + 8, .82, WOODD, .02)
TUFTS = {"treeRound": [(0, 0, 2.35, .95), (.62, .3, 1.95, .62), (-.6, .2, 2.05, .6), (.05, -.62, 2.0, .58)], "treeTall": [(0, 0, 2.2, .8), (.1, .05, 2.95, .66), (-.05, 0, 3.55, .45), (.38, -.32, 2.0, .5)],
         "treeCherry": [(0, 0, 2.15, .85), (.66, .1, 1.9, .55), (-.6, -.2, 1.95, .6), (0, .55, 2.0, .52)], "bush": [(0, 0, .32, .42), (.36, .1, .24, .3), (-.33, .06, .25, .32)]}
def shade(*trees):
    """L'ombre des arbres : des boules que la caméra ne voit pas ; les arbres eux-mêmes sont vivants (art/models.py)."""
    g = m("#7CC08A", .9)
    for k, x, y, s in trees:
        for dx, dy, z, r in TUFTS[k]: ball(x + dx * 10 * s, y - dy * 10 * s, max(z, r * .9 + .14) * s, r * s * .94, g, name="ombre")
        if k != "bush": cyl(x, y, .14, 1.4 * s, .1 * s, g, name="ombre")

FL = .121                                                             # tout ce qui est dans le bâtiment est posé sur un sol de 12 cm
OUTSIDE = ("chaussee", "trottoir", "bordure", "ligne", "passage", "sol ", "aire", "ombre")
def pose(props):
    for p in props:
        t, a = p["t"], p["a"]
        if t == "floor":
            cls, x, y, w, d = a; box(x, y, 0, x + w, y + d, .121 if cls == "corridor" else .123, FLOORS[cls], 0, name="sol " + cls)
        else: globals()[t](*a)
    for o in col_shade.objects: o.visible_camera = False
    for o in col_main.objects:
        if not o.name.startswith(OUTSIDE): o.location.z += FL
    for o in col_glass.objects: o.location.z += FL
def vider():
    for c in (col_main, col_shade, col_glass):
        for o in list(c.objects): bpy.data.objects.remove(o)
    for d in (bpy.data.meshes, bpy.data.curves):
        for q in list(d):
            if not q.users: d.remove(q)

# ---------------------------------------------------------------- l'export du décor
# Un sommet, 20 octets : x, y (int16, 1/50 d'unité), z (int16, 1/400), motif (0 mat, 1 lumineux, 2 brillant, 4 damier, 5 lames,
# 6 dalles) et trait d'encre (0 non, 1 fin, 2 plein), normale int8 × 3 + taille du motif, couleur RVB + opacité, seconde couleur.
def rgb(h): h = h.lstrip("#"); return [int(h[i:i + 2], 16) for i in (0, 2, 4)]
FLAT = ("chaussee", "trottoir", "ligne", "passage", "sol ", "aire")
def decor():
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    cells = {}
    for o in list(col_main.objects) + list(col_glass.objects):
        ev = o.evaluated_get(dg); me = ev.to_mesh()
        if not me.polygons: continue
        me.calc_loop_triangles(); mt = o.material_slots[0].material; flat = o.name.startswith(FLAT); dims = sorted(o.dimensions)
        ink = 0 if flat or mt["f"] == 1 or o.name.startswith("texte") else 2 if dims[1] > .1 else 1 if dims[1] > .035 else 0
        c0, c1 = rgb(mt["c"]), rgb(mt.get("c2", mt["c"])); size = round(mt.get("s", 0) * 100); M = o.matrix_world; N3 = M.to_3x3().inverted().transposed()
        c = M @ (sum((Vector(q) for q in o.bound_box), Vector()) / 8)
        key = "glass" if mt["a"] < 1 else "sol" if flat and max(o.dimensions) > 12 else (int(c.x / U // 80), int(-c.y / U // 80))
        vb, ib, seen = cells.setdefault(key, (bytearray(), [], {})); nor = me.corner_normals; seen.clear()
        big = o.name.startswith("chaussee") or o.name.startswith("trottoir") or o.name.startswith("bordure")
        for t in me.loop_triangles:
            if flat and (N3 @ t.normal).z < .5 and not big: continue
            tri = []
            for li in t.loops:
                p = M @ me.vertices[me.loops[li].vertex_index].co; n = (N3 @ nor[li].vector).normalized()
                k = (round(p.x / U * 50), round(-p.y / U * 50), round(p.z / U * 400), round(n.x * 127), round(-n.y * 127), round(n.z * 127))
                if k not in seen: seen[k] = len(vb) // 20; vb += struct.pack("<hhhBB bbbB BBBB BBBB", *k[:3], mt["f"], ink, *k[3:], min(255, size), *c0, round(mt["a"] * 255), *c1, 0)
                tri.append(seen[k])
            if len(set(tri)) == 3: ib += [tri[0], tri[2], tri[1]]
        ev.to_mesh_clear()
    raw, parts, v0, idx = bytearray(), [], 0, []
    for key, (vb, ib, _) in cells.items():
        xs = [struct.unpack_from("<hhh", vb, i) for i in range(0, len(vb), 20)]
        bb = [min(q[0] for q in xs) / 50, min(q[1] for q in xs) / 50, max(q[0] for q in xs) / 50, max(q[1] for q in xs) / 50, max(q[2] for q in xs) / 400]
        parts.append({"n": key if isinstance(key, str) else "", "i": len(idx), "c": len(ib), "b": bb}); idx += [v0 + i for i in ib]; v0 += len(vb) // 20; raw += vb
    return raw, idx, parts, v0

# ---------------------------------------------------------------- la lumière des sols
def lumiere(BX0, BY0, BX1, BY1, PX, path, samples=SAMPLES):
    """La lumière sur les sols, vue de dessus ; PX : pixels par unité de jeu."""
    white = bpy.data.materials.get("blanc") or bpy.data.materials.new("blanc"); white.use_nodes = True; b = white.node_tree.nodes["Principled BSDF"]; b.inputs["Base Color"].default_value = (.8, .8, .8, 1); b.inputs["Roughness"].default_value = 1; b.inputs["Specular IOR Level"].default_value = 0
    for o in list(col_main.objects) + list(col_glass.objects):
        if o.name.startswith("ligne") or o.name.startswith("aire") or o.name.startswith("passage"): o.hide_render = True
        elif not o.name.startswith(FLAT):
            o.visible_camera = False
            if max((o.matrix_world @ Vector(q)).z for q in o.bound_box) < .2: o.hide_render = True      # un tapis, une bordure : ils n'ombrent rien, ils reçoivent
    for o in col_glass.objects: o.hide_render = True
    [bpy.data.objects.remove(o) for o in list(scene.collection.objects)]
    cam_d = bpy.data.cameras.new("dessus"); cam_d.type = "ORTHO"; cam_d.ortho_scale = max(BX1 - BX0, BY1 - BY0) * U; cam = bpy.data.objects.new("dessus", cam_d); scene.collection.objects.link(cam)
    cam.location = W((BX0 + BX1) / 2, (BY0 + BY1) / 2, 30); scene.camera = cam; scene.render.resolution_x, scene.render.resolution_y, scene.render.resolution_percentage = round((BX1 - BX0) * PX), round((BY1 - BY0) * PX), 100
    world = bpy.data.worlds.new("ciel"); scene.world = world; world.use_nodes = True; bg = world.node_tree.nodes["Background"]; bg.inputs[0].default_value = hexc("#E9ECFF"); bg.inputs[1].default_value = .62
    sun_d = bpy.data.lights.new("soleil", "SUN"); sun_d.energy = 2.2; sun_d.angle = math.radians(2.5); sun_d.color = (1, .97, .92); sun = bpy.data.objects.new("soleil", sun_d); scene.collection.objects.link(sun); sun.rotation_euler = (math.radians(42), 0, math.radians(-28))
    scene.view_layers[0].material_override = white
    scene.render.engine = "CYCLES"; prefs = bpy.context.preferences.addons["cycles"].preferences; prefs.compute_device_type = "OPTIX"; prefs.get_devices()
    for d in prefs.devices: d.use = d.type == "OPTIX"
    scene.cycles.device = "GPU"; scene.cycles.samples = samples; scene.cycles.use_denoising = True; scene.view_settings.view_transform = "Standard"
    scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_mode = "RGB"; os.makedirs(os.path.dirname(path), exist_ok=True)
    scene.render.filepath = path; bpy.ops.render.render(write_still=True)

# ---------------------------------------------------------------- le plan des urgences, ou les salles du jeu
if not KIT:
    pose(SC["props"]); raw, idx, parts, v0 = decor(); BX0, BY0, BX1, BY1 = [float(v) for v in SC["bounds"]]
    open(os.path.join(OUT, "set.bin.gz"), "wb").write(gzip.compress(bytes(raw) + struct.pack(f"<{len(idx)}I", *idx), 9, mtime=0))
    json.dump({"verts": v0, "indices": len(idx), "parts": parts, "light": [BX0, BY0, BX1, BY1]}, open(os.path.join(OUT, "set.json"), "w"), separators=(",", ":"))
    print("DECOR", v0, "sommets", len(idx) // 3, "triangles", len(parts), "morceaux")
    if "--no-light" not in argv: lumiere(BX0, BY0, BX1, BY1, 8, os.path.join(HERE, "out", "light.png"))
else:
    allv, alli, mods, nv = bytearray(), [], {}, 0; only = arg("--only", "")
    for name, M in SC["modules"].items():
        if only and name not in only.split(","): continue
        vider(); w = M["w"]
        pose(M["props"])
        if M.get("ombres"):                                            # les murs d'à côté font de l'ombre, sans être dessinés
            for a in M["ombres"]: box(a[0], a[1], FL, a[2], a[3], WALL_H + CAP + FL, CREAM, 0, name="ombre")
            for o in col_shade.objects: o.visible_camera = False
        raw, idx, parts, v0 = decor()
        for q in parts: q["i"] += len(alli)
        alli += [nv + i for i in idx]; nv += v0; allv += raw; b = M["light"]; mods[name] = {"parts": parts, "light": b, "px": M["px"]}
        if "--no-light" not in argv: lumiere(*[float(v) for v in b], M["px"], os.path.join(HERE, "out", "kit", name + ".png"))
        print("SALLE", name, v0, "sommets", len(idx) // 3, "triangles", flush=True)
    open(os.path.join(OUT, "kit.bin.gz"), "wb").write(gzip.compress(bytes(allv) + struct.pack(f"<{len(alli)}I", *alli), 9, mtime=0))
    json.dump({"verts": nv, "indices": len(alli), "mods": mods}, open(os.path.join(OUT, "kit.json"), "w"), separators=(",", ":")); print("KIT", nv, "sommets", len(alli) // 3, "triangles")
if "--save" in argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "out", "hopital.blend"))
