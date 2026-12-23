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
import bpy, bmesh, json, math, os, struct, sys
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from maillage import confondues, niveaux, paquet, sommets, triangles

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
    "corridor": floor_mat("#EDF0ED", "#E8ECE9", 2.4), "hall": floor_mat("#FFEBCB", "#FCE1B8", .8), "tri": floor_mat("#FFE0C2", "#FFD6B0", .5), "lie": floor_mat("#FFE9D2", "#FCDFC2"),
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
def ball(x, y, z, r, mt, sx=1, sy=1, sz=1, name="s", sub=None):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub or (3 if r > .1 else 2), radius=r); bmesh.ops.transform(bm, matrix=Matrix.Translation(W(x, y, z)) @ Matrix.Diagonal((sx, sy, sz, 1)), verts=bm.verts)
    return finish(bm, mt, name)
def touffe(x, y, r, mt):
    """Une touffe d'herbe : le dessus d'une boule aplatie."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r); bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, 0), plane_no=(0, 0, 1), clear_inner=True); bmesh.ops.transform(bm, matrix=Matrix.Translation(W(x, y, .001)) @ Matrix.Diagonal((1.5, 1.2, .35, 1)), verts=bm.verts)
    return finish(bm, mt, "ligne")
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
# Un nom en « filet » : un détail sans trait d'encre (un joint, un voyant, une rayure). Tout le reste a son contour.
PALE, SHADE, LINE, INOX = m("#E9EFF4"), m("#DCE4EC"), m("#B4C2CF"), m("#9FB0C0", .35, .4)
GREY, WATER, LED, CARD, PAPER = m("#5B6B7D"), m("#BFEAF7", .2), m("#57D08A", .5, 0, 1), m("#D9B48A"), m("#FDFDFB")
def filet(x0, y0, z0, x1, y1, z1, mt): return box(x0, y0, z0, x1, y1, z1, mt, 0, name="filet")
def tube(pts, r, mt, verts=8, name="tube"):
    """Un tuyau le long de points, en coordonnées de jeu (x, y en unités, z et r en mètres) ; r : un rayon, ou un par point."""
    P = [W(*p) for p in pts]; R_ = r if isinstance(r, (list, tuple)) else [r] * len(P); bm = bmesh.new(); rows = []; ref = None
    for i, p in enumerate(P):
        d = ((P[min(i + 1, len(P) - 1)] - p).normalized() + (p - P[max(i - 1, 0)]).normalized()).normalized()
        if ref is None: ref = Vector((1, 0, 0)) if abs(d.x) < .8 else Vector((0, 1, 0))
        a = (ref - d * ref.dot(d)).normalized(); b = d.cross(a); ref = a
        rows.append([bm.verts.new(p + (a * math.cos(2 * math.pi * k / verts) + b * math.sin(2 * math.pi * k / verts)) * R_[i]) for k in range(verts)])
    for a, b in zip(rows, rows[1:]):
        for k in range(verts): bm.faces.new((a[k], a[(k + 1) % verts], b[(k + 1) % verts], b[k]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return finish(bm, mt, name)
def arc(a, b, c, n=5):
    """Un coude : de a à c, en passant près de b."""
    return [tuple((1 - t) ** 2 * a[i] + 2 * t * (1 - t) * b[i] + t * t * c[i] for i in range(3)) for t in [k / n for k in range(n + 1)]]
def prof(P, a, b, mt, bevel=.02, axis="x", name="prof", seg=2):
    """Un profil extrudé. axis x : des (y, z) entre x = a et x = b ; axis y : des (x, z) entre y = a et y = b."""
    bm = bmesh.new(); f = (lambda t, q: W(t, q[0], q[1])) if axis == "x" else (lambda t, q: W(q[0], t, q[1]))
    A, B_ = [bm.verts.new(f(a, q)) for q in P], [bm.verts.new(f(b, q)) for q in P]; n = len(P); bm.faces.new(A); bm.faces.new(B_[::-1])
    for i in range(n): bm.faces.new((A[i], B_[i], B_[(i + 1) % n], A[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return finish(bm, mt, name, bevel, seg, smooth=bool(bevel))
def anneau(x, y, z, R_, r, mt, axis="Z", u=22, v=7, name="anneau"):
    bm = bmesh.new(); rows = []
    for i in range(u):
        a = 2 * math.pi * i / u; row = []
        for j in range(v):
            b = 2 * math.pi * j / v; q, h = R_ + r * math.cos(b), r * math.sin(b); p = (math.cos(a) * q, math.sin(a) * q, h)
            row.append(bm.verts.new(W(x, y, z) + Vector(p if axis == "Z" else (p[2], p[0], p[1]) if axis == "X" else (p[0], p[2], p[1]))))
        rows.append(row)
    for i in range(u):
        for j in range(v): bm.faces.new((rows[i][j], rows[(i + 1) % u][j], rows[(i + 1) % u][(j + 1) % v], rows[i][(j + 1) % v]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return finish(bm, mt, name)
def voile(P, z0, z1, th, mt, name="voile"):
    """Une étoffe verticale : une bande épaisse de th (mètres) qui suit des points (x, y)."""
    bm = bmesh.new(); Q = [W(x, y) for x, y in P]; n = len(Q); L_, R_ = [], []
    for i, p in enumerate(Q):
        d = (Q[min(i + 1, n - 1)] - Q[max(i - 1, 0)]).normalized(); s = Vector((-d.y, d.x, 0)) * th / 2; L_.append(p + s); R_.append(p - s)
    ring = L_ + R_[::-1]; k = len(ring); a, b = [bm.verts.new(p + Vector((0, 0, z0))) for p in ring], [bm.verts.new(p + Vector((0, 0, z1))) for p in ring]
    for i in range(k): bm.faces.new((a[i], a[(i + 1) % k], b[(i + 1) % k], b[i]))
    for r_ in (a, b):
        for i in range(n - 1): bm.faces.new((r_[i], r_[i + 1], r_[k - 2 - i], r_[k - 1 - i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return finish(bm, mt, name)
def roulette(x, y, r=.045, top=None):
    """Une roulette et sa chape."""
    cyl(r, y, x - .16, x + .16, r, RUBBER, "X", verts=12, bevel=0); box(x - .26, y - .24, r, x + .26, y + .24, top or r * 2 + .02, GREY, .008)
def roulettes(x, y, w, d, r=.045, top=None, e=.7):
    for wx in (x + e, x + w - e):
        for wy in (y + e, y + d - e): roulette(wx, wy, r, top)
def pied(x, y, r=2.3, n=5):
    """Un piètement en étoile, sur roulettes."""
    for i in range(n):
        a = 2 * math.pi * i / n + .5; c, s = math.cos(a), math.sin(a); tube([(x, y, .13), (x + c * r * .5, y + s * r * .5, .105), (x + c * r, y + s * r, .085)], [.026, .022, .017], DARK, 7); cyl(.035, y + s * r, x + c * r - .15, x + c * r + .15, .035, RUBBER, "X", verts=10, bevel=0)
    cyl(x, y, .07, .17, .036, DARK, verts=12)
def tiroir(x0, x1, y, z0, z1, mt, poignee=INOX):
    """Une façade de tiroir tournée vers nous (+y), et sa poignée."""
    box(x0, y - .1, z0, x1, y + .1, z1, mt, .008); c, w = (x0 + x1) / 2, min(1.1, (x1 - x0) * .28); box(c - w, y + .08, z1 - .05, c + w, y + .3, z1 - .028, poignee, .006)
def flacon(x, y, z, r, h, c, cap=WHITE):
    """Un flacon et son bouchon."""
    cyl(x, y, z, z + h * .72, r, c, verts=12, bevel=.006); cyl(x, y, z + h * .7, z + h, r * .5, cap, verts=8, bevel=0)
def gants(x, y, z):
    """Une boîte de gants, un gant qui dépasse."""
    box(x - 1.1, y - .6, z, x + 1.1, y + .6, z + .1, SKY, .008); filet(x - .55, y - .28, z + .1, x + .55, y + .28, z + .103, PAPER); ball(x + .1, y, z + .105, .03, m("#BFE3F2"), 1.1, .8, .8, name="petit")
def feuilles(x, y, z, w=1.5, d=2.1):
    """Quelques feuilles, écrites."""
    filet(x + .16, y - .12, z, x + w + .16, y + d - .12, z + .004, SHADE); filet(x, y, z, x + w, y + d, z + .008, PAPER)
    for k in range(4): filet(x + .25, y + .35 + k * .4, z + .008, x + w - (.25 if k < 3 else .7), y + .46 + k * .4, z + .0105, LINE)

def screen(x, y, h, face="N"):
    """Un poste : l'écran sur son pied, le clavier, la souris ; de dos, sa coque, sa grille et son câble."""
    s = 1 if face == "S" else -1; f, ky = y + .36 * s, y + 2.2 * s
    box(x - 1.1, y - .8, h, x + 1.1, y + .8, h + .018, DARK, .008); box(x - .25, y - .3 * s - .16, h + .01, x + .25, y - .3 * s + .16, h + .24, GREY, .012)
    box(x - 2.6, y - .3, h + .12, x + 2.6, y + .35, h + .47, PEARL, .022); box(x - 2.4, f - .06, h + .145, x + 2.4, f + .02, h + .445, DARK, .006); box(x - 2.25, f - .04, h + .16, x + 2.25, f + .04, h + .43, SCREEN, 0)
    if s < 0:
        box(x - 1.5, y + .28, h + .19, x + 1.5, y + .52, h + .39, SHADE, .02); cyl(x, h + .34, y + .5, y + .56, .02, TEAL, "Y", verts=12, bevel=0, name="filet")
        for k in range(3): filet(x - 1, y + .5, h + .215 + .025 * k, x + 1, y + .545, h + .226 + .025 * k, INOX)
    box(x - 1.75, ky - .55, h, x + 1.75, ky + .55, h + .018, WHITE, .008)
    for k in range(3): filet(x - 1.55, ky - .4 + .3 * k, h + .018, x + (1.55 if k != 1 else 1.2), ky - .18 + .3 * k, h + .0205, LINE)
    box(x + 2.25, ky - .4, h, x + 2.75, ky + .4, h + .026, WHITE, .012)
def desk(x, y, w, d, h=.75):
    """Un bureau : plateau, piètement, voile de fond, caisson à trois tiroirs ; dessus, du papier et une tasse."""
    box(x, y, h - .045, x + w, y + d, h, WOOD, .014); box(x + .5, y + .5, h - .1, x + w - .5, y + d - .5, h - .045, WHITE, .01); box(x + 1, y + .55, .32, x + w - 1, y + .75, h - .08, PALE, .008)
    for px in (x + .8, x + w - .8):
        for py in (y + .8, y + d - .8): cyl(px, py, .02, h - .08, .026, WHITE, verts=10); cyl(px, py, 0, .03, .032, GREY, verts=10, bevel=0)
    a, b, f = x + w - 4.4, x + w - 1.3, y + d - .75; box(a, y + .9, .07, b, f, h - .1, WHITE, .015)
    for z0, z1 in ((.09, .27), (.285, .455), (.47, .64)): tiroir(a + .15, b - .15, f + .02, z0, z1, PALE, SKY)
    for px in (a + .5, b - .5): cyl(px, f - .5, 0, .07, .03, RUBBER, verts=8, bevel=0)
    if w > 8.5:
        feuilles(x + .8, y + d - 2.8, h); cyl(x + w - 1.6, y + 1.5, h, h + .085, .036, pick([CORAL, SUN, TEAL], x, y), verts=14, bevel=.006); cyl(x + w - 1.6, y + 1.5, h + .083, h + .087, .028, m("#6B4226"), verts=12, bevel=0, name="filet"); anneau(x + w - 1.1, y + 1.5, h + .045, .02, .007, pick([CORAL, SUN, TEAL], x, y), "Y", 10, 5)
def counter(x, y, w, d, h=1.02):
    """Un comptoir : socle en retrait, façade à lattes de couleur, plateau de bois ; dessus, téléphone, gel, crayons, papiers."""
    long_x = w >= d; box(x + .3, y + .3, 0, x + w - .3, y + d - .3, .1, DARK, .008); box(x, y, .08, x + w, y + d, h - .055, WHITE, .025); box(x - .4, y - .4, h - .06, x + w + .4, y + d + .4, h, WOOD, .018)
    n = max(2, round((w if long_x else d) / 4))
    for i in range(n):
        c = pick([SKY, TEAL, MINT], x, y, i)
        if long_x: box(x + (i + .1) * w / n, y + d - .1, .15, x + (i + .9) * w / n, y + d + .13, h - .14, c, .012); filet(x + (i + .1) * w / n, y + d + .125, h - .24, x + (i + .9) * w / n, y + d + .14, h - .225, WHITE)
        else: box(x + w - .1, y + (i + .1) * d / n, .15, x + w + .13, y + (i + .9) * d / n, h - .14, c, .012); filet(x + w + .125, y + (i + .1) * d / n, h - .24, x + w + .14, y + (i + .9) * d / n, h - .225, WHITE)
    if long_x:
        cyl(x + 1.7, y + 1.5, h, h + .12, .042, SUN, verts=16, bevel=.006); cyl(x + 1.7, y + 1.5, h + .115, h + .121, .034, DARK, verts=14, bevel=0, name="filet")
        for k, c in enumerate((CORAL, DARK, TEAL)): tube([(x + 1.6 + .16 * k, y + 1.4 + .15 * (k % 2), h + .06), (x + 1.45 + .32 * k, y + 1.3 + .3 * (k % 2), h + .22 + .015 * k)], .008, c, 6, "crayon")
        flacon(x + 1.6, y + d - 1.3, h, .035, .19, m("#CFF0FA", .3), SKY); feuilles(x + 3.4, y + d - 2.7, h)
        px = x + w * .5 + 1.4; box(px - 1, y + d - 2.4, h, px + 1, y + d - .6, h + .045, DARK, .012); box(px - .95, y + d - 2.5, h + .05, px - .4, y + d - .5, h + .085, GREY, .012)      # le téléphone
        for a in range(3):
            for b in range(3): filet(px - .15 + .32 * a, y + d - 1.9 + .36 * b, h + .045, px + .05 + .32 * a, y + d - 1.68 + .36 * b, h + .049, PALE)
        qx = x + w - 2.4; prof([(y + d - 1.9, h), (y + d - .7, h), (y + d - .9, h + .06), (y + d - 1.5, h + .24), (y + d - 1.7, h + .24)], qx - .85, qx + .85, WATER, .006); prof([(y + d - 1.42, h + .05), (y + d - .98, h + .07), (y + d - 1.4, h + .28), (y + d - 1.55, h + .27)], qx - .65, qx + .65, CORAL, .004)      # les dépliants
def cabinet(x, y, w, d, kind="sink"):
    """Un meuble bas, ses portes et ses poignées ; dessus, un évier, ou le coin café."""
    h = .88; along = w >= d; n = max(1, round(max(w, d) / 5))
    box(x + .3, y + .3, 0, x + w - .3, y + d - .4, .1, DARK, .008); box(x, y, .08, x + w, y + d, h - .04, WHITE, .015); box(x - .15, y - .15, h - .045, x + w + .15, y + d + .2, h, m("#D3DEE7"), .012)
    for i in range(n):
        c = pick([MINT, SKY, PALE], x, i, y)
        if along: a, b = x + (i + .04) * w / n, x + (i + .96) * w / n; box(a, y + d - .1, .12, b, y + d + .12, h - .07, c, .01); box(b - 1.6, y + d + .1, h - .17, b - .4, y + d + .3, h - .145, INOX, .006)
        else: a, b = y + (i + .04) * d / n, y + (i + .96) * d / n; box(x + w - .1, a, .12, x + w + .12, b, h - .07, c, .01); box(x + w + .1, b - 1.6, h - .17, x + w + .3, b - .4, h - .145, INOX, .006)
    if kind == "coffee":
        a, b = x + .9, y + .5; box(a, b, h, a + 3.2, b + 3.2, h + .06, DARK, .015); box(a, b, h + .05, a + 3.2, b + 1.5, h + .42, CORAL, .025); box(a - .05, b - .05, h + .28, a + 3.25, b + 2.9, h + .43, CORAL, .03)       # la machine à café, creuse sous la tête
        filet(a + .4, b + 2.88, h + .33, a + 1.7, b + 2.95, h + .39, INKBLUE); filet(a + 2.1, b + 2.88, h + .35, a + 2.35, b + 2.95, h + .375, LED); filet(a + 2.55, b + 2.88, h + .35, a + 2.8, b + 2.95, h + .375, SUN); cyl(a + 1.6, b + 2.2, h + .24, h + .29, .035, GREY, verts=12, bevel=0)
        for k in range(4): filet(a + .4 + .62 * k, b + 1.7, h + .06, a + .8 + .62 * k, b + 3, h + .064, GREY)
        cyl(a + 1.6, b + 2.2, h + .06, h + .145, .036, WHITE, verts=14, bevel=.006); cyl(a + 1.6, b + 2.2, h + .143, h + .147, .028, m("#6B4226"), verts=12, bevel=0, name="filet")
        for i in range(3): c = pick([SUN, SKY, MINT, CORAL], i, x); cx, cy = x + 5.8 + 1.25 * i, y + 1.9 + .3 * (i % 2); cyl(cx, cy, h, h + .09, .037, c, verts=14, bevel=.006); cyl(cx, cy, h + .088, h + .092, .028, GREY, verts=12, bevel=0, name="filet"); anneau(cx + .5, cy, h + .048, .021, .007, c, "Y", 10, 5)
        if w > 10: cyl(x + w - 1.7, y + 1.8, h, h + .17, .055, WATER, verts=16, bevel=.01); cyl(x + w - 1.7, y + 1.8, h + .17, h + .2, .058, WOODD, verts=16, bevel=.008); filet(x + w - 2.8, y + 3, h, x + w - .8, y + 4, h + .012, SUN)
        return
    sx, sy = x + min(w, 5) / 2, y + min(d, 5) / 2 + .15
    box(sx - 1.6, sy - 1.25, h - .02, sx + 1.6, sy + 1.25, h + .012, STEEL, .008); filet(sx - 1.3, sy - .95, h + .012, sx + 1.3, sy + .95, h + .0135, m("#8798A8", .5)); filet(sx - 1.1, sy - .6, h + .0135, sx + 1.3, sy + .95, h + .015, m("#AEBCC9", .5)); cyl(sx + .1, sy + .15, h + .015, h + .018, .022, GREY, verts=12, bevel=0, name="filet")
    tube([(sx, sy - 1.45, h), (sx, sy - 1.45, h + .17)] + arc((sx, sy - 1.45, h + .19), (sx, sy - 1.4, h + .28), (sx, sy - .8, h + .27), 4) + [(sx, sy - .45, h + .2)], .016, STEEL, 9); box(sx + .3, sy - 1.55, h + .01, sx + .5, sy - 1.3, h + .07, STEEL, .006)
    if w > 8:
        flacon(x + 5.4, y + 1.2, h, .035, .2, m("#BFE6F5", .3), SKY); gants(x + 7.3, y + 1.4, h); box(x + w - 1.5, y + .7, h, x + w - .3, y + 1.9, h + .15, SUN, .015); box(x + w - 1.55, y + .65, h + .14, x + w - .25, y + 1.95, h + .185, CORAL, .012); filet(x + w - 1.2, y + 1.89, h + .05, x + w - .6, y + 1.92, h + .1, WHITE)
def shelf(x, y, w, d, h=1.5):
    """Un rayonnage : montants, tablettes à rebord, bacs étiquetés, cartons et classeurs ; rien ne traverse la tablette du dessus."""
    along = w >= d; lv = [.12, .5, .88, 1.26]
    for px in (x + .25, x + w - .25):
        for py in (y + .25, y + d - .25): box(px - .2, py - .2, .02, px + .2, py + .2, h + .02, STEEL, .008); cyl(px, py, 0, .03, .03, RUBBER, verts=8, bevel=0)
    for z in lv + [h]: box(x + .1, y + .1, z - .03, x + w - .1, y + d - .1, z, WHITE, .008)
    def b_(u0, u1, p0, p1, z0, z1, c, bv, fil=False):
        q = (x + u0, y + p0, z0, x + u1, y + p1, z1) if along else (x + p0, y + u0, z0, x + p1, y + u1, z1); return filet(*q, c) if fil else box(*q, c, bv)
    D_ = d if along else w
    for li, z in enumerate(lv):
        u, L_, i = .6, (w if along else d) - .6, 0; top = (h if li == 3 else lv[li + 1]) - .035 - z
        while u < L_ - 1.6:
            s = min(L_ - u, 1.8 + 1.8 * hsh(i, x, li, y)); hh = min(top - .035, .15 + .13 * hsh(li, i, y)); c = pick([SKY, SUN, MINT, CORAL, WHITE, LILAC, CARD], x, y, li, i); k = hsh(x, y, li, i); f = D_ - .45
            if k < .16:                                                     # des classeurs, debout
                q = max(2, int(s / .75))
                for j in range(q): cc = pick([SKY, CORAL, TEAL, SUN, LILAC], x, li, i, j); hj = min(top - .03, .24); b_(u + j * s / q, u + (j + .9) * s / q, .7, f, z, z + hj, cc, .006); b_(u + (j + .22) * s / q, u + (j + .68) * s / q, f - .05, f + .03, z + hj * .5, z + hj * .82, PAPER, 0, True)
            elif k < .88:
                b_(u, u + s, .5, f, z, z + hh, c, .014)
                if c is CARD: b_(u + s / 2 - .2, u + s / 2 + .2, .48, f + .03, z + hh * .55, z + hh + .003, m("#EBCFA6"), 0, True)      # le ruban adhésif
                else: b_(u - .06, u + s + .06, .45, f + .06, z + hh - .03, z + hh, c, .006); b_(u + s * .24, u + s * .76, f - .05, f + .035, z + hh * .28, z + hh * .62, PAPER if c is not WHITE else SKY, 0, True)
            u += s + .3; i += 1
def coque(x0, x1, c, mt, mt2):
    """Une assise coque, d'une seule pièce : assise à 45 cm, dossier un peu incliné, ajouré d'une fente."""
    prof([(c + 2.72, .4), (c + 2.75, .43), (c + 2.5, .45), (c - 1.75, .45), (c - 2.2, .468), (c - 2.45, .52), (c - 2.85, .85), (c - 3.0, .865), (c - 3.2, .85), (c - 2.85, .5), (c - 2.55, .42), (c - 2.1, .39), (c + 2.4, .385)], x0, x1, mt, .025, name="coque")
    a, b = x0 + (x1 - x0) * .3, x1 - (x1 - x0) * .3; prof([(c - 2.68, .72), (c - 2.625, .72), (c - 2.685, .77), (c - 2.74, .77)], a, b, mt2, 0, name="filet"); prof([(c + 1.8, .449), (c + 1.8, .4525), (c - 1.4, .4525), (c - 1.4, .449)], a, a + .14, mt2, 0, name="filet"); prof([(c + 1.8, .449), (c + 1.8, .4525), (c - 1.4, .4525), (c - 1.4, .449)], b - .14, b, mt2, 0, name="filet")
SKY2, TEAL2, SUN2 = m("#3D93C4"), m("#2C938B"), m("#DDA62B")
def bench(x, c, n=3):
    """Les sièges de la salle d'attente : des coques sur une poutre, des pieds en T, un accoudoir à chaque bout."""
    w = n * 6.2 + .4; box(x + .5, c - .5, .285, x + w - .5, c + .1, .335, INOX, .012)
    for lx in (x + 1.7, x + w - 1.7):
        box(lx - .3, c - .55, .04, lx + .3, c + .15, .29, STEEL, .015); box(lx - .35, c - 2.3, .015, lx + .35, c + 2.2, .06, STEEL, .018)
        for e in (-2, 1.9): cyl(lx, c + e, 0, .02, .035, RUBBER, verts=10, bevel=0)
    for i in range(n):
        sx = x + .2 + i * 6.2; a, b = [(SKY, SKY2), (TEAL, TEAL2)][i % 2]; box(sx + 1.6, c - 1.4, .33, sx + 4.6, c + 1, .39, GREY, .01); coque(sx + .3, sx + 5.9, c, a, b)
    for ax in (x + .22, x + w - .22): tube([(ax, c - 1.2, .3), (ax, c - 1.5, .6)] + arc((ax, c - 1.5, .62), (ax, c - 1.5, .655), (ax, c - 1.2, .655), 3) + [(ax, c + 1.4, .655)], .014, INOX, 7); box(ax - .2, c - 1.3, .65, ax + .2, c + 1.5, .675, DARK, .01)
def chair(x, y, face="S"):
    """Une chaise coque, quatre pieds évasés."""
    coque(x - 2.55, x + 2.55, y, SUN, SUN2); box(x - 1.9, y - 1.9, .35, x + 1.9, y + 1.9, .388, GREY, .01)
    for sx in (-1, 1):
        for sy in (-1, 1): tube([(x + sx * 1.6, y + sy * 1.6 - .1, .37), (x + sx * 2.25, y + sy * 2.35 - .1, .02)], .017, STEEL, 8); cyl(x + sx * 2.27, y + sy * 2.37 - .1, 0, .03, .023, RUBBER, verts=8, bevel=0)
        tube([(x + sx * 1.93, y - 2, .2), (x + sx * 1.93, y + 1.8, .2)], .01, STEEL, 6)
def headwall(x, y, crit):
    """La tête de lit murale : un panneau posé au mur, la gaine et ses prises de gaz, une rampe lumineuse, un rail pour l'oxygène et l'aspiration."""
    c, c2 = (CORAL, m("#D95F52")) if crit else (TEAL, m("#2F9A92"))
    box(x - 6.9, y - .95, .3, x + 6.9, y - .5, .6, PALE, 0, name="filet"); box(x - 7, y - .62, .28, x + 7, y - .1, 1.32, PALE, .025)
    for s in (-2.4, 2.4): filet(x + s - .06, y - .12, .3, x + s + .06, y - .085, .84, LINE)
    box(x - 7.15, y - .2, .97, x + 7.15, y + .5, 1.19, c, .025); filet(x - 7.0, y + .49, .985, x + 7.0, y + .53, 1.01, c2); box(x - 6.3, y - .15, 1.215, x + 6.3, y + .15, 1.275, WHITE, .012); filet(x - 6.1, y + .14, 1.225, x + 6.1, y + .19, 1.262, m("#FFF3C8", .5, 0, 1))
    box(x - 6.6, y + .1, .845, x + 6.6, y + .22, .88, STEEL, .006)
    for s in (-5.8, 0, 5.8): box(x + s - .15, y - .15, .835, x + s + .15, y + .16, .89, GREY, .006)
    for s, q in ((-1.6, WHITE), (.1, SUN), (1.8, SKY)):                      # les prises de gaz
        cyl(x + s, 1.1, y + .48, y + .66, .052, WHITE, "Y", verts=16, bevel=.006); cyl(x + s, 1.1, y + .64, y + .74, .028, q if q is not WHITE else MINT, "Y", verts=12, bevel=.004)
    for s in (3.5, 4.9): box(x + s - .5, y + .48, 1.055, x + s + .5, y + .58, 1.145, WHITE, .008); cyl(x + s, 1.1, y + .57, y + .595, .026, SHADE, "Y", verts=12, bevel=0, name="filet"); [filet(x + s + e - .05, y + .59, 1.093, x + s + e + .05, y + .61, 1.107, DARK) for e in (-.12, .12)]
    filet(x + 6.1, y + .49, 1.07, x + 6.6, y + .56, 1.13, m("#FF6B5E", .5, 0, 1))
    box(x + 1.65, y + .72, 1.09, x + 1.95, y + 1.15, 1.115, INOX, .006); cyl(x + 1.8, y + 1.05, 1.11, 1.27, .02, WATER, verts=10, bevel=.004); cyl(x + 1.8, y + 1.05, 1.02, 1.1, .022, WHITE, verts=10, bevel=0); cyl(x + 1.8, y + 1.05, .89, 1.03, .042, m("#8FD0F0", .3), verts=14, bevel=.01)      # le débitmètre et son humidificateur
    cyl(x + 5, y + .72, .66, .86, .062, m("#DCEFF7", .3), verts=16, bevel=.012); cyl(x + 5, y + .72, .855, .895, .066, c2, verts=16, bevel=.008); filet(x + 4.7, y + 1.3, .7, x + 5.3, y + 1.36, .73, CORAL)                                                         # le bocal d'aspiration
    tube(arc((x + 4.8, y + .8, .89), (x + 4.4, y + 1.2, .74), (x + 3.2, y + 1.1, .74), 4) + arc((x + 2.8, y + 1.1, .74), (x + .2, y + 1.0, .74), (x + .1, y + .72, 1.08), 7), .009, m("#8FD9C4"), 6)
def monitor(x, y):
    """Le scope sur son pied roulant : poignée, cadre, touches, prises des capteurs et leurs câbles, un panier. Sa courbe est vivante."""
    pied(x, y); cyl(x, y, .15, 1.14, .024, STEEL, verts=12); cyl(x, y, .62, .69, .034, GREY, verts=12, bevel=.006)
    box(x - 1.5, y - .9, .7, x + 1.5, y + 1.0, .725, WHITE, .01); [box(a, b, .71, c_, d_, .79, WHITE, .008) for a, b, c_, d_ in ((x - 1.5, y - .9, x + 1.5, y - .75), (x - 1.5, y + .85, x + 1.5, y + 1.0), (x - 1.5, y - .9, x - 1.35, y + 1), (x + 1.35, y - .9, x + 1.5, y + 1))]
    anneau(x + .3, y + .1, .745, .055, .012, SKY, u=16, v=5); box(x - 1.15, y - .5, .72, x - .55, y + .5, .8, CORAL, .008)
    box(x - .5, y - 1.0, 1.02, x + .5, y - .3, 1.3, GREY, .02); box(x - 2.9, y - .7, 1.1, x + 2.9, y + .62, 1.64, PEARL, .035); box(x - 2.62, y + .55, 1.176, x + 2.62, y + .68, 1.584, DARK, .01); filet(x - 2.5, y + .6, 1.19, x + 2.5, y + .76, 1.57, INKBLUE)
    for k in range(4): cyl(x - 1.1 + .62 * k, 1.142, y + .6, y + .68, .014, INOX, "Y", verts=8, bevel=0, name="filet")
    filet(x - 2.3, y + .6, 1.132, x - 2.0, y + .67, 1.152, LED); tube([(x - 1.2, y - .1, 1.62)] + arc((x - 1.2, y - .1, 1.68), (x - 1.2, y - .1, 1.71), (x - .9, y - .1, 1.71), 2) + arc((x + .9, y - .1, 1.71), (x + 1.2, y - .1, 1.71), (x + 1.2, y - .1, 1.68), 2) + [(x + 1.2, y - .1, 1.62)], .016, DARK, 7)
    box(x + 2.8, y - .5, 1.18, x + 3.15, y + .42, 1.56, SHADE, .015)
    for z, c in ((1.27, SUN), (1.37, SKY), (1.47, CORAL)): cyl(z, y - .05, x + 3.12, x + 3.3, .03, c, "X", verts=12, bevel=0)
    tube([(x + 3.28, y - .05, 1.37), (x + 3.75, y + .1, 1.3), (x + 3.6, y + .5, 1.02), (x + 2.2, y + .7, .84), (x + .9, y + .4, .76)], .009, SKY, 6); tube([(x + 3.28, y - .05, 1.27), (x + 3.6, y + .1, 1.18), (x + 3.2, y + .3, .95), (x + 1.7, y + .4, .82), (x + .6, y + .1, .75)], .009, GREY, 6)
def lamp(x, y):
    """La lampe d'examen : un pied, un bras coudé, une tête ronde."""
    pied(x, y, 1.9); cyl(x, y, .15, 1.55, .02, STEEL, verts=10); tube([(x, y, 1.52), (x, y, 1.66)] + arc((x, y, 1.68), (x, y, 1.75), (x, y + .8, 1.75), 4) + [(x, y + 5.3, 1.75)], .015, STEEL, 8); cyl(x, y, 1.5, 1.57, .03, DARK, verts=12, bevel=.006)
    cyl(x, y + 5.5, 1.7, 1.77, .05, GREY, verts=14); cyl(x, y + 5.5, 1.62, 1.71, .2, WHITE, bevel=.03, verts=30); anneau(x, y + 5.5, 1.625, .185, .014, SHADE, u=28, v=6); cyl(x, y + 5.5, 1.612, 1.622, .16, m("#FFF3B0", .4, 0, 1.2), verts=24, bevel=0); tube([(x + 1.95, y + 5.5, 1.66), (x + 2.6, y + 5.5, 1.66)], .014, DARK, 7)
def rail(x, y0, y1):
    """Le rideau du box, replié contre le mur : une étoffe plissée, pendue par ses crochets à une tringle qui a ses deux pieds."""
    y1 = y0 + 6.4; e = y1 + .75; HZ = 1.57
    tube([(x, y0 - 1.55, 0), (x, y0 - 1.55, HZ - .06)] + arc((x, y0 - 1.55, HZ - .04), (x, y0 - 1.55, HZ), (x, y0 - 1.15, HZ), 3) + arc((x, e - .4, HZ), (x, e, HZ), (x, e, HZ - .04), 3) + [(x, e, HZ - .06), (x, e, 0)], .018, STEEL, 8)
    for yy in (y0 - 1.55, e): cyl(x, yy, 0, .025, .075, GREY, verts=14, bevel=.006)
    a, b, n = y0 + .2, y1 + .2, 52; P = [(x + .5 * math.sin(2 * math.pi * 6 * i / n) * (.8 + .2 * math.sin(i * 1.7)), a + (b - a) * (i / n + .012 * math.sin(4 * math.pi * 6 * i / n))) for i in range(n + 1)]
    voile(P, .2, 1.49, .022, m("#6CC0EA")); voile(P, 1.41, 1.492, .034, m("#A9DCF5"), "filet"); voile(P, .195, .235, .034, SKY2, "filet")
    for i in range(7): yy = a + (b - a) * (i + .02) / 6.04; tube([(x, yy, 1.48), (x, yy, 1.565)], .006, GREY, 5, "filet"); anneau(x, yy, 1.57, .026, .007, WHITE, "Y", 10, 5, "filet")
def bed(x, y):
    """Un lit d'hôpital, tête au nord ; plan de couchage à 53 cm : châssis, vérins, panneaux, barrières rabattues, drap, couverture pliée."""
    BL, BL2, SH = m("#6C8FE0"), m("#8FABEC"), m("#8FB4F2"); a, b = x + .7, x + 8.3
    box(a + .3, y + 1.2, .17, b - .3, y + 17.8, .23, INOX, .012); roulettes(x + .1, y + .7, 8.8, 17.6, .06, .19, .75)
    for yy in (y + 4.5, y + 14.5): box(x + 2.2, yy - .5, .2, x + 6.8, yy + .5, .31, GREY, .012)
    box(x + .45, y + .3, .29, x + 8.55, y + 18.7, .36, STEEL, .02); box(x + .4, y + .25, .355, x + 8.6, y + 18.75, .5, WHITE, .05); box(x + .2, y + 8.3, .375, x + 8.8, y + 18.9, .53, SH, .05); box(x + .17, y + 6.9, .37, x + 8.83, y + 8.7, .54, WHITE, .035)
    for k in (11.4, 14.4): filet(x + .7, y + k, .5295, x + 8.3, y + k + .1, .5315, m("#7FA5E8"))
    box(x + 1.3, y + .8, .48, x + 7.7, y + 4.6, .61, WHITE, .055); filet(x + 1.9, y + 4.52, .53, x + 7.1, y + 4.6, .536, SHADE)
    for yy, h in ((y - .9, .95), (y + 19, .7)):
        box(x + .1, yy + .1, .2, x + 8.9, yy + .9, h, BL, .045); box(x + .8, yy + .85, .3, x + 8.2, yy + .98, h - .09, BL2, .012); tube([(x + 2.8, yy + .5, h - .015), (x + 3.1, yy + .5, h + .035), (x + 5.9, yy + .5, h + .035), (x + 6.2, yy + .5, h - .015)], .016, WHITE, 7)
    box(x + 3.3, y + 19.95, .4, x + 5.7, y + 20.12, .61, SUN, .008); filet(x + 3.5, y + 20.1, .42, x + 5.5, y + 20.17, .58, PAPER); box(x + 4.1, y + 19.95, .585, x + 4.9, y + 20.25, .62, GREY, .006)            # la feuille de suivi
    for k in range(3): filet(x + 3.8, y + 20.16, .455 + .035 * k, x + 5.2, y + 20.19, .463 + .035 * k, LINE)
    for sx in (x + .12, x + 8.88):                                           # les barrières, rabattues le long du sommier
        for p, q in ((3.4, 8.8), (10.2, 15.6)):
            tube(arc((sx, y + p, .28), (sx, y + p, .46), (sx, y + p + .7, .46), 3) + arc((sx, y + q - .7, .46), (sx, y + q, .46), (sx, y + q, .28), 3), .013, STEEL, 7)
            tube([(sx, y + p, .29), (sx, y + q, .29)], .011, STEEL, 6); tube([(sx, y + p + .2, .375), (sx, y + q - .2, .375)], .009, STEEL, 6)
def couch(x, y, w, d):
    """Le divan d'examen, en long : dossier relevable, drap de papier et son rouleau, un tiroir, des pieds d'acier."""
    box(x + .5, y + .6, .36, x + w - .5, y + d - .6, .43, WHITE, .015); box(x + 5.1, y, .41, x + w, y + d, .55, TEAL, .045); box(x, y, .41, x + 5, y + d, .56, TEAL, .045); box(x + .5, y + .7, .53, x + 3.9, y + d - .7, .64, MINT, .05)
    box(x + 5.3, y + .75, .545, x + w - .5, y + d - .75, .557, PAPER, .004); box(x + w - .52, y + .75, .46, x + w + .06, y + d - .75, .557, PAPER, .004)
    for k in (.33, .62): filet(x + 5.4 + (w - 6) * k, y + .8, .557, x + 5.46 + (w - 6) * k, y + d - .8, .559, SHADE)
    cyl(x - .35, .46, y + 1, y + d - 1, .055, PAPER, "Y", verts=16, bevel=.004)
    for px in (x + 1.6, x + w - 1.6):
        for py in (y + 1, y + d - 1): tube([(px, py, .37), (px, py, .02)], .024, STEEL, 9); cyl(px, py, 0, .03, .034, RUBBER, verts=10, bevel=0)
        tube([(px, y + 1, .13), (px, y + d - 1, .13)], .014, STEEL, 7)
    tube([(x + 1.6, y + d - 1, .13), (x + w - 1.6, y + d - 1, .13)], .014, STEEL, 7); tiroir(x + w * .42, x + w * .42 + 4.6, y + d - .55, .2, .355, PALE)
def crash(x, y, w, d):
    """Le chariot d'urgence : tiroirs, scellé, défibrillateur, ballon et bouteille d'oxygène."""
    box(x, y, .12, x + w, y + d, .9, CORAL, .03); box(x - .15, y - .15, .89, x + w + .15, y + d + .15, .94, WHITE, .015); roulettes(x, y, w, d, .05, .13)
    for z0, z1 in ((.15, .34), (.355, .52), (.535, .7), (.715, .87)): box(x + w - .1, y + .3, z0, x + w + .12, y + d - .3, z1, m("#FBD3CD"), .01); box(x + w + .1, y + d / 2 - 1.1, z1 - .06, x + w + .3, y + d / 2 + 1.1, z1 - .035, INOX, .006); filet(x + w + .11, y + .6, z1 - .1, x + w + .135, y + 1.7, z1 - .04, PAPER)
    box(x + .4, y + .7, .94, x + w - .5, y + 4.2, 1.17, SUN, .035); box(x + w - .6, y + 1.0, .985, x + w - .4, y + 3.1, 1.14, INKBLUE, .008); tube([(x + w - .39, y + 1.2, 1.06), (x + w - .39, y + 1.7, 1.06), (x + w - .39, y + 1.9, 1.11), (x + w - .39, y + 2.15, 1.02), (x + w - .39, y + 2.35, 1.06), (x + w - .39, y + 2.9, 1.06)], .005, LED, 5, "filet")
    for k, c in enumerate((LED, m("#FF6B5E", .5, 0, 1))): cyl(1.1 - .06 * k, y + 3.6, x + w - .55, x + w - .38, .02, c, "X", verts=10, bevel=0, name="filet")
    tube([(x + 1.2, y + 1.2, 1.16), (x + 1.2, y + 1.2, 1.22), (x + 1.2, y + 3.7, 1.22), (x + 1.2, y + 3.7, 1.16)], .014, DARK, 7); cyl(x + 1.6, y + 6.1, .94, 1.13, .055, WATER, verts=14); cyl(x + 1.6, y + 6.1, 1.13, 1.16, .03, TEAL, verts=10); gants(x + 3.6, y + 5.9, .94)
    cyl(x + w / 2, y + d + .75, .2, .78, .055, PALE, verts=16, bevel=.02); cyl(x + w / 2, y + d + .75, .78, .83, .025, TEAL, verts=10); box(x + w / 2 - .7, y + d + .1, .5, x + w / 2 + .7, y + d + 1.4, .53, GREY, .006)
def machine(x, y, L_, k, h, r_in, mt, mt2, zc=.98, dz=.95):
    """Un anneau d'imagerie très rond, tourné vers l'est : la coque, un évasement, et le tunnel dans l'ombre. k : la rondeur ; h : ses demi-axes."""
    cy = y + 11; n = 48; an = [2 * math.pi * i / n for i in range(n)]; sq = lambda a: (abs(math.cos(a)) ** k + abs(math.sin(a)) ** k) ** (-1 / k)
    outer = [(math.cos(a) * sq(a) * h[0], max(-.93, math.sin(a) * sq(a) * h[1]) + dz) for a in an]; ring = lambda r_: [(math.cos(a) * r_, math.sin(a) * r_ + zc) for a in an]
    def surf(rows):
        bm = bmesh.new(); R4 = [[bm.verts.new(W(xx, cy - a * 10, b)) for a, b in p] for xx, p in rows]
        for a, b in zip(R4, R4[1:]):
            for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
        return bm
    a, b = x, x + L_; bm = surf([(a, ring(r_in)), (a, outer), (b, outer), (b, ring(r_in + .1)), (a, ring(r_in))]); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); finish(bm, mt, "coque", .05, 4)
    bm = surf([(b + .03, ring(r_in + .095)), (b - .9, ring(r_in - .002)), (a, ring(r_in - .002))])      # le tunnel : on en voit l'intérieur, ses faces regardent l'axe
    for f in bm.faces:
        c = f.calc_center_median()
        if f.normal.dot(Vector((0, -cy * U - c.y, zc - c.z))) < 0: f.normal_flip()
    bm.normal_update()
    for f in bm.faces:
        c = f.calc_center_median()
        if f.normal.dot(Vector((0, -cy * U - c.y, zc - c.z))) < 0: f.normal_flip()
    finish(bm, mt2, "filet"); return cy
def table_im(x, cy, c, c2):
    """Le socle de la table d'imagerie : la table elle-même est vivante, et glisse à 54 cm."""
    box(x + 12.6, cy - 1.9, 0, x + 29.4, cy + 1.9, .07, DARK, .01); box(x + 12, cy - 2.4, .06, x + 30, cy + 2.4, .52, WHITE, .05); filet(x + 12.6, cy + 2.36, .36, x + 29.4, cy + 2.45, .4, c); filet(x + 29.96, cy - 1.8, .36, x + 30.06, cy + 1.8, .4, c)
    for k in range(3): box(x + 25.6 + 1.1 * k, cy + 2.35, .43, x + 26.4 + 1.1 * k, cy + 2.5, .48, [c2, SUN, CORAL][k], .006)
    for k in (17.5, 23.5): filet(x + k, cy + 2.36, .1, x + k + .07, cy + 2.43, .34, LINE)
def ct(x, y):
    """Le scanner : un anneau très rond, tourné vers l'est ; sa table et sa lumière sont vivantes."""
    cy = machine(x, y, 7, 3.2, (1.02, .98), .43, WHITE, m("#A9B4D6")); anneau(x + 7.0, cy, .98, .57, .026, LILAC, "X", 44, 8); anneau(x + 7.0, cy, .98, .74, .012, SKY, "X", 44, 6)
    for s in (-1, 1):
        box(x + 6.9, cy + s * 8.2 - .8, .9, x + 7.22, cy + s * 8.2 + .8, 1.2, PALE, .02)                      # les deux claviers, de chaque côté
        for k in range(3): cyl(1.13 - .08 * k, cy + s * 8.2, x + 7.18, x + 7.32, .024, [TEAL, SUN, CORAL][k], "X", verts=12, bevel=0, name="filet")
    box(x + 6.9, cy - 2.4, 1.735, x + 7.25, cy + 2.4, 1.86, DARK, .015); filet(x + 7.2, cy - 2.1, 1.755, x + 7.3, cy + 2.1, 1.84, SCREEN); table_im(x, cy, LILAC, TEAL)
def xray(x, y):
    """La radio : la table flottante, son plateau, la colonne et son bras ; le tube est vivant."""
    box(x + 1.5, y + 5.3, 0, x + 4.5, y + 18.7, .06, DARK, .008); box(x + 1.2, y + 5, .05, x + 4.8, y + 19, .52, WHITE, .04); filet(x + 4.76, y + 5.8, .36, x + 4.84, y + 18.2, .4, LILAC); box(x + 4.7, y + 10.5, .16, x + 5.0, y + 13.5, .3, SHADE, .012)
    box(x + .2, y + .3, .52, x + 5.8, y + 23.7, .585, INOX, .01); box(x, y, .58, x + 6, y + 24, .66, PEARL, .022); box(x + .5, y + .5, .645, x + 5.5, y + 23.5, .7, LILAC, .02); box(x + 1.2, y + .9, .68, x + 4.8, y + 3.6, .76, WHITE, .035)
    for k in (8, 16): filet(x + .55, y + k, .7, x + 5.45, y + k + .1, .702, m("#A48EDB"))
    # La colonne est à la tête, contre le mur : son bras passe au-dessus du patient sans cacher son visage.
    box(x + .8, y - 6.6, 0, x + 5.2, y - 2.0, .05, INOX, .008); box(x + 1.3, y - 6.2, .04, x + 4.7, y - 2.4, .2, SHADE, .02); box(x + 1.4, y - 6, .18, x + 4.6, y - 2.6, 1.95, WHITE, .035); filet(x + 4.56, y - 4.5, .3, x + 4.64, y - 4.1, 1.0, LINE)
    box(x + 1.1, y - 6.2, 1.6, x + 4.9, y - 2.3, 1.94, SHADE, .025); box(x + 2.3, y - 2.6, 1.78, x + 3.7, y + 13, 1.87, STEEL, .02); box(x + 1.6, y + 10.6, 1.84, x + 4.4, y + 13.4, 1.9, GREY, .012)
    box(x + 4.55, y - 5.6, 1.05, x + 4.8, y - 3.0, 1.32, DARK, .01); filet(x + 4.76, y - 5.3, 1.09, x + 4.84, y - 3.3, 1.28, SCREEN)
def bench2(x, y, w, d):
    """La paillasse du laboratoire : socle, portes, plan à rebord ; un portoir de tubes."""
    box(x + .3, y + .3, 0, x + w - .3, y + d - .4, .1, DARK, .008); box(x, y, .08, x + w, y + d, .74, WHITE, .015); box(x - .2, y - .2, .735, x + w + .2, y + d + .25, .8, LILAC, .012); box(x - .2, y - .25, .79, x + w + .2, y - .02, .9, m("#A48EDB"), .008); n = max(2, round(w / 5))
    for i in range(n): a, b = x + (i + .05) * w / n, x + (i + .95) * w / n; box(a, y + d - .1, .12, b, y + d + .1, .7, PALE if i % 3 else m("#D9CFF3"), .01); box((a + b) / 2 - .7, y + d + .08, .62, (a + b) / 2 + .7, y + d + .26, .645, INOX, .006)
    q = x + w - 7.6; portoir(q, y + 4.4)
def portoir(x, y, z=.8, n=5):
    """Un portoir de tubes à essai."""
    box(x - 1.4, y - .5, z, x + 1.4, y + .5, z + .05, WHITE, .01)
    for i in range(n): a = x - 1.1 + 2.2 * i / (n - 1); cyl(a, y, z + .04, z + .15, .015, [CORAL, LILAC, SUN, m("#C2323A")][i % 4], verts=8, bevel=0, name="petit"); cyl(a, y, z + .145, z + .165, .018, [CORAL, SKY, SUN][i % 3], verts=8, bevel=0, name="petit")
def analyser(x, y):
    """Un automate d'analyse : capot vitré, écran, passeur de tubes."""
    box(x, y, .8, x + 11, y + 5, 1.06, WHITE, .025); box(x, y, 1.03, x + 11, y + 3.6, 1.3, WHITE, .035); prof([(y + 3.5, 1.05), (y + 4.85, 1.05), (y + 3.6, 1.27), (y + 3.3, 1.27)], x + .5, x + 6.6, m("#9BD5EA", .2), .01); filet(x + .35, y + 4.9, .97, x + 6.8, y + 5.05, .995, LILAC)
    box(x + 7.2, y + 3.4, 1.05, x + 10.6, y + 3.75, 1.27, DARK, .01); filet(x + 7.4, y + 3.72, 1.075, x + 10.4, y + 3.8, 1.25, SCREEN); [filet(x + 7.6, y + 3.79, 1.2 - .04 * k, x + 8.8 + .5 * (k % 2), y + 3.83, 1.213 - .04 * k, WHITE) for k in range(3)]
    box(x + 6.9, y + 4.9, .82, x + 10.5, y + 6.2, .87, m("#A48EDB"), .01)
    for i in range(6): c = [CORAL, LILAC, CORAL, SUN, SKY, CORAL][i]; cyl(x + 7.25 + .58 * i, y + 5.6, .86, .965, .015, m("#F3E3E0", .3), verts=8, bevel=0, name="petit"); cyl(x + 7.25 + .58 * i, y + 5.6, .96, .985, .018, c, verts=8, bevel=0, name="petit")
    filet(x + .7, y + 4.95, .87, x + 1.0, y + 5.04, .9, LED); [filet(x + 1.4 + .5 * k, y + 4.95, .87, x + 1.65 + .5 * k, y + 5.04, .9, LINE) for k in range(4)]
def fridge(x, y):
    """Un réfrigérateur : deux portes, leurs poignées, un afficheur, un mot sous un aimant."""
    box(x + .3, y + .3, 0, x + 6.7, y + 5.7, .08, DARK, .008); box(x, y, .06, x + 7, y + 5.8, 1.55, WHITE, .035); D1 = m("#D8EEF6"); box(x + .1, y + 5.75, .1, x + 6.9, y + 6.15, 1.03, D1, .018); box(x + .1, y + 5.75, 1.05, x + 6.9, y + 6.15, 1.52, D1, .018)
    for a, b in ((.68, .98), (1.1, 1.34)): tube([(x + 6.1, y + 6.1, a), (x + 6.1, y + 6.5, a + .02), (x + 6.1, y + 6.5, b - .02), (x + 6.1, y + 6.1, b)], .016, INOX, 7)
    filet(x + 2.7, y + 6.12, 1.41, x + 4.1, y + 6.2, 1.465, INKBLUE); filet(x + 2.95, y + 6.19, 1.43, x + 3.5, y + 6.22, 1.447, SCREEN); filet(x + 1.2, y + 6.13, .74, x + 2.9, y + 6.2, .95, SUN); cyl(x + 2.05, .94, y + 6.15, y + 6.27, .02, CORAL, "Y", verts=10, bevel=0, name="petit"); [filet(x + 1.45, y + 6.19, .88 - .04 * k, x + 2.6, y + 6.22, .888 - .04 * k, WOODD) for k in range(3)]
def vending(x, y):
    """Le distributeur : une vitrine éclairée et ses rayons, le clavier, la trappe."""
    box(x + .3, y + .3, 0, x + 9.2, y + 5.7, .08, DARK, .008); box(x, y, .06, x + 9.5, y + 6, 1.72, CORAL, .04); box(x + .6, y + 5.9, .46, x + 6.8, y + 6.15, 1.62, DARK, .015); filet(x + .8, y + 5.95, .5, x + 6.6, y + 6.18, 1.59, m("#FFF6DC", .4, 0, .9))
    for r_ in range(4):
        z = .57 + .25 * r_; filet(x + .85, y + 6.15, z - .02, x + 6.55, y + 6.45, z, WHITE); filet(x + .85, y + 6.4, z - .03, x + 6.55, y + 6.47, z, SUN)
        for i in range(5):
            c = pick([SUN, SKY, MINT, CORAL, LILAC, TEAL], r_, i); a = x + 1.12 + 1.1 * i
            if r_ < 2: cyl(a + .4, y + 6.32, z, z + .15, .036, c, verts=10, bevel=.004, name="petit"); cyl(a + .4, y + 6.32, z + .148, z + .156, .026, STEEL, verts=8, bevel=0, name="petit")
            else: box(a, y + 6.18, z, a + .8, y + 6.44, z + .16, c, .008, name="petit"); filet(a + .12, y + 6.43, z + .06, a + .68, y + 6.46, z + .1, PAPER)
    box(x + 7.1, y + 5.9, .98, x + 8.9, y + 6.15, 1.42, DARK, .012); filet(x + 7.4, y + 6.12, 1.31, x + 8.6, y + 6.2, 1.38, SCREEN)
    for a in range(3):
        for b in range(3): filet(x + 7.42 + .43 * a, y + 6.12, 1.05 + .08 * b, x + 7.72 + .43 * a, y + 6.2, 1.1 + .08 * b, PALE)
    box(x + 7.6, y + 5.9, .8, x + 8.4, y + 6.15, .88, INOX, .008); filet(x + 7.8, y + 6.12, .835, x + 8.2, y + 6.18, .845, DARK); box(x + .8, y + 5.9, .14, x + 6.6, y + 6.2, .38, DARK, .015); box(x + 1.1, y + 6.1, .17, x + 6.3, y + 6.3, .33, GREY, .01); filet(x + 7.1, y + 5.95, 1.5, x + 8.9, y + 6.08, 1.6, WHITE)
def fountain(x, y):
    """La fontaine à eau : la bonbonne, deux robinets, le bac, les gobelets."""
    BO = m("#8FD6F3", .15); box(x + .2, y + .2, 0, x + 3.8, y + 3.6, .06, DARK, .008); box(x, y, .05, x + 4, y + 4, .95, WHITE, .035); cyl(x + 2, y + 2, .95, 1.0, .08, SHADE, verts=20); cyl(x + 2, y + 2, .99, 1.38, .15, BO, bevel=.035); [anneau(x + 2, y + 2, z, .15, .009, m("#6CC0E2", .2), u=24, v=5) for z in (1.11, 1.25)]
    box(x + .7, y + 3.9, .56, x + 3.3, y + 4.05, .84, SHADE, .012)
    for s, c in ((1.4, SKY), (2.6, CORAL)): box(x + s - .22, y + 3.95, .74, x + s + .22, y + 4.5, .79, c, .01); cyl(x + s, y + 4.35, .69, .745, .012, GREY, verts=8, bevel=0, name="petit")
    box(x + .8, y + 3.9, .55, x + 3.2, y + 4.75, .59, GREY, .01); cyl(x + 4.25, y + 2.6, .55, .86, .034, WATER, verts=12, bevel=.004); cyl(x + 4.25, y + 2.6, .85, .88, .038, WHITE, verts=12, bevel=0)
def cube(x, y, z, c, s=.8):
    """Un cube d'enfant, une pastille claire sur les faces que l'on voit."""
    box(x - s, y - s, z, x + s, y + s, z + s * .2, c, .018); cyl(x, y, z + s * .2, z + s * .2 + .004, s * .045, PAPER, verts=12, bevel=0, name="filet"); cyl(x, z + s * .1, y + s, y + s + .04, s * .045, PAPER, "Y", verts=12, bevel=0, name="filet"); cyl(z + s * .1, y, x + s, x + s + .04, s * .045, PAPER, "X", verts=12, bevel=0, name="filet")
def kids(x, y):
    """Le coin des enfants : un tapis rond, une petite table et ses crayons, des cubes, un train."""
    for r_, z, c in ((.95, .012, "#F79C8E"), (.9, .02, "#FFB3A7"), (.66, .024, "#FFE08A"), (.36, .028, "#9FE0C4")): cyl(x, y, 0, z, r_, m(c), verts=48, bevel=0, name="filet" if z > .012 else "c")
    for k in range(3): a = k * 2.094 + .6; tube([(x + 3 + math.cos(a) * 1.4, y + 3.5 + math.sin(a) * 1.4, .35), (x + 3 + math.cos(a) * 2.2, y + 3.5 + math.sin(a) * 2.2, .03)], .02, WOODD, 7)
    cyl(x + 3, y + 3.5, .34, .4, .3, SUN, bevel=.015); filet(x + 1.7, y + 2.6, .4, x + 3.4, y + 4.0, .404, PAPER); cyl(x + 2.6, y + 3.3, .404, .406, .035, CORAL, verts=14, bevel=0, name="filet"); tube([(x + 3.6, y + 2.6, .41), (x + 4.4, y + 3.0, .41)], .01, SKY, 6, "crayon"); tube([(x + 3.8, y + 3.6, .41), (x + 4.4, y + 4.3, .41)], .01, TEAL, 6, "crayon"); cyl(x + 2.6, y + 4.9, .4, .47, .03, TEAL, verts=12)
    cube(x - 6, y + 3, .025, CORAL); cube(x - 4.2, y + 4.6, .025, SKY); cube(x - 5.1, y + 3.8, .187, SUN); cube(x + 5, y - 5, .025, TEAL)
    for k, c in enumerate((CORAL, SUN, SKY)):
        a = x - 3.4 + 2.0 * k; b = y - 5.4; box(a, b - .55, .055, a + 1.6, b + .55, .13, c, .012); [cyl(a + .4 + .8 * j, .055, b + s - .08, b + s + .08, .03, DARK, "Y", verts=10, bevel=0) for s in (-.6, .6) for j in (0, 1)]
    box(x + .6, y - 5.8, .12, x + 1.5, y - 5.0, .22, SKY, .012); cyl(x - 2.9, y - 5.4, .12, .19, .025, DARK, verts=10)
def sink(x, y):
    """Un lavabo sur colonne, son mitigeur, le savon."""
    box(x + 1.6, y - .6, 0, x + 3.4, y + .8, .72, PALE, .04); box(x, y - 1.4, .7, x + 5, y + 1.8, .86, WHITE, .045); filet(x + .7, y - 1.0, .86, x + 4.3, y + .9, .8615, m("#B9D3E0", .5)); filet(x + .95, y - .6, .8615, x + 4.3, y + .9, .863, m("#D5E8F1", .5)); cyl(x + 2.5, y + .2, .863, .866, .022, GREY, verts=12, bevel=0, name="filet")
    tube([(x + 2.5, y + 1.4, .86), (x + 2.5, y + 1.4, 1.0)] + arc((x + 2.5, y + 1.4, 1.01), (x + 2.5, y + 1.3, 1.07), (x + 2.5, y + .6, 1.05), 4), .017, STEEL, 8); flacon(x + 4.4, y + 1.35, .86, .03, .16, TEAL)
def wccabin(x, y):
    """Les toilettes : la cabine, sa porte et son loquet."""
    C1, C2 = m("#6CC3DC"), m("#8AD3E8"); box(x, y, 0, x + 11, y + 14, .1, m("#4FA6BF"), .01); box(x, y, .08, x + 11, y + 14, 1.75, C1, .035); box(x - .2, y - .2, 1.72, x + 11.2, y + 14.2, 1.79, WHITE, .018); box(x + 10.95, y + 2, .1, x + 11.2, y + 12, 1.62, C2, .015); cyl(1.0, y + 10.9, x + 11.18, x + 11.4, .035, WHITE, "X", verts=14, bevel=.006); filet(x + 11.18, y + 10.3, .84, x + 11.27, y + 11.5, .89, LED); text("WC", x + 11.3, y + 7, 1.25, .42, WHITE, "E"); text("WC", x + 5.5, y + 14.1, 1.25, .42, WHITE)
    for k in range(5): filet(x + 3.6 + .8 * k, y + 13.98, .2, x + 4.0 + .8 * k, y + 14.06, .32, m("#4FA6BF"))
def rack(x, y):
    """Le meuble de rééducation : tapis roulés, haltères, élastiques."""
    box(x, y, 0, x + 6, y + .3, .8, WOODD, .012); [box(x + a, y, 0, x + a + .3, y + 3, .8, WOODD, .012) for a in (0, 5.7)]; [box(x + .1, y + .1, z, x + 5.9, y + 2.95, z + .035, WOOD, .008) for z in (.05, .4, .765)]
    for i, c in enumerate((SKY, CORAL, MINT)): cyl(x + 1.25 + 1.75 * i, .165, y + .5, y + 3.1, .078, c, "Y", verts=16, bevel=.006); anneau(x + 1.25 + 1.75 * i, y + 3.11, .165, .038, .008, WHITE, "Y", 14, 5, "filet")
    for i, c in enumerate((SUN, TEAL)):
        a = x + 1.7 + 2.5 * i; cyl(.492, y + 2, a - .5, a + .5, .016, STEEL, "X", verts=8, bevel=0); [cyl(.492, y + 2, a + s - .22, a + s + .22, .055, c, "X", verts=12, bevel=.008) for s in (-.65, .65)]
    [anneau(x + 1.6 + 1.5 * i, y + 1.6, .814, .06, .014, c, u=16, v=6) for i, c in enumerate((CORAL, LILAC, SKY))]
def callboard(x, y):
    """L'écran d'appel de la salle d'attente : des numéros et leur guichet."""
    cyl(x, y, 0, .03, .17, DARK, verts=24, bevel=.008); cyl(x, y, .02, 1.45, .032, STEEL, verts=14); box(x - .8, y - .5, 1.38, x + .8, y - .2, 1.62, GREY, .015); box(x - 4.6, y - .4, 1.2, x + 4.6, y + .5, 1.8, DARK, .03); filet(x - 4.2, y + .46, 1.25, x + 4.2, y + .56, 1.755, INKBLUE); filet(x - 4.2, y + .55, 1.655, x + 4.2, y + .59, 1.755, TEAL); filet(x - 3.8, y + .58, 1.69, x - 1.2, y + .62, 1.72, WHITE)
    for k in range(3): z = 1.575 - .12 * k; filet(x - 3.7, y + .55, z, x - 1.6, y + .6, z + .05, WHITE if k else SUN); filet(x + .6, y + .55, z, x + 1.4, y + .6, z + .05, SCREEN); filet(x + 2, y + .55, z + .015, x + 3.6, y + .6, z + .035, GREY)
# Le mobilier des autres services.
def mri(x, y):
    """L'IRM : un gros tunnel, plus long que le scanner."""
    cy = machine(x - 1, y, 11.5, 4, (.98, .92), .4, PEARL, m("#A9C4DA")); anneau(x + 10.5, cy, .98, .54, .03, SKY, "X", 44, 8); filet(x + 2, cy + 9.05, .5, x + 8, cy + 9.28, .56, SKY)
    for s in (-1, 1): box(x + 10.4, cy + s * 7.4 - .8, .9, x + 10.72, cy + s * 7.4 + .8, 1.16, WHITE, .02); [cyl(1.09 - .07 * k, cy + s * 7.4, x + 10.68, x + 10.82, .022, [TEAL, SUN, CORAL][k], "X", verts=12, bevel=0, name="filet") for k in range(3)]
    box(x + 10.4, cy - 1.8, 1.64, x + 10.72, cy + 1.8, 1.74, DARK, .012); filet(x + 10.68, cy - 1.55, 1.655, x + 10.76, cy + 1.55, 1.725, SCREEN); table_im(x, cy, SKY, TEAL)
def optable(x, y):
    """La table d'opération : pied télescopique, plateau à rails, matelas en trois parties, appui-tête ; plan de couchage à 86 cm."""
    G1, G2 = m("#2B8F8A"), m("#57B8AE")
    box(x - 2.4, y - 3, .01, x + 2.4, y + 4, .1, STEEL, .025); box(x - 1.9, y - 2.4, .09, x + 1.9, y + 3.2, .16, SHADE, .02); box(x - 1.4, y - 1.4, .15, x + 1.4, y + 2.2, .46, WHITE, .03); box(x - 1.1, y - 1.1, .44, x + 1.1, y + 1.9, .69, INOX, .02); box(x - 2.2, y - 3.6, .64, x + 2.2, y + 4.4, .69, GREY, .012); box(x - 2.55, y - 9.5, .68, x + 2.55, y + 9.5, .745, STEEL, .012)
    for s in (-2.75, 2.75): [box(x + s - .1, a, .7, x + s + .1, b, .735, INOX, .006) for a, b in ((y - 5.6, y + 1.6), (y + 2.6, y + 8.6))]
    for a, b in ((-5.9, 1.4), (1.5, 9.4)): box(x - 2.6, y + a, .74, x + 2.6, y + b, .85, G1, .035)
    box(x - 2.2, y - 9.4, .74, x + 2.2, y - 6.0, .85, G1, .035); box(x - 1.8, y - 9.1, .84, x + 1.8, y - 6.4, .92, G2, .035); [box(x - 2.66, y + k, .745, x + 2.66, y + k + .9, .854, G2, .03) for k in (-1.6, 5.6)]
    box(x + 2.8, y + 3.4, .5, x + 3.05, y + 4.2, .72, DARK, .01); [cyl(.67 - .05 * k, y + 3.8, x + 3.02, x + 3.1, .015, [LED, SUN, SKY][k], "X", verts=8, bevel=0, name="filet") for k in range(3)]
def oplight(x, y):
    """Le scialytique, sur son bras : une coupole, ses ampoules, sa poignée stérile."""
    X, Y = x + 6.2, y + 10.5
    cyl(x, y, 0, .05, .24, DARK, bevel=.012); cyl(x, y, .05, 2.03, .03, STEEL, verts=14); cyl(x, y, 1.96, 2.09, .042, GREY, verts=14, bevel=.008); tube([(x, y, 2.05), (X, y, 2.05)], .026, STEEL, 9); cyl(X, y, 1.99, 2.1, .042, GREY, verts=14, bevel=.008); tube([(X, y, 2.06)] + arc((X, y + 9.6, 2.06), (X, y + 10.5, 2.06), (X, Y, 2.0), 4), .024, STEEL, 9)
    cyl(X, Y, 1.9, 2.03, .12, GREY, verts=20, bevel=.02); cyl(X, Y, 1.89, 1.97, .36, WHITE, verts=36, bevel=.03); anneau(X, Y, 1.9, .335, .022, SHADE, u=36, v=6); cyl(X, Y, 1.872, 1.892, .3, PALE, verts=30, bevel=0, name="filet")
    for k in range(7): a = k * 2 * math.pi / 6; q = 0 if k == 6 else 2.0; cyl(X + math.cos(a) * q, Y + math.sin(a) * q, 1.862, 1.874, .07, m("#FFF3B0", .4, 0, 1.2), verts=16, bevel=0, name="filet")
    for a in (.4, 2.5, 4.6): tube([(X + math.cos(a) * 3.3, Y + math.sin(a) * 3.3, 1.94), (X + math.cos(a) * 4.0, Y + math.sin(a) * 4.0, 1.94)], .016, DARK, 7)
def anest(x, y):
    """Le poste d'anesthésie : tiroirs, plan, écran, évaporateurs, soufflet, tuyau."""
    box(x - 2.8, y - 1.8, .13, x + 2.8, y + 1.7, .93, PEARL, .03); roulettes(x - 2.8, y - 1.8, 5.6, 3.5, .05, .15); [tiroir(x - 2.5, x + 2.5, y + 1.7, z, z + .19, MINT) for z in (.18, .39, .6)]; box(x - 2.95, y - 1.9, .92, x + 2.95, y + 2.0, .96, SHADE, .012)
    box(x - 2.4, y - 1.4, .95, x + 1.2, y + .5, 1.14, WHITE, .025); [cyl(x - 1.7 + 1.0 * k, 1.05, y + .45, y + .7, .034, c, "Y", verts=14, bevel=.006) for k, c in enumerate((SUN, LILAC))]; box(x - .9, y - .6, 1.12, x - .3, y - .1, 1.24, GREY, .01)
    box(x - 2.4, y - .9, 1.2, x + 1.0, y + .1, 1.55, WHITE, .025); box(x - 2.2, y + .04, 1.22, x + .8, y + .2, 1.53, DARK, .008); filet(x - 2.05, y + .15, 1.24, x + .65, y + .26, 1.51, SCREEN); [filet(x - 1.8, y + .25, 1.45 - .07 * k, x + .4 - .5 * (k % 2), y + .29, 1.462 - .07 * k, [TEAL, SUN, CORAL][k]) for k in range(3)]
    cyl(x + 1.95, y + .8, .96, 1.18, .062, m("#CDEBF7", .2), verts=16, bevel=.01); [anneau(x + 1.95, y + .8, z, .062, .008, GREY, u=16, v=5) for z in (1.02, 1.07, 1.12)]; cyl(x + 1.95, y + .8, 1.17, 1.2, .066, GREY, verts=16, bevel=.006)
    tube([(x + 1.95, y + 1.4, 1.0), (x + 2.4, y + 2.3, .98), (x + 3.2, y + 2.2, .8), (x + 3.3, y + 1.2, .68), (x + 2.95, y + .4, .76)], .015, SKY, 7); box(x + 2.75, y + .1, .72, x + 3.05, y + .7, .8, GREY, .006)
def ventil(x, y):
    """Le respirateur : l'écran, l'humidificateur, ses deux tuyaux."""
    box(x - 1.8, y - 1.6, .15, x + 1.8, y + 1.5, .8, PEARL, .035); roulettes(x - 1.8, y - 1.6, 3.6, 3.1, .045, .17, .55); filet(x - 1.4, y + 1.46, .7, x + 1.4, y + 1.55, .73, SKY); [filet(x - 1.2, y + 1.46, .22 + .035 * k, x - .1, y + 1.54, .235 + .035 * k, LINE) for k in range(5)]
    cyl(x, y - .1, .78, .9, .04, GREY, verts=12); box(x - 1.95, y - .9, .86, x + 1.95, y + .7, 1.32, WHITE, .035); box(x - 1.75, y + .63, .9, x + 1.75, y + .8, 1.29, DARK, .008); filet(x - 1.6, y + .75, .965, x + 1.6, y + .86, 1.27, SCREEN)
    for k, c in enumerate((TEAL, SUN, CORAL)): tube([(x - 1.4, y + .87, 1.2 - .085 * k), (x - .8, y + .87, 1.2 - .085 * k), (x - .6, y + .87, 1.235 - .085 * k), (x + .1, y + .87, 1.23 - .085 * k), (x + .3, y + .87, 1.195 - .085 * k), (x + 1.3, y + .87, 1.195 - .085 * k)], .006, c, 4, "filet")
    for k in range(4): filet(x - 1.3 + .5 * k, y + .75, .92, x - 1.0 + .5 * k, y + .84, .945, INOX if k else LED)
    cyl(x + .9, y + 1.85, .5, .53, .055, GREY, verts=14, bevel=.004); cyl(x + .9, y + 1.85, .53, .66, .045, WATER, verts=14); cyl(x + .9, y + 1.85, .655, .69, .048, SKY, verts=14, bevel=.006)
    tube([(x + .7, y + 1.8, .68), (x + .2, y + 2.4, .8), (x - .8, y + 2.2, .72), (x - 1.0, y + 1.4, .66)], .016, m("#BFE3F2"), 7); tube([(x + 1.1, y + 1.8, .68), (x + 1.8, y + 2.3, .78), (x + 2.2, y + 1.4, .7), (x + 1.7, y + .6, .68)], .016, SKY, 7)
def night(x, y):
    """La table de nuit : un tiroir, une porte, un verre d'eau, des fleurs ou un livre."""
    box(x + .2, y + .2, 0, x + 4.2, y + 4.1, .06, DARK, .008); box(x, y, .05, x + 4.4, y + 4.3, .555, WOOD, .02); box(x - .15, y - .15, .545, x + 4.55, y + 4.55, .58, WOODD, .012); tiroir(x + .25, x + 4.15, y + 4.35, .375, .52, WHITE); box(x + .25, y + 4.2, .09, x + 4.15, y + 4.4, .355, WHITE, .008); box(x + 3.4, y + 4.38, .2, x + 3.65, y + 4.58, .28, INOX, .006)
    cyl(x + 3.4, y + 3.3, .58, .69, .028, m("#D5F0FA", .2), verts=12, bevel=.004); cyl(x + 3.4, y + 3.3, .6, .655, .029, m("#9FD9F0", .2), verts=12, bevel=0, name="filet")
    if hsh(x, y) < .6:
        cyl(x + 1.5, y + 1.6, .58, .7, .042, SKY, verts=14, bevel=.012); cyl(x + 1.5, y + 1.6, .69, .74, .03, SKY, verts=12, bevel=.006)
        for i in range(5):
            a = i * 1.26; fx, fy, z = x + 1.5 + math.cos(a) * .75, y + 1.6 + math.sin(a) * .75, .86 + .045 * (i % 2); c = pick([CORAL, SUN, LILAC, WHITE], x, i); tube([(x + 1.5, y + 1.6, .72), (fx, fy, z)], .007, TEAL2, 5, "tige"); ball(fx, fy, z, .042, c, 1, 1, .7, name="petit"); ball(fx + .12, fy + .12, z + .022, .016, SUN if c is not SUN else CORAL, name="filet")
        for a in (.6, 2.7, 4.8): ball(x + 1.5 + math.cos(a) * .55, y + 1.6 + math.sin(a) * .55, .78, .03, TEAL, 1.5, 1.0, .5, name="petit")
    else: box(x + .7, y + 1.2, .58, x + 2.3, y + 3.4, .61, CORAL, .005); filet(x + .8, y + 3.36, .586, x + 2.25, y + 3.42, .604, PAPER); box(x + .8, y + 1.3, .61, x + 2.4, y + 3.3, .635, SKY, .005); filet(x + 1.1, y + 1.7, .635, x + 2.1, y + 2.2, .6375, PAPER)
def armchair(x, y):
    """Un fauteuil : coussin d'assise, dossier capitonné, accoudoirs, pieds de bois."""
    c, c2, c3 = m("#C98F5A"), m("#B57A46"), m("#9C6637"); box(x - 3, y - 2.6, .1, x + 3, y + 2.8, .33, c2, .04); box(x - 2.65, y - 2.3, .31, x + 2.65, y + 3.05, .45, c, .055); box(x - 3, y - 4, .1, x + 3, y - 2.3, .98, c2, .07); box(x - 2.5, y - 2.6, .45, x + 2.5, y - 1.95, .92, c, .05)
    for s in (-1.2, 0, 1.2): ball(x + s, y - 1.95, .76, .02, c3, 1, .5, 1, name="petit")
    for s in (-3.8, 2.6): box(x + s, y - 3.6, .1, x + s + 1.2, y + 2.8, .62, c2, .055); [cyl(x + s + .6, y + q, 0, .11, .03, WOODD, verts=10, bevel=0) for q in (-3, 2.2)]
def recliner(x, y):
    """Le fauteuil de soin, à demi couché ; assise à 54 cm : dossier et têtière, accoudoirs, repose-jambes articulé, roulettes."""
    c, c2 = m("#5FA8D8"), m("#4A8FC0"); box(x - 2.3, y - 3.4, .14, x + 2.3, y + 2.8, .24, GREY, .015); box(x - 2.8, y - 3, .22, x + 2.8, y + 3.1, .52, c, .06)
    prof([(y - 2.6, .4), (y - 2.75, .54), (y - 3.6, 1.08), (y - 4.1, 1.13), (y - 5.0, 1.12), (y - 5.5, 1.05), (y - 5.0, .7), (y - 4.4, .36)], x - 2.8, x + 2.8, c2, .05, seg=3)
    prof([(y - 2.62, .56), (y - 3.35, 1.02), (y - 3.75, 1.02), (y - 3.1, .56)], x - 2.2, x + 2.2, c, .03); box(x - 1.8, y - 4.9, 1.05, x + 1.8, y - 3.05, 1.2, WHITE, .045)
    prof([(y + 3.0, .5), (y + 3.15, .3), (y + 7.0, .2), (y + 7.6, .24), (y + 7.65, .38), (y + 7.2, .44), (y + 3.3, .53)], x - 2.5, x + 2.5, c, .045, seg=3); tube([(x, y + 2, .22), (x, y + 5.2, .3)], .025, GREY, 8)
    for s in (-3.4, 3.4): box(x + s - .5, y - 3.2, .6, x + s + .5, y + 2.6, .7, WHITE, .035); [box(x + s - .2, y + q - .5, .24, x + s + .2, y + q + .5, .62, SHADE, .012) for q in (-1.9, 1.5)]; box(x + s - .25, y - 2.4, .26, x + s + .25, y + 2.0, .32, GREY, .01)
    roulettes(x - 2.8, y - 4, 5.6, 7, .05, .16)
def dialyzer(x, y):
    """Le générateur de dialyse : l'écran, les pompes, le rein artificiel sur son bras, les lignes de sang, une poche."""
    BL = m("#C2323A"); box(x - 1.9, y - 2, .14, x + 1.9, y + 1.9, 1.3, PEARL, .035); roulettes(x - 1.9, y - 2, 3.8, 3.9, .045, .16, .55); box(x - 1.65, y + 1.83, .94, x + 1.65, y + 2.0, 1.25, DARK, .01); filet(x - 1.5, y + 1.95, .96, x + 1.5, y + 2.06, 1.23, SCREEN); [filet(x - 1.3, y + 2.05, 1.17 - .06 * k, x + .9 - .7 * (k % 2), y + 2.09, 1.185 - .06 * k, [CORAL, TEAL, WHITE][k]) for k in range(3)]
    box(x - 1.65, y + 1.8, .48, x + 1.65, y + 1.98, .9, SHADE, .012)
    for s, z in ((-.8, .8), (.8, .8), (-.8, .6)): cyl(x + s, z, y + 1.95, y + 2.2, .06, WHITE, "Y", verts=16, bevel=.008); box(x + s - .42, y + 2.18, z - .014, x + s + .42, y + 2.32, z + .014, DARK, .004)
    tube([(x + 1.85, y + .6, .7), (x + 2.6, y + 1.3, .72)], .014, STEEL, 7); cyl(x + 2.6, y + 1.3, .5, .92, .042, m("#F6DDDD", .3), verts=14, bevel=.004); [cyl(x + 2.6, y + 1.3, z, z + .05, .05, c, verts=14, bevel=.006) for z, c in ((.47, SKY), (.9, CORAL))]
    tube([(x + 2.6, y + 1.3, .95), (x + 2.3, y + 1.9, 1.02), (x + 1.2, y + 2.3, .92), (x + .8, y + 2.3, .84)], .011, BL, 6); tube([(x + 2.6, y + 1.3, .47), (x + 2.2, y + 2.0, .38), (x + .2, y + 2.4, .42), (x - .8, y + 2.3, .56)], .011, BL, 6); tube([(x - .8, y + 2.3, .64), (x - .1, y + 2.4, .7), (x - .8, y + 2.3, .76)], .011, BL, 6)
    cyl(x + 1.4, y - 1, 1.28, 1.8, .015, STEEL, verts=8); tube([(x + 1.4, y - 1, 1.79), (x + 1.9, y - .7, 1.79)], .01, STEEL, 6); box(x + 1.45, y - .95, 1.5, x + 2.45, y - .5, 1.74, m("#CFF3FF", .3), .02); filet(x + 1.55, y - .54, 1.52, x + 2.35, y - .46, 1.62, m("#8FD8F2")); filet(x + 1.7, y - .54, 1.64, x + 2.2, y - .45, 1.69, PAPER)
def drippole(x, y):
    """Le pied à perfusion et sa pompe : deux poches, leurs tubulures."""
    pied(x, y, 2.0); cyl(x, y, .15, 1.75, .018, STEEL, verts=10); cyl(x, y, .98, 1.04, .028, GREY, verts=10)
    for s in (-1, 1): tube([(x, y, 1.73), (x + s * 1.1, y, 1.75), (x + s * 1.4, y, 1.72), (x + s * 1.35, y, 1.67)], .01, STEEL, 6)
    box(x - 1.1, y - .35, .83, x + 1.1, y + .7, 1.17, PEARL, .025); box(x - .95, y + .64, 1.0, x + .95, y + .76, 1.14, DARK, .006); filet(x - .8, y + .72, 1.015, x + .8, y + .8, 1.125, SCREEN)
    for a in range(3): [filet(x - .75 + .55 * a, y + .66, .865 + .05 * b, x - .4 + .55 * a, y + .74, .895 + .05 * b, [LED, LINE, LINE][a] if b else LINE) for b in range(2)]
    for s, c, c2 in ((-1.3, "#F6C6F0", "#E58FD8"), (1.3, "#CFF3FF", "#8FD8F2")): box(x + s - .6, y - .2, 1.42, x + s + .6, y + .25, 1.68, m(c, .3), .022); filet(x + s - .5, y + .2, 1.44, x + s + .5, y + .28, 1.55, m(c2)); filet(x + s - .3, y + .2, 1.58, x + s + .3, y + .3, 1.64, PAPER); cyl(x + s, y, 1.33, 1.43, .014, WATER, verts=8, bevel=0, name="petit"); tube([(x + s, y, 1.34), (x + s, y + .1, 1.28), (x + s * .5, y + .5, 1.2), (x + s * .4, y + .5, 1.16)], .007, m(c2), 5, "filet")
def crib(x, y):
    """Le berceau transparent, sur son meuble à roulettes : matelas, drap, tiroir, carte du prénom."""
    PK = m("#FFC4D8"); box(x - 2.3, y - 3.3, .14, x + 2.3, y + 3.3, .44, WHITE, .025); roulettes(x - 2.3, y - 3.3, 4.6, 6.6, .045, .16, .6); tiroir(x - 2, x + 2, y + 3.35, .19, .4, PK); [tube([(x + s * 2.0, y + q, .42), (x + s * 2.0, y + q, .54)], .016, STEEL, 7) for s in (-1, 1) for q in (-3, 3)]
    box(x - 2.5, y - 3.7, .52, x + 2.5, y + 3.7, .555, WHITE, .01); box(x - 2.2, y - 3.4, .54, x + 2.2, y + 3.4, .62, PK, .03); box(x - 2.22, y - .4, .56, x + 2.22, y + 3.42, .635, WHITE, .025); [filet(x - 2.0, y + .5 + k, .634, x + 2.0, y + .62 + k, .6365, PK) for k in (0, 1, 2)]
    for a in ((x - 2.5, y - 3.7, x - 2.3, y + 3.7), (x + 2.3, y - 3.7, x + 2.5, y + 3.7), (x - 2.5, y - 3.7, x + 2.5, y - 3.5), (x - 2.5, y + 3.5, x + 2.5, y + 3.7)): box(a[0], a[1], .55, a[2], a[3], .82, GLASS, .008, glass=True); box(a[0] - .04, a[1] - .04, .812, a[2] + .04, a[3] + .04, .832, m("#DDF4FB", .3), .006)
    box(x - 1.1, y + 3.68, .66, x + 1.1, y + 3.82, .78, pick([SKY, SUN, MINT], x), .006); filet(x - .85, y + 3.78, .7, x + .85, y + 3.86, .74, PAPER)
def nounours(x, y, z, s=1.0):
    """Un ours en peluche, assis, qui nous regarde."""
    B1, B2 = m("#B9834E"), m("#EBCFA3"); b = lambda a, c, h, r_, mt, *q, name="petit": ball(x + a * s, y + c * s, z + h * s, r_ * s, mt, *q, name=name)
    b(0, 0, .13, .12, B1, 1, .9, 1.05, name="s"); b(0, .72, .12, .075, B2, 1, .7, 1.1, name="filet"); b(0, .1, .31, .1, B1, name="s"); b(0, .98, .29, .042, B2, 1.1, .8, .8, name="filet"); b(0, 1.28, .3, .014, DARK, 1.2, .8, .8, name="filet")
    for k in (-1, 1): b(.75 * k, .1, .395, .037, B1); b(.76 * k, .32, .395, .02, B2, name="filet"); b(.38 * k, .98, .335, .013, DARK, name="filet"); b(1.15 * k, .45, .17, .045, B1, .8, 1, 1.5); b(.75 * k, 1.15, .055, .055, B1, .9, 1.3, .9); b(.75 * k, 1.8, .06, .033, B2, 1, .4, 1, name="filet")
def toys(x, y):
    """Le meuble à jouets : trois bacs, un ours, des cubes, un anneau à empiler."""
    box(x, y, 0, x + 12, y + 3.6, .52, WHITE, .02); box(x - .15, y - .15, .5, x + 12.15, y + 3.8, .54, WOOD, .012)
    for i in range(3): a, b = x + .4 + 3.9 * i, x + 3.7 + 3.9 * i; box(a, y + 3.4, .06, b, y + 3.85, .46, [CORAL, SKY, SUN][i], .018); filet(a + 1.0, y + 3.82, .33, b - 1.0, y + 3.89, .37, DARK); filet(a + .9, y + 3.82, .14, b - .9, y + 3.89, .24, PAPER)
    nounours(x + 2, y + 1.3, .54); cube(x + 5.9, y + 1.9, .54, TEAL, .85); cube(x + 5.9, y + 1.9, .712, CORAL, .62); cyl(x + 9.5, y + 1.8, .54, .56, .13, WOODD, verts=20, bevel=.006)
    for k, c in enumerate((LILAC, SKY, SUN, CORAL)): anneau(x + 9.5, y + 1.8, .59 + .052 * k, .085 - .015 * k, .03, c, u=20, v=8)
    ball(x + 9.5, y + 1.8, .79, .028, WOODD, name="petit")
def bars(x, y):
    """Les barres parallèles : le tapis antidérapant, des montants réglables, les mains courantes."""
    box(x - 4.4, y - 1, 0, x + 4.4, y + 24, .016, m("#B7CEDB"), .004); filet(x - 4.0, y - .6, .016, x + 4.0, y + 23.6, .02, m("#D3E4EE")); [filet(x - 2, y + 2 + 5 * k, .02, x + 2, y + 2.25 + 5 * k, .022, m("#8FB9CF")) for k in range(5)]
    for s in (-3.4, 3.4):
        for yy in (0, 11, 22): cyl(x + s, y + yy, .02, .05, .075, GREY, verts=16, bevel=.008); cyl(x + s, y + yy, .04, .5, .032, STEEL, verts=12); cyl(x + s, y + yy, .45, .82, .021, INOX, verts=10); cyl(x + s, y + yy, .47, .52, .04, DARK, verts=12, bevel=.006)
        tube([(x + s, y - .8, .838), (x + s, y - .5, .838), (x + s, y + 22.5, .838), (x + s, y + 22.8, .838)], [.02, .029, .029, .02], WOODD, 10)
def mat(x, y):
    """La table de rééducation : le socle, le matelas en deux parties, un coussin et une serviette."""
    box(x + .5, y + .5, 0, x + 8.5, y + 17.5, .08, DARK, .01); box(x, y, .07, x + 9, y + 18, .38, WHITE, .025); [filet(x + 8.96, y + k, .1, x + 9.04, y + k + .08, .35, LINE) for k in (6, 12)]; [filet(x + 3 * k, y + 17.96, .1, x + 3 * k + .08, y + 18.04, .35, LINE) for k in (1, 2)]
    box(x - .2, y - .2, .36, x + 9.2, y + 9, .47, TEAL, .035); box(x - .2, y + 9, .36, x + 9.2, y + 18.2, .47, TEAL, .035); box(x + 1.4, y + .6, .45, x + 7.6, y + 4, .56, WHITE, .045); box(x + 5.9, y + 13.6, .47, x + 8.6, y + 16.8, .505, SKY, .012); filet(x + 6.1, y + 16.0, .505, x + 8.4, y + 16.3, .507, WHITE)
def ballBig(x, y):
    """Deux ballons de rééducation, cannelés."""
    for a, b, r_, c, c2 in ((x, y, .33, "#F28FB1", "#DB7097"), (x - 5.4, y + 1.6, .2, "#FFCB47", "#DDA62B")):
        ball(a, b, r_, r_, m(c, .35)); [anneau(a, b, r_ + r_ * h, r_ * math.sqrt(1 - h * h), .006, m(c2, .5), u=36, v=5, name="filet") for h in (-.35, 0, .35, .66)]
def bayslot(x, y):
    """Une place de brancard, peinte au sol, et ses prises au mur."""
    for sx in (x - 5.2, x + 5.2): box(sx - .25, y - 11, .121, sx + .25, y + 9, .13, SUN, 0, name="aire")
    if not KIT: box(x - 3.4, 98.6, .85, x + 3.4, 99.4, 1.05, TEAL, .02); [cyl(x + s, .95, 99.35, 99.6, .04, WHITE, "Y", verts=12, bevel=.004) for s in (-2, 0, 2)]
def scale(x, y):
    """La balance et sa toise."""
    box(x, y, .01, x + 4, y + 3.4, .06, SKY, .012); box(x + .4, y + .4, .055, x + 3.6, y + 2.4, .068, GREY, .004); [filet(x + .7, y + .7 + .4 * k, .068, x + 3.3, y + .82 + .4 * k, .0705, INOX) for k in range(4)]
    cyl(x + 2, y + 3, .05, 1.0, .022, STEEL, verts=12); box(x + 1, y + 2.7, .98, x + 3, y + 3.3, 1.13, WHITE, .02); filet(x + 1.25, y + 3.27, 1.03, x + 2.75, y + 3.34, 1.1, INKBLUE); filet(x + 1.6, y + 3.33, 1.05, x + 2.4, y + 3.36, 1.08, SCREEN); box(x + 1.85, y + 2.75, 1.12, x + 2.15, y + 2.95, 1.75, PALE, .006); [filet(x + 1.88, y + 2.93, 1.2 + .09 * k, x + (2.12 if k % 2 else 2.02), y + 2.98, 1.21 + .09 * k, DARK) for k in range(6)]; box(x + 1.4, y + 1.2, 1.6, x + 2.6, y + 2.85, 1.625, SKY, .006)
def micro(x, y):
    """Un microscope : le statif, la platine, l'objectif, le binoculaire."""
    box(x - .9, y - 1.1, .75, x + .9, y + 1.1, .785, DARK, .012); prof([(y - .9, .78), (y - .35, .78), (y - .55, .95), (y - .2, 1.1), (y - .6, 1.12), (y - .95, .97)], x - .3, x + .3, WHITE, .015); box(x - .75, y - .3, .87, x + .75, y + .9, .89, GREY, .006); filet(x - .3, y + .1, .89, x + .3, y + .5, .894, WATER); cyl(x, y + .3, .915, 1.01, .018, INOX, verts=10, bevel=0); box(x - .42, y - .7, 1.0, x + .42, y + .65, 1.1, WHITE, .02)
    for s in (-.2, .2): tube([(x + s, y + .4, 1.07), (x + s, y + 1.0, 1.17)], .015, DARK, 8)
    cyl(.86, y - .6, x - .5, x + .5, .03, GREY, "X", verts=12, bevel=.004)
def pharma(x, y, w, d):
    """L'armoire à pharmacie : ses casiers étiquetés, des cartons dessus."""
    box(x + .3, y + .3, 0, x + w - .3, y + d - .3, .08, DARK, .008); box(x, y, .06, x + w, y + d, 1.35, WHITE, .025); n = 8
    for i in range(n):
        for z in (.15, .38, .61, .84, 1.07): a, b = y + (i + .08) * d / n, y + (i + .92) * d / n; box(x + w - .1, a, z, x + w + .12, b, z + .2, pick([MINT, SKY, PALE, SUN, CORAL], i, z), .01); filet(x + w + .11, a + .5, z + .05, x + w + .15, b - .5, z + .1, PAPER); box(x + w + .1, (a + b) / 2 - .5, z + .14, x + w + .28, (a + b) / 2 + .5, z + .16, INOX, .004)
    for i in range(5): h = 1.52 + .05 * (i % 2); c = pick([SUN, SKY, CORAL, CARD], i); box(x + .8, y + 2 + 5 * i, 1.35, x + 3.4, y + 4.6 + 5 * i, h, c, .012); filet(x + 3.36, y + 2.6 + 5 * i, 1.4, x + 3.44, y + 4.0 + 5 * i, 1.46, PAPER)
def cadre(x0, x1, y, z0, z1, mt):
    """Un tableau au mur : le mur s'arrête à mi-hauteur, un pan clair le prolonge jusqu'en haut du cadre."""
    box(x0 - .5, y - .75, .11, x1 + .5, y - .115, z1 + .06, PALE, .015); box(x0 - .6, y - .8, z1 + .05, x1 + .6, y + .06, z1 + .09, NAVY, .01); box(x0, y - .12, z0, x1, y + .14, z1, mt, .012)
def board(x, y):
    """Le tableau des patients, ses étiquettes de couleur, ses lignes, les feutres."""
    for s in (-7.6, 7.6): tube([(x + s, y - .1, .02), (x + s, y - .1, 1.6)], .024, STEEL, 9); box(x + s - .3, y - .9, 0, x + s + .3, y + 1.0, .035, GREY, .01)
    box(x - 9, y - .15, .98, x + 9, y + .25, 1.67, INOX, .015); filet(x - 8.7, y + .22, 1.02, x + 8.7, y + .29, 1.64, PAPER); filet(x - 8.7, y + .28, 1.56, x + 8.7, y + .32, 1.64, TEAL); [filet(x - 8.2 + 2.9 * i, y + .31, 1.585, x - 6.6 + 2.9 * i, y + .34, 1.61, WHITE) for i in range(6)]
    for j in range(1, 4): filet(x - 8.7, y + .28, 1.555 - .165 * j, x + 8.7, y + .31, 1.561 - .165 * j, LINE)
    for i in range(6):
        for j in range(3):
            if hsh(i, j) < .75: a, z = x - 8.2 + 2.9 * i, 1.43 - .165 * j; box(a, y + .27, z, a + 1.9, y + .4, z + .09, pick([SUN, MINT, CORAL, SKY], i, j), .005); filet(a + .3, y + .36, z + .036, a + 1.3, y + .43, z + .054, PAPER)
    box(x - 4, y + .2, .965, x + 4, y + .75, .99, INOX, .006); [cyl(1.003, y + .5, x - 2.6 + 1.6 * k, x - 1.4 + 1.6 * k, .012, c, "X", verts=8, bevel=0, name="petit") for k, c in enumerate((CORAL, SKY, DARK))]
def roundtable(x, y, r):
    """Une table ronde : pied, plateau à chant, un magazine, une tasse, des biscuits."""
    cyl(x, y, 0, .03, r * .055, DARK, bevel=.01); cyl(x, y, .025, .06, .09, DARK, verts=20, bevel=.02); cyl(x, y, .05, .7, .04, STEEL, verts=14); cyl(x, y, .655, .69, .13, GREY, verts=20); cyl(x, y, .685, .75, r * U, WOOD, verts=48, bevel=.016)
    box(x - 2, y - 1, .75, x + .4, y + .8, .764, CORAL, .004); filet(x - 1.8, y - .8, .764, x - .3, y - .1, .7665, PAPER); filet(x - 1.8, y + .1, .764, x + .1, y + .25, .7665, PAPER); cx, cy = x + 2.2, y - 1.5; cyl(cx, cy, .75, .757, .062, WHITE, verts=16, bevel=0); cyl(cx, cy, .755, .84, .036, SKY, verts=16, bevel=.006); cyl(cx, cy, .838, .842, .028, m("#6B4226"), verts=12, bevel=0, name="filet"); anneau(cx + .5, cy, .8, .02, .007, SKY, "Y", 10, 5)
    if r > 4: cyl(x + .9, y + 1.9, .75, .768, .1, WHITE, verts=20, bevel=.006); [cyl(x + .9 + a, y + 1.9 + b, .768, .784, .032, c, verts=10, bevel=.004, name="petit") for a, b, c in ((-.35, .1, CARD), (.35, .25, m("#8A5A33")), (.05, -.4, CARD))]
def sofa(x, y):
    """Un canapé : deux coussins d'assise, deux de dossier, accoudoirs, pieds, un coussin jeté."""
    c, c2 = m("#8DBF6A"), m("#7AAF57"); box(x - 5.5, y - 2.6, .1, x + 4.5, y + 3.0, .32, c2, .04)
    for a, b in ((x - 4.5, x - .55), (x - .45, x + 3.5)): box(a, y - 2.4, .3, b, y + 3.25, .43, c, .05); box(a, y - 3.0, .42, b, y - 1.75, .82, c, .055)
    box(x - 5.5, y - 4.4, .1, x + 4.5, y - 2.5, .85, c2, .07); prof([(y - 1.75, .43), (y - 1.2, .43), (y - 1.6, .74), (y - 2.05, .72)], x + .6, x + 3.0, SUN, .045, seg=3)
    for sx in (x - 6, x + 3.4): box(sx, y - 4, .1, sx + 1.6, y + 3.1, .6, c2, .06); [cyl(sx + .8, y + q, 0, .11, .03, WOODD, verts=10, bevel=0) for q in (-3.4, 2.5)]
def linen(x, y):
    """Le chariot de linge : une armature, un sac de toile, des draps pliés."""
    T1, T2 = m("#A9C7E8"), m("#8FB0D6"); box(x + .2, y + .2, .12, x + 6.8, y + 4.8, .17, INOX, .01); roulettes(x, y, 7, 5, .05, .14, .8); box(x + .35, y + .35, .17, x + 6.65, y + 4.65, .74, T1, .05)
    for px in (x + .2, x + 6.8):
        for py in (y + .2, y + 4.8): tube([(px, py, .14), (px, py, .78)], .015, STEEL, 7)
    box(x, y, .76, x + 7, y + 5, .81, T2, .02); [filet(x + k, y + 4.62, .2, x + k + .1, y + 4.7, .72, T2) for k in (2.4, 4.6)]
    for i, c in enumerate((WHITE, m("#DDEBF7"), WHITE)): ball(x + 1.6 + 1.9 * i, y + 2.5 + .25 * (i % 2), .81, .13, c, 1.1, 1.5, .62)
    box(x + 1.6, y + 1.0, .88, x + 4.9, y + 3.4, .93, SKY, .02); box(x + 1.7, y + 1.1, .925, x + 4.8, y + 3.3, .97, WHITE, .02)
def shield(x, y, w=9):
    """Un paravent plombé : le bas plein, la vitre dans son cadre."""
    box(x, y, 0, x + w, y + .8, .85, WHITE, .015); box(x + .4, y + .75, .1, x + w - .4, y + .86, .75, PALE, .01); box(x + .2, y + .3, .85, x + w - .2, y + .5, 1.5, GLASS, .01, glass=True); box(x, y + .1, 1.48, x + w, y + .7, 1.54, LILAC, .01); box(x, y + .1, .83, x + w, y + .7, .88, LILAC, .01)
    for a in (x + .15, x + w - .15): box(a - .15, y + .2, .85, a + .15, y + .6, 1.5, LILAC, .008)
def viewbox(x, y):
    """Le négatoscope, deux clichés du thorax dessus."""
    cadre(x, x + 9, y, .85, 1.4, DARK); filet(x + .4, y + .12, .9, x + 8.6, y + .19, 1.35, m("#E8F8FF", .5, 0, 1.4)); OS = m("#B9D4E6")
    for i in (0, 1):
        a = x + 1 + 3.8 * i; filet(a, y + .18, .93, a + 3.2, y + .23, 1.32, m("#24405C")); filet(a + 1.5, y + .22, .96, a + 1.7, y + .26, 1.29, OS)
        for k in range(4): [filet(a + 1.6 + s * .25 - (.9 if s < 0 else 0), y + .22, 1.0 + .07 * k, a + 1.6 + s * .25 + (.9 if s > 0 else 0), y + .26, 1.02 + .07 * k, OS) for s in (-1, 1)]
def poster(x, y):
    """Une affiche de prévention : un cœur et quelques lignes, sous cadre."""
    cadre(x, x + 5, y, .62, 1.2, WHITE); filet(x + .3, y + .12, .65, x + 4.7, y + .19, 1.17, SUN); c = x + 2.5; Y = y + .2
    for s in (-.42, .42): cyl(c + s, 1.0, Y - .03, Y + .05, .062, CORAL, "Y", verts=18, bevel=0, name="filet")
    prof([(c - .97, .975), (c - .42, 1.0), (c + .42, 1.0), (c + .97, .975), (c, .84)], Y - .03, Y + .05, CORAL, 0, axis="y", name="filet"); filet(x + 1.0, Y - .02, .77, x + 4.0, Y + .03, .79, DARK); filet(x + 1.5, Y - .02, .72, x + 3.5, Y + .03, .74, DARK)
def lift(x, y, w, d):
    """Le monte-malades : le plancher strié, les mains courantes."""
    box(x + 2, y + 2, 0, x + w - 2, y + d - 3, .03, m("#B8C4D0"), .008)
    for i in range(8): box(x + 3, y + 5 + 5 * i, .03, x + w - 3, y + 5.4 + 5 * i, .036, m("#9FB0C0"), 0, name="filet")
    for sx in (x + 1.8, x + w - 1.8): tube([(sx, y + 4, .885), (sx, y + d - 6, .885)], .028, STEEL, 10); [tube([(sx, y + q, .0), (sx, y + q, .885)], .018, INOX, 8) for q in (4.6, d / 2 - 1, d - 6.6)]

# Les services de plus.
def poubelle(x, y, c="grey"):
    """Une poubelle à pédale ; jaune, elle est pour les déchets de soins."""
    mt = SUN if c == "sun" else PALE; box(x - 1.5, y - 1.4, .03, x + 1.5, y + 1.4, .52, mt, .035); box(x - 1.6, y - 1.5, .51, x + 1.6, y + 1.5, .58, SUN2 if c == "sun" else GREY, .025); box(x - .6, y + 1.3, .03, x + .6, y + 1.9, .06, DARK, .008); filet(x - .7, y + 1.38, .26, x + .7, y + 1.44, .38, DARK if c == "sun" else SKY)
def inox(x, y, w, d, garni=1):
    """Une table d'acier : plateau à rebord, tablette basse ; dessus, un plateau d'instruments et une cuvette."""
    for px in (x + .5, x + w - .5):
        for py in (y + .5, y + d - .5): cyl(px, py, .02, .84, .024, STEEL, verts=10); ball(px, py, .04, .04, RUBBER)
    box(x, y, .82, x + w, y + d, .87, STEEL, .012); box(x + .4, y + .4, .24, x + w - .4, y + d - .4, .27, INOX, .008); box(x + 1, y + .8, .27, x + min(w - 1, 4.4), y + d - .8, .46, SKY, .02)
    if garni:
        a, b = x + .8, y + .7; box(a, b, .87, a + min(4.6, w - 1.6), b + 2.6, .895, m("#7FCBB6"), .008); [box(a + .5 + .8 * k, b + .4, .895, a + .72 + .8 * k, b + 2.1 - .3 * (k % 2), .905, INOX, 0, name="filet") for k in range(int((min(4.6, w - 1.6) - .8) / .8))]
        if w > 9: cyl(x + w - 2.6, y + d / 2, .87, .95, .15, STEEL, verts=22, bevel=.012); cyl(x + w - 2.6, y + d / 2, .945, .952, .13, WATER, verts=20, bevel=0, name="filet")
def autoclave(x, y):
    """Un autoclave : la cuve ronde derrière son hublot, le volant, l'afficheur, le voyant."""
    box(x + .3, y + .3, 0, x + 8.7, y + 5.7, .08, DARK, .008); box(x, y, .06, x + 9, y + 6, 1.62, PEARL, .035); box(x + .5, y + 5.9, 1.32, x + 8.5, y + 6.15, 1.54, INKBLUE, .012); filet(x + .9, y + 6.12, 1.37, x + 4.4, y + 6.2, 1.49, SCREEN); [cyl(1.43, y + 6.1, x + 5.6 + 1.1 * k, x + 6.2 + 1.1 * k, .02, c, "X", verts=8, bevel=0, name="filet") for k, c in enumerate((LED, SUN))]
    cyl(x + 4.5, .82, y + 5.8, y + 6.4, .37, STEEL, "Y", verts=36, bevel=.02); cyl(x + 4.5, .82, y + 6.35, y + 6.6, .29, m("#8FB9CF", .2), "Y", verts=32, bevel=.012); anneau(x + 4.5, y + 6.95, .82, .13, .018, CORAL, "Y", 20, 6); [tube([(x + 4.5 - math.cos(a) * 1.3, y + 6.95, .82 - math.sin(a) * .13), (x + 4.5 + math.cos(a) * 1.3, y + 6.95, .82 + math.sin(a) * .13)], .011, CORAL, 6) for a in (0, math.pi / 2)]; box(x + .8, y + 5.9, .12, x + 8.2, y + 6.12, .34, SHADE, .012)
def echographe(x, y):
    """L'échographe : son pied roulant, le pupitre, trois sondes au crochet, l'écran sur son bras."""
    box(x - 2, y - 2, .13, x + 2, y + 2, .72, PEARL, .04); roulettes(x - 2.2, y - 2.2, 4.4, 4.4, .055, .16, .5); prof([(y - 2.2, .72), (y + 2.6, .72), (y + 2.6, .77), (y - 1.6, .9), (y - 2.2, .9)], x - 2.6, x + 2.6, WHITE, .02); [filet(x - 2 + 1.05 * k, y + .3, .826, x - 1.3 + 1.05 * k, y + 1.7, .834, [SKY, SHADE, SHADE, TEAL][k]) for k in range(4)]
    tube([(x, y - 1.5, .88), (x, y - 1.7, 1.12)], .03, GREY, 8); box(x - 2.7, y - 1.9, 1.08, x + 2.7, y - 1.3, 1.52, PEARL, .025); filet(x - 2.4, y - 1.32, 1.13, x + 2.4, y - 1.24, 1.48, INKBLUE); prof([(x - 1.6, 1.16), (x + 1.6, 1.16), (x + .35, 1.44), (x - .35, 1.44)], y - 1.24, y - 1.2, m("#9FB9CC"), 0, axis="y", name="filet")
    for k, c in enumerate((SKY, TEAL, LILAC)): cyl(x + 2.85, y - 1 + 1.1 * k, .64, .84, .035, c, verts=10, bevel=.008); tube([(x + 2.85, y - 1 + 1.1 * k, .64), (x + 3.1, y - .9 + 1.1 * k, .4), (x + 2.2, y - .8 + 1.1 * k, .3)], .009, GREY, 5)
def colonne(x, y):
    """La colonne d'endoscopie : lumière froide, processeur, imprimante, l'écran en haut, l'endoscope au crochet."""
    for sx in (-2.3, 2.3): box(x + sx - .15, y - 1.9, .12, x + sx + .15, y + 1.9, 1.24, INOX, .01)
    roulettes(x - 2.5, y - 2, 5, 4, .055, .14, .5)
    for k, (c, h) in enumerate(((SHADE, .2), (PEARL, .16), (PEARL, .22), (SHADE, .14))): z = [.16, .44, .68, .98][k]; box(x - 2.4, y - 1.9, z - .03, x + 2.4, y + 1.9, z, WHITE, .006); box(x - 1.9, y - 1.6, z, x + 1.9, y + 1.6, z + h, c, .015); filet(x - 1.6, y + 1.58, z + h * .4, x + .2, y + 1.66, z + h * .75, INKBLUE); cyl(z + h * .55, y + 1.62, x + .9, x + 1.4, .02, [LED, SUN, TEAL, SKY][k], "X", verts=8, bevel=0, name="filet")
    box(x - 3, y - .9, 1.27, x + 3, y - .2, 1.74, DARK, .025); filet(x - 2.75, y - .22, 1.31, x + 2.75, y - .14, 1.7, m("#F2A08E", .3, 0, 1)); cyl(x, 1.505, y - .15, y - .1, .12, m("#A8433D", .4), "Y", verts=22, bevel=0, name="filet"); box(x - .3, y - .8, 1.2, x + .3, y - .3, 1.3, GREY, .01)
    tube([(x + 2.6, y, 1.2), (x + 3.2, y + .3, .9), (x + 3.1, y + .9, .45), (x + 2.7, y + 1.3, .8), (x + 2.75, y + .7, 1.16)], .02, DARK, 7)
def platrier(x, y):
    """Le chariot à plâtre : bandes roulées, cuvette d'eau, la scie, un plâtre bleu qui sèche."""
    box(x, y, .13, x + 9, y + 5, .17, INOX, .01); box(x, y, .5, x + 9, y + 5, .54, INOX, .01); box(x - .1, y - .1, .84, x + 9.1, y + 5.1, .88, STEEL, .015); roulettes(x, y, 9, 5, .05, .13)
    for px in (x + .3, x + 8.7):
        for py in (y + .3, y + 4.7): cyl(px, py, .14, .86, .018, STEEL, verts=8)
    for i, c in enumerate((WHITE, SKY, WHITE, MINT)): cyl(x + 1.3 + 1.15 * i, y + 1.3, .88, 1.03, .05, c, verts=14, bevel=.01); cyl(x + 1.3 + 1.15 * i, y + 1.3, 1.028, 1.034, .02, SHADE, verts=10, bevel=0, name="filet")
    cyl(x + 7, y + 2.6, .88, .98, .16, WHITE, verts=24, bevel=.015); cyl(x + 7, y + 2.6, .972, .984, .14, WATER, verts=22, bevel=0, name="filet"); cyl(.93, y + 3.6, x + 1, x + 4.2, .035, CORAL, "X", verts=12, bevel=.008); cyl(x + 4.5, .93, y + 3.45, y + 3.75, .055, STEEL, "Y", verts=16, bevel=0)
    box(x + .8, y + .8, .54, x + 4, y + 4.2, .7, CARD, .012); tube([(x + 5.4, y + 1.6, .6), (x + 5.4, y + 3.2, .6), (x + 7.6, y + 3.9, .6)], .05, SKY, 10)
def baignoire(x, y):
    """La baignoire de balnéothérapie des brûlés : la cuve à hauteur de soin, son eau, la douchette, le tableau de commande."""
    box(x + 1, y + 2, 0, x + 7, y + 16, .4, PALE, .03); prof([(x, .92), (x + .5, .4), (x + 1.4, .34), (x + 6.6, .34), (x + 7.5, .4), (x + 8, .92), (x + 7.3, .92), (x + 6.8, .5), (x + 1.2, .5), (x + .7, .92)], y + .6, y + 17.4, WHITE, .02, axis="y")
    for a, b in ((y, y + .8), (y + 17.2, y + 18)): box(x, a, .36, x + 8, b, .94, WHITE, .04)
    box(x + .95, y + .8, .72, x + 7.05, y + 17.2, .74, WATER, 0, name="filet"); box(x + 1.6, y + .85, .74, x + 6.4, y + 3.2, .84, SKY, .03); [ball(x + 1.8 + 1.1 * k, y + 13.6 + .9 * (k % 3), .745, .05, WHITE, 1, 1, .5, name="petit") for k in range(5)]
    tube([(x + 7.6, y + 2, .9), (x + 7.6, y + 2, 1.25)] + arc((x + 7.6, y + 2, 1.28), (x + 7.6, y + 2, 1.4), (x + 6.6, y + 2, 1.38), 4), .018, STEEL, 8); cyl(x + 6.4, y + 2, 1.29, 1.36, .05, STEEL, verts=14, bevel=.008); box(x + 7.95, y + 7, .5, x + 8.2, y + 11, .72, SHADE, .012); [cyl(.61, y + 7.8 + 1.2 * k, x + 8.18, x + 8.28, .03, c, "X", verts=12, bevel=0, name="filet") for k, c in enumerate((SKY, CORAL, SUN))]
def patere(x, y, n=3):
    """Un portant : les surblouses d'isolement, une boîte de masques et de gants sur la tablette."""
    w = 2.6 * n + 1; [box(x + a - .2, y - 1.4, 0, x + a + .2, y + 1.4, .04, GREY, .008) for a in (.3, w - .3)]; tube([(x + .3, y, .03), (x + .3, y, 1.5), (x + w - .3, y, 1.5), (x + w - .3, y, .03)], .02, STEEL, 8)
    for k in range(n): a = x + 1.8 + 2.6 * k; c = [SUN, SKY, SUN][k % 3]; tube([(a, y, 1.5), (a, y, 1.42)], .008, GREY, 5, "filet"); prof([(a - .5, 1.42), (a + .5, 1.42), (a + 1.15, 1.32), (a + .95, .62), (a - .95, .62), (a - 1.15, 1.32)], y - .45, y + .45, c, .02, axis="y"); filet(a - .06, y + .44, .66, a + .06, y + .5, 1.38, WHITE)
def banc(x, y, w):
    """Un banc de bois clair, tourné vers la table du fond."""
    box(x, y, .4, x + w, y + 3.4, .45, WOOD, .015); box(x, y + 3.2, .56, x + w, y + 3.7, .86, WOOD, .015)
    for a in (x + .8, x + w - 1.3): box(a, y - .2, 0, a + .5, y + 3.2, .41, WOODD, .012); box(a, y + 3.3, .4, a + .5, y + 3.65, .8, WOODD, .01)
def recueil(x, y):
    """La table du lieu de recueillement : une nappe claire, trois bougies, un livre ouvert, des fleurs. Aucun signe d'un culte plutôt que d'un autre."""
    box(x - 6, y - 1.8, .02, x + 6, y + 1.8, .7, WHITE, .02); box(x - 6.3, y - 2.1, .7, x + 6.3, y + 2.1, .76, WOOD, .015)
    for k, h in ((-4.6, .2), (-3.6, .13), (-4.1, .09)): cyl(x + k, y + (.6 if h < .1 else -.3), .76, .76 + h, .032, CREAM, verts=12, bevel=.004); ball(x + k, y + (.6 if h < .1 else -.3), .79 + h, .022, m("#FFC95C", .4, 0, 1.3), 1, 1, 1.7, name="filet")
    for s in (-1, 1): prof([(x + .05 * s, .765), (x + 1.7 * s, .775), (x + 1.7 * s, .795), (x + .05 * s, .785)], y - 1, y + 1.2, PAPER, 0, axis="y"); [filet(x + (.35 if s > 0 else -1.5), y - .6 + .5 * k, .796, x + (1.5 if s > 0 else -.35), y - .5 + .5 * k, .799, LINE) for k in range(3)]
    cyl(x + 4.3, y, .76, .93, .055, SKY, verts=16, bevel=.012)
    for i in range(6): a = i * 1.05; c = [WHITE, LILAC, SUN][i % 3]; tube([(x + 4.3, y, .92), (x + 4.3 + math.cos(a) * .9, y + math.sin(a) * .9, 1.1 + .05 * (i % 2))], .008, TEAL2, 5, "tige"); ball(x + 4.3 + math.cos(a) * .9, y + math.sin(a) * .9, 1.11 + .05 * (i % 2), .05, c, 1, 1, .75, name="petit")
def vitrine(x, y, w):
    """Le comptoir de la cafétéria : la vitrine et ses viennoiseries, la caisse, les tasses."""
    box(x + .3, y + .3, 0, x + w - .3, y + 5.6, .1, DARK, .008); box(x, y, .08, x + w, y + 6, .86, WOOD, .02); n = round(w / 4); [box(x + (k + .08) * w / n, y + 5.9, .16, x + (k + .92) * w / n, y + 6.12, .78, CREAM if k % 2 else TEAL, .01) for k in range(n)]; box(x - .2, y - .2, .85, x + w + .2, y + 6.3, .9, WHITE, .012); a, b = x + .6, x + w - 6.4
    box(a, y + 1.4, 1.3, b, y + 5.4, 1.34, STEEL, .01); box(a, y + 5.3, .9, b, y + 5.45, 1.32, GLASS, .004, glass=True); box(a, y + 1.4, .9, b, y + 1.7, 1.32, STEEL, .008); [box(q, y + 1.4, .9, q + .25, y + 5.4, 1.32, STEEL, .008) for q in (a, b - .25)]
    for k in range(int((b - a - 1) / 1.9)):
        q = a + 1.4 + 1.9 * k; box(q - .75, y + 2.3, .9, q + .75, y + 4.9, .92, PAPER, .004); [ball(q + .1, y + 2.9 + 1.2 * j, .955, .055, [m("#D98E43"), m("#8A5A33"), CORAL][(k + j) % 3], 1.15, .8, .65, name="petit") for j in (0, 1)]
    box(x + w - 5.4, y + 1.6, .9, x + w - 2, y + 4.2, 1.0, DARK, .015); box(x + w - 5.2, y + 3.4, .98, x + w - 2.2, y + 3.8, 1.24, DARK, .012); filet(x + w - 5, y + 1.9, 1.0, x + w - 2.4, y + 3.2, 1.004, SHADE); [cyl(x + w - 1.1, y + 1.4 + 1.2 * k, .9, .98, .036, c, verts=12, bevel=.005, name="petit") for k, c in enumerate((SUN, SKY, CORAL))]
def copieur(x, y):
    """Le copieur : ses bacs, la vitre, l'écran, une feuille qui sort."""
    box(x, y, .06, x + 6.4, y + 5.4, .72, PEARL, .03); box(x + .3, y + .3, 0, x + 6.1, y + 5.1, .07, DARK, .008); box(x + .2, y + .2, .84, x + 6.2, y + 5.2, 1.02, WHITE, .03); [box(x + q, y + .5, .7, x + q + .6, y + 4.8, .86, GREY, .01) for q in (.3, 5.5)]; filet(x + 1.2, y + 1.2, .722, x + 5.2, y + 4.9, .735, PAPER)
    for z in (.14, .33, .52): tiroir(x + .3, x + 6.1, y + 5.4, z, z + .16, PALE)
    box(x + 4.2, y + 5, 1.0, x + 6.2, y + 5.9, 1.06, DARK, .01); filet(x + 4.4, y + 5.15, 1.06, x + 5.6, y + 5.75, 1.064, SCREEN)
def casiers(x, y, n=4):
    """Des portes d'acier sur deux rangs, sobres : la chambre mortuaire."""
    w = n * 7; box(x, y, .04, x + w, y + 6, 1.58, SHADE, .025)
    for i in range(n):
        for z in (.12, .85): a = x + 7 * i + .4; box(a, y + 5.9, z, a + 6.2, y + 6.25, z + .66, PEARL, .02); box(a + 4.9, y + 6.2, z + .22, a + 5.3, y + 6.6, z + .44, INOX, .01); filet(a + .7, y + 6.23, z + .48, a + 2.6, y + 6.3, z + .56, PAPER)
def lampadaire(x, y):
    """Une lampe de salon : une lumière douce, sous un abat-jour de toile."""
    cyl(x, y, 0, .03, .14, WOODD, verts=20, bevel=.008); cyl(x, y, .02, 1.3, .016, WOODD, verts=8); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=24, radius1=.23, radius2=.15, depth=.3); bmesh.ops.transform(bm, matrix=Matrix.Translation(W(x, y, 1.42)), verts=bm.verts); finish(bm, m("#FFE7B0", .5, 0, .8), "abat", .01, 2)
    for z, r_ in ((1.272, .232), (1.568, .152)): anneau(x, y, z, r_, .01, WOODD, u=24, v=5)
def tapis(x, y, w, d, c="#C9DDE8", c2="#E3EEF4"):
    """Un tapis, son liseré."""
    box(x, y, 0, x + w, y + d, .014, m(c), .004); filet(x + .8, y + .8, .014, x + w - .8, y + d - .8, .018, m(c2)); filet(x + 1.4, y + 1.4, .018, x + w - 1.4, y + d - 1.4, .021, m(c))
def tele(x, y):
    """Un téléviseur au mur, sur un paysage."""
    cadre(x, x + 9, y, .78, 1.32, DARK); filet(x + .3, y + .12, .815, x + 8.7, y + .19, 1.285, m("#9ADCF2", .4, 0, 1)); prof([(x + .3, .815), (x + 8.7, .815), (x + 8.7, .93), (x + 6.6, 1.06), (x + 4.4, .93), (x + 2.6, 1.0), (x + .3, .9)], y + .17, y + .23, m("#6CC58A", .5, 0, 1), 0, axis="y", name="filet"); cyl(x + 7.3, 1.19, y + .18, y + .22, .05, m("#FFE08A", .5, 0, 1), "Y", verts=16, bevel=0, name="filet")

# Les salles de soins aigus : l'accueil, le tri, les box, l'imagerie, les brancards. La face est au sud ; pose() tourne ce qui se nomme « objet@E ».
def tabouret(x, y, c="teal"):
    """Le tabouret à roulettes de celui qui soigne."""
    k = {"teal": TEAL, "sky": SKY, "green": MINT}[c]; pied(x, y, 1.9); cyl(x, y, .15, .42, .02, STEEL, verts=10); cyl(x, y, .42, .45, .15, GREY, verts=20, bevel=.01); cyl(x, y, .44, .5, .18, k, verts=26, bevel=.022)
def chariot(x, y):
    """Le chariot de soins : quatre tiroirs, un plateau, le gel, les gants, la boîte à aiguilles."""
    box(x + .2, y + .2, .12, x + 4.8, y + 3.6, .82, PEARL, .03); roulettes(x, y, 5, 3.8, .05, .13); box(x, y, .81, x + 5, y + 3.9, .85, SKY, .015); box(x, y, .85, x + 5, y + .2, .92, SKY, .006)
    for z0, z1 in ((.15, .33), (.345, .5), (.515, .66), (.675, .795)): tiroir(x + .45, x + 4.55, y + 3.6, z0, z1, WHITE)
    flacon(x + .9, y + 1.1, .85, .034, .2, m("#BFE6F5", .3), SKY); gants(x + 2.8, y + 1.0, .85); box(x + 3.7, y + 2.1, .85, x + 4.7, y + 3.1, .98, SUN, .014); box(x + 3.65, y + 2.05, .97, x + 4.75, y + 3.15, 1.0, CORAL, .01); box(x + .6, y + 2.2, .85, x + 3, y + 3.5, .87, m("#7FCBB6"), .006)
def scope(x, y):
    """Le scope au bras du mur : l'écran, ses touches, ses prises ; les câbles remontent à la tête du lit. Sa courbe est vivante."""
    box(x - .8, y - 2.0, .62, x + .8, y - 1.65, 1.5, SHADE, .015); box(x - .3, y - 1.8, 1.3, x + .3, y - .6, 1.4, GREY, .015); cyl(x, y - 1.0, 1.24, 1.46, .035, STEEL, verts=12, bevel=.006)
    box(x - 2.9, y - .7, 1.1, x + 2.9, y + .62, 1.64, PEARL, .035); box(x - 2.62, y + .55, 1.176, x + 2.62, y + .68, 1.584, DARK, .01); filet(x - 2.5, y + .6, 1.19, x + 2.5, y + .76, 1.57, INKBLUE)
    for k in range(4): cyl(x - 1.1 + .62 * k, 1.142, y + .6, y + .68, .014, INOX, "Y", verts=8, bevel=0, name="filet")
    filet(x - 2.3, y + .6, 1.132, x - 2.0, y + .67, 1.152, LED); box(x + 2.8, y - .5, 1.18, x + 3.15, y + .42, 1.56, SHADE, .015)
    for z, c in ((1.27, SUN), (1.37, SKY), (1.47, CORAL)): cyl(z, y - .05, x + 3.12, x + 3.3, .03, c, "X", verts=12, bevel=0)
    for z, c, d in ((1.37, SKY, 0), (1.27, GREY, .25)): tube([(x + 3.28, y - .05, z), (x + 3.9, y + .1, z - .1), (x + 4.4 + d, y - .4, .98), (x + 5.0 + d, y - 1.0, .9)], .009, c, 6)
def etoffe(P, z0=.2, z1=1.49):
    """Un pan de rideau, plissé : du bas au haut, l'ourlet et le bandeau."""
    voile(P, z0, z1, .022, m("#6CC0EA")); voile(P, z1 - .08, z1 + .002, .034, m("#A9DCF5"), "filet"); voile(P, z0 - .005, z0 + .035, .034, SKY2, "filet")
def rideaux(w, murs, yf):
    """Les rideaux des box : un rail en U autour de chaque lit, porté par des montants fins. Le pan entre deux lits est tiré à hauteur des corps ;
    celui du pied est replié. La tête reste libre : on voit chaque visage."""
    HZ, a, b = 1.57, .9, w - .9; coins = [a, *murs, b]
    tube([(a, 1.3, HZ), (a, yf - 2.2, HZ)] + arc((a, yf - 2, HZ), (a, yf, HZ), (a + 2, yf, HZ), 5) + [(b - 2.2, yf, HZ)] + arc((b - 2, yf, HZ), (b, yf, HZ), (b, yf - 2, HZ), 5) + [(b, 1.3, HZ)], .018, STEEL, 8, "filet")
    for x in (a, b): cyl(x, 1.3, .1, HZ, .018, STEEL, verts=8, name="montant")
    for x in murs:
        tube([(x, 1.3, HZ), (x, yf, HZ)], .018, STEEL, 8, "filet")
        for y in (1.3, yf): cyl(x, y, .02, HZ + .01, .02, STEEL, verts=10, name="montant"); cyl(x, y, 0, .025, .06, GREY, verts=14, bevel=.006)
        n, y0, y1 = 56, 11.4, 24.4; etoffe([(x + .42 * math.sin(2 * math.pi * 9 * i / n) * (.8 + .2 * math.sin(i * 1.7)), y0 + (y1 - y0) * i / n) for i in range(n + 1)])
        for i in range(8): yy = y0 + .2 + (y1 - y0 - .4) * i / 7; tube([(x, yy, 1.48), (x, yy, 1.56)], .006, GREY, 5, "filet")
    for x in coins[:-1]:                                                # au pied, replié contre le montant
        n, x0 = 30, x + .8; etoffe([(x0 + 2.8 * i / n, yf + .5 * math.sin(2 * math.pi * 5 * i / n)) for i in range(n + 1)])
def marque(x0, y0, x1, y1, c="#FFCB47"):
    """Un cadre peint au sol : ici, on laisse libre."""
    for a in ((x0, y0, x1, y0 + .4), (x0, y1 - .4, x1, y1), (x0, y0 + .4, x0 + .4, y1 - .4), (x1 - .4, y0 + .4, x1, y1 - .4)): box(a[0], a[1], .121, a[2], a[3], .13, m(c, .8), 0, name="aire")
def quai(x0, n, pas):
    """Les places des brancards, peintes au sol, au même pas."""
    for i in range(n + 1): box(x0 + pas * i - .2, 3, .121, x0 + pas * i + .2, 27, .13, SUN, 0, name="aire")
    for i in range(n): box(x0 + pas * i + .2, 26.6, .121, x0 + pas * (i + 1) - .2, 27, .13, SUN, 0, name="aire")
def parc(x, y):
    """La place d'un fauteuil roulant : un carré bleu, son pictogramme."""
    B = m("#5B9BE0", .8); box(x - 3.6, y - 4.2, .121, x + 3.6, y + 4.2, .1275, B, 0, name="aire"); box(x - 3.2, y - 3.8, .1275, x + 3.2, y + 3.8, .129, m("#A9CBF2", .8), 0, name="aire"); z = .1335
    def trait(P, r=.3):
        for (a, b), (c, d) in zip(P, P[1:]): L_ = math.hypot(c - a, d - b) or 1; nx, ny = -(d - b) / L_ * r, (c - a) / L_ * r; bm = bmesh.new(); bm.faces.new([bm.verts.new(W(*q, z)) for q in ((a + nx, b + ny), (c + nx, d + ny), (c - nx, d - ny), (a - nx, b - ny))]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); [f.normal_flip() for f in bm.faces if f.normal.z < 0]; finish(bm, WHITE, "aire", smooth=False)
    trait([(x - .5, y - 1.6), (x - .5, y + .4), (x + 1.2, y + .4), (x + 1.9, y + 2.2)]); trait([(x - .5, y - .7), (x + .9, y - .7)]); trait([(x - .5 + 1.7 * math.cos(a), y + 1.0 + 1.7 * math.sin(a)) for a in [.5 + .36 * k for k in range(12)]], .22); trait([(x - .5, y - 2.9), (x - .5, y - 2.2)], .4)
def roulant(x, y):
    """Un fauteuil roulant garé, prêt à servir."""
    BL, BL2 = m("#2F6FA8"), m("#265A89"); box(x - 2.1, y - 1.9, .42, x + 2.1, y + 2.2, .48, BL, .018); prof([(y - 1.7, .46), (y - 2.2, .46), (y - 2.7, .92), (y - 2.3, .92)], x - 2.1, x + 2.1, BL, .02)
    for s in (-1, 1):
        a = x + s * 2.65; anneau(a, y - 1.0, .3, .27, .021, RUBBER, "X", 30, 7); anneau(a + s * .1, y - 1.0, .3, .22, .009, INOX, "X", 26, 5); cyl(.3, y - 1.0, a - .2, a + .2, .035, GREY, "X", verts=12, bevel=.005)
        for k in range(4): q = k * math.pi / 4; tube([(a, y - 1.0 - 2.6 * math.cos(q), .3 - .26 * math.sin(q)), (a, y - 1.0 + 2.6 * math.cos(q), .3 + .26 * math.sin(q))], .005, INOX, 5, "filet")
        cyl(.07, y + 2.6, a - .15, a + .15, .07, RUBBER, "X", verts=14, bevel=0); tube([(a, y + 2.6, .1), (a, y + 2.4, .42), (a, y - 2.2, .44), (a, y - 2.7, .92), (a, y - 3.4, .94)], .016, STEEL, 8); box(a - .28, y - 1.8, .64, a + .28, y + 1.4, .68, DARK, .014); tube([(a, y + 1.2, .44), (a, y + 1.2, .65)], .014, STEEL, 7); tube([(a - s * .5, y + 2.3, .4), (a - s * .9, y + 3.6, .13)], .013, STEEL, 7); box(a - s * 1.7 - .7, y + 3.3, .09, a - s * 1.7 + .7, y + 4.7, .11, DARK, .008)
def enseigne(x, y, s):
    """Le mot du comptoir, en lettres sur un bandeau."""
    box(x - 6.6, y - .15, .5, x + 6.6, y + .12, .84, WHITE, .015); text(s, x, y + .14, .67, .25, NAVY)
def potelets(P):
    """La file d'attente : des poteaux et leur sangle."""
    for x, y in P: cyl(x, y, 0, .035, .13, DARK, verts=22, bevel=.008); cyl(x, y, .03, .92, .025, STEEL, verts=12); cyl(x, y, .8, .94, .036, DARK, verts=14, bevel=.008)
    for (a, b), (c, d) in zip(P, P[1:]): box(min(a, c) - .09, min(b, d) + .3, .82, max(a, c) + .09, max(b, d) - .3, .88, CORAL, .004)
def attente(x, y):
    """Au sol, la ligne où l'on attend son tour, et des pas derrière elle."""
    box(x - 4.4, y - .4, .121, x + 4.4, y + .4, .13, CORAL, 0, name="aire")
    for k in range(3):
        for s in (-1, 1): a, b = x + s * .95, y + 3.6 + 5 * k + (s > 0) * .5; [cyl(a, b + q, .121, .13, r, NAVY, verts=16, bevel=0, name="aire") for q, r in ((-.55, .055), (-.1, .058), (.75, .042))]
def borne(x, y):
    """La borne : on y présente sa carte, l'écran un peu penché."""
    box(x - 2, y - 1.4, 0, x + 2, y + 1.4, .05, DARK, .012); box(x - 1.3, y - .9, .04, x + 1.3, y + .5, 1.05, WHITE, .035); box(x - 1.32, y - .5, .2, x + 1.32, y + .52, .5, TEAL, .012); prof([(y + 1.1, .98), (y + 1.0, .92), (y - 1.2, 1.44), (y - .95, 1.5)], x - 1.9, x + 1.9, DARK, .015); prof([(y + .98, 1.0), (y + 1.02, 1.015), (y - .82, 1.468), (y - .86, 1.452)], x - 1.6, x + 1.6, SCREEN, 0, name="filet")
    box(x - .8, y + .4, .74, x + .8, y + .7, .84, GREY, .01); filet(x - .5, y + .68, .78, x + .5, y + .73, .795, LED)
def presentoir(x, y):
    """Un présentoir à dépliants."""
    box(x - 1.9, y - 1.5, 0, x + 1.9, y + 1.5, .04, DARK, .01); prof([(y - .9, .04), (y - .5, .04), (y - .9, 1.35), (y - 1.2, 1.35)], x - 1.7, x + 1.7, WHITE, .012)
    for k in range(3):
        z, q = .3 + .36 * k, y - .45 - .11 * k; box(x - 1.6, q - .1, z - .03, x + 1.6, q + .6, z + .1, SHADE, .008); [box(x - 1.45 + 1.05 * i, q + .05, z, x - .6 + 1.05 * i, q + .4, z + .26, pick([CORAL, SKY, SUN, MINT, LILAC], k, i), .004) for i in range(3)]
def horloge(x, y):
    """L'horloge, sur son panneau."""
    cadre(x, x + 5, y, .74, 1.24, m("#CFE3F2")); c = x + 2.5; cyl(c, .99, y + .1, y + .34, .22, NAVY, "Y", verts=32, bevel=.01); cyl(c, .99, y + .32, y + .38, .19, WHITE, "Y", verts=32, bevel=0, name="filet")
    for k in range(12): a = k * math.pi / 6; filet(c + 1.6 * math.cos(a) - .09, y + .36, .99 + .16 * math.sin(a) - .009, c + 1.6 * math.cos(a) + .09, y + .4, .99 + .16 * math.sin(a) + .009, DARK)
    prof([(c - .09, .98), (c + .09, .98), (c + .06, 1.12), (c - .06, 1.12)], y + .38, y + .43, DARK, 0, axis="y", name="filet"); prof([(c, .98), (c, 1.0), (c + 1.05, 1.045), (c + 1.1, 1.03)], y + .38, y + .43, CORAL, 0, axis="y", name="filet")
def appel(x, y):
    """L'écran d'appel, à deux faces, haut perché : une face pour ceux qui attendent, l'autre pour qui arrive. Tourné de biais, il ne cache personne."""
    avant = set(col_main.objects); cyl(x, y, 0, .04, .17, DARK, verts=24, bevel=.008); cyl(x, y, .03, 2.72, .034, STEEL, verts=14); box(x - 4.6, y - .5, 2.12, x + 4.6, y + .5, 2.74, DARK, .03)
    for s in (1, -1):
        f = lambda a, z0, b, z1, c, e=.52: filet(min(x + s * a, x + s * b), y + s * e - .05, z0, max(x + s * a, x + s * b), y + s * e + .05, z1, c); f(-4.2, 2.17, 4.2, 2.69, INKBLUE); f(-4.2, 2.59, 4.2, 2.69, TEAL, .56); f(-3.8, 2.622, -1.2, 2.655, WHITE, .6)
        for k in range(3): z = 2.505 - .13 * k; f(-3.7, z, -1.6, z + .055, WHITE if k else SUN, .58); f(.6, z, 1.4, z + .055, SCREEN, .58); f(2, z + .018, 3.6, z + .038, GREY, .58)
    tourner([o for o in col_main.objects if o not in avant], x, y, 45)
def coinEnfants(x, y):
    """Le coin des enfants : le tapis, une table basse et ses dessins, deux tabourets, une caisse de jouets, un train."""
    for a, z, c in ((8, .012, "#F79C8E"), (7.4, .02, "#FFD9A0"), (4.6, .024, "#FFE9BF")): box(x - a, y - a, 0, x + a, y + a, z, m(c), 0, name="c" if a == 8 else "filet")
    cyl(x, y, .02, .05, .16, WOODD, verts=20, bevel=.008); cyl(x, y, .04, .4, .05, WOODD, verts=14); cyl(x, y, .4, .45, .36, SUN, verts=36, bevel=.015); filet(x - 1.6, y - 1.6, .45, x + .6, y + .2, .454, PAPER); cyl(x - .6, y - .8, .454, .457, .04, CORAL, verts=14, bevel=0, name="filet"); filet(x + .4, y + .6, .45, x + 2.2, y + 2, .454, PAPER); tube([(x + 1.6, y - 1.2, .46), (x + 2.6, y - .7, .46)], .01, SKY, 6, "crayon"); tube([(x - 1.6, y + 1.2, .46), (x - .8, y + 1.9, .46)], .01, TEAL, 6, "crayon")
    for a, b, c in ((-5.4, 1.4, SKY), (1.8, 5.4, CORAL)): cyl(x + a, y + b, .02, .24, .11, WOOD, verts=18, bevel=.01); cyl(x + a, y + b, .24, .29, .14, c, verts=22, bevel=.015)
    box(x + 2.6, y - 7, .02, x + 7, y - 4, .3, TEAL, .02); box(x + 2.9, y - 6.7, .29, x + 6.7, y - 4.3, .31, TEAL2, .006); nounours(x + 5.6, y - 5.8, .3, .8); cube(x + 3.8, y - 5.4, .3, SUN, .6); cube(x - 5.6, y - 5.2, .025, CORAL); cube(x - 3.6, y - 6, .025, SKY); cube(x - 4.8, y - 5.7, .187, SUN)
    for k, c in enumerate((CORAL, SUN, SKY)): a = x - 6.6 + 2.0 * k; b = y + 5.8; box(a, b - .55, .055, a + 1.6, b + .55, .13, c, .012); [cyl(a + .4 + .8 * j, .055, b + s - .08, b + s + .08, .03, DARK, "Y", verts=10, bevel=0) for s in (-.6, .6) for j in (0, 1)]
def paravent(x, y0, y1):
    """Le paravent entre deux postes : trois panneaux de toile tendue."""
    n = 3; p = (y1 - y0) / n
    for i in range(n):
        a, b = y0 + p * i, y0 + p * (i + 1); box(x - .22, a + .3, .22, x + .22, b - .3, 1.42, [m("#9FD9D2"), m("#B9E4DE"), m("#9FD9D2")][i], .015); tube([(x, a + .15, .06), (x, a + .15, 1.5), (x, b - .15, 1.5), (x, b - .15, .06)], .017, STEEL, 8)
    for i in range(n + 1): b = y0 + p * i; box(x - 1.6, b - .16, .03, x + 1.6, b + .16, .07, GREY, .01); [cyl(.03, b, x + s * 1.4 - .12, x + s * 1.4 + .12, .03, RUBBER, "X", verts=10, bevel=0) for s in (-1, 1)]
def fauteuilExam(x, y):
    """Le fauteuil du tri : assise à 45 cm, larges accoudoirs pour tendre le bras, une têtière."""
    c, c2 = m("#5FA8D8"), m("#4A8FC0"); box(x - 2.2, y - 1.6, .02, x + 2.2, y + 1.8, .07, GREY, .015); cyl(x, y, .06, .34, .07, STEEL, verts=18); box(x - 2.6, y - 2.2, .33, x + 2.6, y + 2.8, .45, c, .045)
    prof([(y - 1.9, .42), (y - 2.6, .4), (y - 3.5, 1.02), (y - 2.9, 1.04)], x - 2.5, x + 2.5, c2, .04, seg=3); prof([(y - 2.85, .98), (y - 3.5, .98), (y - 3.75, 1.2), (y - 3.15, 1.22)], x - 1.6, x + 1.6, WHITE, .03)
    for s in (-3.3, 3.3): box(x + s - .65, y - 1.8, .6, x + s + .65, y + 2.4, .68, c2, .03); tube([(x + s, y + .2, .6), (x + s, y + .2, .38), (x + s * .7, y + .2, .37)], .02, STEEL, 8)
def tension(x, y):
    """Le tensiomètre sur pied : l'écran, le brassard, le capteur, le thermomètre dans son panier."""
    pied(x, y, 2.0); cyl(x, y, .15, 1.0, .02, STEEL, verts=12); box(x - 1.4, y - .5, 1.0, x + 1.4, y + .6, 1.34, PEARL, .03); box(x - 1.15, y + .55, 1.06, x + 1.15, y + .68, 1.29, DARK, .008); filet(x - 1.05, y + .62, 1.08, x + 1.05, y + .72, 1.27, INKBLUE); [filet(x - .85, y + .7, 1.215 - .06 * k, x + .3 + .3 * (k % 2), y + .75, 1.24 - .06 * k, [LED, SCREEN, SUN][k]) for k in range(3)]
    box(x - 1.3, y - .7, .62, x + 1.3, y + .9, .66, WHITE, .01); [box(x + s - .08, y - .7, .62, x + s + .08, y + .9, .76, WHITE, .006) for s in (-1.3, 1.3)]; anneau(x - .2, y + .1, .72, .06, .024, SKY, u=18, v=7); cyl(x + .9, y + .3, .66, .84, .018, WHITE, verts=10); tube([(x - 1.35, y, 1.12), (x - 2.0, y + .4, .95), (x - 1.4, y + .7, .74), (x - .7, y + .3, .73)], .01, GREY, 6)
def armoire(x, y, w, d, h=1.5):
    """Une armoire à portes vitrées : on voit ce qu'elle range."""
    box(x + .3, y + .3, 0, x + w - .3, y + d - .3, .08, DARK, .008); box(x, y, .06, x + w, y + d, h, WHITE, .025); a, b = x + .35, x + w - .35; box(a, y + d - .1, .12, b, y + d + .12, .5, MINT, .012); filet(x + w / 2 - .05, y + d + .1, .13, x + w / 2 + .05, y + d + .14, h - .08, LINE); box(a, y + d - .1, .54, b, y + d + .02, h - .07, m("#DCEFF6", .4), .006)
    for r_ in range(3):
        z = .58 + .29 * r_; filet(a + .2, y + d, z - .02, b - .2, y + d + .1, z, INOX); n = int((b - a - .8) / 1.05); [box(a + .5 + 1.05 * i, y + d - .05, z, a + 1.3 + 1.05 * i, y + d + .08, z + .12 + .07 * hsh(i, r_), pick([SKY, CORAL, SUN, PAPER, TEAL, LILAC], r_, i), .004, name="petit") for i in range(n)]
    for s in (-.5, .5): box(x + w / 2 + s - .08, y + d + .1, .7, x + w / 2 + s + .08, y + d + .3, .95, INOX, .006); box(x + w / 2 + s - .08, y + d + .1, .26, x + w / 2 + s + .08, y + d + .3, .38, INOX, .006)
def ecranPlombe(x, y0, y1):
    """Le paravent plombé, face à la table : plein en bas, vitré en haut ; le pupitre de commande est accroché derrière."""
    box(x, y0, 0, x + .8, y1, .85, WHITE, .015); box(x + .76, y0 + .5, .1, x + .87, y1 - .5, .75, m("#D9CFF3"), .01); box(x + .3, y0 + .2, .85, x + .5, y1 - .2, 1.42, GLASS, .01, glass=True); box(x + .1, y0, 1.4, x + .7, y1, 1.46, LILAC, .01); box(x + .1, y0, .83, x + .7, y1, .88, LILAC, .01)
    for a in (y0 + .15, (y0 + y1) / 2, y1 - .15): box(x + .2, a - .15, .85, x + .6, a + .15, 1.42, LILAC, .008)
    c = (y0 + y1) / 2 - 2.6; box(x - 1.9, c - 2.4, .8, x + .1, c + 2.4, .86, SHADE, .015); prof([(x - 1.6, .86), (x - .3, .86), (x - .3, .96), (x - 1.4, .9)], c - 1.8, c + 1.8, DARK, .008, axis="y"); [filet(x - 1.3, c - 1.4 + .9 * k, .915, x - .8, c - .9 + .9 * k, .945, [LED, SUN, CORAL, SCREEN][k]) for k in range(4)]
def tabliers(x, y):
    """Les tabliers plombés, au portant : on en met un avant d'entrer."""
    patere(x, y, 2); [box(x + 1.35 + 2.6 * k, y + .42, 1.02, x + 2.25 + 2.6 * k, y + .52, 1.1, WHITE, .004) for k in range(2)]
def bucky(x, y):
    """Le potter mural : la plaque où l'on appuie la poitrine, sa croix, son rail."""
    box(x + 2.2, y - .1, .02, x + 3.8, y + .5, 1.72, INOX, .015); box(x + .4, y + .4, .82, x + 5.6, y + 1.3, 1.42, WHITE, .035); box(x + .8, y + 1.25, .87, x + 5.2, y + 1.4, 1.37, DARK, .01); filet(x + .95, y + 1.36, .885, x + 5.05, y + 1.44, 1.355, m("#D9CFF3")); filet(x + 2.96, y + 1.42, .89, x + 3.04, y + 1.47, 1.35, CORAL); filet(x + 1.1, y + 1.42, 1.116, x + 4.9, y + 1.47, 1.124, CORAL)
    for s in (.2, 5.8): tube([(x + s, y + .8, 1.0), (x + s, y + 1.8, 1.0), (x + s, y + 1.8, 1.25), (x + s, y + .8, 1.25)], .014, STEEL, 7)
    [cyl(x + 3 + s, y + 3.0, 0, .012, .07, NAVY, verts=14, bevel=0, name="filet") for s in (-.9, .9)]
def vitre(x, y0, y1):
    """La cloison de la salle de commande : pleine à hauteur de table, vitrée au-dessus."""
    box(x, y0, 0, x + .9, y1, .78, m("#FFFDF8", .8), .015); box(x - .06, y0 - .06, 0, x + .96, y1, .1, m("#9CCFD8", .7), .01); box(x - .1, y0 - .1, .76, x + 1.0, y1, .82, LILAC, .012); box(x - .1, y0 - .1, 1.4, x + 1.0, y1, 1.47, NAVY, .015); n = 4
    for i in range(n + 1): b = y0 + .25 + (y1 - y0 - .5) * i / n; box(x + .1, b - .22, .8, x + .8, b + .22, 1.42, LILAC, .01)
    box(x + .35, y0 + .2, .8, x + .55, y1 - .1, 1.42, GLASS, 0, glass=True)
def pupitre(x, y0, y1):
    """Le pupitre de commande, contre la vitre : trois écrans, un clavier, le micro, l'arrêt d'urgence."""
    box(x + .1, y0, .7, x + 4.6, y1, .745, WOOD, .014); box(x + .4, y0 + .6, .3, x + .6, y1 - .6, .7, PALE, .008); [box(x + .5, b - .2, .02, x + 4.2, b + .2, .7, WHITE, .012) for b in (y0 + .7, y1 - .7)]; q = (y1 - y0) / 3
    for i in range(3):
        c = y0 + q * (i + .5); box(x + 1.0, c - 1.0, .745, x + 2.2, c + 1.0, .762, DARK, .008); box(x + 1.4, c - .2, .75, x + 1.7, c + .2, .9, GREY, .01); box(x + 1.3, c - 2.5, .84, x + 1.9, c + 2.5, 1.2, PEARL, .02); box(x + 1.86, c - 2.3, .865, x + 1.98, c + 2.3, 1.18, DARK, .006); filet(x + 1.92, c - 2.15, .88, x + 2.03, c + 2.15, 1.165, INKBLUE if i != 1 else SCREEN)
        if i == 1: [filet(x + 2.0, c - 1.8, 1.12 - .06 * k, x + 2.06, c + .6 + .4 * (k % 2), 1.135 - .06 * k, NAVY) for k in range(4)]
        else: cyl(1.02, c, x + 1.98, x + 2.06, .11, m("#9FB9CC"), "X", verts=22, bevel=0, name="filet"); cyl(1.02, c, x + 2.0, x + 2.09, .07, m("#E8F1F7") if i else m("#F2B8A0"), "X", verts=18, bevel=0, name="filet")
        box(x + 2.8, c - 1.7, .745, x + 3.8, c + 1.7, .763, WHITE, .008)
    cyl(x + 3.3, y0 + q, .745, .775, .05, SUN, verts=16, bevel=.005); cyl(x + 3.3, y0 + q, .775, .8, .034, CORAL, verts=14, bevel=.005); tube([(x + 3.2, y0 + 2 * q, .75), (x + 3.1, y0 + 2 * q, .9), (x + 3.5, y0 + 2 * q, .95)], .009, DARK, 6)
def mangeDebout(x, y):
    """La table haute de l'équipe : le planning, deux tasses, un talkie."""
    cyl(x, y, 0, .03, .2, DARK, verts=26, bevel=.01); cyl(x, y, .03, .98, .035, STEEL, verts=14); cyl(x, y, .97, 1.03, .3, WOOD, verts=40, bevel=.016); feuilles(x - 1.6, y - 1.2, 1.03); box(x + .9, y - 1.5, 1.03, x + 1.5, y - .8, 1.13, DARK, .01); cyl(x + 1.35, y - 1.3, 1.12, 1.19, .007, DARK, verts=6, bevel=0)
    for a, b, c in ((1.4, .9, CORAL), (.2, 1.8, SKY)): cyl(x + a, y + b, 1.03, 1.115, .036, c, verts=14, bevel=.006); cyl(x + a, y + b, 1.113, 1.117, .028, m("#6B4226"), verts=12, bevel=0, name="filet")
def tourner(objs, x, y, deg):
    """Tourne des objets autour d'un point du sol ; 90 : ce qui regardait le sud regarde l'est."""
    R_ = Matrix.Translation(W(x, y)) @ Matrix.Rotation(math.radians(deg), 4, "Z") @ Matrix.Translation(-W(x, y))
    for o in objs: o.matrix_world = R_ @ o.matrix_basis

# ---------------------------------------------------------------- les murs : épais, clairs, le dessus arrondi
LISSE = (46,) if KIT else (50, 112)                                  # les murs qui bordent un couloir au sud : une lisse de bois y court
def wall(x0, y0, x1, y1, gaps=(), th=1.6):
    ax = y0 == y1; a1 = x1 if ax else y1; f = y0 if ax else x0; u = u0 = (x0 if ax else y0) - th / 2; fac = th > 2; e = .16
    for g0, g1 in sorted([(c - w / 2, c + w / 2) for c, w in gaps]) + [(a1 + th / 2, 0)]:
        if g0 - u > .2:
            a, b, c, d = (u, f - th / 2, g0, f + th / 2) if ax else (f - th / 2, u, f + th / 2, g0)
            box(a, b, 0, c, d, WALL_H, m("#FFF3E0" if fac else "#FFFDF8", .8), .012, name="mur"); ea, eb = e if u == u0 else -.1, e if not g1 else -.1; box(*((a - ea, b - e, WALL_H, c + eb, d + e) if ax else (a - e, b - ea, WALL_H, c + e, d + eb)), WALL_H + CAP, NAVY, .022, name="tranche")      # la tranche s'arrête aux huisseries
            box(a - .1, b - .1, 0, c + .1, d + .1, .11, m("#E9A15B" if fac else "#9CCFD8", .7), .012, name="plinthe")
            if ax and y0 in LISSE and c - a > 3:
                box(a + .7, d - .1, .4, c - .7, d + .32, .475, WOOD, .018); [box(q - .2, d - .05, .37, q + .2, d + .2, .4, INOX, .006) for q in ([(a + c) / 2] if c - a < 9 else [a + 1.8, (a + c) / 2, c - 1.8])]
        u = g1
    for g, w in gaps:                                                # les huisseries, et le rail des portes au sol
        for q0, q1 in ((g - w / 2 - .5, g - w / 2 + .05), (g + w / 2 - .05, g + w / 2 + .5)):
            box(*((q0, f - th / 2 - .22, 0, q1, f + th / 2 + .22) if ax else (f - th / 2 - .22, q0, 0, f + th / 2 + .22, q1)), WALL_H + CAP + .025, SHADE, .012, name="huisserie")
        for e, z0, z1, c in ((.5, .001, .0035, m("#C3CDD6")), (.1, .003, .005, INOX)): box(*((g - w / 2, f - e, z0, g + w / 2, f + e) if ax else (f - e, g - w / 2, z0, f + e, g + w / 2)), z1, c, 0, name="filet")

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
        if hsh(i, 7) < .6: touffe(x, y, .16, GR2)
        else: ball(x, y, .06, .05, pick([WHITE, SUN, CORAL, LILAC], i), 1, 1, .7, name="ligne", sub=1)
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
        if hsh(i, 7) < .6: touffe(x, y, .16, GR2)
        else: ball(x, y, .06, .05, pick([WHITE, SUN, CORAL, LILAC], i), 1, 1, .7, name="ligne", sub=1)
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
    """Le totem des urgences : un socle, la croix, le mot, une flèche."""
    box(x - 1.7, y - 6.4, 0, x + 1.7, y + 6.4, .1, m("#C9BFB0", .9), .012); box(x - 1.3, y - 6, .09, x + 1.3, y + 6, 2.3, CORAL, .045); box(x - 1.32, y - 6.02, .1, x + 1.32, y + 6.02, .3, m("#D95F52"), .012); box(x + 1.2, y - 2.8, 1.55, x + 1.5, y + 2.8, 1.8, WHITE, .012); box(x + 1.2, y - 1.25, 1.4, x + 1.5, y + 1.25, 1.95, WHITE, .012); filet(x + 1.4, y - 1.4, 1.565, x + 1.53, y + 1.4, 1.785, WHITE)
    text("URGENCES", x + 1.4, y, 1.08, .19, WHITE, "E"); filet(x + 1.25, y - 4.4, .93, x + 1.36, y + 4.4, .95, WHITE); filet(x + 1.25, y - 2.2, .66, x + 1.38, y + 1.2, .72, WHITE); prof([(y - 2.0, .58), (y - 3.4, .69), (y - 2.0, .8)], x + 1.25, x + 1.38, WHITE, 0, name="filet")
def benchOut(x, y):
    """Un banc de lattes, sur deux piètements de fonte qui portent aussi le dossier."""
    for i in range(3): box(x - 2 + 1.5 * i, y - 8, .41, x - .8 + 1.5 * i, y + 8, .46, WOODD, .012)
    for z in (.58, .73): box(x - 3.15 - (z - .58) * 1.6, y - 8, z, x - 2.8 - (z - .58) * 1.6, y + 8, z + .11, WOODD, .012)
    for yy in (y - 6, y + 6):
        tube([(x + 1.9, yy, .02), (x + 1.7, yy, .3), (x + 1.9, yy, .39)], .03, DARK, 8); tube([(x - 1.9, yy, .02), (x - 1.7, yy, .3), (x - 2.3, yy, .42), (x - 2.95, yy, .64), (x - 3.25, yy, .83)], .028, DARK, 8); box(x - 2.2, yy - .25, .36, x + 2.1, yy + .25, .412, DARK, .01); [box(x + s - .5, yy - .4, 0, x + s + .5, yy + .4, .03, DARK, .008) for s in (-1.9, 1.9)]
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
VOLUMES, CREUX = {}, ("rideaux", "potelets", "ct", "mri", "xray")                         # ce qui peut cacher un visage ; ce qui se traverse entre ses montants
EMPREINTE = []                                                        # ce qu'occupe chaque objet, pour que plans.mjs vérifie que personne ne le traverse
def empreinte(salle):
    """Range la place de chaque objet de la salle (en unités de jeu ; les bras au-dessus des têtes n'encombrent pas), et dit lesquels se traversent."""
    bpy.context.view_layer.update(); L_ = []; VOL = VOLUMES.setdefault(salle, [])
    if any(t in CREUX for t, *_ in EMPREINTE): EMPREINTE[:] = [q for t, a, objs in EMPREINTE for q in ([(t, a, [o]) for o in objs] if t in CREUX else [(t, a, objs)])]
    for t, a, objs in EMPREINTE:
        l = []
        for o in objs:
            q = np.array([o.matrix_world @ Vector(c) for c in o.bound_box]) / U; q[:, 2] -= FL / U; c, d = q.min(0), q.max(0)
            if d[2] > 5 and sorted(d - c)[1] > .7 and (o.active_material or o.data.materials[0])["a"] == 1: VOL.append([t, *(round(float(v), 1) for v in (c[0], -d[1], c[2], d[0], -c[1], d[2]))])
        for o in objs:
            q = np.array([o.matrix_world @ Vector(c) for c in o.bound_box]); z = q[:, 2] / U - FL / U
            if z.min() < 13 and z.max() > 1: l.append((q[:, 0].min() / U, -q[:, 1].max() / U, z.min(), q[:, 0].max() / U, -q[:, 1].min() / U, z.max()))
        if l: L_.append((t, np.array(l)))
    for i, (t, A) in enumerate(L_):
        for u, B in L_[i + 1:]:
            p = np.minimum(A[:, None, 3:], B[None, :, 3:]) - np.maximum(A[:, None, :3], B[None, :, :3]); k = p.min(2).max()
            if k > .55: print("HEURT", salle, t, u, round(float(k), 2))
    EMPREINTE.clear(); return [[t, *(round(float(v), 1) for v in (*A[:, :2].min(0), *A[:, 3:5].max(0)))] for t, A in L_]
def pose(props):
    for p in props:
        t, a = p["t"], p["a"]
        if t == "floor":
            cls, x, y, w, d = a; box(x, y, 0, x + w, y + d, .121 if cls == "corridor" else .123, FLOORS[cls], 0, name="sol " + cls)
        else:
            avant = set(col_main.objects) | set(col_glass.objects); nom, _, face = t.partition("@"); globals()[nom](*a); neufs = [o for o in (*col_main.objects, *col_glass.objects) if o not in avant]
            if face: tourner(neufs, a[0], a[1], {"S": 0, "E": 90, "N": 180, "O": -90}[face])
            if KIT: EMPREINTE.append((t, a, [o for o in neufs if not o.name.startswith((*OUTSIDE, "filet", "petit"))]))
    for o in col_shade.objects: o.visible_camera = False
    for o in col_main.objects:
        if not o.name.startswith(OUTSIDE): o.location.z += FL
    for o in col_glass.objects: o.location.z += FL
MIROIR = Matrix(((0, -1, 0, 0), (-1, 0, 0, 0), (0, 0, 1, 0), (0, 0, 0, 1)))      # x et y du jeu échangés
def coucher():
    """La salle posée en travers : le fond à l'ouest, les portes à l'est. Les lettres, elles, se relisent à l'endroit."""
    bpy.context.view_layer.update()
    for c in (col_main, col_shade, col_glass):
        for o in c.objects: o.matrix_world = MIROIR @ o.matrix_world @ (Matrix.Diagonal((-1, 1, 1, 1)) if o.type == "FONT" else Matrix())
def vider():
    for c in (col_main, col_shade, col_glass):
        for o in list(c.objects): bpy.data.objects.remove(o)
    for d in (bpy.data.meshes, bpy.data.curves):
        for q in list(d):
            if not q.users: d.remove(q)

# ---------------------------------------------------------------- l'export du décor
# Un sommet, 20 octets : x, y (int16, 1/50 d'unité), z (int16, 1/400), motif (0 mat, 1 lumineux, 2 brillant, 4 damier, 5 lames,
# 6 dalles) et trait d'encre (0 non, 1 fin, 2 plein, 3 non : un sol, 4 plein, et posé comme un sol), normale int8 × 3 + taille du motif, couleur RVB + opacité, seconde
# couleur + épaisseur du morceau (1/32 d'unité).
def rgb(h): h = h.lstrip("#"); return [int(h[i:i + 2], 16) for i in (0, 2, 4)]
FLAT = ("chaussee", "trottoir", "ligne", "passage", "sol ", "aire")
VUE = np.array((1., -1., 1.))                                         # vers la caméra, en repère Blender ; elle ne tourne jamais
def decor():
    """Rend les sommets, les indices, les morceaux. Un morceau, à chaque détail : où il commence, ses faces vues de face, puis ses faces
    de dos qui font le trait. Le reste ne se verrait jamais : il n'est pas exporté."""
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); objs = []
    for o in list(col_main.objects) + list(col_glass.objects):
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        if not me.polygons: continue
        me.calc_loop_triangles(); objs.append((o, me, np.array(o.matrix_world)))      # un déterminant négatif : une salle couchée, dont les faces se retournent
    # Deux faces confondues : la plus petite avance d'un rien
    for _ in range(5):
        F = []
        for o, me, M in objs:
            V, T = sommets(me) @ M[:3, :3].T + M[:3, 3], triangles(me)[:, ::-1 if np.linalg.det(M[:3, :3]) < 0 else 1]; a = V[T]; n = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); mt = o.material_slots[0].material
            F.append((V / U, T[n @ VUE > 1e-9], mt["c"], (o.name.startswith(FLAT), mt["a"] < 1)))
        pousse = confondues(F)
        for i, n in pousse.items(): objs[i][2][:3, 3] += n * U
        print("  faces confondues", len(pousse))
        if not pousse: break
    cells = {}                                                        # de très loin, le décor perd ses détails mais garde ses formes : des boîtes dont les arêtes cassées portent le trait
    for (o, me, M), (e, niv) in zip(objs, niveaux([(q[1], 1) for q in objs], U, (0, .08, .08))):
        if np.linalg.det(M[:3, :3]) < 0: niv = [[q[:, ::-1] if getattr(q, "ndim", 0) == 3 else q for q in L_] for L_ in niv]
        mt = o.material_slots[0].material; flat = o.name.startswith(FLAT); dims = sorted(o.dimensions)
        ink = 3 if flat else 4 if o.name.startswith("socle") else 0 if mt["f"] == 1 or o.name.startswith(("texte", "filet")) else 2 if dims[1] > .1 else 1 if dims[1] > .022 else 0
        c0, c1 = rgb(mt["c"]), rgb(mt.get("c2", mt["c"])); size = round(mt.get("s", 0) * 100); N3 = np.linalg.inv(M[:3, :3]).T
        c = M @ np.array((*(sum((Vector(q) for q in o.bound_box), Vector()) / 8), 1))
        key = "glass" if mt["a"] < 1 else "sol" if flat and max(o.dimensions) > 12 else (int(c[0] / U // 80), int(-c[1] / U // 80))
        vb, ibs, _ = cells.setdefault(key, (bytearray(), [([], []) for _ in niv], 0)); seen = {}
        big = o.name.startswith(("chaussee", "trottoir", "bordure"))
        for j, L_ in enumerate(niv if not flat and mt["a"] == 1 else [niv[0]] * len(niv)):
            P3 = L_[0] * U @ M[:3, :3].T + M[:3, 3]; C3 = np.where(((G := np.cross(P3[:, 1] - P3[:, 0], P3[:, 2] - P3[:, 0])) @ VUE > 0)[:, None, None], L_[1], L_[3]) @ N3.T; C3 /= np.linalg.norm(C3, axis=2)[:, :, None] + 1e-12; G /= np.linalg.norm(G, axis=1)[:, None] + 1e-12
            for P, N, g in zip(P3.tolist(), C3.tolist(), G):
                face = g @ VUE > 1e-6
                if flat and g[2] < .5 and not big: continue
                if not face and (ink in (0, 3) or mt["a"] < 1): continue
                if not face and o.name.startswith("tranche") and g[2] < -.4: continue      # sous la tranche d'un mur, le trait serait plus fin qu'un pixel : des pointillés
                tri = []
                for p, n in zip(P, N):
                    k = (round(p[0] / U * 50), round(-p[1] / U * 50), round(p[2] / U * 400), round(n[0] * 127), round(-n[1] * 127), round(n[2] * 127))
                    if k not in seen: seen[k] = len(vb) // 20; vb += struct.pack("<hhhBB bbbB BBBB BBBB", *k[:3], mt["f"], ink, *k[3:], min(255, size), *c0, round(mt["a"] * 255), *c1, min(255, round(e * 32)))
                    tri.append(seen[k])
                if len(set(tri)) == 3: ibs[j][0 if face else 1].extend((tri[0], tri[2], tri[1]))
    for _, me, _ in objs: bpy.data.meshes.remove(me)
    raw, parts, v0, idx = bytearray(), [], 0, []
    for key, (vb, ibs, _) in cells.items():
        xs = [struct.unpack_from("<hhh", vb, i) for i in range(0, len(vb), 20)]
        bb = [min(q[0] for q in xs) / 50, min(q[1] for q in xs) / 50, max(q[0] for q in xs) / 50, max(q[1] for q in xs) / 50, max(q[2] for q in xs) / 400]; l = []
        for f, k in ibs:
            if l and (f, k) == ibs[len(l) - 1]: l.append(l[-1]); continue
            l.append([len(idx), len(f), len(k)]); idx += [v0 + i for i in f + k]
        parts.append({"n": key if isinstance(key, str) else "", "l": l, "b": bb}); v0 += len(vb) // 20; raw += vb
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

# ---------------------------------------------------------------- le mobilier des étages et des services
def tourne(x, y, face, f, *a):
    """Dessine f(x, y, ...), qui nous fait face (S), puis le tourne autour de (x, y) : E vers la droite, N vers le fond, O vers la gauche."""
    av = set(col_main.objects) | set(col_glass.objects); f(x, y, *a); q = {"S": 0, "E": 1, "N": 2, "O": 3}[face]
    if q:
        R_ = Matrix.Translation(W(x, y)) @ Matrix.Rotation(q * math.pi / 2, 4, "Z") @ Matrix.Translation(-W(x, y))
        for o in (set(col_main.objects) | set(col_glass.objects)) - av: o.matrix_basis = R_ @ o.matrix_basis
def cadre_mur(x0, x1, y, z0, z1, mt):
    """Un cadre au mur du fond ; un pan clair prolonge le mur jusqu'en haut du cadre."""
    box(x0 - .5, y - .33, .11, x1 + .5, y - .1, z1 + .06, PALE, .01); box(x0 - .6, y - .33, z1 + .05, x1 + .6, y + .06, z1 + .09, NAVY, .008); box(x0, y - .12, z0, x1, y + .14, z1, mt, .012)
def chaise(x, y, face="S"):
    """Une chaise, tournée d'un côté ou de l'autre."""
    tourne(x, y, face, chair)
def fauteuil_salon(x, y, face="S"):
    """Le fauteuil, tourné d'un côté ou de l'autre."""
    tourne(x, y, face, armchair)
def siege(x, y, face="S", c="#5BB7E5"):
    """Un siège de bureau : piètement en étoile, assise, dossier ; assise à 46 cm."""
    def f(x, y):
        a = m(c); pied(x, y, 2.0); cyl(x, y, .15, .4, .024, STEEL, verts=10); box(x - 2.1, y - 1.9, .39, x + 2.1, y + 2, .47, a, .04); box(x - .3, y - 2.5, .4, x + .3, y - 2.1, .72, GREY, .01); box(x - 1.9, y - 2.8, .56, x + 1.9, y - 2.3, .92, a, .05)
    tourne(x, y, face, f)
def tabouret_etage(x, y, c="#FFCB47"):
    """Le tabouret du visiteur, au chevet : une assise ronde sur trois pieds de bois ; assise à 46 cm."""
    for k in range(3): a = k * 2.094 + .5; tube([(x + math.cos(a) * .8, y + math.sin(a) * .8, .4), (x + math.cos(a) * 1.35, y + math.sin(a) * 1.35, .01)], .018, WOODD, 7)
    cyl(x, y, .39, .46, .15, m(c), verts=26, bevel=.025)
def tete_lit(x, c="#5B7FD6", scope=0, gaz=1):
    """La tête de lit murale, étroite : le panneau, la rampe lumineuse, les prises ; scope : l'écran de surveillance au-dessus de l'oreiller (centre à 1,20 m)."""
    y = 1.0; k = m(c); box(x - 5.4, y - .4, .28, x + 5.4, y + .15, 1.46 if scope else 1.06, PALE, .025); box(x - 5.5, y, .84, x + 5.5, y + .5, .97, k, .02)
    if gaz:
        for s, q in ((-4.6, MINT), (-3.4, SUN), (3.4, SKY)): cyl(x + s, .905, y + .45, y + .7, .04, WHITE, "Y", verts=14, bevel=.005); cyl(x + s, .905, y + .68, y + .78, .022, q, "Y", verts=10, bevel=0, name="petit")
        box(x + 4.1, y + .45, .865, x + 5.1, y + .56, .945, WHITE, .006)
    if not scope: box(x - 4.6, y + .05, 1.0, x + 4.6, y + .4, 1.05, WHITE, .012); filet(x - 4.4, y + .38, 1.008, x + 4.4, y + .43, 1.042, m("#FFF3C8", .5, 0, 1)); return
    box(x - .5, y, 1.1, x + .5, y + .5, 1.3, GREY, .01); box(x - 2.8, y + .4, .985, x + 2.8, y + 1.5, 1.43, PEARL, .03); box(x - 2.55, y + 1.45, 1.01, x + 2.55, y + 1.58, 1.4, DARK, .01); filet(x - 2.45, y + 1.5, 1.02, x + 2.45, y + 1.62, 1.385, INKBLUE)
    for z, q in ((1.1, SUN), (1.2, SKY), (1.3, CORAL)): cyl(z, y + 1, x + 2.78, x + 3, .026, q, "X", verts=10, bevel=0)
    tube([(x + 3, y + 1, 1.1), (x + 3.7, y + 1.2, 1.0), (x + 3.9, y + 1.6, .8), (x + 3.4, y + 2.1, .62)], .009, SKY, 6, "petit")
def rideau_lit(x, y0=1.2, y1=9.2):
    """Le rideau entre deux lits, replié contre le mur : une étoffe plissée sur sa tringle."""
    n = 13; voile([(x + (.28 if k % 2 else -.28), y0 + .5 + (y1 - y0 - 1) * k / (n - 1)) for k in range(n)], .16, 1.3, .02, m("#A8D8E8"), "voile"); tube([(x, y0, .02), (x, y0, 1.36), (x, y1, 1.36), (x, y1, .02)], .016, STEEL, 8); [box(x - .5, q - .4, 0, x + .5, q + .4, .03, GREY, .008) for q in (y0, y1)]
def chevet(x, y, k=0):
    """Un chevet étroit à roulettes ; dessus : des fleurs (0), un livre et des lunettes (1), un réveil et un verre (2), un ours (3), des dessins d'enfant (4)."""
    box(x, y, .06, x + 3, y + 3.6, .56, WHITE, .02); roulettes(x, y, 3, 3.6, .03, .07, .5); box(x - .1, y - .1, .55, x + 3.1, y + 3.8, .585, WOOD, .012); tiroir(x + .15, x + 2.85, y + 3.6, .39, .53, pick([SKY, MINT, SUN], x)); tiroir(x + .15, x + 2.85, y + 3.6, .09, .37, PALE)
    if k == 0:
        cyl(x + 1.5, y + 1.5, .585, .7, .04, SKY, verts=14, bevel=.01)
        for i in range(5): a = i * 1.26; fx, fy, z = x + 1.5 + math.cos(a) * .7, y + 1.5 + math.sin(a) * .7, .85 + .045 * (i % 2); tube([(x + 1.5, y + 1.5, .68), (fx, fy, z)], .007, TEAL2, 5, "tige"); ball(fx, fy, z, .045, [CORAL, SUN, LILAC, WHITE, CORAL][i], 1, 1, .75, name="petit")
    elif k == 1: box(x + .4, y + .8, .585, x + 2, y + 2.9, .615, CORAL, .005); box(x + .5, y + .9, .615, x + 2.1, y + 2.8, .645, SKY, .005); [anneau(x + 1.0 + .7 * i, y + 3.2, .6, .025, .006, DARK, u=12, v=5) for i in (0, 1)]
    elif k == 2: cyl(.68, y + 1.3, x + .6, x + 1.4, .075, SUN, "X", verts=18, bevel=.01); box(x + .5, y + .7, .74, x + 1.5, y + 1.9, .77, DARK, .006); cyl(x + 2.1, y + 2.6, .585, .69, .028, m("#D5F0FA", .2), verts=12, bevel=.004)
    elif k == 3: nounours(x + 1.5, y + 1.4, .58, .8)
    else: feuilles(x + .5, y + .8, .585); box(x + 1.9, y + 2.8, .585, x + 2.3, y + 3.5, .6, CORAL, .004); cube(x + 2.3, y + .8, .585, SKY, .5)
def pousse_seringues(x, y):
    """La tour de pousse-seringues : quatre pompes empilées sur une potence, deux poches en haut."""
    pied(x, y, 1.5); cyl(x, y, .15, 1.62, .022, STEEL, verts=10)
    for k in range(4):
        z = .5 + .185 * k; box(x - 1.3, y - .5, z, x + 1.3, y + .7, z + .155, PEARL, .015); filet(x - 1.1, y + .68, z + .06, x + .1, y + .76, z + .135, SCREEN); filet(x + .4, y + .68, z + .09, x + .9, y + .75, z + .12, [LED, SUN, LED, CORAL][k]); cyl(z + .035, y + .85, x - 1.1, x + .7, .017, WATER, "X", verts=10, bevel=0, name="petit"); cyl(z + .035, y + .85, x + .7, x + 1.2, .01, [CORAL, SKY, LILAC, SUN][k], "X", verts=8, bevel=0, name="petit")
    for s, c in ((-.8, "#CFF3FF"), (.8, "#FFE3B0")): box(x + s - .5, y - .2, 1.34, x + s + .5, y + .2, 1.56, m(c, .3), .02)
    tube([(x - .9, y, 1.6), (x + .9, y, 1.6)], .012, STEEL, 6)
def centrale(x, y):
    """La surveillance centrale : un bureau contre le mur de gauche, trois scopes tournés vers la salle ; l'infirmière y voit tous les lits. Occupe 5 sur 13."""
    box(x, y, .7, x + 5, y + 13, .75, WOOD, .014); [box(x + .3, y + a, .06, x + 4.2, y + a + 3.1, .7, WHITE, .015) for a in (.5, 9.4)]; [box(x + 4.15, y + a, z, x + 4.35, y + a + 2.6, z + .17, PALE, .008) for a in (.75, 9.65) for z in (.1, .3, .5)]
    for k in range(3):
        a = y + 2.4 + 4.1 * k; box(x + .9, a - .3, .75, x + 1.6, a + .3, .9, GREY, .01); box(x + .8, a - 1.9, .85, x + 1.6, a + 1.9, 1.18, PEARL, .02); box(x + 1.55, a - 1.75, .87, x + 1.68, a + 1.75, 1.16, DARK, .006); filet(x + 1.6, a - 1.65, .88, x + 1.74, a + 1.65, 1.15, INKBLUE)
        for j, c in enumerate((LED, SUN, SCREEN)): z = 1.1 - .08 * j; tube([(x + 1.76, a + q, z + h) for q, h in ((-1.5, 0), (-.7, 0), (-.5, .035), (-.3, -.02), (0, 0), (.7, 0), (.9, .035), (1.1, -.02), (1.5, 0))], .005, c, 4, "filet")
    box(x + 2.6, y + 5.2, .75, x + 3.7, y + 8.4, .768, WHITE, .008); feuilles(x + 2.8, y + 1.6, .75, 1.4, 1.8); cyl(x + 3.4, y + 10.8, .75, .84, .036, CORAL, verts=14, bevel=.006)
def velo_effort(x, y):
    """Le vélo d'épreuve d'effort de la cardiologie, tourné vers la droite : cadre, selle, guidon et son écran."""
    [box(x + a, y - 1.1, .02, x + a + .6, y + 1.1, .07, DARK, .01) for a in (-2.8, 2.6)]; tube([(x - 2.5, y, .06), (x + 2.9, y, .06)], .03, WHITE, 8); cyl(x + 1.4, .27, y - .4, y + .4, .21, CORAL, "Y", bevel=.02)
    tube([(x + 1.4, y, .4), (x + 2.2, y, .98)], .034, WHITE, 8); tube([(x, y, .1), (x - 1.0, y, .72)], .034, WHITE, 8); prof([(x - 2.2, .72), (x + .1, .72), (x + .2, .76), (x - 2.0, .82), (x - 2.3, .8)], y - .9, y + .9, DARK, .02, "y"); tube([(x + 2.2, y - 1.8, 1.04), (x + 2.1, y, 1.0), (x + 2.2, y + 1.8, 1.04)], .022, DARK, 8)
    box(x + 2.3, y - 1, 1.02, x + 2.6, y + 1, 1.22, PEARL, .012); cyl(x + .2, .27, y - 1.1, y + 1.1, .03, GREY, "Y", verts=10, bevel=0); [box(x + a - .5, y + s - .3, .27 + h, x + a + .5, y + s + .3, .3 + h, DARK, .006) for a, s, h in ((.6, 1.2, .12), (-.2, -1.2, -.13))]
def chariot_ecg(x, y):
    """Le chariot d'électrocardiogramme : l'appareil, son tracé qui sort, les fils de couleur au crochet."""
    box(x, y, .14, x + 4.6, y + 3.4, .2, SHADE, .012); roulettes(x, y, 4.6, 3.4, .045, .15, .5); [cyl(x + a, y + b, .18, .8, .02, STEEL, verts=8) for a in (.4, 4.2) for b in (.4, 3)]; box(x, y, .8, x + 4.6, y + 3.4, .84, WHITE, .012); box(x + .4, y + .5, .84, x + 3.4, y + 2.6, .95, PEARL, .02); filet(x + .6, y + 2.58, .86, x + 1.8, y + 2.66, .93, SCREEN); prof([(y + 2.62, .85), (y + 3.55, .85), (y + 3.6, .55), (y + 3.55, .55)], x + 2, x + 3.2, m("#FFE9EC"), 0, name="petit")
    tube([(x + 2.05, y + 3.63, .7), (x + 2.35, y + 3.63, .7), (x + 2.5, y + 3.63, .77), (x + 2.65, y + 3.63, .66), (x + 2.8, y + 3.63, .7), (x + 3.15, y + 3.63, .7)], .006, CORAL, 4, "filet"); box(x + .5, y + .4, .2, x + 4.1, y + 3, .42, SKY, .02)
    tube([(x + 4.2, y + .4, .84), (x + 4.2, y + .4, 1.3), (x + 3.2, y + .4, 1.34)], .014, STEEL, 7); [tube([(x + 3.3 + .22 * k, y + .4, 1.32), (x + 3.4 + .25 * k, y + .7, 1.1), (x + 3.2 + .1 * k, y + .9, .92)], .007, c, 5, "petit") for k, c in enumerate((CORAL, SUN, TEAL, SKY))]
def chariot_soins(x, y, c="#5BB7E5"):
    """Le chariot de pansements : quatre tiroirs, le plateau garni, le bac à aiguilles jaune. Occupe 5,4 sur 4."""
    a = m(c); box(x, y, .12, x + 5.4, y + 4, .84, WHITE, .02); roulettes(x, y, 5.4, 4, .045, .15, .6); [tiroir(x + .25, x + 5.15, y + 4, z, z + .15, a if k % 2 else PALE) for k, z in enumerate((.16, .33, .5, .67))]; box(x - .15, y - .15, .83, x + 5.55, y + 4.2, .87, SHADE, .012)
    flacon(x + .9, y + 1, .87, .035, .18, CORAL); flacon(x + 1.8, y + .8, .87, .03, .15, m("#CFF0FA", .3), SKY); [cyl(x + 3 + .9 * k, y + 1, .87, .95, .04, WHITE, verts=14, bevel=.01) for k in (0, 1)]; box(x + .6, y + 2.2, .87, x + 3.2, y + 3.6, .885, m("#7FCBB6"), .006); [box(x + 1 + .5 * k, y + 2.4, .885, x + 1.15 + .5 * k, y + 3.4, .894, INOX, 0, name="filet") for k in range(4)]; box(x + 3.9, y + 2.3, .87, x + 5, y + 3.4, 1.02, SUN, .014); box(x + 3.85, y + 2.25, 1.01, x + 5.05, y + 3.45, 1.05, CORAL, .01)
def poste_mobile(x, y, face="S"):
    """L'ordinateur sur roulettes, pour écrire au lit du malade : la colonne, la tablette, l'écran."""
    def f(x, y):
        pied(x, y, 2.0); cyl(x, y, .15, .95, .03, STEEL, verts=12); box(x - 2, y - .8, .93, x + 2, y + 1.6, .965, WHITE, .012); box(x - 1.5, y + .3, .965, x + 1.5, y + 1.2, .983, SHADE, .006); [filet(x - 1.35, y + .42 + .26 * k, .983, x + 1.35, y + .6 + .26 * k, .986, LINE) for k in range(3)]
        box(x - .3, y - .9, .95, x + .3, y - .5, 1.15, GREY, .01); box(x - 1.9, y - .75, 1.05, x + 1.9, y - .35, 1.36, PEARL, .02); filet(x - 1.7, y - .37, 1.08, x + 1.7, y - .29, 1.33, SCREEN); box(x - 1.3, y - .9, .5, x + 1.3, y + .9, .68, SKY, .02)
    tourne(x, y, face, f)
def deambulateur(x, y, face="S", c="#5BB7E5"):
    """Un déambulateur : deux cadres, la barre, les poignées, deux roues devant, un petit sac."""
    def f(x, y):
        a = m(c)
        for s in (-2.1, 2.1): tube([(x + s, y - 1.9, .03), (x + s, y - 1.5, .78), (x + s, y - 1.2, .84), (x + s, y + .5, .84), (x + s, y + .9, .78), (x + s * 1.05, y + 1.9, .07)], .018, STEEL, 8); tube([(x + s, y - 1.7, .4), (x + s * 1.02, y + 1.4, .4)], .014, STEEL, 7); tube([(x + s, y - 1.3, .845), (x + s, y + .1, .845)], .028, DARK, 8); cyl(x + s, y - 1.9, 0, .05, .022, RUBBER, verts=8, bevel=0); cyl(.06, y + 1.9, x + s * 1.05 - .2, x + s * 1.05 + .2, .06, a, "X", verts=14, bevel=.006)
        for z in (.42, .74): tube([(x - 2.1, y + 1.0 + (.74 - z), z), (x + 2.1, y + 1.0 + (.74 - z), z)], .017, a, 8)
        box(x - 1.5, y + 1.0, .46, x + 1.5, y + 1.9, .66, m("#FFE3B0"), .03)
    tourne(x, y, face, f)
def mural(x, y, w, z0, z1, k):
    """Une image au mur, sous cadre. k dit laquelle : montagne, mer, fleur, arbre, anatomie, bebe, mains, courbe, abc, calendrier, horaires."""
    c0 = {"montagne": "#CDEBF7", "mer": "#FFE2C2", "fleur": "#FFF3DC", "anatomie": "#FDFDFB", "bebe": "#FFE6EF", "mains": "#D8F2EE", "courbe": "#FDFDFB", "arbre": "#E9F5DA", "abc": "#FFF3C8", "calendrier": "#FDFDFB", "horaires": "#EAF4FA"}[k]
    cadre_mur(x, x + w, y, z0, z1, WOODD if k in ("montagne", "mer", "fleur", "arbre") else WHITE); Y = y + .2; filet(x + .25, y + .12, z0 + .025, x + w - .25, y + .18, z1 - .025, m(c0)); H_ = z1 - z0
    P = lambda l, c: prof([(x + w * a, z0 + H_ * b) for a, b in l], Y - .04, Y + .05, m(c), 0, "y", "filet")
    D_ = lambda a, b, r_, c: cyl(x + w * a, z0 + H_ * b, Y - .04, Y + .07, r_, m(c), "Y", verts=18, bevel=0, name="filet")
    B_ = lambda a, b, a1, b1, c: filet(x + w * a, Y - .04, z0 + H_ * b, x + w * a1, Y + .06, z0 + H_ * b1, m(c))
    if k == "montagne": D_(.76, .74, .05, "#FFD66B"); P([(.05, .08), (.36, .72), (.62, .08)], "#8FA9D8"); P([(.4, .08), (.66, .56), (.95, .08)], "#6F8CC4"); B_(.05, .06, .95, .18, "#7CC68D")
    elif k == "mer": D_(.5, .52, .075, "#FF9E6D"); B_(.05, .08, .95, .44, "#5BB7E5"); B_(.15, .3, .5, .33, "#BFEAF7"); B_(.45, .18, .85, .21, "#BFEAF7"); P([(.62, .42), (.86, .42), (.82, .34), (.66, .34)], "#D9704F"); P([(.73, .44), (.73, .78), (.86, .46)], "#FFFFFF")
    elif k == "fleur":
        for a, b, c in ((.3, .6, "#F4796B"), (.68, .68, "#B7A3E8"), (.5, .42, "#FFCB47")): B_(a - .015, .1, a + .015, b, "#4E9F5B"); [D_(a + .36 / w * math.cos(q * 1.257), b + .036 / H_ * math.sin(q * 1.257), .03, c) for q in range(5)]; D_(a, b, .022, "#FFF3C8")
    elif k == "arbre": B_(.46, .1, .54, .5, "#A9764A"); [D_(a, b, r_, c) for a, b, r_, c in ((.5, .66, .12, "#7CC68D"), (.32, .56, .08, "#8DBF6A"), (.68, .56, .08, "#5FB07A"))]; D_(.4, .68, .018, "#F4796B"); D_(.6, .6, .018, "#F4796B")
    elif k == "anatomie": D_(.45, .84, .045, "#F2B8A0"); B_(.31, .38, .59, .74, "#F2B8A0"); B_(.17, .4, .27, .72, "#F2B8A0"); B_(.63, .4, .73, .72, "#F2B8A0"); B_(.33, .08, .43, .38, "#F2B8A0"); B_(.47, .08, .57, .38, "#F2B8A0"); D_(.38, .62, .02, "#5BB7E5"); D_(.52, .62, .02, "#5BB7E5"); D_(.46, .53, .018, "#E5484D"); [B_(.8, .25 + .15 * q, .94, .28 + .15 * q, "#34507A") for q in range(4)]
    elif k == "bebe": D_(.5, .56, .1, "#FFD9C2"); D_(.42, .58, .012, "#2B3D54"); D_(.58, .58, .012, "#2B3D54"); B_(.45, .43, .55, .46, "#E5788A"); D_(.5, .82, .022, "#C98F5A"); D_(.2, .22, .025, "#F28FB1"); D_(.8, .22, .025, "#5BB7E5")
    elif k == "mains": P([(.5, .86), (.34, .56), (.42, .42), (.58, .42), (.66, .56)], "#5BB7E5"); [B_(.18, .14 + .1 * q, .82 - .15 * q, .18 + .1 * q, "#2F9A92") for q in (0, 1)]
    elif k == "courbe": [B_(.08, .14 + .72 * q, .92, .16 + .72 * q, "#DCE4EC") for q in (0, 1)]; tube([(x + w * a, Y + .05, z0 + H_ * b) for a, b in ((.08, .5), (.3, .5), (.36, .6), (.42, .2), (.5, .86), (.56, .42), (.62, .5), (.92, .5))], .01, CORAL, 5, "filet")
    elif k == "abc":
        for q, (s, c) in enumerate((("A", CORAL), ("B", SKY), ("C", TEAL))): text(s, x + w * (.2 + .3 * q), Y, z0 + H_ * .5, H_ * .62, c)
    elif k == "calendrier": B_(.04, .76, .96, .95, "#F4796B"); text("22", x + w * .27, Y + .02, z0 + H_ * .4, H_ * .42, DARK); [B_(.54 + .1 * i, .14 + .14 * j, .61 + .1 * i, .23 + .14 * j, "#FFCB47" if (i, j) == (1, 2) else "#DCE4EC") for i in range(4) for j in range(4)]
    else:
        for q in range(4): B_(.08, .14 + .19 * q, .3, .24 + .19 * q, ["#5BB7E5", "#8FDCB8", "#FFCB47", "#F4796B"][q]); B_(.36, .17 + .19 * q, .9 - .08 * (q % 2), .21 + .19 * q, "#5B6B7D")
def pendule(x, y, z=1.05):
    """Une grande horloge, facile à lire."""
    box(x - 2.4, y - .33, .11, x + 2.4, y - .1, z + .26, PALE, .01); box(x - 2.5, y - .33, z + .25, x + 2.5, y + .06, z + .29, NAVY, .008); cyl(x, z, y - .1, y + .2, .2, WHITE, "Y", verts=36, bevel=.01); anneau(x, y + .2, z, .195, .015, TEAL, "Y", 30, 6); filet(x - .1, y + .18, z - .01, x + .1, y + .26, z + .13, DARK); filet(x - .1, y + .18, z - .012, x + .9, y + .26, z + .012, DARK); [cyl(x + 1.55 * math.sin(k * math.pi / 2), z + .155 * math.cos(k * math.pi / 2), y + .19, y + .25, .013, DARK, "Y", verts=8, bevel=0, name="filet") for k in range(4)]
def frise(y0, y1, l="points", x=.78):
    """Un décor peint sur le mur de gauche, sous la tranche : points, fleurs, cœurs ou animaux."""
    n = max(2, round((y1 - y0) / 5)); X = x + .24      # à un dixième du mur (.9) : plus près, un téléphone les confond
    def rond(y, z, r_, c, e=0): cyl(z, y, x, X + e, r_, m(c), "X", verts=16, bevel=0, name="filet")
    for i in range(n):
        y = y0 + (i + .5) * (y1 - y0) / n; c = ["#F4796B", "#FFCB47", "#5BB7E5", "#8FDCB8", "#B7A3E8"][i % 5]
        if l == "points": rond(y, .36 + .07 * (i % 2), .12, c); rond(y + 1.9, .28 + .2 * (i % 2), .05, ["#FFCB47", "#5BB7E5", "#8FDCB8"][i % 3])
        elif l == "fleurs": filet(x, y - .12, .14, X - .04, y + .12, .36, m("#6CC58A")); [rond(y + math.cos(q * 1.257) * .75, .42 + math.sin(q * 1.257) * .075, .055, c) for q in range(5)]; rond(y, .42, .035, "#FFF3C8", .05)
        elif l == "coeurs": rond(y - .5, .42, .07, c); rond(y + .5, .42, .07, c); rond(y, .36, .065, c); rond(y, .3, .035, c)
        else:                                                              # un chat, un lapin : une tête, deux oreilles, des yeux, un nez
            rond(y, .33, .15, c); [filet(x, y + s * .95 - (.32 if i % 2 else .22), .42, X, y + s * .95 + (.32 if i % 2 else .22), .52 if i % 2 else .6, m(c)) for s in (-1, 1)]; [rond(y + s * .55, .36, .02, "#2B3D54", .05) for s in (-1, 1)]; rond(y, .3, .018, "#2B3D54", .05)
def fresque(x, y, w):
    """La fresque de la pédiatrie : la savane découpée dans du bois, contre le mur du fond ; une girafe, un arbre, un soleil, un éléphant."""
    V1, V2, J, G_, T_ = m("#7CC68D"), m("#5FB07A"), m("#FFD66B"), m("#A9BBD6"), m("#C98F5A"); av = set(col_main.objects); box(x, y - .3, .1, x + w, y + .1, .95, m("#CDEBF7"), .015); box(x - .1, y - .33, .94, x + w + .1, y + .15, .98, NAVY, .01)
    prof([(x + .2, .12), (x + w - .2, .12), (x + w - .2, .4), (x + w * .75, .5), (x + w * .45, .36), (x + w * .2, .48), (x + .2, .4)], y + .05, y + .28, V1, 0, "y", "filet"); cyl(x + w * .5, .74, y + .05, y + .22, .12, J, "Y", verts=26, bevel=0, name="filet")
    a = x + w * .82; box(a - .35, y + .1, .3, a + .35, y + .5, .9, m("#A9764A"), .01); [ball(a + p, y + .3, z, r_, c, 1, .35, .85) for p, z, r_, c in ((0, 1.08, .25, V2), (-1.7, .98, .17, V1), (1.6, .98, .17, V1))]
    a = x + w * .2; box(a - 1.4, y + .3, .52, a + .9, y + .7, .78, J, .03); [box(a + q - .2, y + .3, .14, a + q + .2, y + .7, .55, J, .012) for q in (-1.1, .6)]; box(a + .4, y + .3, .7, a + .95, y + .7, 1.26, J, .02); box(a + .4, y + .25, 1.2, a + 1.9, y + .75, 1.36, J, .03); [cyl(a + q, z, y + .68, y + .76, .035, T_, "Y", verts=9, bevel=0, name="filet") for q, z in ((-1, .7), (-.3, .6), (.3, .7), (.65, .9), (.65, 1.06))]; cyl(a + 1.35, 1.3, y + .7, y + .82, .018, DARK, "Y", verts=8, bevel=0, name="filet"); [cyl(a + .6 + .4 * q, y + .5, 1.35, 1.43, .015, T_, verts=8, bevel=0, name="petit") for q in (0, 1)]
    a = x + w * .47; ball(a, y + .5, .42, .25, G_, 1.2, .3, .85); ball(a + 2.6, y + .55, .5, .16, G_, 1, .35, 1); ball(a + 2, y + .75, .5, .1, m("#8FA5C6"), .8, .3, 1.1); [box(a + q - .4, y + .35, .13, a + q + .4, y + .75, .3, G_, .02) for q in (-1.7, 1.2)]; tube([(a + 3.6, y + .6, .48), (a + 4.2, y + .6, .38), (a + 4.3, y + .6, .24), (a + 4.8, y + .6, .2)], [.05, .045, .035, .028], G_, 8); cyl(a + 3, .56, y + .95, y + 1.12, .018, DARK, "Y", verts=8, bevel=0, name="filet")
    for o in set(col_main.objects) - av: o.location.z += .36                # au-dessus du meuble à jouets
    box(x, y - .3, .1, x + w, y + .1, .5, V2, .015)
def tipi(x, y):
    """Une petite tente de lecture : la toile claire, l'entrée ouverte vers nous, un coussin et un ours dedans. Occupe 7,4 sur 6,6."""
    A = [(x - 3.6, y - 3.2), (x + 3.6, y - 3.2), (x + 3.6, y + 3.2), (x - 3.6, y + 3.2)]
    def pan(p, q, h, c):
        """Un pan de toile : de p à q au sol, h à la pointe ; épais d'un centimètre et demi vers l'intérieur."""
        bm = bmesh.new(); k = (W(x, y, .3) - (p + q) / 2).normalized() * .03; a, b = [bm.verts.new(v) for v in (p, q, h)], [bm.verts.new(v + k) for v in (p, q, h - Vector((0, 0, .03)))]
        bm.faces.new(a); bm.faces.new(b[::-1]); [bm.faces.new((a[i], b[i], b[(i + 1) % 3], a[(i + 1) % 3])) for i in range(3)]; bmesh.ops.recalc_face_normals(bm, faces=bm.faces); finish(bm, c, "toile", smooth=False)
    t = W(x, y, 1.02); C1, C2 = m("#FFF1D6"), m("#FFD9A0"); Q = [W(*p, .01) for p in A]; pan(Q[0], Q[1], t, C2); pan(Q[1], Q[2], t, C1); pan(Q[3], Q[0], t, C2); c = (Q[2] + Q[3]) / 2; pan(Q[2], Q[2].lerp(c, .5), t, C1); pan(Q[3].lerp(c, .5), Q[3], t, C1)
    for a, b in A: tube([(a, b, .01), (x + (x - a) * .1, y + (y - b) * .1, 1.13)], .016, WOODD, 7)
    cyl(x, y + .4, .01, .1, .2, CORAL, verts=26, bevel=.04); nounours(x - .3, y - .6, .1, .8)
def chevalet(x, y):
    """Un chevalet d'enfant : la feuille, un soleil et une maison peints, les pots de couleur."""
    [tube([(x + s * 1.9, y + .6, .01), (x + s * 1.5, y - .3, 1.05)], .018, WOODD, 7) for s in (-1, 1)]; tube([(x, y - 1.8, .01), (x, y - .4, 1.0)], .018, WOODD, 7); prof([(y + .28, .4), (y + .42, .4), (y - .12, 1.0), (y - .26, 1.0)], x - 2, x + 2, WHITE, .01); f = lambda z: y + .42 - .9 * (z - .4)
    for a, b, z0, z1, c in ((-1.7, 1.7, .44, .5, MINT), (-1.2, .2, .5, .68, CORAL), (.7, 1.5, .84, .93, SUN), (-.7, -.3, .5, .59, WOODD)): prof([(f(z0) - .05, z0), (f(z0) + (.12 if c is WOODD else .08), z0), (f(z1) + (.12 if c is WOODD else .08), z1), (f(z1) - .05, z1)], x + a, x + b, c, 0, name="filet")
    prof([(x - 1.4, .68), (x + .4, .68), (x - .5, .8)], y + .02, y + .28, m("#5B7FD6"), 0, "y", "filet"); box(x - 2, y + .3, .34, x + 2, y + 1.2, .38, WOOD, .008); [cyl(x - 1.3 + 1.3 * k, y + .8, .38, .46, .035, c, verts=12, bevel=.005) for k, c in enumerate((CORAL, SKY, SUN))]
def bercelonnette(x, y):
    """Le berceau de maternité, étroit : le bac transparent sur son meuble, le nouveau-né emmailloté, sa carte. Occupe 4,2 sur 6,8."""
    PK = pick([m("#FFC4D8"), m("#BFE0F5"), m("#FFE3B0")], x); box(x - 1.9, y - 3, .14, x + 1.9, y + 3, .44, WHITE, .025); roulettes(x - 1.9, y - 3, 3.8, 6, .045, .16, .5); tiroir(x - 1.6, x + 1.6, y + 3.02, .19, .4, PK); [tube([(x + s * 1.6, y + q, .42), (x + s * 1.6, y + q, .54)], .016, STEEL, 7) for s in (-1, 1) for q in (-2.6, 2.6)]
    box(x - 2.1, y - 3.3, .52, x + 2.1, y + 3.3, .555, WHITE, .01); box(x - 1.8, y - 3, .54, x + 1.8, y + 3, .61, WHITE, .03); ball(x, y + .7, .64, .11, PK, 1.05, 1.9, .62); ball(x, y - 1.7, .665, .085, m("#F5C6A5")); ball(x, y - 1.95, .69, .078, PK, 1.05, .9, .9)
    for a in ((x - 2.1, y - 3.3, x - 1.9, y + 3.3), (x + 1.9, y - 3.3, x + 2.1, y + 3.3), (x - 2.1, y - 3.3, x + 2.1, y - 3.1), (x - 2.1, y + 3.1, x + 2.1, y + 3.3)): box(a[0], a[1], .55, a[2], a[3], .8, GLASS, .008, glass=True); box(a[0] - .04, a[1] - .04, .792, a[2] + .04, a[3] + .04, .812, m("#DDF4FB", .3), .006)
    box(x - .9, y + 3.28, .64, x + .9, y + 3.42, .76, WHITE, .006); filet(x - .6, y + 3.4, .68, x + .6, y + 3.46, .72, CORAL)
def table_langer(x, y):
    """La table à langer contre le mur de gauche : le matelas bordé, la baignoire de bébé, des langes rangés dessous. Occupe 5,2 sur 14."""
    PK = m("#FFC4D8"); box(x, y, .06, x + 5, y + 14, .12, SHADE, .012); [box(x + .1, y + a, .1, x + 4.9, y + a + .3, .84, WHITE, .012) for a in (0, 4.6, 9.2, 13.7)]; box(x + .1, y + .1, .44, x + 4.9, y + 13.9, .475, WHITE, .008); box(x, y, .82, x + 5.2, y + 14, .87, WOOD, .014)
    box(x + .5, y + .5, .87, x + 4.8, y + 7.2, .91, m("#FFDDE8"), .03); box(x + .3, y + .3, .87, x + 1.1, y + 7.4, .99, PK, .02); box(x + 4.2, y + .3, .87, x + 5, y + 7.4, .97, PK, .02); box(x + 1.5, y + .9, .905, x + 3.8, y + 2.6, .95, WHITE, .03)
    box(x + .6, y + 8.2, .87, x + 4.8, y + 13.2, 1.03, m("#BFE6F5"), .05); filet(x + 1.0, y + 8.6, 1.03, x + 4.4, y + 12.8, 1.034, WATER); ball(x + 2.6, y + 11.4, 1.055, .05, SUN); ball(x + 2.6, y + 11.0, 1.1, .03, SUN, name="petit"); filet(x + 2.45, y + 11.25, 1.09, x + 2.75, y + 11.45, 1.105, CORAL)
    for i in range(3):
        for j, z in enumerate((.12, .475)): a = y + .7 + 4.6 * i; box(x + .8, a, z, x + 4.95, a + 3.5, z + .24, [WHITE, PK, SKY, MINT, SUN, WHITE][i + 3 * j], .02); filet(x + 4.93, a + 1, z + .08, x + 5, a + 2.5, z + .16, PAPER)
def escalier_reeduc(x, y):
    """L'escalier d'entraînement : des marches qui montent, un palier, des marches qui descendent, deux rampes. Occupe 12 sur 6."""
    H_ = (.12, .24, .36, .24, .12); X_ = (0, 2, 4, 8, 10, 12)
    for i in range(5): box(x + X_[i], y, .01, x + X_[i + 1], y + 6, H_[i], WOOD, .012); box(x + X_[i] + .2, y + .5, H_[i] - .004, x + X_[i + 1] - .2, y + 5.5, H_[i] + .008, m("#5BA7CF"), .004)
    for b in (y + .3, y + 5.7):
        [cyl(x + a, b, 0, h, .02, STEEL, verts=8) for a, h in ((.3, .78), (4.2, 1.02), (7.8, 1.02), (11.7, .78))]; tube([(x + .1, b, .78), (x + .5, b, .8), (x + 4.2, b, 1.03), (x + 7.8, b, 1.03), (x + 11.5, b, .8), (x + 11.9, b, .78)], .024, WOODD, 8)
def miroir(x, y, w=8):
    """Le grand miroir au bout des barres : on s'y voit marcher."""
    cadre_mur(x, x + w, y, .16, 1.42, WOODD); filet(x + .3, y + .12, .19, x + w - .3, y + .19, 1.39, m("#CFE9F5", .1, .2)); [prof([(x + a, .19), (x + a + .8, .19), (x + a + 3.4, 1.39), (x + a + 2.6, 1.39)], y + .15, y + .22, m("#EAF7FD", .1), 0, "y", "filet") for a in (.8, 2.6)]
def paillasse(x, y, w, d=7):
    """L'îlot du laboratoire : on y travaille des deux côtés ; tiroirs, un évier au bout, une étagère basse vitrée au milieu."""
    LL = m("#B7A3E8"); box(x + .4, y + .8, 0, x + w - .4, y + d - .8, .1, DARK, .008); box(x + .2, y + .6, .08, x + w - .2, y + d - .6, .78, WHITE, .015); box(x, y, .77, x + w, y + d, .82, m("#EEF2F7", .35), .014); n = round(w / 4)
    for i in range(n): a, b = x + (i + .06) * w / n, x + (i + .94) * w / n; [tiroir(a, b, y + d - .55, z, z + h, LL if (i + j) % 3 == 0 else PALE) for j, (z, h) in enumerate(((.12, .4), (.55, .18)))]
    [box(x + a, y + d / 2 - .25, .82, x + a + .3, y + d / 2 + .25, 1.02, STEEL, .006) for a in (.6, w - 5.6)]; box(x + .4, y + d / 2 - .8, 1.02, x + w - 5.1, y + d / 2 + .8, 1.045, WATER, .006)
    [flacon(x + 1.3 + 1.25 * i, y + d / 2 + .1 * (i % 2), 1.045, .036, .15 + .04 * (i % 3), pick([CORAL, SKY, SUN, MINT, LILAC], i, x), WHITE) for i in range(int((w - 6.6) / 1.25))]
    a, b = x + w - 2.6, y + d / 2; box(a - 1.7, b - 1.9, .8, a + 1.7, b + 1.9, .828, STEEL, .008); filet(a - 1.4, b - 1.6, .828, a + 1.4, b + 1.6, .83, m("#8798A8", .5)); tube([(a - 1.4, b, .83), (a - 1.4, b, 1.0), (a - 1, b, 1.06), (a - .3, b, 1.04), (a - .2, b, .98)], .015, STEEL, 7)
def centrifugeuse(x, y, z=.82):
    """Une centrifugeuse : la cuve ronde, le couvercle vitré, le cadran."""
    box(x - 1.9, y - 1.7, z, x + 1.9, y + 1.4, z + .17, PEARL, .03); cyl(x, y - .1, z + .16, z + .2, .14, GREY, verts=26, bevel=.01); cyl(x, y - .1, z + .2, z + .215, .115, WATER, verts=24, bevel=0, name="filet"); [ball(x + .7 * math.cos(k * 1.05), y - .1 + .7 * math.sin(k * 1.05), z + .217, .018, CORAL, name="filet") for k in range(6)]; filet(x - 1.4, y + 1.38, z + .05, x + .1, y + 1.46, z + .13, SCREEN); filet(x + .8, y + 1.38, z + .07, x + 1.3, y + 1.46, z + .11, LED)
def tubes(x, y, z=.82, n=5):
    """Un portoir de tubes, à la hauteur que l'on veut."""
    portoir(x, y, z, n)
def ecran(x, y, h, face="S"):
    """Un poste informatique, posé sur ce que l'on veut."""
    screen(x, y, h, face)
def loupe(x, y, face="S"):
    """Un microscope sur l'îlot ; il regarde celui qui s'y assoit."""
    tourne(x, y, face, micro)
def hotte(x, y):
    """Le poste de sécurité microbiologique : on y ouvre les prélèvements derrière la vitre. Occupe 9 sur 6."""
    box(x + .3, y + .3, 0, x + 8.7, y + 5.6, .74, SHADE, .02); box(x, y, .72, x + 9, y + 6, .8, STEEL, .012); box(x, y, .8, x + 9, y + 1.2, 1.5, PEARL, .015); [box(x + a, y, .8, x + a + .5, y + 5.6, 1.5, PEARL, .015) for a in (0, 8.5)]; box(x, y, 1.3, x + 9, y + 5.6, 1.62, PEARL, .03); box(x + .5, y + 5.2, .98, x + 8.5, y + 5.4, 1.32, GLASS, 0, glass=True); filet(x + .8, y + 5.55, 1.4, x + 5, y + 5.68, 1.52, LILAC); filet(x + 6, y + 5.55, 1.42, x + 8, y + 5.68, 1.5, LED); filet(x + .6, y + 1.15, 1.2, x + 8.4, y + 1.3, 1.26, m("#DCEBFF", .4, 0, 1)); tubes(x + 3, y + 3.2, .8, 4); [cyl(x + 6 + 1.1 * k, y + 3.4, .8, .815, .045, [CORAL, SUN][k], verts=16, bevel=0) for k in (0, 1)]
def pneumatique(x, y):
    """L'arrivée du pneumatique, au mur de gauche : le tube, la cartouche qui tombe dans le bac. Occupe 3 sur 5."""
    box(x, y, .3, x + 2.4, y + 5, .62, WHITE, .02); box(x + 2.3, y + .5, .34, x + 2.9, y + 4.5, .46, SKY, .015); cyl(x + 1.2, y + 1.4, .6, 1.0, .07, WATER, verts=16, bevel=0); [cyl(x + 1.2, y + 1.4, z, z + .03, .08, STEEL, verts=16, bevel=.004) for z in (.62, .8, .98)]; filet(x + 2.38, y + 1, .5, x + 2.46, y + 2.4, .57, SCREEN); cyl(.44, y + 2.8, x + 1.8, x + 3.0, .05, CORAL, "X", verts=12, bevel=.01)
def croix_pharma(x, y):
    """L'enseigne : une croix verte allumée."""
    G_ = m("#3FB56B", .5, 0, 1); box(x - 2.6, y - .33, .11, x + 2.6, y - .1, 1.4, PALE, .01); box(x - 2.7, y - .33, 1.39, x + 2.7, y + .06, 1.43, NAVY, .008); box(x - 1.9, y - .12, .96, x + 1.9, y + .3, 1.1, G_, .012); box(x - .7, y - .12, .84, x + .7, y + .3, 1.22, G_, .012); filet(x - .3, y + .28, .9, x + .3, y + .36, 1.16, WHITE); filet(x - 1.4, y + .28, 1.01, x + 1.4, y + .36, 1.05, WHITE)
def armoire_tiroirs(x, y, w):
    """Les tiroirs de la pharmacie : des dizaines de casiers étiquetés, un par médicament."""
    box(x + .3, y + .2, 0, x + w - .3, y + 3.3, .08, DARK, .008); box(x, y, .06, x + w, y + 3.6, 1.42, WHITE, .02); n = round(w / 1.8)
    for j in range(7):
        for i in range(n): a, b, z = x + .3 + i * (w - .6) / n, x + .3 + (i + .9) * (w - .6) / n, .12 + .18 * j; box(a, y + 3.5, z, b, y + 3.75, z + .15, pick([MINT, SKY, PALE, PALE, SUN, CORAL], i, j), .006); filet(a + .25, y + 3.74, z + .08, b - .25, y + 3.8, z + .125, PAPER)
def bacs_retrait(x, y, z=1.02):
    """Les ordonnances prêtes : trois bacs et leurs boîtes."""
    for k, c in enumerate((SKY, SUN, CORAL)): a = x + 2.2 * k; box(a, y, z, a + 2, y + 2.4, z + .11, c, .012); [box(a + .3 + .75 * j, y + .4, z + .06, a + .9 + .75 * j, y + 1.9, z + .18, WHITE if j else MINT, .006) for j in (0, 1)]
def cartons(x, y, n=6):
    """Une palette de cartons qui vient d'arriver. Occupe 7 sur 7."""
    [box(x + a, y, .02, x + a + 1.2, y + 7, .08, WOODD, .006) for a in (0, 2.9, 5.8)]; box(x, y, .08, x + 7, y + 7, .12, WOOD, .008)
    for i, (a, b, z, s) in enumerate([(.2, .2, .12, 3.2), (3.6, .3, .12, 3.1), (.3, 3.7, .12, 3.1), (3.6, 3.7, .12, 3.2), (.5, .6, .4, 2.9), (3.5, 1.8, .4, 3.0)][:n]): c = [CARD, m("#CFA573"), m("#E3C197")][i % 3]; h = z + (.27 if i < 4 else .24); box(x + a, y + b, z, x + a + s, y + b + s, h, c, .012); filet(x + a + s / 2 - .25, y + b, h, x + a + s / 2 + .25, y + b + s, h + .003, m("#EBCFA6")); filet(x + a + .5, y + b + s, z + .08, x + a + 1.6, y + b + s + .05, z + .17, PAPER)
def rayon(x, y, w, d=4, k=0):
    """Un rayonnage bas, que l'on voit par-dessus : linge plié (0), livres (1), dossiers (2), boîtes stériles (3), jeux (4) ; le dessus sert aussi."""
    al = w >= d; n = max(2, round(max(w, d) / 4.4)); L_, P_ = (w, d) if al else (d, w)
    def b(u0, p0, z0, u1, p1, z1, c, bv=.01, fil=False): q = (x + u0, y + p0, z0, x + u1, y + p1, z1) if al else (x + p0, y + u0, z0, x + p1, y + u1, z1); return filet(*q, c) if fil else box(*q, c, bv)
    b(.2, .2, 0, L_ - .2, P_ - .2, .06, DARK); b(0, 0, .72, L_, P_, .755, WOOD, .008); [b(0, 0, z, L_, P_, z + .035, WHITE, .008) for z in (.05, .38)]; [b(max(0, i * L_ / n - .12), .02, .06, min(L_, i * L_ / n + .12), P_ - .02, .73, WHITE, .008) for i in range(n + 1)]; b(.05, .05, .06, L_ - .05, .2, .73, SHADE, 0)
    for i in range(n):
        for j, z in enumerate((.085, .415)):
            u, U_ = i * L_ / n + .35, (i + 1) * L_ / n - .35; h = hsh(i, j, x, y)
            if k == 0: [b(u, .5, z + .07 * q, U_, P_ - .3, z + .06 + .07 * q, [WHITE, m("#BFD8F2"), WHITE, MINT][(q + i + j) % 4], .02) for q in range(2 + int(h * 2.4))]
            elif k in (1, 2):
                t, q = u, 0
                while t < U_ - .4:
                    g = .35 + .25 * hsh(q, i, j, x) if k == 1 else .6; hh = .2 + .07 * hsh(j, q, i) if k == 1 else .25; e = min(U_, t + g); b(t, .6, z, e, P_ - .35, z + hh, pick([CORAL, SKY, SUN, TEAL, LILAC, MINT] if k == 1 else [SKY, SHADE, SKY, SUN], q, i, j, x), .005)
                    if k == 2 and e - t > .3: b(t + .1, P_ - .4, z + hh * .55, e - .1, P_ - .3, z + hh * .8, PAPER, 0, True)
                    t += g + .05; q += 1
            elif k == 3: b(u, .5, z, U_, P_ - .25, z + .2, [m("#A9D8F5"), MINT][(i + j) % 2], .012); b(u + .5, P_ - .3, z + .06, U_ - .5, P_ - .2, z + .13, PAPER, 0, True)
            else: b(u, .5, z, U_, P_ - .25, z + .13 + .1 * h, pick([CORAL, SUN, SKY, LILAC], i, j), .015); b(u + .3, .8, z + .2, U_ - .4, P_ - .6, z + .27, pick([MINT, SUN, CORAL], j, i), .012)
def plante_pot(x, y, z=0, s=1.0):
    """Une petite plante, à poser."""
    cyl(x, y, z, z + .13 * s, .08 * s, pick([WHITE, CORAL, SKY], x, y), verts=16, bevel=.012); [ball(x + .75 * s * math.cos(a), y + .75 * s * math.sin(a), z + (.22 + .05 * (k % 2)) * s, .075 * s, m("#5FB07A") if k % 2 else m("#7CC68D"), 1, 1, 1.25, name="petit") for k, a in enumerate((.3, 1.6, 2.8, 4.1, 5.3))]; ball(x, y, z + .3 * s, .09 * s, m("#6BBF82"))
def aquarium(x, y, w=8):
    """Un aquarium sur son meuble : l'eau, trois poissons, des plantes. On le regarde en attendant."""
    box(x, y, .05, x + w, y + 4, .6, WOOD, .02); [tiroir(x + .3 + i * w / 2, x + w / 2 - .3 + i * w / 2, y + 4, .1, .54, WHITE) for i in (0, 1)]; box(x - .1, y - .1, .59, x + w + .1, y + 4.1, .63, DARK, .01); box(x + .1, y + .1, .63, x + w - .1, y + .3, 1.05, m("#7CCBEA", .3), 0); box(x + .1, y + .3, .63, x + w - .1, y + 3.9, .7, m("#F3DDA8"), .01); box(x + .1, y + .3, .7, x + w - .1, y + 3.9, 1.02, m("#9ADDF5", .1, 0, 0, .35), 0, glass=True); box(x - .1, y - .1, 1.04, x + w + .1, y + .6, 1.09, DARK, .012); [box(x + a, y - .1, 1.04, x + a + .5, y + 4.1, 1.09, DARK, .012) for a in (-.1, w - .4)]; box(x - .1, y + 3.7, 1.04, x + w + .1, y + 4.1, 1.09, DARK, .012)
    [cyl(x + a, y + b, .62, 1.05, .012, DARK, verts=6, bevel=0) for a in (.1, w - .1) for b in (.1, 3.9)]
    for a, b, z, c in ((2, 2.4, .87, "#F4796B"), (4.6, 1.6, .94, "#FFCB47"), (6, 2.8, .8, "#5B7FD6")): ball(x + a, y + b, z, .06, m(c), 1.35, .5, .85); prof([(x + a - .7, z), (x + a - 1.2, z + .05), (x + a - 1.2, z - .05)], y + b - .1, y + b + .1, m(c), 0, "y", "petit")
    for a, b in ((1, 1.2), (3.4, .9), (7, 1.2)): [tube([(x + a + .3 * k, y + b, .69), (x + a + .3 * k + .2 * (-1) ** k, y + b, .8), (x + a + .3 * k, y + b, .93 - .05 * k)], .014, m("#5FB07A"), 6, "petit") for k in range(3)]
def table_basse(x, y, w=8, d=4.4, k=0):
    """Une table basse : des revues et des mouchoirs (0), un puzzle (1), une plante et des mouchoirs (2)."""
    [cyl(x + a, y + b, 0, .36, .022, WOODD, verts=8) for a in (.7, w - .7) for b in (.7, d - .7)]; box(x, y, .35, x + w, y + d, .4, WOOD, .02)
    if k == 1: box(x + 1, y + .8, .4, x + 5, y + 3.6, .41, SKY, .004); [box(x + 1.2 + .95 * i, y + 1 + .85 * j, .41, x + 2.05 + .95 * i, y + 1.8 + .85 * j, .418, pick([MINT, SUN, CORAL, LILAC], i, j), .003) for i in range(4) for j in range(3) if (i, j) not in ((3, 2), (2, 2))]; [box(x + 5.6 + .7 * i, y + 1 + 1.1 * i, .4, x + 6.3 + .7 * i, y + 1.7 + 1.1 * i, .408, [CORAL, SUN][i], .003) for i in (0, 1)]; return
    box(x + w - 2.4, y + .8, .4, x + w - .7, y + 2, .49, SKY, .012); ball(x + w - 1.55, y + 1.4, .5, .05, WHITE, 1.1, .7, 1, name="petit")
    if k == 0: box(x + .8, y + .9, .4, x + 2.9, y + 3.4, .412, CORAL, .003); filet(x + 1, y + 1.1, .412, x + 2.6, y + 1.9, .4145, PAPER); box(x + 3.2, y + 1.4, .4, x + 5, y + 3.7, .41, TEAL, .003); filet(x + 3.4, y + 1.6, .41, x + 4.7, y + 2.4, .4125, PAPER)
    else: plante_pot(x + 2, y + d / 2, .4, .8)
def leve_malade(x, y, face="S"):
    """Le lève-malade : le socle sur roulettes, le mât, le bras et sa sangle. Occupe 6 sur 7."""
    def f(x, y):
        [box(x + s - .35, y - 3, .06, x + s + .35, y + 3.4, .12, SUN, .015) for s in (-2.4, 2.4)]; box(x - 2.4, y - 3.2, .06, x + 2.4, y - 2.4, .14, SUN, .015); [roulette(x + s, y + q, .04) for s in (-2.4, 2.4) for q in (-2.8, 3.1)]; box(x - .5, y - 3.1, .12, x + .5, y - 2.3, 1.18, WHITE, .02); tube([(x, y - 2.6, 1.16), (x, y - 1.2, 1.28), (x, y + 1.6, 1.22)], .035, SUN, 9); tube([(x, y - 2.3, .7), (x, y - .4, 1.22)], .024, STEEL, 8)
        tube([(x - 1.7, y + 1.6, 1.08), (x, y + 1.6, 1.2), (x + 1.7, y + 1.6, 1.08)], .018, STEEL, 7); prof([(x - 1.6, 1.06), (x + 1.6, 1.06), (x + 1.2, .66), (x - 1.2, .66)], y + 1.5, y + 1.75, m("#8FB0D6"), .02, "y"); box(x - 1, y - 3.6, .4, x + 1, y - 3, .68, GREY, .02); tube([(x - 1.6, y - 3.4, .9), (x + 1.6, y - 3.4, .9)], .02, DARK, 8)
    tourne(x, y, face, f)
def squelette(x, y):
    """Le squelette de la salle de plâtre, sur son pied : il tient compagnie aux fractures."""
    I = m("#FFF6E2"); pied(x, y, 1.9); cyl(x, y, .1, 1.5, .012, STEEL, verts=8); ball(x, y + .2, 1.44, .13, I, 1, .95, 1.05); box(x - .6, y + .2, 1.28, x + .6, y + 1.1, 1.36, I, .015); [ball(x + s * .48, y + 1.3, 1.45, .03, DARK, 1, .5, 1, name="filet") for s in (-1, 1)]; cyl(x, y + .2, .78, 1.3, .02, I, verts=8)
    for k in range(4): anneau(x, y + .2, 1.2 - .075 * k, .11 - .008 * abs(k - 1), .014, I, u=16, v=5)
    box(x - 1, y - .2, .74, x + 1, y + .6, .83, I, .025); tube([(x - 1.5, y + .2, 1.25), (x + 1.5, y + .2, 1.25)], .016, I, 7)
    for s in (-1, 1): tube([(x + s * 1.5, y + .2, 1.25), (x + s * 1.9, y + .3, 1.0), (x + s * (1.8 if s > 0 else 2.4), y + .8, .78 if s > 0 else 1.2)], .018, I, 7); tube([(x + s * .7, y + .3, .76), (x + s * .85, y + .4, .44), (x + s * .85, y + .3, .12), (x + s * .95, y + 1.0, .1)], .021, I, 7)
def bequilles(x, y):
    """Le râtelier de cannes et de béquilles, contre le mur du fond. Occupe 8 sur 2,6."""
    box(x, y, .02, x + 8, y + 2.6, .1, WOODD, .012); box(x, y, .6, x + 8, y + .5, .72, WOODD, .012); [box(x + a, y, .02, x + a + .3, y + .5, .72, WOODD, .01) for a in (0, 7.7)]
    for k in range(4): a = x + 1.2 + 1.85 * k; c = [SKY, CORAL, SKY, SUN][k]; tube([(a, y + 1.7, .1), (a, y + .75, .82)], .02, STEEL, 7); tube([(a, y + .75, .82), (a, y + .4, 1.08)], .018, c, 7); tube([(a, y + .75, .82), (a, y + 1.6, .84)], .022, DARK, 7); anneau(a, y + .4, 1.1, .05, .014, c, u=14, v=5)
def armoire_endo(x, y):
    """L'armoire de séchage des endoscopes : derrière la vitre, trois tuyaux pendent. Occupe 9 sur 4,4."""
    box(x, y, .04, x + 9, y + 4, 1.5, WHITE, .025); box(x + .5, y + 3.9, .16, x + 8.5, y + 4.1, 1.3, m("#CFE6EE", .3), .01); filet(x + .8, y + 4.05, .19, x + 8.2, y + 4.12, 1.27, m("#EAF6FA", .3)); filet(x + .8, y + 3.95, 1.36, x + 3, y + 4.1, 1.44, SCREEN); filet(x + 6.8, y + 3.95, 1.38, x + 7.6, y + 4.1, 1.42, LED)
    for k in range(3): a = x + 2 + 2.3 * k; box(a - .35, y + 4.08, 1.08, a + .35, y + 4.4, 1.22, DARK, .015); tube([(a, y + 4.25, 1.1), (a - .55, y + 4.25, .7), (a - .4, y + 4.25, .3), (a + .3, y + 4.25, .26), (a + .5, y + 4.25, .55), (a + .15, y + 4.25, .85)], .015, DARK, 6)
def paniers(x, y, z=.87, n=3):
    """Les paniers d'instruments, sous leur emballage bleu, une étiquette chacun."""
    for k in range(n): a = x + 3.3 * k; box(a, y, z, a + 2.9, y + 2.6, z + .13, m("#8CC4EC"), .025); filet(a + .2, y + 1.15, z + .13, a + 2.7, y + 1.4, z + .133, PAPER); filet(a + .5, y + 2.58, z + .04, a + 1.6, y + 2.64, z + .1, WHITE)
def bouteilles_o2(x, y):
    """Le rack d'oxygène : trois bouteilles, tenues par une chaîne. Occupe 6 sur 2,4."""
    box(x, y, .02, x + 6, y + 2.4, .08, GREY, .012); [box(x + a, y, .06, x + a + .25, y + .4, .7, GREY, .008) for a in (0, 5.75)]; tube([(x + .1, y + 2.15, .5), (x + 5.9, y + 2.15, .5)], .014, DARK, 6)
    for k in range(3): a = x + 1.1 + 1.9 * k; cyl(a, y + 1.2, .08, .86, .08, WHITE, verts=18, bevel=.03); cyl(a, y + 1.2, .84, .92, .03, INOX, verts=10); anneau(a, y + 1.2, .7, .081, .012, SKY, u=18, v=5)
def escabeau(x, y):
    """Un marchepied, pour les étagères du haut. Occupe 4 sur 3,2."""
    for k, z in enumerate((.3, .16)): box(x, y + 1.6 * k, z, x + 4, y + 1.6 + 1.6 * k, z + .05, m("#8FB0D6"), .012); [box(x + a, y + 1.6 * k, 0, x + a + .3, y + 1.55 + 1.6 * k, z, STEEL, .008) for a in (.1, 3.6)]
def vitrail(x, y, w=12):
    """Un panneau de verre coloré, sans signe d'aucune religion : un lever de jour sur des collines."""
    cadre_mur(x, x + w, y, .7, 1.62, WOODD); z0, H_ = .73, .86; P = lambda l, c: prof([(x + .3 + (w - .6) * a, z0 + H_ * b) for a, b in l], y + .1, y + .2, m(c, .4, 0, 1), 0, "y", "filet"); R_ = [(0, 0), (0, .5), (0, 1), (.28, 1), (.5, 1), (.72, 1), (1, 1), (1, .5), (1, 0)]
    for i, c in enumerate(("#FFD9A8", "#FFC2A1", "#F7B3C2", "#D9C2E8", "#BFD8F2", "#D9C2E8", "#F7B3C2", "#FFC2A1")): P([(.5, .24), R_[i], R_[i + 1]], c)
    cyl(x + w / 2, z0 + H_ * .34, y + .15, y + .26, .17, m("#FFE08A", .4, 0, 1), "Y", verts=28, bevel=0, name="filet"); prof([(x + .3, z0), (x + w - .3, z0), (x + w - .3, z0 + .2), (x + w * .7, z0 + .3), (x + w * .4, z0 + .18), (x + .3, z0 + .28)], y + .22, y + .3, m("#8FCFA6", .4, 0, 1), 0, "y", "filet")
def ardoise(x, y, w=9):
    """L'ardoise du jour : les plats et les prix à la craie."""
    cadre_mur(x, x + w, y, .78, 1.5, WOODD); filet(x + .35, y + .12, .815, x + w - .35, y + .19, 1.465, m("#33475B")); [filet(x + 1, y + .17, 1.3 - .11 * k, x + w - 3.4 - .8 * (k % 2), y + .23, 1.335 - .11 * k, SUN if not k else PALE) for k in range(4)]; [filet(x + w - 2.4, y + .17, 1.3 - .11 * k, x + w - 1, y + .23, 1.335 - .11 * k, CORAL) for k in range(1, 4)]
def presentoir_etage(x, y):
    """Le présentoir de brochures. Occupe 4,6 sur 2,6."""
    box(x, y, .02, x + 4.6, y + 2.6, .1, WOODD, .012); box(x + .1, y, .1, x + 4.5, y + .4, 1.0, WOOD, .012)
    for j in range(3): z = .16 + .28 * j; b = y + 1.9 - .5 * j; box(x + .1, y + .3, z, x + 4.5, b + .4, z + .03, WOOD, .006); box(x + .1, b + .3, z, x + 4.5, b + .42, z + .08, WOOD, .006); [prof([(b - .1, z + .03), (b + .1, z + .03), (b - .35, z + .25), (b - .5, z + .25)], x + .3 + 1.45 * i, x + 1.5 + 1.45 * i, pick([CORAL, SKY, SUN, MINT, LILAC], i, j), .003) for i in range(3)]
def file_attente(x, y, w=8):
    """Deux potelets et leur sangle : la file passe d'un seul côté."""
    for a in (0, w): cyl(x + a, y, 0, .03, .11, DARK, verts=20, bevel=.008); cyl(x + a, y, .02, .9, .024, STEEL, verts=12)
    prof([(x, .8), (x + w / 2, .72), (x + w, .8), (x + w, .86), (x + w / 2, .78), (x, .86)], y - .08, y + .08, CORAL, 0, "y")
def carte_murale(x, y, w=22):
    """Le mur d'images du SAMU : la carte du département et ses équipes, les appels en attente."""
    [box(x + a, y - .33, .02, x + a + .8, y + .1, 1.0, GREY, .012) for a in (2, w - 2.8)]; box(x, y - .3, .86, x + w, y + .3, 1.72, DARK, .025); a, b = x + .4, x + w * .62; filet(a, y + .28, .89, b, y + .36, 1.69, m("#DDF0E4", .4, 0, 1)); prof([(a + .2, 1.3), (a + 4, 1.24), (a + 7, 1.36), (b - .2, 1.28), (b - .2, 1.35), (a + 7, 1.43), (a + 4, 1.31), (a + .2, 1.37)], y + .32, y + .4, m("#8CCBEA", .4, 0, 1), 0, "y", "filet")
    for l in (((.4, .95), (3, 1.12), (5.6, 1.08), (9, 1.2), (12.6, 1.08)), ((3, .92), (3, 1.12), (4.6, 1.5), (4.2, 1.66)), ((9, .92), (9, 1.2), (10.2, 1.5), (12.4, 1.6))): tube([(a + p, y + .4, z) for p, z in l], .009, m("#FFFFFF", .5, 0, 1), 4, "filet")
    for p, z, c in ((3, 1.12, CORAL), (9, 1.2, SUN), (10.2, 1.5, CORAL), (5.6, 1.02, SKY), (4.5, 1.55, SKY)): cyl(a + p, z, y + .36, y + .46, .04, WHITE, "Y", verts=14, bevel=0, name="filet"); cyl(a + p, z, y + .42, y + .5, .027, c, "Y", verts=12, bevel=0, name="filet")
    q = x + w * .65
    for k in range(5): z = 1.56 - .16 * k; filet(q, y + .28, z, x + w - .5, y + .36, z + .13, [m("#34507A"), INKBLUE][k % 2]); filet(q + .3, y + .32, z + .035, q + 1.2, y + .4, z + .095, [CORAL, SUN, SUN, LED, LED][k]); filet(q + 1.7, y + .32, z + .055, x + w - 1.2 - .7 * (k % 3), y + .4, z + .08, PALE)
def table_carte(x, y, w=13, d=8):
    """La table de crise : une carte dépliée, des pions, deux radios en charge."""
    [cyl(x + a, y + b, 0, .7, .028, WHITE, verts=10) for a in (.9, w - .9) for b in (.9, d - .9)]; box(x, y, .69, x + w, y + d, .74, WOOD, .016); filet(x + 1, y + .8, .74, x + 8.4, y + d - .8, .745, m("#E9F5DA")); filet(x + 1, y + 3.2, .745, x + 8.4, y + 3.9, .748, SKY); filet(x + 4.4, y + .8, .745, x + 4.8, y + d - .8, .751, WHITE); [cyl(x + a, y + b, .745, .8, .03, c, verts=10, bevel=.006) for a, b, c in ((2.4, 2, CORAL), (6.4, 5.4, CORAL), (5.6, 2.2, SKY), (3, 5.6, SUN))]
    for k in (0, 1): a = x + 9.8 + 1.5 * k; box(a, y + 1.2, .74, a + 1, y + 2, .92, DARK, .012); tube([(a + .2, y + 1.5, .92), (a + .2, y + 1.5, 1.03)], .008, DARK, 5); filet(a + .2, y + 1.98, .85, a + .8, y + 2.05, .89, SCREEN)
    feuilles(x + 10, y + 4, .74, 1.6, 2.4)
def babyfoot(x, y):
    """Le baby-foot de la salle de pause ; le plateau occupe 7 sur 12, les poignées dépassent des deux côtés."""
    [box(x + a, y + b, 0, x + a + .7, y + b + .7, .62, WOODD, .012) for a in (.2, 6.1) for b in (.4, 10.9)]; box(x, y, .6, x + 7, y + 12, .84, WOOD, .02); filet(x + .7, y + .7, .84, x + 6.3, y + 11.3, .845, m("#6CC58A")); filet(x + .7, y + 5.95, .845, x + 6.3, y + 6.05, .848, WHITE); [box(*q, WOODD, .008) for q in ((x, y, .84, x + 7, y + .7, .9), (x, y + 11.3, .84, x + 7, y + 12, .9), (x, y, .84, x + .7, y + 12, .9), (x + 6.3, y, .84, x + 7, y + 12, .9))]
    for k in range(6):
        b, s = y + 1.7 + 1.72 * k, 1 if k % 2 else -1; cyl(.95, b, x + (-1.4 if s < 0 else .1), x + (6.9 if s < 0 else 8.4), .011, STEEL, "X", verts=8, bevel=0); cyl(.95, b, x + (-1.9 if s < 0 else 8.0), x + (-1.1 if s < 0 else 8.8), .024, DARK, "X", verts=8, bevel=.004); [box(x + 1.8 + 1.8 * i, b - .15, .855, x + 2.2 + 1.8 * i, b + .15, .99, CORAL if s > 0 else SKY, .006) for i in range(2 if k in (0, 5) else 3)]
def tableau_liege(x, y, w=9):
    """Le tableau de liège : photos de l'équipe, planning, un mot de remerciement."""
    cadre_mur(x, x + w, y, .86, 1.5, WOODD); filet(x + .3, y + .12, .89, x + w - .3, y + .18, 1.47, m("#D9B48A"))
    for a, z, s, h, c in ((.6, 1.2, 1.9, .22, WHITE), (.8, .92, 1.6, .2, m("#FFE3B0")), (3, 1.04, 2.6, .34, PAPER), (6, 1.22, 2, .2, m("#BFE0F5")), (6.4, .93, 1.7, .22, WHITE)): filet(x + a, y + .15, z, x + a + s, y + .22, z + h, c); ball(x + a + s / 2, y + .24, z + h - .015, .014, CORAL, name="filet")
    [filet(x + 3.2 + .8 * i, y + .2, 1.09 + .09 * j, x + 3.8 + .8 * i, y + .26, 1.15 + .09 * j, pick([SKY, SUN, MINT, SHADE], i, j)) for i in range(3) for j in range(3)]
def banc_jardin(x, y, face="E"):
    """Le banc du patio, dans le sens que l'on veut."""
    tourne(x, y, {"E": "S", "N": "E", "O": "N", "S": "O"}[face], benchOut)
def allee(x, y, w, d):
    """Des dalles dans l'herbe."""
    nx, ny = max(1, round(w / 4)), max(1, round(d / 4)); [box(x + i * w / nx + .2, y + j * d / ny + .2, .1, x + (i + 1) * w / nx - .2, y + (j + 1) * d / ny - .2, .13 + .003 * ((i + j) % 2), m(["#EFE7DA", "#E4D9C6"][(i + j) % 2]), 0, name="aire dalle") for i in range(nx) for j in range(ny)]
def fontaine_patio(x, y):
    """Une fontaine basse : la margelle, l'eau, la vasque et ses filets."""
    P, E_ = m("#DCD3C4"), m("#CDEFFB", .2); cyl(x, y, 0, .3, .55, P, verts=32, bevel=.03); cyl(x, y, .27, .305, .47, m("#7CCBEA", .2), verts=30, bevel=0); cyl(x, y, .28, .62, .07, P, verts=16, bevel=.01); cyl(x, y, .6, .68, .24, P, verts=26, bevel=.025); cyl(x, y, .67, .685, .19, m("#9ADDF5", .2), verts=22, bevel=0, name="filet"); ball(x, y, .72, .06, E_); [tube([(x + 2.0 * math.cos(a), y + 2.0 * math.sin(a), .67), (x + 2.8 * math.cos(a), y + 2.8 * math.sin(a), .6), (x + 3.1 * math.cos(a), y + 3.1 * math.sin(a), .32)], .014, E_, 6, "petit") for a in (.4, 1.9, 3.5, 5.1)]
def massif(x, y, w, d, h=.12):
    """Un massif de fleurs bordé de bois."""
    [box(*q, h, WOODD, .012) for q in ((x, y, 0, x + w, y + .6), (x, y + d - .6, 0, x + w, y + d), (x, y, 0, x + .6, y + d), (x + w - .6, y, 0, x + w, y + d))]; box(x + .4, y + .4, 0, x + w - .4, y + d - .4, h - .03, m("#8A6242", .9), 0); n = max(2, round(w * d / 5.5)); al = w >= d
    for i in range(n):
        a, b = x + 1.1 + (w - 2.2) * ((i + .5) / n if al else hsh(i, x)), y + 1.1 + (d - 2.2) * (hsh(i, y, x) if al else (i + .5) / n); ball(a, b, h + .04, .1, pick([m("#5FB07A"), m("#7CC68D")], i, x), 1, 1, .9); c = pick([CORAL, SUN, LILAC, WHITE, m("#F28FB1")], i, x, y); [ball(a + .7 * math.cos(q + i), b + .7 * math.sin(q + i), h + .13, .045, c, 1, 1, .8, name="petit") for q in (0, 2.1, 4.2)]
def potager(x, y, w=12, d=5):
    """Le bac de jardinage, à hauteur de fauteuil roulant : tomates et salades."""
    [box(x + a, y + b, 0, x + a + .7, y + b + .7, .62, WOODD, .012) for a in (.1, w - .8) for b in (.1, d - .8)]; box(x, y, .4, x + w, y + d, .7, WOOD, .02); box(x + .5, y + .5, .6, x + w - .5, y + d - .5, .705, m("#8A6242", .9), 0)
    for k in range(3): a = x + 1.6 + 1.9 * k; tube([(a, y + 1.6, .7), (a, y + 1.6, 1.1)], .01, WOODD, 5); ball(a, y + 1.6, .92, .1, m("#5FB07A"), 1, 1, 1.4); [ball(a + s, y + 2.4, z, .035, CORAL, name="petit") for s, z in ((-.4, .86), (.5, .98))]; ball(x + 7.2 + 1.7 * k, y + 2.4 + .5 * (k % 2), .74, .11, m("#9BD67F"), 1, 1, .6)
def patere_mur(x, y, w=6):
    """Une patère au mur : un manteau, un sac, un parapluie."""
    cadre_mur(x, x + w, y, 1.06, 1.18, WOODD); [box(x + a - .12, y + .1, 1.08, x + a + .12, y + .7, 1.12, STEEL, .006) for a in (1.2, 3, 4.8)]; prof([(x + .4, .44), (x + 2, .44), (x + 1.7, 1.08), (x + .7, 1.08)], y + .15, y + .9, CORAL, .025, "y"); prof([(x + 2.3, .66), (x + 3.7, .66), (x + 3.5, .92), (x + 2.5, .92)], y + .2, y + .9, SUN, .025, "y"); tube([(x + 2.6, y + .6, .9), (x + 3, y + .6, 1.1), (x + 3.4, y + .6, .9)], .012, SUN, 6); box(x + 4.5, y + .2, .49, x + 5.1, y + .5, 1.1, SKY, .015)
def cloison_vitree(x, y, w):
    """Une cloison vitrée, le bas plein : on voit le malade sans entrer."""
    box(x, y - .3, 0, x + w, y + .3, .42, WHITE, .012); box(x, y - .32, .41, x + w, y + .32, .45, SKY, .008); box(x + .2, y - .08, .45, x + w - .2, y + .08, 1.0, GLASS, 0, glass=True); [box(x + a, y - .25, 0, x + a + .4, y + .25, 1.04, SHADE, .01) for a in (0, w - .4)]; box(x, y - .22, 1.0, x + w, y + .22, 1.05, SHADE, .01)
def meuble_the(x, y, w=9):
    """Un buffet : la bouilloire, des tasses, une boîte de gâteaux."""
    box(x, y, .05, x + w, y + 3.8, .72, WOOD, .02); [tiroir(x + .25 + i * w / 2, x + w / 2 - .25 + i * w / 2, y + 3.8, .1, .66, WHITE) for i in (0, 1)]; box(x - .1, y - .1, .71, x + w + .1, y + 4, .755, WOODD, .012); cyl(x + 1.8, y + 1.8, .755, .95, .085, CORAL, verts=18, bevel=.025); tube([(x + 1.2, y + 1.8, .9), (x + .9, y + 1.8, 1.02), (x + 1.8, y + 1.8, 1.08), (x + 2.6, y + 1.8, 1.0)], .012, DARK, 6); [cyl(x + 3.8 + 1.1 * k, y + 1.6 + .5 * (k % 2), .755, .84, .038, [SUN, SKY, MINT][k], verts=14, bevel=.006) for k in range(3)]; box(x + w - 1.9, y + 1, .755, x + w - .4, y + 2.6, .85, LILAC, .012)
def tourne_disque(x, y, z=.755):
    """Un tourne-disque."""
    box(x, y, z, x + 4, y + 3, z + .09, CORAL, .015); cyl(x + 1.6, y + 1.5, z + .09, z + .1, .12, DARK, verts=26, bevel=0); cyl(x + 1.6, y + 1.5, z + .1, z + .104, .035, SUN, verts=14, bevel=0, name="filet"); tube([(x + 3.5, y + .6, z + .12), (x + 3.3, y + 1.8, z + .13), (x + 2.4, y + 2.1, z + .12)], .01, STEEL, 6, "petit"); cyl(x + 3.4, y + 2.4, z + .09, z + .115, .03, WHITE, verts=10, bevel=0)
def petit_objet(x, y, k, z=.755):
    """Ce qui traîne sur un meuble : plante, radio, cadre, livres, gel, aiguilles, balance, foulards, lampe, linge, gants."""
    if k == "plante": plante_pot(x, y, z, .8)
    elif k == "radio": box(x - 1.4, y - .5, z, x + 1.4, y + .5, z + .17, CORAL, .02); cyl(x - .7, z + .085, y + .48, y + .54, .055, CREAM, "Y", verts=16, bevel=0, name="filet"); filet(x + .1, y + .48, z + .09, x + 1.1, y + .54, z + .14, SUN); tube([(x + 1.1, y, z + .17), (x + 1.7, y, z + .34)], .006, STEEL, 5)
    elif k == "cadre": prof([(y - .1, z), (y + .1, z), (y - .1, z + .2), (y - .25, z + .2)], x - .9, x + .9, WOODD, .006); prof([(y + .05, z + .02), (y + .14, z + .02), (y - .05, z + .18), (y - .12, z + .18)], x - .7, x + .7, SKY, 0, name="filet")
    elif k == "livres": [box(x - .9 + .1 * j, y - .7, z + .045 * j, x + .8 - .1 * j, y + .6, z + .04 + .045 * j, [TEAL, SUN, CORAL][j], .005) for j in range(3)]
    elif k == "gel": flacon(x, y, z, .035, .2, m("#CFF0FA", .3), SKY)
    elif k == "gants": gants(x, y, z)
    elif k == "aiguilles": box(x - .6, y - .6, z, x + .6, y + .6, z + .15, SUN, .015); box(x - .65, y - .65, z + .14, x + .65, y + .65, z + .185, CORAL, .012)
    elif k == "balance": box(x - 1.2, y - 1, z, x + 1.2, y + 1, z + .05, PEARL, .012); cyl(x, y - .1, z + .05, z + .065, .08, STEEL, verts=18, bevel=0); filet(x - .7, y + .98, z + .012, x + .7, y + 1.05, z + .04, SCREEN)
    elif k == "linge": [box(x - 1.6, y - 1.1, z + .07 * j, x + 1.6, y + 1.1, z + .06 + .07 * j, [WHITE, m("#BFD8F2"), WHITE][j], .025) for j in range(3)]
    elif k == "lampe": cyl(x, y, z, z + .02, .06, DARK, verts=16, bevel=.004); tube([(x, y, z + .02), (x + .4, y, z + .22), (x - .4, y + .4, z + .36)], .011, STEEL, 6); box(x - 1, y - .1, z + .29, x - .1, y + .8, z + .36, SUN, .02)
    else:
        for j, c in enumerate((CORAL, LILAC, SKY)): a = x - 1.6 + 1.6 * j; cyl(a, y, z, z + .1, .035, WOOD, verts=10, bevel=.004); ball(a, y, z + .17, .1, c, 1, 1, 1.1); ball(a - .8, y + .5, z + .11, .035, c, 1, 1, 1.6, name="petit")

def tourner_etage(x, y, face, nom, *a):
    """N'importe quel objet qui nous fait face, tourné : tourner_etage(x, y, "E", "meuble_the", 12)."""
    tourne(x, y, face, globals()[nom], *a)
def adaptable(x, y, k=0):
    """La table qui se glisse au-dessus du lit, côté pieds : le plateau du repas (0), des mots croisés (1), la carafe et le livre (2)."""
    box(x - 1.6, y - 1.2, .05, x + 5.7, y - .7, .1, GREY, .01); box(x - 1.6, y + .7, .05, x + 5.7, y + 1.2, .1, GREY, .01); box(x + 5, y - 1.2, .05, x + 5.7, y + 1.2, .11, GREY, .012); box(x + 5.05, y - .3, .1, x + 5.6, y + .3, .96, STEEL, .01); box(x - 3.8, y - 1.9, .955, x + 5.8, y + 1.9, .985, WOOD, .012); z = .985
    if k == 0: box(x - 2.4, y - 1.5, z, x + 2.4, y + 1.5, z + .02, MINT, .008); cyl(x - .7, y + .1, z + .02, z + .035, .1, WHITE, verts=22, bevel=.004); ball(x - 1, y, z + .04, .04, CORAL, 1.2, 1, .6); ball(x - .4, y + .3, z + .04, .04, m("#7CC68D"), 1.2, 1, .6); cyl(x + 1.4, y - .7, z + .02, z + .11, .03, WATER, verts=12, bevel=.004); box(x + 1, y + .4, z + .02, x + 1.9, y + 1.1, z + .05, SUN, .008)
    elif k == 1: box(x - 1.8, y - 1.2, z, x + .4, y + 1.3, z + .012, PAPER, .003); [filet(x - 1.6 + .5 * i, y - 1 + .5 * j, z + .012, x - 1.2 + .5 * i, y - .6 + .5 * j, z + .014, DARK if (i * 3 + j * 2) % 5 == 0 else SHADE) for i in range(4) for j in range(4)]; tube([(x + .8, y - .8, z + .01), (x + 1.4, y + .6, z + .01)], .008, CORAL, 6, "crayon"); cyl(x + 3, y, z, z + .09, .036, SKY, verts=14, bevel=.006)
    else: cyl(x - 2, y - .3, z, z + .19, .055, WATER, verts=16, bevel=.01); cyl(x - 2, y - .3, z + .19, z + .21, .058, SKY, verts=16, bevel=.006); cyl(x - .5, y + .4, z, z + .1, .03, WATER, verts=12, bevel=.004); box(x + 1.2, y - 1.1, z, x + 2.9, y + 1.1, z + .035, CORAL, .006)
def numero_lit(x, y, n, c="#5B7FD6"):
    """Le numéro du lit, peint au sol devant lui : on s'y retrouve depuis la porte."""
    cyl(x, y, 0, .004, .2, m(c), verts=32, bevel=0, name="filet"); cyl(x, y, .004, .007, .165, PAPER, verts=32, bevel=0, name="filet"); cu = bpy.data.curves.new("t", "FONT"); cu.body = str(n); cu.size = .3; cu.extrude = .002; cu.align_x = "CENTER"; cu.align_y = "CENTER"; cu.offset = .008; o = bpy.data.objects.new("filet", cu); o.data.materials.append(m(c)); o.location = W(x, y, .009); link(o)
def dessus(f):
    """Un objet posé sur un meuble : il n'a pas d'emprise au sol, il ne compte donc pas dans empreintes.json."""
    def g(*a):
        av = set(col_main.objects); f(*a)
        for o in set(col_main.objects) - av:
            if not o.name.startswith(("filet", "texte")): o.name = "petit"
    return g
for n_ in ("petit_objet", "tubes", "ecran", "loupe", "centrifugeuse", "paniers", "bacs_retrait", "tourne_disque", "plante_pot", "adaptable"): globals()[n_] = dessus(globals()[n_])

# ---------------------------------------------------------------- le plan des urgences, ou les salles du jeu
if not KIT:
    pose(SC["props"]); raw, idx, parts, v0 = decor(); BX0, BY0, BX1, BY1 = [float(v) for v in SC["bounds"]]
    open(os.path.join(OUT, "set.bin.gz"), "wb").write(paquet(raw, v0, idx))
    json.dump({"verts": v0, "indices": len(idx), "parts": parts, "light": [BX0, BY0, BX1, BY1]}, open(os.path.join(OUT, "set.json"), "w"), separators=(",", ":"))
    print("DECOR", v0, "sommets", len(idx) // 3, "triangles", len(parts), "morceaux")
    if "--no-light" not in argv: lumiere(BX0, BY0, BX1, BY1, 8, os.path.join(HERE, "out", "light.png"))
else:
    allv, alli, mods, nv, vus, places = bytearray(), [], {}, 0, {}, {}; only = arg("--only", "")
    for name, M in SC["modules"].items():
        if only and name not in only.split(","): continue
        vider(); w = M["w"]
        pose(M["props"])
        if M.get("v"): EMPREINTE.clear()
        else: places[name] = empreinte(name)
        if M.get("ombres"):                                            # les murs d'à côté font de l'ombre, sans être dessinés
            for a in M["ombres"]: box(a[0], a[1], FL, a[2], a[3], WALL_H + CAP + FL, CREAM, 0, name="ombre")
            for o in col_shade.objects: o.visible_camera = False
        if M.get("v"): coucher()
        raw, idx, parts, v0 = decor(); jumeau = vus.setdefault(bytes(raw), len(alli))      # deux salles identiques partagent leur maillage
        for q in parts: q["l"] = [[i + jumeau, *n] for i, *n in q["l"]]
        if jumeau == len(alli): alli += [nv + i for i in idx]; nv += v0; allv += raw
        b = M["light"]; mods[name] = {"parts": parts, "light": b, "px": M["px"]}
        if "--no-light" not in argv: lumiere(*[float(v) for v in b], M["px"], os.path.join(HERE, "out", "kit", name + ".png"))
        print("SALLE", name, v0, "sommets", len(idx) // 3, "triangles", flush=True)
    for f, neuf in (("empreintes", places), ("volumes", VOLUMES)):     # avec --only, on ne remplace que les salles refaites
        f = os.path.join(HERE, f + ".json"); neuf = {**(json.load(open(f)) if only and os.path.exists(f) else {}), **neuf}; open(f, "w").write(json.dumps(neuf, separators=(",", ":")).replace('],"', '],\n"') + "\n")
    open(os.path.join(OUT, "kit.bin.gz"), "wb").write(paquet(allv, nv, alli))
    json.dump({"verts": nv, "indices": len(alli), "mods": mods}, open(os.path.join(OUT, "kit.json"), "w"), separators=(",", ":")); print("KIT", nv, "sommets", len(alli) // 3, "triangles")
if "--save" in argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "out", "hopital.blend"))
