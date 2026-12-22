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
# Un sommet, 20 octets : position int16 × 3 (millimètres) + 2 vides, normale int8 × 3 + matière,
# os A, os B, poids de B, réserve, couleur RVB + case de palette (255 = la couleur du sommet).
import bpy, bmesh, gzip, json, math, os, struct, sys
from mathutils import Vector, Matrix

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
    return put(bm, bone, color, flag, bevel=min(bevel, .46 * min(s)), seg=seg)

def cyl(c, r, h, bone, color, flag=MATTE, axis="z", u=16, r2=None, bevel=.01):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=u, radius1=r, radius2=r if r2 is None else r2, depth=h)
    xf(bm, c, {"z": (0, 0, 0), "x": (0, pi / 2, 0), "y": (pi / 2, 0, 0)}[axis])
    return put(bm, bone, color, flag, bevel=bevel, seg=2)

def tube(pts, rad, bone, color, flag=MATTE, u=12, caps=True):
    """Un tuyau le long de points ; rad : un rayon par point, ou (rx, ry). Les bouts sont arrondis."""
    P = [Vector(p) for p in pts]; n = len(P)
    rad = [r if isinstance(r, tuple) else (r, r) for r in (rad if isinstance(rad, list) else [rad] * n)]
    if caps:
        d0, d1 = (P[0] - P[1]).normalized(), (P[-1] - P[-2]).normalized(); a, b = rad[0], rad[-1]
        cap = [(.35, .94), (.75, .66), (.95, .3)]
        P = [P[0] + d0 * min(a) * k for k, _ in cap[::-1]] + P + [P[-1] + d1 * min(b) * k for k, _ in cap]
        rad = [(a[0] * s, a[1] * s) for _, s in cap[::-1]] + rad + [(b[0] * s, b[1] * s) for _, s in cap]
    bm = bmesh.new(); rings = []; ref = Vector((1, 0, 0))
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
ball((0, 0, HC), HR, B["head"], "skin", u=26, v=17)
tube([(0, 0, .86), (0, 0, .95)], .062, B["head"], "skin", u=10)
for _, s in SIDES:
    ball((s * .232, .012, HC - .012), (.03, .036, .046), B["head"], "skin", u=10, v=7)
    ball(face(s * 23, 6, .97), (.027, .016, .041), B["eyes"], INK, NOINK, u=12, v=8, rot=(0, 0, math.radians(s * 23)))
    ball(face(s * 23 + 3.5, 11.5, 1.035), .0095, B["eyes"], WHITE, NOINK, u=8, v=6)
    ball(face(s * 40, -14, .955), (.036, .014, .022), B["head"], "#F39A93", NOINK, u=10, v=6, rot=(0, 0, math.radians(s * 40)))
    a, b = face(s * 14, 30, 1.0), face(s * 31, 25.5, 1.0); m_ = face(s * 23, 31.5, 1.0)
    tube([a, m_, b], .0085, B["brows"], "hair", NOINK, u=6)
ball(face(0, -4, 1.0), (.024, .024, .02), B["head"], "skin", u=10, v=7)
model("mouth")                                                       # le sourire : un petit arc
tube([face(-13, -13.5, 1.0), face(-7, -18.5, 1.0), face(0, -20, 1.0), face(7, -18.5, 1.0), face(13, -13.5, 1.0)], .0095, B["mouth"], "#7A2E33", NOINK, u=6)
model("mouthO")                                                      # la bouche ouverte : parler, tousser, avoir mal
ball(face(0, -18, .985), (.034, .014, .03), B["mouth"], "#7A2E33", NOINK, u=12, v=8)
ball(face(0, -22, .995), (.019, .01, .011), B["mouth"], "#F08A8A", NOINK, u=10, v=6)

model("hands")
for n, s in SIDES:
    ball((s * SX, 0, SHO - HAND), (.046, .05, .056), B["fore" + n], "skin", u=12, v=8)
    ball((s * (SX - .034), -.032, SHO - HAND + .018), (.018, .02, .028), B["fore" + n], "skin", u=8, v=6)

def leg(color, r=(.082, .072, .066, .06), z0=HIP + .01, z1=ANK - .005):
    for n, s in SIDES:
        x = s * HX; zs = [z0 + (z1 - z0) * k / 8 for k in range(9)]
        tube([(x, 0, z) for z in zs], [r[0] + (r[3] - r[0]) * k / 8 for k in range(9)], bend(B["thigh" + n], B["shin" + n], KNEE, .055), color, u=12)
def pelvis(color): ball((0, .004, HIP), (.158, .13, .105), B["hips"], color, u=18, v=11)
def shoes(color="shoes", sole=WHITE):
    for n, s in SIDES:
        x = s * HX
        ball((x, -.035, .052), (.06, .104, .052), B["foot" + n], color, u=14, v=9)
        box((x, -.035, .014), (.112, .2, .028), B["foot" + n], sole, bevel=.013)

model("legs"); leg("bottom"); pelvis("bottom"); shoes()
model("legsBare"); pelvis("bottom"); shoes()                         # un short : les mollets nus
for n, s in SIDES:
    x = s * HX
    tube([(x, 0, .44), (x, 0, .3)], [.085, .083], bend(B["thigh" + n], B["shin" + n], KNEE, .05), "bottom", u=12)
    tube([(x, 0, .34), (x, 0, .22), (x, 0, .08)], [.054, .054, .046], bend(B["thigh" + n], B["shin" + n], KNEE, .05), "skin", u=10)
model("skirt")
loft([(.6, .15, .125), (.52, .17, .145), (.42, .2, .172), (.33, .222, .19), (.315, .215, .184)], lambda p: (B["hips"], B["thighL"] if p.x > 0 else B["thighR"], .55 * ss(.5, .33, p.z) * min(1, abs(p.x) / .1)), "bottom", u=20)
for n, s in SIDES: tube([(s * HX, 0, .4), (s * HX, 0, .22), (s * HX, 0, .08)], [.05, .052, .045], bend(B["thigh" + n], B["shin" + n], KNEE, .05), "skin", u=10)
shoes()

TORSO = [(.462, .152, .124), (.49, .167, .138), (.56, .17, .142), (.65, .166, .138), (.74, .165, .13), (.81, .158, .118), (.862, .128, .1), (.9, .072, .066)]
model("torso"); loft(TORSO, spine, "top", u=20)
def sleeve(color, long, r=.057, grow=0.0):
    for n, s in SIDES:
        x = s * SX; w = bend(B["arm" + n], B["fore" + n], SHO - ELB, .045)
        if long: tube([(x * .93, 0, SHO + .004)] + [(x, 0, SHO - .04 - k * .04) for k in range(7)], [r + .003 + grow, r + .002 + grow, r + grow, r - .002 + grow, r - .003 + grow, r - .005 + grow, r - .005 + grow, r - .004 + grow], w, color, u=12)
        else: tube([(x * .93, 0, SHO + .004), (x, 0, SHO - .05), (x, 0, SHO - .115)], [r + .004, r + .004, r + .006], w, color, u=12)
model("sleevesL"); sleeve("top", True)
model("sleevesS"); sleeve("top", False)
for n, s in SIDES: tube([(s * SX, 0, SHO - .1), (s * SX, 0, SHO - ELB), (s * SX, 0, SHO - .3)], [.045, .043, .038], bend(B["arm" + n], B["fore" + n], SHO - ELB, .045), "skin", u=10)

# ---------------------------------------------------------------- les cheveux et ce qu'on porte sur la tête
def scalp(k=1.055, dz=.022, dy=.03, cut=.02, color="hair", front=.55):
    """Une calotte : la moitié haute et l'arrière du crâne ; le front reste dégagé."""
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=26, v_segments=17, radius=1)
    xf(bm, (0, dy, HC + dz), (0, 0, 0), (HR[0] * k, HR[1] * k, HR[2] * k))
    for v in bm.verts:                                               # tout ce qui est devant et bas rentre dans la tête
        lim = HC + cut + front * max(0, -(v.co.y)) - .3 * max(0, v.co.y)
        if v.co.z < lim: v.co = Vector((v.co.x * .82, v.co.y * .82 + .012, max(v.co.z, lim - .05)))
    return put(bm, B["head"], color)
model("hairShort"); scalp()
for x, y, z, r in ((-.09, -.165, .15, .06), (.0, -.185, .155, .062), (.09, -.165, .15, .06), (-.15, -.1, .13, .06), (.15, -.1, .13, .06)): ball((x, y, HC + z), (r, r * .75, r * .62), B["head"], "hair", u=10, v=7)
model("hairQuiff"); scalp(1.05, .03)
for x, z, r in ((-.08, .17, .07), (.0, .2, .085), (.085, .18, .07)): ball((x, -.13, HC + z), (r, .085, r * .8), B["head"], "hair", u=12, v=8)
model("hairSide"); scalp(1.055, .025)
ball((.05, -.15, HC + .145), (.15, .07, .055), B["head"], "hair", u=14, v=8, rot=(0, math.radians(14), 0))
model("hairBob"); scalp(1.075, .015)
for _, s in SIDES: tube([(s * .2, -.03, HC + .1), (s * .232, .0, HC), (s * .215, .01, HC - .13)], [.05, .062, .05], B["head"], "hair", u=10)
tube([(-.16, .17, HC - .02), (0, .2, HC - .04), (.16, .17, HC - .02)], [(.075, .13)] * 3, B["head"], "hair", u=12)
ball((0, -.17, HC + .15), (.14, .055, .05), B["head"], "hair", u=14, v=8)
model("hairLong"); scalp(1.075, .015)
for _, s in SIDES: tube([(s * .19, -.05, HC + .1), (s * .232, .01, HC), (s * .2, .06, HC - .2), (s * .15, .08, HC - .33)], [.05, .06, .062, .035], lambda p: (B["head"], B["chest"], .5 * ss(HC - .05, HC - .3, p.z)), "hair", u=10)
tube([(0, .17, HC + .02), (0, .2, HC - .14), (0, .165, HC - .34)], [(.17, .075), (.18, .07), (.12, .045)], lambda p: (B["head"], B["chest"], .5 * ss(HC - .05, HC - .3, p.z)), "hair", u=14)
ball((-.06, -.165, HC + .15), (.12, .06, .05), B["head"], "hair", u=12, v=8, rot=(0, math.radians(-12), 0))
model("hairBun"); scalp(1.05, .022); ball((0, .13, HC + .21), (.085, .085, .078), B["head"], "hair", u=14, v=9); ring((0, .11, HC + .165), .05, .014, B["head"], "accent", u=14, v=6)
ball((0, -.165, HC + .155), (.13, .05, .045), B["head"], "hair", u=12, v=8)
model("hairPony"); scalp(1.055, .02)
tube([(0, .19, HC + .12), (0, .3, HC + .1), (0, .335, HC - .02), (0, .3, HC - .15)], [.04, .062, .06, .025], B["head"], "hair", u=10); ring((0, .215, HC + .125), .038, .014, B["head"], "accent", axis="y", u=12, v=6)
ball((.05, -.165, HC + .15), (.13, .055, .045), B["head"], "hair", u=12, v=8, rot=(0, math.radians(10), 0))
model("hairPigtails"); scalp(1.055, .02)
for _, s in SIDES: ball((s * .25, .04, HC + .1), .07, B["head"], "hair", u=12, v=8); ring((s * .215, .035, HC + .1), .03, .014, B["head"], "accent", axis="x", u=12, v=6)
ball((0, -.17, HC + .15), (.14, .05, .045), B["head"], "hair", u=12, v=8)
model("hairAfro")
for i in range(26):
    a = i * 2.399963; z = 1 - (i + .5) / 26 * 1.25; q = math.sqrt(max(0, 1 - z * z)); x, y = math.cos(a) * q, math.sin(a) * q
    if y < -.35 and z < .5: continue
    ball((x * .225, y * .215 + .03, HC + .035 + z * .22), .082, B["head"], "hair", u=9, v=6)
scalp(1.04, .02)
model("hairBald")                                                    # une couronne lisse, d'une tempe à l'autre
tube([(math.sin(math.radians(q)) * .212, -math.cos(math.radians(q)) * .205, HC + .012 + .012 * math.cos(math.radians(q))) for q in range(80, 281, 20)], [(.026, .03)] + [(.036, .066)] * 9 + [(.026, .03)], B["head"], "hair", u=12)
model("hairBuzz"); scalp(1.025, .012, .022, .06)
model("veil")                                                        # le voile : il couvre les cheveux et les oreilles, l'ovale du visage reste dégagé
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=28, radius=1); xf(bm, (0, .018, HC + .012), (0, 0, 0), (.262, .252, .25))
for v in bm.verts:
    az, el = math.degrees(math.atan2(v.co.x, -v.co.y)), math.degrees(math.asin(max(-1, min(1, (v.co.z - HC) / v.co.length if v.co.length else 0))))
    el = math.degrees(math.atan2(v.co.z - HC, math.hypot(v.co.x, v.co.y)))
    if (az / 47) ** 2 + ((el + 5) / 41) ** 2 < 1: v.co = Vector((v.co.x * .78, v.co.y * .78, HC + (v.co.z - HC) * .78))
put(bm, B["head"], "accent")
tube([face(47 * math.sin(2 * pi * k / 24), -5 + 41 * math.cos(2 * pi * k / 24), 1.09) for k in range(25)], .02, B["head"], "accent", u=8, caps=False)
loft([(HC - .33, .17, .14, .0), (HC - .3, .178, .15, .0), (HC - .24, .16, .145, .0), (HC - .17, .15, .15, .004), (HC - .1, .17, .16, .01)], lambda p: (B["head"], B["chest"], ss(HC - .14, HC - .28, p.z)), "accent", u=22)
model("calot"); scalp(1.075, .045, .012, .09, "accent"); ring((0, .008, HC + .105), .222, .02, B["head"], "accent", u=28, v=6, rot=(math.radians(-12), 0, 0))
model("cap"); scalp(1.07, .04, .0, .12, "accent"); ball((0, -.235, HC + .15), (.125, .085, .014), B["head"], "accent", u=16, v=7, rot=(math.radians(-4), 0, 0)); ring((0, .006, HC + .125), .219, .012, B["head"], "#FFFFFF", NOINK, u=28, v=6, rot=(math.radians(-10), 0, 0))
model("helmet")                                                      # le casque chromé des pompiers
scalp(1.17, .05, .01, .09, "#D7DEE5"); ball((0, .02, HC + .27), (.028, .2, .04), B["head"], "#AEB9C4", GLOSS, u=10, v=8); ball((0, -.2, HC + .185), (.15, .06, .05), B["head"], "#F0B429", GLOSS, u=16, v=8)
model("beard"); tube([face(-62, -6, 1.0), face(-40, -34, 1.02), face(0, -46, 1.05), face(40, -34, 1.02), face(62, -6, 1.0)], [.03, .045, .055, .045, .03], B["head"], "hair", u=9)
model("moustache")
for _, s in SIDES: tube([face(0, -10, 1.03), face(s * 9, -10.5, 1.04), face(s * 17, -15, 1.0)], [.018, .017, .006], B["head"], "hair", NOINK, u=7)
model("glasses")
for _, s in SIDES:
    ring(face(s * 23, 6, 1.06), .046, .007, B["head"], "#20303F", NOINK, axis="y", u=16, v=5, rot=(pi / 2, 0, math.radians(s * 23)))
    tube([face(s * 37, 7, 1.05), face(s * 62, 5, 1.04), face(s * 84, 2, 1.04)], .006, B["head"], "#20303F", NOINK, u=5)
tube([face(-9, 8, 1.07), face(9, 8, 1.07)], .006, B["head"], "#20303F", NOINK, u=5)

# ---------------------------------------------------------------- les tenues
model("coat")                                                        # la blouse du médecin, ouverte, longue
W_ = [(.9, .085, .078), (.865, .136, .11), (.81, .168, .13), (.7, .178, .15), (.58, .184, .156), (.48, .188, .16), (.38, .2, .172), (.29, .212, .184)]
loft(W_, lambda p: (B["hips"], B["chest"], ss(.5, .66, p.z)) if p.z > .47 else (B["hips"], B["thighL"] if p.x > 0 else B["thighR"], .6 * ss(.47, .3, p.z) * min(1, abs(p.x) / .1)), "accent", u=22, a0=math.radians(17), a1=math.radians(343), thick=-.014)
sleeve("accent", True, .06, .003)
box((.095, -.146, .74), (.055, .012, .035), B["chest"], "#22B8D6", NOINK, .004, rot=(math.radians(-6), 0, math.radians(20)))
for s in (1, -1): box((s * .12, -.143, .53), (.075, .012, .07), B["hips"], "#E6ECF1", NOINK, .004, rot=(0, 0, math.radians(s * 32)))
model("tunic")                                                       # la tunique de soin : col en V, poches, badge
tube([(-.055, -.09, .88), (0, -.138, .79), (.055, -.09, .88)], .012, B["chest"], WHITE, NOINK, u=6)
box((.085, -.139, .74), (.055, .012, .035), B["chest"], WHITE, NOINK, .004, rot=(math.radians(-5), 0, math.radians(18)))
box((.085, -.146, .748), (.04, .008, .01), B["chest"], "accent", NOINK, .002, rot=(math.radians(-5), 0, math.radians(18)))
for s in (1, -1): box((s * .085, -.142, .545), (.075, .012, .06), B["hips"], "accent", NOINK, .004, rot=(0, 0, math.radians(s * 24)))
model("stetho")
tube([(.075, .02, .895), (.09, -.07, .85), (.055, -.135, .75), (.0, -.152, .69), (-.055, -.135, .75), (-.09, -.07, .85), (-.075, .02, .895)], .0105, B["chest"], "#1D3A5C", NOINK, u=7)
tube([(0, -.152, .69), (.012, -.158, .63)], .0105, B["chest"], "#1D3A5C", NOINK, u=7); cyl((.012, -.162, .61), .024, .014, B["chest"], "#C9D3DC", GLOSS, axis="y", u=14, bevel=.004)
model("vest")                                                        # le gilet haute visibilité, bandes argent
for z, rx, ry in ((.6, .176, .148), (.7, .171, .141)): loft([(z - .018, rx, ry), (z + .018, rx - .001, ry - .001)], spine, "accent", NOINK, u=20)
for s in (1, -1): tube([(s * .095, -.135, .6), (s * .1, -.127, .76), (s * .095, -.05, .885), (s * .1, .06, .87), (s * .1, .13, .74), (s * .095, .14, .6)], (.016), B["chest"], "accent", NOINK, u=6)
model("redband"); loft([(.735, .1685, .1345), (.775, .166, .129)], B["chest"], "accent", NOINK, u=20)   # la bande rouge des sapeurs-pompiers
model("belt"); loft([(.505, .172, .143), (.54, .174, .146)], B["hips"], "#151C26", u=20); box((0, -.148, .522), (.05, .014, .034), B["hips"], "#C9D3DC", GLOSS, .004); box((.165, -.03, .5), (.035, .06, .09), B["hips"], "#151C26", bevel=.01)
model("tie"); prism([(-.139, .83), (-.152, .8), (-.156, .64), (-.146, .62), (-.146, .83)], -.02, .02, B["chest"], "accent", NOINK, .004)
model("scarf"); ring((0, -.005, .905), .088, .036, B["chest"], "accent", u=18, v=8); tube([(.05, -.1, .89), (.07, -.15, .78), (.07, -.155, .68)], [.03, .034, .03], B["chest"], "accent", u=8)
model("hood"); ring((0, .015, .9), .1, .032, B["chest"], "top", u=18, v=8); tube([(0, .12, .9), (0, .155, .82), (0, .15, .74)], [(.09, .035), (.1, .045), (.05, .025)], B["chest"], "top", u=12)
for s in (1, -1): tube([(s * .035, -.115, .86), (s * .038, -.146, .76)], .006, B["chest"], WHITE, NOINK, u=5)
model("stripes")
for z, rx, ry in ((.59, .1725, .1445), (.66, .1685, .1405), (.73, .1675, .1335)): loft([(z - .013, rx, ry), (z + .013, rx, ry)], spine, "accent", NOINK, u=20)
model("dress"); loft([(.56, .176, .148), (.46, .195, .168), (.36, .222, .19), (.3, .232, .198), (.285, .225, .19)], lambda p: (B["hips"], B["thighL"] if p.x > 0 else B["thighR"], .55 * ss(.48, .32, p.z) * min(1, abs(p.x) / .1)), "top", u=20)
model("gown")                                                        # la chemise d'hôpital, à pois
loft([(.9, .08, .073), (.862, .136, .108), (.81, .166, .126), (.7, .174, .146), (.56, .18, .152), (.46, .192, .164), (.36, .208, .178), (.31, .212, .18), (.3, .2, .17)], lambda p: (B["hips"], B["chest"], ss(.5, .66, p.z)) if p.z > .47 else (B["hips"], B["thighL"] if p.x > 0 else B["thighR"], .75 * ss(.47, .32, p.z) * min(1, abs(p.x) / .1)), "#CFE8F5", u=20)
for i in range(16):
    a, z = i * 2.4, .4 + (i * .037) % .42; rx, ry = (.186, .158) if z < .5 else (.176, .147) if z < .72 else (.168, .132)
    ball((math.sin(a) * rx, -math.cos(a) * ry, z), (.012, .012, .012), spine if z > .47 else B["hips"], "#4BA3C7", NOINK, u=6, v=4)
sleeve("#CFE8F5", False, .062)

# ---------------------------------------------------------------- les soins et ce qu'on tient
PLASTER = "#F7F4EC"
fore = lambda n: B["fore" + n]
model("castArm")                                                     # un plâtre à l'avant-bras gauche
tube([(SX, 0, SHO - .13), (SX, 0, SHO - .2), (SX, 0, SHO - .3)], [.062, .06, .056], bend(B["armL"], B["foreL"], SHO - ELB, .03), PLASTER, u=14)
for z in (.19, .24, .285): ring((SX, 0, SHO - z), .057, .008, fore("L"), "#E3DED0", NOINK, u=14, v=5)
model("sling")                                                       # l'écharpe, nouée derrière la nuque
tube([(.13, -.07, .67), (.1, -.13, .74), (.0, -.13, .83), (-.09, -.05, .885), (-.05, .07, .9), (.03, .08, .895)], [.03, .026, .02, .018, .016, .014], B["chest"], "#5B9BD5", u=8)
model("castLeg")
tube([(-HX, 0, .31), (-HX, 0, .2), (-HX, 0, .09)], [.083, .078, .076], bend(B["thighR"], B["shinR"], KNEE, .03), PLASTER, u=14)
ball((-HX, -.035, .06), (.072, .105, .062), B["footR"], PLASTER, u=14, v=9)
for z in (.14, .2, .26): ring((-HX, 0, z), .078, .009, B["shinR"], "#E3DED0", NOINK, u=14, v=5)
model("splint"); box((-HX - .072, 0, .18), (.016, .06, .26), B["shinR"], "#F08C3A", bevel=.006); box((-HX + .072, 0, .18), (.016, .06, .26), B["shinR"], "#F08C3A", bevel=.006)
for z in (.12, .24): ring((-HX, 0, z), .076, .012, B["shinR"], "#24415F", NOINK, u=14, v=5)
model("bandHead")                                                    # le bandage : une calotte de gaze, ses tours de bande, une compresse
scalp(1.095, .035, .016, .1, "#FBFAF6")
for k, (z, r, t) in enumerate(((.112, .226, -9), (.152, .214, -15), (.185, .194, -4))): ring((0, .012, HC + z), r, .017, B["head"], "#FBFAF6" if k % 2 else "#EDE9DF", NOINK, u=30, v=6, rot=(math.radians(t), 0, 0))
ball(face(30, 36, 1.12), (.036, .016, .028), B["head"], "#E86A6A", NOINK, u=10, v=6, rot=(math.radians(-20), 0, math.radians(30)))
model("bandHand"); tube([(-SX, 0, SHO - .265), (-SX, 0, SHO - .345)], [.047, .06], fore("R"), "#FBFAF6", u=12)
model("bandKnee"); tube([(HX, 0, KNEE + .06), (HX, 0, KNEE - .06)], [.083, .08], bend(B["thighL"], B["shinL"], KNEE, .05), "#FBFAF6", u=12)
model("collar"); loft([(.895, .115, .11), (.94, .125, .12), (.985, .12, .13)], B["head"], "#F3EBD9", u=18); ring((0, 0, .94), .122, .014, B["head"], "#5B9BD5", NOINK, u=20, v=6)
model("mask"); ball(face(0, -19, .93), (.125, .07, .075), B["head"], "#A9DBEE", u=16, v=9)
for _, s in SIDES: tube([face(s * 34, -12, 1.02), face(s * 62, -4, 1.03), face(s * 82, 2, 1.04)], .006, B["head"], WHITE, NOINK, u=5)
model("oxygen"); ball(face(0, -14, 1.0), (.068, .06, .07), B["head"], "#BFEFE0", GLOSS, u=14, v=9); tube([face(0, -24, 1.22), (.04, -.24, .92), (.1, -.17, .78), (.2, -.05, .62)], .011, lambda p: (B["head"], B["chest"], ss(1.0, .8, p.z)), "#8FD9C4", NOINK, u=6)
for _, s in SIDES: tube([face(s * 16, -8, 1.1), face(s * 60, -4, 1.04), face(s * 88, 2, 1.04)], .006, B["head"], "#8FD9C4", NOINK, u=5)
model("cuff"); tube([(SX, 0, SHO - .05), (SX, 0, SHO - .13)], [.07, .068], B["armL"], "#2A4B78", u=12); tube([(SX + .05, -.03, SHO - .12), (SX + .1, -.12, SHO - .3), (SX + .03, -.2, SHO - .4)], .009, B["armL"], "#1B2533", NOINK, u=5)
model("electrodes")
for x, z in ((-.06, .8), (.07, .78), (.02, .7), (.1, .66), (-.08, .64)): cyl((x, -.147, z), .017, .012, B["chest"], "#E5484D" if x > 0 else "#35A66B", NOINK, axis="y", u=8, bevel=.002)
model("bracelet"); ring((SX, 0, SHO - .285), .043, .009, fore("L"), "#FFFFFF", NOINK, u=14, v=5, s=(1, 1, 1.6))
HZ = SHO - HAND
def crutch(n, s):
    x = s * (SX + .012)
    tube([(x, .05, SHO - .13), (x, .012, HZ), (x + s * .03, -.01, HZ - .52)], .013, fore(n), "#AEBBC7", u=8); ring((x, .045, SHO - .15), .058, .012, fore(n), "#2B3A4E", u=14, v=6)
    tube([(x, .012, HZ), (x, -.075, HZ + .006)], .016, fore(n), "#2B3A4E", u=8); cyl((x + s * .03, -.01, HZ - .53), .021, .04, fore(n), "#2B3A4E", u=10)
model("crutches"); crutch("L", 1); crutch("R", -1)
model("cane"); tube([(-SX, -.04, HZ), (-SX, .035, HZ), (-SX, .045, HZ - .03), (-SX - .01, .0, HZ - .52)], .014, fore("R"), "#9C6B3A", u=8)
def held(name, fn, n="R", turn=False):
    """Un objet tenu. turn : son haut est vers l'avant de la main baissée, donc vers le ciel quand l'avant-bras est à plat."""
    model(name); x = -SX if n == "R" else SX; c = Vector((x, -.035, HZ - .02)); fn(x, c.y, c.z, fore(n))
    if turn:
        for o, *_ in CUR: o.data.transform(Matrix.Translation(c) @ Matrix.Rotation(pi / 2, 4, "X") @ Matrix.Translation(-c))
held("phone", lambda x, y, z, b: (box((x, y - .03, z), (.05, .016, .1), b, "#1B2533", bevel=.006), box((x, y - .039, z), (.042, .004, .085), b, "#8FE3FF", GLOW, .001)))
held("cup", lambda x, y, z, b: (cyl((x, y - .025, z + .01), .026, .07, b, "#FFFFFF", u=14, r2=.033), cyl((x, y - .025, z + .047), .027, .006, b, "#6B4226", NOINK, u=12, bevel=0)), turn=True)
held("clipboard", lambda x, y, z, b: (box((x - .05, y - .05, z), (.17, .016, .22), b, "#C98E4E", bevel=.005), box((x - .05, y - .061, z - .008), (.145, .006, .18), b, WHITE, NOINK, .001), box((x - .05, y - .062, z + .1), (.06, .014, .022), b, "#8A97A5", bevel=.004), *[box((x - .05, y - .0655, z + .05 - k * .03), (.11, .003, .006), b, "#9FB0C0", NOINK, 0) for k in range(4)]), "L")
held("tablet", lambda x, y, z, b: (box((x - .05, y - .05, z), (.17, .018, .23), b, "#20303F", bevel=.008), box((x - .05, y - .0605, z), (.145, .004, .2), b, "#BDEFFF", GLOW, .001), tube([(x - .1, y - .064, z + .02), (x - .07, y - .064, z + .02), (x - .055, y - .064, z + .06), (x - .035, y - .064, z - .02), (x - .02, y - .064, z + .02), (x + .005, y - .064, z + .02)], .004, b, "#0891B2", NOINK, u=5)), "L")
held("paper", lambda x, y, z, b: (box((x, y - .04, z - .01), (.13, .006, .17), b, WHITE, bevel=.001), *[box((x, y - .0445, z + .045 - k * .03), (.095, .003, .006), b, "#9FB0C0", NOINK, 0) for k in range(4)]))
held("bag", lambda x, y, z, b: (box((x, 0, z - .14), (.075, .2, .15), b, "prop", bevel=.03, seg=3), ring((x, 0, z - .04), .06, .01, b, "prop", axis="x", u=16, v=6)))
held("snack", lambda x, y, z, b: (box((x, y - .03, z + .01), (.045, .025, .11), b, "#E5484D", bevel=.008), box((x, y - .03, z + .06), (.036, .02, .04), b, "#8A5A33", bevel=.006)))
held("syringe", lambda x, y, z, b: (cyl((x, y - .06, z), .013, .075, b, "#D9F6FF", GLOSS, axis="y", u=10), cyl((x, y - .125, z), .0035, .06, b, "#8A97A5", NOINK, axis="y", u=6, bevel=0), cyl((x, y - .01, z), .005, .05, b, "#8A97A5", NOINK, axis="y", u=6, bevel=0)), turn=True)
held("spray", lambda x, y, z, b: (tube([(x, y - .02, z - .07), (x, y - .02, z + .03)], [.035, .028], b, "#6CC7E8", u=10), box((x, y - .04, z + .062), (.028, .08, .028), b, "#E5484D", bevel=.006)), "L", turn=True)
held("rag", lambda x, y, z, b: ball((x, y - .01, z - .035), (.075, .085, .022), b, "#FFD66B", u=10, v=6))
held("tubes", lambda x, y, z, b: (box((x, y - .03, z - .01), (.1, .05, .03), b, WHITE, bevel=.006), *[cyl((x - .03 + .03 * k, y - .03, z + .03), .009, .07, b, c, GLOSS, u=8, bevel=.002) for k, c in enumerate(("#C2323A", "#7B4BB3", "#C2323A"))]), "L", turn=True)
held("xray", lambda x, y, z, b: (box((x - .02, y - .05, z + .05), (.2, .01, .25), b, "#14283F", GLOSS, .004), tube([(x - .03, y - .058, z - .05), (x - .025, y - .058, z + .14)], .013, b, "#CFE6F5", NOINK, u=6), tube([(x + .005, y - .058, z - .05), (x + .005, y - .058, z + .12)], .011, b, "#CFE6F5", NOINK, u=6), *[tube([(x - .045 + .02 * k, y - .058, z - .045), (x - .06 + .03 * k, y - .058, z - .06)], .006, b, "#CFE6F5", NOINK, u=5) for k in range(4)]))
held("penlight", lambda x, y, z, b: (cyl((x, y - .06, z), .009, .1, b, "#2B3A4E", axis="y", u=8), ball((x, y - .115, z), .011, b, "#FFF3B0", GLOW, u=8, v=6)), turn=True)
held("teddy", lambda x, y, z, b: (ball((x, y - .05, z - .03), (.05, .045, .06), b, "#B9834E", u=12, v=8), ball((x, y - .055, z + .055), .047, b, "#B9834E", u=12, v=8), *[ball((x + s * .034, y - .05, z + .095), .018, b, "#B9834E", u=8, v=6) for s in (1, -1)], ball((x, y - .098, z + .045), (.022, .014, .017), b, "#EBCFA3", NOINK, u=8, v=6), *[ball((x + s * .017, y - .097, z + .068), .006, b, INK, NOINK, u=6, v=4) for s in (1, -1)], *[ball((x + s * .04, y - .06, z - .08), .022, b, "#B9834E", u=8, v=6) for s in (1, -1)]), "L", turn=True)
held("ice", lambda x, y, z, b: ball((x, y - .03, z), (.06, .035, .055), b, "#9ED8F2", GLOSS, u=12, v=8))
held("mop", lambda x, y, z, b: (tube([(x, y - .02, z + .45), (x, y - .02, z - .42)], .013, b, "#E9B44C", u=8), ball((x, y - .03, z - .47), (.12, .1, .035), b, "#EAF6FB", u=14, v=7)))
held("kit", lambda x, y, z, b: (box((x, 0, z - .13), (.14, .3, .2), b, "prop", bevel=.04, seg=3), box((x - .072, 0, z - .13), (.008, .03, .1), b, WHITE, NOINK, .002), box((x - .072, 0, z - .13), (.008, .1, .03), b, WHITE, NOINK, .002), ring((x, 0, z - .02), .045, .011, b, "#20303F", axis="x", u=14, v=6)))
model("backpack"); tube([(0, .2, .6), (0, .21, .82)], [(.12, .075), (.11, .07)], B["chest"], "prop", u=14); box((0, .285, .64), (.14, .03, .1), B["chest"], "prop", bevel=.014)
model("blanket")                                                     # le drap sur un patient couché : sur les jambes et le ventre
loft([(.12, .15, .1), (.2, .165, .118), (.34, .182, .135), (.5, .198, .158), (.64, .2, .165), (.68, .19, .155)], lambda p: (B["hips"], (B["shinL"] if p.x > 0 else B["shinR"]) if p.z < .24 else (B["thighL"] if p.x > 0 else B["thighR"]), ss(.46, .34, p.z)) if p.z < .5 else (B["hips"], B["chest"], ss(.5, .66, p.z)), "cloth", u=18, a0=math.radians(-100), a1=math.radians(100), thick=-.018)

def couette(j0, j1, nx=26, ny=34):
    """La couette d'un lit : elle épouse le corps, plisse, et retombe sur les côtés. De j0 à j1 rangées (0 : le haut, replié)."""
    bm = bmesh.new(); V = []
    for j in range(j0, j1 + 1):
        v = j / ny; y = .15 - 1.03 * v; row_ = []
        for i in range(nx + 1):
            u = i / nx * 2 - 1; x = .47 * u; b = .47 * (1 - .36 * ss(.1, .5, v)) + .05 * math.exp(-((v - .8) / .08) ** 2); w = .3 - .07 * ss(.1, .6, v)
            z = .575 + b * math.exp(-(x / w) ** 4) * (1 - .9 * ss(.86, 1, v)) + .009 * math.sin(9 * v + 5 * u) * (1 - abs(u)) + .007 * math.sin(21 * v - 11 * u + 1.3)
            d = max(0, abs(u) - .86) / .14; z -= .2 * d * d + (.02 * math.sin(26 * v) * d); x -= math.copysign(.012 * d * d, x); z += .028 * ss(.2, .0, v) * (1 - d) - .05 * ss(.965, 1, v)
            row_.append(bm.verts.new((x, y, z)))
        V.append(row_)
    for a, b in zip(V, V[1:]):
        for i in range(nx): bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(q.normal.z for q in bm.faces) < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    return bm
model("duvet"); put(couette(6, 34), 0, "prop"); put(couette(0, 6), 0, "cloth")
SKEL = {"bones": BONES, "piv": PIV}
RIG = {}
RIG["duvet"] = [[0, 0, 0]]
def rig(name, **piv): RIG[name] = [list(p) for p in piv.values()]

# ---------------------------------------------------------------- ce qui roule. L'avant est vers -Y.
MET, MET2, RUB = "#B8C4CF", "#8FA0B1", "#232D39"
def castor(x, y, bone=0): cyl((x, y, .06), .06, .035, bone, RUB, axis="x", u=14); box((x, y, .13), (.03, .05, .07), bone, MET2, bevel=.008)
def stretcher(name, frame, matt, pad, high=.62):
    """Un brancard : la tête du patient vers +Y (là où l'on pousse), les pieds vers l'avant. Os 0 le cadre, os 1 le dossier."""
    model(name); h = high
    box((0, 0, h - .1), (.6, 1.86, .07), 0, frame, bevel=.03); box((0, -.42, h), (.62, 1.02, .13), 0, matt, bevel=.055, seg=3)
    box((0, .5, h), (.62, .86, .13), 1, matt, bevel=.055, seg=3); box((0, .74, h + .1), (.44, .28, .11), 1, pad, bevel=.05, seg=3)
    for y in (-.62, .62):
        box((0, y, .2), (.5, .05, .045), 0, MET2, bevel=.01)
        for x in (-.26, .26): castor(x, y)
    for x in (-.2, .2): tube([(x, -.6, .2), (x, .1, h - .12)], .022, 0, MET, u=8); tube([(x, .6, .2), (x, -.1, h - .12)], .022, 0, MET, u=8)
    for x in (-.335, .335): tube([(x, -.5, h - .04), (x, -.46, h + .22), (x, .16, h + .22), (x, .2, h - .04)], .017, 0, MET, u=8); tube([(x, -.44, h + .1), (x, .14, h + .1)], .011, 0, MET, u=6)
    for x in (-.2, .2): tube([(x, .9, h - .08), (x, 1.02, h + .12), (x, 1.05, h + .2)], .018, 0, MET2, u=8)
    tube([(-.2, 1.05, h + .2), (.2, 1.05, h + .2)], .024, 0, "#2B3A4E", u=8)
    RIG[name] = [[0, 0, 0], [0, .08, h]]
stretcher("stretcher", "#CBD5DE", "#6FC3DA", "#FFFFFF")
stretcher("stretcherPro", "#F2B632", "#2B3A4E", "#FFFFFF", .6)      # celui des ambulances : jaune et noir
model("ivArm"); tube([(.3, .55, .5), (.3, .55, 1.55), (.2, .55, 1.62)], .012, 0, MET, u=7); box((.2, .55, 1.5), (.1, .04, .17), 0, "#CFF3FF", GLOSS, .02); box((.2, .55, 1.455), (.085, .044, .07), 0, "#8FD8F2", NOINK, .01); tube([(.2, .55, 1.41), (.22, .5, 1.1), (.2, .3, .82)], .006, 0, "#D8EEF6", NOINK, u=5)
RIG["ivArm"] = [[0, 0, 0]]
model("sheetlump"); ball((0, -.3, .7), (.26, .5, .07), 0, "#DDF1F8", u=16, v=8); box((0, -.02, .72), (.58, .22, .05), 0, "#B9E3F0", bevel=.02)
RIG["sheetlump"] = [[0, 0, 0]]

model("wheelchair")                                                  # os 0 le châssis, os 1 les grandes roues
box((0, -.02, .43), (.44, .42, .06), 0, "#2F6FA8", bevel=.025); box((0, .2, .68), (.44, .05, .44), 0, "#2F6FA8", bevel=.022, rot=(math.radians(-6), 0, 0))
for s in (1, -1):
    x = s * .25
    ring((x + s * .03, .1, .29), .27, .022, 1, RUB, axis="x", u=28, v=7); ring((x + s * .055, .1, .29), .22, .01, 1, MET, axis="x", u=24, v=5)
    for k in range(3): a = k * pi / 3; tube([(x + s * .03, .1 - .26 * math.cos(a), .29 - .26 * math.sin(a)), (x + s * .03, .1 + .26 * math.cos(a), .29 + .26 * math.sin(a))], .006, 1, MET, NOINK, u=5)
    cyl((x, -.3, .07), .07, .03, 0, RUB, axis="x", u=14); tube([(x, -.3, .1), (x, -.27, .42)], .016, 0, MET, u=7)
    tube([(x, .2, .42), (x, .235, .88), (x, .33, .93)], .017, 0, MET, u=8); tube([(x, .29, .915), (x, .37, .935)], .024, 0, "#20303F", u=8)
    tube([(x, -.18, .44), (x, -.18, .62), (x, .2, .64)], .017, 0, MET, u=8); box((x, 0, .65), (.055, .3, .035), 0, "#20303F", bevel=.014)
    tube([(s * .13, -.24, .42), (s * .12, -.38, .14)], .014, 0, MET, u=7); box((s * .11, -.42, .1), (.14, .16, .02), 0, "#20303F", bevel=.007)
RIG["wheelchair"] = [[0, 0, 0], [0, .1, .29]]

# ---------------------------------------------------------------- les véhicules : trapus, des rondeurs, de grosses roues
def wheels(xw, y0, y1, r=.42, hub="#D5DDE4"):
    for b, y in ((1, y0), (2, y1)):
        for s in (1, -1):
            cyl((s * xw, y, r), r, .28, b, "#20272F", axis="x", u=24, bevel=.05); cyl((s * (xw + .02), y, r), r * .56, .28, b, hub, GLOSS, axis="x", u=18, bevel=.02)
            for k in range(5): a = 2 * pi * k / 5; cyl((s * (xw + .165), y + math.cos(a) * r * .34, r + math.sin(a) * r * .34), .035, .02, b, "#7C8A97", NOINK, axis="x", u=7, bevel=.004)
def van(name, body, low, stripe, sign, glow, rig_doors=True):
    """Une cellule sur cabine, 2,1 × 5,8 m. Os 0 la caisse, 1 et 2 les essieux, 3 et 4 les portes arrière, 5 et 6 les gyrophares."""
    model(name); GL = "#24435C"
    prism([(-2.86, .42), (-2.92, .78), (-2.82, 1.12), (-2.2, 1.34), (-1.62, 2.12), (-.95, 2.26), (-.95, .42)], -1.0, 1.0, 0, body, bevel=.12)
    prism([(-2.215, 1.385), (-1.645, 2.125), (-1.6, 2.09), (-2.17, 1.33)], -.84, .84, 0, GL, GLOSS, .02)
    box((0, 1.0, 1.52), (2.14, 3.9, 2.1), 0, body, bevel=.16, seg=4); box((0, .0, .52), (1.98, 5.6, .26), 0, "#39434E", bevel=.06); box((0, -2.86, .55), (2.04, .26, .28), 0, low, bevel=.1, seg=3); box((0, 2.98, .5), (2.0, .24, .2), 0, "#39434E", bevel=.05)
    box((0, -2.9, .9), (.9, .06, .2), 0, "#2B3540", bevel=.03)
    for s in (1, -1):
        ball((s * .74, -2.83, .95), (.17, .09, .13), 0, "#FFF6D6", GLOW, u=14, v=9); ball((s * .9, -2.74, .8), (.07, .06, .05), 0, "#F59E0B", GLOW, u=10, v=6)
        prism([(-2.0, 1.42), (-1.56, 1.98), (-1.1, 2.03), (-1.1, 1.42)], s * .985, s * 1.012, 0, GL, GLOSS, .01)
        box((s * 1.02, -1.02, 1.3), (.03, .16, .035), 0, "#39434E", bevel=.01); tube([(s * 1.0, -1.9, 1.45), (s * 1.18, -1.98, 1.5)], .03, 0, "#39434E", u=8); box((s * 1.2, -1.99, 1.56), (.12, .08, .26), 0, "#39434E", bevel=.035, seg=3)
        for i in range(13):
            y = -.86 + (i + .5) * 3.72 / 13
            box((s * 1.072, y, 1.02), (.016, 3.72 / 13, .3), 0, stripe[i % 2], NOINK, 0)
        box((s * 1.073, 1.0, 1.225), (.016, 3.72, .06), 0, low, NOINK, 0); box((s * 1.002, -1.75, 1.02), (.016, 1.5, .18), 0, stripe[0], NOINK, 0)
        sign(s)
        box((s * .9, 2.93, .86), (.16, .05, .3), 0, "#EF4444", GLOW, .03)
        cyl((s * 1.02, -1.86, .5), .5, .06, 0, "#39434E", axis="x", u=24, bevel=.02); cyl((s * 1.055, 1.75, .5), .5, .06, 0, "#39434E", axis="x", u=24, bevel=.02)
    # Les portes arrière, et derrière elles l'intérieur éclairé.
    box((0, 2.952, 1.52), (1.78, .02, 1.75), 0, "#FFF4D9", GLOW, .01); box((0, 2.962, .98), (1.5, .02, .55), 0, "#C9D8E2", NOINK, .01); box((.55, 2.966, 1.75), (.5, .02, .4), 0, "#9CC7DA", NOINK, .02); box((-.55, 2.966, 1.75), (.5, .02, .4), 0, "#E9A9A9", NOINK, .02)
    for b, s in ((3, 1), (4, -1)):
        box((s * .455, 2.985, 1.52), (.9, .06, 1.8), b, body, bevel=.03); box((s * .455, 3.02, 1.95), (.6, .02, .5), b, GL, GLOSS, .03); box((s * .455, 3.02, 1.02), (.9, .016, .3), b, low, NOINK, 0); box((s * .08, 3.035, 1.45), (.04, .04, .2), b, "#39434E", bevel=.012)
    box((0, -1.2, 2.28), (1.5, .34, .1), 0, "#39434E", bevel=.04)
    for b, s in ((5, 1), (6, -1)):
        box((s * .44, -1.2, 2.39), (.62, .3, .17), b, glow, GLOW, .07, seg=3)
        for y in (-.8, 2.8): box((s * .86, y, 2.62), (.24, .2, .12), b, glow, GLOW, .05, seg=3)
    box((0, 1.0, 2.6), (1.0, .8, .1), 0, "#D8E0E7", bevel=.04)
    wheels(.88, -1.86, 1.75)
    RIG[name] = [[0, 0, 0], [0, -1.86, .42], [0, 1.75, .42], [.92, 2.985, 1.52], [-.92, 2.985, 1.52], [0, -1.2, 2.34], [0, -1.2, 2.34]]
def star(s, y, z, k, c):
    for i in range(3): box((s * 1.078, y, z), (.018, .17 * k, .66 * k), 0, c, NOINK, .02, rot=(math.radians(60 * i), 0, 0))
    box((s * 1.09, y, z), (.012, .04 * k, .44 * k), 0, WHITE, NOINK, 0)
def cross(s, y, z, k, c): box((s * 1.078, y, z), (.018, .2 * k, .62 * k), 0, c, NOINK, .02); box((s * 1.078, y, z), (.018, .62 * k, .2 * k), 0, c, NOINK, .02)
BLUE = "#3FA0FF"
van("ambulance", "#FBFCFD", "#2C6FD1", ("#2C6FD1", "#FFD23F"), lambda s: star(s, 1.0, 1.88, 1, "#2C6FD1"), BLUE)
van("vsav", "#E23B3B", "#B72626", ("#FFD84A", "#E23B3B"), lambda s: (box((s * 1.074, 1.0, 1.85), (.014, 1.7, .5), 0, WHITE, NOINK, .05), cross(s, .45, 1.85, .55, "#E23B3B"), box((s * 1.084, 1.32, 1.92), (.01, .8, .09), 0, "#E23B3B", NOINK, .02), box((s * 1.084, 1.2, 1.76), (.01, .56, .07), 0, "#E23B3B", NOINK, .02)), BLUE)
van("smur", "#FFFFFF", "#F0803C", ("#F0803C", "#FFE27A"), lambda s: (star(s, .5, 1.88, .95, "#2C6FD1"), box((s * 1.074, 1.5, 1.9), (.014, .9, .14), 0, "#F0803C", NOINK, .02)), BLUE)
model("car")                                                         # la voiture de tout le monde ; sa couleur est celle de l'instance
prism([(-1.95, .34), (-2.0, .62), (-1.86, .86), (-1.0, .98), (-.45, 1.42), (.85, 1.46), (1.6, 1.0), (1.92, .9), (1.98, .6), (1.94, .34)], -.86, .86, 0, "prop", GLOSS, .14)
prism([(-.92, 1.0), (-.45, 1.385), (-.4, 1.34), (-.84, .97)], -.7, .7, 0, "#24435C", GLOSS, .02); prism([(.88, 1.43), (1.5, 1.02), (1.44, .98), (.84, 1.38)], -.68, .68, 0, "#24435C", GLOSS, .02)
for s in (1, -1):
    prism([(-.72, 1.0), (-.38, 1.32), (.12, 1.35), (.12, 1.0)], s * .845, s * .872, 0, "#24435C", GLOSS, .01); prism([(.2, 1.0), (.2, 1.35), (.8, 1.35), (1.26, 1.02)], s * .845, s * .872, 0, "#24435C", GLOSS, .01)
    ball((s * .6, -1.93, .68), (.16, .07, .1), 0, "#FFF6D6", GLOW, u=12, v=8); box((s * .64, 1.94, .74), (.26, .06, .12), 0, "#EF4444", GLOW, .03)
wheels(.76, -1.22, 1.24, .34)
RIG["car"] = [[0, 0, 0], [0, -1.22, .34], [0, 1.24, .34]]

# ---------------------------------------------------------------- la nature : os 0 le tronc, 1 à 4 les touffes, qui se balancent
def clump(c, r, bone, col, u=16, v=11, seed=0):
    """Une touffe de feuillage : une boule bosselée, plus claire en haut."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1)
    for vtx in bm.verts:
        p = vtx.co.copy(); n = math.sin(p.x * 5.1 + seed) * math.sin(p.y * 4.7 + seed * 1.7) * math.sin(p.z * 5.3 + seed * 2.3)
        vtx.co = p * (1 + .13 * n) * (1.0 if p.z > 0 else .9)
    xf(bm, c, (0, 0, seed), (r, r, r * .88)); put(bm, bone, col)
def leaves(c, r, bone, col, seed, n=7):
    """Quelques bouquets clairs posés sur la touffe, du côté du soleil."""
    for i in range(n):
        a, z = i * 2.4 + seed, .35 + .6 * ((i * .618 + seed * .1) % 1); q = math.sqrt(1 - z * z * .9)
        ball((c[0] + math.cos(a) * q * r * .88, c[1] + math.sin(a) * q * r * .88, c[2] + z * r * .84), (r * .24, r * .24, r * .15), bone, col, NOINK, u=8, v=5)
def tree(name, trunk, tufts, dark, mid, light):
    model(name); th = trunk
    tube([(0, 0, 0), (.02, .01, th * .5), (0, 0, th)], [.13, .095, .085], 0, "#8B6B4E", u=9, caps=False)
    for a in (0, 2.1, 4.2): tube([(0, 0, .1), (math.cos(a) * .17, math.sin(a) * .17, .0)], [.07, .03], 0, "#8B6B4E", u=7)
    piv = [[0, 0, 0]]
    for i, (x, y, z, r) in enumerate(tufts):
        tube([(0, 0, th * .75), (x * .6, y * .6, z - r * .3)], [.055, .035], 0, "#8B6B4E", u=7)
        clump((x, y, z), r, i + 1, dark if i % 3 == 1 else mid, seed=i * 1.9 + len(name)); leaves((x, y, z), r, i + 1, light, i * 1.3); piv.append([0, 0, th * .8])
    RIG[name] = piv
tree("treeRound", 1.5, [(0, 0, 2.35, .95), (.62, .3, 1.95, .62), (-.6, .2, 2.05, .6), (.05, -.62, 2.0, .58)], "#4FA36B", "#6BBF7F", "#A4DE9A")
tree("treeTall", 1.6, [(0, 0, 2.2, .8), (.1, .05, 2.95, .66), (-.05, 0, 3.55, .45), (.38, -.32, 2.0, .5)], "#3F9A78", "#5DB88C", "#9ADBAE")
tree("treeCherry", 1.35, [(0, 0, 2.15, .85), (.66, .1, 1.9, .55), (-.6, -.2, 1.95, .6), (0, .55, 2.0, .52)], "#EE9DB6", "#F7B9CB", "#FFE0E8")
model("bush"); clump((0, 0, .32), .42, 1, "#5BB07A", seed=1); clump((.36, .1, .24), .3, 1, "#6BBF7F", seed=2); clump((-.33, .06, .25), .32, 1, "#6BBF7F", seed=3); leaves((0, 0, .32), .42, 1, "#A4DE9A", 1, 5)
for i in range(6): a = i * 1.05; ball((math.cos(a) * .36, math.sin(a) * .34, .46 + .1 * (i % 2)), .045, 1, ("#FFD84A", "#FF8FA3", "#FFFFFF")[i % 3], NOINK, u=8, v=6)
RIG["bush"] = [[0, 0, 0], [0, 0, 0]]
model("plant")                                                       # la plante verte du hall : os 1, les feuilles
tube([(0, 0, .02), (0, 0, .34)], [.14, .185], 0, "#F4F6F8", u=16, caps=False); ring((0, 0, .34), .18, .02, 0, "#E3E9EE", u=20, v=6); cyl((0, 0, .33), .165, .02, 0, "#6B4B36", NOINK, u=14, bevel=0)
for i in range(11):
    a, up = i * 2.4, .55 + .45 * ((i * .618) % 1); r = .17 + .2 * (1 - up)
    tube([(math.cos(a) * .04, math.sin(a) * .04, .34), (math.cos(a) * r * .8, math.sin(a) * r * .8, .4 + up * .45), (math.cos(a) * r * 1.55, math.sin(a) * r * 1.55, .38 + up * .62)], [(.02, .01), (.085, .016), (.012, .006)], 1, "#4FAE79" if i % 2 else "#73C98F", u=8)
RIG["plant"] = [[0, 0, 0], [0, 0, .34]]
model("bird"); ball((0, 0, .09), (.055, .09, .055), 0, "#8FA3B5", u=12, v=8); ball((0, -.085, .15), .04, 0, "#5F7387", u=10, v=7); tube([(0, -.12, .15), (0, -.15, .145)], [.012, .004], 0, "#F2A33A", u=6)
for b, s in ((1, 1), (2, -1)): ball((s * .075, .02, .11), (.075, .05, .012), b, "#73879A", u=10, v=6)
RIG["bird"] = [[0, 0, 0], [.03, 0, .11], [-.03, 0, .11]]

# ---------------------------------------------------------------- ce qui bouge dans les pièces
model("mopbucket"); tube([(0, 0, .1), (0, 0, .36)], [(.15, .2), (.17, .23)], 0, "#FFC83D", u=14, caps=False); cyl((0, 0, .33), .16, .02, 0, "#8ED3EA", NOINK, u=14, bevel=0); box((0, .16, .42), (.2, .12, .12), 0, "#E9A21F", bevel=.03)
for x in (-.12, .12):
    for y in (-.16, .16): ball((x, y, .045), .045, 0, RUB, u=8, v=6)
RIG["mopbucket"] = [[0, 0, 0]]
model("wetsign"); prism([(-.12, 0), (-.01, .5), (.01, .5), (-.09, 0)], -.12, .12, 0, "#FFC83D", bevel=.01); prism([(.12, 0), (.01, .5), (-.01, .5), (.09, 0)], -.12, .12, 0, "#FFC83D", bevel=.01); box((0, -.075, .24), (.03, .01, .14), 0, INK, NOINK, .003, rot=(math.radians(-12), 0, 0)); RIG["wetsign"] = [[0, 0, 0]]
model("cart")                                                        # le chariot de soins
box((0, 0, .47), (.42, .6, .72), 0, "#F7FAFC", bevel=.035); box((0, 0, .85), (.48, .66, .04), 0, "prop", bevel=.015)
for z in (.25, .42, .59, .74): box((0, -.305, z), (.36, .02, .02), 0, "#8FA0B1", NOINK, .004); box((.215, 0, z), (.016, .5, .02), 0, "#8FA0B1", NOINK, .004)
for x in (-.16, .16):
    for y in (-.24, .24): ball((x, y, .055), .055, 0, RUB, u=8, v=6)
box((.05, .15, .92), (.18, .2, .1), 0, "#FFD66B", bevel=.02); tube([(-.1, -.15, .87), (-.1, -.15, .99)], .035, 0, "#6CC7E8", u=9); tube([(.08, -.14, .87), (.08, -.14, .96)], .04, 0, "#FFFFFF", u=9); RIG["cart"] = [[0, 0, 0]]
model("stool"); cyl((0, 0, .46), .19, .07, 0, "prop", u=20, bevel=.025); cyl((0, 0, .25), .025, .38, 0, MET, u=8)
for k in range(5): a = 2 * pi * k / 5; tube([(0, 0, .08), (math.cos(a) * .19, math.sin(a) * .19, .04)], .018, 0, "#39434E", u=6); ball((math.cos(a) * .2, math.sin(a) * .2, .03), .03, 0, RUB, u=7, v=5)
RIG["stool"] = [[0, 0, 0]]
model("slab"); box((0, 0, .5), (1, 1, 1), 0, "prop", bevel=.02); RIG["slab"] = [[0, 0, 0]]                                  # une plaque étirée par le jeu : portes, table du scanner
model("glasspane"); box((0, 0, .5), (1, 1, 1), 0, "prop", GLOSS, .01); RIG["glasspane"] = [[0, 0, 0]]
model("glow"); box((0, 0, .5), (1, 1, 1), 0, "prop", GLOW, 0); RIG["glow"] = [[0, 0, 0]]                                    # un écran, un voyant
model("dot"); ball((0, 0, 0), .5, 0, "prop", NOINK, u=10, v=7); RIG["dot"] = [[0, 0, 0]]                                      # une goutte, une étincelle, de la vapeur
model("gantry")                                                      # l'anneau tournant du scanner, vu par l'ouverture
for k in range(3): a = 2 * pi * k / 3; box((0, math.cos(a) * .4, math.sin(a) * .4), (.05, .16, .16), 0, "#6CE0F5", GLOW, .04)
RIG["gantry"] = [[0, 0, 0]]
model("tubehead"); box((0, 0, 0), (.42, .34, .3), 0, "#F7FAFC", bevel=.07, seg=3); box((0, 0, -.17), (.24, .24, .08), 0, "#39434E", bevel=.02); box((0, 0, -.215), (.16, .16, .01), 0, "#FFF3B0", GLOW, 0); RIG["tubehead"] = [[0, 0, 0]]  # le tube de la radio
model("balloon"); ball((0, 0, 1.55), (.15, .15, .18), 1, "prop", GLOSS, u=16, v=11); tube([(0, 0, .7), (.02, 0, 1.0), (0, 0, 1.37)], .004, 1, "#8FA0B1", NOINK, u=4); RIG["balloon"] = [[0, 0, 0], [0, 0, .7]]

# ---------------------------------------------------------------- le jeu : ce que l'on tient à deux mains, ce que l'on nettoie, les nouveau-nés
model("mopstick")                                                    # le balai plat, debout : os 0 le manche (le pied en 0, 0, 0), os 1 la semelle, qui reste à plat
tube([(0, 0, .04), (0, 0, 1.32)], .0135, 0, "#E9B44C", u=8); cyl((0, 0, 1.33), .019, .07, 0, "#2B3A4E", u=10); ball((0, 0, .05), .03, 0, "#2B3A4E", u=8, v=6)
box((0, 0, .035), (.4, .13, .028), 1, "#3D6FD6", bevel=.012); box((0, 0, .013), (.44, .17, .026), 1, "#EAF6FB", bevel=.012)
for k in range(9): box((-.2 + .05 * k, .09 * (1 if k % 2 else -1), .012), (.035, .03, .02), 1, "#CFE6F0", NOINK, .008)
RIG["mopstick"] = [[0, 0, 0], [0, 0, .04]]
def splash(seed, k=1.0, n=40):
    bm = bmesh.new(); c = bm.verts.new((0, 0, .004)); R = [bm.verts.new((math.cos(2 * pi * i / n) * r_, math.sin(2 * pi * i / n) * r_, .004)) for i in range(n) for r_ in [k * (1 + .16 * math.sin(3 * 2 * pi * i / n + seed) + .1 * math.sin(5 * 2 * pi * i / n + seed * 2.3) + .06 * math.sin(9 * 2 * pi * i / n + seed * .7))]]
    for i in range(n): bm.faces.new((c, R[i], R[(i + 1) % n]))
    return bm
for j in range(3):                                                   # une flaque d'un mètre de rayon, étirée par le jeu
    model(f"puddle{j}"); put(splash(j * 2.1 + .4), 0, "prop", NOINK, smooth=False)
    for i in range(5): a = i * 1.7 + j; bm = splash(i + j, .07 + .05 * (i % 3), 12); xf(bm, (math.cos(a) * 1.35, math.sin(a) * 1.3, 0)); put(bm, 0, "prop", NOINK, smooth=False)
    RIG[f"puddle{j}"] = [[0, 0, 0]]
model("baby")                                                        # un nouveau-né emmailloté : la tête vers +Y
tube([(0, -.2, .07), (0, -.05, .085), (0, .08, .08)], [(.05, .045), (.085, .07), (.075, .065)], 0, "cloth", u=14); ball((0, .15, .09), .075, 1, "skin", u=16, v=11); ball((0, .185, .105), (.074, .062, .068), 1, "accent", u=14, v=9)
for s in (1, -1): ball((s * .026, .13, .16), (.011, .006, .004), 1, INK, NOINK, u=8, v=5)
ball((0, .1, .155), (.012, .008, .006), 1, "#D9817A", NOINK, u=8, v=5); RIG["baby"] = [[0, 0, 0], [0, .1, .08]]
model("lamp")                                                        # un lampadaire : os 1 la lampe, qui s'allume la nuit
cyl((0, 0, .05), .1, .1, 0, "#39434E", u=18, r2=.075); tube([(0, 0, .08), (0, 0, 2.2), (.03, 0, 2.5), (.16, 0, 2.66), (.34, 0, 2.68)], [.034, .028, .026, .024, .022], 0, "#39434E", u=10)
box((.42, 0, 2.67), (.3, .13, .055), 0, "#39434E", bevel=.022); box((.43, 0, 2.638), (.22, .09, .012), 1, "#FFE9A8", GLOW, .004); RIG["lamp"] = [[0, 0, 0], [.43, 0, 2.64]]
model("fan")                                                         # un ventilateur sur pied : os 1 la tête, os 2 les pales
cyl((0, 0, .025), .17, .05, 0, WHITE, u=22, r2=.14); cyl((0, 0, .5), .02, .95, 0, "#C5D0DB", u=10); box((0, .03, .98), (.09, .16, .1), 1, WHITE, bevel=.03, seg=3)
for z in (-.105, -.055): ring((0, z, .98), .2, .008, 1, "#5B6B7D", axis="y", u=28, v=6)
for k in range(12): a = 2 * pi * k / 12; tube([(math.cos(a) * .03, -.112, .98 + math.sin(a) * .03), (math.cos(a) * .2, -.105, .98 + math.sin(a) * .2)], .004, 1, "#5B6B7D", NOINK, u=4)
for k in range(3): a = 2 * pi * k / 3; ball((math.cos(a) * .095, -.075, .98 + math.sin(a) * .095), (.085, .01, .05), 2, "#5BB7E5", NOINK, u=12, v=7, rot=(0, -a, 0))
ball((0, -.09, .98), .03, 2, "#2B7FB0", u=10, v=7); RIG["fan"] = [[0, 0, 0], [0, .03, .98], [0, -.075, .98]]
model("crash")                                                       # le chariot d'urgence, son défibrillateur et sa bouteille d'oxygène
box((0, 0, .5), (.5, .36, .62), 0, "#E5484D", bevel=.03, seg=3); box((0, 0, .835), (.54, .4, .04), 0, WHITE, bevel=.012)
for k, h in enumerate((.12, .12, .12, .17)): z = .75 - .14 * k - (.025 if k == 3 else 0); box((0, -.184, z), (.44, .012, h), 0, "#F9D9DA", bevel=.004); box((0, -.196, z + .02), (.14, .02, .018), 0, "#8A97A5", NOINK, .006)
for x in (-.2, .2):
    for y in (-.13, .13): castor(x, y)
box((-.08, .02, .945), (.27, .22, .18), 0, "#FFCB47", bevel=.025, seg=3); box((-.08, -.093, .955), (.17, .008, .1), 0, "#123047", GLOW, .002); tube([(-.15, -.099, .95), (-.12, -.099, .95), (-.105, -.099, .99), (-.085, -.099, .92), (-.07, -.099, .95), (-.01, -.099, .95)], .004, 0, "#6CF0A0", GLOW, u=5)
for s in (1, -1): box((.13 + .07 * (s > 0), .03, .885), (.055, .1, .05), 0, "#2B3A4E", bevel=.012)
cyl((.31, .06, .5), .05, .5, 0, "#EAF6FB", u=14); ball((.31, .06, .76), .045, 0, "#2B8F8A", u=12, v=8); RIG["crash"] = [[0, 0, 0]]
model("snowman")
ball((0, 0, .27), (.33, .33, .3), 0, "#F6FBFF", u=22, v=14); ball((0, 0, .72), (.24, .24, .22), 0, "#F6FBFF", u=20, v=13); ball((0, 0, 1.06), .18, 0, "#F6FBFF", u=18, v=12); ring((0, 0, .9), .17, .04, 0, "prop", u=22, v=8); box((.09, -.17, .78), (.07, .04, .22), 0, "prop", bevel=.015)
cyl((0, 0, 1.25), .13, .16, 0, "#2B3A4E", u=18); cyl((0, 0, 1.17), .2, .02, 0, "#2B3A4E", u=20); tube([(0, -.16, 1.06), (0, -.34, 1.04)], [.028, .004], 0, "#FB923C", u=8)
for s in (1, -1): ball((s * .065, -.16, 1.11), .02, 0, INK, NOINK, u=8, v=6); tube([(s * .2, 0, .78), (s * .42, -.03, .95), (s * .5, -.05, 1.0)], .013, 0, "#7A5636", u=6)
for k in range(3): ball((0, -.235 + .01 * k, .64 + .09 * k), .02, 0, INK, NOINK, u=8, v=6)
RIG["snowman"] = [[0, 0, 0]]
model("cone"); box((0, 0, .02), (.3, .3, .04), 0, "#FF7A45", bevel=.012); cyl((0, 0, .24), .11, .42, 0, "#FF7A45", u=18, r2=.025); cyl((0, 0, .26), .076, .09, 0, WHITE, NOINK, u=18, r2=.058); RIG["cone"] = [[0, 0, 0]]
model("scalpel"); tube([(-SX, -.05, SHO - HAND - .02), (-SX, -.13, SHO - HAND - .03)], .006, fore("R"), "#DCE6EE", GLOSS, u=6)
model("belly"); ball((0, -.1, .6), (.15, .14, .14), lambda p: (B["hips"], B["chest"], .5), "top", u=18, v=12)      # une future maman
model("scrubcap"); scalp(1.075, .045, .012, .09, "#2B8F8A"); ring((0, .008, HC + .105), .222, .018, B["head"], "#57B8AE", u=28, v=6, rot=(math.radians(-12), 0, 0))
model("apron")                                                       # la casaque verte du bloc
loft([(.905, .09, .082), (.865, .139, .112), (.81, .171, .132), (.7, .18, .152), (.56, .186, .158), (.46, .196, .168), (.36, .212, .182), (.29, .218, .188)], lambda p: (B["hips"], B["chest"], ss(.5, .66, p.z)) if p.z > .47 else (B["hips"], B["thighL"] if p.x > 0 else B["thighR"], .6 * ss(.47, .3, p.z) * min(1, abs(p.x) / .1)), "#3FA79B", u=22, thick=-.012); sleeve("#3FA79B", True, .06, .003)
model("gloves")
for n, s in SIDES: ball((s * SX, 0, SHO - HAND), (.05, .054, .06), B["fore" + n], "#BFE3F2", u=12, v=8); ball((s * (SX - .034), -.032, SHO - HAND + .018), (.021, .023, .031), B["fore" + n], "#BFE3F2", u=8, v=6)

# ---------------------------------------------------------------- l'export
def rgb(h): h = h.lstrip("#"); return [int(h[i:i + 2], 16) for i in (0, 2, 4)]
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
vbuf, ibuf, index = bytearray(), [], {}
nv = 0
for name, parts in MODELS.items():
    i0, v0 = len(ibuf), nv; seen = {}
    for o, bone, color, flag in parts:
        ev = o.evaluated_get(dg); me = ev.to_mesh(); me.calc_loop_triangles()
        col = [255, 255, 255, SLOTS.index(color)] if color in SLOTS else rgb(color) + [255]
        nor = me.corner_normals; loops = me.loops; seen.clear()
        for t in me.loop_triangles:
            tri = []
            for li in t.loops:
                p = me.vertices[loops[li].vertex_index].co; n = nor[li].vector
                pos = (round(p.x * 1000), round(-p.y * 1000), round(p.z * 1000)); nn = (round(n.x * 127), round(-n.y * 127), round(n.z * 127))
                key = pos + nn
                if key not in seen:
                    b = bone(p) if callable(bone) else (bone, bone, 0)
                    vbuf += struct.pack("<hhhh bbb B BBBB BBBB", *pos, 0, *nn, flag, b[0], b[1], round(max(0, min(1, b[2])) * 255), 0, *col)
                    seen[key] = nv; nv += 1
                tri.append(seen[key])
            if len(set(tri)) == 3: ibuf += [tri[0] - v0, tri[2] - v0, tri[1] - v0]      # y retourné : l'ordre aussi
        ev.to_mesh_clear()
    assert nv - v0 < 65536, name
    index[name] = [v0, nv - v0, i0, len(ibuf) - i0]
flip = lambda p: [round(p[0] * 10, 3), round(-p[1] * 10, 3), round(p[2] * 10, 3)]
os.makedirs(OUT, exist_ok=True)
if len(ibuf) % 2: ibuf.append(0)
raw = bytes(vbuf) + struct.pack(f"<{len(ibuf)}H", *ibuf)
with open(os.path.join(OUT, "models.bin.gz"), "wb") as f: f.write(gzip.compress(raw, 9, mtime=0))
json.dump({"verts": nv, "stride": 20, "indices": len(ibuf), "slots": SLOTS, "bones": BONES, "pivots": {k: flip(v) for k, v in PIV.items()}, "rigs": {k: [flip(p) for p in v] for k, v in RIG.items()}, "models": index}, open(os.path.join(OUT, "models.json"), "w"), separators=(",", ":"))
print("MODELES", len(index), "sommets", nv, "triangles", len(ibuf) // 3, "octets", len(vbuf) + 2 * len(ibuf))
for k, v in index.items(): print(f"  {k:14s} {v[3] // 3:6d} tri")
if "--save" in argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(arg("--save", "models.blend")))
