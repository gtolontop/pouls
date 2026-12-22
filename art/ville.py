# Pouls : la ville autour de l'hôpital, modélisée dans Blender puis exportée en maillages légers.
#
#   blender -b --factory-startup -P art/ville.py -- [--out site/assets/art] [--save art/out/ville.blend]
#
# Sorties : ville.bin.gz et ville.json. Deux familles dedans :
#   decor    ce qui ne bouge pas (maisons, étages d'immeubles, arbres, bancs…), posé par site/assets/jeu/ville.js et dessiné par
#            exemplaires (gl.js) ; même sommet de 20 octets que build.py, à ceci près : z est aussi en 1/50, et l'octet d'opacité dit
#            quelle teinte de l'exemplaire prend la couleur (0 les murs, 1 le toit et les volets, 2 l'enseigne ; 255 : sa propre couleur).
#   vivants  ce qui roule et ce qui court (bus, vélo, chien), au format de models.py : ils rejoignent les modèles du jeu.
#
# Repères : ceux du jeu. Une unité vaut 10 cm ; x à droite, y vers nous, z en haut. La façade d'un bâtiment, l'avant d'un véhicule
# regardent +y. Blender reçoit (x, -y, z).
import bpy, bmesh, gzip, json, math, os, struct, sys
import numpy as np
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from maillage import niveaux, paquet
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default): return argv[argv.index(name) + 1] if name in argv else default
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.abspath(arg("--out", os.path.join(HERE, "..", "site", "assets", "art")))
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene; pi, sin, cos = math.pi, math.sin, math.cos

# Les matières : 0 mate, 1 lumineuse, 2 brillante, 3 une vitre qui s'allume le soir, 8 du feuillage (il ondule), 9 une lampe (pâle le jour).
MAT, LUM, BRIL, VITRE, FEUIL, LAMPE = 0, 1, 2, 3, 8, 9
DECOR, VIVANTS, CUR, OS = {}, {}, None, 0
def model(name, vivant=False):
    global CUR, OS
    CUR = (VIVANTS if vivant else DECOR)[name] = []; OS = 0
def hsh(*v):
    h = 2166136261
    for c in repr(v).encode(): h = ((h ^ c) * 16777619) & 0xFFFFFFFF
    return h / 4294967296

# ---------------------------------------------------------------- les outils
def put(bm, col, f=MAT, bevel=0.0, seg=1, trait=None, lisse=True, col2=None):
    """trait : None selon l'épaisseur, 0 sans, 1 fin, 2 plein."""
    me = bpy.data.meshes.new("m"); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new("m", me); scene.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = lisse
    if bevel:
        md = o.modifiers.new("b", "BEVEL"); md.width = bevel; md.segments = seg; md.limit_method = "ANGLE"; md.angle_limit = math.radians(35); wn = o.modifiers.new("n", "WEIGHTED_NORMAL"); wn.weight = 60
    CUR.append((o, col, f, trait, col2, OS)); return o
def box(x0, y0, z0, x1, y1, z1, col, bevel=0.0, f=MAT, trait=None, seg=1, col2=None):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); s = Vector((abs(x1 - x0), abs(y1 - y0), abs(z1 - z0))); c = Vector(((x0 + x1) / 2, -(y0 + y1) / 2, (z0 + z1) / 2))
    for v in bm.verts: v.co = Vector((v.co.x * s.x, v.co.y * s.y, v.co.z * s.z)) + c
    return put(bm, col, f, min(bevel, .45 * min(s)), seg, trait, bool(bevel), col2)
def cyl(x, y, z0, z1, r, col, axis="z", n=16, r2=None, bevel=0.0, f=MAT, trait=None):
    """axis x (ou y) : x (ou y) est la hauteur z, z0 et z1 les bornes le long de l'axe."""
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else r2, depth=z1 - z0); m = (z0 + z1) / 2
    if axis == "z": M = Matrix.Translation((x, -y, m))
    elif axis == "x": M = Matrix.Translation((m, -y, x)) @ Matrix.Rotation(pi / 2, 4, "Y")
    else: M = Matrix.Translation((x, -m, y)) @ Matrix.Rotation(pi / 2, 4, "X")
    bmesh.ops.transform(bm, matrix=M, verts=bm.verts); o = put(bm, col, f, bevel, 1, trait)
    if not bevel: o.modifiers.new("e", "EDGE_SPLIT").split_angle = math.radians(50)
    return o
def ball(x, y, z, r, col, f=MAT, u=12, v=8, trait=None):
    r = (r, r, r) if isinstance(r, (int, float)) else r; bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=1); bmesh.ops.transform(bm, matrix=Matrix.Translation((x, -y, z)) @ Matrix.Diagonal((*r, 1)), verts=bm.verts); return put(bm, col, f, trait=trait)
def prisme(P, a, b, col, axis="x", bevel=0.0, f=MAT, trait=None):
    """axis x : un profil (y, z) extrudé de x = a à x = b ; axis y : (x, z), de y = a à y = b ; axis z : (x, y), de z = a à z = b."""
    p = {"x": lambda q, t: (t, -q[0], q[1]), "y": lambda q, t: (q[0], -t, q[1]), "z": lambda q, t: (q[0], -q[1], t)}[axis]; bm = bmesh.new(); A, B = [bm.verts.new(p(q, a)) for q in P], [bm.verts.new(p(q, b)) for q in P]; n = len(P)
    bm.faces.new(A); bm.faces.new(B[::-1]); [bm.faces.new((A[i], B[i], B[(i + 1) % n], A[(i + 1) % n])) for i in range(n)]; return put(bm, col, f, bevel, 1, trait, bool(bevel))
def poly(faces, col, trait=None, bevel=0.0, f=MAT):
    """Des faces quelconques, données par leurs points."""
    bm = bmesh.new(); vus = {}
    def g(p):
        k = tuple(round(c, 3) for c in p)
        if k not in vus: vus[k] = bm.verts.new((p[0], -p[1], p[2]))
        return vus[k]
    for q in faces: bm.faces.new([g(p) for p in q])
    return put(bm, col, f, bevel, 1, trait, bool(bevel))
def tube(P, r, col, n=7, f=MAT, trait=None):
    Q = [Vector((p[0], -p[1], p[2])) for p in P]; R = r if isinstance(r, list) else [r] * len(Q); bm = bmesh.new(); rows = []; ref = None
    for i, p in enumerate(Q):
        d = (Q[min(i + 1, len(Q) - 1)] - Q[max(i - 1, 0)]).normalized()
        if ref is None: ref = Vector((1, 0, 0)) if abs(d.x) < .8 else Vector((0, 1, 0))
        a = (ref - d * ref.dot(d)).normalized(); b = d.cross(a); ref = a; rad = R[min(i, len(R) - 1)]; rows.append([bm.verts.new(p + (a * cos(2 * pi * k / n) + b * sin(2 * pi * k / n)) * rad) for k in range(n)])
    for a, b in zip(rows, rows[1:]): [bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k])) for k in range(n)]
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1]); return put(bm, col, f, trait=trait)
def courbe(P, n=4):
    Q = [Vector(p) for p in P]; Q = [Q[0] * 2 - Q[1]] + Q + [Q[-1] * 2 - Q[-2]]; out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        for k in range(n): t = k / n; out.append((b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) / 2)
    return [tuple(p) for p in out + [Q[-2]]]
def anneau(x, y, z, R, r, col, axis="z", u=18, v=6, f=MAT, trait=None):
    bm = bmesh.new(); rows = []
    for i in range(u):
        a = 2 * pi * i / u; rows.append([])
        for j in range(v):
            b = 2 * pi * j / v; q, h = R + r * cos(b), r * sin(b); p = (cos(a) * q, sin(a) * q, h)
            rows[-1].append(bm.verts.new(Vector((x, -y, z)) + Vector(p if axis == "z" else (p[2], p[0], p[1]) if axis == "x" else (p[0], p[2], p[1]))))
    [bm.faces.new((rows[i][j], rows[(i + 1) % u][j], rows[(i + 1) % u][(j + 1) % v], rows[i][(j + 1) % v])) for i in range(u) for j in range(v)]; return put(bm, col, f, trait=trait)
def texte(s, x, y, z, t, col, face="S", f=MAT, ep=.25):
    """Un mot en relief sur une façade (S : vers +y, E : vers +x)."""
    cu = bpy.data.curves.new("t", "FONT"); cu.body = s; cu.size = t; cu.extrude = ep; cu.align_x = "CENTER"; cu.align_y = "CENTER"; cu.offset = .012 * t; cu.resolution_u = 2; cu.space_character = 1.06
    o = bpy.data.objects.new("t", cu); scene.collection.objects.link(o); o.location = (x, -y, z); o.rotation_euler = {"S": (pi / 2, 0, 0), "E": (pi / 2, 0, pi / 2)}[face]
    bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); me.transform(o.matrix_world); bpy.data.objects.remove(o); o = bpy.data.objects.new("m", me); scene.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = False
    CUR.append((o, col, f, 0, None, OS)); return o

# ---------------------------------------------------------------- ce qui se pose sur une façade
BLANC, CREME, ENCRE, GRIS, PIERRE, ZINC, BOIS, BOISF = "#FFFFFF", "#FFF7EA", "#34507A", "#5B6B7D", "#E4DACB", "#B4C2CF", "#EFC48A", "#C98F55"
JOUR, SOIRS = "#9CC9DE", ("#FFD98C", "#FFE3A6", "#FFCB74")
def sur(face, W, D, u0, u1, z0, z1, e0, e1, col, **k):
    """Une boîte posée sur la façade d'un corps de demi-largeur W et de demi-profondeur D, qui dépasse de e0 à e1."""
    if face in "SN": s = 1 if face == "S" else -1; return box(u0, s * (D + e0), z0, u1, s * (D + e1), z1, col, **k)
    s = 1 if face == "E" else -1; return box(s * (W + e0), u0, z0, s * (W + e1), u1, z1, col, **k)
def vitre(face, W, D, u0, u1, z0, z1, e=.12, col=JOUR): return sur(face, W, D, u0, u1, z0, z1, -.2, e, col, f=VITRE, trait=0, col2=SOIRS[int(hsh(face, u0, z0, len(CUR)) * 3)])
def fen(face, W, D, u, z, w=6.5, h=9, volets=None, croix=True, appui=True, cadre=BLANC):
    a, b = u - w / 2, u + w / 2; sur(face, W, D, a - .8, b + .8, z - .8, z + h + .8, -.2, .45, cadre, trait=1); vitre(face, W, D, a, b, z, z + h, .62)
    if croix: sur(face, W, D, u - .3, u + .3, z, z + h, .5, .85, cadre, trait=0); sur(face, W, D, a, b, z + h * .6, z + h * .6 + .55, .5, .8, cadre, trait=0)
    if appui: sur(face, W, D, a - 1.4, b + 1.4, z - 1.5, z - .7, -.2, 1.3, PIERRE, trait=1)
    if volets:
        for s in (-1, 1): m = u + s * (w / 2 + 2.3); sur(face, W, D, m - 1.5, m + 1.5, z - .5, z + h + .5, -.1, .8, volets, trait=1); sur(face, W, D, m - .9, m + .9, z + h * .5 - .3, z + h * .5 + .3, .7, 1.0, volets + ":.8" if volets[0] == "@" else volets, trait=0)
def porte(face, W, D, u, w=8, h=16.5, col="@1", vitree=False, seuil=True):
    sur(face, W, D, u - w / 2 - .9, u + w / 2 + .9, 0, h + .9, -.2, .5, BLANC, trait=1); sur(face, W, D, u - w / 2, u + w / 2, .4, h, .3, .75, col, trait=0)
    if vitree: vitre(face, W, D, u - w / 2 + 1.1, u + w / 2 - 1.1, 3.5, h - 1.4, .95)
    else: vitre(face, W, D, u - w / 2 + 1.6, u + w / 2 - 1.6, h * .62, h - 2, .95); sur(face, W, D, u + w / 2 - 1.7, u + w / 2 - .9, h * .45, h * .45 + 1, .7, 1.3, "#FFCB47", trait=0)
    if seuil: sur(face, W, D, u - w / 2 - 2, u + w / 2 + 2, 0, 1.1, 0, 3.6, PIERRE, trait=1)
def murs(W, D, z0, z1, col="@0", socle=True, chaine=False):
    box(-W, -D, z0, W, D, z1, col, .5)
    if socle: box(-W - .45, -D - .45, z0, W + .45, D + .45, z0 + 2.6, "@0:.86", .3, trait=1)
    if chaine: [box(sx * (W + .35), sy * (D + .35), z0 + 2.6, sx * (W - 1.4), sy * (D - 1.4), z1, PIERRE, trait=1) for sx in (-1, 1) for sy in (-1, 1)]
def pignon(W, D, z, h, col="@1", deb=2.6, ep=1.5, mur="@0"):
    """Un toit à deux pans, faîtage le long de x ; ses pignons, ses rangs de tuiles, son faîtage."""
    prisme([(-D, z - .3), (D, z - .3), (0, z + h)], -W + .3, W - .3, mur); e = deb / D
    for s in (1, -1):
        A, B = (s * (D + deb), z - h * e), (0, z + h); prisme([A, B, (0, B[1] + ep), (A[0], A[1] + ep)], -W - deb, W + deb, col, bevel=.25)
        for k in range(1, 4): t = k / 4; y, zz = A[0] * (1 - t), A[1] + (B[1] - A[1]) * t + ep; prisme([(y + s * .75, zz - .75 * h / D), (y + s * .75, zz - .75 * h / D + .42), (y, zz + .42), (y, zz)], -W - deb + .1, W + deb - .1, "@1:.86", trait=0)
    cyl(z + h + ep * .8, 0, -W - deb - .2, W + deb + .2, .95, "@1:.9", "x", 8, trait=1)
def croupe(W, D, z, h, col="@1", deb=2.8, ep=1.4):
    """Un toit à quatre pans."""
    a, b = W + deb, D + deb; r = max(1, a - b); S = [(-a, b), (a, b), (a, -b), (-a, -b)]; T = [(-r, 0), (r, 0)]
    box(-a, -b, z - .3, a, b, z + ep, col, .3); q = lambda p, zz: (p[0], p[1], zz)
    poly([[q(S[0], z + ep), q(S[1], z + ep), q(T[1], z + h), q(T[0], z + h)], [q(S[1], z + ep), q(S[2], z + ep), q(T[1], z + h)], [q(S[2], z + ep), q(S[3], z + ep), q(T[0], z + h), q(T[1], z + h)], [q(S[3], z + ep), q(S[0], z + ep), q(T[0], z + h)], [q(p, z + ep) for p in S[::-1]]], col)
    for s in ((T[1], S[1]), (T[1], S[2]), (T[0], S[0]), (T[0], S[3]), (T[0], T[1])): tube([(*s[0], z + h + .2), (*s[1], z + (h if s[1] in T else ep) + .2)], .7, "@1:.88", 6, trait=1)
    for k in (1, 2, 3):
        t = k / 4; X, Y = a + (r - a) * t, b * (1 - t); zz = z + ep + (h - ep) * t; [box(-X, s * Y - .35, zz - .1, X, s * Y + .35, zz + .35, "@1:.86", trait=0) for s in (1, -1)]; [box(s * X - .35, -Y, zz - .1, s * X + .35, Y, zz + .35, "@1:.86", trait=0) for s in (1, -1)]
def cheminee(x, y, z0, z1, c="#D98B6A"): box(x - 2.4, y - 2, z0, x + 2.4, y + 2, z1, c, .3); box(x - 2.9, y - 2.5, z1 - .2, x + 2.9, y + 2.5, z1 + 1.2, PIERRE, .2); [cyl(x + s, y, z1 + 1.1, z1 + 3.4, .75, "#C2694B", n=8) for s in (-1.1, 1.1)]
def balcon(face, W, D, u, z, w, p=5, col="@2", dalle=PIERRE):
    a, b = u - w / 2, u + w / 2; sur(face, W, D, a, b, z - 1.1, z, -.2, p, dalle, bevel=.2)
    sur(face, W, D, a, b, z + 5.8, z + 6.6, p - .8, p, ENCRE, trait=1); sur(face, W, D, a + .3, b - .3, z + .6, z + 5.4, p - .55, p - .25, col, trait=1)
    for q in (a + .4, b - .4): sur(face, W, D, q - .35, q + .35, z, z + 6.6, 0, p, col, trait=1)
def jardiniere(face, W, D, u, z, w=7, c=("#F4796B", "#FFCB47")):
    sur(face, W, D, u - w / 2, u + w / 2, z, z + 1.6, .3, 2.2, "#A4673F", trait=1)
    for i in range(5):
        q = u - w / 2 + w * (i + .5) / 5; ball(q, (D + 1.3) * (1 if face == "S" else -1), z + 2, (.95, .85, .8), "#5BB07A" if i % 2 else c[i // 2 % 2], u=7, v=5, trait=0)
def clim(x, y, z): box(x - 3.5, y - 2.5, z, x + 3.5, y + 2.5, z + 4.4, "#DCE4EC", .3); cyl(x, y, z + 4.3, z + 4.8, 1.8, GRIS, n=14, trait=0); box(x - 2.8, y + 2.4, z + 1, x + 2.8, y + 2.7, z + 3.4, ZINC, trait=0)
def solaire(y0, z0, y1, z1, xs): [prisme([(y0, z0), (y1, z1), (y1, z1 - .8), (y0, z0 - .6)], x - 3.4, x + 3.4, "#2F4E86", f=BRIL, trait=1) for x in xs]

# ---------------------------------------------------------------- les maisons
model("maisonA")                                                     # un plain-pied : 46 × 34, un porche, une cheminée
murs(23, 17, 0, 21); pignon(23, 17, 21, 13); cheminee(12, -6, 25, 38)
porte("S", 23, 17, -8); fen("S", 23, 17, 8, 7, 10, 9, "@2"); fen("S", 23, 17, -18, 8, 5, 8); prisme([(16.8, 20.5), (24, 17.5), (24, 18.6), (16.8, 21.8)], -15, -1, "@1", bevel=.2); [cyl(x, 23, 0, 17.6, .7, BLANC, n=8) for x in (-14, -2)]
porte("N", 23, 17, 8, 14, 16, BLANC, True, False); fen("N", 23, 17, -10, 8, 9, 8, "@2"); fen("E", 23, 17, 0, 8, 8, 8, "@2"); fen("W", 23, 17, 0, 8, 8, 8, "@2")
for s in (1, -1): cyl(27, 0, min(s * 22, s * 23.2), max(s * 22, s * 23.2), 2.2, BLANC, "x", 14, trait=1); cyl(27, 0, min(s * 22, s * 23.5), max(s * 22, s * 23.5), 1.5, JOUR, "x", 12, f=VITRE, trait=0)
model("maisonB")                                                     # un étage, un toit à quatre pans, un garage : 62 × 34
murs(20, 17, 0, 40); box(-20.4, -17.4, 20, 20.4, 17.4, 21.2, PIERRE, trait=1); croupe(20, 17, 40, 14); cheminee(-9, -5, 44, 57)
porte("S", 20, 17, 0); fen("S", 20, 17, -12.5, 7, 7, 9, "@2"); fen("S", 20, 17, 12.5, 7, 7, 9, "@2"); [fen("S", 20, 17, u, 26, 6.4, 9, "@2") for u in (-12.5, 0, 12.5)]; jardiniere("S", 20, 17, 0, 24.2)
prisme([(17, 20), (22.5, 18.4), (22.5, 19.4), (17, 21.2)], -7, 7, "@1", trait=1); porte("N", 20, 17, -7, 13, 16, BLANC, True, False); fen("N", 20, 17, 9, 8, 8, 8, "@2"); [fen("N", 20, 17, u, 26, 7, 9, "@2") for u in (-9, 9)]; [fen(s, 20, 17, u, z, 6, 9) for s in "EW" for u in (-7, 7) for z in ((26,) if s == "E" else (7, 26))]
box(19, -12, 0, 41, 15, 17, "@0:.95", .4); box(19.6, -13.4, 17, 42.4, 16.4, 18.8, "@1", .3); box(23.4, 14.8, 0, 38, 15.4, 13.8, BLANC, trait=1); [box(24, 15.2, 1 + 3.1 * k, 37.4, 15.65, 3.7 + 3.1 * k, "#DCE4EC", trait=0) for k in range(4)]; fen("E", 41, 13, 0, 7, 7, 6)
model("maisonC")                                                     # mitoyenne : 32 × 36, le mur de côté est aveugle, elles se collent
murs(16, 18, 0, 39); box(-16.2, -18.4, 19.4, 16.2, 18.4, 20.6, PIERRE, trait=1); pignon(16, 18, 39, 13, deb=.6); cheminee(-12, 4, 42, 55)
porte("S", 16, 18, -8); fen("S", 16, 18, 6, 6.5, 8, 9.5, "@2"); [fen("S", 16, 18, u, 25, 6, 9.5, "@2") for u in (-7.8, 7.8)]; jardiniere("S", 16, 18, 7.8, 23.3); porte("N", 16, 18, 6, 9, 16, "@1", True); [fen("N", 16, 18, u, 25, 6, 9, "@2") for u in (-7.5, 7.5)]; fen("N", 16, 18, -7, 7, 7, 8)
prisme([(8.5, 41.5), (15.5, 41.5), (15.5, 48), (4, 48)], -3.6, 3.6, "@0", trait=1); sur("S", 16, 15.5, -2.4, 2.4, 42.6, 47, 0, .4, JOUR, f=VITRE, trait=0, col2=SOIRS[0]); box(-4.6, 2.5, 47.8, 4.6, 16.8, 49, "@1", .25)
model("pavillon")                                                    # une maison d'architecte : deux volumes, du bois, de grandes baies : 50 × 36
box(-25, -14, 0, 25, 14, 19, "@0", .4); box(-26, -15, 19, 26, 15, 20.6, ENCRE, .3); box(-25, -18, 20.6, 7, 12, 38, "@2", .4); box(-26, -19, 38, 8, 13, 39.6, ENCRE, .3); porte("S", 25, 14, 14, 9, 16, "@1"); sur("S", 25, 14, -21, 5, 2.2, 16, -.2, .5, BLANC, trait=1); [vitre("S", 25, 14, -20.4 + 6.4 * k, -14.8 + 6.4 * k, 2.8, 15.4, .7) for k in range(4)]
sur("S", 25, 12, -20, -2, 24.5, 34.5, -.2, .5, BLANC, trait=1); [vitre("S", 25, 12, -19.4 + 5.9 * k, -14.2 + 5.9 * k, 25, 34, .7) for k in range(3)]; sur("N", 25, 14, -18, 18, 2, 16, -.2, .5, BLANC, trait=1); [vitre("N", 25, 14, -17.4 + 7.05 * k, -11.2 + 7.05 * k, 2.6, 15.4, .7) for k in range(5)]
sur("N", 25, 18, -20, 2, 25, 34.5, -.2, .5, BLANC, trait=1); [vitre("N", 25, 18, -19.4 + 7.2 * k, -13 + 7.2 * k, 25.6, 34, .7) for k in range(3)]; [fen(s, 25, 14, 0, 7, 9, 7, croix=False) for s in "EW"]; fen("E", 7, 14, -2, 25, 10, 8, croix=False); fen("W", 25, 14, 0, 26, 9, 7, croix=False)
box(8.6, 13.3, 20.6, 25, 13.9, 26, "#BFEAF7", trait=1); [box(x - .3, 13.2, 20.6, x + .3, 13.8, 26.4, ENCRE, trait=0) for x in (9, 16.5, 24.6)]; [box(11 + 4.4 * k, -12, 20.7, 14.9 + 4.4 * k, -4, 21.6, "#2F4E86", f=BRIL, trait=1) for k in range(3)]

# ---------------------------------------------------------------- les immeubles : un rez-de-chaussée, des étages qu'on empile, un toit
def etageB(vol):
    [fen(s, 22, 20, u, 5.5, 6.2, 10.5, vol) for s in "SN" for u in (-14.2, 0, 14.2)]; [fen(s, 22, 20, u, 6, 6, 9.5) for s in "EW" for u in (-9, 9)]
model("immB0"); murs(22, 20, 0, 20, chaine=True); box(-22.7, -20.7, 19, 22.7, 20.7, 20.4, PIERRE, trait=1); porte("S", 22, 20, 0, 10, 16.5, "@1"); [fen("S", 22, 20, u, 6, 7.5, 9.5, "@2") for u in (-13.5, 13.5)]; [fen("N", 22, 20, u, 6, 7.5, 9.5) for u in (-13, 13)]; porte("N", 22, 20, 0); [fen(s, 22, 20, u, 6.5, 6, 9) for s in "EW" for u in (-9, 9)]
def boutique(W, D, vit):
    """La devanture : le bandeau, les vitrines, le store rayé."""
    sur("S", W, D, -W + 1.4, W - 1.4, 0, 19, -.2, .8, "@2", trait=1); sur("S", W, D, -W + 1.4, W - 1.4, 0, 2.4, .6, 1.2, "@2:.8", trait=1)
    for a, b in vit: sur("S", W, D, a - .5, b + .5, 2.5, 13.5, .6, 1.1, BLANC, trait=0); vitre("S", W, D, a, b, 3, 13, 1.3)
    sur("S", W, D, -W + .8, W - .8, 14.8, 19.4, .6, 1.8, "@2", bevel=.3); n = 10; e = (2 * W - 4) / n
    for k in range(n): prisme([(D + 1.6, 14.9), (D + 8.4, 11.4), (D + 8.4, 10.3), (D + 8.0, 10.3), (D + 8.0, 11.0), (D + 1.6, 14.2)], -W + 2 + e * k, -W + 2 + e * (k + 1), "@2" if k % 2 else BLANC, trait=1)
model("immB0s"); murs(22, 20, 0, 20); box(-22.7, -20.7, 19.4, 22.7, 20.7, 20.6, PIERRE, trait=1); boutique(22, 20, [(-18.5, -7), (7, 18.5)]); porte("S", 22, 21, 0, 9, 13.4, "@2:.7", True, False); porte("N", 22, 20, -8); fen("N", 22, 20, 9, 7, 7, 8); [fen(s, 22, 20, u, 6.5, 6, 9) for s in "EW" for u in (-9, 9)]
model("immB1"); box(-22, -20, 0, 22, 20, 20, "@0", .3); etageB("@2"); box(-22.5, -20.5, 19.2, 22.5, 20.5, 20, PIERRE, trait=1)
model("immB1b"); box(-22, -20, 0, 22, 20, 20, "@0", .3); etageB(None); box(-22.5, -20.5, 19.2, 22.5, 20.5, 20, PIERRE, trait=1); [balcon("S", 22, 20, u, 2.6, 11, 3.6, ENCRE) for u in (-14.2, 0, 14.2)]; [jardiniere("S", 22, 23.2, u, 6.4, 6) for u in (-14.2, 14.2)]
model("immBm")                                                       # le toit mansardé, ses lucarnes
def bord(e, z): return [(-22.8 + e, 20.8 - e, z), (22.8 - e, 20.8 - e, z), (22.8 - e, -20.8 + e, z), (-22.8 + e, -20.8 + e, z)]
A_, B_, C_ = bord(0, 1), bord(4.5, 12.5), bord(12, 16); poly([[A_[i], A_[(i + 1) % 4], B_[(i + 1) % 4], B_[i]] for i in range(4)] + [A_[::-1], B_], "@1"); poly([[B_[i], B_[(i + 1) % 4], C_[(i + 1) % 4], C_[i]] for i in range(4)] + [B_[::-1], C_], "@1:.92"); box(-23.6, -21.6, 0, 23.6, 21.6, 1.3, PIERRE, .3)
for s, f in ((1, "S"), (-1, "N")):
    for u in (-12.5, 0, 12.5): box(u - 4, s * 14, 2.4, u + 4, s * 20.6, 11.4, "@0", trait=1); box(u - 4.8, s * 13, 11.2, u + 4.8, s * 21.4, 12.8, "@1:.85", .3); sur(f, 22, 20.6, u - 2.7, u + 2.7, 3.4, 10.4, 0, .4, JOUR, f=VITRE, trait=0, col2=SOIRS[0]); sur(f, 22, 20.6, u - .3, u + .3, 3.4, 10.4, .3, .6, BLANC, trait=0)
for s, f in ((1, "E"), (-1, "W")): box(s * 16, -4, 2.4, s * 22.6, 4, 11.4, "@0", trait=1); box(s * 15, -4.8, 11.2, s * 23.4, 4.8, 12.8, "@1:.85", .3); sur(f, 22.6, 20, -2.7, 2.7, 3.4, 10.4, 0, .4, JOUR, f=VITRE, trait=0, col2=SOIRS[1])
cheminee(-15, 0, 11, 20); cheminee(14, -4, 11, 19)
model("immBt"); murs(22, 20, 0, 1.2, PIERRE, False); pignon(22, 20, 1.2, 14, deb=2.4); cheminee(12, -7, 5, 18); [prisme([(s * 12, 7.6), (s * 7, 11.1), (s * 7, 11.9), (s * 12, 8.4)], u - 3, u + 3, "#5D86A8", f=BRIL, trait=1) for u in (-10, 4) for s in (1, -1)]
# L'immeuble à balcons : 60 × 42
def etageA():
    for u in (-19, 0, 19): sur("S", 30, 21, u - 7.6, u + 7.6, .8, 16.2, -.2, .5, BLANC, trait=1); [vitre("S", 30, 21, u + a, u + a + 6.8, 1.4, 15.6, .7) for a in (-7, .2)]
    [fen("N", 30, 21, u, 6, 9, 9, croix=u != 0) for u in (-20, 0, 20)]; [fen(s, 30, 21, u, 6, 8, 9) for s in "EW" for u in (-10, 9)]
model("immA0"); box(-30, -21, 0, 30, 21, 20, "@0:.9", .3); box(-30.6, -21.6, 18.8, 30.6, 21.6, 20.4, PIERRE, .2); sur("S", 30, 21, -10, 10, 0, 16, -.2, .6, ENCRE, trait=1); [vitre("S", 30, 21, -9.2 + 6.2 * k, -3.4 + 6.2 * k, .8, 15.2, .8) for k in range(3)]; box(-12, 21, 16, 12, 27, 17.6, "@2", .3); [cyl(x, 26, 0, 16.2, .6, ENCRE, n=8) for x in (-11, 11)]
for u in (-20.5, 20.5): fen("S", 30, 21, u, 6, 10, 9); fen("N", 30, 21, u, 6, 10, 9)
porte("N", 30, 21, 0, 10, 16, "@2"); [fen(s, 30, 21, u, 7, 7, 8) for s in "EW" for u in (-10, 9)]
model("immA1"); box(-30, -21, 0, 30, 21, 19.6, "@0", .3); box(-30.3, -21.3, 0, 30.3, 21.3, 1, "@0:.88", trait=0); etageA(); [balcon("S", 30, 21, u, .8, 17, 6) for u in (-19, 0, 19)]; jardiniere("S", 30, 26, -21, 6.6, 6); ball(16, 25, 3.6, (1.5, 1.5, 2.4), "#5BB07A", u=8, v=6, trait=0)
model("immA1b"); box(-30, -21, 0, 30, 21, 19.6, "@0", .3); box(-30.3, -21.3, 0, 30.3, 21.3, 1, "@0:.88", trait=0); etageA(); balcon("S", 30, 21, 9.5, .8, 38, 6); balcon("S", 30, 21, -19, .8, 17, 6); [jardiniere("S", 30, 26, u, 6.6, 6, ("#FFFFFF", "#B7A3E8")) for u in (4, 20)]
model("immAt"); box(-31, -22, 0, 31, 22, 1.6, PIERRE, .3); [box(a, b, 1.4, c, d, 4.6, "@0", .2) for a, b, c, d in ((-31, -22, 31, -20.6), (-31, 20.6, 31, 22), (-31, -20.6, -29.6, 20.6), (29.6, -20.6, 31, 20.6))]; box(-29.6, -20.6, 1.6, 29.6, 20.6, 2, "#C9D3DC", trait=0); box(-8, -14, 1.8, 8, 0, 14, "@0:.94", .3); box(-9, -15, 13.8, 9, 1, 15.2, ENCRE, .2); box(0, 0, 2, 6, .6, 12, "@2", trait=1); clim(18, -10, 1.9); clim(18, -2, 1.9); solaire(12, 2.4, 4, 6.4, (-24, -16))
box(12, 8, 1.8, 26, 16, 4.6, "#A4673F", .2); [ball(14.4 + 3.1 * k, 12 + (k % 2), 5.4, (2, 2.6, 1.9), ("#5BB07A", "#6BBF7F")[k % 2], u=8, v=6) for k in range(4)]
# Les bureaux : 64 × 44, des bandeaux de verre
model("immC0"); box(-28, -18, 0, 28, 18, 19, "#C6D2DC", .3); [vitre("S", 28, 18, -26 + 6.6 * k, -20.4 + 6.6 * k, 1, 18, .5) for k in range(8)]; [vitre(f, 28, 18, -16 + 6.6 * k, -10.4 + 6.6 * k, 1, 18, .5) for k in range(5) for f in "EW"]; [vitre("N", 28, 18, -26 + 6.6 * k, -20.4 + 6.6 * k, 6, 16, .5) for k in range(8)]; [cyl(x, y, 0, 19, 1.3, BLANC, n=10) for x in (-29.5, -10, 10, 29.5) for y in (-19.5, 19.5)]; box(-32, -22, 19, 32, 22, 20.6, "@0", .4); box(-9, 18, 15.4, 9, 27, 16.8, "@2", .3)
model("immC1"); box(-32, -22, 0, 32, 22, 6.4, "@0", .3); box(-31, -21, 6.2, 31, 21, 20, "#7FAFC9", trait=0)
for k in range(9): [vitre(f, 31, 21, -30 + 6.75 * k, -24.2 + 6.75 * k, 6.6, 19.8, .25, "#8EC0DA") for f in "SN"]
for k in range(8): [box(-23.8 + 6.75 * k, s * 21 - .5, 6.4, -23 + 6.75 * k - .4, s * 21 + .5, 20, BLANC, trait=0) for s in (1, -1)]
for k in range(6): [vitre(f, 31, 21, -20 + 6.8 * k, -14 + 6.8 * k, 6.6, 19.8, .25, "#8EC0DA") for f in "EW"]
[box(a - .8, b - .8, 6.2, a + .8, b + .8, 20, "@0", trait=1) for a in (-31.2, 31.2) for b in (-21.2, 21.2)]
model("immCt"); box(-32, -22, 0, 32, 22, 6, "@0", .4); box(-30.6, -20.6, 5.9, 30.6, 20.6, 6.2, "#B9C6D1", trait=0); clim(-20, -8, 6.1); clim(-10, -8, 6.1); box(6, -14, 6, 24, 2, 15, "#DCE4EC", .3); [box(6.6, 2, 7 + 1.7 * k, 23.4, 2.4, 8 + 1.7 * k, ZINC, trait=0) for k in range(4)]; tube([(20, -10, 15), (20, -10, 28)], .3, GRIS, 6); ball(20, -10, 28.4, .8, "#EF4444", LUM, 8, 6, 0); solaire(16, 6.6, 8, 10.4, (-22, -14, -6))

# ---------------------------------------------------------------- les enseignes : inventées, neutres
def ens(name, mot, t=4.2): model(name); texte(mot, 0, 21.9, 17.1, t, BLANC, ep=.3)
ens("ensPain", "BOULANGERIE", 3.9)
ens("ensPharma", "PHARMACIE"); box(17.5, 21, 24.4, 18.9, 22.5, 25.4, GRIS, trait=0); [box(17.4, a, b, 19, c, d, "#35C46A", f=LUM, trait=0) for a, b, c, d in ((24.4, 20.2, 27.6, 29.6), (21.3, 23.3, 30.7, 26.5))]
ens("ensCafe", "CAFÉ", 4.6); ens("ensLivres", "LIBRAIRIE"); ens("ensFleurs", "FLEURS", 4.6); ens("ensEpicerie", "ÉPICERIE"); ens("ensCoiffeur", "COIFFURE")
# ---------------------------------------------------------------- les grands équipements
model("ecole")                                                       # 128 × 44 : deux niveaux, l'horloge, un préau
murs(50, 18, 0, 38); box(-50.6, -18.6, 18.8, 50.6, 18.6, 20.2, PIERRE, trait=1); pignon(50, 18, 38, 10)
for u in (-41, -29, -17, 17, 29, 41): [fen("S", 50, 18, u, z, 8, 9.5, cadre=c) for z, c in ((6, "#FFCB47"), (25, "#5BB7E5"))]; [fen("N", 50, 18, u, z, 8, 9.5) for z in (6, 25)]
for s in "EW": [fen(s, 50, 18, u, z, 7, 9) for u in (-8, 8) for z in (6, 25)]
box(-11, 12, 0, 11, 22, 46, "@0", .4); prisme([(-13, 45.6), (13, 45.6), (0, 57)], 11, 23, "@1", "y", .3); cyl(0, 39, 21.8, 22.8, 4.4, BLANC, "y", 22); box(-.3, 22.7, 38.8, .3, 23.1, 42, ENCRE, trait=0); box(0, 22.7, 38.7, 2.4, 23.1, 39.3, ENCRE, trait=0); texte("ÉCOLE", 0, 22.2, 28.5, 5, ENCRE); porte("S", 11, 22, 0, 13, 17, "@2", True)
box(50, -14, 14, 76, 14, 15.6, "@2", .4); [cyl(x, y, 0, 14.2, .8, BLANC, n=8) for x in (73, 60) for y in (-11, 11)]
model("marche")                                                      # la supérette : 104 × 56
box(-50, -26, 0, 50, 26, 24, "@0", .5); box(-51, -27, 23, 51, 27, 25.4, ENCRE, .3); box(-50.5, 26, 15.5, 50.5, 28.4, 23, "@2", .4); texte("MARCHÉ", -20, 28.5, 19.3, 6.4, BLANC); [ball(9 + 7 * k, 28.4, 19.3, (2.2, .7, 2.2), c, u=12, v=8, trait=0) for k, c in enumerate(("#F4796B", "#FFCB47", "#8FCF7A"))]
sur("S", 50, 26, -46, 46, 0, 14.4, -.2, .5, BLANC, trait=1); [vitre("S", 50, 26, -45 + 10.1 * k, -35.8 + 10.1 * k, .8 if k in (6, 7) else 3, 13.8, .7) for k in range(9)]; box(12, 26, 14, 38, 34, 15.4, "@2", .3); [cyl(x, 33, 0, 14.2, .7, GRIS, n=8) for x in (13.4, 36.6)]
clim(-30, -10, 25.3); clim(-18, -10, 25.3); clim(26, -8, 25.3); [box(-40 + 10 * k, 6, 25.3, -32 + 10 * k, 16, 26.4, "#2F4E86", f=BRIL, trait=1) for k in range(5)]; box(50, -20, 0, 54, -4, 16, "#C6D2DC", .3); [box(-34 + 30 * k, -26.4, 0, -20 + 30 * k, -25.8, 14, ZINC, trait=1) for k in range(3)]; [fen("W", 50, 26, u, 9, 9, 6, croix=False) for u in (-12, 2, 15)]; [fen("E", 50, 26, u, 9, 9, 6, croix=False) for u in (8, 19)]
for k in range(4): y = 30 + 1.8 * k; tube([(44.6, y, 2.4), (44.6, y, 6), (40.6, y, 5.6), (41.4, y, 2.4)], .26, ZINC, 5)
model("caserne")                                                     # trois remises, une tour : 96 × 44
murs(38, 22, 0, 29); box(-39, -23, 28.4, 39, 23, 30.8, "@1", .4); texte("SAPEURS-POMPIERS", 0, 22.3, 25.3, 4.4, "#C93B32")
for u in (-25, 0, 25): sur("S", 38, 22, u - 10.6, u + 10.6, 0, 22, -.2, .7, BLANC, trait=1); [sur("S", 38, 22, u - 9.6, u + 9.6, .4 + 4.2 * j, 4.2 + 4.2 * j, .4, 1.1, "#E5484D", trait=0) for j in range(5)]; [vitre("S", 38, 22, u - 8 + 5.6 * j, u - 3.4 + 5.6 * j, 13.4, 16.4, 1.3) for j in range(3)]
[fen("N", 38, 22, u, 9, 10, 9) for u in (-24, 0, 24)]; [fen("W", 38, 22, u, 9, 9, 9) for u in (-8, 8)]; box(38, -18, 0, 56, 2, 62, "@0:.95", .4); box(37, -19, 61.6, 57, 3, 64, "@1", .4); [box(42, 1.5, z, 52, 2.4, z + 9, JOUR, f=VITRE, trait=1, col2=SOIRS[0]) for z in (8, 26, 44)]; [box(55.6, -13, z, 56.4, -3, z + 9, JOUR, f=VITRE, trait=1, col2=SOIRS[1]) for z in (26, 44)]; tube([(47, -8, 64), (47, -8, 78)], .4, GRIS, 6); clim(-20, -6, 30.7); clim(-8, -6, 30.7)
model("mairie")                                                      # 64 × 40, un campanile
murs(32, 20, 0, 40, chaine=True); box(-32.6, -20.6, 19.4, 32.6, 20.6, 20.8, PIERRE, trait=1); croupe(32, 20, 40, 13); [fen("S", 32, 20, u, z, 6.5, 10.3, "@2") for u in (-23, -11.5, 11.5, 23) for z in (6.5, 25.5)]; [fen("N", 32, 20, u, z, 7, 10, "@2") for u in (-22, -7, 7, 22) for z in (6.5, 25.5)]; [fen(s, 32, 20, u, z, 7, 10) for s in "EW" for u in (-9, 9) for z in (6.5, 25.5)]
porte("S", 32, 20, 0, 11, 16, "@1", seuil=True); balcon("S", 32, 20, 0, 22.4, 16, 5, ENCRE); fen("S", 32, 20, 0, 25, 7, 11); texte("MAIRIE", 0, 25.1, 21.6, 2.6, ENCRE); box(-7, 8, 40, 7, 21, 56, "@0", .4); cyl(0, 49.5, 20.8, 21.8, 4.2, BLANC, "y", 20); box(-.3, 21.7, 49.3, .3, 22, 52.6, ENCRE, trait=0); box(0, 21.7, 49.2, 2.2, 22, 49.8, ENCRE, trait=0)
poly([[(-8, 7, 56), (-8, 22, 56), (8, 22, 56), (8, 7, 56)], [(-8, 22, 56), (8, 22, 56), (0, 14.5, 72)], [(8, 22, 56), (8, 7, 56), (0, 14.5, 72)], [(8, 7, 56), (-8, 7, 56), (0, 14.5, 72)], [(-8, 7, 56), (-8, 22, 56), (0, 14.5, 72)]], "@1"); tube([(0, 14.5, 71), (0, 14.5, 78)], .35, GRIS, 6)
model("gloriette"); cyl(0, 0, 0, 2.4, 17, PIERRE, n=8, bevel=.3); [cyl(cos(a) * 14, sin(a) * 14, 2.4, 20, .8, BLANC, n=8) for a in [pi * k / 4 + pi / 8 for k in range(8)]]; cyl(0, 0, 19.6, 21, 16.5, BLANC, n=8, bevel=.3); cyl(0, 0, 21, 30, 18, "@1", n=8, r2=1.6); ball(0, 0, 31, 1.4, "#FFCB47", u=8, v=6); [tube([(cos(a) * 14, sin(a) * 14, 8), (cos(b) * 14, sin(b) * 14, 8)], .5, BLANC, 5, trait=1) for a, b in [(pi * k / 4 + pi / 8, pi * (k + 1) / 4 + pi / 8) for k in range(8) if k != 1]]
model("serre"); box(-14, -9, 0, 14, 9, 3, "#D98B6A", .2); box(-13.4, -8.4, 3, 13.4, 8.4, 13, "#BFE6EE", f=BRIL, trait=1); prisme([(-9, 13), (9, 13), (0, 19)], -14, 14, "#CFEFF4", f=BRIL); [box(x - .4, s * 8.6 - .3, 3, x + .4, s * 8.6 + .3, 13, BLANC, trait=0) for x in (-13.4, -6.7, 0, 6.7, 13.4) for s in (1, -1)]
# ---------------------------------------------------------------- l'enceinte de l'hôpital
VERT, VERT2, VERTC = "#5BB07A", "#6BBF7F", "#8ED49A"
model("haie")                                                        # un pan de 20, que l'on aligne et que l'on étire
box(-10, -3, 0, 10, 3, 7.4, "@0", 1.5, FEUIL, seg=2)
for i in range(12): ball(-8.8 + 17.6 * hsh("hx", i), -2.4 + 4.8 * hsh("hy", i), 6.2 + 1.2 * hsh(i), (1.7, 1.5, 1.1), "@0" + (":1.14" if i % 2 else ":.9"), FEUIL, 8, 6, 0)
model("grille"); box(-10, -1.1, 0, 10, 1.1, 3, PIERRE, .25); [box(-8.75 + 2.5 * k - .28, -.28, 3, -8.75 + 2.5 * k + .28, .28, 10.4, ENCRE, trait=0) for k in range(8)]; box(-10, -.4, 4.2, 10, .4, 4.9, ENCRE, trait=1); box(-10, -.4, 9, 10, .4, 9.7, ENCRE, trait=1)
model("cloture"); [box(-10 + 2.5 * k + .3, -.35, .6, -10 + 2.5 * k + 2.1, .35, 7 + .5 * (k % 2), "@0", trait=1) for k in range(8)]; [box(-10, -.7, z, 10, -.3, z + .9, "@0:.85", trait=0) for z in (2, 5)]
model("pilier"); box(-2.4, -2.4, 0, 2.4, 2.4, 13, PIERRE, .3); box(-3, -3, 13, 3, 3, 14.4, ENCRE, .3); ball(0, 0, 16, 1.9, "#FFEFC2", LAMPE, 12, 8)
model("totem")                                                       # le totem des urgences, sa face vers +y : la croix, le mot, la flèche
box(-8.4, -2.2, 0, 8.4, 2.2, 1.6, "#C9BFB0", .3); box(-7.6, -1.7, 1.2, 7.6, 1.7, 33, "#F4796B", .7, seg=2); [box(a, 1.4, b, c, 2.1, d, BLANC, trait=1) for a, b, c, d in ((-4.4, 22.6, 4.4, 25.6), (-1.5, 19.7, 1.5, 28.5))]; texte("URGENCES", 0, 1.8, 15, 2.45, BLANC); box(-5.6, 1.6, 12.4, 5.6, 1.9, 12.8, BLANC, trait=0); box(-4, 1.6, 8.4, 2, 1.95, 9.4, BLANC, trait=0); prisme([(1.4, 6.8), (5, 8.9), (1.4, 11)], 1.6, 1.95, BLANC, "y", trait=0)
model("enseigneH")                                                   # le mur d'entrée : HÔPITAL, en lettres pleines
box(-27, -2.2, 0, 27, 2.2, 9.6, PIERRE, .4); box(-28, -2.8, 9.4, 28, 2.8, 10.8, ENCRE, .3); texte("HÔPITAL", 2.6, 2.4, 5.4, 6.6, ENCRE, ep=.5); [box(-24.6 + a, 2, b, -24.6 + c, 2.9, d, "#F4796B", trait=0) for a, b, c, d in ((0, 4.6, 6, 6.8), (1.9, 2.7, 4.1, 8.7))]
for i in range(9): ball(-24 + 6 * i, 4.6, 1, (2.4, 1.8, 1.4), (VERT, VERT2)[i % 2], FEUIL, 8, 6)
for i in range(16): ball(-25 + 3.3 * i, 5.4 + .6 * (i % 2), 2, .62, ("#FFCB47", "#FFFFFF", "#F4796B")[i % 3], u=6, v=4, trait=0)
model("drapeau"); cyl(0, 0, 0, 1, 1.6, PIERRE, n=12); tube([(0, 0, 0), (0, 0, 40)], [.55, .35], "#DCE4EC", 7); ball(0, 0, 40.4, .8, "#FFCB47", u=8, v=6)
P_ = [(.4 + 12 * t, 1.1 * sin(t * 5.2) * t) for t in [k / 6 for k in range(7)]]
def etoffe(a, b, dy=0): return [[(P_[i][0], P_[i][1] + dy, a - .8 * i / 6), (P_[i + 1][0], P_[i + 1][1] + dy, a - .8 * (i + 1) / 6), (P_[i + 1][0], P_[i + 1][1] + dy, b - .8 * (i + 1) / 6), (P_[i][0], P_[i][1] + dy, b - .8 * i / 6)] for i in range(6)]
[prisme([(P_[i][0], P_[i][1]), (P_[i + 1][0], P_[i + 1][1]), (P_[i + 1][0], P_[i + 1][1] - .3), (P_[i][0], P_[i][1] - .3)], 31.4 - .15 * i, 39.4 - .15 * i, "@2", "z", trait=1) for i in range(6)]
model("oeuvre")                                                      # l'œuvre du parvis : un battement de cœur, debout sur son socle, face à +x et à +y
cyl(0, 0, 0, 2.2, 9, PIERRE, n=20, bevel=.4); cyl(0, 0, 2, 3.2, 7.4, BLANC, n=20, bevel=.3); K_ = 1 / math.sqrt(2); tube([(u * K_, -u * K_, z) for u, z in ((-10, 11), (-5.8, 11), (-4.4, 14), (-3, 11), (-1.6, 7.4), (.8, 27), (3, 5.6), (4.4, 12.4), (5.8, 11), (10, 11))], 1.05, "#F4796B", 9, BRIL); [cyl(u * K_, -u * K_, 2, 10.6, .55, ZINC, n=8) for u in (-9.2, 9.2)]
model("fontaine"); cyl(0, 0, 0, 3.6, 15, PIERRE, n=24, bevel=.4); cyl(0, 0, 3.4, 3.75, 13.2, "#8ED3EA", n=24, f=BRIL, trait=0); cyl(0, 0, 3, 9, 1.8, PIERRE, n=12, bevel=.2); cyl(0, 0, 8.6, 10.2, 6.2, PIERRE, n=18, r2=7, bevel=.2); cyl(0, 0, 10, 10.4, 6, "#A9E0F0", n=18, f=BRIL, trait=0); cyl(0, 0, 10, 15, 1, PIERRE, n=10); [tube(courbe([(0, 0, 15), (cos(a) * 2, sin(a) * 2, 17), (cos(a) * 4.4, sin(a) * 4.4, 15), (cos(a) * 5, sin(a) * 5, 10.4)], 3), .35, "#D7F1F8", 5, BRIL, 0) for a in [2 * pi * k / 6 for k in range(6)]]
model("banc"); [box(-8, -2 + 1.5 * i, 4.1, 8, -.8 + 1.5 * i, 4.7, BOIS, .1, trait=1) for i in range(3)]; [box(-8, -3.1 - .8 * k, 5.9 + 1.7 * k, 8, -2.7 - .8 * k, 7.1 + 1.7 * k, BOIS, .1, trait=1) for k in range(2)]
for x in (-6, 6): box(x - .35, -2.2, 0, x + .35, -1.4, 4.2, ENCRE, trait=1); box(x - .35, 1.2, 0, x + .35, 2, 4.2, ENCRE, trait=1); box(x - .35, -4.2, 4.2, x + .35, -3.2, 9, ENCRE, trait=0)
model("bac"); box(-5, -5, 0, 5, 5, 5.4, "@2", .4); box(-4.2, -4.2, 5.2, 4.2, 4.2, 5.6, "#6B4B36", trait=0); [ball(cos(a) * 2.2, sin(a) * 2.2, 7, (2.6, 2.6, 2.2), (VERT, VERT2)[k % 2], FEUIL, 9, 7) for k, a in enumerate([.4, 2.1, 3.7, 5.3])]; [ball(cos(a) * 2.9, sin(a) * 2.9, 9, .7, ("#FFCB47", "#FFFFFF", "#F4796B")[k % 3], u=6, v=4, trait=0) for k, a in enumerate([k * .7 for k in range(9)])]
model("massif")                                                      # un massif fleuri, rond et bas
cyl(0, 0, 0, .9, 9.5, "#8A6A4C", n=20)
for i in range(26): a = i * 2.4; r = 8.6 * math.sqrt((i + .5) / 26); ball(cos(a) * r, sin(a) * r, 1.4 + .6 * hsh(i), (1.9, 1.9, 1.6), (VERT, VERT2, VERTC)[i % 3], FEUIL, 7, 5, 0); ball(cos(a) * r, sin(a) * r, 3.4 + .6 * hsh(i), .85, ("@2", "#FFFFFF", "@2:1.15")[i % 3], u=6, v=4, trait=0)
model("borne"); cyl(0, 0, 0, 7.4, 1, ENCRE, n=10, bevel=.2); cyl(0, 0, 5.4, 6.4, 1.06, BLANC, n=10, trait=0)
model("lampe")                                                       # le réverbère : la crosse vers +y
cyl(0, 0, 0, 1.3, 1.5, GRIS, n=12, r2=.9); tube([(0, 0, 1)] + courbe([(0, 0, 14), (0, 0, 27), (0, .6, 30.5), (0, 3, 32.3), (0, 6, 32.4)], 3), .42, GRIS, 7); box(-1, 4.6, 32, 1, 9.4, 32.9, GRIS, .25); box(-.7, 5.2, 31.6, .7, 9, 32, "#FFF0C4", f=LAMPE, trait=0)
model("lampeB")                                                      # la lanterne des allées
cyl(0, 0, 0, 1.2, 1.4, GRIS, n=12, r2=.8); tube([(0, 0, 1), (0, 0, 17)], .45, GRIS, 7); cyl(0, 0, 17, 21.5, 1.5, "#FFF0C4", n=10, r2=2, f=LAMPE); cyl(0, 0, 21.4, 23, 2.6, GRIS, n=10, r2=.6)
model("feu")                                                         # le feu tricolore, tourné vers +y ; la lampe allumée est posée par le jeu
cyl(0, 0, 0, 1.2, 1.3, GRIS, n=12); tube([(0, 0, 1), (0, 0, 19)], .5, GRIS, 7); box(-1.9, -1.2, 17.6, 1.9, 1.4, 28.2, "#20303F", .4); [cyl(0, z, 1.3, 1.7, 1.15, c, "y", 12, trait=0) for z, c in ((26, "#6E2F33"), (22.9, "#6B5A2E"), (19.8, "#24563F"))]; [box(-1.5, 1.2, z + 1.1, 1.5, 2.6, z + 1.45, "#20303F", trait=0) for z in (26, 22.9, 19.8)]; box(-1.3, -.9, 9.4, 1.3, 1.1, 14.6, "#20303F", .3)
model("abribus"); box(-19, -5.4, 21, 19, 5.8, 22.6, ENCRE, .4); [cyl(x, -4.6, 0, 21, .6, ENCRE, n=8) for x in (-17.6, 17.6)]; box(-17.4, -4.9, 2.6, 17.4, -4.3, 20, "#BFE3EE", f=BRIL, trait=1); [box(x - .3, -5.1, 2, x + .3, -4.1, 21, BLANC, trait=0) for x in (-6, 6)]; box(-13, -3.4, 4.2, 9, -.2, 5, BOIS, .15); [box(x - .4, -3, 0, x + .4, -.6, 4.4, ENCRE, trait=0) for x in (-11, 7)]; box(17.3, -4.6, 2.2, 18.3, 4.4, 20, "@2", .3); box(18.2, -3.4, 4, 18.5, 3.4, 18, "#FFF4D0", f=LAMPE, trait=0); box(18.4, -2.4, 9.6, 18.6, 2.4, 12.6, "#5BB7E5", trait=0)
def mat_(z=19): tube([(0, 0, 0), (0, 0, z)], .38, GRIS, 6)
model("arretbus"); mat_(22); box(-3, -.5, 16, 3, .5, 23, "#2C6FD1", .3); texte("BUS", 0, .55, 20.4, 2.6, BLANC, ep=.12); box(-2.2, .4, 17, 2.2, .7, 18.4, "#FFCB47", trait=0)
model("panneauP"); mat_(); box(-3.6, .2, 16, 3.6, .9, 23.2, "#2C6FD1", .3); texte("P", 0, .95, 19.5, 5.6, BLANC, ep=.12)
model("panneauH"); mat_(); box(-3.6, .2, 16, 3.6, .9, 23.2, "#2C6FD1", .3); texte("H", 0, .95, 19.5, 5.6, BLANC, ep=.12)
model("sensInterdit"); mat_(); cyl(0, 20, .2, .9, 3.3, "#E5484D", "y", 20); box(-2.3, .8, 19.4, 2.3, 1.15, 20.7, BLANC, trait=0)
model("fleche"); mat_(13); prisme([(-11, 11), (9, 11), (12, 14), (9, 17), (-11, 17)], .2, 1, "@2", "y", .25); texte("AMBULANCES", -.6, 1.05, 14, 2.6, BLANC, ep=.12)
model("guerite"); box(-4.4, -3.6, 0, 4.4, 3.6, 6, "@2", .3); box(-4, -3.2, 6, 4, 3.2, 14, "#BFE3EE", f=BRIL, trait=0); [box(x - .35, y - .35, 6, x + .35, y + .35, 14, BLANC, trait=1) for x in (-4, 4) for y in (-3.2, 3.2)]; box(-5.4, -4.6, 14, 5.4, 4.6, 15.6, ENCRE, .3)
model("barriere"); box(-1.4, -1.6, 0, 1.4, 1.6, 9.6, "#FFCB47", .4)
model("recharge"); box(-1.3, -1, 0, 1.3, 1, 11, BLANC, .4); box(-.9, .9, 7, .9, 1.15, 9.6, "#35C46A", f=LUM, trait=0); tube(courbe([(1.2, 0, 8), (2.4, .6, 5), (1.8, 1.2, 2.6), (1.3, .6, 5.6)], 3), .22, ENCRE, 5)
def bici(x, y, c, s=1.0):
    """Un vélo garé, le long de y."""
    [anneau(x, y + q, 3.1 * s, 2.7 * s, .24, "#20272F", "x", 16, 5, trait=1) for q in (-5 * s, 5 * s)]; [tube([(x, y + a[0] * s, a[1] * s), (x, y + b[0] * s, b[1] * s)], .27, c, 5, trait=1) for a, b in (((-5, 3.1), (-1.4, 3.2)), ((-1.4, 3.2), (-2, 7.6)), ((-1.4, 3.2), (3.8, 7.6)), ((-2, 7), (3.8, 7.4)), ((5, 3.1), (3.7, 8.6)), ((-5, 3.1), (-2, 7)))]; box(x - .7, y - 3.6 * s, 7.6 * s, x + .7, y - .8 * s, 8.3 * s, "#2B3A4E", trait=0); tube([(x - 1.9, y + 3.2 * s, 9.2 * s), (x, y + 3.7 * s, 8.9 * s), (x + 1.9, y + 3.2 * s, 9.2 * s)], .25, "#2B3A4E", 5, trait=0)
model("abrivelo")                                                    # cinq vélos sous un toit courbe : 38 × 18
P = [(-8 + 16 * t, 19.5 + 2.6 * sin(pi * (.12 + .76 * t))) for t in [k / 7 for k in range(8)]]; prisme(P + [(y, z + .7) for y, z in P[::-1]], -18.5, 18.5, "#BFE3EE", f=BRIL); [tube([(x, -7, 0), (x, -7, 20.6)], .5, ENCRE, 7) for x in (-17, 0, 17)]; [tube([(x, -7, 17), (x, 7.4, 20.6)], .4, ENCRE, 6) for x in (-17, 0, 17)]
[bici(-14.6 + 5.8 * k, 0, c) for k, c in enumerate(("#F4796B", "#5BB7E5", "#FFCB47", "#3FB8AF", "#B7A3E8", "#34507A")) if k != 3]
model("velogare"); bici(0, 0, "@2"); tube([(1, -3, 0), (1, -3, 7), (1, 3, 7), (1, 3, 0)], .35, ZINC, 6)
model("dechets")                                                     # le local déchets : trois murs, un toit, quatre bacs
box(-17, -8, 0, 17, -7, 12, PIERRE, .2); [box(s * 17 - .5, -8, 0, s * 17 + .5, 6, 12, PIERRE, .2) for s in (-1, 1)]; box(-18.4, -9, 12, 18.4, 0, 13.4, ENCRE, .3)
for k, c in enumerate(("#4E9F5B", "#FFCB47", "#5B6B7D", "#F4796B")): x = -12 + 8 * k; box(x - 2.9, -2, 1.2, x + 2.9, 4, 8, c, .4); box(x - 3.2, -2.4, 7.9, x + 3.2, 4.6, 9, c, .3); [cyl(1, 3.4, x + s * 2 - .4, x + s * 2 + .4, 1, "#20272F", "x", 8, trait=0) for s in (-1, 1)]
model("cuveO2")                                                      # la cuve d'oxygène, dans son enclos
box(-14, -9, 0, 14, 9, 1, "#C9D3DC", .2); cyl(-3, 0, 3, 33, 5.6, BLANC, n=20, bevel=.8); ball(-3, 0, 32.6, (5.4, 5.4, 2.6), BLANC, u=18, v=8); cyl(-3, 0, 23, 26, 5.75, "#5BB7E5", n=20, trait=0); texte("O2", -3, 5.75, 17.5, 5, "#2C6FD1", ep=.15); [cyl(-3 + cos(a) * 4, sin(a) * 4, .8, 4, .7, GRIS, n=6) for a in (.8, 2.4, 4, 5.5)]; box(6, -4, 1, 12, 4, 9, "#DCE4EC", .3); tube([(2, 0, 5), (6, 0, 5)], .4, ZINC, 6)
for s in (-1, 1): [box(-14 + 4 * k - .2, s * 8.6 - .2, 1, -14 + 4 * k + .2, s * 8.6 + .2, 9, GRIS, trait=0) for k in range(8)]; box(-14, s * 8.6 - .3, 8.4, 14, s * 8.6 + .3, 9.2, GRIS, trait=1)
model("groupe"); box(-10, -5, 0, 10, 5, 1, "#C9D3DC"); box(-9, -4.2, 1, 9, 4.2, 11, "@2", .4); [box(-7 + 2.4 * k, 4.1, 3, -5.4 + 2.4 * k, 4.4, 8.6, "#2B3A4E", trait=0) for k in range(4)]; cyl(5, 0, 11, 15, .8, GRIS, n=8); box(4, 4.1, 4, 7.6, 4.4, 8, "#FFCB47", trait=0)
model("quai")                                                        # le quai de livraison : une dalle, deux portes sectionnelles, un auvent
box(-22, -11, 0, 22, 3, 7, "#C9D3DC", .3); box(-22.4, 2.6, 5.4, 22.4, 3.6, 7, "#FFCB47", trait=1); box(-22, -13, 0, 22, -9, 25, "#EEF2F6", .4); box(-23, -13, 24, 23, 5, 25.8, ENCRE, .3); [box(x - 2, 3, 1, x + 2, 4, 5, "#2B3A4E", .3) for x in (-16, -6, 6, 16)]; [box(-3 + 4 * k, -6, 7, .6 + 4 * k, -2.6, 10.4 - k, "#D9B48A", .15) for k in range(2)]
for x in (-11, 11): box(x - 7, -9.2, 7, x + 7, -8.4, 21, ZINC, trait=1); [box(x - 6.6, -8.5, 7.6 + 3.3 * j, x + 6.6, -8.2, 10.4 + 3.3 * j, "#DCE4EC", trait=0) for j in range(4)]
model("heli")                                                        # l'hélicoptère sanitaire, pales arrêtées : 60 de long
ball(0, 8, 10, (7.2, 13, 7), "#FBFCFD", u=22, v=14); ball(0, 13.4, 10.8, (6.2, 8.6, 5.4), "#24435C", BRIL, 20, 12); box(-7.35, 1, 8.2, 7.35, 12, 9.6, "#E23B3B", trait=0); tube([(0, -3, 11.6), (0, -14, 12.6), (0, -33, 14.2)], [4.6, 2.4, 1.3], "#FBFCFD", 12); prisme([(-29, 14), (-36, 23), (-38.5, 23), (-34, 13)], -.6, .6, "#E23B3B"); box(-6.5, -26, 13.6, 6.5, -23, 14.2, "#E23B3B", .2); cyl(0, 3, 16, 20.4, 1.2, GRIS, n=10); box(-3.6, -3, 15, 3.6, 9, 18, "#FBFCFD", 1.1, seg=2)
[prisme([(cos(a) * 2 - sin(a) * .9, 3 + sin(a) * 2 + cos(a) * .9), (cos(a) * 32 - sin(a) * 1.1, 3 + sin(a) * 32 + cos(a) * 1.1), (cos(a) * 32 + sin(a) * 1.1, 3 + sin(a) * 32 - cos(a) * 1.1), (cos(a) * 2 + sin(a) * .9, 3 + sin(a) * 2 - cos(a) * .9)], 20.2, 20.7, "#46525E", "z") for a in (.5, .5 + pi / 2, .5 + pi, .5 + 3 * pi / 2)]
for s in (-1, 1): tube(courbe([(s * 7.6, -7, 1), (s * 7.6, 14, 1), (s * 7.6, 19, 1.8), (s * 7.6, 21, 3.4)], 3), .55, GRIS, 7); [tube([(s * 7.6, y, 1), (s * 4, y, 6)], .5, GRIS, 6) for y in (0, 12)]
ball(0, 20.6, 7, .8, "#FFF6D6", LAMPE, 8, 6, 0)
model("manche"); tube([(0, 0, 0), (0, 0, 27)], .5, BLANC, 7); [cyl(26 - .5 * k, 0, .6 + 3 * k, 3.6 + 3 * k, 1.9 - .28 * k, "#F4796B" if k % 2 == 0 else BLANC, "x", 10, r2=1.9 - .28 * (k + 1), trait=1) for k in range(4)]
model("feuheli"); cyl(0, 0, 0, 1, 1.1, GRIS, n=10); ball(0, 0, 1.2, (.9, .9, .7), "#7CF0B0", LAMPE, 8, 6, 0)
# ---------------------------------------------------------------- le mobilier de la ville
def ombrelle(r, z, h, col="@2"):
    for k in range(8): a, b = pi * k / 4, pi * (k + 1) / 4; A, B, z0 = (cos(a) * r, sin(a) * r), (cos(b) * r, sin(b) * r), z - h; poly([[(0, 0, z), (*A, z0), (*B, z0)], [(0, 0, z - 1.2), (*B, z0 - 1.2), (*A, z0 - 1.2)], [(*A, z0), (*A, z0 - 1.2), (*B, z0 - 1.2), (*B, z0)]], col if k % 2 else BLANC, 1)
def chaise(x, y, a):
    c, s = cos(a), sin(a); q = lambda u, v: (x + c * u - s * v, y + s * u + c * v)
    prisme([q(-1.6, -1.6), q(1.6, -1.6), q(1.6, 1.6), q(-1.6, 1.6)], 4, 4.6, "@2:.9", "z", trait=1); prisme([q(-1.6, 1.2), q(1.6, 1.2), q(1.6, 1.7), q(-1.6, 1.7)], 4.6, 8.8, "@2:.9", "z", trait=1); [tube([(*q(u, v), 0), (*q(u, v), 4)], .22, GRIS, 4, trait=0) for u in (-1.3, 1.3) for v in (-1.3, 1.3)]
model("terrasse"); cyl(0, 0, 0, .6, 2.2, GRIS, n=12); tube([(0, 0, .5), (0, 0, 21.4)], .35, BLANC, 6); cyl(0, 0, 6.8, 7.4, 3.8, BLANC, n=16, bevel=.15); ombrelle(9.6, 23, 4.4); [chaise(cos(a) * 6, sin(a) * 6, a - pi / 2) for a in (.2, 2.3, 4.2)]      # une table, son parasol, trois chaises
model("chevalet"); prisme([(-1.6, 0), (-.2, 9.4), (.2, 9.4), (1.6, 0)], -2.6, 2.6, "#2B3A4E", trait=1)
model("etal"); box(-9, -4, 0, 9, 4, 6, BOISF, .2)
for i in range(3):
    for j in range(2): box(-8.6 + 5.8 * i, -3.6 + 3.8 * j, 6, -3.2 + 5.8 * i, -.2 + 3.8 * j, 7.4, BOIS, trait=1); [ball(-7.6 + 5.8 * i + 1.7 * k, -2 + 3.8 * j, 7.7, .95, ("#F4796B", "#FFCB47", "#8FCF7A", "#F0803C", "#B7A3E8", "#E5484D")[i * 2 + j], u=6, v=5, trait=0) for k in range(3)]
model("poubelle"); cyl(0, 0, 0, 8, 1.9, "#4E7F6B", n=12, r2=2.2); cyl(0, 0, 7.6, 8.6, 2.5, "#2B3A4E", n=12)
model("boite"); box(-2.2, -1.6, 4, 2.2, 1.6, 12, "#FFCB47", .7, seg=2); [cyl(x, 0, 0, 4.2, .4, GRIS, n=6) for x in (-1.4, 1.4)]; box(-1.5, 1.5, 9, 1.5, 1.8, 9.7, "#2B3A4E", trait=0)
model("toboggan"); [tube([(x, y, 0), (x, y, 15)], .5, "#FFCB47", 7) for x in (-3.4, 3.4) for y in (-10, -4)]; box(-3.8, -10.4, 9, 3.8, -3.6, 9.8, "#5BB7E5", .15); prisme([(-3.8, 9.6), (9, 1.2), (12, 1), (12, 1.6), (9.2, 1.9), (-3.8, 10.4)], -2.6, 2.6, "#F4796B"); [prisme([(-3.8, 9.6), (9, 1.2), (12, 1), (12, 3), (9, 3.4), (-3.8, 12)], a, a + .5, "#F4796B", trait=1) for a in (-3.1, 2.6)]; [box(-3, -11, 1.8 + 2.2 * k, 3, -10.2, 2.5 + 2.2 * k, BOIS, trait=1) for k in range(4)]
poly([[(-4.6, -11, 15), (4.6, -11, 15), (0, -7, 20)], [(4.6, -11, 15), (4.6, -3, 15), (0, -7, 20)], [(4.6, -3, 15), (-4.6, -3, 15), (0, -7, 20)], [(-4.6, -3, 15), (-4.6, -11, 15), (0, -7, 20)], [(-4.6, -11, 15), (-4.6, -3, 15), (4.6, -3, 15), (4.6, -11, 15)]], "#3FB8AF")
model("balancoire"); [tube([(x, y, 0), (x, 0, 18)], .5, "#5BB7E5", 7) for x in (-11, 11) for y in (-6, 6)]; tube([(-11, 0, 18), (11, 0, 18)], .55, "#5BB7E5", 7)
for x in (-5, 5): [tube([(x + s * 1.6, 0, 18), (x + s * 1.6, 0, 5)], .15, GRIS, 4, trait=0) for s in (-1, 1)]; box(x - 2.2, -1.2, 4.4, x + 2.2, 1.2, 5, "#F4796B", .1)
model("piquenique"); box(-8, -2.8, 6.6, 8, 2.8, 7.4, BOIS, .15); [box(-8, s * 6.4 - 1.3, 3.8, 8, s * 6.4 + 1.3, 4.5, BOIS, .15) for s in (-1, 1)]; [tube([(x, s * 7, 0), (x, s * 1.6, 6.8)], .5, BOISF, 5) for x in (-5.6, 5.6) for s in (-1, 1)]; [box(x - .4, -6.6, 3.2, x + .4, 6.6, 3.9, BOISF, trait=0) for x in (-5.6, 5.6)]
model("piscine"); box(-14, -9, 0, 14, 9, .9, "#EFE7DA", .3); box(-11.4, -6.4, .5, 11.4, 6.4, 1.05, "#6CC7E8", f=BRIL, trait=1); [tube([(9, y, .8), (9, y, 3.6), (12.4, y, 3.6), (12.4, y, .8)], .3, ZINC, 5) for y in (-1.6, 1.6)]; anneau(-4, 1, 1.5, 1.7, .6, "#F4796B", u=14, v=6)
model("potager")
for y, c in ((-4, "#8FCF7A"), (4, "#5BB07A")): box(-10, y - 2.4, 0, 10, y + 2.4, 1.8, BOISF, .15); box(-9.4, y - 1.9, 1.7, 9.4, y + 1.9, 2, "#6B4B36", trait=0); [ball(-8 + 3.2 * k, y, 2.9, (1.4, 1.4, 1.2), c if k % 2 else "#6BBF7F", FEUIL, 7, 5) for k in range(6)]
[ball(-6.4 + 6.4 * k, 4.6, 4, .7, "#E5484D", u=6, v=5, trait=0) for k in range(3)]
model("transat"); prisme([(-6, 3.6), (3, 3.6), (7, 8.4), (7, 9), (2.8, 4.4), (-6, 4.4)], -2.4, 2.4, "@2", trait=1); [box(x - .35, -5.6, 0, x + .35, 3.6, 3.7, BLANC, trait=1) for x in (-2.1, 2.1)]
model("parasol"); cyl(0, 0, 0, 1, 2.4, PIERRE, n=12); tube([(0, 0, .8), (0, 0, 24.6)], .4, BLANC, 6); ombrelle(12, 26, 5)
model("peniche"); prisme([(-30, -9), (24, -9), (34, 0), (24, 9), (-30, 9)], 0, 6, "@2", "z", .5); prisme([(-29, -7.6), (23, -7.6), (31, 0), (23, 7.6), (-29, 7.6)], 5.9, 6.6, BOIS, "z", trait=0); box(-26, -6.4, 6.4, -4, 6.4, 16, "@0", .4); box(-27, -7.4, 16, -3, 7.4, 17.4, ENCRE, .3); [vitre("S", 0, 6.4, -24 + 6.6 * k, -19.6 + 6.6 * k, 9, 13.6, .4) for k in range(3)]; box(-4.4, -4, 9, -3.6, 4, 14, JOUR, f=VITRE, trait=0, col2=SOIRS[0]); [box(2 + 7 * k, -5, 6.5, 7 + 7 * k, 5, 9, ("#8FCF7A", "#FFCB47", "#F4796B")[k], .3) for k in range(3)]; tube([(-15, 0, 17), (-15, 0, 26)], .4, BLANC, 6)
model("nenuphar"); [cyl(x, y, 0, .25, r, "#6BBF7F", n=12) for x, y, r in ((0, 0, 2.2), (4, 2, 1.6), (-3, 3, 1.8))]; ball(.6, 0, .9, .9, "#FF9DB6", u=8, v=5)
model("canard"); ball(0, 0, .9, (1, 1.7, .9), "#FFFFFF", u=10, v=7); ball(0, 1.5, 2.4, .75, "#FFFFFF", u=9, v=6); box(-.35, 2.1, 2.1, .35, 3, 2.6, "#F2A33A", trait=0)
model("caillou"); ball(0, 0, .8, (2.6, 2, 1.6), "#C6CDD4", u=8, v=5); ball(2.4, 1.2, .4, (1.5, 1.2, 1), "#B4BDC6", u=7, v=5)
# ---------------------------------------------------------------- ce qui stationne
def entre(a, b): return min(a, b), max(a, b)
def roues(w, y0, y1, r=3.3, hub="#D5DDE4"):
    for y in (y0, y1):
        for s in (-1, 1): cyl(r, y, *entre(s * (w - 1.8), s * (w + .2)), r, "#20272F", "x", 16, bevel=.3); cyl(r, y, *entre(s * w, s * (w + .35)), r * .58, hub, "x", 12, trait=0); anneau(s * (w - .1), y, r, r + .75, .38, "#39434E", "x", 16, 4, trait=0)
def phares(w, y0, y1, z):
    for s in (-1, 1): ball(s * w, y1, z, (1.7, .8, 1), "#FFF6D6", LAMPE, 10, 7); box(s * w - 1.4, y0 - .3, z - .6, s * w + 1.4, y0 + .4, z + .7, "#EF4444", .2, trait=1)
def chocs(w, z0, z1, *L): [box(-w, min(y, y + s * 1.6), z0, w, max(y, y + s * 1.6), z1, "#39434E", .5) for y, s in L]
def carreau(P, w, *cotes): [prisme(P, a, a + .3, "#24435C", f=BRIL, trait=0) for a in (-w - .15, w - .15)]
model("auto")                                                        # la berline : 17 × 40
prisme([(-19.4, 3.4), (-19.8, 6), (-19, 9), (-15, 10), (10, 9.8), (18.8, 8.4), (20, 6.2), (19.5, 3.4)], -8.5, 8.5, "@0", bevel=1.1); prisme([(-15.6, 9), (-8.2, 14.6), (4.2, 14.2), (10, 9)], -7.5, 7.5, "@0", bevel=.8); prisme([(9.55, 9.85), (4.5, 14.4), (3.9, 14), (8.6, 9.6)], -6.3, 6.3, "#24435C", f=BRIL, trait=0); prisme([(-15.2, 9.9), (-8.5, 14.7), (-8, 14.1), (-14, 9.7)], -6.2, 6.2, "#24435C", f=BRIL, trait=0)
carreau([(7.3, 10.2), (3.6, 13.5), (-1.2, 13.7), (-1.2, 10.2)], 7.5); carreau([(-1.9, 10.2), (-1.9, 13.7), (-7.6, 13.9), (-12, 10.2)], 7.5); box(-8.1, -17.4, 2.8, 8.1, 17.4, 4.4, "#39434E", .3); chocs(8.2, 3.6, 5.8, (-18.6, -1), (18.8, 1)); roues(8.6, -12.2, 12.2); phares(6, -19.6, 19.2, 7)
[box(-2.6, y - .2, 4.6, 2.6, y + .2, 5.8, BLANC, trait=0) for y in (-20.2, 20.5)]; [box(s * 8.4, 6.4, 10.3, s * 9.8, 7.6, 11.7, "@0", .3) for s in (-1, 1)]
model("citadine")                                                    # 16 × 33, haute sur pattes
prisme([(-16, 3.4), (-16.4, 6), (-15.8, 10), (11, 9.8), (15.8, 8.2), (16.6, 6), (16, 3.4)], -8, 8, "@0", bevel=1.1); prisme([(-15.2, 9), (-13, 16), (4, 15.8), (10.6, 9)], -7.2, 7.2, "@1", bevel=.9); prisme([(10.2, 9.8), (4.5, 15.7), (3.8, 15.2), (9, 9.5)], -6, 6, "#24435C", f=BRIL, trait=0); prisme([(-15.7, 10.2), (-13.6, 15.6), (-13, 15.2), (-15, 10)], -5.8, 5.8, "#24435C", f=BRIL, trait=0); carreau([(8, 10), (3.6, 14.8), (-11.8, 15), (-13.4, 10)], 7.2); [box(s * 7, -3.4, 9.8, s * 7.5, -2.4, 15, "@1", trait=0) for s in (-1, 1)]
box(-7.7, -14.4, 2.8, 7.7, 14.4, 4.4, "#39434E", .3); chocs(7.7, 3.4, 5.6, (-15.4, -1), (15.4, 1)); roues(8.1, -10, 10.2, 3.2); phares(5.6, -16.2, 15.8, 7.2)
model("fourgon")                                                     # l'utilitaire : 20 × 50
prisme([(-24, 3.6), (-24.6, 7), (-24, 23.4), (10, 24), (16.4, 14.6), (23.6, 12), (25, 7), (24, 3.6)], -9.8, 9.8, "@0", bevel=1.2); prisme([(16.6, 14.7), (10.6, 23.3), (10, 22.8), (15.6, 14.2)], -8.4, 8.4, "#24435C", f=BRIL, trait=0); carreau([(14.4, 14.6), (9.6, 21.4), (3, 21.6), (3, 14.6)], 9.8); [box(s * 9.6, -22, 11, s * 10.05, .6, 16, "@2", trait=0) for s in (-1, 1)]; box(-9.4, -22, 2.8, 9.4, 21, 4.6, "#39434E", .3); chocs(9.4, 3.4, 6, (-23.6, -1), (23.8, 1)); roues(9.9, -15, 15.4, 3.6); phares(7, -24.6, 24.2, 9); box(-.3, -24.9, 5, .3, -24.4, 23, "#8C9AA7", trait=0)
model("camion")                                                      # le camion de livraison : 23 × 66
box(-11.5, -33, 7, 11.5, 13, 34, "@0", .6); [box(s * 11.2, -30, 16, s * 11.8, 10, 25, "@2", trait=0) for s in (-1, 1)]; prisme([(14.5, 4), (14.5, 26), (24, 26), (31, 17), (32.4, 10), (32, 4)], -10.6, 10.6, "@2", bevel=1); prisme([(31, 17), (24.6, 25.4), (24, 24.8), (30, 16.6)], -9, 9, "#24435C", f=BRIL, trait=0); carreau([(29, 16.6), (24, 23.6), (17, 23.6), (17, 16.6)], 10.6); box(-9, -31, 4, 9, 30, 7.2, "#39434E", .3); roues(11, -20, 23, 4.4); phares(7.6, -33, 32, 8); box(-10.4, -33.5, 8, 10.4, -33, 32.6, "#DCE4EC", trait=1); box(-.3, -33.8, 8, .3, -33.3, 32.6, GRIS, trait=0)

# ---------------------------------------------------------------- les arbres : la couleur du feuillage vient de l'exemplaire
BOSSES = [(i * 2.4, 1 - (i + .5) / 11 * 1.8) for i in range(11)]
def bosse(p, s):
    k = max(p.dot(Vector((cos(a + s) * math.sqrt(1 - z * z), sin(a + s) * math.sqrt(1 - z * z), z))) for a, z in BOSSES); t = max(0, min(1, (k - .7) / .28)); return .88 + .19 * t * t * (3 - 2 * t)
def touffe(x, y, z, r, k=1.0, s=0, sub=3, plat=.92, trait=2):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts: p = v.co.normalized(); v.co = p * bosse(p, s)
    bmesh.ops.transform(bm, matrix=Matrix.Translation((x, -y, z)) @ Matrix.Diagonal((r, r, r * plat, 1)), verts=bm.verts); put(bm, f"@0:{k}", FEUIL, trait=trait)
def eclats(x, y, z, r, s, n=6):
    """Des coups de lumière sur la touffe : de petites pastilles claires, du côté du soleil."""
    for i in range(n): a, h = i * 2.4 + s, .35 + .55 * ((i * .618 + s) % 1); q = math.sqrt(1 - h * h); ball(x + cos(a) * q * r * .95, y + sin(a) * q * r * .95, z + h * r * .9, (r * .17, r * .17, r * .13), "@0:1.25", FEUIL, 6, 4, 0)
def tronc(h, r=1.25, c="#8B6B4E"): tube([(0, 0, 0), (0, 0, 1.2), (.1, 0, h * .5), (0, 0, h)], [r * 1.5, r * 1.05, r * .85, r * .7], c, 8)
model("arbreRond"); tronc(17); touffe(0, 0, 24, 9.4, 1, .3); touffe(6, -2.6, 20.4, 6, .9, 1.4, 2); touffe(-5.8, 2, 21, 6, .95, 2.2, 2); touffe(.4, 6, 20.6, 5.6, .9, 3.1, 2); eclats(0, 0, 24, 9.4, .4, 8); eclats(-5.8, 2, 21, 6, 2, 3)
model("arbreHaut"); tronc(20, 1.2); touffe(0, 0, 24, 7.6, .92, .8); touffe(.8, .4, 32, 6.4, 1, 1.7); touffe(-.4, 0, 39, 4.6, 1.05, 2.4, 2); eclats(.8, .4, 32, 6.4, 1.1, 6); eclats(0, 0, 24, 7.6, .2, 5)
model("arbreRue")                                                    # l'arbre d'alignement : une boule taillée, sa grille au pied
box(-4.6, -4.6, 0, 4.6, 4.6, .25, "#8A7A66", trait=1); [box(-4.2 + 1.5 * k, -4.4, .2, -3.6 + 1.5 * k, 4.4, .45, "#5B6B7D", trait=0) for k in range(6)]; tronc(18, .95); touffe(0, 0, 25, 8.2, 1, 1.2); eclats(0, 0, 25, 8.2, .7, 8)
model("conifere"); tronc(8, 1.1); [cyl(0, 0, 6 + 8 * k, 19 + 7.4 * k, 9.4 - 2.3 * k, f"@0:{.9 + .08 * k}", n=12, r2=.6, bevel=.5, f=FEUIL) for k in range(3)]
model("cypres"); tronc(5, .9); touffe(0, 0, 16, 4.4, .95, .5, 3, 2.9)
model("arbuste"); touffe(0, 0, 3.2, 4.2, 1, .4, 2); touffe(3.4, 1.4, 2.4, 3, .92, 1.8, 2); touffe(-3.2, 1, 2.6, 3.1, .96, 2.9, 2); [ball(cos(a) * 3.4, 1 + sin(a) * 2.8, 5.4 + (k % 2), .6, ("#FFFFFF", "@2")[k % 2], u=6, v=4, trait=0) for k, a in enumerate([k * .9 for k in range(7)])]
model("herbes"); [touffe(x, y, .5, r, k, x, 1, .55, 0) for x, y, r, k in ((0, 0, 1.7, 1.12), (2.4, 1, 1.2, 1.2))]
model("fleurs")
for x, y, c in ((0, 0, "@2"), (2, 1.2, "#FFFFFF"), (-1.6, 1.6, "@2"), (.8, -1.8, "#FFCB47")): tube([(x, y, 0), (x, y, 1.6)], .15, "#5BB07A", 4, trait=0); ball(x, y, 1.9, (.75, .75, .45), c, u=6, v=4, trait=0)

# ---------------------------------------------------------------- ce qui roule et ce qui court : des os, comme dans models.py
RIG = {}
def os_(i):
    global OS
    OS = i
model("bus", True)                                                   # 23 × 80, l'avant vers +y. Os 1 et 2 : les essieux
box(-11.2, -39, 4.4, 11.2, 39, 31, "prop", 2.2, seg=3); box(-10.8, -38, 3, 10.8, 38, 6, "#39434E", .5); box(-10, -34, 30.6, 10, 34, 32.4, "#EEF2F6", .7); box(-6, -20, 32, 6, -4, 34.6, "#DCE4EC", .6)
box(-9.8, 38.4, 13, 9.8, 39.35, 28, "#24435C", .4, BRIL, 0); box(-7, 39, 28, 7, 39.5, 30.4, "#20303F", .2); texte("CENTRE", 0, 39.55, 29.15, 2, "#FFCB47", f=LUM, ep=.06); box(-9, -39.35, 16, 9, -38.6, 27, "#24435C", .3, BRIL, 0)
for s in (-1, 1):
    [box(s * 11, -36 + 14.4 * k, 15.4, s * 11.35, -23 + 14.4 * k, 27, "#24435C", 0, BRIL, 0) for k in range(5)]; box(s * 11, -38, 9.6, s * 11.35, 38, 11, "#FFFFFF", trait=0)
    ball(s * 7.6, 38.9, 8.6, (2, .8, 1.3), "#FFF6D6", LUM, 10, 7, 0); box(s * 8 - 1.6, -39.4, 9, s * 8 + 1.6, -38.8, 12, "#EF4444", .2, LUM, 0); tube([(s * 10.6, 37.6, 27), (s * 12.8, 39.6, 26.4)], .35, "#39434E", 6); box(s * 13 - .9, 39, 21.8, s * 13 + .9, 40, 26, "#39434E", .3); [anneau(s * 11.15, y, 4.4, 5.1, .5, "#39434E", "x", 18, 5, trait=0) for y in (-23, 24)]
for y in (-6, 19): box(-11.5, y, 5, -11, y + 9.6, 27, "#C6D2DC", .1, trait=1); [box(-11.7, y + .8 + 4.3 * k, 6.4, -11.4, y + 4.5 + 4.3 * k, 26, "#24435C", 0, BRIL, 0) for k in range(2)]
for i, y in ((1, 24), (2, -23)):
    os_(i)
    for s in (-1, 1): cyl(4.4, y, *entre(s * 8.8, s * 11.3), 4.4, "#20272F", "x", 20, bevel=.4); cyl(4.4, y, *entre(s * 11, s * 11.6), 2.6, "#D5DDE4", "x", 14, trait=0); [cyl(4.4 + sin(q) * 1.6, y + cos(q) * 1.6, *entre(s * 11.4, s * 11.75), .45, "#46525E", "x", 6, trait=0) for q in [2 * pi * k / 5 for k in range(5)]]
RIG["bus"] = [[0, 0, 0], [0, 24, 4.4], [0, -23, 4.4]]
model("cycliste", True)                                              # os 1 et 2 les roues, 3 le pédalier, 4 et 5 les cuisses, 6 et 7 les jambes
[tube([(0, *a), (0, *b)], .3, "prop", 6) for a, b in (((-5, 3.2), (-1.2, 3.3)), ((-1.2, 3.3), (-2, 8)), ((-1.2, 3.3), (3.8, 8.4)), ((-1.9, 7.4), (3.7, 8.1)), ((5, 3.2), (3.7, 9.4)), ((-5, 3.2), (-1.9, 7.4)))]; box(-.95, -3.8, 8, .95, -.8, 8.9, "#2B3A4E", .3); tube([(-2.4, 2.9, 10.6), (0, 3.5, 10.2), (2.4, 2.9, 10.6)], .3, "#2B3A4E", 6); box(-1.7, 4.6, 7.4, 1.7, 7.4, 9.8, "#C98F55", .3); box(-1.6, -7.6, 6.6, 1.6, -4, 7.1, "#5B6B7D", .1, trait=1)
box(-1.75, -3.2, 9, 1.75, -.9, 10.2, "bottom", .5, seg=2); prisme([(-3.3, 9.6), (-.9, 9.4), (1.2, 14.6), (-.9, 15.4)], -1.9, 1.9, "top", bevel=.7); [tube([(s * 1.9, .2, 14.4), (s * 2.5, 1, 12.4), (s * 2.2, 2.8, 10.9)], [.72, .62, .5], "top", 8) for s in (-1, 1)]; [ball(s * 2.2, 2.9, 10.9, .62, "skin", u=8, v=6) for s in (-1, 1)]
ball(0, .9, 18, (2.35, 2.25, 2.25), "skin", u=18, v=12); ball(0, .3, 18.9, (2.6, 2.75, 1.9), "accent", u=18, v=10); box(-2.2, 2, 18.6, 2.2, 3.4, 19, "accent", .15); [ball(s * .85, 2.95, 17.9, (.3, .14, .45), "#1B2533", u=8, v=6, trait=0) for s in (-1, 1)]; ball(0, 3.15, 17.2, (.22, .25, .2), "skin", u=6, v=5, trait=0); [ball(s * .85, -.7, 17.5, (1.4, 1.5, 1.3), "hair", u=10, v=7, trait=0) for s in (-1, 1)]
for i, y in ((1, 5), (2, -5)): os_(i); anneau(0, y, 3.2, 2.8, .3, "#20272F", "x", 24, 6); anneau(0, y, 3.2, 2.5, .1, "#C6D2DC", "x", 20, 4, trait=0); cyl(3.2, y, -.5, .5, .4, GRIS, "x", 8, trait=0); [tube([(0, y - 2.5 * cos(q), 3.2 - 2.5 * sin(q)), (0, y + 2.5 * cos(q), 3.2 + 2.5 * sin(q))], .06, "#C6D2DC", 4, trait=0) for q in (0, pi / 3, 2 * pi / 3)]
os_(3); cyl(3.3, -1.2, -.35, .35, .9, GRIS, "x", 12, trait=0)
for s in (-1, 1): tube([(s * .5, -1.2, 3.3), (s * .5, -1.2, 3.3 + s * 1.7)], .2, GRIS, 5, trait=0); box(s * .5, -1.7, 3.2 + s * 1.7, s * 1.8, -.7, 3.5 + s * 1.7, "#2B3A4E", trait=0)
HAN, GEN, CHE = (-2, 9.8), (-2, 6.0), (-2, 1.9)                      # au repos, la jambe est droite sous la hanche
for i, s in ((4, 1), (5, -1)): os_(i); tube([(s * 1.05, *HAN), (s * 1.1, *GEN)], [.95, .72], "bottom", 9)
for i, s in ((6, 1), (7, -1)): os_(i); ball(s * 1.1, *GEN, .72, "bottom", u=9, v=7); tube([(s * 1.1, *GEN), (s * 1.1, *CHE)], [.68, .5], "bottom", 9); box(s * 1.1 - .65, CHE[0] - .8, CHE[1] - .8, s * 1.1 + .65, CHE[0] + 1.7, CHE[1] + .2, "shoes", .3)
RIG["cycliste"] = [[0, 0, 0], [0, 5, 3.2], [0, -5, 3.2], [0, -1.2, 3.3], [1.05, *HAN], [-1.05, *HAN], [1.1, *GEN], [-1.1, *GEN]]
model("chien", True)                                                 # os 1 à 4 les pattes, 5 la tête, 6 la queue
ball(0, 0, 4.3, (1.35, 2.9, 1.4), "prop", u=14, v=10); ball(0, 1.6, 4.6, (1.4, 1.4, 1.5), "prop", u=12, v=8); ball(0, 1.9, 4, (1, 1.1, 1), "#FFF7EA", u=10, v=7, trait=0)
for i, (x, y) in enumerate(((.75, 1.8), (-.75, 1.8), (.75, -1.9), (-.75, -1.9))): os_(i + 1); tube([(x, y, 3.8), (x, y, .7)], [.55, .42], "prop", 7); ball(x, y + .2, .42, (.5, .7, .42), "#FFF7EA", u=8, v=5)
os_(5); ball(0, 3.4, 6.6, (1.5, 1.45, 1.4), "prop", u=14, v=10); ball(0, 4.8, 6.1, (.85, 1.1, .75), "#FFF7EA", u=10, v=7); ball(0, 5.8, 6.4, (.38, .3, .3), "#1B2533", u=8, v=5, trait=0); [ball(s * .62, 4.6, 7, (.22, .14, .3), "#1B2533", u=7, v=5, trait=0) for s in (-1, 1)]; [ball(s * 1.45, 3, 6.6, (.42, .75, 1.2), "#6B4B36", u=9, v=7) for s in (-1, 1)]; anneau(0, 2.6, 5.5, 1.15, .24, "#E5484D", "y", 14, 5, trait=0)
os_(6); tube(courbe([(0, -2.6, 5), (0, -3.6, 6.2), (0, -3.9, 7.6)], 3), [.45, .42, .4, .36, .32, .28, .2], "prop", 7)
RIG["chien"] = [[0, 0, 0], [.75, 1.8, 3.8], [-.75, 1.8, 3.8], [.75, -1.9, 3.8], [-.75, -1.9, 3.8], [0, 2.4, 5.6], [0, -2.5, 5]]
model("laisse", True); tube([(0, 0, 0), (0, 0, 10)], .16, "#E5484D", 5, trait=0); RIG["laisse"] = [[0, 0, 0]]
model("feuvif", True); ball(0, 0, 0, (1.25, .5, 1.25), "prop", LUM, 14, 8, 0); RIG["feuvif"] = [[0, 0, 0]]      # la lampe allumée d'un feu

model("bras", True); os_(1); [box(.6 + 3.3 * k, -.4, 7.6, 3.9 + 3.3 * k, .4, 8.8, "#E5484D" if k % 2 else BLANC, trait=1) for k in range(5)]; RIG["bras"] = [[0, 0, 0], [0, 0, 8.2]]      # le bras d'une barrière

# ---------------------------------------------------------------- l'export
SLOTS = ["skin", "hair", "top", "bottom", "shoes", "accent", "cloth", "prop"]
def teinte(c, vivant):
    if vivant and c in SLOTS: return [255, 255, 255, SLOTS.index(c)]
    if c[0] == "@": k, _, s = c[1:].partition(":"); return [min(255, round(200 * float(s or 1)))] * 3 + [int(k)]
    return [int(c[i:i + 2], 16) for i in (1, 3, 5)] + [255]
def paquets(M, vivant):
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get(); tous = []
    for name, L in M.items():
        for i, (o, c, f, t, c2, b) in enumerate(L):
            me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.calc_loop_triangles(); d = sorted(np.ptp(np.array([v.co for v in me.vertices]), axis=0)); tous.append((name, i, me, c, f, (2 if d[1] > 1 else 1 if d[1] > .22 else 0) if t is None else t, c2, b))
    niv = niveaux([(q[2], 1) for q in tous], 1.0, (0, .1, .3) if vivant else (0, .15, .5)); V, I, index, nv, k_ = bytearray(), [], {}, 0, 100 if vivant else 50
    for name in M:
        v0, lods = nv, [([], [], []) for _ in range(3)]; bb = [1e9, 1e9, -1e9, -1e9, 0]
        for (nom, i, me, c, f, t, c2, b), (e, L3) in zip(tous, niv):
            if nom != name: continue
            col, seen = teinte(c, vivant), {}; r = round(255 * hsh(name, i)); lit = teinte(c2 or "#FFD98C", False)[:3]; encre = t and f != LUM
            def tri(P, N, ou):
                nonlocal nv
                T = []
                for (x, y, z), n in zip(P, N):
                    l = math.hypot(*n) or 1; k = (round(x * k_), round(-y * k_), round(z * k_), round(n[0] / l * 127), round(-n[1] / l * 127), round(n[2] / l * 127))
                    if k not in seen:
                        if vivant: V.extend(struct.pack("<hhhh bbb B BBBB BBBB", *k[:3], min(32767, round(e * 1000)), *k[3:], {MAT: 0, LUM: 1, BRIL: 2}[f], b, b, 0, 1, *col))
                        else: V.extend(struct.pack("<hhhBB bbbB BBBB BBBB", *k[:3], f, t, *k[3:], min(127, round(e * 4)), *col, *lit, r))
                        seen[k] = nv; nv += 1; bb[0] = min(bb[0], x); bb[1] = min(bb[1], -y); bb[2] = max(bb[2], x); bb[3] = max(bb[3], -y); bb[4] = max(bb[4], z)
                    T.append(seen[k])
                if len(set(T)) == 3: ou.extend((T[0] - v0, T[2] - v0, T[1] - v0))
            for j, (P, N, S, E) in enumerate(L3):
                if not len(P): continue
                if j == 0 and encre: S = np.array(S); u = np.zeros((S.max() + 1, 3)); np.add.at(u, S.ravel(), np.array(N).reshape(-1, 3)); E = u[S]      # le trait : une normale par sommet, pour que la coque reste fermée
                G = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0])
                for p, n, q, g in zip(P.tolist(), np.array(N).tolist(), np.array(E).tolist(), G):
                    if not (max(a[2] for a in p) < .02 and g[2] < 0): tri(p, n, lods[j][0 if encre else 1])      # le dessous, posé au sol, ne se voit jamais
                    if encre: tri(p, q, lods[j][2])
        assert nv - v0 < 65536, name; index[name] = [v0, nv - v0]
        for a, b_, k in lods: i0 = len(I); index[name] += [i0, len(a) + len(b_), i0 if k == a else i0 + len(a) + len(b_), len(k)]; I += a + b_ + ([] if k == a else k)
        if not vivant: index[name].append([round(q, 1) for q in bb])
    if len(I) % 2: I.append(0)
    return V, I, index, nv
VD, ID, xd, nd = paquets(DECOR, False); VV, IV, xv, nw = paquets(VIVANTS, True); os.makedirs(OUT, exist_ok=True)
with open(os.path.join(OUT, "ville.bin.gz"), "wb") as f: f.write(gzip.compress(gzip.decompress(paquet(VD, nd, ID)) + gzip.decompress(paquet(VV, nw, IV)), 9, mtime=0))
json.dump({"decor": {"verts": nd, "indices": len(ID), "models": xd}, "vivants": {"verts": nw, "stride": 20, "indices": len(IV), "models": xv, "rigs": RIG}}, open(os.path.join(OUT, "ville.json"), "w"), separators=(",", ":"))
print("VILLE", len(xd), "modèles", nd, "sommets", len(ID) // 3, "triangles ;", len(xv), "vivants", nw, "sommets ;", os.path.getsize(os.path.join(OUT, "ville.bin.gz")) // 1024, "Ko")
for k, v in {**xd, **xv}.items(): print(f"  {k:12s} {v[3] // 3:6d} {v[7] // 3:6d} {v[11] // 3:6d} tri   trait {v[5] // 3:6d} {v[9] // 3:6d} {v[13] // 3:6d}")
if "--save" in argv: bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(arg("--save", "ville.blend")))
