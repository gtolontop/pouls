# Les décors des vignettes, en plus des meubles de build.py : la dalle, deux murs hauts au plus, portes, fenêtres, façades, maquettes.
# vignettes.py glisse ce fichier dans une copie de build.py, juste avant l'export. Mêmes repères : x, y en unités de jeu, z en mètres.
def dalle(x0, y0, x1, y1, c="#FFFFFF", e=2.4, ep=.26):
    """Le socle de l'îlot : une dalle épaisse, son liseré clair tout autour du sol."""
    box(x0 - e, y0 - e, -.021 - ep, x1 + e, y1 + e, -.021, m(c, .8), .035, name="socle dalle")
    box(x0 - e + .5, y0 - e + .5, -.021 - ep - .09, x1 + e - .5, y1 + e - .5, -.021 - ep + .01, m("#C9D6E2", .8), .02, name="socle dessous")
def herbe(x0, y0, x1, y1, c="#A9DB92"): box(x0, y0, 0, x1, y1, .121, m(c, .95), 0, name="trottoir herbe")
def aplat(x0, y0, x1, y1, c, z=.127): box(x0, y0, .1, x1, y1, z, m(c, .9), 0, name="sol aplat")
def pave(x0, y0, x1, y1): box(x0, y0, 0, x1, y1, .124, FLOORS["walk"], 0, name="sol pave")
def mur(ax, f, a, b, h=1.9, c="#BFE6DF", trous=(), th=1.6, lam=.62, corps="#FFFDF8"):
    """Un mur de fond : ax dit s'il court en x ou en y, f où il est. Bas teinté, plinthe, tranche bleu nuit. trous : des portes, [centre, largeur, 0, hauteur]."""
    F0, F1 = f - th / 2, f + th / 2
    def B(u0, u1, p0, p1, z0, z1, mt, bv, n): box(*((u0, p0, z0, u1, p1, z1) if ax == "x" else (p0, u0, z0, p1, u1, z1)), mt, bv, name=n)
    # D'une seule pièce, portes découpées : aucun joint, donc aucun trait au milieu du mur.
    P, bas, u = [(a, 0)], [], a
    for g, w, z0, z1 in sorted([tuple(t) for t in trous]): P += [(g - w / 2, 0), (g - w / 2, z1), (g + w / 2, z1), (g + w / 2, 0)]; bas.append((u, g - w / 2)); u = g + w / 2
    bas.append((u, b)); P += [(b, 0), (b, h), (a, h)]; prof(P, F0, F1, m(corps, .8), 0, "y" if ax == "x" else "x", "mur")
    for u0, u1 in bas: B(u0 + .02, u1 - .02, F1 - .1, F1 + .06, .1, lam, m(c, .8), 0, "filet"); B(u0 + .02, u1 - .02, F1 - .1, F1 + .12, lam - .02, lam + .02, WHITE, 0, "filet"); B(u0, u1, F1 - .1, F1 + .16, 0, .11, m("#8FB9C9", .7), .008, "plinthe")
    B(a - .16, b + .16, F0 - .16, F1 + .16, h, h + .07, NAVY, .02, "tranche")
def murs(w, d, h=1.9, c="#BFE6DF", tx=(), ty=(), corps="#FFFDF8"):
    """Les deux murs du fond, en équerre ; l'angle appartient au premier."""
    mur("x", 0, -.8, w, h, c, tx, corps=corps); mur("y", 0, .8, d, h, c, ty, corps=corps)
def vue(ax, u, w, z0=.78, z1=1.62, k=2):
    """Une fenêtre : cadre blanc, vitre claire, un peu de vert dehors, une tablette. Au mur du fond (x) ou au mur de gauche (y)."""
    def B(u0, u1, p0, p1, z0, z1, mt, bv=.008, n="b"): box(*((u0, p0, z0, u1, p1, z1) if ax == "x" else (p0, u0, z0, p1, u1, z1)), mt, bv, name=n)
    a, b = u - w / 2, u + w / 2; B(a, b, .9, 1.05, z0, z1, WHITE, .01); B(a + .5, b - .5, 1.0, 1.1, z0 + .05, z1 - .05, m("#BDE8FA", .3), 0, "filet"); B(a + .5, b - .5, 1.08, 1.13, z0 + .05, z0 + .05 + (z1 - z0) * .24, m("#A9DB92"), 0, "filet")
    for i in range(1, k): q = a + w * i / k; B(q - .16, q + .16, 1.0, 1.25, z0 + .03, z1 - .03, WHITE, .004)
    B(a - .5, b + .5, .9, 1.9, z0 - .05, z0, m("#E4ECF2"), .012)
def cadre_porte(ax, f, g, w, z1=1.5, c="#5BB7E5"):
    """L'huisserie d'une porte percée dans un mur."""
    def B(u0, u1, p0, p1, z0, z1, mt, bv=.01): box(*((u0, p0, z0, u1, p1, z1) if ax == "x" else (p0, u0, z0, p1, u1, z1)), mt, bv, name="huisserie")
    for s in (-1, 1): q = g + s * w / 2; B(q - .5, q + .5, f - 1.05, f + 1.05, 0, z1 + .05, m(c))
    B(g - w / 2 - .5, g + w / 2 + .5, f - 1.05, f + 1.05, z1, z1 + .1, m(c))
def pendule_mur(x, z=1.45, r=.22):
    """L'horloge ronde, en grand, au mur du fond : on la voit d'abord."""
    cyl(x, z, 1.0, 1.15, r, NAVY, "Y", verts=40, bevel=.012); cyl(x, z, 1.1, 1.2, r - .035, WHITE, "Y", verts=40, bevel=0, name="filet")
    for k in range(12): a = k * math.pi / 6; q = (r - .062) * 10; cyl(x + q * math.cos(a), z + q / 10 * math.sin(a), 1.18, 1.23, .011 if k % 3 else .018, DARK, "Y", verts=8, bevel=0, name="filet")
    for a, l, e in ((1.9, r * 5.2, .022), (-.35, r * 7, .015)): tube([(x, 1.26, z), (x + l * math.cos(a), 1.26, z + l / 10 * math.sin(a))], e, DARK, 6, "filet")
    cyl(x, z, 1.2, 1.32, .025, CORAL, "Y", verts=12, bevel=0, name="filet")
def croix(x, y, z, s, c="#EF5B55", e=.35):
    """Une croix, tournée vers nous (sud)."""
    c = m(c); box(x - s * .5, y, z - s * .017, x + s * .5, y + e, z + s * .017, c, .006); box(x - s * .17, y, z - s * .05, x + s * .17, y + e, z + s * .05, c, .006)
def mot(s, x, y, z, t, c="#FFFFFF", face="S"): text(s, x, y, z, t, m(c), face)
def panneau(x0, x1, y, z0, z1, c): box(x0, y - .35, z0, x1, y + .1, z1, m(c), .02)
def salle(props, dx, dy):
    """Une salle du jeu, posée ailleurs : ses meubles, décalés."""
    tout = lambda: set(col_main.objects) | set(col_glass.objects); av = tout()
    for q in props:
        t, a = q["t"], q["a"]; n0 = tout(); nom, _, face = t.partition("@")
        if t == "floor": cls, x, y, w, d = a; box(x, y, 0, x + w, y + d, .121 if cls == "corridor" else .123, FLOORS[cls], 0, name="sol " + cls); continue
        globals()[nom](*a)
        if face: tourner(tout() - n0, a[0], a[1], {"S": 0, "E": 90, "N": 180, "O": -90}[face])
    bpy.context.view_layer.update(); T = Matrix.Translation((dx * U, -dy * U, 0))
    for o in tout() - av: o.matrix_world = T @ o.matrix_world
def muret(*a): wall(*a)
def casier(x, y, n=3, c=("#5BB7E5", "#8FDCB8", "#FFCB47")):
    """Les casiers du vestiaire, contre le mur du fond."""
    for i in range(n):
        a = x + i * 4.4; box(a, y, .06, a + 4.2, y + 4.4, 1.5, WHITE, .02); box(a + .3, y + 4.3, .12, a + 3.9, y + 4.62, 1.44, m(c[i % len(c)]), .015); [filet(a + 1, y + 4.6, 1.26 - .06 * k, a + 3.2, y + 4.67, 1.285 - .06 * k, WHITE) for k in range(3)]; box(a + 3.1, y + 4.6, .7, a + 3.4, y + 4.85, .86, INOX, .006)
def courbe_mur(x, y, w, z0, z1):
    """Le grand écran au mur : des barres qui baissent."""
    box(x, y + .1, z0, x + w, y + .5, z1, DARK, .015); filet(x + .4, y + .46, z0 + .04, x + w - .4, y + .56, z1 - .04, m("#F7FBFD", .5, 0, 1)); H_ = z1 - z0 - .16; n = 6
    for i in range(n): a = x + 1.6 + i * (w - 3) / n; filet(a, y + .54, z0 + .08, a + (w - 3) / n * .62, y + .62, z0 + .08 + H_ * [.95, .82, .88, .6, .46, .34][i], m(["#F4796B", "#F4796B", "#FF9F5A", "#FFCB47", "#8FDCB8", "#35B8A6"][i], .5, 0, 1))
def immeuble(x, y, w, d, n, c="#FFFDF8", bande="#5BB7E5", pas=6.2, et=1.05, porte=False, toit=True):
    """Un bâtiment d'hôpital, fermé : n étages, fenêtres en rang sur ses deux faces visibles, bandeaux de couleur, toit-terrasse et ses machines."""
    H_ = n * et; box(x, y, 0, x + w, y + d, H_, m(c, .8), .03, name="mur"); box(x - .5, y - .5, H_, x + w + .5, y + d + .5, H_ + .2, NAVY, .03, name="tranche"); box(x + .8, y + .8, H_ + .1, x + w - .8, y + d - .8, H_ + .215, m("#DFE8EF"), 0, name="filet"); box(x - .2, y - .2, 0, x + w + .2, y + d + .2, .16, m("#C9D6E2"), .01)
    for k in range(n):
        z0, z1 = k * et + .34, k * et + .8
        if k: box(x - .12, y - .12, k * et - .03, x + w + .12, y + d + .12, k * et + .05, m(bande), .008)
        for L, ax in ((w, "x"), (d, "y")):
            q = max(1, int((L - 2) // pas)); s = (L - 2) / q
            for i in range(q):
                a, b = 1 + i * s + s * .18, 1 + i * s + s * .82
                if porte and k == 0 and ax == "x" and abs((a + b) / 2 - w / 2) < 8.5: continue
                g = m("#8FD3F0" if (i * 7 + k * 5) % 6 else "#FFE39A", .25)
                if ax == "x": box(x + a, y + d - .1, z0, x + b, y + d + .16, z1, WHITE, .012); filet(x + a + .4, y + d + .1, z0 + .04, x + b - .4, y + d + .2, z1 - .04, g)
                else: box(x + w - .1, y + a, z0, x + w + .16, y + b, z1, WHITE, .012); filet(x + w + .1, y + a + .4, z0 + .04, x + w + .2, y + b - .4, z1 - .04, g)
    if porte:
        a = x + w / 2; box(a - 5.6, y + d - .1, 0, a + 5.6, y + d + .25, .8, m("#5BB7E5"), .015); filet(a - 5, y + d + .2, .04, a - .2, y + d + .32, .74, m("#D5F2FD", .25)); filet(a + .2, y + d + .2, .04, a + 5, y + d + .32, .74, m("#D5F2FD", .25)); box(a - 7, y + d, .86, a + 7, y + d + 5, .97, m("#F4796B"), .02); [cyl(a + s * 6, y + d + 4.2, 0, .88, .035, WHITE, verts=12) for s in (-1, 1)]
    if toit:
        for i in range(max(1, int(w // 26))): box(x + 4 + i * 11, y + 4, H_ + .15, x + 10 + i * 11, y + 9, H_ + .62, m("#C9D6E2"), .03); cyl(x + 7 + i * 11, y + 6.5, H_ + .62, H_ + .67, .17, m("#8798A8"), verts=20)
def enseigne_toit(x, y, z, s=6.5):
    """Le H de l'hôpital, dressé sur le toit, tourné vers nous."""
    [cyl(x + q, y, z, z + .5, .03, STEEL, verts=8) for q in (-s * .3, s * .3)]; box(x - s / 2, y - .4, z + .4, x + s / 2, y + .4, z + .4 + s / 10, m("#2C6FD1"), .03); text("H", x, y + .43, z + .4 + s / 20, s * .078, WHITE)
def helistation(x, y, z, r=9):
    """L'hélistation, sur le toit."""
    cyl(x, y, z, z + .16, r / 10, m("#5B7690"), verts=48, bevel=.02); cyl(x, y, z + .155, z + .165, r / 10 - .08, WHITE, verts=48, bevel=0, name="filet"); cyl(x, y, z + .16, z + .17, r / 10 - .14, m("#5B7690"), verts=48, bevel=0, name="filet"); [filet(x + a, y + b, z + .165, x + c, y + d, z + .18, WHITE) for a, b, c, d in ((-3, -3.6, -1.7, 3.6), (1.7, -3.6, 3, 3.6), (-1.8, -.65, 1.8, .65))]
def auvent(x0, y0, x1, y1, z=2.75, s="URGENCES"):
    """L'auvent du quai des ambulances, son mot en grand."""
    box(x0, y0, z, x1, y1, z + .32, m("#EF5B55"), .035); box(x0 + .4, y0 + .4, z + .3, x1 - .4, y1 - .4, z + .335, m("#F58B84"), .004, name="filet"); [cyl(a, y1 - 1.6, 0, z, .055, WHITE, verts=16) for a in (x0 + 1.6, x1 - 1.6)]; text(s, (x0 + x1) / 2, y1 + .06, z + .16, .24, WHITE)
def paperasse(x, y):
    """Des dossiers en pile, sur le comptoir."""
    for k in range(7): e = .25 * ((k * 5) % 3 - 1); box(x - 1.3 + e, y - 1, 1.02 + .05 * k, x + 1.3 + e, y + 1, 1.065 + .05 * k, [SKY, WHITE, CORAL, SUN][k % 4], .006)
def vitrage(x0, x1, z0, z1):
    """Une fenêtre de façade."""
    box(x0, .9, z0, x1, 1.2, z1, WHITE, .012); filet(x0 + .6, 1.1, z0 + .06, x1 - .6, 1.26, z1 - .06, m("#BDE8FA", .3)); filet((x0 + x1) / 2 - .2, 1.2, z0 + .05, (x0 + x1) / 2 + .2, 1.32, z1 - .05, WHITE)
def affiche(x, z0=.86, z1=1.5, w=5):
    """Une affiche de prévention au mur du fond : un cœur, deux lignes."""
    box(x, 1.0, z0, x + w, 1.15, z1, NAVY, .008); filet(x + .4, 1.1, z0 + .04, x + w - .4, 1.2, z1 - .04, SUN); c = x + w / 2; z = z1 - .22
    for q in (-.42, .42): cyl(c + q, z, 1.15, 1.24, .062, CORAL, "Y", verts=18, bevel=0, name="filet")
    prof([(c - .98, z - .02), (c + .98, z - .02), (c, z - .15)], 1.15, 1.24, CORAL, 0, "y", "filet"); [filet(x + 1.1, 1.18, z0 + .1 + .07 * k, x + w - 1.1 - k * .4, 1.24, z0 + .125 + .07 * k, NAVY) for k in (0, 1)]
def rampe_lit(x, c="#5B7FD6"):
    """La tête de lit murale, en court : la gaine, sa lumière, trois prises de gaz."""
    box(x - 6, .9, .96, x + 6, 1.5, 1.14, m(c), .015); box(x - 5, .95, 1.17, x + 5, 1.35, 1.23, WHITE, .01)
    for q, k in ((-4.4, MINT), (-3, SUN), (3.6, SKY)): cyl(x + q, 1.05, 1.45, 1.72, .045, WHITE, "Y", verts=14, bevel=.005); cyl(x + q, 1.05, 1.7, 1.8, .024, k, "Y", verts=10, bevel=0, name="petit")
