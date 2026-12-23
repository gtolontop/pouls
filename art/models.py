# Pouls : tout ce qui bouge dans le hero, modélisé dans Blender puis exporté en maillages légers.
#
#   blender -b --factory-startup -P art/models.py -- [--out site/assets/art] [--save art/out/models.blend]
#
# Sorties : models.bin.gz (sommets et triangles) et models.json (où commence chaque modèle, et les squelettes).
# Le site les anime en direct (site/assets/hero/anim.js) ; aucune image n'est rendue ici.
#
# Repères : Blender, en mètres. Un personnage regarde -Y, sa gauche est en +X. À l'export, tout passe dans le
# repère du jeu : x = X, y = -Y, z = Z, une unité = 10 cm (le sens des triangles est retourné avec y).
#
# Un sommet, 20 octets : position int16 × 3 (millimètres) + épaisseur du morceau (1/1000 d'unité), normale int8 × 3 + matière,
# os A, os B, poids de B, objet (1) ou personne (0), couleur RVB + case de palette (255 = la couleur du sommet).
import bpy, bmesh, json, math, os, struct, sys
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from maillage import confondues, niveaux, paquet, sommets, triangles

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default):
    return argv[argv.index(name) + 1] if name in argv else default
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(arg("--out", os.path.join(HERE, "..", "site", "assets", "art")))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
pi = math.pi

# Les couleurs qui changent d'une personne à l'autre : leur case dans la palette de l'instance.
SLOTS = ["skin", "hair", "top", "bottom", "shoes", "accent", "cloth", "prop"]
# Les matières : 0 mate, 1 lumineuse, 2 brillante, 3 sans trait d'encre.
MATTE, GLOW, GLOSS, NOINK = 0, 1, 2, 3
INK, WHITE = "#1B2533", "#FFFFFF"

# ---------------------------------------------------------------- les outils
MODELS = {}          # nom -> liste de morceaux (objet, os, couleur, matière)
CUR = None
def model(name):
    global CUR
    CUR = MODELS[name] = []

def put(bm, bone, color, flag=MATTE, smooth=True, bevel=0.0, seg=2):
    me = bpy.data.meshes.new("m"); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new("m", me); scene.collection.objects.link(o)
    if bevel:
        md = o.modifiers.new("b", "BEVEL"); md.width = bevel; md.segments = seg if bevel >= .02 else 1; md.limit_method = "ANGLE"; md.angle_limit = math.radians(35)
        md.harden_normals = False
        wn = o.modifiers.new("n", "WEIGHTED_NORMAL"); wn.keep_sharp = False; wn.weight = 60
    CUR.append((o, bone, color, flag))
    return o

def xf(bm, loc=(0, 0, 0), rot=(0, 0, 0), s=(1, 1, 1)):
    M = Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, "Z") @ Matrix.Rotation(rot[1], 4, "Y") @ Matrix.Rotation(rot[0], 4, "X") @ Matrix.Diagonal((*s, 1))
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts)

def ball(c, r, bone, color, flag=MATTE, u=14, v=9, rot=(0, 0, 0)):
    """Un ellipsoïde ; r : un rayon ou trois."""
    r = (r, r, r) if isinstance(r, (int, float)) else r
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1); xf(bm, c, rot, r)
    return put(bm, bone, color, flag)

def box(c, s, bone, color, flag=MATTE, bevel=.02, rot=(0, 0, 0), seg=2):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); xf(bm, (0, 0, 0), (0, 0, 0), s); xf(bm, c, rot)
    return put(bm, bone, color, flag, smooth=bevel > 0, bevel=min(bevel, .46 * min(s)), seg=seg)

def cyl(c, r, h, bone, color, flag=MATTE, axis="z", u=16, r2=None, bevel=.01):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=u, radius1=r, radius2=r if r2 is None else r2, depth=h)
    xf(bm, c, {"z": (0, 0, 0), "x": (0, pi / 2, 0), "y": (pi / 2, 0, 0)}[axis])
    return put(bm, bone, color, flag, bevel=bevel, seg=2)

def tube(pts, rad, bone, color, flag=MATTE, u=12, caps=True, ref_=None):
    """Un tuyau le long de points ; rad : un rayon par point, ou (rx, ry). Les bouts sont arrondis."""
    P = [Vector(p) for p in pts]; n = len(P)
    rad = [r if isinstance(r, tuple) else (r, r) for r in (rad if isinstance(rad, list) else [rad] * n)]
    if len(rad) != n: m = len(rad) - 1; rad = [tuple(rad[j][c] + (rad[min(m, j + 1)][c] - rad[j][c]) * (i * m / (n - 1) - j) for c in (0, 1)) for i in range(n) for j in [min(m, int(i * m / (n - 1)))]]      # pas un rayon par point : on les étale
    if caps:
        d0, d1 = (P[0] - P[1]).normalized(), (P[-1] - P[-2]).normalized(); a, b = rad[0], rad[-1]
        cap = [(.35, .94), (.75, .66), (.95, .3)]
        P = [P[0] + d0 * min(a) * k for k, _ in cap[::-1]] + P + [P[-1] + d1 * min(b) * k for k, _ in cap]
        rad = [(a[0] * s, a[1] * s) for _, s in cap[::-1]] + rad + [(b[0] * s, b[1] * s) for _, s in cap]
    bm = bmesh.new(); rings = []; ref = Vector((1, 0, 0))
    if any(abs((b - a).normalized().x) > .9 for a, b in zip(P, P[1:])) and (ref_ or all(a == b for a, b in rad)): ref = Vector(ref_ or min(((0, 0, 1), (0, 1, 0)), key=lambda q: max(abs((b - a).normalized().dot(Vector(q))) for a, b in zip(P, P[1:]))))      # sinon il se vrille
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
        x = ref - d * ref.dot(d)
        if x.length < .1: x = Vector((0, 1, 0)) - d * d.y
        x.normalize(); y = d.cross(x)
        rings.append([bm.verts.new(p + x * math.cos(2 * pi * k / u) * rad[i][0] + y * math.sin(2 * pi * k / u) * rad[i][1]) for k in range(u)])
    for a, b in zip(rings, rings[1:]):
        for k in range(u): bm.faces.new((a[k], a[(k + 1) % u], b[(k + 1) % u], b[k]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    return put(bm, bone, color, flag)

def loft(rows, bone, color, flag=MATTE, u=18, a0=0.0, a1=2 * pi, thick=0.0):
    """Des anneaux elliptiques empilés : (z, rx, ry, dy). a0..a1 : une ouverture (une blouse ouverte devant)."""
    full = a1 - a0 > 2 * pi - .01
    bm = bmesh.new(); rings = []; n = u if full else u + 1
    for z, rx, ry, *dy in rows:
        dy = dy[0] if dy else 0
        rings.append([bm.verts.new((rx * math.sin(a0 + (a1 - a0) * k / u), dy - ry * math.cos(a0 + (a1 - a0) * k / u), z)) for k in range(n)])
    for a, b in zip(rings, rings[1:]):
        for k in range(u):
            bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if full: bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    if thick:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bmesh.ops.solidify(bm, geom=list(bm.faces), thickness=thick)
    return put(bm, bone, color, flag)

def prism(profile, x0, x1, bone, color, flag=MATTE, bevel=.04):
    """Un profil (y, z) extrudé en x."""
    bm = bmesh.new()
    a = [bm.verts.new((x0, y, z)) for y, z in profile]; b = [bm.verts.new((x1, y, z)) for y, z in profile]; n = len(profile)
    bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    return put(bm, bone, color, flag, bevel=bevel, seg=3)

def ring(c, R, r, bone, color, flag=MATTE, axis="z", u=24, v=8, s=(1, 1, 1), rot=None):
    pts = []
    bm = bmesh.new(); rows = []
    for i in range(u):
        a = 2 * pi * i / u; rows.append([bm.verts.new(((R + r * math.cos(2 * pi * j / v)) * math.cos(a) * s[0], (R + r * math.cos(2 * pi * j / v)) * math.sin(a) * s[1], r * math.sin(2 * pi * j / v) * s[2])) for j in range(v)])
    for i in range(u):
        for j in range(v): bm.faces.new((rows[i][j], rows[(i + 1) % u][j], rows[(i + 1) % u][(j + 1) % v], rows[i][(j + 1) % v]))
    xf(bm, c, rot or {"z": (0, 0, 0), "x": (0, pi / 2, 0), "y": (pi / 2, 0, 0)}[axis])
    return put(bm, bone, color, flag)

def ss(a, b, x): t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def bend(b0, b1, z, w=.05):
    """Entre deux os, un pli souple autour de la hauteur z : au-dessus b0, au-dessous b1."""
    return lambda p: (b0, b1, ss(z + w, z - w, p.z))
def courbe(P, n=4):
    """Une courbe souple qui passe par tous les points (Catmull-Rom) : n segments entre deux points."""
    Q = [Vector(p) for p in P]; Q = [Q[0] * 2 - Q[1]] + Q + [Q[-1] * 2 - Q[-2]]; out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        for k in range(n): t = k / n; out.append((b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) / 2)
    return [tuple(p) for p in out + [Q[-2]]]
def nappe(rows, bone, color, flag=MATTE, ferme=True, bouts=True):
    """Une peau tendue sur des rangées de points ; ferme : chaque rangée est une boucle ; bouts : la première et la dernière sont bouchées."""
    bm = bmesh.new(); R = [[bm.verts.new(p) for p in r] for r in rows]; n = len(R[0])
    for a, b in zip(R, R[1:]):
        for k in range(n if ferme else n - 1): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
    if ferme and bouts: bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); return put(bm, bone, color, flag)
def galon(P, N, a, b, bone, color, flag=MATTE, v=8):
    """Un bourrelet le long d'une boucle de points P ; N : vers l'extérieur ; a : son épaisseur, b : sa demi-hauteur."""
    n = len(P); rows = [[(p[0] + q[0] * a * math.cos(t), p[1] + q[1] * a * math.cos(t), p[2] + b * math.sin(t)) for t in [2 * pi * j / v for j in range(v)]] for p, q in zip(P, N)]
    return nappe(rows + rows[:1], bone, color, flag, bouts=False)
def cordon(c, w, l, r, bone, color, a=.006, b=.007, n=6):
    """Le passepoil d'un matelas, d'un coussin : une boucle à plat, aux coins arrondis."""
    P, N = [], []
    for k, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(n + 1): t = pi / 2 * (k + i / n); P.append((c[0] + sx * (w / 2 - r) + math.cos(t) * r, c[1] + sy * (l / 2 - r) + math.sin(t) * r, c[2])); N.append((math.cos(t), math.sin(t)))
    return galon(P, N, a, b, bone, color, NOINK, 6)

# ---------------------------------------------------------------- le squelette des gens
# Trapu, une grosse tête, de petites jambes : un jouet. L'ordre est celui de anim.js.
BONES = ["hips", "chest", "head", "armL", "foreL", "armR", "foreR", "thighL", "shinL", "footL", "thighR", "shinR", "footR", "eyes", "mouth", "brows"]
B = {n: i for i, n in enumerate(BONES)}
HIP, KNEE, ANK, HX = .50, .28, .075, .078
WAIST, SHO, SX, ELB, HAND, NECK, HC = .56, .845, .172, .165, .335, .92, 1.135
HR = (.232, .222, .222)
PIV = {"hips": (0, 0, HIP), "chest": (0, 0, WAIST), "head": (0, 0, NECK), "armL": (SX, 0, SHO), "foreL": (SX, 0, SHO - ELB), "armR": (-SX, 0, SHO), "foreR": (-SX, 0, SHO - ELB),
       "thighL": (HX, 0, HIP - .02), "shinL": (HX, 0, KNEE), "footL": (HX, 0, ANK), "thighR": (-HX, 0, HIP - .02), "shinR": (-HX, 0, KNEE), "footR": (-HX, 0, ANK),
       "eyes": (0, -.2, 1.165), "mouth": (0, -.21, 1.072), "brows": (0, -.2, 1.235)}
SIDES = (("L", 1), ("R", -1))
spine = lambda p: (B["hips"], B["chest"], ss(.5, .66, p.z))

def face(az, el, out=1.0):
    a, e = math.radians(az), math.radians(el)
    return (HR[0] * out * math.sin(a) * math.cos(e), -HR[1] * out * math.cos(a) * math.cos(e), HC + HR[2] * out * math.sin(e))

# La tête, les mains : communes à tous.
model("head")
ball((0, 0, HC), HR, B["head"], "skin", u=32, v=20)
tube([(0, 0, .86), (0, 0, .95)], .062, B["head"], "skin", u=10)
for _, s in SIDES:
    ball((s * .232, .012, HC - .012), (.03, .036, .046), B["head"], "skin", u=12, v=9)
    ball((s * .249, -.006, HC - .012), (.014, .022, .03), B["head"], "#F0A79B", NOINK, u=10, v=7)
    ball(face(s * 23, 5, .965), (.034, .018, .051), B["eyes"], INK, NOINK, u=18, v=12, rot=(0, 0, math.radians(s * 23)))
    ball(face(s * 23 + 3.8, 11.5, 1.036), .0125, B["eyes"], WHITE, NOINK, u=10, v=7); ball(face(s * 23 - 3.4, .5, 1.036), .0062, B["eyes"], WHITE, NOINK, u=8, v=5)
    ball(face(s * 40, -14, .955), (.042, .014, .026), B["head"], "#F39A93", NOINK, u=10, v=6, rot=(0, 0, math.radians(s * 40)))
    a, b = face(s * 14, 30, 1.0), face(s * 31, 25.5, 1.0); m_ = face(s * 23, 31.5, 1.0)
    tube([a, m_, b], .0105, B["brows"], "hair", NOINK, u=6)
ball(face(0, -4, 1.0), (.024, .024, .02), B["head"], "skin", u=10, v=7)
model("mouth")                                                       # le sourire : un petit arc
tube([face(-13, -13.5, 1.0), face(-7, -18.5, 1.0), face(0, -20, 1.0), face(7, -18.5, 1.0), face(13, -13.5, 1.0)], .0095, B["mouth"], "#7A2E33", NOINK, u=6)
model("mouthO")                                                      # la bouche ouverte : parler, tousser, avoir mal
ball(face(0, -18, .985), (.034, .014, .03), B["mouth"], "#7A2E33", NOINK, u=12, v=8)
ball(face(0, -22, .995), (.019, .01, .011), B["mouth"], "#F08A8A", NOINK, u=10, v=6)

model("hands")
for n, s in SIDES:
    ball((s * SX, 0, SHO - HAND), (.053, .057, .062), B["fore" + n], "skin", u=12, v=8)
    ball((s * (SX - .034), -.032, SHO - HAND + .018), (.018, .02, .028), B["fore" + n], "skin", u=8, v=6)

def leg(color, r=(.082, .072, .066, .06), z0=HIP + .01, z1=ANK - .005):
    for n, s in SIDES:
        x = s * HX; K = 22; zs = [z0 + (z1 - z0) * k / K for k in range(K + 1)]; pli = lambda z: .0042 * math.sin((z - z1) * 190) * ss(.17, .11, z) + .003 * math.sin((z - KNEE) * 150) * math.exp(-((z - KNEE) / .035) ** 2) + .006 * ss(z1 + .03, z1 + .008, z)      # l'étoffe se tasse sur la chaussure et casse au genou
        tube([(x, 0, z) for z in zs], [r[0] + (r[3] - r[0]) * k / K + pli(z) for k, z in enumerate(zs)], bend(B["thigh" + n], B["shin" + n], KNEE, .055), color, u=16)
def pelvis(color): ball((0, .004, HIP), (.158, .13, .105), B["hips"], color, u=22, v=13)
def shoes(color="shoes", sole=WHITE):
    for n, s in SIDES:
        x = s * HX
        ball((x, -.038, .057), (.068, .115, .054), B["foot" + n], color, u=18, v=11)
        nappe([[(x + math.sin(t) * .0685 * k * (1 - .1 * math.cos(t)), -.038 - math.cos(t) * .117 * k, z) for t in [2 * pi * i / 22 for i in range(22)]] for z, k in ((.0, .93), (.005, 1), (.024, 1), (.029, .96))], B["foot" + n], sole)      # la semelle suit le pied
        for q in (0, 1): tube([(x + e * .028, -.075 - .024 * q, .0595 + .054 * math.sqrt(1 - (e * .028 / .068) ** 2 - ((.037 + .024 * q) / .115) ** 2)) for e in (-1, -.5, 0, .5, 1)], .005, B["foot" + n], sole, NOINK, u=5)

model("legs"); leg("bottom"); pelvis("bottom"); shoes()
model("legsBare"); pelvis("bottom"); shoes()                         # un short : les mollets nus
for n, s in SIDES:
    x = s * HX
    tube([(x, 0, .44), (x, 0, .3)], [.085, .083], bend(B["thigh" + n], B["shin" + n], KNEE, .05), "bottom", u=12)
    tube([(x, 0, .34), (x, 0, .22), (x, 0, .08)], [.054, .054, .046], bend(B["thigh" + n], B["shin" + n], KNEE, .05), "skin", u=10)
model("skirt")
loft([(.6, .15, .125), (.52, .17, .145), (.42, .2, .172), (.33, .222, .19), (.315, .215, .184)], lambda p: (B["hips"], B["thighL"] if p.x > 0 else B["thighR"], .55 * ss(.5, .33, p.z) * min(1, abs(p.x) / .1)), "bottom", u=26)
for n, s in SIDES: tube([(s * HX, 0, .4), (s * HX, 0, .22), (s * HX, 0, .08)], [.05, .052, .045], bend(B["thigh" + n], B["shin" + n], KNEE, .05), "skin", u=10)
shoes()

TORSO = [(.462, .152, .124), (.49, .167, .138), (.56, .17, .142), (.65, .166, .138), (.74, .165, .13), (.81, .158, .118), (.862, .128, .1), (.9, .072, .066)]
model("torso"); loft(TORSO, spine, "top", u=26); ring((0, 0, .899), .066, .0115, B["chest"], "top", u=22, v=7)
_taille = lambda s, a, z, k: (s * math.sin(a) * (.169 + k), -math.cos(a) * (.1405 + k), z)
for s in (1, -1):                                                    # l'étoffe qui casse à la taille, sous le bras
    for z, a0, a1, dz in ((.545, 58, 118, .02), (.585, 72, 128, .026), (.77, 62, 100, -.05)): tube([_taille(s, math.radians(a0 + (a1 - a0) * i / 6), z + dz * i / 6, -.004 + .002 * math.sin(pi * i / 6)) for i in range(7)], [.002, .006, .0085, .009, .0085, .006, .002], spine, "top", u=7)
def sleeve(color, long, r=.057, grow=0.0):
    for n, s in SIDES:
        x = s * SX; w = bend(B["arm" + n], B["fore" + n], SHO - ELB, .045)
        if long: Z = [.04 + .24 * k / 16 for k in range(17)]; tube([(x * .93, 0, SHO + .004)] + [(x, 0, SHO - q) for q in Z], [r + .003 + grow] + [r + .002 - .026 * q + grow + .0034 * math.sin((q - ELB) * 165) * math.exp(-((q - ELB) / .04) ** 2) + .0032 * math.sin((q - .28) * 210) * ss(.2, .24, q) for q in Z], w, color, u=12); ring((x, 0, SHO - .277), r - .003 + grow, .0055, B["fore" + n], color, u=16, v=6)      # les plis du coude, le poignet
        else: tube([(x * .93, 0, SHO + .004), (x, 0, SHO - .05), (x, 0, SHO - .115)], [r + .004, r + .004, r + .006], w, color, u=12)
model("sleevesL"); sleeve("top", True)
model("sleevesS"); sleeve("top", False)
for n, s in SIDES: tube([(s * SX, 0, SHO - .1), (s * SX, 0, SHO - ELB), (s * SX, 0, SHO - .3)], [.045, .043, .038], bend(B["arm" + n], B["fore" + n], SHO - ELB, .045), "skin", u=10)

# ---------------------------------------------------------------- les cheveux et ce qu'on porte sur la tête
def lisiere(k, dz, dy, cut, front, back, n=44, creux=0.0):
    """Le bord d'une calotte, point par point tout autour du crâne : haut sur le front, bas sur la nuque. creux : des mèches."""
    out = []
    for i in range(n):
        a = 2 * pi * i / n; r = [HR[j] * k for j in range(3)]; lo, hi = -80.0, 89.0
        for _ in range(22):                                          # la hauteur du bord, à cet endroit du crâne
            e = math.radians((lo + hi) / 2); y, z = dy - r[1] * math.cos(a) * math.cos(e), HC + dz + r[2] * math.sin(e)
            if z < HC + cut + front * max(0, -y) - back * max(0, y): lo = (lo + hi) / 2
            else: hi = (lo + hi) / 2
        out.append((a, math.radians((lo + hi) / 2 + creux * (math.cos(a * 11) * .5 + math.cos(a * 7 + 1) * .5))))
    return out, r
def sur(a, e, r, dz, dy, q=1.0): return (math.sin(a) * math.cos(e) * r[0] * q, dy - math.cos(a) * math.cos(e) * r[1] * q, HC + dz + math.sin(e) * r[2] * q)
def scalp(k=1.055, dz=.022, dy=.03, cut=.02, color="hair", front=.55, back=.3, creux=2.2, flag=MATTE, rows=9):
    """Une calotte : le haut et l'arrière du crâne. Son bord est une ligne nette, repliée vers la tête."""
    L, r = lisiere(k, dz, dy, cut, front, back, creux=creux); top = pi / 2
    R = [[sur(a, top + (e - top) * (.06 + .94 * j / rows), r, dz, dy) for a, e in L] for j in range(rows + 1)]
    R += [[sur(a, e - .035, r, dz, dy, .985) for a, e in L], [sur(a, e - .02, r, dz, dy, .9) for a, e in L]]
    return nappe(R, B["head"], color, flag)
def bord(k, dz, dy, cut, front, back, color, a=.012, b=.02, up=.0, flag=MATTE):
    """Le bandeau d'une coiffe, posé sur son bord."""
    L, r = lisiere(k, dz, dy, cut, front, back); return galon([sur(q, e + up, r, dz, dy, 1.005) for q, e in L], [(math.sin(q), -math.cos(q)) for q, e in L], a, b, B["head"], color, flag)
def visiere(k, dz, dy, cut, front, back, color, larg=48, long=.12, chute=.03, th=.012, flag=MATTE):
    """La visière d'une casquette, cousue au bord."""
    L, r = lisiere(k, dz, dy, cut, front, back, 144); L = sorted([((q + pi) % (2 * pi) - pi, e) for q, e in L]); L = [(q, e) for q, e in L if abs(q) <= math.radians(larg)]; rows = []
    for t in (0, .35, .7, 1.0):
        rows.append([(lambda p, w: (p[0] + math.sin(q) * long * t * w * .75, p[1] - long * t * w, p[2] - chute * t * t - .012 * t * (1 - w)))(sur(q, e + .02, r, dz, dy, .985), math.sqrt(max(0, 1 - (q / math.radians(larg + 1)) ** 2))) for q, e in L])
    up, dn = rows, [[(x, y, z - th) for x, y, z in rw] for rw in rows]; return nappe([[*u, *d[::-1]] for u, d in zip(up, dn)], B["head"], color, flag)
def criniere(zb, k=1.075, dz=.015, dy=.03, evase=.02, rows=13, w=None):
    """Une chevelure d'une pièce : zb(a) donne la hauteur du bord à l'angle a (en degrés, 0 devant). Sous l'équateur du crâne, elle tombe droit."""
    r = [HR[j] * k for j in range(3)]; zc = HC + dz; A = [-180 + 9 * i for i in range(14)] + [-58, -52, -46, -38, -28, -14, 0, 14, 28, 38, 46, 52, 58] + [63 + 9 * i for i in range(13)]; cols = []
    for a in A:
        z1 = zb(abs(a)); q = math.radians(a); tot = math.acos(max(-1, min(1, (z1 - zc) / r[2]))) if z1 > zc else pi / 2 + (zc - z1) / r[2]
        def p(t, s=1.0):
            if t <= pi / 2: h, z = math.sin(t), zc + r[2] * math.cos(t)
            else: u = (t - pi / 2) * r[2]; h, z = 1 + evase * math.sin(min(1, u / .12) * pi / 2) - 1.6 * u * u, zc - u
            h *= 1 + .1 * math.exp(-((abs(a) - 88) / 20) ** 2 - ((z - HC + .01) / .085) ** 2)      # les oreilles sont dessous
            return (math.sin(q) * h * r[0] * s, dy - math.cos(q) * h * r[1] * s, z)
        cols.append([p(tot * (.05 + .95 * j / rows)) for j in range(rows + 1)] + [tuple(c * f + d for c, f, d in zip(p(tot, .955), (1, 1, 1), (0, 0, -.006))), p(tot * .97, .88)])
    return nappe([list(x) for x in zip(*cols)], w or B["head"], "hair")
model("hairShort"); scalp()
for x, y, z, r in ((-.09, -.165, .15, .06), (.0, -.185, .155, .062), (.09, -.165, .15, .06), (-.15, -.1, .13, .06), (.15, -.1, .13, .06)): ball((x, y, HC + z), (r, r * .75, r * .62), B["head"], "hair", u=14, v=9)
model("hairQuiff"); scalp(1.05, .03)
for x, z, r in ((-.08, .17, .07), (.0, .2, .085), (.085, .18, .07)): ball((x, -.13, HC + z), (r, .085, r * .8), B["head"], "hair", u=16, v=10)
model("hairSide"); scalp(1.055, .025)
ball((.05, -.15, HC + .145), (.15, .07, .055), B["head"], "hair", u=18, v=10, rot=(0, math.radians(14), 0)); ball((-.1, -.135, HC + .165), (.075, .06, .045), B["head"], "hair", u=14, v=8, rot=(0, math.radians(-22), 0))
model("hairBob"); criniere(lambda a: HC + .125 - .02 * math.cos(a * .12) + (-.265 - .015 * ss(90, 180, a)) * ss(47, 64, a))
ball((.045, -.17, HC + .15), (.135, .055, .05), B["head"], "hair", u=16, v=9, rot=(0, math.radians(9), 0))
_long = lambda p: (B["head"], B["chest"], .5 * ss(HC - .05, HC - .3, p.z))
model("hairLong"); criniere(lambda a: HC + .125 - (.36 + .06 * ss(80, 180, a)) * ss(46, 66, a), rows=17, w=_long)
ball((-.06, -.165, HC + .15), (.12, .06, .05), B["head"], "hair", u=16, v=9, rot=(0, math.radians(-12), 0))
model("hairBun"); scalp(1.05, .022, creux=1); ball((0, .13, HC + .21), (.085, .085, .078), B["head"], "hair", u=18, v=11); ring((0, .11, HC + .165), .05, .014, B["head"], "accent", u=18, v=6, rot=(math.radians(-25), 0, 0))
ball((0, -.165, HC + .155), (.13, .05, .045), B["head"], "hair", u=16, v=9)
model("hairPony"); scalp(1.055, .02, creux=1)
tube(courbe([(0, .19, HC + .12), (0, .3, HC + .1), (0, .335, HC - .02), (0, .3, HC - .15)], 3), [.036, .047, .056, .062, .066, .066, .062, .054, .042, .024], B["head"], "hair", u=12); ring((0, .215, HC + .125), .038, .014, B["head"], "accent", axis="y", u=16, v=6)
ball((.05, -.165, HC + .15), (.13, .055, .045), B["head"], "hair", u=16, v=9, rot=(0, math.radians(10), 0))
model("hairPigtails"); scalp(1.055, .02, creux=1)
for _, s in SIDES: ball((s * .27, .04, HC + .085), (.068, .07, .078), B["head"], "hair", u=16, v=10); ring((s * .222, .035, HC + .1), .03, .014, B["head"], "accent", axis="x", u=14, v=6)
ball((0, -.17, HC + .15), (.14, .05, .045), B["head"], "hair", u=16, v=9)
model("hairAfro")
for i in range(26):
    a = i * 2.399963; z = 1 - (i + .5) / 26 * 1.25; q = math.sqrt(max(0, 1 - z * z)); x, y = math.cos(a) * q, math.sin(a) * q
    if y < -.35 and z < .5: continue
    ball((x * .225, y * .215 + .03, HC + .035 + z * .22), .082, B["head"], "hair", u=11, v=8)
scalp(1.04, .02)
model("hairBald")                                                    # une couronne lisse, d'une tempe à l'autre
tube([(math.sin(math.radians(q)) * .212, -math.cos(math.radians(q)) * .205, HC + .012 + .012 * math.cos(math.radians(q))) for q in range(78, 283, 12)], [(.016, .02), (.03, .046)] + [(.036, .066)] * 14 + [(.03, .046), (.016, .02)], B["head"], "hair", u=12)
model("hairBuzz"); scalp(1.035, .01, .003, .06, creux=0)
model("veil")                                                        # le voile : d'une pièce, un ourlet autour de l'ovale du visage, un pli sur la nuque
def _voile():
    r, c, rows, n = (.274, .252, .25), Vector((0, .018, HC + .012)), [], 44
    def p(t, u, q=1.0):                                              # t : l'angle autour du visage ; u : 0 au bord de l'ovale, 1 derrière la tête
        w = math.radians(1 / math.sqrt((math.sin(t) / 47) ** 2 + (math.cos(t) / 41) ** 2)); f = w + (pi * .985 - w) * u; d = Vector((math.sin(t) * math.sin(f), -math.cos(f), math.cos(t) * math.sin(f))); e = math.radians(-5) * (1 - u); d = Vector((d.x, d.y * math.cos(e) - d.z * math.sin(e) * -1, d.z * math.cos(e) - d.y * math.sin(e)))
        return tuple(c + Vector((d.x * r[0], d.y * r[1], d.z * r[2])) * q)
    T = [2 * pi * i / n for i in range(n)]
    for u, q in [(.0, .84), (-.012, .95), (-.012, 1.03), (.004, 1.06), (.024, 1.055), (.04, 1.02), (.06, 1.0)] + [(.06 + .94 * k / 11, 1.0) for k in range(1, 12)]: rows.append([p(t, u, q) for t in T])
    nappe(rows, B["head"], "accent")
_voile()
loft([(HC - .335, .168, .138, .0), (HC - .325, .18, .15, .0), (HC - .3, .18, .152, .0), (HC - .24, .16, .145, .0), (HC - .17, .15, .15, .004), (HC - .1, .17, .16, .01)], lambda p: (B["head"], B["chest"], ss(HC - .14, HC - .28, p.z)), "accent", u=26)
tube(courbe([(-.1, -.115, HC - .22), (0, -.156, HC - .255), (.11, -.115, HC - .29)], 4), [.006, .01, .012, .013, .014, .013, .012, .01, .006], lambda p: (B["head"], B["chest"], ss(HC - .14, HC - .28, p.z)), "accent", u=8)
_CO = (1.075, .03, .012, .075, .42, .42)                             # le tour d'une coiffe : un plan incliné, haut sur le front
model("calot"); scalp(*_CO[:4], "accent", _CO[4], _CO[5], creux=0); bord(*_CO, "accent", .014, .024)
model("cap"); scalp(1.1, .034, .012, .085, "accent", .62, .36, creux=0); bord(1.1, .034, .012, .085, .62, .36, "accent", .01, .02); visiere(1.1, .034, .012, .085, .62, .36, "accent", chute=.004); ball((0, .015, HC + .281), (.02, .02, .01), B["head"], "accent", u=10, v=6)
box((0, -.226, HC + .218), (.06, .012, .04), B["head"], "#F0C24B", NOINK, .008, rot=(math.radians(-32), 0, 0))
model("helmet")                                                      # le casque chromé des pompiers : la bombe, le cimier, la plaque, le bavolet
_CA = (1.17, .04, .012, .075, .36, .3); scalp(*_CA[:4], "#D7DEE5", _CA[4], _CA[5], creux=0); bord(*_CA, "#AEB9C4", .014, .018); visiere(*_CA, "#D7DEE5", 56, .06, .02, .014)
for s in (1, -1): tube([sur(math.radians(s * q), math.radians(58), [HR[j] * _CA[0] for j in range(3)], _CA[1], _CA[2], 1.002) for q in range(28, 101, 9)], [(.002, .002), (.013, .006), (.017, .007), (.013, .006), (.002, .002)], B["head"], WHITE, NOINK, u=8)      # le reflet
tube(courbe([(0, -.2, HC + .24), (0, -.08, HC + .305), (0, .06, HC + .31), (0, .2, HC + .22)], 4), [(.012, .012)] + [(.017, .026)] * 11 + [(.012, .012)], B["head"], "#AEB9C4", u=10)
ball((0, -.262, HC + .205), (.075, .02, .05), B["head"], "#F0B429", GLOSS, u=18, v=10, rot=(math.radians(-24), 0, 0)); ball((0, -.283, HC + .21), (.03, .01, .026), B["head"], "#E5484D", NOINK, u=12, v=7, rot=(math.radians(-24), 0, 0))
model("beard")                                                       # la barbe : elle suit la mâchoire, d'une oreille à l'autre
_ab = [-76 + 152 * i / 16 for i in range(17)]; tube([face(q, -3 - 45 * math.cos(math.radians(q * 90 / 80)) ** .8, .985 + .055 * math.cos(math.radians(q))) for q in _ab], [.02 + .036 * math.cos(math.radians(q * 90 / 84)) ** .7 for q in _ab], B["head"], "hair", u=12)
model("moustache")
for _, s in SIDES: tube(courbe([face(0, -10, 1.03), face(s * 9, -10.5, 1.04), face(s * 17, -15, 1.0)], 3), [.016, .018, .019, .018, .015, .01, .005], B["head"], "hair", NOINK, u=8)
model("glasses")
for _, s in SIDES:
    ring(face(s * 23, 6, 1.06), .046, .007, B["head"], "#20303F", NOINK, axis="y", u=20, v=6, rot=(pi / 2, 0, math.radians(s * 23)))
    tube(courbe([face(s * 36, 7, 1.055), face(s * 50, 6.5, 1.05), face(s * 66, 5, 1.045), face(s * 82, 3, 1.04)], 2), .006, B["head"], "#20303F", NOINK, u=6)
tube([face(-10, 8, 1.065), face(0, 10, 1.085), face(10, 8, 1.065)], .006, B["head"], "#20303F", NOINK, u=6)
# ---------------------------------------------------------------- les tenues
def sur_corps(x, z, out=.004):
    """Un point posé sur le devant du buste, à la hauteur z ; out : de combien il dépasse."""
    for (z0, a0, b0), (z1, a1, b1) in zip(TORSO, TORSO[1:]):
        if z <= z1: break
    t = max(0, min(1, (z - z0) / (z1 - z0))); a, b = a0 + (a1 - a0) * t + out, b0 + (b1 - b0) * t + out
    return (x, -b * math.sqrt(max(0, 1 - (x / a) ** 2)), z)
def piece(x, z, w, h, bone, color, ep=.004, r=.35, flag=NOINK, n=6):
    """Un morceau d'étoffe cousu sur le buste : une poche, un badge, un liseré. Il en épouse la courbe."""
    F = [[sur_corps(x + w * (i / n - .5), z + h * (j / 2 - .5), .001) for i in range(n + 1)] for j in range(3)]; bm = bmesh.new(); f = [[bm.verts.new((p[0], p[1] - ep, p[2])) for p in rw] for rw in F]; g = [[bm.verts.new((p[0], p[1] + .01, p[2])) for p in rw] for rw in F]
    for j in range(2):
        for i in range(n): bm.faces.new((f[j][i], f[j][i + 1], f[j + 1][i + 1], f[j + 1][i]))
    L = [(0, i) for i in range(n + 1)] + [(1, n), (2, n)] + [(2, i) for i in range(n - 1, -1, -1)] + [(1, 0)]
    for (a, b), (c, d) in zip(L, L[1:] + L[:1]): bm.faces.new((f[a][b], g[a][b], g[c][d], f[c][d]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = put(bm, bone, color, flag, smooth=False); return o
def ligne(P, r, bone, color, n=3, u=6): return tube(courbe(P, n) if n else P, r, bone, color, NOINK, u=u)
model("coat")                                                        # la blouse du médecin, ouverte, longue : revers, boutons, poches, stylos
W_ = [(.9, .085, .078), (.865, .136, .11), (.81, .168, .13), (.7, .178, .15), (.58, .184, .156), (.48, .188, .16), (.38, .2, .172), (.29, .212, .184)]
_pan = lambda p: (B["hips"], B["chest"], ss(.5, .66, p.z)) if p.z > .47 else (B["hips"], B["thighL"] if p.x > 0 else B["thighR"], .6 * ss(.47, .3, p.z) * min(1, abs(p.x) / .1))
loft(W_, _pan, "accent", u=26, a0=math.radians(17), a1=math.radians(343), thick=-.014)
sleeve("accent", True, .06, .003)
for n, s in SIDES:
    tube(courbe([(s * .062, -.062, .892), (s * .078, -.104, .855), (s * .074, -.137, .8), (s * .054, -.152, .735)], 3), [(.01, .006), (.017, .007), (.023, .008), (.026, .009), (.027, .009), (.025, .009), (.02, .009), (.013, .008), (.006, .006)], B["chest"], "accent", u=10)      # le revers
    ligne([(s * .066, -.139, .86), (s * .097, -.139, .79), (s * .058, -.162, .72)], .0032, B["chest"], "#B9C6D3", 4, 5)
    box((s * .122, -.143, .53), (.078, .012, .074), B["hips"], "accent", MATTE, .006, rot=(0, 0, math.radians(s * 32))); box((s * .1235, -.146, .563), (.08, .013, .012), B["hips"], "#C5D0DB", NOINK, .003, rot=(0, 0, math.radians(s * 32)))
    ring((s * SX, 0, SHO - .29), .055, .006, B["fore" + n], "#C5D0DB", NOINK, u=16, v=5)
for z in (.66, .585): cyl((-.062, -.158 - (.66 - z) * .08, z), .009, .008, B["chest"] if z > .6 else B["hips"], "#9FB0C0", NOINK, axis="y", u=10, bevel=.002)
box((.098, -.147, .752), (.05, .012, .034), B["chest"], WHITE, NOINK, .004, rot=(math.radians(-6), 0, math.radians(24))); box((.0985, -.1535, .76), (.05, .004, .012), B["chest"], "#22B8D6", NOINK, .001, rot=(math.radians(-6), 0, math.radians(24)))
for k, c in enumerate(("#22B8D6", "#E5484D")): tube([(-.1 - .016 * k, -.14 + .008 * k, .715), (-.1 - .016 * k, -.141 + .008 * k, .77)], .0055, B["chest"], c, NOINK, u=6)
ligne([(-.125, -.133, .722), (-.105, -.144, .72), (-.082, -.152, .722)], .0035, B["chest"], "#B9C6D3", 2, 5)
model("tunic")                                                       # la tunique de soin : col en V, poches plaquées, badge
tube([(-.066, -.066, .895), (-.05, -.1, .868), (-.026, -.126, .825), (0, -.142, .785), (.026, -.126, .825), (.05, -.1, .868), (.066, -.066, .895)], .011, B["chest"], WHITE, NOINK, u=7)
for s in (1, -1): piece(s * .085, .582, .086, .012, B["hips"], "accent", .008)
piece(.082, .742, .056, .036, B["chest"], WHITE, .006); piece(.082, .752, .056, .012, B["chest"], "accent", .008); piece(.074, .735, .03, .004, B["chest"], "#9FB0C0", .008)
model("stetho")
tube(courbe([(.07, .055, .9), (.088, .0, .905), (.09, -.108, .866), (.079, -.147, .8), (.05, -.165, .74), (.0, -.174, .69), (-.05, -.165, .74), (-.079, -.147, .8), (-.09, -.108, .866), (-.088, .0, .905), (-.07, .055, .9)], 4), .0095, B["chest"], "#1D3A5C", NOINK, u=7)
tube([(0, -.174, .69), (.006, -.174, .66), (.012, -.169, .628)], .0095, B["chest"], "#1D3A5C", NOINK, u=7); cyl((.012, -.172, .608), .026, .016, B["chest"], "#C9D3DC", GLOSS, axis="y", u=18, bevel=.004); cyl((.012, -.182, .608), .017, .004, B["chest"], "#7E8FA0", NOINK, axis="y", u=14, bevel=0)
model("vest")                                                        # le gilet haute visibilité : ouvert devant, bandes argent, bretelles
_gilet = [(.535, .177, .15), (.56, .181, .154), (.65, .177, .15), (.74, .176, .142), (.81, .163, .126), (.852, .13, .106)]
loft(_gilet, spine, "accent", u=26, a0=math.radians(9), a1=math.radians(351), thick=-.01)
for z, rx, ry in ((.605, .183, .1565), (.685, .1812, .1505)): loft([(z - .017, rx + .0005, ry + .001), (z + .017, rx - .0003, ry - .001)], spine, "#E6ECF1", NOINK, u=26, a0=math.radians(9), a1=math.radians(351), thick=-.012)
for s in (1, -1): tube([sur_corps(s * .098, z, .022) for z in (.7, .72, .74, .76, .78, .8, .815)], (.014, .007), B["chest"], "#E6ECF1", NOINK, u=8)
model("redband"); loft([(.735, .1695, .1355), (.775, .167, .13)], B["chest"], "accent", NOINK, u=24); piece(.078, .82, .05, .016, B["chest"], WHITE, .005)      # la bande rouge des sapeurs-pompiers
model("belt"); loft([(.503, .1735, .1445), (.54, .1745, .1465)], B["hips"], "#151C26", u=24); box((0, -.149, .522), (.056, .012, .04), B["hips"], "#C9D3DC", GLOSS, .006); box((0, -.156, .522), (.03, .006, .02), B["hips"], "#151C26", NOINK, .002)
box((.172, -.03, .495), (.034, .062, .09), B["hips"], "#151C26", bevel=.012); box((.178, -.03, .525), (.034, .066, .03), B["hips"], "#2B3A4E", bevel=.008); tube([(-.172, -.04, .5), (-.18, -.04, .42)], .014, B["hips"], "#2B3A4E", u=8); box((-.172, .03, .5), (.03, .045, .07), B["hips"], "#2B3A4E", bevel=.008)
model("tie"); prism([(-.139, .845), (-.156, .82), (-.158, .64), (-.146, .612), (-.144, .845)], -.02, .02, B["chest"], "accent", MATTE, .004); box((0, -.144, .85), (.036, .02, .03), B["chest"], "accent", MATTE, .007)
box((0, -.16, .7), (.05, .006, .007), B["chest"], "#C9D3DC", NOINK, .001); cyl((.085, -.13, .765), .02, .01, B["chest"], "#F0C24B", NOINK, axis="y", u=6, bevel=.002)
for s in (1, -1): tube([(s * .062, -.066, .9), (s * .055, -.106, .872), (s * .022, -.14, .84)], [(.012, .008), (.02, .009), (.006, .006)], B["chest"], "top", u=8)
model("scarf"); ring((0, -.005, .905), .088, .036, B["chest"], "accent", u=22, v=9); ball((.055, -.102, .885), (.034, .026, .03), B["chest"], "accent", u=12, v=8)
for x0, x1, z1 in ((.05, .078, .67), (.045, .018, .72)): tube(courbe([(x0, -.108, .88), ((x0 + x1) / 2 + .004, -.146, .79), (x1, -.158, z1)], 3), [(.018, .014), (.026, .015), (.03, .014), (.031, .013), (.032, .012), (.032, .011), (.032, .01)], B["chest"], "accent", u=10); [tube([(x1 + .013 * k, -.158, z1 - .004), (x1 + .014 * k, -.157, z1 - .034)], .005, B["chest"], "accent", NOINK, u=5) for k in (-1.6, -.5, .6, 1.7)]
model("hood"); ring((0, .015, .9), .1, .032, B["chest"], "top", u=22, v=9); tube(courbe([(0, .105, .905), (0, .158, .85), (0, .162, .78), (0, .14, .73)], 3), [(.085, .03), (.1, .042), (.108, .05), (.108, .052), (.1, .05), (.088, .044), (.072, .036), (.055, .028), (.036, .018), (.02, .01)], B["chest"], "top", u=16)
for s in (1, -1): ligne([(s * .034, -.112, .872), (s * .036, -.138, .82), (s * .039, -.148, .755)], .0055, B["chest"], WHITE); ball((s * .039, -.149, .75), .0085, B["chest"], WHITE, NOINK, u=8, v=6)
tube([sur_corps(x, .56 + .034 * ss(.09, .06, abs(x)), .002) for x in [-.095 + .19 * i / 16 for i in range(17)]], .0045, B["hips"], WHITE, NOINK, u=6)
model("stripes")
for z, rx, ry in ((.59, .1725, .1445), (.66, .1685, .1405), (.73, .1675, .1335)): loft([(z - .013, rx, ry), (z + .013, rx, ry)], spine, "accent", NOINK, u=24)
model("dress")
_jupe = lambda p: (B["hips"], B["thighL"] if p.x > 0 else B["thighR"], .55 * ss(.48, .32, p.z) * min(1, abs(p.x) / .1))
loft([(.56, .176, .148), (.46, .195, .168), (.36, .222, .19), (.3, .232, .198), (.285, .225, .19)], _jupe, "top", u=26); loft([(.318, .2315, .1975), (.334, .2292, .1958)], _jupe, "accent", NOINK, u=26); loft([(.553, .1795, .1515), (.578, .178, .1505)], B["hips"], "accent", NOINK, u=26)
model("gown")                                                        # la chemise d'hôpital, à pois : encolure, biais, liens dans le dos
loft([(.9, .08, .073), (.862, .136, .108), (.81, .166, .126), (.7, .174, .146), (.56, .18, .152), (.46, .192, .164), (.36, .208, .178), (.31, .212, .18), (.3, .2, .17)], lambda p: (B["hips"], B["chest"], ss(.5, .66, p.z)) if p.z > .47 else (B["hips"], B["thighL"] if p.x > 0 else B["thighR"], .75 * ss(.47, .32, p.z) * min(1, abs(p.x) / .1)), "#CFE8F5", u=26)
galon([(math.sin(t) * .086, -math.cos(t) * .08, .895) for t in [2 * pi * i / 24 for i in range(24)]], [(math.sin(t), -math.cos(t)) for t in [2 * pi * i / 24 for i in range(24)]], .009, .009, B["chest"], "#8FC4DF", NOINK, 6)
_CH = [(.36, .208, .178), (.46, .192, .164), (.56, .18, .152), (.7, .174, .146), (.81, .166, .126), (.862, .136, .108)]
for j in range(7):                                                   # les pois, en quinconce
    for i in range(12):
        a, z = 2 * pi * (i + .5 * (j % 2)) / 12, .375 + .072 * j
        for (z0, a0, b0), (z1, a1, b1) in zip(_CH, _CH[1:]):
            if z <= z1: break
        t = (z - z0) / (z1 - z0); ball((math.sin(a) * (a0 + (a1 - a0) * t), -math.cos(a) * (b0 + (b1 - b0) * t), z), (.0095, .0095, .0095), (lambda p: (B["hips"], B["chest"], ss(.5, .66, p.z))) if z > .47 else (lambda p: (B["hips"], B["thighL"] if p.x > 0 else B["thighR"], .75 * ss(.47, .32, p.z) * min(1, abs(p.x) / .1))), "#6FB4D4", NOINK, u=7, v=5)
for z in (.84, .7): x = .02; tube([(-x, .118 if z > .8 else .148, z), (-.045, .125 if z > .8 else .156, z - .035)], .005, B["chest"], "#8FC4DF", NOINK, u=5); tube([(x, .118 if z > .8 else .148, z), (.04, .125 if z > .8 else .156, z - .04)], .005, B["chest"], "#8FC4DF", NOINK, u=5); ball((0, .12 if z > .8 else .15, z), .011, B["chest"], "#8FC4DF", NOINK, u=8, v=6)
sleeve("#CFE8F5", False, .062)

# ---------------------------------------------------------------- les soins et ce qu'on tient
PLASTER = "#F7F4EC"
fore = lambda n: B["fore" + n]
model("castArm")                                                     # un plâtre à l'avant-bras gauche, ses tours de bande, un petit cœur
_wa = bend(B["armL"], B["foreL"], SHO - ELB, .03)
tube([(SX, 0, SHO - .13), (SX, 0, SHO - .165), (SX, 0, SHO - .2), (SX, 0, SHO - .25), (SX, 0, SHO - .3)], [.062, .061, .06, .058, .056], _wa, "prop", u=16)
for z, r in ((.128, .0605), (.303, .0555)): ring((SX, 0, SHO - z), r, .0085, _wa, WHITE, u=18, v=6)      # le jersey qui dépasse
tube([(SX + .058, -.012 + .05 * k / 8, SHO - .19 + .006 * math.sin(k * 2.4)) for k in range(9)], .0028, fore("L"), INK, NOINK, u=5); tube([(SX + .056, .0 + .036 * k / 6, SHO - .262 + .005 * math.sin(k * 2.9)) for k in range(7)], .0026, fore("L"), "#2C6FD1", NOINK, u=5)
for z, r in ((.15, .0625), (.195, .061), (.24, .0595), (.285, .0575)): ring((SX, 0, SHO - z), r, .004, _wa, "#DDD7C7", NOINK, u=18, v=5, rot=(math.radians(9), 0, 0))
for s in (1, -1): ball((SX + .052, -.024 + s * .006, SHO - .222), (.007, .008, .008), fore("L"), "#E5484D", NOINK, u=8, v=6)
ball((SX + .053, -.024, SHO - .231), (.006, .007, .009), fore("L"), "#E5484D", NOINK, u=8, v=6)
model("sling")                                                       # l'écharpe, nouée derrière la nuque
tube(courbe([(.13, -.07, .67), (.1, -.13, .74), (.0, -.13, .83), (-.09, -.05, .885), (-.05, .07, .9), (.03, .08, .895)], 3), [(.034, .02), (.032, .018), (.03, .016), (.028, .014), (.026, .013), (.024, .012), (.022, .012), (.02, .012), (.019, .012), (.018, .012), (.017, .012), (.016, .012), (.016, .012), (.015, .012), (.014, .012), (.013, .012)], B["chest"], "#5B9BD5", u=10); ball((-.07, .045, .9), (.022, .02, .018), B["chest"], "#5B9BD5", u=10, v=7)
model("castLeg")
_wl = bend(B["thighR"], B["shinR"], KNEE, .055)
tube([(-HX, 0, .31), (-HX, 0, .26), (-HX, 0, .2), (-HX, 0, .14), (-HX, 0, .09)], [.09, .087, .083, .079, .077], _wl, "prop", u=16); ring((-HX, 0, .312), .089, .009, _wl, WHITE, u=20, v=6)
for k in range(5): ball((-HX - .04 + .02 * k, -.158 + .004 * abs(k - 1.4) ** 1.6, .055), (.0125 + .004 * (k == 4), .018, .0125 + .003 * (k == 4)), B["footR"], "skin", u=9, v=6)      # les orteils
tube([(-HX - .05 + .1 * k / 9, -.0775 + .9 * (-.05 + .1 * k / 9) ** 2 * 6, .2 + .007 * math.sin(k * 2.2)) for k in range(10)], .003, B["shinR"], INK, NOINK, u=5); ball((-HX + .03, -.074, .245), (.012, .008, .012), B["shinR"], "#E5484D", NOINK, u=8, v=6)
ball((-HX, -.036, .062), (.077, .122, .063), B["footR"], "prop", u=18, v=11); ring((-HX, -.146, .056), .043, .009, B["footR"], WHITE, axis="y", u=16, v=6); box((-HX, -.036, .012), (.13, .22, .024), B["footR"], "#8A97A5", bevel=.011)
for z, r in ((.13, .078), (.175, .0795), (.22, .0815), (.265, .0835)): ring((-HX, 0, z), r, .0045, B["shinR"], "#DDD7C7", NOINK, u=18, v=5, rot=(math.radians(8), 0, 0))
model("splint")                                                      # l'attelle : deux montants, trois sangles et leurs boucles
for s in (-1, 1): box((-HX + s * .076, 0, .18), (.018, .062, .26), B["shinR"], "#F08C3A", bevel=.008)
for z in (.085, .18, .275): loft([(z - .012, .083, .078), (z + .012, .083, .078)], B["shinR"], "#24415F", NOINK, u=18) ; [o.data.transform(Matrix.Translation((-HX, 0, 0))) for o, *_ in CUR[-1:]]; box((-HX, -.08, z), (.026, .012, .028), B["shinR"], "#C9D3DC", NOINK, .004)
model("bandHead")                                                    # le bandage : une calotte de gaze, ses tours de bande, une compresse
scalp(1.095, .03, .016, .085, "#FBFAF6", .42, .42, creux=0)
for k, (c, f) in enumerate(((.085, .42), (.118, .36), (.15, .46))): bord(1.095, .03, .016, c, f, f, "#FBFAF6" if k % 2 else "#EDE9DF", .009, .021, .012, NOINK)
ball(face(28, 46, 1.125), (.04, .014, .03), B["head"], WHITE, NOINK, u=12, v=7, rot=(math.radians(-36), 0, math.radians(28))); ball(face(28, 46, 1.16), (.02, .01, .015), B["head"], "#E86A6A", NOINK, u=10, v=6, rot=(math.radians(-36), 0, math.radians(28)))
model("bandHand"); tube([(-SX, 0, SHO - .255), (-SX, 0, SHO - .3), (-SX, 0, SHO - .345)], [.047, .055, .06], fore("R"), "#FBFAF6", u=14)
for z, r in ((.27, .0505), (.305, .057), (.335, .0605)): ring((-SX, 0, SHO - z), r, .0035, fore("R"), "#DDD7C7", NOINK, u=16, v=5, rot=(math.radians(14), 0, 0))
model("bandKnee"); _wk = bend(B["thighL"], B["shinL"], KNEE, .055); tube([(HX, 0, KNEE + .06), (HX, 0, KNEE + .03), (HX, 0, KNEE), (HX, 0, KNEE - .03), (HX, 0, KNEE - .06)], [.087, .087, .086, .085, .083], _wk, "#FBFAF6", u=14)
for z in (.035, 0, -.035): ring((HX, 0, KNEE + z), .0865, .0035, _wk, "#DDD7C7", NOINK, u=18, v=5, rot=(math.radians(10), 0, 0))
model("collar"); loft([(.895, .115, .11), (.915, .122, .117), (.94, .126, .121), (.965, .125, .126), (.985, .119, .129)], B["head"], "#F3EBD9", u=22); ring((0, 0, .94), .1245, .013, B["head"], "#5B9BD5", NOINK, u=24, v=6); cyl((0, -.126, .935), .018, .012, B["head"], "#C9BFA9", NOINK, axis="y", u=12, bevel=.002)
model("mask")                                                        # le masque chirurgical : il couvre le nez, deux plis, une barrette, les élastiques
ball(face(0, -17, .94), (.128, .082, .086), B["head"], "#A9DBEE", u=20, v=12)
for el in (-13, -22): tube([(math.sin(q) * .128 * .985, face(0, -17, .94)[1] - math.cos(q) * .082 * 1.0, face(0, el, .98)[2]) for q in [math.radians(v) for v in range(-60, 61, 20)]], .0042, B["head"], "#7FBFD9", NOINK, u=5)
for _, s in SIDES: tube([face(s * a, -9 + 12 * (a - 28) / 60, 1.015) for a in range(28, 89, 10)], .0055, B["head"], WHITE, NOINK, u=5); tube([face(s * a, -24 + 24 * (a - 28) / 60, 1.015) for a in range(28, 89, 10)], .0055, B["head"], WHITE, NOINK, u=5)
model("oxygen")                                                      # le masque à oxygène, sa valve et son tuyau
ball(face(0, -14, 1.0), (.072, .064, .076), B["head"], "#BFEFE0", GLOSS, u=18, v=11); ring(face(0, -14, 1.03), .068, .008, B["head"], "#8FD9C4", NOINK, u=20, v=6, rot=(pi / 2 + math.radians(-14), 0, 0), s=(1, 1.08, 1)); cyl(face(0, -18, 1.3), .02, .03, B["head"], "#5DB9A0", axis="y", u=12, bevel=.004)
_wt = lambda p: (B["head"], B["chest"], ss(1.0, .8, p.z)); tube(courbe([face(0, -22, 1.32), (.03, -.25, .95), (.09, -.19, .8), (.16, -.12, .7), (.2, -.05, .62)], 3), .0095, _wt, "#8FD9C4", NOINK, u=7)
for _, s in SIDES: tube([face(s * a, -10 + 12 * (a - 18) / 70, 1.015) for a in range(18, 89, 10)], .0065, B["head"], "#8FD9C4", NOINK, u=6)
model("cuff"); tube([(SX, 0, SHO - .05), (SX, 0, SHO - .09), (SX, 0, SHO - .13)], [.077, .079, .076], B["armL"], "#2A4B78", u=16); box((SX + .01, -.077, SHO - .09), (.045, .008, .05), B["armL"], "#8FB0D6", NOINK, .003); tube(courbe([(SX + .05, -.04, SHO - .12), (SX + .085, -.09, SHO - .19), (SX + .09, -.14, SHO - .28), (SX + .04, -.19, SHO - .37)], 3), .008, B["armL"], "#2B3A4E", NOINK, u=6); ball((SX + .035, -.195, SHO - .385), (.017, .017, .026), B["armL"], "#2B3A4E", NOINK, u=10, v=7)
model("electrodes")                                                  # cinq pastilles, leurs fils réunis sur le côté
for x, z in ((-.06, .8), (.07, .78), (.02, .7), (.1, .66), (-.08, .64)): p = sur_corps(x, z, .018); cyl((x, p[1], z), .027, .01, B["chest"], WHITE, NOINK, axis="y", u=10, bevel=.002); cyl((x, p[1] - .008, z), .015, .014, B["chest"], "#E5484D" if x > 0 else "#35A66B", NOINK, axis="y", u=8, bevel=.002); ligne([(x, p[1] - .012, z), ((x + .12) / 2, -.166 + .1 * max(0, (x + .12) / 2) ** 1.0, z - .06), (.115, -.135, .575)], .005, spine, "#3B4A5C", 3, 4)
model("bracelet"); ring((SX, 0, SHO - .285), .043, .007, fore("L"), "#FFFFFF", NOINK, u=16, v=6, s=(1, 1, 1.7)); box((SX + .012, -.045, SHO - .285), (.03, .006, .02), fore("L"), "#5BB7E5", NOINK, .002)
HZ = SHO - HAND
def crutch(n, s):
    """Une béquille : le brassard, la poignée, le tube percé, l'embout."""
    x = s * (SX + .012); b = fore(n)
    tube([(x, .05, SHO - .13), (x, .03, HZ + .06), (x, .012, HZ), (x + s * .012, .003, HZ - .2)], .014, b, "#AEBBC7", u=9); tube([(x + s * .011, .004, HZ - .18), (x + s * .03, -.01, HZ - .52)], .0105, b, "#C9D3DC", u=8); ring((x, .045, SHO - .15), .058, .012, b, "#2B3A4E", u=18, v=7)
    tube([(x, .012, HZ), (x, -.045, HZ + .004), (x, -.078, HZ + .006)], [.014, .017, .016], b, "#2B3A4E", u=9); cyl((x + s * .03, -.01, HZ - .53), .021, .04, b, "#2B3A4E", u=12); cyl((x + s * .012, .003, HZ - .19), .018, .022, b, "#5B6B7D", u=10)
    for k in range(3): q = .27 + .06 * k; ball((x + s * (.012 + .018 * (q - .2) / .32), -.0125 + .004 - .013 * (q - .2) / .32, HZ - q), .004, b, "#5B6B7D", NOINK, u=6, v=4)
model("crutches"); crutch("L", 1); crutch("R", -1)
model("cane"); tube(courbe([(-SX, -.06, HZ - .012), (-SX, -.03, HZ + .003), (-SX, .02, HZ + .002), (-SX, .045, HZ - .03), (-SX - .003, .035, HZ - .12), (-SX - .01, .0, HZ - .5)], 3), .0135, fore("R"), "#9C6B3A", u=9); cyl((-SX - .0105, -.002, HZ - .51), .018, .035, fore("R"), "#2B3A4E", u=10); ring((-SX - .003, .036, HZ - .11), .0145, .004, fore("R"), "#E0B84C", NOINK, u=12, v=5)
def held(name, fn, n="R", turn=False):
    """Un objet tenu. turn : son haut est vers l'avant de la main baissée, donc vers le ciel quand l'avant-bras est à plat."""
    model(name); x = -SX if n == "R" else SX; c = Vector((x, -.035, HZ - .02)); fn(x, c.y, c.z, fore(n))
    if turn:
        for o, *_ in CUR: o.data.transform(Matrix.Translation(c) @ Matrix.Rotation(pi / 2, 4, "X") @ Matrix.Translation(-c))
held("phone", lambda x, y, z, b: (box((x, y - .03, z), (.052, .014, .102), b, "#1B2533", bevel=.008), box((x, y - .0378, z), (.045, .003, .09), b, "#8FE3FF", GLOW, .001), box((x, y - .0395, z + .03), (.036, .002, .014), b, "#0891B2", NOINK, 0), *[box((x - .004 * (k % 2), y - .0395, z + .008 - k * .016), (.034 - .008 * (k % 2), .002, .008), b, WHITE, NOINK, 0) for k in range(3)], box((x + .013, y - .0225, z + .036), (.014, .004, .02), b, "#5B6B7D", NOINK, .002)))
held("cup", lambda x, y, z, b: (cyl((x, y - .025, z + .01), .026, .07, b, "#FFFFFF", u=18, r2=.033, bevel=.004), cyl((x, y - .025, z + .008), .0293, .03, b, "#C98E4E", NOINK, u=18, r2=.0315, bevel=0), cyl((x, y - .025, z + .046), .0345, .006, b, "#FFFFFF", u=18, bevel=.002), cyl((x, y - .025, z + .0485), .029, .004, b, "#6B4226", NOINK, u=14, bevel=0)), turn=True)
held("clipboard", lambda x, y, z, b: (box((x - .05, y - .05, z), (.17, .014, .22), b, "#C98E4E", bevel=.006), box((x - .05, y - .0585, z - .008), (.148, .005, .185), b, WHITE, NOINK, .001), box((x - .05, y - .061, z + .1), (.062, .014, .022), b, "#8A97A5", bevel=.005), tube([(x - .066, y - .064, z + .112), (x - .05, y - .066, z + .122), (x - .034, y - .064, z + .112)], .0045, b, "#8A97A5", NOINK, u=6), box((x - .083, y - .0615, z + .062), (.06, .002, .014), b, "#22B8D6", NOINK, 0), *[box((x - .05 - .012 * (k == 4), y - .0615, z + .036 - k * .024), (.11 - .024 * (k == 4), .002, .005), b, "#9FB0C0", NOINK, 0) for k in range(5)]), "L")
held("tablet", lambda x, y, z, b: (box((x - .05, y - .05, z), (.17, .016, .23), b, "#20303F", bevel=.008), box((x - .05, y - .0588, z), (.147, .003, .202), b, "#BDEFFF", GLOW, .001), box((x - .05, y - .0605, z + .09), (.147, .002, .02), b, "#0891B2", NOINK, 0), tube([(x - .1, y - .0605, z + .02), (x - .07, y - .0605, z + .02), (x - .055, y - .0605, z + .06), (x - .035, y - .0605, z - .02), (x - .02, y - .0605, z + .02), (x + .005, y - .0605, z + .02)], .004, b, "#0891B2", NOINK, u=5), *[box((x - .085 + .045 * k, y - .0605, z - .06), (.034, .002, .03), b, c, NOINK, 0) for k, c in enumerate(("#35B8A6", "#FFCB47", "#F4796B"))]), "L")
held("paper", lambda x, y, z, b: (box((x, y - .04, z - .01), (.13, .005, .17), b, WHITE, bevel=.001), box((x - .03, y - .0435, z + .056), (.045, .002, .014), b, "#22B8D6", NOINK, 0), *[box((x - .01 * (k == 4), y - .0435, z + .03 - k * .023), (.1 - .02 * (k == 4), .002, .005), b, "#9FB0C0", NOINK, 0) for k in range(5)]))
held("bag", lambda x, y, z, b: (box((x, 0, z - .14), (.075, .2, .15), b, "prop", bevel=.028, seg=3), box((x - .004, 0, z - .1), (.078, .204, .07), b, "prop", bevel=.024, seg=3), box((x - .044, 0, z - .128), (.008, .03, .026), b, "#F0C24B", NOINK, .003), ring((x, 0, z - .04), .06, .009, b, "prop", axis="x", u=20, v=7)))
held("snack", lambda x, y, z, b: (box((x, y - .03, z + .008), (.046, .024, .1), b, "#E5484D", bevel=.008), box((x, y - .0425, z + .01), (.034, .002, .03), b, "#FFE08A", NOINK, .001), box((x, y - .03, z + .06), (.034, .018, .044), b, "#8A5A33", bevel=.006), *[box((x, y - .0395, z + .058 + .015 * k), (.026, .002, .003), b, "#6B4226", NOINK, 0) for k in (0, 1)]))
held("syringe", lambda x, y, z, b: (cyl((x, y - .06, z), .013, .075, b, "#D9F6FF", GLOSS, axis="y", u=12, bevel=.003), cyl((x, y - .075, z), .0136, .038, b, "#8FD8F2", NOINK, axis="y", u=12, bevel=0), cyl((x, y - .102, z), .006, .014, b, "#5BB7E5", NOINK, axis="y", u=8, bevel=0), cyl((x, y - .13, z), .0032, .05, b, "#8A97A5", NOINK, axis="y", u=6, bevel=0), cyl((x, y - .01, z), .005, .05, b, "#8A97A5", NOINK, axis="y", u=6, bevel=0), cyl((x, y + .014, z), .012, .005, b, "#8A97A5", NOINK, axis="y", u=10, bevel=0), box((x, y - .023, z), (.042, .005, .014), b, "#C9D3DC", NOINK, .002)), turn=True)
held("spray", lambda x, y, z, b: (tube([(x, y - .02, z - .07), (x, y - .02, z - .01), (x, y - .02, z + .02), (x, y - .02, z + .045)], [.034, .034, .026, .014], b, "#6CC7E8", u=14), cyl((x, y - .02, z - .035), .0355, .036, b, WHITE, NOINK, u=14, bevel=0), box((x, y - .036, z + .064), (.026, .07, .026), b, "#E5484D", bevel=.007), cyl((x, y - .076, z + .066), .008, .014, b, WHITE, axis="y", u=8, bevel=.002), box((x, y - .048, z + .04), (.014, .012, .036), b, "#E5484D", bevel=.004, rot=(math.radians(-18), 0, 0))), "L", turn=True)
def _chiffon(x, y, z, b):
    """Un chiffon plié dans la main, ses plis, son liseré."""
    n = 26; T = [2 * pi * i / n for i in range(n)]; f = lambda t, q, h: (x + math.cos(t) * .078 * q * (1 + .1 * math.sin(4 * t)), y - .01 + math.sin(t) * .088 * q * (1 + .1 * math.sin(4 * t + .6)), z - .035 + h + .012 * q * math.sin(5 * t))
    nappe([[f(t, .25, .02) for t in T], [f(t, .7, .015) for t in T], [f(t, 1, .002) for t in T], [f(t, .98, -.008) for t in T], [f(t, .4, -.012) for t in T]], b, "#FFD66B"); tube([f(t, .84, .012) for t in T + T[:1]], .0035, b, "#F0A93A", NOINK, u=5, caps=False)
held("rag", _chiffon)
held("tubes", lambda x, y, z, b: (box((x, y - .03, z - .012), (.108, .05, .024), b, WHITE, bevel=.006), box((x, y - .03, z + .024), (.108, .046, .008), b, WHITE, bevel=.002), *[cyl((x - .033 + .033 * k, y - .03, z + .027), .0095, .07, b, "#F6E3E3", GLOSS, u=10, bevel=.002) for k in range(3)], *[cyl((x - .033 + .033 * k, y - .03, z + .014), .0102, .036, b, "#B3202B", NOINK, u=10, bevel=0) for k in range(3)], *[cyl((x - .033 + .033 * k, y - .03, z + .066), .0115, .016, b, c, u=10, bevel=.003) for k, c in enumerate(("#C2323A", "#7B4BB3", "#2B8F8A"))]), "L", turn=True)
held("xray", lambda x, y, z, b: (box((x - .02, y - .05, z + .05), (.2, .008, .25), b, "#14283F", GLOSS, .005), tube([(x - .03, y - .056, z - .05), (x - .028, y - .056, z + .04), (x - .025, y - .056, z + .145)], [(.012, .003), (.009, .003), (.014, .003)], b, "#CFE6F5", NOINK, u=8), tube([(x + .005, y - .056, z - .05), (x + .007, y - .056, z + .04), (x + .005, y - .056, z + .125)], [(.01, .003), (.007, .003), (.011, .003)], b, "#CFE6F5", NOINK, u=8), *[tube([(x - .045 + .02 * k, y - .056, z - .045), (x - .052 + .025 * k, y - .056, z - .055), (x - .06 + .03 * k, y - .056, z - .062)], (.005, .003), b, "#CFE6F5", NOINK, u=6) for k in range(4)], box((x + .055, y - .0555, z + .155), (.03, .003, .014), b, "#CFE6F5", NOINK, 0), *[tube([(x + e, y - .0445, z - .05), (x + e * .9, y - .0445, z + .04), (x + e, y - .0445, z + q)], [(w, .003), (w * .75, .003), (w * 1.15, .003)], b, "#CFE6F5", NOINK, u=8) for e, q, w in ((-.035, .145, .012), (-.002, .125, .01))], *[tube([(x - .045 + .02 * k, y - .0445, z - .045), (x - .06 + .03 * k, y - .0445, z - .062)], (.005, .003), b, "#CFE6F5", NOINK, u=6) for k in range(4)]))
held("penlight", lambda x, y, z, b: (cyl((x, y - .055, z), .009, .09, b, "#2B3A4E", axis="y", u=10, bevel=.002), cyl((x, y - .098, z), .0115, .02, b, "#C9D3DC", axis="y", u=10, bevel=.002), box((x, y - .03, z + .011), (.004, .05, .006), b, "#C9D3DC", NOINK, .001), ball((x, y - .11, z), .01, b, "#FFF3B0", GLOW, u=10, v=6)), turn=True)
held("teddy", lambda x, y, z, b: (ball((x, y - .05, z - .03), (.05, .045, .06), b, "#B9834E", u=14, v=10), ball((x, y - .088, z - .035), (.03, .014, .038), b, "#EBCFA3", NOINK, u=12, v=8), ball((x, y - .055, z + .055), .047, b, "#B9834E", u=14, v=10), *[ball((x + s * .034, y - .05, z + .095), .018, b, "#B9834E", u=10, v=7) for s in (1, -1)], *[ball((x + s * .035, y - .063, z + .095), (.01, .008, .01), b, "#EBCFA3", NOINK, u=8, v=5) for s in (1, -1)], ball((x, y - .098, z + .045), (.022, .014, .017), b, "#EBCFA3", NOINK, u=10, v=7), ball((x, y - .111, z + .051), (.007, .005, .005), b, INK, NOINK, u=8, v=5), *[ball((x + s * .017, y - .097, z + .068), .006, b, INK, NOINK, u=8, v=5) for s in (1, -1)], *[ball((x + s * .04, y - .066, z - .08), (.022, .026, .022), b, "#B9834E", u=10, v=7) for s in (1, -1)], *[tube([(x + s * .036, y - .055, z + .002), (x + s * .062, y - .078, z - .022)], [.016, .014], b, "#B9834E", u=8) for s in (1, -1)], *[ball((x + s * .018, y - .09, z + .012), (.016, .009, .011), b, "#E5484D", NOINK, u=8, v=6) for s in (1, -1)]), "L", turn=True)
held("ice", lambda x, y, z, b: (ball((x, y - .03, z), (.06, .035, .055), b, "#9ED8F2", GLOSS, u=16, v=10), cyl((x, y - .03, z + .055), .02, .022, b, "#E5484D", u=12, bevel=.004), *[box((x - .02 + .022 * k, y - .063 + .004 * (k != 1), z - .012 * (k % 2)), (.017, .006, .017), b, "#DDF4FB", NOINK, .003, rot=(0, .5 * k, 0)) for k in range(3)]))
held("mop", lambda x, y, z, b: (tube([(x, y - .02, z + .45), (x, y - .02, z - .42)], .013, b, "#E9B44C", u=9), cyl((x, y - .02, z + .45), .0165, .07, b, "#2B3A4E", u=10), cyl((x, y - .025, z - .42), .026, .05, b, "#3D6FD6", u=12, r2=.018), *[tube(courbe([(x + math.cos(t) * .015, y - .03 + math.sin(t) * .015, z - .43), (x + math.cos(t) * .07, y - .03 + math.sin(t) * .06, z - .455), (x + math.cos(t) * .115, y - .03 + math.sin(t) * .095, z - .488)], 2), [.014, .017, .018, .017, .013], b, "#EAF6FB" if k % 2 else "#CFE6F0", u=7) for k, t in enumerate([2 * pi * i / 12 for i in range(12)])]))
held("kit", lambda x, y, z, b: (box((x, 0, z - .13), (.14, .3, .2), b, "prop", bevel=.035, seg=3), cordon((x, 0, z - .1), .14, .3, .035, b, "#20303F", .003, .005), box((x - .072, 0, z - .15), (.008, .03, .09), b, WHITE, NOINK, .002), box((x - .072, 0, z - .15), (.008, .09, .03), b, WHITE, NOINK, .002), *[box((x - .073, s * .1, z - .1), (.01, .026, .034), b, "#C9D3DC", NOINK, .003) for s in (1, -1)], ring((x, 0, z - .02), .045, .011, b, "#20303F", axis="x", u=18, v=7)))
model("backpack")                                                    # le sac d'écolier : la poche, les fermetures, les bretelles
tube([(0, .195, .575), (0, .2, .62), (0, .205, .72), (0, .205, .8), (0, .2, .83)], [(.112, .07), (.12, .078), (.12, .078), (.112, .072), (.1, .06)], B["chest"], "prop", u=18); box((0, .275, .635), (.15, .04, .11), B["chest"], "prop", bevel=.018); box((0, .297, .675), (.12, .006, .008), B["chest"], WHITE, NOINK, .002); tube([(-.075, .272, .755), (-.05, .28, .79), (.05, .28, .79), (.075, .272, .755)], .0045, B["chest"], WHITE, NOINK, u=5); tube([(-.03, .2, .86), (-.02, .2, .895), (.02, .2, .895), (.03, .2, .86)], .008, B["chest"], "#20303F", NOINK, u=6)
for s in (1, -1): tube(courbe([(s * .095, .14, .85), (s * .1, .06, .9), (s * .103, -.05, .878), (s * .1, -.13, .79), (s * .118, -.118, .68), (s * .152, -.05, .6), (s * .14, .1, .59)], 3), (.013, .008), B["chest"], "prop", u=8)
model("blanket")                                                     # le drap sur un patient couché : sur les jambes et le ventre ; le haut est replié
_wb = lambda p: (B["hips"], (B["shinL"] if p.x > 0 else B["shinR"]) if p.z < .24 else (B["thighL"] if p.x > 0 else B["thighR"]), ss(.46, .34, p.z)) if p.z < .5 else (B["hips"], B["chest"], ss(.5, .66, p.z))
loft([(.12, .15, .1), (.2, .165, .118), (.34, .182, .135), (.5, .198, .158), (.64, .2, .165), (.68, .19, .155)], _wb, "cloth", u=26, a0=math.radians(-100), a1=math.radians(100), thick=-.018)
loft([(.59, .206, .1695), (.6, .209, .1735), (.655, .207, .172), (.688, .194, .16)], _wb, WHITE, u=26, a0=math.radians(-100), a1=math.radians(100), thick=-.01)
def couette(j0, j1, nx=34, ny=40):
    """La couette d'un lit : elle épouse le corps, plisse, et retombe sur les côtés. De j0 à j1 rangées (0 : le haut, replié)."""
    bm = bmesh.new(); V = []
    for j in range(j0, j1 + 1):
        v = j / ny; y = .15 - 1.03 * v; row_ = []
        for i in range(nx + 1):
            u = i / nx * 2 - 1; x = .47 * u; b = .47 * (1 - .24 * ss(.05, .6, v)); w = .4 - .05 * ss(.2, .8, v)
            z = .575 + b * math.exp(-abs(x / w) ** 2.2) * (1 - .9 * ss(.86, 1, v)) + (.0035 * math.sin(11 * u + 3 * v) + .002 * math.sin(23 * u - 5 * v + 1.3)) * math.exp(-(x / .16) ** 4)
            d = max(0, abs(u) - .86) / .14; z -= .2 * d * d + (.02 * math.sin(26 * v) * d); x -= math.copysign(.012 * d * d, x); z += .028 * ss(.2, .0, v) * (1 - d) - .05 * ss(.965, 1, v)
            row_.append(bm.verts.new((x, y, z)))
        V.append(row_)
    for a, b in zip(V, V[1:]):
        for i in range(nx): bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(q.normal.z for q in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm
model("duvet"); put(couette(7, 40), 0, "prop"); put(couette(0, 7), 0, "cloth")
SKEL = {"bones": BONES, "piv": PIV}
RIG = {}
RIG["duvet"] = [[0, 0, 0]]
def rig(name, **piv): RIG[name] = [list(p) for p in piv.values()]

# ---------------------------------------------------------------- ce qui roule. L'avant est vers -Y.
MET, MET2, RUB = "#B8C4CF", "#8FA0B1", "#232D39"
def castor(x, y, bone=0, frein=False):
    """Une roulette pivotante : le pneu, le moyeu, la chape, la pédale de frein. La roue traîne derrière son axe (x, y)."""
    ax, y = y, y + .028
    cyl((x, y, .06), .06, .034, bone, RUB, axis="x", u=18, bevel=.01); cyl((x, y, .06), .031, .04, bone, "#DCE4EB", NOINK, axis="x", u=12, bevel=.003)
    box((x, y, .128), (.062, .062, .02), bone, MET2, bevel=.008); cyl((x, ax, .165), .02, .07, bone, MET, u=10, bevel=.003)
    for s in (1, -1): box((x + s * .027, y, .092), (.008, .03, .07), bone, MET2, bevel=.003)
    if frein: box((x, y + .055, .118), (.036, .06, .012), bone, "#E5484D", bevel=.005)
def stretcher(name, frame, matt, pad, high=.62, pro=False):
    """Un brancard : la tête du patient vers +Y (là où l'on pousse), les pieds vers l'avant. Os 0 le cadre, os 1 le dossier."""
    model(name); h = high; seam = "#1B2838" if pro else "#58A9C1"; DK = "#2B3A4E"
    # Le plateau, ses butées, le matelas en deux morceaux et ses coutures.
    box((0, 0, h - .1), (.6, 1.86, .07), 0, frame, bevel=.03, seg=3); box((0, 0, h - .1), (.606, 1.6, .014), 0, "#FFFFFF" if pro else MET2, NOINK, .002)
    for x in (-.29, .29):
        for y in (-.92, .92): ball((x, y, h - .1), (.036, .036, .03), 0, RUB, u=16, v=10)
    box((0, -.42, h), (.62, 1.02, .13), 0, matt, bevel=.055, seg=4); box((0, .5, h), (.62, .86, .13), 1, matt, bevel=.055, seg=4)
    cordon((0, -.42, h), .62, 1.02, .055, 0, seam); cordon((0, .5, h), .62, .86, .055, 1, seam)
    for y, b in ((-.68, 0), (-.34, 0), (.34, 1)): box((0, y, h + .0655), (.5, .009, .002), b, seam, NOINK, 0)
    box((0, .74, h + .1), (.44, .28, .11), 1, pad, bevel=.05, seg=4); cordon((0, .74, h + .1), .44, .28, .05, 1, "#D5DEE6", .004, .005)
    tube([(-.262, .08, h + .05), (.262, .08, h + .05)], .0115, 0, seam, NOINK, u=8)
    # Le bas : le châssis, les roues, puis les vérins du brancard d'hôpital ou le ciseau de celui des ambulances.
    bas, ca, cb = (9, 7, 8) if pro else (0, 0, 0)                      # celui des secours se replie : le châssis remonte, le ciseau se ferme (vue.js, piètement)
    for x in (-.22, .22): tube([(x, -.6, .2), (x, .6, .2)], .02, bas, MET2, u=9)
    for y in (-.62, .62):
        box((0, y, .2), (.56, .055, .045), bas, MET2, bevel=.012)
        for x in (-.26, .26): castor(x, y, 2 + (y > 0) * 2 + (x > 0), frein=True)
    if pro:
        for s in (-1, 1):
            tube([(s * .2, -.6, .215), (s * .2, .5, h - .13)], .021, ca, "#2B3A4E", u=9); tube([(s * .165, .6, .215), (s * .165, -.5, h - .13)], .021, cb, MET, u=9); cyl((s * .183, .0, .345), .03, .07, ca, MET2, axis="x", u=12, bevel=.005)
            for y in (-.3, .16): box((s * .316, y, h - .02), (.01, .05, .13), 0, "#E5484D", bevel=.003); box((s * .3215, y, h - .035), (.008, .034, .034), 0, "#DCE4EB", NOINK, .003)
        for y in (-.5, .5): tube([(-.2, y, h - .135), (.2, y, h - .135)], .016, 0, MET2, u=8)
    else:
        box((0, 0, .222), (.42, 1.0, .02), 0, "#DCE4EB", bevel=.008); cyl((.08, -.02, .29), .055, .5, 0, "#F4F8FB", axis="y", u=16, bevel=.02); cyl((.08, .25, .29), .024, .05, 0, "#2B8F8A", axis="y", u=10); box((.08, -.1, .29), (.116, .05, .116), 0, "#2B8F8A", NOINK, .05)
        for y in (-.4, .42):
            cyl((0, y, .3), .062, .17, 0, MET2, u=16, bevel=.012); cyl((0, y, .43), .04, .16, 0, "#DCE4EB", u=14, bevel=.004)
            for z in (.262, .3, .338): ring((0, y, z), .062, .006, 0, "#7488A0", NOINK, u=18, v=5)
    # Les barrières : un cadre arrondi, quatre barreaux, la poignée qui les abaisse. Chacune son os : elle descend quand on monte ou qu'on se lève de ce côté.
    for s in (-1, 1):
        x, k = s * .335, (10 if pro else 7) + (s > 0); tube([(x, -.5, h - .05), (x, -.5, h + .16), (x, -.482, h + .204), (x, -.44, h + .22), (x, .14, h + .22), (x, .182, h + .204), (x, .2, h + .16), (x, .2, h - .05)], .0175, k, MET, u=10)
        tube([(x, -.5, h + .0), (x, .2, h + .0)], .0115, k, MET, u=8)
        for y in (-.36, -.22, -.08, .06): tube([(x, y, h + .0), (x, y, h + .215)], .0095, k, MET, u=7, caps=False)
        for y in (-.5, .2): box((s * .318, y, h - .075), (.05, .05, .045), 0, MET2, bevel=.01)
        tube([(x, -.26, h + .22), (x, -.04, h + .22)], .0225, k, DK, u=10); box((s * .342, -.15, h - .06), (.02, .11, .035), 0, "#E5484D" if not pro else "#F2B632", bevel=.008)
    # Une barre à la tête et une aux pieds : c'est de là qu'on pousse.
    for s, y0, y1, y2, dz in ((1, .9, 1.02, 1.05, .2), (-1, -.88, -1.0, -1.03, .24)):
        for x in (-.2, .2): tube(courbe([(x, y0, h - .08), (x, y1, h + .1), (x, y2, h + dz)], 3), .0185, 0, MET2, u=9)
        tube([(-.2, y2, h + dz), (.2, y2, h + dz)], .019, 0, MET2, u=10)
        for x in (-1, 1): tube([(x * .07, y2, h + dz), (x * .2, y2, h + dz)], .0265, 0, DK, u=12)
    RIG[name] = [[0, 0, 0], [0, .08, h], *[[x, y, 0] for y in (-.62, .62) for x in (-.26, .26)], [-.2, .55, 1.605], *[[0, 0, 0]] * (5 if pro else 2)]     # le cadre, le dossier, les roulettes, la poche, le ciseau et le châssis des secours, puis les deux barrières
stretcher("stretcher", "#CBD5DE", "#6FC3DA", "#FFFFFF")
stretcher("stretcherPro", "#F2B632", "#2B3A4E", "#FFFFFF", .6, True)      # celui des ambulances : jaune et noir
def poche(x, y, z, bone=0):
    """Une poche de perfusion pendue : l'œillet, le liquide, l'étiquette, la chambre compte-gouttes."""
    ring((x, y, z + .105), .012, .004, bone, MET2, NOINK, axis="y", u=12, v=5); box((x, y, z), (.1, .038, .17), bone, "#E3F8FF", bevel=.018, seg=3); box((x, y, z - .035), (.086, .041, .075), bone, "#8FD8F2", NOINK, .012); box((x, y - .0205, z + .03), (.06, .004, .05), bone, WHITE, NOINK, .002); box((x, y - .023, z + .038), (.044, .002, .01), bone, "#E5484D", NOINK, 0); box((x, y - .023, z + .02), (.044, .002, .006), bone, "#9FB0C0", NOINK, 0)
    cyl((x, y, z - .092), .009, .03, bone, "#5BB7E5", NOINK, u=8, bevel=.002); cyl((x, y, z - .128), .013, .045, bone, "#F2FBFF", u=10, bevel=.004)
model("ivArm")                                                       # la potence d'un brancard : le mât, ses crochets, une poche et sa tubulure
box((-.3, .55, .53), (.05, .06, .09), 0, "#2B3A4E", bevel=.012); tube([(-.3, .55, .5), (-.3, .55, 1.0)], .015, 0, MET, u=9); cyl((-.3, .55, 1.0), .021, .05, 0, "#2B3A4E", u=12); tube([(-.3, .55, 1.0), (-.3, .55, 1.62)], .0105, 0, MET, u=8)
for s in (1, -1): tube(courbe([(-.3, .55, 1.615), (-.3 + s * .06, .55, 1.625), (-.3 + s * .1, .55, 1.6), (-.3 + s * .118, .55, 1.625)], 3), .0075, 0, MET, u=7)
poche(-.2, .55, 1.49, 6); tube(courbe([(-.2, .55, 1.34), (-.21, .53, 1.15), (-.25, .42, .92), (-.2, .3, .82)], 4), .0055, lambda p: (0, 6, ss(.85, 1.34, p.z)), "#D8EEF6", NOINK, u=6); box((-.213, .522, 1.12), (.024, .02, .04), lambda p: (0, 6, .57), "#3D6FD6", NOINK, .004)
RIG["ivArm"] = [[0, 0, 0]]
model("sheetlump"); ball((0, -.3, .7), (.26, .5, .07), 0, "#DDF1F8", u=22, v=11); box((0, -.02, .72), (.58, .22, .05), 0, "#B9E3F0", bevel=.022, seg=3)
RIG["sheetlump"] = [[0, 0, 0]]

model("wheelchair")                                                  # os 0 le châssis, os 1 les grandes roues
BL, BL2, DK = "#2F6FA8", "#265A89", "#20303F"
box((0, -.02, .425), (.44, .42, .035), 0, BL2, bevel=.014); box((0, -.02, .44), (.41, .4, .04), 0, BL, bevel=.018, seg=3); cordon((0, -.02, .44), .41, .4, .018, 0, BL2, .004, .005, 3)
box((0, .2, .68), (.44, .05, .44), 0, BL, bevel=.022, seg=3, rot=(math.radians(-6), 0, 0))
for z in (.58, .74): box((0, .175 + (z - .68) * -.105 * -1 - .0015, z), (.36, .004, .008), 0, BL2, NOINK, .001, rot=(math.radians(-6), 0, 0))
box((0, .243, .7), (.3, .035, .2), 0, BL2, bevel=.012, rot=(math.radians(-6), 0, 0))
for s in (1, -1): tube([(s * .2, -.14, .25 if s > 0 else .27), (-s * .2, -.14, .41)], .0125, 0, MET2, u=8)      # la croix sous l'assise
for s in (1, -1):
    x = s * .25; w = x + s * .03
    ring((w, .1, .29), .27, .021, 1, RUB, axis="x", u=36, v=8); ring((w, .1, .29), .247, .0085, 1, MET, NOINK, axis="x", u=32, v=6); ring((x + s * .06, .1, .29), .225, .0095, 1, "#DCE4EB", axis="x", u=32, v=6); cyl((w, .1, .29), .032, .05, 1, MET2, axis="x", u=14, bevel=.006); cyl((w + s * .026, .1, .29), .016, .012, 1, DK, NOINK, axis="x", u=10, bevel=.003)
    for k in range(10): a = k * pi / 5; tube([(w + s * .01 * (k % 2), .1 + .025 * math.cos(a), .29 + .025 * math.sin(a)), (w, .1 + .25 * math.cos(a), .29 + .25 * math.sin(a))], .0045, 1, MET, NOINK, u=5, caps=False)
    for k in range(5): a = k * 2 * pi / 5 + .3; tube([(w, .1 + .247 * math.cos(a), .29 + .247 * math.sin(a)), (x + s * .06, .1 + .225 * math.cos(a), .29 + .225 * math.sin(a))], .005, 1, MET2, NOINK, u=5, caps=False)
    cyl((x, -.3, .07), .07, .03, 0, RUB, axis="x", u=18); cyl((x, -.3, .07), .034, .036, 0, "#DCE4EB", NOINK, axis="x", u=12, bevel=.003)
    for q in (-.022, .022): box((x + q, -.3, .11), (.007, .026, .1), 0, MET2, bevel=.002)
    box((x, -.3, .162), (.054, .034, .016), 0, MET2, bevel=.005); tube([(x, -.3, .165), (x, -.29, .3), (x, -.27, .42)], .015, 0, MET, u=8); tube([(x, -.28, .42), (x, .21, .42)], .016, 0, MET, u=9); tube([(x, -.29, .24), (x, .1, .29)], .013, 0, MET, u=8)
    tube(courbe([(x, .2, .42), (x, .235, .86), (x, .27, .908), (x, .33, .925)], 3), .017, 0, MET, u=9); tube([(x, .285, .915), (x, .37, .932)], .0245, 0, DK, u=12)
    tube([(x, -.18, .42), (x, -.18, .59), (x, -.165, .625), (x, -.13, .636), (x, .22, .64)], .015, 0, MET, u=9); box((x, 0, .652), (.056, .3, .036), 0, DK, bevel=.016, seg=3); box((x, .01, .53), (.012, .34, .17), 0, BL, bevel=.006)
    tube([(x + s * .0, -.2, .43), (x + s * .016, -.235, .485)], .008, 0, MET2, u=7); ball((x + s * .018, -.24, .497), .016, 0, "#E5484D", u=10, v=7)      # le frein
    tube(courbe([(s * .22, -.24, .42), (s * .16, -.31, .37), (s * .14, -.375, .22), (s * .13, -.385, .12)], 3), .013, 0, MET, u=8); box((s * .11, -.42, .1), (.14, .16, .02), 0, DK, bevel=.008); box((s * .11, -.42, .112), (.1, .11, .004), 0, "#5B6B7D", NOINK, .002)
RIG["wheelchair"] = [[0, 0, 0], [0, .1, .29]]

# ---------------------------------------------------------------- les véhicules : trapus, des rondeurs, de grosses roues
GL, GRIS = "#24435C", "#39434E"
def wheels(xw, y0, y1, r=.42, hub="#D5DDE4"):
    """Deux essieux ; xw : le milieu du pneu, à l'avant et à l'arrière."""
    for b, y, x in ((1, y0, xw[0]), (2, y1, xw[1])):
        for s in (1, -1):
            cyl((s * x, y, r), r, .28, b, "#20272F", axis="x", u=32, bevel=.045); cyl((s * (x + .004), y, r), r * .66, .28, b, "#46525E", NOINK, axis="x", u=28, bevel=.004); cyl((s * (x + .01), y, r), r * .58, .28, b, hub, NOINK, axis="x", u=28, bevel=.012); cyl((s * (x + .02), y, r), r * .16, .28, b, "#7C8A97", NOINK, axis="x", u=14, bevel=.01)
            for k in range(5): a = 2 * pi * k / 5; cyl((s * (x + .012), y + math.cos(a) * r * .38, r + math.sin(a) * r * .38), r * .105, .28, b, "#46525E", NOINK, axis="x", u=10, bevel=.004)
def trait(P, s, x, bone=0, color="#8C9AA7", r=.0085): return tube([(s * x, y, z) for y, z in P], (r, r), bone, color, NOINK, u=5)
def arche(s, x, y, z, r, color=GRIS, t=.035, a=.0):
    """Le passage d'une roue : un fond sombre, au ras de la tôle, et son élargisseur."""
    cyl((s * (x - .05), y, z), r, .11, 0, "#20272F", NOINK, axis="x", u=36, bevel=0); tube([(s * (x + .004), y + math.cos(q) * r, z + math.sin(q) * r) for q in [a + (pi - 2 * a) * i / 18 for i in range(19)]], (t, t * .8), 0, color, u=8)
def plaque(y, z, s, bone=0): box((0, y, z), (.5, .02, .12), bone, WHITE, bevel=.006); box((-.225, y + s * .008, z), (.05, .012, .12), bone, "#2C6FD1", NOINK, 0); [box((x, y + s * .011, z), (.036, .006, .06), bone, "#20272F", NOINK, 0) for x in (-.155, -.1, -.02, .035, .115, .17)]
# Trois vrais gabarits, une unité = 10 cm. Tous ont l'arrière en y = 2,95, le plancher à 56 cm et la même baie arrière (1,72 × 1,78 m).
#   ambulance : fourgon Renault Master L2H2, 5,55 × 2,07 × 2,50 m, empattement 3,68 m        (type B)
#   smur      : fourgon Mercedes Sprinter L2H2, 5,93 × 2,02 × 2,62 m, empattement 3,67 m     (type C, l'unité mobile hospitalière)
#   vsav      : cellule carrée sur plancher-cabine Master, 5,95 × 2,16 × 2,75 m, empattement 3,68 m (type C)
AR, SOL, BAIE = 2.95, .56, 2.34
def plus(o, cut=(), garde=(), bevel=0.0, seg=3, lisse=True):
    """Creuse o de boîtes (x0, x1, y0, y1, z0, z1), ou n'en garde que ce qu'elles contiennent, puis adoucit ses arêtes."""
    for l, op in ((cut, "DIFFERENCE"), (garde, "INTERSECT")):
        for x0, x1, y0, y1, z0, z1 in l:
            bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); xf(bm, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (0, 0, 0), (x1 - x0, y1 - y0, z1 - z0)); me = bpy.data.meshes.new("c"); bm.to_mesh(me); bm.free(); c = bpy.data.objects.new("c", me); scene.collection.objects.link(c)
            md = o.modifiers.new("t", "BOOLEAN"); md.operation = op; md.solver = "EXACT"; md.object = c
    if bevel: md = o.modifiers.new("b", "BEVEL"); md.width = bevel; md.segments = seg; md.limit_method = "ANGLE"; md.angle_limit = math.radians(40)
    if lisse: wn = o.modifiers.new("n", "WEIGHTED_NORMAL"); wn.keep_sharp = False; wn.weight = 80
    return o
def tole(rows, bone, color, r=.13):
    """Une carrosserie d'une pièce, de l'avant à l'arrière : (y, demi-largeur en bas, demi-largeur en haut, bas, haut)."""
    out = []
    for y, a, b, z0, z1 in rows:
        q = min(r, (z1 - z0) * .3); P = [(a, z0)]
        for i in range(5): t = pi / 2 * i / 4; P.append((b - q + q * math.cos(t), z1 - q + q * math.sin(t)))
        out.append([(x, y, z) for x, z in P] + [(-x, y, z) for x, z in P[::-1]])
    return nappe(out, bone, color)
def mot(texte, x, y, z, h, s, color, bone=0):
    """Un mot peint sur le flanc s, centré en (y, z), de hauteur h."""
    cu = bpy.data.curves.new("t", "FONT"); cu.body = texte; cu.align_x = "CENTER"; cu.align_y = "CENTER"; cu.size = h * 1.38; cu.resolution_u = 2; o = bpy.data.objects.new("t", cu); scene.collection.objects.link(o); bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o); bm = bmesh.new(); bm.from_mesh(me)
    for v in bm.verts: v.co = (s * x, y + s * v.co.x, z + v.co.y)
    k = put(bm, bone, color, NOINK, smooth=False); k["net"] = 1      # une lettre ne se simplifie pas
    if k.data.polygons and k.data.polygons[0].normal.x * s < 0: k.data.flip_normals()
    return k
def chevrons(x0, x1, z0, z1, y, bone, c0, c1, sens=1, pas=.17):
    """Les bandes de sécurité de l'arrière : un fond, et des bandes en biais, coupées net au bord."""
    box(((x0 + x1) / 2, y, (z0 + z1) / 2), (x1 - x0, .01, z1 - z0), bone, c0, NOINK, 0); bm = bmesh.new()
    for k in range(-6, 14):
        P = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]; u = lambda p: sens * p[0] + p[1] - k * 2 * pas - sens * (x0 if sens > 0 else x1) - z0
        for f in (lambda p: u(p), lambda p: pas - u(p)):
            Q = []
            for a, b in zip(P, P[1:] + P[:1]):
                fa, fb = f(a), f(b)
                if fa >= 0: Q.append(a)
                if fa * fb < 0: t = fa / (fa - fb); Q.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
            P = Q
            if len(P) < 3: break
        if len(P) > 2: bm.faces.new([bm.verts.new((x, y + .008, z)) for x, z in P[::-1]])
    o = put(bm, bone, c1, NOINK, smooth=False)
    for p in o.data.polygons:
        if p.normal.y < 0: p.flip()
def van(name, body, low, stripe, sign, glow, F, W, H, essieu, carre=False, c2=None, blanc="#FFFFFF"):
    """Os 0 la caisse, 1 et 2 les essieux, 3 et 4 les portes arrière, 5 et 6 les gyrophares, 7 la porte du passager. F : le nez ; W, H : largeur, hauteur."""
    model(name); X = W / 2; ya, yb = essieu; SM = "#A9B5C0" if body != "#E23B3B" else "#A82525"; TRIM = "#2E3843"; p0, p1 = F + 1.06, F + 1.96; Zt = 2.3 if carre else H
    # La carrosserie : le capot court, le pare-brise couché, le toit surélevé.
    nez = [(F, X * .8, X * .74, .42, .8), (F + .05, X * .9, X * .86, .4, .95), (F + .2, X * .965, X * .92, .4, 1.09), (F + .72, X, X * .955, .4, 1.3), (F + 1.42, X, X * .93, .4, 2.08), (F + 1.62, X, X * .945, .4, 2.21)]
    trou = (-1.3, -.42, p0, p1, .62, 2.0); baie = (-.86, .86, .7, AR + .2, SOL, BAIE); porte = (-1.3, -.86, p0 + .012, p1 - .012, .632, 1.985)
    rows = nez + ([(F + 2.02, X, X * .95, .4, 2.3), (F + 2.3, X, X * .95, .4, 2.3)] if carre else [(F + 2.0, X, X * .965, .4, 2.36), (F + 2.5, X, X * .985, .4, H - .03), (F + 3.0, X, X, .4, H), (AR - .06, X, X, .4, H), (AR, X - .03, X - .03, .42, H - .04)])
    plus(tole(rows, 0, body), [trou] + ([] if carre else [baie])); plus(tole(rows, 7, body), (), [porte])
    if carre:
        y0 = F + 2.12; plus(box((0, (y0 + AR) / 2, (.5 + H) / 2), (W, AR - y0, H - .5), 0, body, bevel=0), [baie], (), .07)
        prism([(F + 1.72, 2.2), (F + 2.2, 2.64), (F + 2.2, 2.2)], -X * .84, X * .84, 0, body, bevel=.07); box((0, (y0 + AR) / 2, H - .055), (W + .024, AR - y0 + .02, .07), 0, low, bevel=.02)      # la capucine, la ceinture du pavillon
    glace = lambda a: 1.33 + (a - .77) * 1.125
    prism([(F + .79, glace(.79) + .012), (F + 1.4, glace(1.4) + .012), (F + 1.42, glace(1.4) - .05), (F + .82, glace(.79) - .05)], -X * .845, X * .845, 0, GL, GLOSS, .02)
    box((0, (F + AR) / 2, .47), (W - .12, AR - F - .5, .16), 0, TRIM, bevel=.03)
    # La face : le pare-chocs, la calandre, la plaque, les essuie-glaces.
    box((0, F + .1, .5), (W * .95, .3, .28), 0, GRIS if not carre else low, bevel=.09, seg=3); box((0, F - .04, .47), (1.0, .06, .1), 0, "#20272F", NOINK, .02); plaque(F - .075, .62, -1)
    box((0, F + .0, .87), (1.02, .08, .17), 0, "#2B3540", bevel=.04); [box((0, F - .045, .83 + .045 * k), (.9, .012, .014), 0, "#8C9AA7", NOINK, 0) for k in range(3)]; cyl((0, F - .045, .875), .07, .03, 0, "#DCE4EB", axis="y", u=16, bevel=.008)
    for x0, x1 in ((-.62, -.12), (.12, .62)): tube([(x0, F + .775, 1.355), (x1, F + 1.02, 1.635)], .011, 0, "#1B2533", NOINK, u=5)
    # L'arrière : le marchepied, sa tôle striée, la plaque, le bandeau du haut.
    box((0, AR + .1, .4), (W - .1, .26, .12), 0, GRIS, bevel=.03); [box((0, AR + .04 + .05 * k, .463), (1.4, .018, .006), 0, "#8C9AA7", NOINK, 0) for k in range(4)]; plaque(AR + .235, .4, 1); box((0, AR + .004, (BAIE + H) / 2 - .01), (1.5, .02, min(.2, H - BAIE - .1)), 0, stripe[0] if carre else "#E9EEF2", NOINK, 0)
    if carre: mot("18  POMPIERS  112", 0, 0, 0, .12, 1, low); o = CUR[-1][0]; [setattr(v, "co", Vector((-v.co.y, AR + .02, v.co.z + (BAIE + H) / 2 - .01))) for v in o.data.vertices]
    for s in (1, -1):
        d = 7 if s < 0 else 0
        ball((s * X * .78, F + .12, .93), (.17, .1, .12), 0, "#2B3540", u=16, v=9); ball((s * X * .77, F + .075, .94), (.13, .09, .085), 0, "#FFF6D6", GLOW, u=14, v=8); box((s * X * .74, F - .03, .545), (.2, .05, .07), 0, glow, GLOW, .015)
        # La cabine : la vitre, les joints de la porte, sa poignée, le rétroviseur, le marchepied.
        prism([(p0 + .05, 1.36), (F + 1.5, 1.93), (p1 - .09, 1.93), (p1 - .09, 1.36)], s * (X - .055), s * (X + .006), d, GL, GLOSS, .012); box((s * (X + .012), p1 - .14, 1.2), (.03, .16, .04), d, GRIS, bevel=.012)
        if s > 0: trait([(p0, .64), (p0, 1.3), (F + 1.45, 1.99), (p1, 1.99), (p1, .64), (p0, .64)], s, X + .002, color=SM)
        tube([(s * (X - .02), p0 + .1, 1.38), (s * (X + .16), p0 + .03, 1.42)], .025, d, GRIS, u=8); box((s * (X + .2), p0 + .02, 1.52), (.13, .09, .3), d, GRIS, bevel=.038, seg=3); box((s * (X + .2), p0 + .068, 1.52), (.095, .01, .24), d, "#A9D3E6", GLOSS, 0)
        box((s * X, (p0 + p1) / 2, .44), (.1, .62, .05), 0, GRIS, bevel=.015); box((s * (X + .003), (p0 + p1) / 2, 1.02), (.012, p1 - p0 - .03, .2), d, stripe[0], NOINK, 0)
        # La cellule : le damier, la porte latérale de 1,20 m et son rail (à droite), le coffre extérieur (à gauche), la vitre dépolie.
        z0, a = .98, p1 + .16; n = 13; u = (AR - .1 - a) / n
        box((s * (X + .003), (a + AR - .1) / 2, z0), (.012, AR - .1 - a, .28), 0, stripe[0], NOINK, 0); [box((s * (X + .006), a + (i + .5) * u, z0 + (.07 if i % 2 else -.07)), (.012, u, .14), 0, stripe[1], NOINK, 0) for i in range(n)]
        for z, k in ((z0 + .165, .04), (z0 - .16, .025)): box((s * (X + .003), (a + AR - .1) / 2, z), (.012, AR - .1 - a, k), 0, low, NOINK, 0)
        q0 = p1 + .1; q1 = q0 + (1.2 if s < 0 else .62)
        trait([(q0, .6), (q0, 2.24), (q1, 2.24), (q1, .6), (q0, .6)] if s < 0 else [(q0, .6), (q0, 1.9), (q1, 1.9), (q1, .6), (q0, .6)], s, X + .001, color=SM)
        if s < 0: box((s * (X + .008), q1 + .5, 1.34), (.022, 1.0, .035), 0, GRIS, bevel=.008)
        box((s * (X + .016), (q0 + .08) if s < 0 else q1 - .08, 1.36), (.03, .05, .18), 0, GRIS, bevel=.012)
        yv = (q0 + q1) / 2 + (.06 if s < 0 else 0); lv = .66 if s < 0 else 0
        if lv: box((s * (X + .002), yv, 1.86), (.026, lv, .5), 0, GRIS, bevel=.012); box((s * (X + .009), yv, 1.86), (.026, lv - .08, .42), 0, "#BFE0EC", GLOSS, .01); box((s * (X + .0235), yv, 1.76), (.003, lv - .08, .1), 0, WHITE, NOINK, 0)
        for y in (q1 + .12, AR - .22): box((s * (X + .004), y, H - .2), (.02, .22, .06), 0, glow, GLOW, .01)
        sign(s, X, q1 + .06 if s < 0 else q0 + .06, AR - .12, H)
        box((s * (X - .075), AR + .012, 1.0), (.12, .04, .5), 0, GRIS, bevel=.02); box((s * (X - .075), AR + .03, 1.13), (.09, .03, .2), 0, "#EF4444", GLOW, .012); box((s * (X - .075), AR + .03, .92), (.09, .03, .12), 0, "#F59E0B", GLOW, .012)
        arche(s, X - .005, ya, .4, .43); arche(s, X - .005, yb, .4, .43)
    # Derrière la porte du passager : le seuil, le siège, le tableau de bord.
    box((-.71, (p0 + p1) / 2, .64), (.56, p1 - p0 - .02, .03), 0, "#46525E", NOINK, 0); box((-.43, (p0 + p1) / 2, 1.3), (.02, p1 - p0 - .02, 1.36), 0, "#3A4652", NOINK, 0); box((-.66, p1 - .3, .92), (.42, .44, .16), 0, "#54657A", bevel=.05); box((-.66, p1 - .1, 1.28), (.42, .14, .64), 0, "#54657A", bevel=.05); box((-.66, p0 + .1, 1.12), (.42, .18, .22), 0, "#2B3540", bevel=.04)
    # Les battants : dehors les bandes de sécurité ; dedans, un panneau clair, sa poignée, son feu rouge que l'on voit quand ils sont ouverts.
    for b, s in ((3, 1), (4, -1)):
        zc, hz = (.6 + BAIE + .02) / 2, BAIE + .02 - .6; box((s * .455, AR + .025, zc), (.9, .055, hz), b, body, bevel=.025); box((s * .455, AR - .008, zc), (.8, .02, hz - .1), b, "#EEF3F6", bevel=.008)
        box((s * .45, AR + .05, 1.86), (.64, .02, .6), b, GRIS, bevel=.012); box((s * .45, AR + .057, 1.86), (.56, .02, .52), b, GL, GLOSS, .012); box((s * .45, AR - .016, 1.86), (.6, .02, .56), b, "#8FB6CC", GLOSS, .012)
        chevrons(*sorted((s * .02, s * .89)), .66, 1.16, AR + .056, b, stripe[1] if carre else blanc, c2 or stripe[0], s)
        box((s * .45, AR + .055, 1.21), (.87, .012, .04), b, low, NOINK, 0); box((s * .08, AR + .075, 1.38), (.045, .045, .22), b, GRIS, bevel=.014); tube([(s * .12, AR - .025, 1.22), (s * .12, AR - .075, 1.25), (s * .12, AR - .075, 1.45), (s * .12, AR - .025, 1.48)], .016, b, "#F2B632", u=6)
        box((s * .72, AR - .022, 1.3), (.1, .014, .06), b, "#EF4444", GLOW, 0); [cyl((s * .9, AR + .05, z), .02, .11, b, GRIS, u=8, bevel=.004) for z in (.85, 2.12)]
    # Le toit : la rampe, les feux d'angle, la climatisation.
    yr = F + 1.98 if not carre else F + 2.5; zr = 2.35 if not carre else H; ln = .19
    if not carre: box((0, yr, zr + .06), (1.5, .32, .12), 0, GRIS, bevel=.04)
    zr += .12 if not carre else -.01; box((0, yr, zr + .075), (.24, .27, .14), 0, "#DCE4EB", bevel=.04); box((0, yr, zr + .01), (1.62, .3, .05), 0, GRIS, bevel=.02)
    for b, s in ((5, 1), (6, -1)):
        box((s * .47, yr, zr + .09), (.68, .28, .15), b, glow, GLOW, .06, seg=3)
        box((s * (X - .2), AR - .17, H + .015), (.28, .22, .04), 0, GRIS, bevel=.015); box((s * (X - .2), AR - .17, H + .065), (.23, .17, .11), b, glow, GLOW, .045, seg=3)
    ym = (F + 2.6 + AR) / 2; box((0, ym, H + .04), (.95, .75, .13), 0, "#D8E0E7", bevel=.045); [box((0, ym - .24 + .12 * k, H + .1065), (.68, .04, .004), 0, "#9FB0C0", NOINK, 0) for k in range(5)]
    wheels((X - .11, X - .11), ya, yb, .355)
    RIG[name] = [[0, 0, 0], [0, ya, .355], [0, yb, .355], [.92, AR + .025, 1.5], [-.92, AR + .025, 1.5], [0, yr, zr], [0, yr, zr], [-(X - .01), p0, 1.3]]
def star(s, X, y, z, k, c):
    X += .006
    for i in range(3): box((s * (X + .001 * i), y, z), (.01, .17 * k, .66 * k), 0, c, NOINK, 0, rot=(math.radians(60 * i), 0, 0))
    tube([(s * (X + .006), y, z - .22 * k), (s * (X + .006), y, z + .22 * k)], (.004, .017 * k), 0, WHITE, NOINK, u=5); tube(courbe([(s * (X + .006), y + .06 * k, z - .15 * k), (s * (X + .006), y - .06 * k, z - .06 * k), (s * (X + .006), y + .06 * k, z + .05 * k), (s * (X + .006), y - .05 * k, z + .13 * k)], 3), (.004, .013 * k), 0, WHITE, NOINK, u=5)
def cross(s, X, y, z, k, c): box((s * (X + .008), y, z), (.01, .2 * k, .62 * k), 0, c, NOINK, 0); box((s * (X + .0085), y, z), (.01, .62 * k, .2 * k), 0, c, NOINK, 0)
BLUE = "#3FA0FF"
def fl_ambulance(s, X, a, b, H): star(s, X, b - .34, 1.78, .8, "#2C6FD1"); mot("AMBULANCE", X + .004, (a + b - .7) / 2, 1.8, .19 if s < 0 else .24, s, "#2C6FD1")
def fl_vsav(s, X, a, b, H): box((s * (X + .001), (a + b) / 2, 1.82), (.01, b - a, .5), 0, WHITE, NOINK, 0); cross(s, X, b - .26, 1.82, .55, "#E23B3B"); mot("SAPEURS", X + .008, (a + b - .5) / 2, 1.93, .17, s, "#E23B3B"); mot("POMPIERS", X + .008, (a + b - .5) / 2, 1.71, .17, s, "#E23B3B")
def fl_smur(s, X, a, b, H): star(s, X, b - .3, 1.8, .75, "#2C6FD1"); mot("SMUR", X + .004, (a + b - .62) / 2, 1.9, .28, s, "#F0803C"); mot("SAMU 15", X + .004, (a + b - .62) / 2, 1.6, .15, s, "#2C6FD1")
van("ambulance", "#FBFCFD", "#2C6FD1", ("#2C6FD1", "#FFD23F"), fl_ambulance, BLUE, -2.6, 2.07, 2.5, (-1.76, 1.92))
van("vsav", "#E23B3B", "#B72626", ("#FFD84A", "#E23B3B"), fl_vsav, BLUE, -3.0, 2.16, 2.75, (-2.16, 1.52), True, "#FFD84A")
van("smur", "#FFFFFF", "#F0803C", ("#F0803C", "#FFE27A"), fl_smur, BLUE, -2.98, 2.02, 2.62, (-1.98, 1.69), c2="#F0803C", blanc="#FFE27A")

# La cellule sanitaire, la même pour les trois : on ne la dessine que portes ouvertes. De notre angle, on n'en voit que le plancher et la paroi
# gauche, sur 1,7 m de profondeur : tout y est rangé, comme dans une vraie, et rien n'est dessiné ailleurs. Os 1 : le chariot du brancard, qui coulisse.
model("cellule"); PAR, MEU = "#F3F8FA", "#DDE7EE"; ym = (.71 + AR) / 2; lg = AR - .71 - .01
box((0, ym, SOL + .012), (1.71, lg, .024), 0, "#8FA9BC", NOINK, 0); box((0, ym, BAIE - .012), (1.71, lg, .02), 0, PAR, NOINK, 0); box((0, .715, 1.45), (1.71, .02, 1.76), 0, PAR, NOINK, 0); box((0, AR - .05, SOL + .027), (1.66, .07, .012), 0, "#F2B632", NOINK, 0)
for s in (1, -1): box((s * .85, ym, 1.45), (.018, lg, 1.77), 0, PAR, NOINK, 0)
for x in (-.46, .46): box((x, ym, SOL + .026), (.02, lg - .12, .006), 0, "#7391A7", NOINK, 0)      # le lé du sol antidérapant
for x in (-.17, .17): box((x, 2.02, SOL + .04), (.05, 1.74, .035), 0, "#C6D1DA", bevel=.008)      # le rail, vissé au plancher
# Au fond, le meuble : les tiroirs, le plan de travail en cuvette, le scope et la prise d'oxygène au-dessus.
box((.66, 1.62, .86), (.36, .94, .56), 0, MEU, bevel=.02); box((.65, 1.62, 1.16), (.4, .98, .04), 0, "#5BA9BF", bevel=.012)
for j in range(2):
    for i, c in enumerate(("#F4796B", "#5BB7E5", "#FFCB47")): box((.475, 1.4 + .45 * j, .69 + .165 * i), (.02, .4, .14), 0, WHITE, bevel=.006); box((.462, 1.4 + .45 * j, .725 + .165 * i), (.012, .16, .022), 0, c, NOINK, 0)
box((.82, 1.98, 1.33), (.03, 1.5, .05), 0, "#AAB8C4", bevel=.006)      # le rail Airline où tout s'accroche
box((.68, 1.9, 1.32), (.14, .3, .24), 0, "#39434E", bevel=.03); box((.606, 1.9, 1.34), (.006, .23, .15), 0, "#12333A", NOINK, 0); tube([(.6, 1.8, 1.34), (.6, 1.85, 1.34), (.6, 1.87, 1.39), (.6, 1.89, 1.29), (.6, 1.91, 1.34), (.6, 2.0, 1.34)], .006, 0, "#4BE08A", GLOW, u=4); tube(courbe([(.64, 2.05, 1.28), (.6, 2.12, 1.15), (.64, 2.18, 1.2)], 3), .008, 0, "#2B3A4E", NOINK, u=5)
# Le siège du soignant, contre la paroi : l'assise, le dossier, la ceinture.
box((.63, 2.32, .92), (.36, .4, .09), 0, "#2F6FA8", bevel=.035, seg=3); box((.79, 2.32, 1.25), (.09, .4, .52), 0, "#2F6FA8", bevel=.035, seg=3); box((.8, 2.32, 1.58), (.07, .24, .13), 0, "#265A89", bevel=.03); box((.68, 2.32, .73), (.16, .2, .3), 0, "#7E8FA0", bevel=.02); tube([(.735, 2.16, 1.5), (.735, 2.46, 1.02)], (.006, .022), 0, "#E5484D", NOINK, u=5)
# Près de la porte : la bouteille d'oxygène dans son berceau, le manodétendeur, la barre pour monter.
cyl((.73, 2.71, .86), .075, .54, 0, WHITE, u=16, bevel=.03); cyl((.73, 2.71, 1.17), .05, .1, 0, "#F4F7F9", u=14, r2=.03); box((.73, 2.71, 1.25), (.07, .1, .06), 0, "#39434E", bevel=.012); cyl((.66, 2.71, 1.25), .034, .02, 0, "#5BB7E5", axis="x", u=12, bevel=.004); [ring((.73, 2.71, z), .079, .009, 0, "#E5484D", NOINK, u=16, v=5) for z in (.74, 1.0)]; box((.654, 2.71, .87), (.008, .07, .12), 0, "#2C6FD1", NOINK, 0)
tube([(.81, 2.86, 1.05), (.76, 2.86, 1.09), (.76, 2.86, 1.62), (.81, 2.86, 1.66)], .018, 0, "#F2B632", u=8); tube([(.1, 2.88, 2.2), (.1, 2.84, 2.1), (.1, 1.9, 2.1)], .017, 0, "#F2B632", u=8)
# En haut, les placards à portes translucides, ce qu'on y range, et la rampe de lumière dessous.
box((.72, 2.12, 1.98), (.24, 1.44, .36), 0, MEU, bevel=.02)
for j in range(3):
    y = 1.65 + .47 * j; box((.603, y, 1.98), (.01, .43, .3), 0, "#BFE3EE", GLOSS, 0); box((.594, y + .17, 1.98), (.012, .02, .1), 0, "#7E9BAE", NOINK, 0)
    for k, c in enumerate(("#F4A79B", "#8FD0EE", "#FFE09A")): box((.5965, y - .11 + .11 * k, 1.92 + .025 * (k == 1)), (.004, .085, .12 + .05 * (k == 1)), 0, c, NOINK, 0)
box((.63, 2.12, 1.785), (.05, 1.38, .02), 0, "#FFFBEA", GLOW, 0); box((.845, 2.9, 1.95), (.012, .03, .6), 0, "#FFFBEA", GLOW, 0)
# Le sac d'intervention, sanglé au pied du siège.
box((.6, 2.55, .72), (.24, .15, .28), 0, "#E5484D", bevel=.045, seg=3); box((.475, 2.55, .68), (.012, .1, .12), 0, "#C93A3F", NOINK, 0); box((.474, 2.55, .8), (.014, .15, .022), 0, "#FFE9A8", NOINK, 0)
box((0, 2.02, SOL + .062), (.46, 1.72, .02), 1, "#DCE4EB", bevel=.006); box((0, 2.86, SOL + .085), (.46, .04, .05), 1, "#F2B632", bevel=.01); [box((x, 2.02, SOL + .078), (.02, 1.7, .03), 1, "#8FA0B1", bevel=.004) for x in (-.225, .225)]
RIG["cellule"] = [[0, 0, 0], [0, 2.02, SOL]]
model("car")                                                         # la voiture de tout le monde ; sa couleur est celle de l'instance
prism([(-1.95, .36), (-2.0, .62), (-1.88, .84), (-1.0, .98), (1.5, 1.0), (1.92, .9), (1.98, .6), (1.94, .36)], -.86, .86, 0, "prop", bevel=.12)
prism([(-1.0, .9), (-.42, 1.42), (.82, 1.46), (1.56, .9)], -.75, .75, 0, "prop", bevel=.08)
prism([(-.955, .985), (-.45, 1.438), (-.4, 1.38), (-.88, .95)], -.62, .62, 0, GL, GLOSS, .012); prism([(.9, 1.442), (1.452, 1.026), (1.4, .98), (.85, 1.39)], -.61, .61, 0, GL, GLOSS, .012)
box((0, 0, .36), (1.62, 3.5, .14), 0, GRIS, bevel=.04); box((0, -1.93, .47), (1.66, .2, .2), 0, GRIS, bevel=.07, seg=3); box((0, 1.91, .47), (1.66, .2, .2), 0, GRIS, bevel=.07, seg=3); plaque(-2.035, .5, -1); plaque(2.015, .5, 1)
box((0, -1.98, .7), (.66, .05, .09), 0, "#20272F", bevel=.02); [box((0, -2.004, .68 + .035 * k), (.58, .01, .008), 0, "#8C9AA7", NOINK, 0) for k in range(2)]
tube([(-.7, -1.02, 1.0), (.7, -1.02, 1.0)], .009, 0, "#20272F", NOINK, u=5)
for x0, x1 in ((-.48, -.06), (.08, .5)): tube([(x0, -.95, 1.0), (x1, -.8, 1.135)], .009, 0, "#1B2533", NOINK, u=6)
for s in (1, -1):
    prism([(-.74, 1.02), (-.36, 1.345), (.12, 1.37), (.12, 1.02)], s * .735, s * .757, 0, GL, GLOSS, .008); prism([(.19, 1.02), (.19, 1.372), (.75, 1.385), (1.2, 1.02)], s * .735, s * .757, 0, GL, GLOSS, .008)
    trait([(-.74, .52), (-.8, .97)], s, .862, color="#20272F", r=.006); trait([(.155, .46), (.155, .97)], s, .862, color="#20272F", r=.006); trait([(.98, .97), (.8, .72)], s, .862, color="#20272F", r=.006)
    box((s * .866, 0.02, .86), (.02, .13, .032), 0, "#DCE4EB", NOINK, .006); box((s * .866, .72, .86), (.02, .13, .032), 0, "#DCE4EB", NOINK, .006); box((s * .862, .0, .47), (.02, 1.56, .06), 0, GRIS, NOINK, .006)
    tube([(s * .76, -.72, 1.04), (s * .88, -.75, 1.06)], .02, 0, GRIS, u=8); box((s * .92, -.75, 1.09), (.13, .08, .11), 0, "prop", bevel=.032, seg=3)
    ball((s * .62, -1.915, .7), (.19, .085, .115), 0, "#2B3540", u=16, v=10); ball((s * .62, -1.945, .7), (.155, .08, .085), 0, "#FFF6D6", GLOW, u=16, v=10); box((s * .66, 1.945, .74), (.3, .06, .15), 0, "#2B3540", bevel=.03); box((s * .66, 1.958, .74), (.25, .06, .1), 0, "#EF4444", GLOW, .025)
    for y in (-1.22, 1.24): arche(s, .86, y, .36, .41, t=.026)
wheels((.76, .76), -1.22, 1.24, .34)
RIG["car"] = [[0, 0, 0], [0, -1.22, .34], [0, 1.24, .34]]

# ---------------------------------------------------------------- l'hélicoptère, l'hélistation et son monte-malade
exec(compile(open(os.path.join(HERE, "helico.py"), encoding="utf8").read(), "helico.py", "exec"), dict(globals()))      # à part : ses noms ne touchent pas à ceux d'ici

# ---------------------------------------------------------------- la nature : os 0 le tronc, 1 à 4 les touffes, qui se balancent
def bosse(p, seed):
    """Le rayon d'une touffe dans la direction p : treize bosses rondes."""
    return .9 + .16 * ss(.72, 1.0, max(p.dot(Vector((math.cos(i * 2.4 + seed) * math.sqrt(1 - z * z), math.sin(i * 2.4 + seed) * math.sqrt(1 - z * z), z))) for i in range(13) for z in [1 - (i + .5) / 13 * 1.8]))
def clump(c, r, bone, col, seed=0):
    """Une touffe de feuillage : une boule aux bosses rondes."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4 if r > .7 else 3, radius=1)
    for vtx in bm.verts: p = vtx.co.normalized(); vtx.co = p * bosse(p, seed)
    xf(bm, c, (0, 0, 0), (r, r, r * .9)); put(bm, bone, col)
def leaves(c, r, bone, col, seed, n=6, s2=0):
    """Des bouquets clairs, par trois feuilles couchées sur la touffe, du côté du soleil. s2 : le tirage des bosses de la touffe."""
    sur_ = lambda p: tuple(Vector(c) + Vector((p.x, p.y, p.z * .9)) * r * (bosse(p, s2) + .018))
    for i in range(n):
        a, z = i * 2.4 + seed, .2 + .7 * ((i * .618 + seed * .1) % 1); q = math.sqrt(1 - z * z); N = Vector((math.cos(a) * q, math.sin(a) * q, z)); T = Vector((-math.sin(a), math.cos(a), 0)); U = N.cross(T); k = (.8 + .4 * ((i * .37) % 1)) * (.62 / r) ** .4
        for w in (-1.05, 0, 1.05):
            D = T * math.sin(w) + U * math.cos(w); E = N.cross(D); rows = []
            for t in (.04, .1, .17, .24, .3): l = .062 * k * math.sin(pi * (t - .02) / .29) ** .7; rows.append([sur_((N + D * t * k + E * l * e).normalized()) for e in (-1, 0, 1)])
            nappe(rows, bone, col, NOINK, ferme=False)
def tree(name, trunk, tufts, dark, mid, light):
    model(name); th = trunk; BO, BO2 = "#8B6B4E", "#735640"
    tube(courbe([(0, 0, 0), (.02, .01, th * .33), (.015, 0, th * .7), (0, 0, th)], 3), [.135, .112, .1, .096, .092, .09, .088, .087, .085, .085], 0, BO, u=14, caps=False)
    for a in (.3, 1.6, 2.9, 4.4): tube(courbe([(math.cos(a) * .05, math.sin(a) * .05, .16), (math.cos(a) * .13, math.sin(a) * .13, .05), (math.cos(a) * .22, math.sin(a) * .22, .0)], 2), [.05, .052, .048, .038, .022], 0, BO, u=9)
    for a, z in ((-.5, .45), (.6, .7), (1.7, .55), (-.1, .95)): tube([(math.cos(a) * .093 + .015, math.sin(a) * .093, z), (math.cos(a) * .09 + .015, math.sin(a) * .09, z + .16)], .008, 0, BO2, NOINK, u=5)
    piv = [[0, 0, 0]]
    for i, (x, y, z, r) in enumerate(tufts):
        tube([(0, 0, th * .75), (x * .6, y * .6, z - r * .3)], [.055, .035], 0, BO, u=8)
        clump((x, y, z), r, i + 1, dark if i % 3 == 1 else mid, seed=i * 1.9 + len(name)); leaves((x, y, z), r, i + 1, light, i * 1.3, 9 if r > .7 else 5, i * 1.9 + len(name)); piv.append([0, 0, th * .8])
    RIG[name] = piv
tree("treeRound", 1.5, [(0, 0, 2.35, .95), (.62, .3, 1.95, .62), (-.6, .2, 2.05, .6), (.05, -.62, 2.0, .58)], "#4FA36B", "#6BBF7F", "#A4DE9A")
tree("treeTall", 1.6, [(0, 0, 2.2, .8), (.1, .05, 2.95, .66), (-.05, 0, 3.55, .45), (.38, -.32, 2.0, .5)], "#3F9A78", "#5DB88C", "#9ADBAE")
tree("treeCherry", 1.35, [(0, 0, 2.15, .85), (.66, .1, 1.9, .55), (-.6, -.2, 1.95, .6), (0, .55, 2.0, .52)], "#EE9DB6", "#F7B9CB", "#FFE0E8")
model("bush"); clump((0, 0, .32), .42, 1, "#5BB07A", seed=1); clump((.36, .1, .24), .3, 1, "#6BBF7F", seed=2); clump((-.33, .06, .25), .32, 1, "#6BBF7F", seed=3); leaves((0, 0, .32), .42, 1, "#A4DE9A", 1, 4, 1)
for i in range(6):
    a = i * 1.05; c = Vector((math.cos(a) * .37, math.sin(a) * .36, .47 + .1 * (i % 2))); fc = ("#FFD84A", "#FF8FA3", "#FFFFFF")[i % 3]
    for k in range(5): q = 2 * pi * k / 5; ball(c + Vector((math.cos(q) * .032, math.sin(q) * .032, 0)), (.024, .024, .014), 1, fc, NOINK, u=8, v=5)
    ball(c + Vector((0, 0, .008)), .016, 1, "#F2A33A" if i % 3 else "#FFFFFF", NOINK, u=8, v=5)
RIG["bush"] = [[0, 0, 0], [0, 0, 0]]
model("plant")                                                       # la plante verte du hall : os 1, les feuilles et leur nervure
tube([(0, 0, .02), (0, 0, .34)], [.14, .185], 0, "#F4F6F8", u=22, caps=False); ring((0, 0, .34), .18, .02, 0, "#E3E9EE", u=26, v=8); cyl((0, 0, .335), .17, .02, 0, "#6B4B36", NOINK, u=20, bevel=0); cyl((0, 0, .012), .155, .024, 0, "#C9D3DC", u=22, bevel=.006)
for i in range(11):
    a, up = i * 2.4, .55 + .45 * ((i * .618) % 1); r = .17 + .2 * (1 - up); c, s = math.cos(a), math.sin(a); P = [(c * .04, s * .04, .34), (c * r * .4, s * r * .4, .37 + up * .24), (c * r * .8, s * r * .8, .4 + up * .45), (c * r * 1.2, s * r * 1.2, .4 + up * .57), (c * r * 1.6, s * r * 1.6, .38 + up * .6)]; g = i % 2
    d = Vector((-s, c, 0)); bm = bmesh.new(); R_ = []
    for k, p in enumerate(courbe(P, 4)):
        t = k / 16; w = .09 * math.sin(pi * max(0, (t - .16) / .84)) ** .8 + .01 if t > .16 else .012; p = Vector(p); R_.append([p - d * w + Vector((0, 0, .02 * w / .09)), p - Vector((0, 0, .006)), p + d * w + Vector((0, 0, .02 * w / .09)), p + Vector((0, 0, .012))])
    nappe([[tuple(v) for v in rw] for rw in R_], 1, "#4FAE79" if g else "#73C98F"); bm.free(); tube([tuple(Vector(p) + Vector((0, 0, .011))) for p in courbe(P, 2)[2:-1]], .0055, 1, "#8FDCA8" if g else "#A9E6BC", NOINK, u=5)
RIG["plant"] = [[0, 0, 0], [0, 0, .34]]
model("bird"); ball((0, 0, .09), (.055, .09, .055), 0, "#8FA3B5", u=16, v=11); ball((0, -.03, .075), (.043, .066, .044), 0, "#DCE6EE", NOINK, u=12, v=8); ball((0, -.085, .15), .04, 0, "#5F7387", u=14, v=9); tube([(0, -.12, .15), (0, -.15, .145)], [.012, .004], 0, "#F2A33A", u=7); tube([(0, .07, .1), (0, .15, .115)], [(.026, .01), (.034, .006)], 0, "#5F7387", u=8)
for b, s in ((1, 1), (2, -1)): ball((s * .075, .02, .11), (.075, .05, .012), b, "#73879A", u=12, v=7); ball((s * .028, -.112, .162), .007, 0, INK, NOINK, u=7, v=5); tube([(s * .02, 0, .045), (s * .02, -.005, .0)], .005, 0, "#F2A33A", NOINK, u=5)
RIG["bird"] = [[0, 0, 0], [.03, 0, .11], [-.03, 0, .11]]

# ---------------------------------------------------------------- ce qui bouge dans les pièces
model("mopbucket")                                                   # le seau : l'eau, la presse, l'anse, les roulettes
_or, _or2 = "#FFC83D", "#E9A21F"
nappe([[(math.cos(t) * a, math.sin(t) * b, z) for t in [2 * pi * i / 24 for i in range(24)]] for z, a, b in ((.09, .13, .18), (.105, .15, .2), (.35, .168, .228), (.375, .182, .242), (.39, .182, .242), (.39, .16, .22), (.33, .155, .215))], 0, _or); loft([(.325, .157, .217), (.335, .157, .217)], 0, "#8ED3EA", NOINK, u=24)
nappe([[(x, y, z) for x, y in ((-.1, y0), (.1, y0), (.1, .2), (-.1, .2))] for z, y0 in ((.37, .13), (.5, .05))], 0, _or2) ; [box((0, .1 - .013 * k, .4 + .026 * k), (.15, .012, .01), 0, _or, NOINK, .002) for k in range(1, 4)]; tube([(.115, .12, .42), (.115, .14, .56), (.115, .2, .66)], .011, 0, MET2, u=8); tube([(.115, .185, .635), (.115, .215, .685)], .017, 0, "#2B3A4E", u=9)
tube(courbe([(-.178, -.02, .37), (-.15, -.16, .4), (0, -.255, .41), (.15, -.16, .4), (.178, -.02, .37)], 4), .0075, 0, MET2, u=7); box((0, -.216, .24), (.1, .006, .06), 0, WHITE, NOINK, .003)
for x in (-.12, .12):
    for y in (-.16, .16): cyl((x, y, .042), .042, .028, 0, RUB, axis="x", u=14); box((x, y, .085), (.044, .044, .02), 0, "#5B6B7D", bevel=.006)
RIG["mopbucket"] = [[0, 0, 0]]
model("wetsign")                                                     # « sol glissant » : le chevalet, son triangle, le bonhomme qui glisse
for s in (1, -1):
    prism([(s * -.12, 0), (s * -.012, .5), (s * .01, .5), (s * -.095, 0)], -.12, .12, 0, _or, bevel=.01); r_ = math.radians(-s * 12.2); f = lambda x, z: (x, s * (-.122 + z * .2165), z)
    tube([f(-.075, .16), f(0, .32), f(.075, .16), f(-.075, .16)], .008, 0, INK, NOINK, u=6); tube([f(0, .205), f(0, .262)], .0085, 0, INK, NOINK, u=6); ball(f(0, .18), .0095, 0, INK, NOINK, u=8, v=5); box(f(0, .1), (.15, .006, .02), 0, INK, NOINK, .002, rot=(r_, 0, 0)); box(f(0, .42), (.09, .012, .035), 0, "#C98A12", NOINK, .003, rot=(r_, 0, 0))
RIG["wetsign"] = [[0, 0, 0]]
model("cart")                                                        # le chariot de soins : tiroirs, plateau à rebord, barre pour pousser, bac à aiguilles
box((0, 0, .46), (.42, .6, .68), 0, "#F7FAFC", bevel=.03, seg=3); box((0, 0, .845), (.48, .66, .03), 0, "prop", bevel=.012); box((0, 0, .118), (.44, .62, .035), 0, "#8FA0B1", bevel=.012)
for y in (-.324, .324): box((0, y, .87), (.48, .014, .04), 0, "prop", bevel=.005)
box((-.233, 0, .87), (.014, .66, .04), 0, "prop", bevel=.005)
for k, z in enumerate((.25, .42, .59, .735)):
    H_ = .15 if k < 3 else .11
    box((0, -.302, z), (.37, .014, H_), 0, WHITE, bevel=.006); box((0, -.315, z + .02), (.17, .02, .02), 0, "#8FA0B1", bevel=.006); box((.212, 0, z), (.014, .54, H_), 0, WHITE, bevel=.006); box((.225, 0, z + .02), (.02, .2, .02), 0, "#8FA0B1", bevel=.006); box((.2205, -.2, z + .02), (.004, .06, .026), 0, ("#5BB7E5", "#FFCB47", "#35B8A6", "#E5484D")[k], NOINK, 0)
for x in (-.16, .16):
    for y in (-.24, .24): cyl((x, y, .055), .055, .03, 0, RUB, axis="x", u=16); cyl((x, y, .055), .026, .036, 0, "#DCE4EB", NOINK, axis="x", u=10, bevel=.003); box((x, y, .1), (.05, .05, .016), 0, MET2, bevel=.005)
tube(courbe([(.2, .33, .8), (.2, .4, .84), (.12, .43, .85), (-.12, .43, .85), (-.2, .4, .84), (-.2, .33, .8)], 3), .0135, 0, MET2, u=8)
box((.05, .15, .91), (.18, .2, .1), 0, "#FFD66B", bevel=.02, seg=3); box((.05, .15, .963), (.09, .1, .006), 0, "#C98A12", NOINK, .002); box((.141, .15, .905), (.004, .11, .04), 0, WHITE, NOINK, 0)
tube([(-.1, -.15, .86), (-.1, -.15, .94), (-.1, -.15, .97)], [.035, .035, .018], 0, "#6CC7E8", u=14); box((-.09, -.15, .995), (.045, .018, .016), 0, WHITE, bevel=.005); cyl((.08, -.14, .915), .042, .1, 0, "#FFFFFF", u=18, bevel=.012); cyl((.08, -.14, .965), .016, .006, 0, "#C5D0DB", NOINK, u=12, bevel=0); box((-.1, .1, .872), (.14, .18, .02), 0, "#DCE4EB", bevel=.006)
RIG["cart"] = [[0, 0, 0]]
model("stool"); cyl((0, 0, .455), .185, .03, 0, "#5B6B7D", u=26, bevel=.01); cyl((0, 0, .472), .19, .05, 0, "prop", u=28, bevel=.02); cyl((0, 0, .37), .036, .12, 0, MET2, u=14); cyl((0, 0, .22), .024, .3, 0, "#DCE4EB", u=12); cyl((0, 0, .085), .045, .05, 0, "#39434E", u=14); tube([(.03, 0, .42), (.15, .02, .415)], .008, 0, "#39434E", u=6)
for k in range(5):
    a = 2 * pi * k / 5; c, s = math.cos(a), math.sin(a); tube([(c * .03, s * .03, .095), (c * .19, s * .19, .066)], [(.02, .016), (.014, .012)], 0, "#39434E", u=8); cyl((c * .2, s * .2, .028), .028, .03, 0, RUB, axis="x", u=12, bevel=.005)
RIG["stool"] = [[0, 0, 0]]
model("slab")                                                        # une plaque étirée par le jeu : portes, table du scanner. La même des deux côtés.
box((0, 0, .5), (1, 1, 1), 0, "prop", bevel=.02); box((0, 0, .09), (.97, 1.05, .14), 0, "#B8C4CF", NOINK, 0); box((0, 0, .985), (1.0, 1.02, .032), 0, WHITE, NOINK, 0); RIG["slab"] = [[0, 0, 0]]
model("glasspane")                                                   # un vantail vitré : le verre dans son cadre d'aluminium, la bande de repérage
box((0, 0, .5), (.95, .55, .95), 0, "prop", GLOSS, .004)
for z in (.035, .97): box((0, 0, z), (1, 1, .07 if z < .5 else .06), 0, "#8FA0B1", bevel=.01)
for s in (1, -1): box((s * .4875, 0, .5), (.025, 1, 1), 0, "#8FA0B1", bevel=.006)
for k in range(9): box((-.4 + .1 * k, 0, .56), (.045, .62, .035), 0, WHITE, NOINK, 0)
RIG["glasspane"] = [[0, 0, 0]]
model("glow"); box((0, 0, .5), (1, 1, 1), 0, "prop", GLOW, 0); RIG["glow"] = [[0, 0, 0]]                                    # un écran, un voyant
model("dot"); ball((0, 0, 0), .5, 0, "prop", NOINK, u=12, v=8); RIG["dot"] = [[0, 0, 0]]                                      # une goutte, une étincelle, de la vapeur
model("gantry")                                                      # l'anneau tournant du scanner, vu par l'ouverture
for k in range(3): a = 2 * pi * k / 3; box((0, math.cos(a) * .4, math.sin(a) * .4), (.05, .16, .16), 0, "#6CE0F5", GLOW, .04)
RIG["gantry"] = [[0, 0, 0]]
model("tubehead")                                                    # le tube de la radio : le corps, la bague, le collimateur, son écran, ses poignées
box((0, 0, .01), (.42, .34, .28), 0, "#F7FAFC", bevel=.07, seg=4); cyl((0, 0, -.14), .1, .05, 0, "#8FA0B1", u=20, bevel=.008); box((0, 0, -.17), (.24, .24, .08), 0, GRIS, bevel=.02, seg=3); box((0, 0, -.213), (.16, .16, .01), 0, "#FFF3B0", GLOW, 0); box((0, -.172, .03), (.2, .012, .11), 0, "#20303F", bevel=.005); box((0, -.1795, .03), (.17, .004, .085), 0, "#8FE3FF", GLOW, 0); box((.212, 0, .02), (.008, .18, .09), 0, "#5BB7E5", NOINK, .003)
for s in (1, -1): tube([(s * .15, -.16, -.07), (s * .15, -.225, -.07), (s * .15, -.225, .1), (s * .15, -.16, .1)], .013, 0, "#2B3A4E", u=8); box((s * .06, -.123, -.17), (.05, .01, .03), 0, "#DCE4EB", NOINK, .002)
RIG["tubehead"] = [[0, 0, 0]]
model("balloon"); tube([(0, 0, 1.345), (0, 0, 1.4), (0, 0, 1.47), (0, 0, 1.55), (0, 0, 1.62), (0, 0, 1.68), (0, 0, 1.715)], [.018, .07, .125, .15, .143, .105, .06], 1, "prop", GLOSS, u=22); cyl((0, 0, 1.345), .012, .03, 1, "prop", u=10, r2=.02, bevel=.002); ball((-.055, -.115, 1.61), (.02, .012, .034), 1, WHITE, NOINK, u=10, v=7, rot=(0, .5, 0)); tube(courbe([(0, 0, .7), (.025, 0, .9), (-.015, 0, 1.12), (0, 0, 1.335)], 4), .0045, 1, "#8FA0B1", NOINK, u=5); RIG["balloon"] = [[0, 0, 0], [0, 0, .7]]

# ---------------------------------------------------------------- le jeu : ce que l'on tient à deux mains, ce que l'on nettoie, les nouveau-nés
model("mopstick")                                                    # le balai plat, debout : os 0 le manche (le pied en 0, 0, 0), os 1 la semelle, qui reste à plat
tube([(0, 0, .04), (0, 0, 1.32)], .0135, 0, "#E9B44C", u=10); cyl((0, 0, 1.33), .019, .07, 0, "#2B3A4E", u=12); cyl((0, 0, .78), .0175, .04, 0, "#2B3A4E", u=12); ball((0, 0, .05), .03, 0, "#2B3A4E", u=12, v=8)
box((0, 0, .035), (.4, .13, .028), 1, "#3D6FD6", bevel=.012, seg=3); box((0, 0, .013), (.44, .17, .026), 1, "#EAF6FB", bevel=.012); box((0, 0, .05), (.1, .07, .012), 1, "#2B55AE", bevel=.004)
for k in range(12):
    for s in (1, -1): ball((-.2 + .036 * k + .002, s * .088, .012), (.02, .02 + .004 * (k % 2), .012), 1, "#CFE6F0" if k % 2 else "#EAF6FB", NOINK, u=8, v=5)
RIG["mopstick"] = [[0, 0, 0], [0, 0, .04]]
def splash(seed, k=1.0, n=108):
    bm = bmesh.new(); c = bm.verts.new((0, 0, .004)); R = [bm.verts.new((math.cos(2 * pi * i / n) * r_, math.sin(2 * pi * i / n) * r_, .004)) for i in range(n) for r_ in [k * (1 + .16 * math.sin(3 * 2 * pi * i / n + seed) + .1 * math.sin(5 * 2 * pi * i / n + seed * 2.3) + .06 * math.sin(9 * 2 * pi * i / n + seed * .7))]]
    for i in range(n): bm.faces.new((c, R[i], R[(i + 1) % n]))
    return bm
for j in range(3):                                                   # une flaque d'un mètre de rayon, étirée par le jeu
    model(f"puddle{j}"); put(splash(j * 2.1 + .4), 0, "prop", NOINK, smooth=False)
    for i in range(5): a = i * 1.7 + j; bm = splash(i + j, .07 + .05 * (i % 3), 40); xf(bm, (math.cos(a) * 1.35, math.sin(a) * 1.3, 0)); put(bm, 0, "prop", NOINK, smooth=False)
    RIG[f"puddle{j}"] = [[0, 0, 0]]
model("baby")                                                        # un nouveau-né emmailloté : la tête vers +Y
tube([(0, -.2, .07), (0, -.13, .078), (0, -.05, .085), (0, .02, .085), (0, .08, .08)], [(.05, .045), (.072, .06), (.085, .07), (.084, .069), (.075, .065)], 0, "cloth", u=18); ball((0, .15, .09), .075, 1, "skin", u=20, v=13); ball((0, .185, .105), (.074, .062, .068), 1, "accent", u=18, v=11); ring((0, .152, .108), .07, .01, 1, "accent", u=20, v=6, rot=(math.radians(68), 0, 0)); ball((0, .245, .118), .016, 1, WHITE, NOINK, u=8, v=6)
tube(courbe([(-.07, .07, .115), (-.02, .0, .154), (.045, -.09, .14), (.066, -.14, .1)], 4), .0065, 0, WHITE, NOINK, u=6)
for s in (1, -1): tube([(s * .036, .131, .1605), (s * .027, .126, .1625), (s * .018, .131, .1645)], .0035, 1, INK, NOINK, u=5); ball((s * .043, .112, .147), (.012, .009, .005), 1, "#F39A93", NOINK, u=8, v=5)
ball((0, .122, .166), (.008, .008, .006), 1, "skin", NOINK, u=8, v=5); ball((0, .1, .155), (.012, .008, .006), 1, "#D9817A", NOINK, u=8, v=5); RIG["baby"] = [[0, 0, 0], [0, .1, .08]]
model("lamp")                                                        # un lampadaire : os 1 la lampe, qui s'allume la nuit
cyl((0, 0, .015), .13, .03, 0, "#2B3540", u=24); cyl((0, 0, .08), .1, .12, 0, GRIS, u=22, r2=.06, bevel=.008); ring((0, 0, .5), .034, .009, 0, "#5B6B7D", NOINK, u=16, v=6); box((0, -.036, .32), (.035, .012, .13), 0, "#2B3540", NOINK, .004)
tube([(0, 0, .08)] + courbe([(0, 0, 1.2), (0, 0, 2.2), (.03, 0, 2.5), (.16, 0, 2.66), (.34, 0, 2.68)], 3), [.036, .031, .03, .029, .028, .028, .027, .026, .026, .025, .025, .024, .023, .022], 0, GRIS, u=12)
box((.42, 0, 2.672), (.32, .14, .05), 0, GRIS, bevel=.022, seg=3); box((.43, 0, 2.638), (.25, .1, .016), 1, "#FFE9A8", GLOW, .005); RIG["lamp"] = [[0, 0, 0], [.43, 0, 2.64]]
model("fan")                                                         # un ventilateur sur pied : os 1 la tête, os 2 les pales
cyl((0, 0, .025), .17, .05, 0, WHITE, u=28, r2=.14); ring((0, 0, .054), .115, .005, 0, "#C5D0DB", NOINK, u=24, v=5); [box((-.03 + .03 * k, -.125, .053), (.018, .018, .008), 0, "#5BB7E5" if k else "#E5484D", NOINK, .002) for k in range(3)]; cyl((0, 0, .3), .022, .55, 0, WHITE, u=14); cyl((0, 0, .575), .03, .035, 0, "#5B6B7D", u=14); cyl((0, 0, .75), .015, .4, 0, "#C5D0DB", u=12)
tube([(0, .1, .98), (0, .03, .98), (0, -.04, .98)], [.03, .055, .05], 1, WHITE, u=16); box((0, .02, .925), (.05, .05, .06), 1, "#5B6B7D", bevel=.01)
for z, R_ in ((-.108, .19), (-.082, .206), (-.055, .19)): ring((0, z, .98), R_, .008 if R_ > .2 else .005, 1, "#5B6B7D", NOINK if R_ < .2 else MATTE, axis="y", u=36, v=6)
for R_ in (.075, .135): ring((0, -.118 + .03 * (R_ / .2) ** 3, .98), R_, .003, 1, "#5B6B7D", NOINK, axis="y", u=28, v=4)
for k in range(16): a = 2 * pi * k / 16; c, s = math.cos(a), math.sin(a); tube([(c * .03, -.118, .98 + s * .03), (c * .14, -.112, .98 + s * .14), (c * .19, -.1, .98 + s * .19), (c * .206, -.082, .98 + s * .206), (c * .18, -.05, .98 + s * .18), (c * .05, -.03, .98 + s * .05)], .0035, 1, "#5B6B7D", NOINK, u=4, caps=False)
for k in range(3): a = 2 * pi * k / 3; ball((math.cos(a) * .095, -.075, .98 + math.sin(a) * .095), (.085, .01, .05), 2, "#5BB7E5", NOINK, u=16, v=9, rot=(.25, -a, 0))
ball((0, -.09, .98), .03, 2, "#2B7FB0", NOINK, u=12, v=8); cyl((0, -.121, .98), .034, .01, 1, "#2B7FB0", NOINK, axis="y", u=18, bevel=.003); RIG["fan"] = [[0, 0, 0], [0, .03, .98], [0, -.075, .98]]
model("crash")                                                       # le chariot d'urgence : tiroirs scellés, défibrillateur, palettes, bouteille d'oxygène
box((0, 0, .5), (.5, .36, .62), 0, "#E5484D", bevel=.03, seg=3); box((0, 0, .835), (.54, .4, .04), 0, WHITE, bevel=.012); box((0, 0, .185), (.53, .39, .035), 0, "#39434E", bevel=.012); box((0, .194, .87), (.54, .012, .04), 0, WHITE, bevel=.004)
for k, h in enumerate((.12, .12, .12, .17)):
    z = .75 - .14 * k - (.025 if k == 3 else 0); box((0, -.184, z), (.44, .014, h), 0, "#F9D9DA", bevel=.005); box((0, -.2, z + .02), (.16, .022, .022), 0, "#8A97A5", bevel=.007); box((-.16, -.1925, z + .02), (.07, .004, .03), 0, WHITE, NOINK, 0); box((-.19, -.1945, z + .02), (.012, .004, .03), 0, ("#35B8A6", "#5BB7E5", "#FFCB47", "#E5484D")[k], NOINK, 0)
box((.225, -.2, .52), (.012, .012, .56), 0, "#C9D3DC", bevel=.003); box((.225, -.21, .68), (.026, .012, .04), 0, "#FFCB47", NOINK, .004)
for x in (-.2, .2):
    for y in (-.13, .13): castor(x, y)
for y in (-.13, .13): tube([(-.25, y, .74), (-.31, y, .76)], .012, 0, MET2, u=8)
tube([(-.315, -.14, .765), (-.315, .14, .765)], .018, 0, "#2B3A4E", u=10)
box((-.08, .02, .945), (.27, .22, .18), 0, "#FFCB47", bevel=.03, seg=3); tube([(-.17, .02, 1.03), (-.16, .02, 1.07), (0, .02, 1.07), (.01, .02, 1.03)], .013, 0, "#2B3A4E", u=9); box((-.1, -.092, .965), (.18, .01, .11), 0, "#20303F", bevel=.004); box((-.1, -.098, .965), (.16, .004, .09), 0, "#123047", GLOW, 0); tube([(-.17, -.101, .965), (-.135, -.101, .965), (-.12, -.101, .995), (-.1, -.101, .935), (-.085, -.101, .965), (-.03, -.101, .965)], .0035, 0, "#6CF0A0", GLOW, u=5); [ball((.028, -.09, 1.0 - .036 * k), .012, 0, c, NOINK, u=10, v=6) for k, c in enumerate(("#35A66B", "#E5484D", "#2B3A4E"))]; [box((-.16 + .04 * k, -.092, .884), (.026, .006, .012), 0, "#C98A12", NOINK, 0) for k in range(5)]
for x in (.1, .185): box((x, .03, .885), (.055, .1, .05), 0, "#2B3A4E", bevel=.014, seg=3); tube([(x, .0, .91), (x, .0, .935), (x, .06, .935), (x, .06, .91)], .009, 0, "#E5484D", u=7)
tube(courbe([(.05, .06, .93), (.09, .1, .87), (.14, .1, .87), (.185, .08, .89)], 3), .006, 0, "#2B3A4E", NOINK, u=6)
cyl((.31, .06, .47), .05, .46, 0, "#EAF6FB", u=18, bevel=.02); cyl((.31, .06, .715), .022, .05, 0, "#8A97A5", u=12); ball((.31, .06, .75), .03, 0, "#2B8F8A", u=14, v=9); cyl((.31, .02, .725), .02, .015, 0, WHITE, axis="y", u=12, bevel=.003); [box((.285, .06, z), (.115, .115, .025), 0, "#39434E", bevel=.008) for z in (.32, .6)]; box((.362, .06, .46), (.004, .05, .1), 0, "#2B8F8A", NOINK, 0); RIG["crash"] = [[0, 0, 0]]
model("snowman")
ball((0, 0, .27), (.33, .33, .3), 0, "#F6FBFF", u=26, v=16); ball((0, 0, .72), (.24, .24, .22), 0, "#F6FBFF", u=22, v=14); ball((0, 0, 1.06), .18, 0, "#F6FBFF", u=22, v=14); ring((0, 0, .9), .17, .04, 0, "prop", u=26, v=9); ball((.085, -.165, .895), (.045, .035, .04), 0, "prop", u=12, v=8)
tube(courbe([(.09, -.18, .88), (.1, -.225, .8), (.105, -.24, .66)], 3), [(.028, .016), (.033, .016), (.036, .016), (.038, .015), (.038, .015), (.038, .014), (.038, .014)], 0, "prop", u=9); [tube([(.082 + .015 * k, -.24, .655), (.08 + .016 * k, -.242, .62)], .006, 0, "prop", NOINK, u=5) for k in range(4)]
cyl((0, 0, 1.25), .13, .16, 0, "#2B3A4E", u=24); cyl((0, 0, 1.17), .2, .02, 0, "#2B3A4E", u=28); cyl((0, 0, 1.2), .1325, .035, 0, "prop", NOINK, u=24, bevel=0); tube([(0, -.16, 1.06), (0, -.25, 1.05), (0, -.34, 1.04)], [.028, .018, .004], 0, "#FB923C", u=11)
for s in (1, -1): ball((s * .065, -.16, 1.11), .02, 0, INK, NOINK, u=10, v=7); tube([(s * .2, 0, .78), (s * .34, -.02, .88), (s * .42, -.03, .95), (s * .5, -.05, 1.0)], [.015, .013, .012, .008], 0, "#7A5636", u=8); tube([(s * .41, -.028, .94), (s * .45, -.04, 1.04)], [.01, .006], 0, "#7A5636", u=6); tube([(s * .36, -.022, .9), (s * .44, -.02, .9)], [.009, .005], 0, "#7A5636", u=6)
for k in range(3): ball((0, -.238 + .01 * k, .64 + .08 * k), .02, 0, INK, NOINK, u=10, v=7)
for k in range(5): q = math.radians(-34 + 17 * k); ball((math.sin(q) * .1, -.163 + .02 * abs(k - 2) * .3, 1.015 - .028 * math.cos(q * 2)), .0095, 0, INK, NOINK, u=7, v=5)
RIG["snowman"] = [[0, 0, 0]]
model("cone"); box((0, 0, .018), (.3, .3, .036), 0, "#E8612C", bevel=.014, seg=3); cyl((0, 0, .235), .11, .41, 0, "#FF7A45", u=26, r2=.028, bevel=.006); cyl((0, 0, .045), .122, .02, 0, "#FF7A45", u=26, bevel=.006)
for z0, z1 in ((.17, .25), (.31, .36)): R0, R1 = [.11 - .082 * (z - .03) / .41 + .002 for z in (z0, z1)]; cyl((0, 0, (z0 + z1) / 2), R0, z1 - z0, 0, WHITE, NOINK, u=26, r2=R1, bevel=0)
RIG["cone"] = [[0, 0, 0]]
# ---------------------------------------------------------------- la vie autour : le chariot des repas, la pile de linge, les fleurs du visiteur
model("repas")                                                       # poussé comme le chariot d'urgence : les poignées en -X
box((0, 0, .56), (.56, .4, .8), 0, "#DCE4EB", bevel=.025, seg=3); box((0, 0, .975), (.6, .44, .04), 0, "#8A97A5", bevel=.012); box((0, 0, .15), (.58, .42, .035), 0, "#39434E", bevel=.012)
for s in (-1, 1):
    box((0, s * .2015, .56), (.49, .006, .7), 0, "#5B6B7D", NOINK, 0)
    for k in range(5): z = .28 + .14 * k; box((0, s * .205, z), (.47, .014, .022), 0, "#FFB55A", bevel=.004); [cyl((x, s * .206, z + .034), .032, .04, 0, c, NOINK, u=12, r2=.024, bevel=.003) for x, c in ((-.15, "#FFFFFF"), (.0, "#F4796B"), (.14, "#7CC68D"))]
for y in (-.13, .13): tube([(-.28, y, .86), (-.35, y, .88)], .012, 0, MET2, u=8)
tube([(-.355, -.15, .885), (-.355, .15, .885)], .018, 0, "#2B3A4E", u=10)
for x, c in ((-.14, "#8FD9C4"), (.1, "#FFD66B")): box((x, 0, 1.005), (.2, .28, .02), 0, c, bevel=.006); cyl((x - .04, -.05, 1.035), .05, .045, 0, WHITE, u=16, r2=.06, bevel=.005); cyl((x + .05, .06, 1.03), .03, .05, 0, "#F4796B", u=12, bevel=.004)
for x in (-.22, .22):
    for y in (-.14, .14): castor(x, y)
RIG["repas"] = [[0, 0, 0]]
# ---------------------------------------------------------------- les couloirs : ce qui se range contre un mur (l'arrière, +Y, touche le mur)
model("sieges3")                                                     # trois coques sur une poutre
tube([(-.8, .02, .3), (.8, .02, .3)], .024, 0, "#5B6B7D", u=10)
for x in (-.62, .62): tube([(x, .02, .3), (x, .02, .05)], .022, 0, "#5B6B7D", u=10); tube(courbe([(x, -.2, .02), (x, -.02, .055), (x, .2, .02)], 3), .019, 0, "#5B6B7D", u=9)
for k in (-1, 0, 1):
    x = .55 * k; box((x, -.03, .425), (.46, .42, .05), 0, "#3E8FC4", bevel=.024, seg=3); box((x, .19, .66), (.45, .045, .42), 0, "#3E8FC4", bevel=.022, seg=3, rot=(math.radians(-9), 0, 0)); box((x, -.03, .335), (.1, .2, .11), 0, "#39434E", bevel=.01)
RIG["sieges3"] = [[0, 0, 0]]
model("gelpied")                                                     # la borne de gel, son bac à gouttes, son panneau
box((0, .03, .018), (.32, .28, .034), 0, "#8FA0B1", bevel=.014, seg=3); tube([(0, .05, .03), (0, .05, 1.16)], .02, 0, "#DCE4EB", u=12); box((0, 0, .86), (.15, .13, .24), 0, WHITE, bevel=.03, seg=3); box((0, -.067, .88), (.09, .008, .12), 0, "#2FA7C9", NOINK, .003); box((0, -.03, .725), (.05, .05, .04), 0, "#39434E", bevel=.01); box((0, -.03, .56), (.15, .13, .018), 0, "#8FA0B1", bevel=.007)
box((0, .035, 1.17), (.27, .016, .2), 0, "#2FA7C9", bevel=.012); ball((0, .024, 1.155), (.036, .006, .036), 0, WHITE, NOINK, u=14, v=8); cyl((0, .024, 1.2), .026, .004, 0, WHITE, NOINK, axis="y", u=3, bevel=0)
RIG["gelpied"] = [[0, 0, 0]]
model("gelmur"); box((0, -.055, .43), (.14, .1, .24), 0, WHITE, bevel=.026, seg=3); box((0, -.108, .45), (.085, .008, .11), 0, "#2FA7C9", NOINK, .003); box((0, -.07, .295), (.05, .05, .035), 0, "#39434E", bevel=.01); RIG["gelmur"] = [[0, 0, 0]]
model("extincteur")                                                  # pendu au mur, sa plaque au-dessus
cyl((0, -.085, .27), .068, .32, 0, "#E5484D", GLOSS, u=20, bevel=.03); cyl((0, -.085, .45), .026, .05, 0, "#39434E", u=12); tube(courbe([(0, -.085, .475), (.06, -.095, .47), (.088, -.1, .38), (.082, -.1, .22)], 3), .011, 0, "#20303F", u=8); box((-.025, -.085, .487), (.1, .03, .018), 0, "#20303F", bevel=.006); box((0, -.012, .3), (.05, .022, .1), 0, "#8FA0B1", bevel=.005); box((0, -.156, .28), (.07, .006, .1), 0, WHITE, NOINK, .002)
box((0, -.012, .68), (.17, .016, .17), 0, "#E5484D", bevel=.01); cyl((0, -.022, .67), .022, .004, 0, WHITE, NOINK, axis="y", u=10, bevel=0); box((0, -.022, .635), (.04, .004, .07), 0, WHITE, NOINK, 0)
RIG["extincteur"] = [[0, 0, 0]]
model("affichage")                                                   # le tableau d'information : des feuilles, un plan, une affiche
box((0, -.018, .62), (.94, .03, .56), 0, "#E9C48C", bevel=.012); box((0, -.036, .62), (.88, .006, .5), 0, "#F6E6C8", NOINK, .002)
for x, z, w, h_, c, l in ((-.31, .69, .18, .25, WHITE, "#8FA0B1"), (-.08, .72, .2, .2, "#CFE8F5", "#2F6FA8"), (.23, .64, .3, .4, "#2FA7C9", WHITE), (-.2, .46, .24, .15, "#FFF3C4", "#C9A24A")):
    box((x, -.042, z), (w, .006, h_), 0, c, NOINK, .002); [box((x - .01, -.0465, z + h_ * (.28 - .19 * k)), (w * (.7 if k % 2 else .55), .003, .014), 0, l, NOINK, 0) for k in range(4 if h_ > .18 else 2)]
RIG["affichage"] = [[0, 0, 0]]
model("sacs")                                                        # le chariot du linge sale : deux sacs, deux couvercles
for x, c in ((-.23, "#F4F7FA"), (.23, "#F2C14E")):
    box((x, 0, .47), (.38, .36, .6), 0, c, bevel=.07, seg=4); box((x, 0, .83), (.43, .42, .035), 0, "#8FA0B1", bevel=.014, seg=3); box((x, -.215, .815), (.12, .02, .02), 0, "#39434E", bevel=.005)
box((0, 0, .125), (.9, .42, .035), 0, "#8FA0B1", bevel=.012); [tube([(x, y, .13), (x, y, .82)], .013, 0, "#DCE4EB", u=8) for x in (-.44, .44) for y in (-.19, .19)]
for x in (-.38, .38):
    for y in (-.15, .15): castor(x, y)
RIG["sacs"] = [[0, 0, 0]]
model("linge")                                                       # du linge plié, porté à deux bras
for k, (c, w) in enumerate((("#FFFFFF", .34), ("#BFE6F5", .33), ("#FFFFFF", .335), ("#BFE6D0", .32))): box((.004 * (k % 2), 0, .03 + .055 * k), (w, .25, .052), 0, c, bevel=.02, seg=3)
RIG["linge"] = [[0, 0, 0]]
held("bouquet", lambda x, y, z, b: (tube([(x, y - .03, z - .07), (x, y - .035, z + .02), (x, y - .04, z + .12)], [.022, .034, .075], b, "#FFF3DA", u=12), *[ball((x + .05 * math.cos(k * 1.257), y - .042 + .05 * math.sin(k * 1.257), z + .15), .033, b, ("#F4796B", "#FFD66B", "#F7A8C4", "#FFFFFF", "#B79CF0")[k], u=9, v=7) for k in range(5)], ball((x, y - .042, z + .175), .036, b, "#F4796B", u=9, v=7), *[ball((x + .078 * math.cos(k * 1.571 + .6), y - .042 + .07 * math.sin(k * 1.571 + .6), z + .12), (.03, .03, .014), b, "#5DAE6E", u=8, v=5) for k in range(4)]), turn=True)
model("scalpel"); tube([(-SX, -.05, SHO - HAND - .02), (-SX, -.1, SHO - HAND - .026)], .0065, fore("R"), "#DCE6EE", GLOSS, u=8); tube([(-SX, -.1, SHO - HAND - .026), (-SX, -.14, SHO - HAND - .034)], [(.002, .007), (.001, .002)], fore("R"), "#F2F7FB", NOINK, u=6)
model("belly"); ball((0, -.105, .592), (.172, .158, .15), lambda p: (B["hips"], B["chest"], .5), "top", u=26, v=16); ball((0, -.258, .575), (.013, .008, .012), lambda p: (B["hips"], B["chest"], .5), "top", u=10, v=7)      # une future maman : rond aussi de face
# ---------------------------------------------------------------- des gens tous différents : les coiffures, le visage, les habits
def meche(P, r, b=None, u=9): return tube(courbe(P, 3), r, b if b is not None else B["head"], "hair", u=u)
model("hairCurls"); scalp(1.05, .025)
for i in range(30):                                                  # des boucles serrées, jusqu'à la nuque
    a = i * 2.399963; z = 1 - (i + .5) / 30 * 1.5; q = math.sqrt(max(0, 1 - z * z)); x, y = math.cos(a) * q, math.sin(a) * q
    if y < -.3 and z < .55: continue
    ball((x * .222, y * .212 + .028, HC + .03 + z * .215), (.054, .054, .05), B["head"], "hair", u=11, v=8)
model("hairBraids"); scalp(1.055, .02, creux=1); ball((0, -.165, HC + .155), (.13, .05, .045), B["head"], "hair", u=16, v=9)
for _, s in SIDES:                                                   # deux nattes, posées devant l'épaule
    for k in range(7): u_ = k / 6; ball((s * (.215 - .03 * u_), .05 - .13 * u_, HC - .06 - .27 * u_), (.036 - .008 * u_, .034 - .007 * u_, .03), lambda p: (B["head"], B["chest"], .6 * ss(HC - .1, HC - .32, p.z)), "hair", u=11, v=7, rot=(0, math.radians(22 * (1 if k % 2 else -1)), 0))
    ring((s * .187, -.08, HC - .345), .02, .011, B["chest"], "accent", u=12, v=6); ball((s * .186, -.085, HC - .375), (.02, .018, .028), B["chest"], "hair", u=10, v=7)
model("hairDreads"); scalp(1.06, .025, creux=0)
for i in range(17):
    a = math.radians(62 + 236 * i / 16); X, Y = math.sin(a), -math.cos(a); l = .2 + .05 * math.sin(i * 2.7)
    meche([(X * .15, Y * .14 + .03, HC + .2), (X * .235, Y * .225 + .03, HC + .09), (X * .25, Y * .24 + .035, HC - .04), (X * .235, Y * .232 + .035, HC - l)], [.02, .024, .026, .026, .025, .025, .024, .023, .021, .014], lambda p: (B["head"], B["chest"], .45 * ss(HC - .05, HC - .3, p.z)), 7)
    if i % 4 == 1: ring((X * .247, Y * .238 + .035, HC - .06), .024, .007, B["head"], "accent", u=10, v=5)
model("hairFringe"); criniere(lambda a: HC + .075 + (-.2 - .02 * ss(90, 180, a)) * ss(50, 60, a))      # un carré au bol, la frange droite
tube([(math.sin(math.radians(q)) * .236, .03 - math.cos(math.radians(q)) * .236, HC + .083) for q in range(-50, 51, 10)], [(.006, .008)] + [(.012, .016)] * 9 + [(.006, .008)], B["head"], "hair", u=8)
model("hairSpiky"); scalp(1.05, .025)
for i in range(15):                                                  # des épis, dans tous les sens
    a, e = i * 2.399963, math.radians(88 - 58 * math.sqrt(i / 14)); X, Y, Z_ = math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)
    if Y < -.7: continue
    meche([(X * .19, Y * .18 + .03, HC + .03 + Z_ * .19), (X * .25, Y * .235 + .02, HC + .035 + Z_ * .25), (X * .29 + .012, Y * .27 - .005, HC + .05 + Z_ * .3)], [.05, .05, .044, .036, .024, .013, .004])
model("hairManbun"); scalp(1.05, .02, creux=1.4); ball((0, .115, HC + .225), (.056, .056, .05), B["head"], "hair", u=14, v=9); ring((0, .1, HC + .19), .036, .01, B["head"], INK, u=14, v=5, rot=(math.radians(-25), 0, 0))
model("hairPixie"); scalp(1.06, .025, creux=3.2)
for k in range(6): q = math.radians(-42 + 15 * k); meche([(math.sin(q) * .1 - .04, -.08, HC + .235), (math.sin(q) * .19, -.03 - math.cos(q) * .19, HC + .185), (math.sin(q) * .225 + .02, .0 - math.cos(q) * .222, HC + .105)], [.03, .036, .038, .034, .026, .016, .005])
model("hairWavy"); criniere(lambda a: HC + .12 - (.3 + .05 * ss(80, 180, a) + .018 * math.sin(a * .28)) * ss(46, 64, a), rows=17, evase=.09, w=lambda p: (B["head"], B["chest"], .5 * ss(HC - .05, HC - .3, p.z)))
for _, s in SIDES: meche([(s * .02, -.17, HC + .2), (s * .15, -.17, HC + .15), (s * .225, -.07, HC + .04), (s * .24, -.05, HC - .1), (s * .215, -.075, HC - .2)], [.022, .034, .04, .04, .038, .036, .038, .042, .042, .038, .034, .024, .01], lambda p: (B["head"], B["chest"], .5 * ss(HC - .05, HC - .3, p.z)))
model("bonnet"); scalp(1.1, .036, .012, .09, "accent", .42, .42, creux=0); bord(1.1, .036, .012, .09, .42, .42, "accent", .02, .034); ball((0, .02, HC + .3), (.05, .05, .045), B["head"], WHITE, u=14, v=9)
model("casquette"); scalp(1.1, .034, .012, .085, "accent", .62, .36, creux=0); bord(1.1, .034, .012, .085, .62, .36, WHITE, .008, .012); visiere(1.1, .034, .012, .085, .62, .36, "accent", chute=.004); ball((0, .015, HC + .281), (.018, .018, .01), B["head"], WHITE, u=10, v=6)
model("serretete"); tube([(math.sin(math.radians(q)) * .25, .0, HC + .03 + math.cos(math.radians(q)) * .243) for q in range(-84, 85, 14)], (.02, .011), B["head"], "accent", u=8); ball((.15, -.01, HC + .235), (.045, .02, .034), B["head"], "accent", u=12, v=8, rot=(0, math.radians(35), 0)); ball((.205, -.01, HC + .185), (.034, .02, .04), B["head"], "accent", u=12, v=8, rot=(0, math.radians(35), 0))
model("solaires")
for _, s in SIDES: ball(face(s * 23, 6, 1.075), (.053, .011, .044), B["head"], INK, GLOSS, u=18, v=10, rot=(0, 0, math.radians(s * 23))); tube(courbe([face(s * 36, 7, 1.055), face(s * 50, 6.5, 1.05), face(s * 66, 5, 1.045), face(s * 82, 3, 1.04)], 2), .0075, B["head"], INK, NOINK, u=6)
tube([face(-10, 8, 1.075), face(0, 9.5, 1.09), face(10, 8, 1.075)], .0075, B["head"], INK, NOINK, u=6)
model("casqueAudio"); tube([(math.sin(math.radians(q)) * .275, .02, HC + .0 + math.cos(math.radians(q)) * .295) for q in range(-88, 89, 11)], (.016, .012), B["head"], "#2B3A4E", u=8)
for _, s in SIDES: ball((s * .262, .012, HC - .01), (.03, .056, .062), B["head"], "accent", u=14, v=10); ball((s * .286, .012, HC - .01), (.012, .034, .038), B["head"], WHITE, NOINK, u=12, v=8)
def grain(P, r, c, n=NOINK):
    for az, el in P: ball(face(az, el, 1.004), (r, r * .5, r), B["head"], c, n, u=8, v=5, rot=(0, 0, math.radians(az)))
model("taches"); grain([(s * a, e) for s in (1, -1) for a, e in ((24, -7), (31, -9), (36, -5), (28, -13), (17, -9))] + [(-3, -1), (4, .5)], .0052, "#B5673F")
model("rides")
for _, s in SIDES:
    for e0, e1 in ((8, 12), (3, 2)): ligne([face(s * 41, (e0 + e1) / 2, 1.004), face(s * 49, e1, 1.004)], .0028, B["head"], "#A8674B", 0, 5)
    ligne([face(s * 15, -10, 1.006), face(s * 21, -15, 1.006), face(s * 20.5, -20, 1.006)], .003, B["head"], "#A8674B", 2, 5)
for e in (37, 42): ligne([face(-13, e - 1, 1.004), face(0, e, 1.004), face(13, e - 1, 1.004)], .0028, B["head"], "#A8674B", 2, 5)
model("boucles")
for _, s in SIDES: ring((s * .25, .0, HC - .078), .019, .0055, B["head"], "#F0C24B", GLOSS, axis="x", u=14, v=6)
model("cils")
for _, s in SIDES:
    for k in range(3): ligne([face(s * (28 + 3.2 * k), 16 - 2.6 * k, 1.01), face(s * (31.5 + 4 * k), 19.5 - 2.4 * k, 1.03)], .0042, B["eyes"], INK, 0, 5)
model("boutons"); grain([(-38, 2), (-30, -14), (-44, -20), (-12, 30), (4, 36), (15, 27), (37, -20), (43, -4), (30, -26), (-22, -28), (0, -31), (48, 14), (-50, 12)], .0125, "#E8635A"); [ball((s * (SX + .01), -.04, SHO - q), (.012, .01, .012), B["fore" + n], "#E8635A", NOINK, u=8, v=5) for n, s in SIDES for q in (.2, .235, .27)]
model("sueur"); [ball(face(a, e, 1.03), (.012, .009, .0175), B["head"], "#9FE0FA", GLOSS, u=10, v=8) for a, e in ((-36, 28), (-52, 8), (40, 33), (54, 14), (8, 39))]
model("cernes")
for _, s in SIDES: tube([face(s * a, e, 1.002) for a, e in ((13, -5), (18, -8.5), (24, -9.5), (30, -8), (34, -4.5))], [.002, .006, .007, .006, .002], B["head"], "#9C7F9E", NOINK, u=6)
model("larmes")
for _, s in SIDES: ball(face(s * 27, -9, 1.02), (.013, .009, .02), B["head"], "#8FD8F7", GLOSS, u=10, v=8); ball(face(s * 30, -20, 1.0), (.01, .007, .014), B["head"], "#8FD8F7", GLOSS, u=9, v=7)
model("egratignures")
for a, e, d in ((-38, -12, 1), (-34, -15, 1), (-41, -9, 1), (30, 33, -1), (35, 31, -1)): ligne([face(a - 4, e - 2 * d, 1.005), face(a + 4, e + 2 * d, 1.005)], .0042, B["head"], "#D9534A", 0, 5)
ball(face(38, -8, .972), (.038, .014, .03), B["head"], "#A986B8", NOINK, u=12, v=7, rot=(0, 0, math.radians(38)))
model("pansement")                                                   # un pansement collé sur la pommette, l'autre sur le front
for a, e, r_ in ((-36, -11, 28), (16, 34, -20)):
    ball(face(a, e, 1.0), (.043, .011, .017), B["head"], "#F0B98A", NOINK, u=14, v=8, rot=(0, math.radians(r_), math.radians(a))); ball(face(a, e, 1.022), (.015, .008, .013), B["head"], "#FFF3E2", NOINK, u=10, v=6, rot=(0, math.radians(r_), math.radians(a)))
model("oeil"); ball(face(-23, 5, 1.0), (.06, .022, .056), B["head"], WHITE, u=16, v=10, rot=(0, 0, math.radians(-23))); [tube([face(-23 + q * math.cos(math.radians(w)), 5 + q * math.sin(math.radians(w)), 1.075 if abs(q) < 12 else 1.02) for q in (-19, -9, 0, 9, 19)], (.009, .003), B["head"], "#E9E2D3", NOINK, u=6) for w in (30, 150)]
model("chemise")                                                     # la chemise : le col rabattu, la patte, les boutons, la poche
for s in (1, -1): tube([(s * .064, -.05, .9), (s * .06, -.1, .885), (s * .036, -.136, .85), (s * .052, -.142, .828)], [(.01, .008), (.02, .009), (.024, .008), (.004, .004)], B["chest"], "top", u=8)
piece(0, .69, .03, .3, spine, "top", .006, n=2)
for z in (.8, .735, .67, .605): p = sur_corps(0, z, .0095); cyl(p, .0075, .005, spine, WHITE, NOINK, axis="y", u=10, bevel=.001)
piece(-.08, .745, .06, .058, B["chest"], "top", .008); piece(-.08, .772, .062, .01, B["chest"], "top", .0105)
model("cardigan"); loft([(.5, .181, .156), (.53, .184, .158), (.65, .177, .15), (.74, .176, .142), (.81, .166, .129), (.856, .132, .107), (.895, .08, .075)], spine, "accent", u=26, a0=math.radians(22), a1=math.radians(338), thick=-.012); sleeve("accent", True, .06, .003)
for s in (1, -1): tube([(s * math.sin(math.radians(22)) * a * 1.01, -math.cos(math.radians(22)) * b_ * 1.02, z) for z, a, b_ in ((.5, .181, .156), (.6, .18, .153), (.7, .176, .146), (.79, .168, .133), (.856, .134, .109))], (.012, .008), spine, "accent", u=8); piece(s * .115, .57, .06, .055, B["hips"], "accent", .022, n=3)
for z in (.575, .65, .725): p = (.066, -.153 + .05 * max(0, z - .7), z); ball(p, (.009, .007, .009), spine, WHITE, NOINK, u=9, v=6)
model("doudoune")                                                    # les boudins d'une doudoune sans manches
for z, rx, ry in ((.52, .182, .157), (.58, .184, .157), (.64, .181, .153), (.7, .179, .149), (.76, .176, .14), (.815, .16, .124)): tube([(math.sin(math.radians(q)) * rx, -math.cos(math.radians(q)) * ry, z) for q in range(8, 353, 17)], (.021, .0365), spine, "accent", u=9)
ring((0, .0, .885), .083, .03, B["chest"], "accent", u=20, v=8); tube([(0.0, -.158, .51), (0, -.158, .62), (0, -.15, .72), (0, -.128, .82)], (.006, .006), spine, WHITE, NOINK, u=6)
model("salopette"); loft([(.47, .16, .132), (.5, .176, .148), (.56, .1785, .15), (.6, .176, .1475)], spine, "bottom", u=26); piece(0, .67, .17, .17, B["chest"], "bottom", .008); piece(0, .685, .08, .06, B["chest"], "bottom", .014)
for s in (1, -1): tube(courbe([sur_corps(s * .078, .75, .01), (s * .092, -.118, .835), (s * .09, -.02, .895), (s * .06, .1, .84), (s * .03, .14, .7), (s * .02, .148, .6)], 3), (.017, .006), B["chest"], "bottom", u=8); q = sur_corps(s * .075, .745, .017); cyl(q, .013, .006, B["chest"], "#F0C24B", GLOSS, axis="y", u=12, bevel=.002)
def motif(name, fn): model(name); fn(*sur_corps(0, .715, .004))
motif("imprimeCoeur", lambda x, y, z: [tube([(e * .036, y + .004, z + .04), (e * .036, y, z + .022), (e * .025, y, z - .006), (e * .003, y - .001, z - .05)], [(.02, .004), (.034, .006), (.03, .006), (.004, .004)], B["chest"], "accent", NOINK, u=14) for e in (1, -1)])
motif("imprimeRond", lambda x, y, z: (cyl((0, y, z), .072, .012, B["chest"], "accent", NOINK, axis="y", u=28, bevel=0), cyl((0, y - .004, z), .052, .012, B["chest"], WHITE, NOINK, axis="y", u=24, bevel=0), cyl((0, y - .008, z), .03, .012, B["chest"], "accent", NOINK, axis="y", u=20, bevel=0)))
motif("imprimeEclair", lambda x, y, z: [tube([(.036, y, z + .08), (-.026, y, z + .008), (.026, y, z - .004), (-.03, y, z - .08)], [(.01, .005), (.024, .007), (.024, .007), (.003, .004)], B["chest"], "accent", NOINK, u=8)])
model("besace"); tube(courbe([(.15, .02, .5), (.12, -.125, .6), (.0, -.165, .74), (-.085, -.1, .87), (-.09, .02, .9), (-.02, .13, .8), (.1, .14, .64), (.16, .06, .52)], 4), (.012, .005), spine, "#7A5238", u=7); box((.205, .02, .47), (.05, .17, .13), B["hips"], "#9C6B3A", bevel=.022, seg=3); box((.216, .02, .5), (.044, .176, .07), B["hips"], "#7A5238", bevel=.018); box((.242, .02, .468), (.006, .024, .02), B["hips"], "#F0C24B", GLOSS, .003)
model("montre"); ring((-SX, 0, SHO - .285), .043, .0075, fore("R"), "#2B3A4E", u=16, v=6, s=(1, 1, 1.6)); cyl((-SX - .044, 0, SHO - .285), .02, .01, fore("R"), WHITE, axis="x", u=16, bevel=.003); cyl((-SX - .049, 0, SHO - .285), .0145, .006, fore("R"), "#22B8D6", NOINK, axis="x", u=14, bevel=0)

# ---------------------------------------------------------------- ce avec quoi l'on repart
model("botte")                                                       # la botte de marche : la coque, trois sangles, la semelle qui bascule
_wb = bend(B["thighR"], B["shinR"], KNEE, .055)
tube([(-HX, 0, .3), (-HX, 0, .25), (-HX, 0, .18), (-HX, 0, .1)], [.086, .088, .084, .082], B["shinR"], "#2B3A4E", u=18); ring((-HX, 0, .302), .083, .012, B["shinR"], "#5B6B7D", u=20, v=6)
for z, r_ in ((.265, .0885), (.205, .0865), (.145, .084)): loft([(z - .013, r_, r_), (z + .013, r_, r_)], B["shinR"], "#8A97A5", NOINK, u=20); CUR[-1][0].data.transform(Matrix.Translation((-HX, 0, 0))); box((-HX + .03, -r_ + .004, z), (.03, .014, .032), B["shinR"], "#DCE4EB", NOINK, .004)
ball((-HX, -.035, .066), (.078, .122, .06), B["footR"], "#2B3A4E", u=18, v=11); tube([(-HX, y, .02 + .5 * (y + .03) ** 2) for y in (-.155, -.11, -.06, -.01, .04, .085)], [(.05, .014), (.072, .02), (.078, .021), (.078, .021), (.072, .02), (.05, .014)], B["footR"], "#8A97A5", u=12); loft([(.078, .0, .0), (.1, .0, .0)], B["footR"], "#8A97A5", NOINK, u=3) if False else box((-HX, -.075, .112), (.12, .03, .012), B["footR"], "#8A97A5", NOINK, .004)
model("bandCheville"); tube([(HX * -1, 0, .15), (-HX, 0, .12), (-HX, 0, .09)], [.071, .074, .072], B["shinR"], "#FBFAF6", u=16); [ring((-HX, 0, z), .0745, .0038, B["shinR"], "#DDD7C7", NOINK, u=18, v=5, rot=(math.radians(q), 0, 0)) for z, q in ((.138, 14), (.12, -12), (.1, 10))]
model("ceintureL"); loft([(.485, .177, .15), (.5, .182, .155), (.6, .182, .155), (.615, .177, .15)], B["hips"], "#E9D3B4", u=26); piece(0, .55, .1, .1, B["hips"], "#CDB08A", .018)
for z in (.522, .578): loft([(z - .008, .1835, .1565), (z + .008, .1835, .1565)], B["hips"], "#CDB08A", NOINK, u=26)
model("bandBras"); tube([(-SX, 0, SHO - .19), (-SX, 0, SHO - .24), (-SX, 0, SHO - .29)], [.053, .053, .05], fore("R"), "#FBFAF6", u=14); [ring((-SX, 0, SHO - z), .053, .0035, fore("R"), "#DDD7C7", NOINK, u=16, v=5, rot=(math.radians(16), 0, 0)) for z in (.205, .24, .27)]
model("catheter"); box((SX + .006, -.046, SHO - .235), (.034, .008, .03), fore("L"), "#EAF7FC", NOINK, .003); tube(courbe([(SX + .006, -.052, SHO - .23), (SX + .03, -.06, SHO - .2), (SX + .045, -.03, SHO - .17)], 3), .0045, fore("L"), "#8FD8F2", NOINK, u=6); ball((SX + .006, -.054, SHO - .24), (.007, .007, .01), fore("L"), "#F28FB1", NOINK, u=8, v=6)
held("sachet", lambda x, y, z, b: (box((x, 0, z - .1), (.06, .13, .16), b, WHITE, bevel=.006), box((x - .031, 0, z - .1), (.003, .056, .018), b, "#35A66B", NOINK, 0), box((x - .031, 0, z - .1), (.003, .018, .056), b, "#35A66B", NOINK, 0), box((x + .031, 0, z - .1), (.003, .056, .018), b, "#35A66B", NOINK, 0), box((x + .031, 0, z - .1), (.003, .018, .056), b, "#35A66B", NOINK, 0), ring((x, 0, z - .015), .034, .005, b, "#35A66B", axis="x", u=16, v=6), box((x, .03, z - .012), (.034, .034, .03), b, "#5BB7E5", bevel=.004), box((x, -.02, z - .01), (.026, .04, .05), b, "#FFCB47", bevel=.004)))
held("haricot", lambda x, y, z, b: (ball((x + .02, y - .04, z), (.1, .066, .03), b, "#C9D3DC", GLOSS, u=20, v=10), ball((x + .02, y - .04, z + .013), (.088, .054, .024), b, "#7E8FA0", NOINK, u=18, v=8)), "L", True)
held("mouchoir", lambda x, y, z, b: (ball((x, y - .026, z), (.04, .026, .042), b, WHITE, u=12, v=8), *[ball((x + .026 * math.cos(k * 1.3), y - .036, z + .03 * math.sin(k * 1.3)), (.02, .016, .024), b, "#F2F7FB", u=8, v=6, rot=(k, k * .7, 0)) for k in range(5)]))
model("rollator")                                                    # le déambulateur à roues : le cadre, l'assise, les poignées, le panier. L'avant est vers -Y
for s in (1, -1):
    x = s * .23; tube(courbe([(x, .1, .06), (x, .04, .4), (x, .06, .72), (x, .12, .8), (x, .2, .81)], 3), .0165, 0, "#C8553D", u=9); tube([(x, -.24, .06), (x, -.03, .5)], .0165, 0, "#C8553D", u=9); tube([(x, .13, .807), (x, .24, .812)], .025, 0, "#20303F", u=12); tube(courbe([(x, .23, .78), (x, .14, .745), (x, .08, .74)], 3), .0075, 0, "#8A97A5", u=6)
    for y in (-.24, .1): cyl((x, y, .062), .062, .034, 0, "#232D39", axis="x", u=20, bevel=.01); cyl((x, y, .062), .034, .04, 0, "#DCE4EB", NOINK, axis="x", u=14, bevel=.003)
for y, z in ((.05, .3), (-.13, .29)): tube([(-.23, y, z), (.23, y, z)], .011, 0, MET2, u=8)
box((0, -.02, .5), (.44, .19, .035), 0, "#20303F", bevel=.014, seg=3); box((0, -.07, .38), (.34, .17, .14), 0, "#5B6B7D", bevel=.02); tube(courbe([(-.23, -.0, .6), (0, -.12, .64), (.23, -.0, .6)], 4), .013, 0, "#20303F", u=8); RIG["rollator"] = [[0, 0, 0]]

model("scrubcap"); scalp(*_CO[:4], "#2B8F8A", _CO[4], _CO[5], creux=0); bord(*_CO, "#57B8AE", .012, .018)
for s in (1, -1): tube([(s * .012, .235, HC + .0), (s * .04, .262, HC - .05)], [(.012, .006), (.016, .005)], B["head"], "#57B8AE", u=7)
model("apron")                                                       # la casaque verte du bloc : la ceinture nouée, les poignets
_cas = lambda p: (B["hips"], B["chest"], ss(.5, .66, p.z)) if p.z > .47 else (B["hips"], B["thighL"] if p.x > 0 else B["thighR"], .6 * ss(.47, .3, p.z) * min(1, abs(p.x) / .1))
loft([(.905, .09, .082), (.865, .139, .112), (.81, .171, .132), (.7, .18, .152), (.56, .186, .158), (.46, .196, .168), (.36, .212, .182), (.29, .218, .188)], _cas, "#3FA79B", u=26, thick=-.012); sleeve("#3FA79B", True, .06, .003)
ring((0, -.002, .9), .086, .01, B["chest"], "#2B8F8A", NOINK, u=24, v=6, s=(1.02, .94, 1)); loft([(.565, .1895, .1612), (.595, .1875, .1595)], spine, "#2B8F8A", NOINK, u=26)
for x1, z1 in ((.1, .47), (.135, .49)): tube([(.085, -.148, .575), ((.085 + x1) / 2, -.158, .53), (x1, -.152, z1)], (.009, .004), B["hips"], "#2B8F8A", NOINK, u=6)
ball((.085, -.15, .578), (.014, .01, .014), B["hips"], "#2B8F8A", NOINK, u=9, v=6)
for n, s in SIDES: ring((s * SX, 0, SHO - .285), .0565, .006, B["fore" + n], "#DDF3EF", NOINK, u=18, v=5, s=(1, 1, 2.4))
model("gloves")
for n, s in SIDES: ball((s * SX, 0, SHO - HAND), (.05, .054, .06), B["fore" + n], "#BFE3F2", u=14, v=10); ball((s * (SX - .034), -.032, SHO - HAND + .018), (.021, .023, .031), B["fore" + n], "#BFE3F2", u=10, v=7); ring((s * SX, 0, SHO - HAND + .042), .044, .006, B["fore" + n], "#9CCFE4", NOINK, u=16, v=5)
# ---------------------------------------------------------------- ce qui manquait aux soins et à la salle d'attente
GR_, BOIS_, ROUGE_ = "#C9D3DC", "#E9C99A", "#E5484D"
# 1. La couverture de survie, sur les épaules : 0,46 m de large, jusqu'aux hanches ; dorée, l'envers argent. Se lit à toute échelle.
model("survie"); loft([(.905, .098, .09), (.862, .152, .126), (.8, .2, .152), (.68, .212, .172), (.54, .222, .186), (.42, .236, .2), (.36, .23, .194)], spine, "#F2B632", GLOSS, u=30, a0=math.radians(24), a1=math.radians(336), thick=-.012)
for z, r in ((.78, .204), (.64, .217), (.5, .228)): loft([(z - .006, r, r * .8), (z + .006, r, r * .8)], spine, "#FFE08A", NOINK, u=30, a0=math.radians(30), a1=math.radians(330))
# 2. Le bébé en écharpe contre soi : la tête 0,13 m, le tissu 0,2 x 0,24 m, les bretelles. Case « objet » pour le tissu.
model("porteBebe"); ball((0, -.165, .7), (.112, .095, .125), B["chest"], "prop", u=20, v=13); ball((0, -.205, .845), .066, B["chest"], "skin", u=18, v=12); ball((0, -.196, .868), (.069, .066, .055), B["chest"], "accent", u=18, v=10); ball((0, -.235, .92), .014, B["chest"], WHITE, NOINK, u=8, v=6)
for s in (1, -1): tube(courbe([(s * .07, -.17, .79), (s * .1, -.1, .875), (s * .1, .02, .9), (s * .05, .13, .8)], 3), (.02, .009), B["chest"], "prop", u=9); ball((s * .12, -.14, .6), (.03, .05, .03), B["chest"], "skin", u=10, v=7)
# 3. L'insufflateur : le masque 0,08, le ballon 0,1 x 0,17, le réservoir. Main droite ; la gauche tient le masque (pose « insuffle »).
held("bavu", lambda x, y, z, b: (ball((x, y - .03, z), (.055, .085, .055), b, "#5DB9A0", GLOSS, u=18, v=11), cyl((x, y - .125, z), .02, .04, b, GR_, axis="y", u=12, bevel=.003), cyl((x, y - .165, z), .05, .045, b, "#BFEFE0", GLOSS, axis="y", u=18, r2=.03, bevel=.006), ball((x, y + .085, z), (.035, .05, .035), b, "#DDF3EF", u=14, v=9)), turn=True)
# 4. Les palettes du défibrillateur : une par main, 0,1 x 0,07 m, la poignée, le fil qui part.
model("palettes")
for n, s in SIDES: x = s * SX; box((x, -.03, HZ - .075), (.1, .075, .024), B["fore" + n], "#2B3A4E", bevel=.01); box((x, -.03, HZ - .089), (.086, .06, .006), B["fore" + n], GR_, GLOSS, .002); cyl((x, -.03, HZ - .035), .017, .06, B["fore" + n], ROUGE_, u=12); tube(courbe([(x, .0, HZ - .06), (x + s * .05, .05, HZ + .02), (x + s * .03, .06, HZ + .14)], 3), .006, B["fore" + n], "#2B3A4E", NOINK, u=6)
# 5. Le rouleau de bande et son pan qui pend : r 0,034, large 0,075, le pan 0,13 m.
held("bandeRoll", lambda x, y, z, b: (cyl((x, y - .045, z), .034, .075, b, "#FBFAF6", axis="x", u=18, bevel=.006), cyl((x, y - .045, z), .012, .079, b, "#D9CFB8", NOINK, axis="x", u=10, bevel=0), box((x, y - .078, z - .062), (.07, .005, .13), b, "#FBFAF6", bevel=.001)))
# 6. La bassine à plâtre, sur son trépied : 0,36 m, l'eau blanchie ; os 0, on la pose à droite du soignant, le bord à 0,62 m.
model("bassine"); loft([(.5, .1, .1), (.52, .13, .13), (.6, .165, .165), (.62, .172, .172)], 0, "#5BB7E5", u=26, thick=-.01); cyl((0, 0, .505), .11, .012, 0, "#5BB7E5", u=22, bevel=.002); cyl((0, 0, .592), .155, .006, 0, "#F2F5F2", NOINK, u=24, bevel=0); ring((0, 0, .622), .172, .011, 0, "#8FD0F0", u=28, v=7)
for k in range(3): a = k * 2 * pi / 3 + .5; tube([(math.cos(a) * .09, math.sin(a) * .09, .5), (math.cos(a) * .19, math.sin(a) * .19, .01)], .013, 0, MET2, u=8)
RIG["bassine"] = [[0, 0, 0]]
# 7. Le porte-aiguille et son fil : la pince 0,13 m, le fil bleu 0,2 m vers le patient (gros : 5 mm, sinon on ne le voit pas).
held("aiguille", lambda x, y, z, b: (tube([(x, y - .02, z), (x, y - .13, z - .01)], [.011, .006], b, GR_, u=8), *[ring((x + s * .017, y + .008, z), .017, .005, b, GR_, NOINK, u=12, v=5) for s in (1, -1)], tube(courbe([(x, y - .13, z - .01), (x + .02, y - .16, z - .06), (x + .01, y - .17, z - .14), (x + .03, y - .15, z - .2)], 3), .005, b, "#2C6FD1", NOINK, u=5)), turn=True)
# 8. La poire du tensiomètre et son cadran : la poire 0,05 x 0,08, le cadran 0,07.
held("poire", lambda x, y, z, b: (ball((x, y - .03, z - .02), (.028, .028, .046), b, "#2B3A4E", u=14, v=9), cyl((x, y - .055, z + .055), .038, .02, b, WHITE, axis="y", u=18, bevel=.004), box((x + .008, y - .0665, z + .062), (.004, .003, .03), b, ROUGE_, NOINK, 0, rot=(0, .6, 0)), tube(courbe([(x, y - .03, z + .02), (x - .05, y - .05, z + .06), (x - .1, y - .1, z + .03)], 3), .006, b, "#2B3A4E", NOINK, u=6)))
# 9. L'abaisse-langue, main gauche : 0,16 x 0,024 m ; plus large que nature.
held("spatule", lambda x, y, z, b: (box((x, y - .09, z), (.024, .16, .008), b, BOIS_, bevel=.003), ball((x, y - .17, z), (.012, .01, .004), b, BOIS_, u=10, v=6)), "L", turn=True)
# 10. Le marteau à réflexes : le manche 0,18 m, la tête triangulaire rouge 0,07.
held("marteau", lambda x, y, z, b: (tube([(x, y + .01, z), (x, y - .15, z)], .008, b, GR_, u=8), cyl((x, y - .155, z), .034, .026, b, ROUGE_, axis="x", u=3, bevel=.006)), turn=True)
# 11. Le drap de transfert, sous le patient : 0,62 x 1,5 m, quatre poignées. Os 0 ; il suit l'étape « glisse ».
model("drapT"); box((0, 0, .012), (.62, 1.5, .018), 0, "#FF9F5A", bevel=.006)
for s in (1, -1):
    for y in (-.45, .05, .5): tube(courbe([(s * .3, y - .07, .014), (s * .37, y - .04, .03), (s * .37, y + .04, .03), (s * .3, y + .07, .014)], 3), .011, 0, "#2B3A4E", u=7)
RIG["drapT"] = [[0, 0, 0]]
# 12. Le tricot : deux aiguilles 0,2 m, un pan rayé qui pend, la pelote sur les genoux (os du bassin).
held("tricot", lambda x, y, z, b: (*[tube([(x + s * .02, y - .02, z), (x + .08 - s * .05, y - .14, z + .06)], .006, b, "#B9783C", u=6) for s in (1, -1)], box((x + .05, y - .08, z - .055), (.12, .012, .12), b, "accent", bevel=.004), *[box((x + .05, y - .0875, z - .03 - .035 * k), (.12, .003, .012), b, WHITE, NOINK, 0) for k in range(2)]), turn=False)
ball((.02, -.19, .6), .05, B["hips"], "accent", u=16, v=11)
# 13. La robe et la jupe assises : le tronc de cône de la robe debout se retourne quand les cuisses montent. Ici, un fourreau autour des deux cuisses, qui retombe aux genoux.
_assise = lambda p: (B["thighL"], B["shinL"], ss(KNEE + .05, KNEE - .03, p.z)) if p.x > 0 else (B["thighR"], B["shinR"], ss(KNEE + .05, KNEE - .03, p.z))
for nom, col in (("dressSit", "top"), ("skirtSit", "bottom")):
    model(nom); loft([(.575, .178, .15), (.52, .186, .156), (.46, .186, .15), (.42, .17, .12)], B["hips"], col, u=26)
    loft([(.5, .172, .108), (.46, .182, .114), (.4, .186, .114), (.34, .188, .112), (.3, .19, .111), (.27, .191, .112), (.24, .194, .115), (.2, .199, .121), (.168, .203, .126), (.158, .196, .119)], _assise, col, u=30)
    if nom == "dressSit": loft([(.186, .2045, .1275), (.198, .2025, .1255)], _assise, "accent", NOINK, u=30)
# 14. Une jambe à lame : la cuisse vêtue, l'emboîture, la lame de carbone, le patin. Remplace « legs » (la jambe gauche reste).
model("legsLame"); pelvis("bottom")
tube([(HX, 0, HIP - .01), (HX, 0, KNEE), (HX, 0, .09)], [.082, .072, .06], bend(B["thighL"], B["shinL"], KNEE, .05), "bottom", u=14); tube([(-HX, 0, HIP - .01), (-HX, 0, .36), (-HX, 0, .3)], [.082, .08, .084], B["thighR"], "bottom", u=14)
ball((-HX, -.0, .285), (.06, .06, .05), B["shinR"], "#2B3A4E", u=16, v=10); tube(courbe([(-HX, .0, .26), (-HX, .02, .2), (-HX, .055, .13), (-HX, .03, .06)], 3), (.034, .012), B["shinR"], "accent", u=10); box((-HX, -.03, .022), (.075, .19, .034), B["footR"], "#2B3A4E", bevel=.014)
_n = len(CUR); shoes(); CUR[:] = CUR[:_n] + [q for q in CUR[_n:] if q[1] != B["footR"]]
# 15. La canne blanche : 1,05 m, l'embout rouge ; main droite, elle balaie devant (pose « canneBlanche »).
held("canneB", lambda x, y, z, b: (tube([(x, y - .02, z + .03), (x, y + .5, z - .6)], .0115, b, WHITE, u=8), tube([(x, y + .5, z - .6), (x, y + .585, z - .7)], .0135, b, ROUGE_, u=8), tube([(x, y - .035, z + .045), (x, y + .035, z - .035)], .018, b, "#2B3A4E", u=9)))
# ---------------------------------------------------------------- les visages, les silhouettes, les métiers
model("mouthZ")                                                      # les dents serrées : un zigzag, aux pics de la douleur
tube([face(a, e, 1.002) for a, e in ((-12, -17), (-8, -14.6), (-4, -18.2), (0, -15), (4, -18.2), (8, -14.6), (12, -17))], .0085, B["mouth"], "#7A2E33", NOINK, u=6)
model("caneG"); tube(courbe([(SX, -.06, HZ - .012), (SX, -.03, HZ + .003), (SX, .02, HZ + .002), (SX, .045, HZ - .03), (SX + .003, .035, HZ - .12), (SX + .01, .0, HZ - .5)], 3), .0135, fore("L"), "#9C6B3A", u=9); cyl((SX + .0105, -.002, HZ - .51), .018, .035, fore("L"), "#2B3A4E", u=10)
held("pavillon", lambda x, y, z, b: (cyl((x, y - .055, z), .032, .018, b, "#C9D3DC", GLOSS, axis="y", u=18, bevel=.004), cyl((x, y - .066, z), .024, .005, b, "#7E8FA0", NOINK, axis="y", u=16, bevel=0), tube(courbe([(x, y - .045, z + .01), (x + .02, y - .03, z + .07), (x + .05, y + .03, z + .11), (x + .03, y + .1, z + .1)], 3), .009, b, "#1D3A5C", NOINK, u=6)))
model("aides")                                                       # deux appareils auditifs, de couleur vive : la coque derrière l'oreille, le fil
for _, s in SIDES: tube(courbe([(s * .262, .035, HC - .04), (s * .272, .05, HC + .01), (s * .262, .03, HC + .045), (s * .258, -.005, HC + .035)], 3), [.013, .017, .017, .012, .009, .007], B["head"], "#E64C9B", u=9); ball((s * .266, -.012, HC - .012), .013, B["head"], "#E64C9B", NOINK, u=9, v=7)
model("kippa"); ball((0, .055, HC + .182), (.135, .135, .085), B["head"], "accent", u=24, v=12, rot=(math.radians(-14), 0, 0)); ring((0, .06, HC + .189), .131, .009, B["head"], WHITE, NOINK, u=26, v=6, rot=(math.radians(-14), 0, 0))
model("turban")                                                      # cinq tours d'étoffe, croisés sur le front
scalp(1.09, .03, .012, .07, "accent", .4, .3, creux=0)
for k in range(5): ring((0, .012 + .012 * k, HC + .115 + .038 * k), .238 - .026 * k - .004 * k * k, .038, B["head"], "accent", u=28, v=8, s=(1, .98, 1), rot=(math.radians(-12 - 3 * k), math.radians(9 if k % 2 else -9), 0))
model("bob"); scalp(1.09, .03, .012, .085, "accent", .3, .25, creux=0); _bo = (1.1, .03, .012, .085, .3, .25)
def _aile():
    L, r = lisiere(*_bo); nappe([[tuple(c + d for c, d in zip(sur(q, e, r, .03, .012, k), (0, 0, -h))) for q, e in L] for k, h in ((.99, -.004), (1.1, .018), (1.23, .05), (1.225, .062), (1.08, .032), (.97, .012))], B["head"], "accent", bouts=False)
_aile(); bord(*_bo, WHITE, .006, .012, .05, NOINK)
model("hairPuff"); scalp(1.045, .02, creux=0)                          # les cheveux crépus remontés en deux temps, un bandeau
for i in range(16):
    a = i * 2.399963; z = 1 - (i + .5) / 16 * 1.5; q = math.sqrt(max(0, 1 - z * z)); ball((math.cos(a) * q * .095, .05 + math.sin(a) * q * .09, HC + .29 + z * .075), .06, B["head"], "hair", u=10, v=7)
bord(1.06, .02, .03, .07, .5, .3, "accent", .012, .026)
model("toque"); scalp(1.09, .03, .012, .13, WHITE, .2, .1, creux=0); bord(1.06, .02, .012, .1, .2, .1, WHITE, .016, .05, .1); cyl((0, .02, HC + .235), .205, .1, B["head"], WHITE, u=28, r2=.2, bevel=.01)
for i in range(9): a = 2 * pi * i / 9; ball((math.sin(a) * .15, .02 - math.cos(a) * .15, HC + .335), (.095, .095, .08), B["head"], WHITE, u=14, v=9)
ball((0, .02, HC + .37), (.15, .15, .075), B["head"], WHITE, u=18, v=10)
model("casqueC"); _cc = (1.15, .035, .012, .08, .3, .2); scalp(*_cc[:4], "#FFC93C", _cc[4], _cc[5], creux=0); bord(*_cc, "#F0B429", .014, .014); visiere(*_cc, "#FFC93C", 52, .08, .012, .014)      # le casque de chantier
for x in (-.05, 0, .05): tube([(x, -.02 - .24 * math.sin(math.radians(q)), HC + .038 + .262 * math.cos(math.radians(q)) - .1 * abs(x)) for q in range(-50, 51, 10)], (.01, .008), B["head"], "#F0B429", NOINK, u=7)
model("tablier")                                                     # le tablier du cuisinier, de l'artisan
loft([(.315, .222, .192), (.42, .206, .178), (.52, .182, .156), (.56, .18, .152)], _jupe, WHITE, u=18, a0=math.radians(-78), a1=math.radians(78), thick=-.008); loft([(.55, .18, .152), (.66, .177, .15), (.78, .172, .142)], spine, WHITE, u=14, a0=math.radians(-42), a1=math.radians(42), thick=-.008)
loft([(.535, .186, .158), (.56, .186, .158)], spine, "#DCE4EB", NOINK, u=26); tube(courbe([(.1, -.125, .78), (.088, -.07, .885), (0, .085, .915), (-.088, -.07, .885), (-.1, -.125, .78)], 4), .008, B["chest"], "#DCE4EB", NOINK, u=6)
model("dossard"); piece(0, .7, .2, .17, B["chest"], WHITE, .008, n=10)      # le dossard du coureur : 42
for P in ([(-.012, .745), (-.055, .69), (-.012, .69)], [(-.025, .72), (-.025, .665)], [(.018, .735), (.035, .748), (.052, .735), (.048, .715), (.018, .667), (.055, .667)]): tube([(lambda q: (q[0], q[1] - .012, q[2]))(sur_corps(x, z, .004)) for x, z in P], .0075, B["chest"], "#E5484D", NOINK, u=6)
model("sacCube"); box((0, .27, .68), (.36, .25, .36), B["chest"], "accent", bevel=.03, seg=3); box((0, .4, .7), (.25, .012, .15), B["chest"], WHITE, NOINK, .004); box((0, .27, .815), (.366, .256, .014), B["chest"], WHITE, NOINK, .002)      # le sac cubique du livreur
for s in (1, -1): tube(courbe([(s * .1, .14, .85), (s * .1, .06, .9), (s * .103, -.05, .878), (s * .1, -.13, .79), (s * .118, -.118, .68), (s * .152, -.05, .6), (s * .14, .12, .57)], 3), (.015, .009), B["chest"], "#2B3A4E", u=8)
model("handsP")                                                      # la main droite est une prothèse : la coque sombre, la bague, trois doigts
ball((SX, 0, SHO - HAND), (.053, .057, .062), B["foreL"], "skin", u=12, v=8); ball((SX - .034, -.032, SHO - HAND + .018), (.018, .02, .028), B["foreL"], "skin", u=8, v=6)
tube([(-SX, 0, SHO - .2), (-SX, 0, SHO - .26), (-SX, 0, SHO - .295)], [.062, .058, .045], B["foreR"], "#2B3A4E", u=14); ring((-SX, 0, SHO - .285), .047, .008, B["foreR"], "#5BB7E5", GLOSS, u=16, v=6); ball((-SX, 0, SHO - .325), (.043, .046, .04), B["foreR"], "#46525E", u=12, v=8)
for x, y in ((-.02, -.012), (.018, -.012), (0, .02)): tube(courbe([(-SX + x, y, SHO - .345), (-SX + x * 1.2, y - .016, SHO - .375), (-SX + x, y - .04, SHO - .392)], 3), .012, B["foreR"], "#5B6B7D", u=8)
def tache(L, c):
    """Une plage de couleur à même la peau du visage : des pastilles qui se fondent."""
    for a, e, r in L: ball(face(a, e, .985), (r, .012, r * 1.05), B["head"], c, NOINK, u=16, v=8, rot=(math.radians(-e), 0, math.radians(a)))
model("vitiligo"); tache([(33, 24, .042), (24, 27, .03), (-31, -19, .036), (-24, -25, .028), (3, -31, .03)], "#FCE9DA"); [ball((s * SX, -.04, SHO - HAND - .012), (.036, .03, .036), B["fore" + n], "#FCE9DA", NOINK, u=10, v=7) for n, s in SIDES]
model("tacheVin"); tache([(-39, -5, .04), (-44, 6, .034), (-36, -16, .03), (-48, -4, .034), (-41, 17, .024)], "#C4607A")
model("cicatrice"); ligne([face(29, 34, 1.004), face(33, 24, 1.004), face(35, 14, 1.004), face(39, -2, 1.004)], .0055, B["head"], "#F2A79C", 3, 6); [ligne([face(a - 3.4, e, 1.007), face(a + 3.4, e + 2, 1.007)], .0035, B["head"], "#F2A79C", 0, 5) for a, e in ((31, 28), (34, 18), (37, 5))]
model("dentaire"); tube([face(a, -15.4 - 3.4 * math.cos(math.radians(a * 7)), 1.006) for a in range(-10, 11, 4)], (.0085, .005), B["mouth"], WHITE, NOINK, u=6); [ball(face(a, -15.4 - 3.4 * math.cos(math.radians(a * 7)), 1.02), .0055, B["mouth"], "#5BB7E5", NOINK, u=7, v=5) for a in range(-9, 10, 6)]
# ---------------------------------------------------------------- les cheveux sous un chapeau
def plaque(p):
    """Un point d'une chevelure, une coiffe par-dessus : au-dessus du bord il rentre contre le crâne, en dessous il ne bouge pas."""
    z0 = HC + .035 + .3 * max(0, -p.y) - .42 * max(0, p.y); w = ss(z0 - .05, z0, p.z); c = Vector((0, .012, HC + .022)); d = p - c; e = math.sqrt((d.x / HR[0]) ** 2 + (d.y / HR[1]) ** 2 + (d.z / HR[2]) ** 2); lim = 1.02 + .025 * min(1, max(0, e - 1) * 4)
    return c + d * (lim / e if e > lim else 1) if w >= 1 else p.lerp(c + d * (lim / e if e > lim else 1), w)
for nom in [n for n in MODELS if n.startswith("hair") and n not in ("hairBald", "hairBuzz")]:
    model(nom + "C")
    for o, bone, color, flag in MODELS[nom]:
        me = o.data.copy(); os_ = [v.co.copy() for v in me.vertices]
        for v in me.vertices: v.co = plaque(v.co)
        q = o.copy(); q.data = me; scene.collection.objects.link(q)
        # Une boule ou un chouchou entièrement rentré ne se voit plus : on ne l'exporte pas.
        if len(os_) < 400 and all((a - v.co).length > .004 for a, v in zip(os_, me.vertices)): bpy.data.objects.remove(q); continue
        CUR.append((q, bone, color, flag))
# ---------------------------------------------------------------- l'export
def rgb(h): h = h.lstrip("#"); return [int(h[i:i + 2], 16) for i in (0, 2, 4)]
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
vbuf, ibuf, index = bytearray(), [], {}
nv, tous = 0, []
for name, parts in MODELS.items():
    objet = name in RIG and name not in ("duvet", "baby")              # un objet montre aussi ses traits intérieurs
    for i, (o, bone, color, flag) in enumerate(parts):
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.calc_loop_triangles(); tous.append([name, i, me, bone, color, flag, objet, np.zeros(3, np.float32)])
# Deux faces confondues, sur le même os : la plus petite avance d'un rien
for _ in range(5):
    pousse = confondues([((sommets(q[2]) + q[7]) * 10, triangles(q[2]), str(q[4]), (q[0], q[1] if callable(q[3]) else -1 - q[3])) for q in tous], .045, .06, .03)
    for i, n in pousse.items(): tous[i][7] += (n * .1).astype(np.float32)
    print("  faces confondues", len(pousse))
    if not pousse: break
niv = niveaux([(q[2], 1e-3 if MODELS[q[0]][q[1]][0].get("net") else 1 if q[6] else .7) for q in tous], .1)
# Un modèle, à chaque détail : où commencent ses triangles, combien, puis de même ceux de son trait (souvent les premiers des précédents).
for name in MODELS:
    v0, lods = nv, [([], [], []) for _ in range(3)]
    for (nom, _, me, bone, color, flag, objet, dp), (e, L3) in zip(tous, niv):
        if nom != name: continue
        col = [255, 255, 255, SLOTS.index(color)] if color in SLOTS else rgb(color) + [255]; dp = Vector(dp.tolist()); seen = {}
        def triangle(P, N, S_, ou):
            global nv
            tri = []
            for q, n, src in zip(P, N, S_):
                q = Vector(q) * .1 + dp; key = (round(q.x * 1000), round(-q.y * 1000), round(q.z * 1000), round(n[0] * 127), round(-n[1] * 127), round(n[2] * 127))
                if key not in seen:
                    p = me.vertices[src].co; b = bone(p) if callable(bone) else (bone, bone, 0)
                    vbuf.extend(struct.pack("<hhhh bbb B BBBB BBBB", *key[:3], min(32767, round(e * 1000)), *key[3:], flag, b[0], b[1], round(max(0, min(1, b[2])) * 255), int(objet), *col))
                    seen[key] = nv; nv += 1
                tri.append(seen[key])
            if len(set(tri)) == 3: ou.extend((tri[0] - v0, tri[2] - v0, tri[1] - v0))      # y retourné : l'ordre aussi
        for l, L_ in zip(lods, L3):
            for P, N, S_, E in zip(*(q.tolist() for q in L_)):
                triangle(P, N, S_, l[flag in (GLOW, NOINK)])
                if flag not in (GLOW, NOINK): triangle(P, E, S_, l[2])
    assert nv - v0 < 65536, name
    index[name] = [v0, nv - v0]
    for a, b, t in lods: i0 = len(ibuf); index[name] += [i0, len(a) + len(b), i0 if t == a else i0 + len(a) + len(b), len(t)]; ibuf += a + b + ([] if t == a else t)
flip = lambda p: [round(p[0] * 10, 3), round(-p[1] * 10, 3), round(p[2] * 10, 3)]
os.makedirs(OUT, exist_ok=True)
if len(ibuf) % 2: ibuf.append(0)
with open(os.path.join(OUT, "models.bin.gz"), "wb") as f: f.write(paquet(vbuf, nv, ibuf))
json.dump({"verts": nv, "stride": 20, "indices": len(ibuf), "slots": SLOTS, "bones": BONES, "pivots": {k: flip(v) for k, v in PIV.items()}, "rigs": {k: [flip(p) for p in v] for k, v in RIG.items()}, "models": index}, open(os.path.join(OUT, "models.json"), "w"), separators=(",", ":"))
print("MODELES", len(index), "sommets", nv, "triangles", len(ibuf) // 3, "octets", len(vbuf) + 2 * len(ibuf))
for k, v in index.items(): print(f"  {k:14s} {v[3] // 3:6d} {v[7] // 3:6d} {v[11] // 3:6d} tri")
if "--save" in argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(arg("--save", "models.blend")))
