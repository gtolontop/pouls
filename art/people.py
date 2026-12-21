# Pouls : les gens et ce qui roule, modélisés, articulés et animés dans Blender, rendus en planches pour le jeu.
#
#   blender -b --factory-startup -P art/people.py -- [--scale 6] [--only doc,pt1] [--samples 24]
#
# Pour chaque personnage : marche (12 images), debout, et selon le métier pousser un brancard, soigner, s'asseoir,
# être allongé ; dans 16 directions. Chaque image a sa couleur et sa profondeur, rangées dans
# deux planches (sprites/<nom>.png et sprites/<nom>.z.png) et décrites dans sprites/<nom>.json.
#
# Repères : ceux de build.py. Le point d'ancrage d'une image est le sol sous le personnage (x, y, 0 du jeu) ;
# la profondeur d'un pixel est x + y + z relatifs à ce point, en unités de jeu, codée (k + 16) * 6 sur 8 bits.
import bpy, bmesh, json, math, os, sys
from mathutils import Vector, Matrix, Euler

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def arg(name, default):
    return type(default)(argv[argv.index(name) + 1]) if name in argv else default
HERE = os.path.dirname(os.path.abspath(__file__))
SCALE = arg("--scale", 6.0)
SAMPLES = arg("--samples", 24)
TEST = "--test" in argv                       # quelques images seulement, pour juger
ONLY = [s for s in arg("--only", "").split(",") if s]
OUT = os.path.abspath(arg("--out", os.path.join(HERE, "out", "sprites")))
os.makedirs(OUT, exist_ok=True)
U = .1
COS30 = math.cos(math.pi / 6)
R = Vector((1, 1, 0)).normalized(); UP = Vector((-1, 1, 2)).normalized(); BACK = Vector((1, -1, 1)).normalized()
PX_PER_M = SCALE * 10 * 2 / math.sqrt(2) * COS30

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def hexc(h):
    h = h.lstrip("#"); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in c) + (1.0,)
MATS = {}
def mat(color, rough=.6, metal=0.0, emit=None, es=0.0, alpha=1.0):
    key = (color, rough, metal, emit, es, alpha)
    if key in MATS: return MATS[key]
    m = bpy.data.materials.new(color); m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexc(color); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    if emit: b.inputs["Emission Color"].default_value = hexc(emit); b.inputs["Emission Strength"].default_value = es
    if alpha < 1: b.inputs["Alpha"].default_value = alpha; b.inputs["Transmission Weight"].default_value = .5
    MATS[key] = m
    return m

col = bpy.data.collections.new("gens"); scene.collection.children.link(col)
def obj(me, m, parent=None, name="p"):
    o = bpy.data.objects.new(name, me); o.data.materials.append(m); col.objects.link(o)
    if parent: o.parent = parent
    return o
def empty(name, loc, parent=None):
    e = bpy.data.objects.new(name, None); e.location = loc; col.objects.link(e)
    if parent: e.parent = parent
    return e
def rbox(sx, sy, sz, m, parent, loc=(0, 0, 0), bevel=.03, name="b"):
    """Une boîte arrondie de dimensions sx, sy, sz (mètres), centrée en loc, dans le repère du parent."""
    me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts); bmesh.ops.translate(bm, vec=loc, verts=bm.verts)
    bm.to_mesh(me); bm.free()
    o = obj(me, m, parent, name)
    if bevel: md = o.modifiers.new("b", "BEVEL"); md.width = min(bevel, .48 * min(sx, sy, sz)); md.segments = 4
    for p in me.polygons: p.use_smooth = True
    return o
def ball(r, m, parent, loc=(0, 0, 0), s=(1, 1, 1), name="s"):
    me = bpy.data.meshes.new(name); bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=14, radius=r)
    bmesh.ops.scale(bm, vec=s, verts=bm.verts); bmesh.ops.translate(bm, vec=loc, verts=bm.verts); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    return obj(me, m, parent, name)
def limb(r0, r1, length, m, parent, name="l"):
    """Un membre, du pivot vers le bas (-z)."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=16, radius1=r1, radius2=r0, depth=length)
    bmesh.ops.translate(bm, vec=(0, 0, -length / 2), verts=bm.verts); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = obj(me, m, parent, name)
    md = o.modifiers.new("b", "BEVEL"); md.width = min(r0, r1) * .8; md.segments = 3; md.limit_method = "ANGLE"
    return o

# ---------------------------------------------------------------- un personnage articulé
SKIN = ["#F1C9A8", "#E0AC85", "#C68B62", "#8D5A3B", "#5E3B27"]
HAIR = ["#2A2018", "#5A3B22", "#9C6B3A", "#D8B26A", "#C9CDD2", "#1B1B1B"]

# Le style : un peu « dessin animé ». Têtes plus grosses, membres plus courts et ronds, de grands yeux simples,
# des couleurs franches et un trait d'encre autour de tout (rendu par Freestyle).
HEAD = .165

def person(look):
    """look : top, bottom, shoes, skin, hair, coat (blouse), hairstyle, stetho, stripes, bracelet, old."""
    root = empty("racine", (0, 0, 0))
    body = empty("corps", (0, 0, 0), root)             # tout ce qui monte et descend avec le pas
    sk, top, bot = mat(look["skin"], .55), mat(look["top"], .7), mat(look["bottom"], .75)
    old = look.get("old")
    hip_z = .74 if not old else .71
    rbox(.34, .22, .17, bot, body, (0, 0, hip_z), .07, "bassin")
    torso = empty("buste", (0, 0, hip_z + .04), body)
    if old: torso.rotation_euler = (math.radians(10), 0, 0)
    rbox(.38, .24, .44, top, torso, (0, 0, .23), .11, "torse")
    if look.get("coat"):
        coat = mat("#FBFCFD", .65)
        rbox(.41, .27, .66, coat, torso, (0, 0, .12), .1, "blouse")
        rbox(.08, .012, .42, mat(look["top"], .7), torso, (0, -.137, .27), .005, "col")
        rbox(.09, .012, .06, mat("#0891B2", .4), torso, (.12, -.137, .3), .005, "badge")
    if look.get("stripes"):
        st = mat("#E8F0F2", .2, .6)
        for z in (.1, .17): rbox(.39, .25, .03, st, torso, (0, 0, z), .005, "bande")
    if look.get("stetho"):
        bpy.ops.mesh.primitive_torus_add(major_radius=.11, minor_radius=.011, location=(0, -.02, .43))
        t = bpy.context.active_object; t.data.materials.append(mat("#0E7490", .4)); [c.objects.unlink(t) for c in t.users_collection]; col.objects.link(t); t.parent = torso
        t.rotation_euler = (math.radians(70), 0, 0)
    neck = empty("cou", (0, 0, .46), torso)
    limb(.055, .06, .07, sk, neck, "nuque").location = (0, 0, .07)
    head = empty("tete", (0, 0, .2), neck)
    ball(HEAD, sk, head, (0, 0, 0), (1, 1.0, 1.06), "visage")
    def on_face(az, el, out=1.0):                      # un point à la surface du visage, qui regarde -y
        az, el = math.radians(az), math.radians(el)
        return (HEAD * out * math.sin(az) * math.cos(el), -HEAD * out * math.cos(az) * math.cos(el), HEAD * 1.06 * out * math.sin(el))
    ball(.026, sk, head, on_face(0, 4, 1.02), (1, 1, 1), "nez")
    ink = mat("#1B2533", .3)
    for sg in (-1, 1):
        ball(.03, ink, head, on_face(sg * 25, 17, .95), (.85, .7, 1.25), "oeil")
        ball(.01, mat("#FFFFFF", .2), head, on_face(sg * 25 + 4, 24, 1.08), (1, 1, 1), "reflet")
        ball(.03, mat("#EE9C94", .6), head, on_face(sg * 46, -2, .9), (1, 1, .7), "joue")
    hs, hm = look.get("hairstyle", "short"), mat(look["hair"], .8)
    H = HEAD
    if hs == "short": ball(H * 1.05, hm, head, (0, .05, .05), (1.02, 1.0, .95), "cheveux")
    elif hs == "long": ball(H * 1.07, hm, head, (0, .052, .045), (1.03, 1.0, 1.0), "cheveux"); rbox(.27, .09, .3, hm, head, (0, .09, -.13), .06, "nuque")
    elif hs == "bun": ball(H * 1.05, hm, head, (0, .05, .05), (1.02, 1.0, .95), "cheveux"); ball(.07, hm, head, (0, .1, .12), (1, 1, 1), "chignon")
    elif hs == "bald": ball(H * 1.01, hm, head, (0, .055, -.02), (1.03, .9, .72), "couronne")
    elif hs == "cap": ball(H * 1.07, mat(look["top"], .7), head, (0, .035, .07), (1.02, 1.02, .85), "calot")
    elif hs == "curly":
        for k in range(9):
            a = k / 9 * 2 * math.pi
            ball(.07, hm, head, (math.cos(a) * .1, .03 + math.sin(a) * .08, .07 + .03 * math.sin(3 * a)), (1, 1, 1), "boucle")
        ball(H * 1.03, hm, head, (0, .05, .05), (1, 1, .95), "cheveux")
    arms, legs = {}, {}
    for side, sx in (("g", -1), ("d", 1)):
        sh = empty("epaule" + side, (sx * (.25 if look.get("coat") else .235), 0, .38), torso)
        sleeve = mat("#FBFCFD", .65) if look.get("coat") else top
        limb(.062, .055, .25, sleeve, sh, "bras")
        el = empty("coude" + side, (0, 0, -.25), sh)
        limb(.052, .045, .22, sk if look.get("short_sleeves") else sleeve, el, "avant-bras")
        ball(.058, sk, el, (0, 0, -.26), (1, .85, 1.1), "main")
        if look.get("bracelet") and side == "g": limb(.05, .05, .03, mat(look["bracelet"], .4), el, "bracelet").location = (0, 0, -.19)
        arms[side] = (sh, el)
        hp = empty("hanche" + side, (sx * .095, 0, hip_z - .02), body)
        limb(.082, .068, .36, bot, hp, "cuisse")
        kn = empty("genou" + side, (0, 0, -.36), hp)
        limb(.066, .052, .33, bot, kn, "jambe")
        ft = empty("cheville" + side, (0, 0, -.33), kn)
        rbox(.12, .26, .1, mat(look["shoes"], .45), ft, (0, -.05, -.02), .045, "chaussure")
        legs[side] = (hp, kn, ft)
    return {"root": root, "body": body, "torso": torso, "head": head, "neck": neck, "arms": arms, "legs": legs, "hip": hip_z, "old": old}

def reset(P):
    for o in [P["body"], P["torso"], P["neck"], P["head"]]: o.rotation_euler = (0, 0, 0)
    P["body"].location = (0, 0, 0)
    if P.get("old"): P["torso"].rotation_euler = (math.radians(10), 0, 0)
    for side in "gd":
        for o in P["arms"][side] + P["legs"][side]: o.rotation_euler = (0, 0, 0)

def pose(P, kind, f=0.0):
    """Pose les membres. Rotations autour de x : positif = vers l'arrière pour une jambe (le personnage regarde -y)."""
    reset(P)
    r = math.radians
    if kind in ("walk", "push"):
        # Un pas complet (deux foulées) : la jambe qui avance plie le genou, le pied reste à plat au contact,
        # le corps est au plus haut quand les jambes se croisent, les bras balancent à l'opposé, le buste tourne un peu.
        ph = 2 * math.pi * f; s, c = math.sin(ph), math.cos(ph)
        amp = 32 if kind == "walk" else 26
        for side, sg in (("g", 1), ("d", -1)):
            hp, kn, ft = P["legs"][side]
            a = sg * s * amp
            swing = max(0.0, -sg * c)
            k = 6 + 52 * swing ** 1.4
            hp.rotation_euler = (r(a - 8 * swing), 0, 0)
            kn.rotation_euler = (r(k), 0, 0)
            ft.rotation_euler = (r(-(a + k) * .75 + 10 * swing), 0, 0)
        P["body"].location = (0, 0, -.035 + .035 * abs(c))
        if kind == "walk":
            for side, sg in (("g", -1), ("d", 1)):
                sh, el = P["arms"][side]
                sh.rotation_euler = (r(sg * s * 24), 0, r(-sg * 3)); el.rotation_euler = (r(-18 - 10 * max(0.0, -sg * s)), 0, 0)
            P["torso"].rotation_euler = (r(3 + (10 if P.get("old") else 0)), 0, r(4 * s))
            P["neck"].rotation_euler = (0, 0, r(-4 * s))
        else:
            for side in "gd":
                sh, el = P["arms"][side]
                sh.rotation_euler = (r(-38), 0, 0); el.rotation_euler = (r(-34), 0, 0)
            P["torso"].rotation_euler = (r(12), 0, r(2 * s))
    elif kind == "idle":
        for side, sg in (("g", -1), ("d", 1)):
            sh, el = P["arms"][side]; sh.rotation_euler = (r(3), 0, r(-sg * 4)); el.rotation_euler = (r(-10), 0, 0)
    elif kind == "work":
        for side in "gd":
            sh, el = P["arms"][side]; sh.rotation_euler = (r(-30), 0, 0); el.rotation_euler = (r(-52), 0, 0)
        P["torso"].rotation_euler = (r(18), 0, 0); P["neck"].rotation_euler = (r(18), 0, 0)
    elif kind == "sit":
        P["body"].location = (0, 0, -(P["hip"] - .47))
        for side in "gd":
            hp, kn, ft = P["legs"][side]; hp.rotation_euler = (r(-88), 0, r(-5 if side == "g" else 5)); kn.rotation_euler = (r(86), 0, 0)
            sh, el = P["arms"][side]; sh.rotation_euler = (r(-14), 0, 0); el.rotation_euler = (r(-50), 0, 0)
        P["torso"].rotation_euler = (r(-4), 0, 0)
    elif kind == "lie":
        # Allongé sur le dos sur un matelas à 72 cm, dossier relevé : le bassin au point d'ancrage.
        P["body"].rotation_euler = (r(-88), 0, 0)
        P["body"].location = (0, -P["hip"], .74)
        P["torso"].rotation_euler = (r(26), 0, 0); P["neck"].rotation_euler = (r(10), 0, 0)
        for side, sg in (("g", -1), ("d", 1)):
            sh, el = P["arms"][side]; sh.rotation_euler = (r(-6), 0, r(-sg * 6)); el.rotation_euler = (r(-28), 0, 0)
            hp, kn, ft = P["legs"][side]; kn.rotation_euler = (r(4), 0, 0); ft.rotation_euler = (r(-70), 0, 0)

# ---------------------------------------------------------------- les objets qui roulent
def gurney_obj():
    root = empty("brancard", (0, 0, 0))
    mt, mm, wh = mat("#C3CCD5", .3, .85), mat("#E6EDF2", .7), mat("#1F2833", .8)
    rbox(1.9, .62, .12, mm, root, (0, 0, .66), .05, "matelas")
    rbox(1.8, .5, .04, mt, root, (0, 0, .58), .01, "cadre")
    rbox(.12, .3, .5, mt, root, (0, 0, .32), .02, "colonne")
    rbox(1.4, .1, .05, mt, root, (0, 0, .12), .01, "base")
    for x in (-.75, .75):
        rbox(.06, .52, .05, mt, root, (x, 0, .12), .01, "traverse")
        for y in (-.24, .24): ball(.055, wh, root, (x, y, .055), (1, .5, 1), "roue")
    for y in (-.33, .33): rbox(1.2, .025, .03, mt, root, (0, y, .78), .005, "barriere")
    rbox(.3, .5, .1, mat("#FFFFFF", .85), root, (-.75, 0, .76), .04, "oreiller")
    return root

def prism(profile, x0, x1, m, parent, name="prisme"):
    """Un profil (y, z) extrudé de x0 à x1 : la cabine, le capot, le pare-brise."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    a = [bm.verts.new((x0, y, z)) for y, z in profile]; b = [bm.verts.new((x1, y, z)) for y, z in profile]
    n = len(profile)
    bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = obj(me, m, parent, name)
    md = o.modifiers.new("b", "BEVEL"); md.width = .03; md.segments = 3; md.limit_method = "ANGLE"
    return o

def cylinder(r, depth, m, parent, loc, rot=(0, math.pi / 2, 0), verts=28, name="cyl"):
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=verts, radius1=r, radius2=r, depth=depth)
    bm.to_mesh(me); bm.free()
    for p_ in me.polygons: p_.use_smooth = True
    o = obj(me, m, parent, name); o.location = loc; o.rotation_euler = rot
    return o

def ambulance_obj():
    """Une ambulance de type cellule sur châssis cabine, 2 × 6 m, l'avant vers -y (le sens de la marche)."""
    root = empty("ambulance", (0, 0, 0))
    w, gl, dk, tyre = mat("#FBFCFD", .32), mat("#16212D", .06, .3), mat("#2A3440", .6), mat("#15191E", .85)
    yl, bl, red, chrome = mat("#F2C230", .4), mat("#1F5FBF", .4), mat("#D93B3B", .4), mat("#C9D1D8", .25, .9)
    blue_l, red_l, white_l, amber_l = mat("#3B82F6", .3, 0, "#3B82F6", 6), mat("#EF4444", .3, 0, "#EF4444", 3), mat("#FFFFFF", .2, 0, "#FFF8E8", 4), mat("#F59E0B", .3, 0, "#F59E0B", 2)
    # Le châssis, les jupes et les pare-chocs.
    rbox(1.86, 5.7, .34, dk, root, (0, .05, .52), .04, "chassis")
    rbox(2.02, .22, .3, dk, root, (0, -3.0, .55), .06, "pare-chocs")
    rbox(2.0, .3, .18, dk, root, (0, 3.02, .5), .03, "marchepied")
    # La cabine : capot plongeant, pare-brise incliné, toit.
    prof = [(-3.08, .42), (-3.12, .92), (-2.95, 1.2), (-2.25, 1.36), (-1.62, 2.28), (-1.05, 2.34), (-1.05, .42)]
    prism(prof, -.99, .99, w, root, "cabine")
    prism([(-2.27, 1.40), (-1.66, 2.26), (-1.62, 2.30), (-2.22, 1.44)], -.93, .93, gl, root, "pare-brise")
    rbox(1.2, .04, .2, dk, root, (0, -3.1, .78), .01, "calandre")
    for x in (-.72, .72):
        rbox(.34, .05, .14, white_l, root, (x, -3.09, 1.0), .02, "phare")
        rbox(.2, .04, .07, amber_l, root, (x * 1.18, -3.06, .86), .01, "clignotant")
        rbox(.03, .55, .52, gl, root, (x / .72 * 1.0, -1.38, 1.86), .02, "vitre")
        rbox(.05, .12, .26, dk, root, (x / .72 * 1.15, -1.95, 1.78), .02, "retro")
    # La cellule sanitaire.
    rbox(2.14, 4.08, 2.3, w, root, (0, .98, 1.52), .07, "cellule")
    # Les bandes : un damier jaune et bleu sur le bas, un filet rouge au-dessus, prolongé sur la cabine.
    n = 14
    for x in (-1.075, 1.075):
        for i in range(n):
            y = -1.0 + (i + .5) * 4.0 / n
            rbox(.012, 4.0 / n, .32, yl if i % 2 == 0 else bl, root, (x, y, 1.05), .0, "damier")
        rbox(.012, 4.0, .06, red, root, (x, .98, 1.3), .0, "filet")
        rbox(.012, 1.5, .06, red, root, (x * .93, -1.9, 1.12), .0, "filet")
        # L'étoile de vie, bleue, sur chaque flanc.
        for k in range(3):
            o = rbox(.014, .14, .6, bl, root, (0, 0, 0), .01, "etoile"); o.location = (x * 1.002, 1.75, 1.95); o.rotation_euler = (math.radians(60 * k), 0, 0)
        rbox(.016, .03, .42, w, root, (x * 1.004, 1.75, 1.95), .003, "baton")
    # La porte latérale (côté droit, -x) et sa vitre ; les portes arrière.
    rbox(.014, .02, 1.75, dk, root, (-1.077, -.2, 1.45), 0, "joint"); rbox(.014, .02, 1.75, dk, root, (-1.077, .78, 1.45), 0, "joint")
    rbox(.014, .78, .02, dk, root, (-1.077, .29, 2.32), 0, "joint"); rbox(.016, .6, .38, gl, root, (-1.078, .29, 2.0), .02, "vitre")
    rbox(.02, .015, 2.0, dk, root, (0, 3.03, 1.45), 0, "joint")
    for x in (-.5, .5):
        rbox(.62, .015, .42, gl, root, (x, 3.03, 2.05), .02, "vitre arriere")
        rbox(.12, .02, .3, red_l, root, (x * 1.9, 3.03, .9), .02, "feu")
    rbox(1.0, .015, .15, dk, root, (0, 3.03, 1.2), .0, "poignees")
    rbox(2.0, .012, .12, red, root, (0, 3.035, 1.3), .0, "bande arriere")
    # Les feux bleus : une rampe sur la cabine, quatre aux coins de la cellule.
    rbox(1.5, .32, .14, dk, root, (0, -1.32, 2.4), .04, "rampe")
    for x in (-.5, .5): rbox(.6, .26, .12, blue_l, root, (x, -1.32, 2.45), .04, "gyro")
    for x in (-.98, .98):
        for y in (-.98, 2.95): rbox(.14, .14, .1, blue_l, root, (x, y, 2.7), .02, "flash")
    rbox(1.2, .8, .1, mat("#E9EEF2", .5), root, (0, 1.6, 2.7), .03, "clim")
    # Les roues.
    for y in (-2.05, 1.95):
        for x in (-.86, .86):
            cylinder(.37, .26, tyre, root, (x, y, .37), name="pneu")
            cylinder(.2, .27, chrome, root, (x, y, .37), verts=20, name="jante")
            rbox(.3, .96, .1, dk, root, (x * 1.12, y, .82), .03, "passage")
    return root

# ---------------------------------------------------------------- qui est qui
LOOKS = {
    "doc": dict(top="#DCE6EE", bottom="#24364D", shoes="#1B2533", skin=SKIN[1], hair=HAIR[1], coat=True, stetho=True, hairstyle="short"),
    "doc2": dict(top="#DCE6EE", bottom="#2E3B4F", shoes="#E9EDF0", skin=SKIN[3], hair=HAIR[5], coat=True, stetho=True, hairstyle="bun"),
    "ide": dict(top="#2BB3A3", bottom="#2BB3A3", shoes="#F2F4F6", skin=SKIN[0], hair=HAIR[3], hairstyle="bun", short_sleeves=True),
    "ide2": dict(top="#2BB3A3", bottom="#2BB3A3", shoes="#F2F4F6", skin=SKIN[2], hair=HAIR[0], hairstyle="cap", short_sleeves=True),
    "iao": dict(top="#3BA7D6", bottom="#3BA7D6", shoes="#F2F4F6", skin=SKIN[1], hair=HAIR[2], hairstyle="long", short_sleeves=True),
    "br": dict(top="#25354B", bottom="#1C2838", shoes="#11161D", skin=SKIN[2], hair=HAIR[0], hairstyle="short", short_sleeves=True),
    "amb2": dict(top="#F06A2C", bottom="#1E2A39", shoes="#11161D", skin=SKIN[3], hair=HAIR[0], hairstyle="curly", stripes=True),
    "amb": dict(top="#F06A2C", bottom="#1E2A39", shoes="#11161D", skin=SKIN[0], hair=HAIR[1], hairstyle="short", stripes=True),
    "pt1": dict(top="#8EA4B8", bottom="#3F5873", shoes="#E9EDF0", skin=SKIN[0], hair=HAIR[2], hairstyle="short", bracelet="#FFFFFF"),
    "pt2": dict(top="#D9B99B", bottom="#4B4F57", shoes="#3A2A20", skin=SKIN[2], hair=HAIR[0], hairstyle="long", bracelet="#FFFFFF"),
    "pt3": dict(top="#B5445A", bottom="#2E3A4E", shoes="#F0F0F0", skin=SKIN[4], hair=HAIR[5], hairstyle="short", bracelet="#FFFFFF"),
    "pt4": dict(top="#E7E2D5", bottom="#6A7F95", shoes="#2B2B2B", skin=SKIN[1], hair=HAIR[3], hairstyle="bun", bracelet="#FFFFFF"),
    "pt5": dict(top="#7B9A6E", bottom="#38404D", shoes="#4A3628", skin=SKIN[3], hair=HAIR[1], hairstyle="short", bracelet="#FFFFFF"),
    "old1": dict(top="#9C8A78", bottom="#6B6F78", shoes="#3A2E26", skin=SKIN[0], hair=HAIR[4], hairstyle="bald", old=True, bracelet="#FFFFFF"),
    "old2": dict(top="#B9A6C9", bottom="#5E6470", shoes="#3A2E26", skin=SKIN[1], hair=HAIR[4], hairstyle="bun", old=True, bracelet="#FFFFFF"),
}
POSES = {
    "doc": ["walk", "idle", "work"], "doc2": ["walk", "idle", "work"], "ide": ["walk", "idle", "work"], "ide2": ["walk", "idle", "work"], "iao": ["walk", "idle", "work", "sit"],
    "br": ["walk", "idle", "push"], "amb": ["walk", "idle", "push"], "amb2": ["walk", "idle", "push"],
}
for k in LOOKS:
    if k.startswith(("pt", "old")): POSES[k] = ["walk", "idle", "sit", "lie"]
FRAMES = {"walk": 12, "push": 12, "idle": 1, "work": 1, "sit": 1, "lie": 1}
# Les directions : celle du jeu (dx, dy) ; 0 = +x (vers le bas à droite de l'écran), puis dans le sens horaire à l'écran.
ND = 16
DIRS = [(math.cos(i * 2 * math.pi / ND), math.sin(i * 2 * math.pi / ND)) for i in range(ND)]   # l'angle i·22,5° dans le plan du jeu

# ---------------------------------------------------------------- la caméra, la lumière, le rendu
cam_d = bpy.data.cameras.new("iso"); cam_d.type = "ORTHO"; cam_d.clip_start = .05; cam_d.clip_end = 100
cam = bpy.data.objects.new("iso", cam_d); scene.collection.objects.link(cam); scene.camera = cam
def frame_cam(fw, fh, ax, ay):
    """Une image fw × fh où le point (0, 0, 0) tombe au pixel (ax, ay)."""
    cam_d.ortho_scale = max(fw, fh) / PX_PER_M
    scene.render.resolution_x, scene.render.resolution_y = fw, fh
    # Le centre de l'image doit être décalé de (fw/2 - ax, fh/2 - ay) pixels par rapport à l'origine.
    dx, dy = (fw / 2 - ax) / PX_PER_M, (ay - fh / 2) / PX_PER_M
    cam.matrix_world = Matrix((R, UP, BACK)).transposed().to_4x4()
    cam.location = R * dx + UP * dy + BACK * 30
world = bpy.data.worlds.new("ciel"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = hexc("#EAF2F8"); world.node_tree.nodes["Background"].inputs[1].default_value = .9
sun_d = bpy.data.lights.new("soleil", "SUN"); sun_d.energy = 3.2; sun_d.angle = math.radians(4); sun_d.color = (1, .98, .95)
sun = bpy.data.objects.new("soleil", sun_d); scene.collection.objects.link(sun); sun.rotation_euler = (math.radians(42), 0, math.radians(-28))
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences; prefs.compute_device_type = "OPTIX"; prefs.get_devices()
for d in prefs.devices: d.use = d.type == "OPTIX"
scene.cycles.device = "GPU"; scene.render.film_transparent = True; scene.render.use_persistent_data = True
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_mode = "RGBA"

dm = bpy.data.materials.new("profondeur"); dm.use_nodes = True
nt = dm.node_tree; N = nt.nodes; Lk = nt.links; N.clear()
geo = N.new("ShaderNodeNewGeometry"); sep = N.new("ShaderNodeSeparateXYZ"); Lk.new(geo.outputs["Position"], sep.inputs[0])
a1 = N.new("ShaderNodeMath"); a1.operation = "SUBTRACT"; Lk.new(sep.outputs[0], a1.inputs[0]); Lk.new(sep.outputs[1], a1.inputs[1])
a2 = N.new("ShaderNodeMath"); a2.operation = "ADD"; Lk.new(a1.outputs[0], a2.inputs[0]); Lk.new(sep.outputs[2], a2.inputs[1])
a3 = N.new("ShaderNodeMath"); a3.operation = "ADD"; a3.inputs[1].default_value = 100.0; Lk.new(a2.outputs[0], a3.inputs[0])
em = N.new("ShaderNodeEmission"); Lk.new(a3.outputs[0], em.inputs[1]); out = N.new("ShaderNodeOutputMaterial"); Lk.new(em.outputs[0], out.inputs[0])

import numpy as np
INK = np.array([.09, .13, .2], dtype=np.float32)
def ink_lines(C, key, solid):
    """Le trait d'encre. Dehors : un liseré d'un pixel autour de la silhouette, qui a la profondeur de ce qu'il borde
    (sinon le jeu le jetterait). Dedans : un trait plus léger là où un volume passe devant un autre."""
    k = np.where(solid, key, -1e6)
    n = [np.roll(k, s_, ax_) for s_, ax_ in ((1, 0), (-1, 0), (1, 1), (-1, 1))]
    near = np.max(n, axis=0); far = np.min([np.where(q < -1e5, k, q) for q in n], axis=0)
    inner = solid & (k - far > 2.6)
    C = C.copy()
    C[inner, :3] = C[inner, :3] * .42 + INK * .58
    edge = solid & (C[..., 3] < .98)                    # le bord lissé : opaque, tiré vers l'encre
    a = C[edge, 3:4]; C[edge, :3] = C[edge, :3] * a + INK * (1 - a); C[edge, 3] = 1
    rim = ~solid & (near > -1e5)
    C[rim, :3] = INK; C[rim, 3] = .92
    C[~solid & ~rim] = 0
    return C, np.where(rim, near, key), solid | rim

def render_pair(path, zq=6, z0=-16):
    """Rend la couleur puis la profondeur ; rend deux tableaux (h, w, 4) et (h, w)."""
    vl = scene.view_layers[0]
    vl.material_override = None; scene.world = world; sun.hide_render = False
    scene.cycles.samples = SAMPLES; scene.cycles.use_denoising = True; scene.cycles.filter_width = 1.5
    scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Punchy"; scene.view_settings.exposure = .45
    scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_depth = "8"; scene.render.filepath = path + "_c.png"
    bpy.ops.render.render(write_still=True)
    vl.material_override = dm; scene.world = None; sun.hide_render = True
    scene.cycles.samples = 1; scene.cycles.use_denoising = False; scene.cycles.filter_width = .01
    scene.view_settings.view_transform = "Standard"; scene.view_settings.look = "None"; scene.view_settings.exposure = 0
    scene.render.image_settings.file_format = "OPEN_EXR"; scene.render.image_settings.color_depth = "32"; scene.render.filepath = path + "_z.exr"
    bpy.ops.render.render(write_still=True)
    c = bpy.data.images.load(path + "_c.png"); z = bpy.data.images.load(path + "_z.exr")
    w, h = c.size
    C = np.array(c.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1].copy()
    Z = np.array(z.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1]
    key = (Z[..., 0] - 100.0) / U
    C, key, solid = ink_lines(C, key, Z[..., 3] > .5)
    zc = np.where(solid, np.clip((key - z0) * zq, 1, 255), 0)
    bpy.data.images.remove(c); bpy.data.images.remove(z)
    os.remove(path + "_c.png"); os.remove(path + "_z.exr")
    return C, zc

def face(root, d):
    """Tourne le personnage (qui regarde -y Blender, c'est-à-dire +y du jeu… ) vers la direction de jeu d."""
    dx, dy = d
    # Direction de jeu (dx, dy) -> Blender (dx, -dy). Le modèle regarde -Y Blender au repos.
    ang = math.atan2(-dy, dx) - math.atan2(-1, 0)
    root.rotation_euler = (0, 0, ang)

def sheet(name, items, fw, fh, ax, ay, zq=6, z0=-16):
    """Range les images dans une planche ; rend la description."""
    cols = max(1, min(len(items), 2048 // fw))
    rows = math.ceil(len(items) / cols)
    Cs = np.zeros((rows * fh, cols * fw, 4), dtype=np.float32); Zs = np.zeros((rows * fh, cols * fw), dtype=np.float32)
    meta = {}
    for i, (key, C, Z) in enumerate(items):
        r_, c_ = divmod(i, cols)
        Cs[r_ * fh:(r_ + 1) * fh, c_ * fw:(c_ + 1) * fw] = C; Zs[r_ * fh:(r_ + 1) * fh, c_ * fw:(c_ + 1) * fw] = Z
        meta.setdefault(key[0], {}).setdefault(str(key[1]), []).append([c_ * fw, r_ * fh])
    def save(arr, path, depth=False):
        h, w = arr.shape[:2]
        img = bpy.data.images.new(os.path.basename(path), w, h, alpha=True)
        if depth:
            a = np.zeros((h, w, 4), dtype=np.float32); a[..., 0] = arr / 255; a[..., 3] = 1; img.colorspace_settings.name = "Non-Color"
        else:
            a = arr; img.colorspace_settings.name = "sRGB"
        img.pixels = a[::-1].ravel(); img.filepath_raw = path; img.file_format = "PNG"; img.save(); bpy.data.images.remove(img)
    save(Cs, os.path.join(OUT, name + ".png")); save(Zs, os.path.join(OUT, name + ".z.png"), True)
    return {"w": fw, "h": fh, "ax": ax, "ay": ay, "frames": meta, "zq": zq, "z0": z0}

def save_index():
    p = os.path.join(OUT, "index.json")
    old = json.load(open(p)) if os.path.exists(p) else {}
    old.update(index); old["_"] = {"scale": SCALE, "zq": 6, "z0": -16, "nd": ND}
    json.dump(old, open(p, "w"))
TMP = os.path.join(OUT, "_tmp"); os.makedirs(TMP, exist_ok=True)
FW, FH, AX, AY = 88, 136, 44, 112            # debout
LW, LH, LX, LY = 156, 144, 78, 106             # allongé
index = {}
for name, look in LOOKS.items():
    if ONLY and name not in ONLY: continue
    for o in list(col.objects): bpy.data.objects.remove(o)
    P = person(look)
    items_std, items_lie = [], []
    for kind in POSES[name]:
        dirs = DIRS
        for di, d in enumerate(dirs):
            if TEST and di not in (0, 2, 4, 8, 12): continue
            face(P["root"], d)
            for f in range(FRAMES[kind]):
                if TEST and kind in ("walk", "push") and f % 3: continue
                pose(P, kind, f / FRAMES[kind])
                bpy.context.view_layer.update()
                if kind == "lie": frame_cam(LW, LH, LX, LY)
                else: frame_cam(FW, FH, AX, AY)
                C, Z = render_pair(os.path.join(TMP, "f"))
                (items_lie if kind == "lie" else items_std).append(((kind, di), C, Z))
    index[name] = {"std": sheet(name, items_std, FW, FH, AX, AY)}
    if items_lie: index[name]["lie"] = sheet(name + ".lie", items_lie, LW, LH, LX, LY)
    print("FAIT", name, len(items_std) + len(items_lie), flush=True)
    save_index()

# Le brancard (vide) et l'ambulance.
if not ONLY or "gur" in ONLY:
    for o in list(col.objects): bpy.data.objects.remove(o)
    g = gurney_obj(); items = []
    for di, d in enumerate(DIRS):
        g.rotation_euler = (0, 0, math.atan2(-d[1], d[0])); bpy.context.view_layer.update()
        frame_cam(170, 132, 85, 84); C, Z = render_pair(os.path.join(TMP, "f")); items.append((("gur", di), C, Z))
    index["gur"] = {"std": sheet("gur", items, 170, 132, 85, 84)}
if not ONLY or "ambu" in ONLY:
    for o in list(col.objects): bpy.data.objects.remove(o)
    a = ambulance_obj(); items = []
    for di, d in enumerate(DIRS):
        a.rotation_euler = (0, 0, math.atan2(-d[1], d[0]) - math.atan2(-1, 0)); bpy.context.view_layer.update()
        frame_cam(500, 490, 250, 320); C, Z = render_pair(os.path.join(TMP, "f"), 2, -60); items.append((("drive", di), C, Z))
    index["ambu"] = {"std": sheet("ambu", items, 500, 490, 250, 320, 2, -60)}

save_index()
print("PLANCHES", list(index), flush=True)
