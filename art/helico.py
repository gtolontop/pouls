# L'hélicoptère du SAMU, l'hélistation des grands hôpitaux et son monte-malade. Lu par models.py (exec), avec ses outils : mètres, l'avant vers -Y.
#   helico     l'appareil, 10,2 m de rotor. Os : 0 la cellule, 1 le rotor, 2 l'anticouple, 3 et 4 les coquilles arrière, 5 le feu anticollision, 6 les feux de position et le phare
#   heliflou   le disque du rotor lancé ; helibrume : la trace de ses quatre pales
#   heliombre  son ombre sur la plateforme ; ombrerond : celle des gens
#   helipont   le bâtiment technique et la plateforme sur son toit ; l'origine est au sol, sous le centre de la cible. Os 1 : les feux de bord
#   heligaine  la gaine vitrée du monte-malade, posée contre le sas : l'origine est au pied de sa façade, dans la salle ; heliverre : ses vitres ; helicab : la cabine
#   helimanche la manche à air. Os 1 à 3 : ses anneaux
ENC, CREME, TURQ, ROUGE, BLEU = "#34507A", "#FFF3E0", "#9CCFD8", "#E23B3B", "#2C6FD1"
def dalle(P, z0, z1, bone, color, flag=MATTE, bevel=.0):
    """Un contour (x, y) monté de z0 à z1."""
    bm = bmesh.new(); a = [bm.verts.new((x, y, z0)) for x, y in P]; b = [bm.verts.new((x, y, z1)) for x, y in P]; n = len(P); bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(n): bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    return put(bm, bone, color, flag, smooth=bevel > 0, bevel=bevel, seg=2)
def couronne(r0, r1, z0, z1, bone, color, flag=NOINK, n=64, a0=0.0, a1=2 * pi):
    """Un anneau plat, ou un secteur."""
    plein = a1 - a0 > 2 * pi - .01; bm = bmesh.new(); m = n if plein else n + 1
    R_ = [[bm.verts.new((r * math.cos(a0 + (a1 - a0) * k / n), r * math.sin(a0 + (a1 - a0) * k / n), z)) for r, z in ((r0, z0), (r1, z0), (r1, z1), (r0, z1))] for k in range(m)]
    for k in range(n):
        a, b = R_[k], R_[(k + 1) % m]
        for j in range(4): bm.faces.new((a[j], a[(j + 1) % 4], b[(j + 1) % 4], b[j]))
    if not plein: bm.faces.new(R_[0][::-1]); bm.faces.new(R_[-1])
    return put(bm, bone, color, flag, smooth=False)

# ---- La cellule : des coupes le long de l'appareil (y, demi-largeur, bas, haut, carrure), et tout ce qui s'y colle en suit la peau.
COUPES = [(-3.22, .1, 1.02, 1.2, 2.0), (-3.12, .38, .86, 1.42, 2.1), (-2.85, .66, .74, 1.72, 2.2), (-2.4, .88, .66, 2.08, 2.4), (-1.8, 1.0, .62, 2.36, 2.7), (-1.0, 1.05, .6, 2.5, 3.0), (0, 1.05, .6, 2.52, 3.1), (.9, 1.03, .62, 2.5, 3.0), (1.45, .96, .78, 2.46, 2.8), (1.95, .8, 1.1, 2.4, 2.6), (2.4, .56, 1.5, 2.33, 2.4), (2.85, .36, 1.76, 2.28, 2.2)]
def coupe(y):
    for a, b in zip(COUPES, COUPES[1:]):
        if y <= b[0] or b is COUPES[-1]: u = max(0, min(1, (y - a[0]) / (b[0] - a[0]))); return [a[i] + (b[i] - a[i]) * u for i in range(1, 5)]
def peau(y, t, e=0.0):
    """Un point de la peau : t, l'angle depuis le bas, vers la gauche de l'appareil (+X) ; e, de combien il en sort."""
    w, z0, z1, n = coupe(y); c, s = -math.cos(t), math.sin(t); p = lambda v: math.copysign(abs(v) ** (2 / n), v)
    return (p(s) * (w + e), y, (z0 + z1) / 2 + p(c) * ((z1 - z0) / 2 + e))
def plage(ys, ts, e, bone, color, flag=MATTE, ep=.03):
    """Un panneau posé sur la peau : une vitre, une bande. Fermé dessous, pour que son trait tienne."""
    dehors_ = [[peau(y, t(y) if callable(t) else t, e) for t in ts] for y in ys]; dedans_ = [[peau(y, t(y) if callable(t) else t, e - ep) for t in ts] for y in ys]
    return nappe([d + i[::-1] for d, i in zip(dehors_, dedans_)], bone, color, flag)
span = lambda a, b, n: [a + (b - a) * i / n for i in range(n + 1)]
model("helico")
ys_ = sorted(set([c[0] for c in COUPES] + span(-3.1, 2.8, 26))); nappe([[peau(y, 2 * pi * k / 32) for k in range(32)] for y in ys_ if y <= 1.46], 0, WHITE)
for s in (1, -1):      # l'arrière s'ouvre en deux coquilles
    nappe([[peau(y, s * pi * k / 14) for k in range(15)] + [(0, y, coupe(y)[2])] for y in [1.47] + [q for q in ys_ if q > 1.5]], 3 if s > 0 else 4, WHITE)
box((0, 1.4, 1.62), (1.5, .04, 1.3), 0, "#FFF4D9", GLOW, .05); box((0, 1.424, 1.05), (1.3, .02, .22), 0, "#C9D8E2", NOINK, .01); [box((x, 1.43, 1.8), (.4, .02, .34), 0, c, NOINK, .02) for x, c in ((-.42, "#9CC7DA"), (.42, "#E9A9A9"))]
# Le ventre et la bande rouge ; le nez vitré, ses deux montants, les vitres de côté.
plage([y for y in ys_ if -3.0 <= y <= 1.46], span(-1.02, 1.02, 12), .012, 0, ROUGE, NOINK, .02)
for s in (1, -1):
    plage([y for y in ys_ if -2.9 <= y <= 1.46], [s * t for t in span(1.16, 1.3, 2)], .014, 0, BLEU, NOINK, .02)
    plage(span(-2.98, -1.62, 8), [s * t for t in span(1.56, 2.93, 8)], .016, 0, GL, GLOSS, .03)
    plage(span(-1.46, -.66, 4), [s * t for t in span(1.6, 2.32, 4)], .016, 0, GL, GLOSS, .03); plage(span(-.5, .5, 5), [s * t for t in span(1.6, 2.32, 4)], .016, 0, GL, GLOSS, .03); plage(span(.66, 1.24, 3), [s * t for t in span(1.64, 2.26, 4)], .016, 0, GL, GLOSS, .03)
    trait([(-1.54, .72), (-1.54, 2.3)], s, 1.052, color="#A9B5C0"); trait([(-.58, .72), (-.58, 2.3)], s, 1.066, color="#A9B5C0"); trait([(.58, .72), (.58, 2.3)], s, 1.062, color="#A9B5C0"); box((s * 1.07, -.44, 1.42), (.03, .16, .04), 0, GRIS, bevel=.01); box((s * 1.055, -1.4, 1.42), (.03, .16, .04), 0, GRIS, bevel=.01); trait([(-.55, 1.33), (1.35, 1.33)], s, 1.066, color="#A9B5C0")
    # Le patin : son tube relevé devant, deux arceaux, la marche.
    tube(courbe([(s * 1.1, -2.35, .34), (s * 1.12, -2.1, .12), (s * 1.12, -1.75, .06), (s * 1.12, 0, .06), (s * 1.12, 1.5, .06), (s * 1.12, 1.72, .08)], 4), .052, 0, GRIS, u=10)
    for y in (-1.2, .85): tube(courbe([(s * 1.12, y, .08), (s * 1.0, y, .34), (s * .62, y, .64), (0, y, .7)], 4), .042, 0, GRIS, u=8)
    box((s * 1.19, -.9, .3), (.2, 1.0, .035), 0, GRIS, bevel=.012); [tube([(s * 1.12, y, .08), (s * 1.17, y, .29)], .018, 0, GRIS, u=6) for y in (-1.3, -.5)]
    cyl((s * 1.075, .92, 1.5), .001, .001, 0, WHITE, NOINK, axis="x", u=3, bevel=0)
    for i in range(3): box((s * 1.085, .0, .98), (.012, .13, .5), 0, WHITE, NOINK, 0, rot=(math.radians(60 * i), 0, 0))
# Le capot des turbines, la poutre, la dérive carénée et son anticouple, l'empennage.
nappe([[(w * math.copysign(abs(math.cos(a)) ** .7, math.cos(a)), y, z0 + h_ * max(0, math.sin(a)) ** .7) for a in span(-.0, pi, 14)] for y, w, z0, h_ in ((-1.05, .3, 2.44, .06), (-.8, .5, 2.42, .3), (-.3, .62, 2.4, .5), (.5, .64, 2.38, .54), (1.2, .56, 2.32, .5), (1.9, .4, 2.2, .4), (2.5, .26, 2.08, .32))], 0, WHITE)
for s in (1, -1): box((s * .61, -.1, 2.62), (.06, .5, .2), 0, GRIS, bevel=.02); cyl((s * .36, 1.75, 2.66), .13, .62, 0, GRIS, axis="y", u=16, bevel=.02); cyl((s * .36, 2.05, 2.66), .1, .05, 0, "#1B2533", NOINK, axis="y", u=16, bevel=0)
nappe([[(r * math.cos(a), y, z + r * 1.06 * math.sin(a)) for a in span(0, 2 * pi * 15 / 16, 15)] for y, z, r in ((1.75, 2.06, .4), (2.6, 2.08, .33), (3.6, 2.14, .26), (4.6, 2.22, .21), (5.2, 2.3, .19))], 0, WHITE)
nappe([[(r * math.cos(a), y, z + r * 1.06 * math.sin(a)) for a in span(0, 2 * pi * 15 / 16, 15)] for y, z, r in ((3.72, 2.15, .264), (4.12, 2.18, .242))], 0, ROUGE, NOINK)
ring((0, 5.72, 2.42), .56, .15, 0, ROUGE, axis="x", u=30, v=10, s=(1, 1, .82)); cyl((0, 5.72, 2.42), .5, .04, 0, "#2B3540", NOINK, axis="x", u=28, bevel=0); cyl((0, 5.72, 2.42), .13, .24, 0, GRIS, axis="x", u=16, bevel=.03)
for k in range(8): a = 2 * pi * k / 8 + .2; tube([(0, 5.72 + math.cos(a) * .12, 2.42 + math.sin(a) * .12), (0, 5.72 + math.cos(a) * .47, 2.42 + math.sin(a) * .47)], (.07, .035), 2, "#AEB9C4", NOINK, u=6, caps=False)
prism([(5.42, 2.86), (5.95, 3.62), (6.3, 3.62), (6.12, 2.82)], -.07, .07, 0, ROUGE, bevel=.03); prism([(5.5, 1.98), (5.92, 1.6), (6.12, 1.6), (6.08, 2.02)], -.06, .06, 0, ROUGE, bevel=.03)
box((0, 4.62, 2.24), (2.1, .42, .06), 0, WHITE, bevel=.025); [prism([(4.36, 1.98), (4.5, 2.62), (4.86, 2.62), (4.98, 1.98)], s * 1.05 - .03, s * 1.05 + .03, 0, ROUGE, bevel=.02) for s in (1, -1)]
ball((0, 6.13, 3.68), (.07, .09, .07), 5, "#FF6B5E", GLOW, u=10, v=7); ball((0, -1.4, .56), (.09, .12, .07), 5, "#FF6B5E", GLOW, u=10, v=7); ball((1.07, 4.62, 2.3), .06, 6, "#FF6B5E", GLOW, u=8, v=6); ball((-1.07, 4.62, 2.3), .06, 6, "#7CF0B0", GLOW, u=8, v=6); ball((0, -2.62, .72), (.14, .1, .08), 6, "#FFF6D6", GLOW, u=12, v=8)
# Le mât, le moyeu, quatre pales : la corde s'affine au bout, l'extrémité est jaune.
cyl((0, 0, 3.0), .11, .5, 0, GRIS, u=14, r2=.09, bevel=.01); cyl((0, 0, 3.26), .24, .16, 1, GRIS, u=18, bevel=.03); ball((0, 0, 3.36), (.15, .15, .07), 1, "#8FA0B1", u=12, v=7)
for k in range(4):
    a = pi / 2 * k + pi / 4; q = lambda r, w: (r * math.cos(a) - w * math.sin(a), r * math.sin(a) + w * math.cos(a))
    dalle([q(.2, -.08), q(.75, -.09), q(1.0, -.16), q(4.55, -.15), q(4.55, .13), q(1.0, .15), q(.75, .08), q(.2, .08)], 3.24, 3.285, 1, "#46525E"); dalle([q(4.55, -.15), q(4.85, -.1), q(4.85, .11), q(4.55, .13)], 3.24, 3.285, 1, "#FFD23F")
RIG["helico"] = [[0, 0, 0], [0, 0, 3.26], [0, 5.72, 2.42], [.98, 1.47, 1.6], [-.98, 1.47, 1.6], [0, 0, 0], [0, 0, 0]]
model("heliflou"); couronne(.45, 4.84, 3.25, 3.262, 0, "#CDD6DF", NOINK, 72); couronne(4.6, 4.84, 3.262, 3.268, 0, "#D9BE55", NOINK, 72); RIG["heliflou"] = [[0, 0, 0]]
model("helibrume"); [couronne(.45, 4.6, 3.27, 3.278, 0, "#465262", NOINK, 10, pi / 2 * k, pi / 2 * k + .5) for k in range(4)]; RIG["helibrume"] = [[0, 0, 0]]

# Son ombre sur la plateforme : un aplat, que le jeu pose en transparence (une ombre portée ne se voit que sur le sol de la ville). Os 1 : les pales.
model("heliombre"); NUIT = "#1A1F4D"
dalle([(coupe(y)[0], y) for y in span(-3.2, 2.8, 24)] + [(-coupe(y)[0], y) for y in span(2.8, -3.2, 24)], 0, .01, 0, NUIT, NOINK); dalle([(-.3, 2.4), (.3, 2.4), (.18, 5.2), (.15, 6.3), (-.15, 6.3), (-.18, 5.2)], .001, .011, 0, NUIT, NOINK); dalle([(-1.08, 4.4), (1.08, 4.4), (1.08, 4.9), (-1.08, 4.9)], .002, .012, 0, NUIT, NOINK)
for s in (1, -1): dalle([(s * 1.06, -2.3), (s * 1.18, -2.3), (s * 1.18, 1.7), (s * 1.06, 1.7)], .003, .013, 0, NUIT, NOINK)
for k in range(4): a = pi / 2 * k + pi / 4; q = lambda r, w: (r * math.cos(a) - w * math.sin(a), r * math.sin(a) + w * math.cos(a)); dalle([q(.2, -.09), q(1, -.16), q(4.85, -.14), q(4.85, .13), q(1, .15), q(.2, .09)], .004, .014, 1, NUIT, NOINK)
RIG["heliombre"] = [[0, 0, 0], [0, 0, 0]]
model("ombrerond"); couronne(.001, .32, 0, .01, 0, NUIT, NOINK, 18); RIG["ombrerond"] = [[0, 0, 0]]

# ---- La plateforme : 11,2 m, sur le toit de l'aile technique. Vers le bas de l'image, y est négatif ici.
model("helipont")
HZ, T_ = 5.0, 5.6; CH = 1.7
PONT = [(-T_ + CH, -T_), (T_ - CH, -T_), (T_, -T_ + CH), (T_, T_ - CH), (T_ - CH, T_), (-T_ + CH, T_), (-T_, T_ - CH), (-T_, -T_)]
dalle(PONT, HZ - .42, HZ, 0, "#7F8C9D", bevel=.05); dalle([(x * 1.012, y * 1.012) for x, y in PONT], HZ - .3, HZ - .12, 0, ENC, bevel=.03)
# La cible : un anneau jaune, la croix blanche, le H rouge ; il se lit dans le sens où l'on se pose.
couronne(4.62, 4.8, HZ, HZ + .012, 0, "#FFD23F", n=72); CAP = math.radians(50)
def peint(P, z, color): c, s = math.cos(CAP), math.sin(CAP); dalle([(x * c - y * s, x * s + y * c) for x, y in P], HZ, HZ + z, 0, color, NOINK)
A, G_ = 3.7, 1.25; peint([(-G_, -A), (G_, -A), (G_, -G_), (A, -G_), (A, G_), (G_, G_), (G_, A), (-G_, A), (-G_, G_), (-A, G_), (-A, -G_), (-G_, -G_)], .014, WHITE)
for x in (-.62, .62): peint([(x - .2, -1.05), (x + .2, -1.05), (x + .2, 1.05), (x - .2, 1.05)], .024, ROUGE)
peint([(-.42, -.2), (.42, -.2), (.42, .2), (-.42, .2)], .024, ROUGE)
# Le filet, tout autour, et les feux de bord.
def bord(P, k): return [(x * k, y * k) for x, y in P]
for a, b in zip(PONT, PONT[1:] + PONT[:1]):
    n = max(1, round(math.dist(a, b) / 1.1)); k = 1.115
    if a[0] < -T_ + .01 and b[0] < -T_ + .01: continue
    tube([(*(q * k for q in a), HZ - .1), (*(q * k for q in b), HZ - .1)], .03, 0, "#B8C4CF", u=6)
    for i in range(n + 1): p = [a[j] + (b[j] - a[j]) * i / n for j in (0, 1)]; tube([(*p, HZ - .22), (*(q * k for q in p), HZ - .1)], .02, 0, "#8FA0B1", u=5)
    for f in (1.035, 1.075): tube([(*(q * f for q in a), HZ - .17 + (f - 1) * .5), (*(q * f for q in b), HZ - .17 + (f - 1) * .5)], .009, 0, "#8FA0B1", NOINK, u=4)
    for i in range(3): p = [(a[j] + (b[j] - a[j]) * (i + .5) / 3) * .965 for j in (0, 1)]; cyl((*p, HZ + .03), .07, .06, 0, GRIS, u=10, bevel=.01); ball((*p, HZ + .08), (.05, .05, .045), 1, "#7CF0B0", GLOW, u=8, v=6)
# L'aile technique, sous elle : deux niveaux, une porte, des fenêtres, des grilles de ventilation. Le reste de la plateforme tient sur trois poteaux.
X0_, X1_, YA, YB = -4.45, 5.3, -5.78, -.2      # sa façade du bas est en YA
box(((X0_ + X1_) / 2, (YA + YB) / 2, 2.32), (X1_ - X0_, YB - YA, 4.56), 0, CREME, bevel=.03); box(((X0_ + X1_) / 2, (YA + YB) / 2, .2), (X1_ - X0_ + .08, YB - YA + .08, .4), 0, TURQ, bevel=.02); box(((X0_ + X1_) / 2, (YA + YB) / 2, 4.5), (X1_ - X0_ + .1, YB - YA + .1, .26), 0, ENC, bevel=.03); box(((X0_ + X1_) / 2, (YA + YB) / 2, 2.42), (X1_ - X0_ + .05, YB - YA + .05, .1), 0, "#E9A15B", NOINK, .01)
def fenetre(u, z, w, h, cote="y", allume=False):
    c, s = ((u, YA - .02, z), (w, .06, h)) if cote == "y" else ((X1_ + .02, u, z), (.06, w, h)); v = lambda d, e: (((u, YA - .02 - e, z), (w - d, .04, h - d)) if cote == "y" else ((X1_ + .02 + e, u, z), (.04, w - d, h - d)))
    box(c, s, 0, WHITE, bevel=.012); box(*v(.12, .022), 0, "#FFE7B0" if allume else "#8FC4DA", GLOSS, .01); box(*(((u, YA - .066, z), (.035, .02, h - .1)) if cote == "y" else ((X1_ + .066, u, z), (.02, .035, h - .1))), 0, WHITE, NOINK, 0)
for k in range(6): fenetre(-3.6 + 1.5 * k, 3.45, .95, .95, allume=k in (1, 4))
for k in (0, 1, 3, 4): fenetre(-3.6 + 1.5 * k, 1.45, .95, .95, allume=k == 3)
for k in range(3): fenetre(-4.9 + 1.7 * k, 3.45, .95, .95, "x", allume=k == 1)
fenetre(-4.9, 1.45, .95, .95, "x"); box((X1_ + .03, -1.9, 1.3), (.06, 1.9, 1.5), 0, "#8FA0B1", bevel=.01); [box((X1_ + .07, -1.9, .72 + .19 * k), (.05, 1.74, .07), 0, "#DCE4EC", NOINK, .01) for k in range(7)]
for x in (3.75,): box((x, YA - .03, 1.16), (1.3, .06, 1.9), 0, WHITE, bevel=.015); box((x, YA - .06, 1.12), (1.1, .05, 1.76), 0, "#5D7FC9", bevel=.01); box((x, YA - .09, 1.5), (.7, .02, .6), 0, "#8FC4DA", GLOSS, .01); box((x, YA - .3, 2.2), (1.6, .6, .07), 0, ENC, bevel=.02)
for x in (-1.3, 1.9, 4.9): cyl((x, 4.95, 2.3), .2, 4.6, 0, "#DCE4EC", u=16, bevel=.01); cyl((x, 4.95, .12), .32, .24, 0, "#B8C4CF", u=16, bevel=.03); tube([(x, 4.95, 3.5), (x, 3.6, 4.55)], .08, 0, "#B8C4CF", u=8)
for x in (-1.3, 1.9, 4.9): box((x, 2.6, HZ - .52), (.26, 5.6, .22), 0, "#B8C4CF", bevel=.02)
RIG["helipont"] = [[0, 0, 0], [0, 0, 0]]

# ---- Le monte-malade : 1,5 m de large, 3,7 m de fond ; on y entre par le nord, en haut, et l'on en sort par le sud, dans le sas.
GX, GF, GT = .75, 3.74, 7.72
model("heligaine")
for s in (1, -1):
    for y in (.06, GF - .06): box((s * (GX - .06), y, GT / 2), (.12, .12, GT), 0, ENC, bevel=.02)
    for z in (2.42, 4.92, 7.55): box((s * (GX - .06), GF / 2, z), (.1, GF - .1, .13), 0, ENC, bevel=.015)
    box((s * (GX - .06), GF / 2, .16), (.1, GF - .1, .32), 0, TURQ, bevel=.01); box((s * (GX - .06), GF / 2, 1.3), (.05, .05, 2.2), 0, ENC, NOINK, .01); box((s * (GX - .06), GF / 2, 6.2), (.05, .05, 2.5), 0, ENC, NOINK, .01)
for y in (.06, GF - .06):
    for z in (2.42, 4.92, 7.55): box((0, y, z), (GX * 2 - .1, .1, .13), 0, ENC, bevel=.015)
box((0, .03, 2.3), (GX * 2, .2, .34), 0, ENC, bevel=.03); box((0, -.09, 2.3), (.42, .03, .2), 0, "#1B2533", bevel=.01); box((0, -.11, 2.3), (.3, .012, .1), 0, "#7CF0B0", GLOW, .004)      # le linteau du bas, et l'étage affiché
box((0, GF / 2, GT), (GX * 2 + .24, GF + .24, .16), 0, WHITE, bevel=.05); box((0, GF / 2, GT + .1), (GX * 2 - .2, GF - .4, .08), 0, "#B8C4CF", bevel=.02); box((0, GF * .62, GT + .24), (.8, .9, .26), 0, "#DCE4EC", bevel=.04)
box((0, GF + .02, 5.02), (GX * 2, .5, .05), 0, "#B8C4CF", bevel=.01)      # le seuil, en haut
RIG["heligaine"] = [[0, 0, 0]]
model("heliverre")
for s in (1, -1): box((s * (GX - .06), GF / 2, 1.36), (.02, GF - .22, 2.0), 0, "#BFEAF5", NOINK, 0); box((s * (GX - .06), GF / 2, 3.67), (.02, GF - .22, 2.36), 0, "#BFEAF5", NOINK, 0); box((s * (GX - .06), GF / 2, 6.23), (.02, GF - .22, 2.5), 0, "#BFEAF5", NOINK, 0)
box((0, .06, 6.23), (GX * 2 - .22, .02, 2.5), 0, "#BFEAF5", NOINK, 0); box((0, .06, 3.67), (GX * 2 - .22, .02, 2.36), 0, "#BFEAF5", NOINK, 0)
RIG["heliverre"] = [[0, 0, 0]]
model("helicab"); box((0, GF / 2, -.05), (GX * 2 - .28, GF - .3, .1), 0, "#C9D3DC", bevel=.01); box((0, GF / 2, .004), (GX * 2 - .4, GF - .42, .01), 0, "#E6ECF1", NOINK, 0); box((0, GF / 2, 2.22), (GX * 2 - .28, GF - .3, .08), 0, "#DCE4EC", bevel=.01); box((0, GF / 2, 2.17), (GX * 2 - .6, GF - .9, .03), 0, "#FFF4D9", GLOW, .004)
for s in (1, -1): tube([(s * (GX - .2), .3, .95), (s * (GX - .2), GF - .3, .95)], .022, 0, "#8FA0B1", u=6); [tube([(s * (GX - .17), y, 0), (s * (GX - .17), y, 2.2)], .02, 0, "#8FA0B1", u=5) for y in (.25, GF - .25)]
RIG["helicab"] = [[0, 0, 0]]
model("helimanche"); cyl((0, 0, 1.0), .035, 2.0, 0, WHITE, u=8, bevel=.005); cyl((0, 0, .04), .12, .08, 0, GRIS, u=10, bevel=.01)
for k in range(3): cyl((0, .28 + .42 * k, 1.9), .2 - .035 * k, .42, 1 + k, ROUGE if k % 2 == 0 else WHITE, axis="y", u=12, r2=.165 - .035 * k, bevel=0)
RIG["helimanche"] = [[0, 0, 0], [0, .06, 1.9], [0, .49, 1.9], [0, .91, 1.9]]
