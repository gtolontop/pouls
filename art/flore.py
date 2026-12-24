# Pouls : tout ce qui pousse. Les arbres, les arbustes, les haies, les fleurs, dessinés ici point par point et greffés dans ville.bin.gz.
#
#   python art/flore.py [dossier = site/assets/art]      (quelques secondes, sans Blender ; art/ville.py le fait de lui-même à la fin de son export)
#
# Une espèce, un modèle, une fonction. site/assets/jeu/flore.js dit ses couleurs, ses saisons, sa hauteur (à garder d'accord : art/ville.mjs vérifie)
# et où elle pousse. La même fonction sert trois fois : NIV vaut 0 pour la vue de près (volumes lisses, pétales, feuilles), 1 pour la vue
# habituelle, 2 pour la vue d'ensemble. De loin ces plantes se comptent par centaines : les niveaux 1 et 2 restent légers.
#
# Repères : ceux du jeu. Une unité vaut 10 cm ; x à droite, y vers nous, z en haut. Le format est celui de ville.py ; un sommet venu d'ici porte
# la marque MARQUE dans une couleur que le feuillage n'utilise pas : on peut greffer deux fois sans rien doubler.
#
# Les niveaux 0 et 1 ne voyagent pas en triangles : une fleur, une feuille, une touffe se répètent partout. Le fichier porte chaque forme une seule fois (un
# moule) et la liste de ses poses ; gl.js (eclore) les coule au chargement. Presque rien à télécharger, et des rondeurs vraiment rondes.
import gzip, json, math, os, sys
import numpy as np
pi, sin, cos, sqrt = math.pi, math.sin, math.cos, math.sqrt
MAT, FEUIL = 0, 8
MARQUE = (1, 2, 3)
NIV, PIECES, ESPECES = 0, [], {}
def espece(f): ESPECES[f.__name__] = f; return f
def V3(*p): return np.array(p, float)
def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def hsh(*v):
    h = 2166136261
    for c in repr(v).encode(): h = ((h ^ c) * 16777619) & 0xFFFFFFFF
    return h / 4294967296

# ---------------------------------------------------------------- les outils
ICI = (np.eye(3), np.zeros(3))      # le repère où l'on dessine
class dans:
    """Dessiner dans un autre repère : M le tourne et l'étire, t le déplace. Ce qui s'y répète à l'identique ne pèse qu'une fois."""
    def __init__(o, M, t=(0, 0, 0)): o.r = np.asarray(M, float), np.asarray(t, float)
    def __enter__(o): global ICI; o.av = ICI; ICI = o.av[0] @ o.r[0], o.av[0] @ o.r[1] + o.av[1]
    def __exit__(o, *_): global ICI; ICI = o.av
def Rz(a): return np.array([[cos(a), -sin(a), 0], [sin(a), cos(a), 0], [0, 0, 1]])
def taille(l, h=1):
    """Resserrer une plante, en largeur et en hauteur, pour qu'elle garde l'encombrement annoncé dans flore.js."""
    def deco(f):
        def g():
            with dans(np.diag([l, l, h])): f()
        g.__name__ = f.__name__; return g
    return deco
def pose(P, T, col, f=FEUIL, trait=1, ep=1.0, noye=None):
    """Un morceau. trait : 0 sans, 1 fin, 2 plein. ep : son épaisseur. noye : les points qu'un voisin recouvre."""
    P, T = np.asarray(P, float), np.asarray(T, int); n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); T = T[np.linalg.norm(n, axis=1) > 1e-9]; W = P @ ICI[0].T + ICI[1]; cache = W[:, 2] < -.01
    if noye is not None: cache |= noye
    PIECES.append((P, T, ~cache[T].all(1), ICI, col, f, trait, ep))
def normales(P, T):
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P)
    for i in range(3): np.add.at(N, T[:, i], n)
    return unit(N)
def bande(m, i, j):
    """Les triangles entre deux anneaux de m points, qui commencent en i et en j."""
    return [t for k in range(m) for t in ((i + k, j + k, j + (k + 1) % m), (i + k, j + (k + 1) % m, i + (k + 1) % m))]
def ferme(P, T):
    """Une forme close, retournée s'il le faut : ses faces regardent dehors."""
    P, T = np.asarray(P, float), np.asarray(T, int); a = P[T] - P.mean(0); return T if np.einsum("ij,ij->i", a[:, 0], np.cross(a[:, 1], a[:, 2])).sum() > 0 else T[:, ::-1]

ICO = {}
def ico(n):
    if n not in ICO:
        g = (1 + sqrt(5)) / 2; P = [(-1, g, 0), (1, g, 0), (-1, -g, 0), (1, -g, 0), (0, -1, g), (0, 1, g), (0, -1, -g), (0, 1, -g), (g, 0, -1), (g, 0, 1), (-g, 0, -1), (-g, 0, 1)]
        T = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2), (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5), (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
        P = [tuple(unit(V3(*p))) for p in P]
        for _ in range(n):
            vu, U = {}, []
            def m(a, b):
                k = (min(a, b), max(a, b))
                if k not in vu: vu[k] = len(P); P.append(tuple(unit(V3(*P[a]) + V3(*P[b]))))
                return vu[k]
            for a, b, c in T: x, y, z = m(a, b), m(b, c), m(c, a); U += [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]
            T = U
        ICO[n] = np.array(P), ferme(P, T)
    return ICO[n]

BOSSES = np.array([(cos(i * 2.4) * sqrt(1 - z * z), sin(i * 2.4) * sqrt(1 - z * z), z) for i in range(11) for z in [1 - (i + .5) / 11 * 1.8]])
def bosse(D, s, k=1.0):
    """Le relief d'une touffe : onze rondeurs qui se fondent l'une dans l'autre, sans pli. D : des directions."""
    c, q = cos(s), sin(s); B = BOSSES @ np.array([[c, q, 0], [-q, c, 0], [0, 0, 1]]); d = np.log(np.exp(14 * (D @ B.T)).sum(1)) / 14; t = np.clip((d - .72) / .3, 0, 1); return 1 + k * (.15 * t * t * (3 - 2 * t) - .09)
class Touffe:
    """Une masse de feuilles : x, y, z, r, sa teinte k, son tour s ; plat : sa hauteur sur sa largeur ; rel : la force du relief ; fin : sa finesse, si le rayon ne la dit pas bien."""
    def __init__(o, x, y, z, r, k=1.0, s=0, plat=.92, rel=1.0, trait=2, col="@0", fin=0): o.c = V3(x, y, z); o.fin = fin; o.r, o.k, o.s, o.plat, o.rel, o.trait, o.col = r, k, s, plat, rel, trait, col; o.e = V3(r, r, r * plat)
    def dans(o, P, m): q = (P - o.c) / o.e; l = np.linalg.norm(q, axis=1); return l < bosse(q / (l[:, None] + 1e-9), o.s, o.rel) - m
    def surface(o, D): return o.c + D * bosse(D, o.s, o.rel)[:, None] * o.e, unit(D / o.e)
def touffes(*L):
    """Pose des touffes : ce qu'une voisine recouvre n'est pas dessiné."""
    L = [q if isinstance(q, Touffe) else Touffe(*q) for q in L]
    for o in L:
        D, T = ico((o.fin or (3 if o.r > 2.4 else 2 if o.r > .8 else 1), 2 if o.r > 3.05 else 1, 1)[NIV]); M = np.diag(o.e) @ Rz(o.s); P0 = D * bosse(D, 0, o.rel)[:, None]; P = P0 @ M.T + o.c; cache = np.zeros(len(P), bool)
        for q in L:
            if q is not o: cache |= q.dans(P, (.05, .13, .2)[NIV])
        with dans(M, o.c): pose(P0, T, f"{o.col}:{o.k}", FEUIL, o.trait, 2 * o.r * min(1, o.plat), cache)
    return L
def dessus(L, n, h0=.05, s=0, garde=None):
    """n points bien écartés sur le dessus d'un groupe de touffes, avec leur normale ; h0 : jusqu'où descendre."""
    C, N = [], []
    for j, o in enumerate(L):
        m = int(26 + 9 * o.r); i = np.arange(m); h = 1 - (i + .5) / m * (1 - h0); a = i * 2.39996 + s + j; q = np.sqrt(1 - h * h); p, d = o.surface(np.stack((np.cos(a) * q, np.sin(a) * q, h), 1)); ok = p[:, 2] > .6
        for u in L:
            if u is not o: ok &= ~u.dans(p, -.12)
        if garde: ok &= np.array([garde(v) for v in d])
        C.append(p[ok]); N.append(d[ok])
    C, N = np.concatenate(C), np.concatenate(N); pris = [int(np.argmax(C @ V3(sin(s) * .4, cos(s) * .4, 1)))]; d = np.linalg.norm(C - C[pris[0]], axis=1)
    while len(pris) < min(n, len(C)): i = int(np.argmax(d)); pris.append(i); d = np.minimum(d, np.linalg.norm(C - C[i], axis=1))
    return [(C[i], N[i]) for i in pris]

def lisse(P, n):
    """Une courbe douce par ces points (Catmull-Rom), n pas entre deux ; les colonnes en plus (des rayons) suivent."""
    Q = np.array(P, float); Q = np.vstack((2 * Q[0] - Q[1], Q, 2 * Q[-1] - Q[-2])); out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        for k in range(n): t = k / n; out.append((b * 2 + (c - a) * t + (a * 2 - b * 5 + c * 4 - d) * t * t + (b * 3 - a - c * 3 + d) * t ** 3) / 2)
    return np.array(out + [Q[-2]])
def balaye(C, w, h, col, K=8, f=FEUIL, trait=1, ref=None, forme=None, bouts=(True, True), ep=None, haut=.55):
    """Une section promenée le long de C. w, h : sa demi-largeur et sa demi-épaisseur en chaque point. forme : la section ; un cercle sans elle."""
    C = np.asarray(C, float); n = len(C); w, h = np.broadcast_to(w, n).astype(float), np.broadcast_to(h, n).astype(float); d = unit(np.gradient(C, axis=0)); a = np.arange(K) * 2 * pi / K; S = np.stack((np.cos(a), np.sin(a)), 1) if forme is None else np.array(forme, float); K = len(S)
    r = ref if ref is not None else (V3(1, 0, 0) if abs(d[0][0]) < .8 else V3(0, 1, 0)); P, T = [], []
    for i in range(n): u = unit(r - d[i] * (r @ d[i])); r = r if ref is not None else u; v = np.cross(d[i], u); P += [C[i] + u * S[k, 0] * w[i] + v * S[k, 1] * h[i] for k in range(K)]
    for i in range(n - 1): T += bande(K, i * K, (i + 1) * K)
    for bout, i in zip(bouts, (0, n - 1)):
        if bout: P.append(C[i] + d[i] * (-1 if i == 0 else 1) * min(w[i], h[i]) * haut); j = len(P) - 1; T += [(j, i * K + k, i * K + (k + 1) % K) if i == 0 else (j, i * K + (k + 1) % K, i * K + k) for k in range(K)]
    P, T = np.array(P), np.array(T); g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); m = min(len(T), 2 * K * (n - 1)); axe = np.repeat((C[:-1] + C[1:]) / 2, 2 * K, 0)[:m]
    if ((P[T[:m]].mean(1) - axe) * g[:m]).sum() < 0: T = T[:, ::-1]
    pose(P, T, col, f, trait, ep or 2 * float(min(np.max(w), np.max(h))))
def tige(P, r, col, K=8, f=MAT, trait=2, n=3):
    """Un tronc, une branche, une tige : rond, courbe, plus fin où le rayon le dit."""
    R = r if isinstance(r, (list, tuple)) else [r] * len(P); Q = np.array([(*p, q) for p, q in zip(P, R)])
    if len(P) > 2: Q = lisse(Q, (n, 1, 1)[NIV])
    if len(P) == 2 and NIV == 0:      # une tige droite : toujours la même, étirée
        A, B = V3(*P[0]), V3(*P[1]); u, v, _ = repere(B - A)
        with dans(np.stack((u * R[0], v * R[0], B - A), 1), A): return balaye([(0, 0, 0), (0, 0, 1)], np.array((1, R[1] / R[0])), np.array((1, R[1] / R[0])), col, K, f, trait, bouts=(A[2] < .1, True), ep=2 * R[0], haut=0)
    q = np.maximum(Q[:, 3], .05); balaye(Q[:, :3], q, q, col, (K, max(4, K * 2 // 3), 4)[NIV], f, trait, haut=0 if P[0][2] < .1 else .55)      # posée au sol, elle a un dessous plat : le trait en fait le tour
def tourne(P, col, x=0, y=0, K=24, cotes=0, creux=0.0, s=0, f=FEUIL, trait=2, n=3, vrille=0.0, ep=None, doux=True):
    """Une forme tournée : P donne (rayon, hauteur) de bas en haut ; cotes et creux : des côtes arrondies."""
    Q = lisse(P, (n, 1, 1)[NIV]) if doux else np.array(P, float); Q[:, 0] = np.maximum(Q[:, 0], 0); K = (K, max(8, cotes * 2, K // 2), max(7, cotes))[NIV]; a = np.arange(K) * 2 * pi / K; V = []
    for r, z in Q: V += [(x + cos(t + s + z * vrille) * q, y + sin(t + s + z * vrille) * q, z) for t in a for q in [r * (1 - creux * (.5 - .5 * cos(cotes * t) if NIV < 2 else .3))]]
    m = len(Q); T = [t for i in range(m - 1) for t in bande(K, i * K, (i + 1) * K)]; V += [(x, y, Q[0][1]), (x, y, Q[-1][1])]; T += [(m * K, k, (k + 1) % K) for k in range(K)] + [(m * K + 1, (m - 1) * K + (k + 1) % K, (m - 1) * K + k) for k in range(K)]; pose(V, ferme(V, T), col, f, trait, ep or 2 * max(Q[:, 0]))

def repere(n, tour=0.0): n = unit(np.asarray(n, float)); u = unit(np.cross(V3(0, 1, 0) if abs(n[1]) < .9 else V3(1, 0, 0), n)); v = np.cross(n, u); return u * cos(tour) + v * sin(tour), v * cos(tour) - u * sin(tour), n
def eventail(m): return [(0, 1 + k, 1 + (k + 1) % m) for k in range(m)]
def fleur(p, n, r, col="@2", coeur="@1", petales=5, tour=0.0, creux=.42, pointe=.55, coupe=.22, trait=1, enfonce=.1, coeurR=.27, bords=6):
    """Une fleur de face : un seul volume bombé, découpé en pétales ronds, et son cœur. coupe : ce que les pétales remontent."""
    u, v, n = repere(n, tour); m = (petales * bords, 8, 6)[NIV]; a = np.arange(m) * 2 * pi / m; q = np.abs(np.sin(petales * a / 2)) ** pointe if NIV == 0 else np.full(m, .62); R = 1 - creux + creux * q
    A = (((.36, .16, .06), (.74, .24 + coupe * .5, .10), (.97, .16 + coupe, .0), (1, .06 + coupe, 0)), ((.62, .30, 0), (1, .12, 0)), ((1, .14, 0),))[NIV]; P = [(0, 0, .12 if NIV == 0 else .34)]
    for t, z, g in A: P += [(cos(b) * w * t, sin(b) * w * t, z - g * (1 - e)) for b, w, e in zip(a, R, q)]
    T = eventail(m) + [t for i in range(len(A) - 1) for t in bande(m, 1 + i * m, 1 + (i + 1) * m)]
    if NIV == 0 and trait: P.append((0, 0, -.05)); j, i = len(P) - 1, 1 + (len(A) - 1) * m; T += [(j, i + (k + 1) % m, i + k) for k in range(m)]
    with dans(np.stack((u, v, n), 1) * r, np.asarray(p, float) - n * enfonce * r):
        pose(P, T, col, FEUIL, trait if NIV == 0 else 0, .5 * r)
        if coeur and NIV == 0: dome((0, 0, .14), (0, 0, 1), coeurR, .2, coeur)
def dome(p, n, r, h, col, K=9, trait=0):
    u, v, n = repere(n)
    with dans(np.stack((u * r, v * r, n * h), 1), p): pose([(0, 0, 1)] + [(cos(2 * pi * k / K) * q, sin(2 * pi * k / K) * q, z) for q, z in ((.62, .8), (1, .12)) for k in range(K)], eventail(K) + bande(K, 1, 1 + K), col, FEUIL, trait, .5 * r)
def rose(p, n, r, tour=0.0, col="@2"):
    """Une rose : trois tours de pétales serrés, de plus en plus clairs."""
    if NIV: return fleur(p, n, r * 1.02, col, None, trait=0)
    n = unit(np.asarray(n, float)); fleur(p, n, r, f"{col}:.94", None, 5, tour, .2, .7, .1, 1, .1, bords=4); fleur(p + n * r * .24, n, r * .68, col, None, 4, tour + .5, .2, .7, .16, 0, .1, bords=4); dome(p + n * r * .42, n, r * .36, r * .36, f"{col}:1.16", 8)
def pastille(p, n, L, w, col, tour=0.0, h=.22):
    """Une feuille couchée sur une masse : bombée, sa pointe vers +u, sans dessous."""
    if NIV == 2: return
    u, v, n = repere(n, tour); m = (12, 6)[NIV]; e = h * w * 1.5; P = [(0, 0, 1)]
    for q, z in (((.6, .92), (1, -.3)), ((1, 0),))[NIV]: P += [(cos(b) * q, sin(b) * (1 - .22 * cos(b)) * (1 - .4 * max(0, cos(b)) ** 2) * q, z - .45 * (cos(b) * q) ** 2) for b in np.arange(m) * 2 * pi / m]
    with dans(np.stack((u * L, v * w, n * e), 1), np.asarray(p, float) - n * .02 * L): pose(P, eventail(m) + (bande(m, 1, 1 + m) if NIV == 0 else []), col, FEUIL, 0, .3 * w)
def feuillage(L, n, taille=.8, s=0, h0=.1, clair=1.2, sombre=.86, saut=0):
    """Quelques feuilles claires, quelques feuilles sombres sur une masse. saut : les premières places, déjà prises par des fleurs."""
    for i, (p, d) in enumerate(dessus(L, n + saut, h0, s)[saut:]): pastille(p, d, taille * (.85 + .3 * hsh("f", i)), taille * .52, f"@0:{clair if i % 3 else sombre}", 6.28 * hsh("t", i, n))
LAME, PLATE = [(-1, 0), (-.5, .75), (0, .35), (.5, .75), (1, 0), (0, -.8)], [(-1, 0), (0, .8), (1, 0), (0, -.8)]      # la section d'une feuille : bombée, un pli au milieu ; ou un simple losange
def lame(x, y, z, a, L, mont, chute, w, col, n=7, ep=.3, trait=1, r0=0.0, forme=LAME, large=.42, bout=.04):
    """Une feuille qui part au cap a, monte de mont et retombe de chute ; large : où elle est la plus large ; bout : ce qui reste de sa largeur au bout."""
    n = (n, max(3, n // 2), 3)[NIV]; t = np.linspace(0, 1, n + 1); q = r0 + L * t; C = np.stack((q, q * 0, mont * np.sin(pi * np.minimum(1, t * 1.15) * .62) - chute * t * t), 1)
    e = np.where(t < large, .42 + .58 * np.sin(pi / 2 * t / large), bout + (1 - bout) * np.cos(pi / 2 * np.clip((t - large) / (1 - large), 0, 1)) ** .8)
    with dans(Rz(a), (x, y, z)): balaye(C, w * e, ep * (.35 + .65 * e), col, trait=trait, ref=V3(0, 1, 0), forme=forme if NIV == 0 else PLATE, bouts=(False, True))
def epi(P, r, col, K=7, rangs=5, trait=1, vague=.3, bout=.25):
    """Un épi : un fuseau à bourrelets, comme des fleurs serrées en étages."""
    if NIV: Q = lisse(P, 1); e = r * np.interp(np.linspace(0, 1, len(Q)), (0, .45, 1), (.5, 1, .3)); return balaye(Q, e, e, col, (0, 5, 4)[NIV], FEUIL, 0)
    P = np.array(P, float); A, d = P[0], P[-1] - P[0]; l = np.linalg.norm(d)
    if np.linalg.norm(np.cross(P[1] - P[0], d)) < 1e-3: u, v, d = repere(d); M, P = np.stack((u, v, d * l / 2.5), 1), np.array([(0, 0, 0), (0, 0, 1.25), (0, 0, 2.5)])      # un épi droit : toujours le même
    else: M = Rz(math.atan2(d[1], d[0])); P = np.round((P - A) @ M, 3)
    Q = lisse(P, 8); m = rangs * 2 + 1; t = np.linspace(0, 1, m); C = np.stack([np.interp(t * (len(Q) - 1), np.arange(len(Q)), Q[:, k]) for k in range(3)], 1); e = r * (np.sin(pi * (.16 + .84 * t) ** .8) ** .6 * (1 - bout) + bout) * (1 - vague * (np.arange(m) % 2 == 0)); e[-1] *= .5
    with dans(M, A): balaye(C, e, e, col, K, FEUIL, trait)
def fronde(x, y, z, a, L, mont, chute, w, col, paires=8, trait=0, n=7, r=.16, pli=.5, large=1.0):
    """Une palme : une nervure qui s'arque et ses folioles, deux par deux, de plus en plus courtes."""
    if NIV: return lame(x, y, z, a, L, mont, chute, w * .62, col, 8, trait=0, ep=.2)
    X = lambda t: V3(L * t, 0, mont * sin(pi * min(1, t * 1.15) * .62) - chute * t * t); t = np.linspace(0, 1, n + 1); cote = V3(0, 1, 0); k = len(PIECES)
    with dans(Rz(a), (x, y, z)):
        balaye([X(q) for q in t], r * (1.1 - .8 * t), r * (1.1 - .8 * t), col, 5, FEUIL, trait, bouts=(False, True))
        for i in range(paires):
            q = .14 + .8 * i / (paires - 1); p = X(q); d = unit(X(min(1, q + .02)) - X(q - .02)); l = w * (sin(pi * (.2 + .74 * q)) ** .8); up = np.cross(d, cote); up = up if up[2] > 0 else -up
            for s in (-1, 1): e = unit(cote * s * .86 + d * .55); balaye([p + e * l * u - up * pli * l * u * u * .8 for u in (0, .3, .65, .95)], np.array((.45, .95, .72, .12)) * L * .42 / paires * large, np.array((.5, 1, .8, .3)) * .11, col, trait=trait, ref=unit(d - e * (d @ e)), forme=PLATE, bouts=(False, True))
        lame(*X(.93), 0, L * .13, -mont * .02, chute * .12, L * .2 / paires * large, col, 2, ep=.12, trait=trait)
        Ps, Ts, m = [], [], 0; M, o = ICI      # une palme entière ne fait qu'un moule
        for P, T, _, (A, b), *_ in PIECES[k:]: Ps.append((P @ A.T + b - o) @ np.linalg.inv(M).T); Ts.append(T + m); m += len(P)
        del PIECES[k:]; pose(np.concatenate(Ps), np.concatenate(Ts), col, FEUIL, trait, 2 * r)
def terre(r, h, col="#8A6A4C", trait=2, K=28): tourne([(r, 0), (r, h * .62), (r * .985, h * .9), (r * .955, h), (r * .5, h)], col, K=K, f=MAT, trait=trait, doux=False, ep=h)
def rondin(x, y, z, r, col, plat=1.0, trait=0, f=FEUIL, fin=1):
    """Une petite boule : un fruit, une baie."""
    D, T = ico((fin, 1, 0)[NIV])
    with dans(np.diag((r, r, r * plat)), (x, y, z)): pose(D, T, col, f, trait if NIV == 0 else 0, 2 * r * plat)

# ---------------------------------------------------------------- les grands arbres
def pied(P, r, c, K=12): (x, y, _), R = P[0], r[0]; tige([(x, y, 0), (x, y, .9), *P[1:]], [R * 1.04, (R + r[1] * 1.6) / 2.6, *r[1:]], c, K)
def tronc(h, r=1.25, c="#8B6B4E", K=12): pied([(0, 0, 0), (.02, 0, 2.2), (.1, 0, h * .5), (0, 0, h)], [r * 1.55, r * 1.04, r * .85, r * .7], c, K)
def branche(P, r, c, K=8, trait=2): tige(P, r, c, K, trait=trait)
def ecorce(L):
    """Les plaques d'un tronc de platane : des taches rondes, à ras."""
    for i, (r, a, z, h) in enumerate(L): pastille((cos(a) * r, sin(a) * r, z), (cos(a), sin(a), 0), h, h * .55, ("#9FA07C", "#EAE3CB")[i % 2], 0, .08)
@espece
def platane():                                                       # l'écorce en plaques claires, de grosses branches, une ramure large
    pied([(0, 0, 0), (0, 0, 2), (.2, 0, 10), (0, 0, 19)], [2.9, 1.95, 1.7, 1.5], "#CDC3A4", 14); ecorce([(1.8, a, z, h) for a, z, h in ((.4, 5, 1.5), (1.5, 9, 1.4), (-.3, 11, 1.5), (.9, 13.6, 1.3), (2.2, 4, 1.4), (1.9, 12.6, 1.3))])
    [branche([(0, 0, 14), (cos(a) * 4, sin(a) * 4, 20), (cos(a) * 7, sin(a) * 7, 25)], [1.1, .8, .5], "#CDC3A4") for a in (.5, 2.5, 4.4)]
    L = touffes((0, 0, 31, 9, 1, .3), *[(cos(a) * 8, sin(a) * 8, 25.5 + 2 * (i % 2), 6.2, (.9, .97, .93, .99, .88)[i], a) for i, a in enumerate((.6, 1.9, 3.1, 4.4, 5.6))]); feuillage(L, 26, 1.35, .4)
@espece
@taille(1, 1.045)
def mail():                                                          # le platane taillé des places : des bras noueux, un plafond de feuilles
    pied([(0, 0, 0), (0, 0, 2), (0, 0, 14)], [2.3, 1.55, 1.3], "#CDC3A4", 12); ecorce([(1.46, a, z, h) for a, z, h in ((.4, 4, 1.3), (1.4, 8, 1.2), (.2, 11, 1.1))])
    [branche([(0, 0, 12), (cos(a) * 3.4, sin(a) * 3.4, 15.4), (cos(a) * 6.2, sin(a) * 6.2, 19)], [.9, .7, .8], "#CDC3A4") for a in (.7, 2.3, 3.9, 5.4)]
    L = touffes((0, 0, 23.4, 7.4, 1, .6, .62), *[(cos(a) * 5.6, sin(a) * 5.6, 22, 4.6, .92 + .05 * (i % 2), a, .72) for i, a in enumerate((.7, 2, 3.2, 4.5, 5.8))]); feuillage(L, 20, 1.15, .4)
@espece
def tilleul():                                                       # un cœur dressé, serré et régulier
    tronc(16, 1.4, "#7E6A55"); L = touffes((0, 0, 23, 9, .94, .8, .95), (.4, .2, 31, 7.2, 1, 1.7, 1), (0, 0, 38, 4.2, 1.05, 2.4, 1.1)); feuillage(L, 22, 1.3, 1.1)
@espece
def chene():                                                         # le vieux chêne : plus large que haut, un tronc court et puissant
    pied([(0, 0, 0), (0, 0, 2.4), (.3, 0, 7), (0, 0, 13)], [4, 2.6, 2.1, 1.9], "#6F5842", 14); [branche([(0, 0, 10), (cos(a) * 5, sin(a) * 5, 15), (cos(a) * 9.5, sin(a) * 9.5, 19)], [1.3, 1, .6], "#6F5842") for a in (.2, 1.7, 3.3, 4.9)]
    L = touffes((0, 0, 27, 9.4, 1, .3), *[(cos(a) * 10, sin(a) * 10, z, r, k, a, .84) for a, z, r, k in ((.2, 20.4, 6.6, .9), (1.3, 21.4, 6.2, .96), (2.4, 21.8, 6.4, .93), (3.5, 21, 6.6, .98), (4.6, 20.4, 6.2, .9), (5.5, 21.6, 6, .95))]); feuillage(L, 28, 1.35, .4)
@espece
def erable():                                                        # une boule ajourée, portée par une fourche que l'on voit
    pied([(0, 0, 0), (0, 0, 2), (0, 0, 11)], [2, 1.3, 1.1], "#8A7763"); [branche([(0, 0, 9.6), (cos(a) * 3.8, sin(a) * 3.8, 15), (cos(a) * 7, sin(a) * 7, 21)], [.95, .75, .5], "#8A7763") for a in (.3, 2.4, 4.5)]
    L = touffes(*[(cos(a) * 7.4, sin(a) * 7.4, z, r, k, a) for a, z, r, k in ((.3, 22, 5.6, .92), (2.4, 24, 6, 1), (4.5, 22.6, 5.6, .95))], (0, 0, 25.6, 5.6, .9, .3), (1.6, -1, 31.6, 5.8, 1.04, .8)); feuillage(L, 22, 1.2, .3)
@espece
def bouleau():                                                       # deux troncs blancs rayés de noir, un feuillage léger qui retombe
    for P, r in (([(0, 0, 0), (-.4, 0, 12), (-1.2, .2, 24), (-1.4, 0, 37)], [1.05, .85, .6, .3]), ([(1.2, .6, 0), (2.8, 1, 11), (4.6, 1.6, 22), (5.2, 1.8, 29)], [.85, .7, .5, .3])):
        tige(P, r, "#F4F1E8", 9, n=2); Q = lisse([(*p, q) for p, q in zip(P, r)], 10)
        for i in range(6): p = Q[int((.1 + .13 * i) * 30)]; a = .8 + 1.1 * ((i * .62) % 1); pastille((p[0] + cos(a) * p[3], p[1] + sin(a) * p[3], p[2]), (cos(a), sin(a), 0), .5, .2, "#3B3F47", pi / 2, .1)
    L = touffes(*[(x, y, z, r, k, x, 1.25) for x, y, z, r, k in ((-1.4, 0, 37.5, 3.9, 1.06), (-4.6, 1.6, 30, 4, 1), (2, -2.6, 31, 3.9, .96), (5.4, 2, 28, 3.9, 1.02), (-3.6, -2.4, 23, 3.6, .92), (6.8, .4, 20.6, 3.3, .94), (.6, 4.4, 24.6, 3.8, 1))]); feuillage(L, 26, .9, .4)
def fuseau(P, k=1.0, s=0, n=7, cote=.14, x=0, y=0, trait=2, K=28): tourne(P, f"@0:{k}", x, y, K, n, cote, s, trait=trait, n=2)
def veines(P, n, L, s=0):
    """Des feuilles dressées, plaquées le long d'une forme tournée."""
    Q = lisse(P, 8)
    for i in range(n): j = int(len(Q) * (.12 + .76 * ((i * .755) % 1))); r, z = Q[j]; a = i * 2.4 + s; dr = Q[min(j + 1, len(Q) - 1)] - Q[j - 1]; d = unit(V3(dr[1] * cos(a), dr[1] * sin(a), -dr[0])); u, v, _ = repere(d); up = V3(0, 0, 1) - d * d[2]; pastille((cos(a) * r * .97, sin(a) * r * .97, z), d, L, L * .34, f"@0:{(1.16, .88, 1.1)[i % 3]}", math.atan2(up @ v, up @ u), .3)
@espece
def peuplier(): P = [(.9, 5.6), (3.6, 9), (4.9, 17), (4.6, 28), (3.4, 39), (1.7, 47), (.3, 52)]; tronc(12, 1.15, "#8C7F6A"); fuseau(P, .97, .2, 7, .07); veines(P, 44, 2.6, .3)      # la colonne des bords de rivière
@espece
def cypres(): P = [(1.2, 1.8), (3.5, 6), (4, 13), (3.4, 23), (2, 32), (.2, 39)]; tronc(4, .8); fuseau(P, .95, .4, 7, .07); veines(P, 34, 2.2, .9)      # la flamme sombre du Midi
def jupe(z0, z1, r, k, s=0, n=9, creux=.2, r1=.35):
    """Un étage de sapin : un cône un peu creusé, dont le bord ondule et retombe."""
    m = (n * 5, n * 2, n)[NIV]; a = np.arange(m) * 2 * pi / m; o = .5 + .5 * np.cos(n * a) if NIV < 2 else np.full(m, .7); A = ((0, 1, 0), (.3, .55, 0), (.62, .22, .25), (.9, .03, 1), (1, 0, 1), (.93, -.05, 1), (.3, .06, 0)) if NIV == 0 else ((0, 1, 0), (1, 0, 1), (.3, .06, 0)); P = []
    for t, h, w in A: P += [(cos(b + s) * R, sin(b + s) * R, z0 + (z1 - z0) * h + 1.0 * (1 - u) * w) for b, u in zip(a, o) for R in [(r1 + (r - r1) * t) * (1 - creux * (1 - u) * w)]]
    T = [t for i in range(len(A) - 1) for t in bande(m, i * m, (i + 1) * m)]; P.append((0, 0, z1 + .3)); T += [(len(P) - 1, j, (j + 1) % m) for j in range(m)]; pose(P, T, f"@0:{k}", FEUIL, 2, r)
@espece
def epicea(): tronc(6, 1.2, "#6F5140"); [jupe(4 + 6.3 * k, 15.5 + 6.6 * k, 10.4 - 1.65 * k, .84 + .05 * k, k * .5, 9 if k < 3 else 7) for k in range(6)]      # le grand conifère : des étages dentelés qui retombent
@espece
def cedre():                                                         # des plateaux étagés autour d'un tronc droit
    pied([(0, 0, 0), (0, 0, 2.2), (0, 0, 20), (0, 0, 37)], [2.8, 1.85, 1.3, .4], "#76604C"); L = []
    for i, (a, z, q, r) in enumerate(((.3, 13, 9.4, 6.6), (1.9, 14.4, 9, 6.2), (3.4, 13.4, 9.2, 6.4), (5, 14.8, 8.8, 6), (1.1, 21.6, 6.6, 6), (3.1, 22.6, 6.4, 5.8), (5.2, 22, 6.4, 5.8), (.4, 29.4, 4, 5), (2.6, 30.2, 3.6, 4.8), (4.6, 29.6, 3.8, 4.8))): L.append(Touffe(cos(a) * q, sin(a) * q, z, r, (.88, .94, 1.0)[(i > 3) + (i > 6)] + .03 * (i % 2), a, .22, .7)); branche([(0, 0, z - 3), (cos(a) * q, sin(a) * q, z - .6)], [.7, .4], "#76604C", 6)
    L += [Touffe(0, 0, 36.4, 3.8, 1.06, .4, .36, .7), Touffe(0, 0, 39.4, 1.9, 1.1, .4, .74, .5)]; touffes(*L); feuillage(L, 34, 1.05, .2, .45)
@espece
def pinParasol():                                                    # un fût nu et roux, une ombrelle
    tige([(0, 0, 0), (.05, 0, .8), (.6, .2, 9), (-.3, 0, 18), (.2, 0, 26)], [2.1, 1.72, 1.32, 1.18, 1], "#B4795A", 12); [branche([(0, 0, 21), (cos(a) * 4, sin(a) * 4, 27), (cos(a) * 7, sin(a) * 7, 31)], [.8, .6, .4], "#B4795A") for a in (.4, 1.9, 3.5, 5.1)]
    L = touffes((0, 0, 34, 11.4, 1, .6, .27), *[(cos(a) * 9.4, sin(a) * 9.4, 32.4 + .8 * (i % 2), 5.4, .92 + .04 * (i % 2), a, .34) for i, a in enumerate((.4, 1.3, 2.2, 3.1, 4, 4.9, 5.8))]); feuillage(L, 26, 1.3, .6, .5)
@espece
def saule():                                                         # le saule pleureur : ses rideaux descendent presque à terre
    pied([(0, 0, 0), (0, 0, 2), (.8, 0, 8), (0, 0, 16)], [2.6, 1.75, 1.6, 1.3], "#86725B"); L = touffes((0, 0, 25, 8.4, 1.02, .5, .86), (-1, 1.6, 30, 5.4, 1.08, 1.5, .8)); feuillage(L, 12, 1.2, .7, .4)
    for i in range(19):
        a = i * 2 * pi / 19 + .15; q, z = 7.2 + 1.3 * (i % 2), 4.5 + 5 * ((i * .618) % 1); Q = lisse([(cos(a) * 5, sin(a) * 5, 29, 1), (cos(a) * q * 1.12, sin(a) * q * 1.12, 25.4, 1.5), (cos(a) * q * 1.34, sin(a) * q * 1.34, 18, 1.45), (cos(a) * q * 1.36, sin(a) * q * 1.36, z + 4, 1.05), (cos(a) * q * 1.3, sin(a) * q * 1.3, z, .22)], (3, 1, 1)[NIV]); balaye(Q[:, :3], Q[:, 3], Q[:, 3] * .8, f"@0:{(.9, 1, 1.09)[i % 3]}", (8, 4, 4)[NIV], FEUIL, 2, ref=V3(-sin(a), cos(a), 0), bouts=(False, True))
        if NIV == 0:
            for j in range(3): p = Q[5 + 2 * j]; d = V3(cos(a), sin(a), .1); pastille(p[:3] + d * p[3] * .76 + V3(-sin(a), cos(a), 0) * (.4 if j % 2 else -.35), d, 1.0, .34, f"@0:{(1.16, .84)[(i + j) % 2]}", 0, .25)
@espece
def palmier():                                                       # le stipe à anneaux, la couronne de palmes
    P = lisse([(0, 0, 0), (.9, .2, 9), (1.4, .3, 18), (1.2, .2, 27)], (8, 3, 1)[NIV]); R = np.array([1.24 + .14 * (1 if i % 2 else -1) * (NIV < 2) for i in range(len(P))]); R[0] = 1.95; R[1] = max(R[1], 1.55); balaye(P, R, R, "#A98763", (12, 8, 4)[NIV], MAT, 2, haut=0); touffes(Touffe(1.2, .2, 27.4, 1.9, 1, 0, .9, 0, 2, "#8FA35E"))
    for i in range(9): fronde(1.2, .2, 27.6, i * 2 * pi / 9 + .2, 13, 6.4, 10.6, 3.5, f"@0:{.92 + .08 * (i % 2)}", 14, 1, 8, .26, .7, 1.05)
    for i in range(5): fronde(1.2, .2, 28, i * 2 * pi / 5 + .5, 9.2, 9.0, 5, 2.8, "@0:1.1", 11, 1, 7, .24, .6, 1.05)
    [rondin(1.2 + cos(a) * 2, .2 + sin(a) * 2, 26, 1, "#E3A24A", trait=1, fin=2) for a in (.3, 1.3, 2.4, 4)]
@espece
def olivier():                                                       # un tronc tordu, un feuillage d'argent en petites masses
    tige([(0, 0, 0), (.2, .05, .9), (1, .3, 4), (-.6, .5, 8), (.3, 0, 12)], [2.7, 2.2, 1.7, 1.45, .9], "#9A8B78", 12, n=4); [branche([(-.4, .4, 7.4), (cos(a) * 3, sin(a) * 3, 12), (cos(a) * 5, sin(a) * 5, 15)], [.9, .7, .4], "#9A8B78") for a in (.4, 2.4, 4.6)]
    L = touffes(*[(cos(a) * q, sin(a) * q, z, r, k, a, .82) for a, q, z, r, k in ((.4, 5, 16, 4.6, .93), (2.4, 5, 17, 4.6, 1.02), (4.6, 4.6, 16.4, 4.4, .92), (1.4, 1.6, 20.6, 4.8, 1.05), (3.5, 3, 20, 3.8, .98))]); feuillage(L, 26, .85, .3)

# ---------------------------------------------------------------- les petits arbres d'ornement
@espece
@taille(.9)
def magnolia():                                                      # plusieurs pieds, de grandes fleurs en coupe
    [branche([(0, 0, 0), (cos(a) * 1.6, sin(a) * 1.6, 6), (cos(a) * 4.4, sin(a) * 4.4, 14)], [1.15, .85, .5], "#97877A", 9) for a in (.5, 2.6, 4.7)]; L = touffes(*[(x, y, z, r, k, x, .9) for x, y, z, r, k in ((4.4 * cos(.5), 4.4 * sin(.5), 16, 5, .93), (4.4 * cos(2.6), 4.4 * sin(2.6), 17, 5.2, 1), (4.4 * cos(4.7), 4.4 * sin(4.7), 16.4, 5, .95), (0, 0, 22, 5.4, 1.04))])
    for i, (p, n) in enumerate(dessus(L, 20, .05, .3)):
        n = unit(n + V3(0, 0, .7))
        if NIV: fleur(p, n, 1.35, "@2" if i % 2 else "@2:1.15", None, trait=0)
        else: fleur(p, n, 1.5, "@2", None, 6, i * .7, .3, .6, .42, 1, .05, bords=4); fleur(p + n * .35, n, .95, "@2:1.12", None, 5, i * .7 + .4, .26, .6, .6, 0, .05, bords=4); dome(p + n * .5, n, .3, .5, "@1", 6)
@espece
@taille(.97)
def cerisier():                                                      # un nuage en largeur, sur des branches qui s'ouvrent bas
    pied([(0, 0, 0), (0, 0, 1.7), (.2, 0, 8)], [1.8, 1.2, 1.05], "#80594F"); [branche([(.2, 0, 7), (cos(a) * 3.6, sin(a) * 3.6, 12), (cos(a) * 6.6, sin(a) * 6.6, 16.6)], [.9, .65, .4], "#80594F") for a in (.3, 1.9, 3.4, 5)]
    L = touffes((0, 0, 21.6, 6.6, 1, .4, .8), *[(cos(a) * 6.8, sin(a) * 6.8, z, 5, k, a, .78) for a, z, k in ((.3, 18, .92), (1.9, 18.6, .98), (3.4, 18.2, 1), (5, 17.6, .93))])
    if NIV < 2: [fleur(p, n, .95, ("@0:1.25", "@0:1.14")[i % 2], "@0:.9", 5, i, trait=0, bords=4) for i, (p, n) in enumerate(dessus(L, 30, .0, .4))]
@espece
@taille(.92)
def fruitier():                                                      # le pommier du jardin, ouvert en gobelet
    pied([(0, 0, 0), (0, 0, 1.4), (0, 0, 6)], [1.5, 1, .9], "#8B6B4E", 10); [branche([(0, 0, 5), (cos(a) * 3.4, sin(a) * 3.4, 11)], [.75, .45], "#8B6B4E", 7) for a in (.5, 2.6, 4.7)]; L = touffes(*[(x, y, z, r, k, x, .9) for x, y, z, r, k in ((4 * cos(.5), 4 * sin(.5), 13, 4.6, .93), (4 * cos(2.6), 4 * sin(2.6), 13.8, 4.8, 1.02), (4 * cos(4.7), 4 * sin(4.7), 13.4, 4.6, .95), (0, 0, 17.4, 4.6, 1.04))])
    feuillage(L, 20, .85, 1, -.05, saut=18); [rondin(*(p + n * .3), .9, "@2", .94, 1, fin=2) for p, n in dessus(L, 18, -.05, 1)]
@espece
def jeune(): tige([(0, 0, 0), (0, 0, 17)], [.58, .42], "#8B6B4E", 8); [tige([(x, 0, 0), (x, 0, 11)], .38, "#D8B07C", 8) for x in (-2.2, 2.2)]; feuillage(touffes((0, 0, 18.6, 4.4, .96, .4, 1), (.4, .2, 23.4, 3, 1.05, 1.2, 1.1)), 12, .85, .6)      # un jeune sujet, tenu par ses deux tuteurs (ville.py pose le lien)
@espece
def boule(): tronc(18, .95); feuillage(touffes((0, 0, 25, 8.2, 1, 1.2, .95, .8)), 18, 1.25, .7)      # l'arbre d'alignement taillé en boule

# Les mêmes en hiver, sans feuilles : une silhouette ronde, une dressée, une qui pleure. L'écorce prend la troisième teinte de l'exemplaire
# (la deuxième, sur une matière mate, est celle des toits : on y verrait des tuiles).
def ramure(L, r, ecarts):
    """Des branches qui se divisent deux fois."""
    for i, (a, q, z0, z1) in enumerate(L):
        p = (cos(a) * q, sin(a) * q, z1); P = [(0, 0, z0), (p[0] * .55, p[1] * .55, z0 + (z1 - z0) * .45), p]; tige(P, [r, r * .75, r * .42], "@2", 8, trait=1); C = lisse(P, 20)
        for j, (da, dq, dz) in enumerate(ecarts): b = a + da; o = C[min(40, int((.5 + .22 * j) * 40))]; tige([o, o + V3(cos(b) * dq * .55, sin(b) * dq * .55, dz * .42), o + V3(cos(b) * dq, sin(b) * dq, dz)], [r * .5, r * .4, .2], "@2:1.05", 6, trait=1 if NIV == 0 else 0, n=2)
@espece
def nu(): pied([(0, 0, 0), (0, 0, 2.2), (.2, 0, 8), (0, 0, 15)], [2.6, 1.65, 1.35, 1.1], "@2", 12); ramure([(.3, 8.5, 9, 25), (1.7, 8, 11, 27), (3.2, 8.5, 9.6, 25.6), (4.8, 8, 11, 26.4), (.9, 2.6, 14, 32)], 1.05, ((.8, 4.8, 6), (-.8, 4.4, 6), (.5, 4, 7), (-.4, 3.4, 7.4)))
@espece
def nuHaut(): pied([(0, 0, 0), (0, 0, 2), (-.2, 0, 18), (0, 0, 40)], [1.9, 1.2, .85, .28], "@2", 10); ramure([(.4 + 1.9 * i, 6.4 - .8 * i, 9 + 5 * i, 22 + 4.6 * i) for i in range(5)], .62, ((.5, 2.8, 5), (-.6, 2.8, 5), (.2, 2, 6)))
@espece
def nuPleureur():
    pied([(0, 0, 0), (0, 0, 2), (.8, 0, 8), (0, 0, 16)], [2.6, 1.75, 1.6, 1.3], "@2", 12)
    for i in range(8): a = i * pi / 4 + .2; q = 8.6 + 1.4 * (i % 2); tige([(0, 0, 14), (cos(a) * q * .5, sin(a) * q * .5, 26 + i % 3), (cos(a) * q, sin(a) * q, 23), (cos(a) * q * 1.15, sin(a) * q * 1.15, 8 + 2 * (i % 3))], [.8, .6, .4, .24], "@2", 7, trait=1, n=4); tige([(cos(a) * q * .5, sin(a) * q * .5, 26 + i % 3), (cos(a + .35) * q * .8, sin(a + .35) * q * .8, 23), (cos(a + .35) * q * .9, sin(a + .35) * q * .9, 10)], [.42, .34, .22], "@2:1.05", 6, trait=0, n=4)

# ---------------------------------------------------------------- les arbustes : la troisième teinte est celle des fleurs, des baies ou des plumets, la deuxième celle de leur cœur
@espece
@taille(.94)
def arbuste(): L = touffes((0, 0, 3.2, 4.2, 1, .4), (3.4, 1.4, 2.4, 3, .92, 1.8), (-3.2, 1, 2.6, 3.1, .96, 2.9)); feuillage(L, 16, .72, .5, .1, saut=12); [fleur(p, n + V3(0, 0, .3), 1.0, ("@2", "@2:1.14")[i % 2], "@1", 5, i * 1.3) for i, (p, n) in enumerate(dessus(L, 12, .1, .5))]
@espece
def laurier(): L = touffes(*[(x, y, z, r, k, x, 1.25) for x, y, z, r, k in ((0, 0, 5, 4, 1), (3, 1.4, 3.6, 2.9, .9), (-2.8, 1.6, 3.8, 3, .95))]); feuillage(L, 20, .9, 1.4, .15, saut=9); [fleur(p, n + V3(0, 0, .3), .88, "@2", "@1", 5, i * 1.3) for i, (p, n) in enumerate(dessus(L, 9, .15, 1.4))]
@espece
def buis(): terre(3.4, .7, trait=1); feuillage(touffes(Touffe(0, 0, 4.2, 4.1, 1, 0, .98, .25)), 18, .72, .5)
@espece
def topiaire():
    terre(3.2, .7, trait=1); [tourne([(a * .72, z0), (a * .95, z0 + .22), (a, z0 + .75), (a * .55 + b * .45, z0 + (z1 - z0) * .55), (b, z1 - .6), (b * .9, z1 - .14), (b * .55, z1)], f"@0:{k}", K=26, n=2) for z0, z1, a, b, k in ((.6, 4.3, 3.75, 3.0, .94), (4.2, 7.5, 2.9, 2.15, 1), (7.4, 9.9, 1.95, 1.25, 1.06))]; touffes(Touffe(0, 0, 11, 1.38, 1.12, 0, 1, 0))
    [pastille((cos(a) * r, sin(a) * r, z), (cos(a), sin(a), .22), .62, .32, f"@0:{(1.2, .86, 1.14)[i % 3]}", i, .2) for i in range(16) for a, (r, z) in [(i * 2.4, ((3.45, 2.3), (2.6, 5.6), (3.3, 3.0), (1.62, 8.5))[i % 4])]]
@espece
def hortensia():
    touffes(*[(x, y, 2.4, 3.3, k, x, .8) for x, y, k in ((-2.4, 0, .92), (2.3, .5, .96), (0, -1.6, .9))])
    if NIV == 0: [lame(cos(a) * 1.8, sin(a) * 1.2, 2.6, a, 3.1, 1.5, 1.9, 1.0, f"@0:{(1.1, .95, 1.18)[i % 3]}", 5, ep=.22) for i in range(9) for a in [i * .7 + .2]]
    for i, (x, y, z, k) in enumerate(((-3.6, 1.2, 4.2, 1), (-1, 2.4, 4, 1.12), (1.9, 2.6, 4.3, 1), (4.2, .4, 4, 1.12), (.4, -.4, 5.8, 1.06), (-2.6, -1.6, 5, .94), (2.8, -1.7, 5.2, 1))):
        o = Touffe(x, y, z, 1.72, .93 * k, i, .82, .9, 1, "@2"); touffes(o)
        if NIV == 0: [fleur(p, n, .56, f"@2:{k * (1.12, 1.22)[j % 2]:.2f}", None, 4, i + j, .34, .6, .1, 0, .12, bords=4) for j, (p, n) in enumerate(dessus([o], 11, -.1, i))]
@espece
@taille(1, .925)
def lavande():                                                       # une touffe serrée de fines feuilles, ses épis dressés en gerbe
    touffes((0, 0, .2, 2.5, .8, .3, .6, .9, 0), (2.7, .4, .2, 1.8, .8, 1.2, .6, .9, 0), (-2.6, .3, .2, 1.9, .8, 2.2, .6, .9, 0)); m = (84, 20, 9)[NIV]
    for i in range(m): a = i * 2.4; q = sqrt((i + .5) / m); lame(cos(a) * q * 4.1, sin(a) * q * 2.3, .1 if q > .62 else .8, math.atan2(sin(a) * .8, cos(a)) + .5 * hsh("la", i), 1.5 + .5 * (i % 3), (2.5, 3.0, 2.1)[i % 3], 1.5, .42, f"@0:{(.9, 1.02, .8, .96)[i % 4]}", 4, ep=.14, trait=0, forme=PLATE, large=.3)
    for i in range(24):
        a = i * 2.4; q = 4.5 * sqrt((i + .5) / 24); x, y, z = cos(a) * q * 1.3, sin(a) * q * .8, 3.7 + (i % 3) * .4; b, h = V3(x * 1.14, y * 1.14, z), V3(x * 1.24, y * 1.24, z + 2.5)
        if NIV == 0: tige([(x, y, 1.2), b], .11, "@0:.86", 5, FEUIL, 0)
        epi([b, (b + h) / 2, h], .47, ("@2", "@2:1.14", "@2:.9")[i % 3], 8, 4, 1, .24)
@espece
@taille(.92)
def rosier(): L = touffes(*[(x, y, z, r, k, x, .95) for x, y, z, r, k in ((0, 0, 3.4, 3.4, .95), (2.4, 1.2, 2.6, 2.4, .9), (-2.4, .8, 2.8, 2.5, 1), (.2, -.2, 6.2, 2.4, 1.04))]); feuillage(L, 16, .66, .6, .08, saut=14); [rose(p, unit(n + V3(0, 0, .25)), 1.02, i * 1.1) for i, (p, n) in enumerate(dessus(L, 14, .08, .6))]
@espece
def fusain(): L = touffes(*[(x, y, z, r, k, x, 1.05) for x, y, z, r, k in ((0, 0, 3.6, 3.6, 1), (2.8, 1, 2.6, 2.6, .92), (-2.7, 1.1, 2.7, 2.7, .95))]); [pastille(p, n, .78, .44, ("@2", "@2:1.12")[i % 2], i * 2.1, .3) for i, (p, n) in enumerate(dessus(L, 40, -.05, .2))]      # un feuillage panaché : la feuille est claire, pas la fleur
@espece
def bambou():                                                        # des cannes serrées à nœuds, des feuilles en éventail
    for i in range(9):
        a = i * 2.4; q = 3 * sqrt((i + .5) / 9); x, y, h = cos(a) * q * 1.3, sin(a) * q, 13 + 5 * ((i * .618) % 1); Q = lisse([(x, y, 0, .34), (x * 1.2, y * 1.2, h * .6, .3), (x * 1.6, y * 1.6, h, .18)], (6, 1, 1)[NIV]); balaye(Q[:, :3], Q[:, 3], Q[:, 3], ("#C9BE62", "#A9B85A")[i % 2], (8, 5, 4)[NIV], MAT, 2, haut=0)
        if NIV == 0: [balaye([p[:3] - V3(0, 0, .13), p[:3], p[:3] + V3(0, 0, .13)], np.array((.95, 1.28, .95)) * p[3], np.array((.95, 1.28, .95)) * p[3], "#8F8A48", 8, MAT, 0) for p in Q[2:-1:2]]
        for j, t in enumerate((.5, .72, .88, 1)): lame(x * (1 + .5 * t), y * (1 + .5 * t), h * t, a + j * 2.2 + t * 3, 4.4, 1.2, 3.4, .74, f"@0:{.92 + .07 * (j + i % 2)}", 6, ep=.16, trait=1 if NIV == 0 else 0, large=.36)
@espece
@taille(.94)
def graminee():                                                      # une fontaine de brins, ses plumets
    for i in range((22, 15, 13)[NIV]): lame(0, 0, .1, i * 2.4, 4.2 + 1.6 * (i % 3), 6.4 - (i % 3), 4.4, .34, f"@0:{.88 + .08 * (i % 3)}", 8, ep=.17, trait=1, large=.3)
    for i in range(7): a = i * 2 * pi / 7 + .3; b, m, h = V3(cos(a) * 1.4, sin(a) * 1.4, 7.2), V3(cos(a) * 2.5, sin(a) * 2.5, 9.7), V3(cos(a) * 3.9, sin(a) * 3.9, 11.7); tige([(0, 0, .5), (cos(a) * .55, sin(a) * .55, 4), b], .12, "@2:.9", 5, FEUIL, 0); epi([b, m, h], .66, ("@2", "@2:1.12")[i % 2], 8, 5, 1, .1, .2)
CHARNUE = [(-1, .2), (-.6, .02), (0, -.1), (.6, .02), (1, .2), (.7, -.5), (0, -.95), (-.7, -.5)]
def glaive(z, a, pente, L, w, col, courbe=.5):
    """Une feuille grasse : large, creusée dessus, elle se redresse et finit en pointe."""
    n = (9, 3, 2)[NIV]; t = np.linspace(0, 1, n + 1); b = pente + courbe * (t - .5) * .9; C = np.vstack(((0, 0, 0), np.cumsum(np.stack((np.cos(b), b * 0, np.sin(b)), 1)[:-1], 0) * L / n)); e = np.where(t < .4, .62 + .38 * np.sin(pi / 2 * t / .4), np.maximum(.03, 1 - (np.maximum(t - .4, 0) / .6) ** 1.7))
    with dans(Rz(a), (0, 0, z)): balaye(C, w * e, .5 * w * (.25 + .75 * e), col, trait=1, ref=V3(0, 1, 0), forme=CHARNUE if NIV == 0 else [(-1, .2), (1, .2), (0, -.9)], bouts=(False, True))
@espece
def agave():                                                         # une rosette de feuilles charnues, en pointe : couchées dehors, dressées au cœur
    for k, (m, pente, L, w, z, c) in enumerate(((7, .22, 5.4, 1.12, .5, .9), (6, .62, 5.6, 1.05, .8, .98), (5, 1.02, 5.8, .92, 1.0, 1.08), (3, 1.36, 6.0, .7, 1.2, 1.18))): [glaive(z, 2 * pi * i / m + k * .55 + .2, pente, L, w, f"@0:{c}", (.7, .5, .35, .1)[k]) for i in range(m)]
@espece
def fougere(): [fronde(0, 0, .3, i * 2 * pi / 10 + .2 * (i % 2), 5.4 - .9 * (i % 2), 4.4, 4, 1.5, f"@0:{.92 + .1 * (i % 2)}", 9, 0, 6, .11, .4, 1.5) for i in range(10)]; [fronde(0, 0, .4, i * 2.1, 3, 5, 1.4, 1.1, "@0:1.14", 7, 0, 5, .1, .4, 1.5) for i in range(3)]
@espece
def genet():
    L = touffes(*[(x, y, z, r, .92, x, 1) for x, y, z, r in ((0, 0, 3.2, 3.2), (2.4, .8, 2.7, 2.5), (-2.4, .8, 2.7, 2.5))]); feuillage(L, 10, .6, .3, 0)
    for i in range(15): a = i * 2.4; q = 1 + .9 * ((i * .37) % 1); h = 6.2 + 1.5 * ((i * .618) % 1); epi([(cos(a) * 1.5 * q, sin(a) * 1.5 * q, 4.4), (cos(a) * 2.4 * q, sin(a) * 2.4 * q, h), (cos(a) * 3.1 * q, sin(a) * 3.1 * q, h + 1.5)], .62, ("@2", "@2:1.12")[i % 2], 8, 5, 1, .1)

# ---------------------------------------------------------------- les haies, par pans de 20 que l'on aligne et que l'on étire ; « haie » est le laurier
def pan(l, h, b, rel, s=0, trait=2):
    """Un pan taillé : une boîte aux coins ronds, à peine bosselée."""
    K, M = ((26, 23), (12, 4), (8, 3))[NIV]; a = np.arange(K) * 2 * pi / K + pi / K; e = .34; Y, Z = np.sign(np.cos(a)) * np.abs(np.cos(a)) ** e * l, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** e * h / 2; bouts = [(-10 + b * (1 - cos(t)), 1 - b * (1 - sin(t)) / l) for t in np.linspace(0, pi / 2, 6)] if NIV == 0 else [(-10, 1 - b * .7 / l), (-10 + b * .8, 1)]
    X = bouts + [(x, 1) for x in np.linspace(-10 + b, 10 - b, M)[1:-1]] + [(-x, q) for x, q in bouts[::-1]]; P = []
    for x, q in X: P += [(x, y * q * (1 + f / l), h / 2 + z * (1 - (1 - q) * 2 * l / h) * (1 + f / h * (z > 0))) for y, z in zip(Y, Z) for f in [rel * (sin(x * 1.15 + s) * sin(z * .95 + 1.3 * y + s) + .5 * sin(x * 2.1 + z * .8 + s * 2)) * (NIV == 0)]]
    m = len(X); T = [t for i in range(m - 1) for t in bande(K, i * K, (i + 1) * K)]; P += [(-10, 0, h / 2), (10, 0, h / 2)]; T += [(m * K, k, (k + 1) % K) for k in range(K)] + [(m * K + 1, (m - 1) * K + (k + 1) % K, (m - 1) * K + k) for k in range(K)]; pose(P, ferme(P, T), "@0", FEUIL, trait, 2 * l)
def feuilles_pan(l, h, n, L, s):
    pris = []
    for i in range(n):
        x = -9 + 18 * ((i * .618 + s) % 1); y = -l * .8 + 1.6 * l * hsh("hy", i, s); z = h * (.2 + .65 * hsh("hz", i, s)); p, d = (((x, y, h * .995), (0, 0, 1)), ((x, l * .985, z), (0, 1, 0)), ((x, -l * .985, z), (0, -1, 0)))[i % 3]
        if any(np.linalg.norm(V3(*p) - q) < 2.3 * L for q in pris): continue
        pris.append(V3(*p)); pastille(p, d, L, L * .54, f"@0:{(1.17, .87)[(i // 3) % 2]}", 6.28 * hsh("ht", i, s), .3)
@espece
def haie(): pan(3, 7.6, 1.2, .16); feuilles_pan(3, 7.6, 70, .95, .2)
@espece
def haieBuis(): pan(2.3, 5, .8, .05, 1); feuilles_pan(2.3, 5, 60, .66, .6)
@espece
def haieThuya():
    for i in range(7): x = -8.6 + 2.87 * i; fuseau([(1.7, 0), (2.45, 1.8), (2.5, 3.4), (2.2, 6), (1.2, 8.1 + .5 * (i % 2)), (.25, 9 + .5 * (i % 2))], (.92, 1, .96)[i % 3], i, 5, .1, x, 0, 2, 20); [pastille((x + cos(a) * r, sin(a) * r, z), (cos(a), sin(a), .1), .8, .28, f"@0:{(1.18, .86)[j % 2]}", 0, .22) for j, (a, r, z) in enumerate(((1.2, 2.35, 3.2), (1.9, 2.1, 5.6), (-1.4, 2.35, 3.6), (-1.9, 2.1, 5.9)))]
@espece
@taille(.975)
def haieFleurie(): L = touffes(*[(-8.6 + 2.87 * i, .5 * (i % 2), 3.3 + .7 * hsh("fz", i), 2.7 + .4 * hsh("fr", i), (.92, 1, 1.05)[i % 3], i, 1.05) for i in range(7)]); feuillage(L, 24, .6, .4, 0, saut=27); [fleur(p, n + V3(0, 0, .3), .84, ("@2", "@2:1.15")[i % 2], "@1", 5, i * 1.3, bords=5) for i, (p, n) in enumerate(dessus(L, 27, .0, .4))]

# ---------------------------------------------------------------- sur un mur, que l'on pose contre lui (le mur est en y = 0) : le lierre qui grimpe, la glycine en grappes
@espece
def lierre():
    L = [Touffe(x, .2, z, r, .88 + .07 * (i % 4), i, .92, .8, 1) for i, (x, z, r) in enumerate(((-6.6, 2.4, 3.2), (-2.4, 2.8, 3.4), (2.4, 2.4, 3.3), (6.4, 2.6, 3), (-5.4, 7, 3.5), (-.8, 7.6, 3.8), (4.4, 7, 3.6), (-3.4, 12, 3.7), (1.6, 12.6, 3.8), (5.6, 11.6, 2.8), (-5.4, 16, 2.7), (-1.2, 17, 3.6), (3, 17.6, 3), (.6, 22, 3.1), (-2.4, 21.4, 2.6), (2, 26, 2.3)))]
    for i, o in enumerate(L): o.e = V3(o.r, .95 + .3 * (i % 2), o.r * .92); o.fin = 2
    touffes(*L)
    for i, (p, n) in enumerate(dessus(L, 84, -.9, .3, lambda n: n[1] > .4)): u, v, n = repere(n); pastille(p, n, 1.15, .86, ("@0:1.13", "@0:.86", "@0:1.06")[i % 3], math.atan2(-v[2], -u[2]) + 1.2 * (hsh("li", i) - .5), .13)      # les feuilles pendent
@espece
def glycine():
    tige([(-13, 1, 0), (-13.6, 1, 6), (-12.6, 1, 12), (-13, 1, 17)], .55, "#8B7560", 9, n=5); feuillage(touffes(*[(-12.6 + 4.2 * i, .9, 18 + .6 * (i % 2), 2.6, (.94, 1.02)[i % 2], i, .62, 1, 1) for i in range(7)]), 12, .8, .4, 0)
    for i in range(11): x = -13 + 2.55 * i; epi([(x, 2.3, 17.4), (x, 2.75, 15.4), (x, 2.6, 12.4 + 1.3 * (i % 3))], .98, ("@2", "@2:1.14")[i % 2], 8, 5, 1, .13, .12)

# ---------------------------------------------------------------- au sol : la prairie, les roseaux, les massifs, le pied d'arbre planté ; et ce qui garnit les bacs,
# les potagers et l'enseigne de l'hôpital, dont ville.py fait le bois, la terre et la pierre
def fleurette(x, y, h, r, col, coeur, tour, n=(0, 0, 1), petales=5, trait=0, vert="@0", bords=4): tige([(x, y, 0), (x, y, h)], .13, vert, 4, FEUIL, 0); fleur((x, y, h), n, r, col, coeur, petales, tour, trait=trait, enfonce=0, bords=bords)
@espece
def prairie():
    for i in range(26):
        a = i * 2.4; q = 8.2 * sqrt((i + .5) / 26); x, y = cos(a) * q, sin(a) * q; fleurette(x, y, 1.7 + 1.3 * hsh("ph", i), .86, ("@2", "#FFFFFF", "@1", "@2")[i % 4], "#FFCB47" if i % 4 == 1 else "#FFF3D6", a, (.3 * cos(a * 3), .3 * sin(a * 3), 1))
        if i % 3 == 0: lame(x, y, 0, a, 1.8, 2.6, .8, .26, "@0", 5, trait=0, ep=.12, forme=PLATE)
@espece
def roseaux():
    for i in range(17):
        a = i * 2.4; q = 3.6 * sqrt((i + .5) / 17); x, y, h = cos(a) * q * 1.5, sin(a) * q * .8, 9 + 5 * ((i * .618) % 1)
        if i % 3: lame(x, y, 0, a, 2.6, h, .6, .36, f"@0:{.9 + .08 * (i % 3)}", 8, trait=1 if NIV == 0 else 0, ep=.16, large=.3)
        else: tige([(x, y, 0), (x * 1.1, y, h + 3.2)], [.15, .09], "@0", 5, FEUIL, 0); tourne([(.1, h - .5), (.42, h - .3), (.56, h + .2), (.56, h + 1.9), (.42, h + 2.4), (.1, h + 2.6)], "#8A5A3C", x * 1.1, y, 10, n=1, trait=1)
@espece
def massif():                                                        # un massif fleuri, rond et bas
    terre(9.5, .9, K=36); L = touffes(*[Touffe(cos(a) * r, sin(a) * r, 1.3 + .5 * hsh(i), 2.0, 1, i, .84, .9, 0, ("#5BB07A", "#6BBF7F", "#8ED49A")[i % 3]) for i in range(26) for a, r in [(i * 2.4, 7.4 * sqrt((i + .5) / 26))]])
    [fleur(o.c + V3(0, 0, 1.75 + .5 * hsh("m", i)), (*(o.c[:2] * .05), 1), 1.12, ("@2", "#FFFFFF", "@2:1.15")[i % 3], "#FFCB47", 5, i, bords=5) for i, o in enumerate(L)]
@espece
def massifB():                                                       # une plate-bande longue : du haut derrière, du bas devant
    touffes(*[(-8 + 5.4 * i, -2.1, 3.1, 2.7, (.9, 1, .95, 1.03)[i], i, 1) for i in range(4)]); [fleur((-9 + 2 * i, -1.4 + .8 * (i % 2), 5.2 + .7 * ((i * .618) % 1)), (0, .35, 1), 1.12, ("@2", "@1")[i % 2], "#FFE9B0", 5, i, bords=5) for i in range(10)]
    touffes(*[(-9.3 + 2.32 * i, 2.8, 1.5, 1.55, (1.12, .95)[i % 2], i, .74, .8, 0) for i in range(9)]); [fleur((-9.7 + 1.38 * i, 3.4 - .9 * (i % 2), 2.6), (0, .3, 1), .72, "@1:1.1", "#FFE9B0", 5, i, trait=0, bords=4) for i in range(15)]
@espece
def fosse(): touffes(*[(cos(a) * 2.9, sin(a) * 2.9, .6, 1.4, (1, 1.12)[i % 2], i, .8, .8, 0) for i in range(8) for a in [i * pi / 4 + .2]]); [fleur((cos(a) * 3.1, sin(a) * 3.1, 1.6), (cos(a) * .25, sin(a) * .25, 1), .74, "@2", "#FFE9B0", 5, a, trait=0, bords=4) for a in [k * pi / 4 + .5 for k in range(8)]]
@espece
def bac(): L = touffes(*[(cos(a) * 2.2, sin(a) * 2.2, 6.9, 2.6, 1, k, .85, .9, 2, ("#5BB07A", "#6BBF7F")[k % 2]) for k, a in enumerate((.4, 2.1, 3.7, 5.3))]); [fleur(p, n + V3(0, 0, .3), .92, ("#FFCB47", "#FFFFFF", "#F4796B")[i % 3], ("#F0913C", "#FFCB47", "#FFE08A")[i % 3], 5, i, bords=5) for i, (p, n) in enumerate(dessus(L, 10, .2, .4))]
@espece
def bacBuis(): feuillage(touffes(Touffe(0, 0, 9, 3.8, 1, 0, .97, .25)), 16, .7, .5)
@espece
def bacHerbes():
    for i in range((16, 12, 10)[NIV]): lame(0, 0, 5.4, i * 2.4, 4 + (i % 3), 5.4, 3.6, .33, f"@0:{.88 + .08 * (i % 3)}", 7, trait=1 if NIV == 0 else 0, ep=.16, large=.3)
    for a in (.3, 1.6, 2.9, 4.2, 5.5): tige([(0, 0, 5.4), (cos(a), sin(a), 10)], .12, "#D9C48E", 5, FEUIL, 0); epi([(cos(a), sin(a), 9.8), (cos(a) * 1.8, sin(a) * 1.8, 12.6), (cos(a) * 2.7, sin(a) * 2.7, 15.1)], .66, "#EBD9A8", 8, 5, 1, .1, .2)
@espece
def bacOlivier(): tige([(0, 0, 5), (.4, 0, 9), (0, 0, 14)], [.8, .55, .45], "#9A8B78", 9); feuillage(touffes((0, 0, 17, 4.2, 1, .4, .9)), 14, .8, .6)
@espece
def herbes(): [lame(.6 + cos(a) * q, .3 + sin(a) * q, 0, a, .8 + .3 * (i % 3), 1.7 - .3 * (i % 3), .45, .24, f"@0:{(1, 1.14, .9)[i % 3]}", 4, trait=0, ep=.12, large=.3, forme=PLATE) for i in range((15, 7, 5)[NIV]) for a, q in [(i * 2.4, .9 * sqrt(i / 15))]]      # une touffe d'herbe
@espece
def fleurs():
    for i, (x, y, c) in enumerate(((0, 0, "@2"), (2, 1.2, "#FFFFFF"), (-1.6, 1.6, "@2"), (.8, -1.8, "#FFCB47"))):
        fleurette(x, y, 1.75, .92, c, ("#FFE9B0", "#FFCB47", "#FFE9B0", "#F0913C")[i], i, (.25 * cos(i * 2), .25 * sin(i * 2), 1), (5, 6, 5, 5)[i], 1, "#5BB07A", 6)
        if NIV == 0: [lame(x, y, 0, i * 1.3 + s, .95, .9, .5, .26, "#5BB07A", 4, trait=0, ep=.1) for s in (0, 2.6)]
def salade(x, y, z, r, c, s=0):
    if NIV: return touffes(Touffe(x, y, z + .75, r, 1, s, .8, 0, 1, c))
    fleur((x, y, z + .1), (0, 0, 1), r, f"{c}:.92", None, 6, s, .16, .6, .42, 1, 0, bords=4); fleur((x, y, z + .38), (0, 0, 1), r * .76, c, None, 5, s + .5, .18, .6, .62, 1, 0, bords=4); touffes(Touffe(x, y, z + .95, r * .48, 1.0, s, .9, .8, 1, f"{c}:1.12"))
@espece
def potager(): [salade(-8 + 3.2 * k, y, 2, 1.45, c if k % 2 else "#6BBF7F", k + y) for y, c in ((-4, "#8FCF7A"), (4, "#5BB07A")) for k in range(6)]; [rondin(-6.4 + 6.4 * k, 4.9, 3.6, .62, "#E5484D", fin=2) for k in range(3)]      # deux rangs de salades et trois tomates
@espece
def potagerB():                                                      # les tomates sur leurs tuteurs, les choux, les courges
    for k in range(4): x = -7.2 + 4.8 * k; feuillage(touffes((x, -4.2, 4, 1.7, .92, k, 1, 1, 1), (x, -4.2, 7, 1.4, 1.02, k, 1, 1, 1)), 5, .5, k, 0); [rondin(x + a, y, z, .62, "#E5484D", trait=1, fin=2) for a, y, z in ((.9, -2.9, 3.6), (-.8, -3.0, 5.6), (.5, -3.0, 7.2))]
    [salade(-7.4 + 5 * k, 4.2, 1.8, 2.0, "#7FB58C", k) for k in range(2)]; [tourne([(.3, 1.7), (1.1, 1.85), (1.5, 2.5), (1.15, 3.3), (.35, 3.45), (.1, 3.35)], "#F0913C", 3.4 + 4 * k, 4.4, 28, 7, .13, f=MAT, trait=1, n=2) for k in range(2)]; [salade(1.4 + 4.2 * k, 3.4, 1.7, .95, "@0", k) for k in range(3)]
@espece
def nenuphar():
    for x, y, r in ((0, 0, 2.2), (4, 2, 1.6), (-3, 3, 1.8)): m = (30, 12, 8)[NIV]; q = [r * (1 if 0 < k else .3) for k in range(m)]; P = [(x, y, .24)] + [(x + cos(2 * pi * k / m + x) * q[k] * t, y + sin(2 * pi * k / m + x) * q[k] * t, h) for t, h in ((.8, .24), (.98, .17), (1, .02)) for k in range(m)]; pose(P, eventail(m) + bande(m, 1, 1 + m) + bande(m, 1 + m, 1 + 2 * m), "#6BBF7F", MAT, 1, .25)
    fleur((.5, 0, .3), (0, 0, 1), 1.25, "#FF9DB6", None, 8, 0, .4, .7, .3, 1, 0)
    if NIV == 0: fleur((.5, 0, .55), (0, 0, 1), .85, "#FFC2D1", "#FFCB47", 7, .4, .4, .7, .5, 0, 0)
@espece
def caillou(): touffes(Touffe(0, 0, .7, 2.5, 1, .4, .66, .35, 2, "#C6CDD4"), Touffe(2.4, 1.2, .35, 1.4, 1, 2, .7, .35, 2, "#B4BDC6"))
@espece
def enseigneH():                                                     # au pied du mur d'entrée : ses buissons bas et leurs fleurs
    L = touffes(*[(-24 + 6 * i, 4.6, .9, 2.35, 1, i, .62, .9, 2, ("#5BB07A", "#6BBF7F")[i % 2]) for i in range(9)]); [fleur(p, unit(n + V3(0, .3, .2)), .74, ("#FFCB47", "#FFFFFF", "#F4796B")[(i + j) % 3], ("#F0913C", "#FFCB47", "#FFE08A")[(i + j) % 3], 5, i + j, bords=4) for i, o in enumerate(L) for j, (p, n) in enumerate(dessus([o], 4, .55, i))]

# ---------------------------------------------------------------- la greffe
def lire(D):
    """ville.bin.gz remis en sommets (20 octets) et en indices : le contraire de maillage.paquet."""
    J = json.load(open(os.path.join(D, "ville.json"))); b = np.frombuffer(gzip.decompress(open(os.path.join(D, "ville.bin.gz"), "rb").read()), np.uint8); nv, ni = J["decor"]["verts"], J["decor"]["indices"]; S = b[:nv * 20].reshape(20, nv); V = np.zeros((nv, 20), np.uint8)
    u = b[:nv * 6].reshape(3, 2, nv).astype(np.int64); u = u[:, 0] | u[:, 1] << 8; V[:, :6] = octets(np.cumsum((u >> 1) ^ -(u & 1), 1).T, "<i2"); V[:, 6:] = S[6:].T
    q = b[nv * 20:nv * 20 + ni * 4].reshape(4, ni).astype(np.int64); u = q[0] | q[1] << 8 | q[2] << 16 | q[3] << 24; return J, V, np.cumsum((u >> 1) ^ -(u & 1)), b[nv * 20 + ni * 4:].tobytes()
def octets(a, t): a = np.ascontiguousarray(np.asarray(a).astype(t)); return a.view(np.uint8).reshape(len(a), -1)
def teinte(c):
    """« @2:.94:1.1 » : la troisième teinte de l'exemplaire, sous deux nuances ; « #8CC46E:.9 » : une couleur à elle."""
    k, *s = c.split(":"); s = float(np.prod([float(v) for v in s])) if s else 1; return [min(255, round(200 * s))] * 3 + [int(k[1:])] if k[0] == "@" else [min(255, round(int(k[i:i + 2], 16) * s)) for i in (1, 3, 5)] + [255]
def faire(nom, niv):
    """Une plante à ce niveau : ses sommets, ses triangles sans trait, ses triangles avec."""
    global NIV; NIV = niv; PIECES.clear(); ESPECES[nom](); Vs, A, B, n0 = [], [np.zeros((0, 3), int)], [np.zeros((0, 3), int)], 0
    for P, T, vu, (M, t), col, f, trait, ep in PIECES:
        P = P @ M.T + t; N = normales(P, T); T = T[vu]
        if not len(T): continue
        ordre = {}; [ordre.setdefault(i, len(ordre)) for i in T.ravel().tolist()]; de = np.array(list(ordre)); T = np.array([ordre[i] for i in T.ravel().tolist()]).reshape(-1, 3); V = np.zeros((len(de), 20), np.uint8); p = np.round(P[de] * 50).astype(int)      # les sommets dans l'ordre où l'on s'en sert : les écarts restent petits
        V[:, :6] = octets(p, "<i2"); V[:, 6:8] = f, trait; V[:, 8:11] = octets(np.round(N[de] * 127), np.int8); V[:, 11] = min(127, round(ep * 4)); V[:, 12:16] = teinte(col); V[:, 16:19] = MARQUE; q = p[T]
        (B if trait else A).append(T[~((q[:, 0] == q[:, 1]).all(1) | (q[:, 1] == q[:, 2]).all(1) | (q[:, 0] == q[:, 2]).all(1))] + n0); Vs.append(V); n0 += len(V)
    return np.concatenate(Vs), np.concatenate(A), np.concatenate(B)
def moules():
    """Les niveaux 0 et 1 de toutes les plantes : les formes, une fois chacune, et leurs poses."""
    global NIV; vus, F, poses, qui, teintes, masques, bb, compte = {}, [], [], {}, {}, [], {}, {}
    for nom in ESPECES:
        B = []; qui[nom] = []; compte[nom] = []
        for NIV in (0, 1):
            PIECES.clear(); ESPECES[nom](); L = [q for q in PIECES if q[2].any()]; L.sort(key=lambda q: q[6] > 0); qui[nom] += [len(poses), len(L), sum(q[6] == 0 for q in L)]; compte[nom] += [sum(int(q[2].sum()) for q in L if q[6] >= k) for k in (0, 1)]
            for P, T, vu, (M, t), col, f, trait, ep in L:
                k = np.abs(P).max() / 32000; cle = (np.round(P * 400).astype(int).tobytes(), T.tobytes())
                if cle not in vus: vus[cle] = len(F); F.append((np.round(P / k).astype(np.int64), T, k))
                w = 0 if vu.all() else len(masques) + 1; masques += [] if vu.all() else np.packbits(vu, bitorder="little").tolist(); c = teintes.setdefault(tuple(teinte(col)), len(teintes)); assert np.linalg.det(M) > 0, nom
                poses.append((vus[cle], c, f * 4 + trait, min(127, round(ep * 4)), w, *np.round(M.ravel() * 2000).astype(int), *np.round(t * 500).astype(int))); B.append((P @ M.T + t)[np.unique(T[vu])])
        B = np.concatenate(B); bb[nom] = [*B[:, :2].min(0), *B.max(0)]
    def zz(a, ecart=False): a = np.asarray(a, np.int64); a = np.diff(a, prepend=0) if ecart else a; return octets((a << 1) ^ (a >> 63), "<u4")[:, :3].T.tobytes()      # trois octets par nombre, rangés par colonnes
    V = np.concatenate([q[0] for q in F]); A = np.array(poses); J = {"moules": [[len(q[0]), q[1].size, float(f"{q[2]:.6g}")] for q in F], "poses": len(poses), "masques": len(masques), "teintes": [list(c) for c in teintes], "modeles": qui}
    return J, b"".join([zz(V[:, i], True) for i in range(3)] + [zz(np.concatenate([q[1].ravel() for q in F]), True)] + [zz(A[:, i], i < 5) for i in range(17)] + [bytes(masques)]), bb, compte
def greffer(D):
    J, V, I, reste = lire(D); vivants = reste[:J["vivants"]["verts"] * 20 + J["vivants"]["indices"] * 4]; M = J["decor"]["models"]; Vs, Is, X, nv, ni = [], [], {}, 0, 0; JF, pres, large, compte = moules()
    for nom in [*M, *[k for k in ESPECES if k not in M]]:
        Q, L = np.zeros((0, 20), np.uint8), [[np.zeros((0, 3), int)] * 3 for _ in range(3)]
        if nom in M:
            v0, n, *l = M[nom]; Q = V[v0:v0 + n]
            if nom not in ESPECES:      # rien ne change : les mêmes octets, à une autre place
                R = [(l[i], l[i] + l[i + 1]) for i in range(0, 12, 2) if l[i + 1]]; a, b = min(r[0] for r in R), max(r[1] for r in R); Vs.append(Q); Is.append(I[a:b]); X[nom] = [nv, n, *[(q + ni - a if l[i + 1] else ni) if i % 2 == 0 and i < 12 else q for i, q in enumerate(l)]]; nv += n; ni += b - a; continue
            garde = ~(Q[:, 16:19] == MARQUE).all(1); num = np.cumsum(garde) - 1; Q = Q[garde]
            if nom in J.get("flore", {}).get("modeles", {}): q = J["flore"]["modeles"][nom][6:] or [0] * 6; l[4:8] = [q[0], q[1] + q[3], q[4], q[5]]      # déjà greffé : le bois du niveau 1 est noté à part
            for j in range(3): f, t = [num[q[garde[q].all(1)]] for k in (0, 2) for q in [I[l[4 * j + k]:l[4 * j + k] + l[4 * j + k + 1]].reshape(-1, 3)]]; e = Q[f[:, 0], 7] > 0; L[j] = [f[~e], f[e], t]
        W, i0, idx, l = [Q], len(Q), [], []
        for j in (1, 2):      # sans trait, puis avec ; le trait reprend la fin de la liste quand sa coque a les mêmes normales. Du niveau 1, seulement ce qui vient de ville.py : le bois, la terre
            v, a, b = faire(nom, j) if j == 2 else (np.zeros((0, 20), np.uint8), *[np.zeros((0, 3), int)] * 2); a, b = a + i0, b + i0; i0 += len(v); W.append(v); s, e, t = L[j]; k = sum(map(len, idx)); idx.append(np.concatenate((a, s, e, b))); m = len(idx[-1]); q = 3 * (k + len(a) + len(s))
            if len(e) == len(t) and (e == t).all(): l = [3 * k, 3 * m, q, 3 * (len(e) + len(b))]
            else: idx.append(np.concatenate((t, b))); l = [3 * k, 3 * m, 3 * (k + m), 3 * len(idx[-1])]
            if j == 1 and m: JF["modeles"][nom] += [l[0] + ni, 3 * len(s), q + ni, 3 * len(e), l[2] + ni, 3 * len(t)]
        l = l * 3; W, T = np.concatenate(W), np.concatenate(idx).ravel(); assert len(W) < 65536 and T.max() < len(W), nom; p = np.ascontiguousarray(W[:, :6]).view("<i2") / 50; b = large[nom]      # les trois niveaux sont écrits comme le dernier : gl.js met les moules à la place des deux premiers
        X[nom] = [nv, len(W), *[q + ni if i % 2 == 0 else q for i, q in enumerate(l)], [round(float(q), 1) for q in (*np.minimum(p[:, :2].min(0), b[:2]), *np.maximum(p.max(0), b[2:]))]]; Vs.append(W); Is.append(T); nv += len(W); ni += len(T)
    V, I = np.concatenate(Vs), np.concatenate(Is).astype(np.int64); zz = lambda a: (a << 1) ^ (a >> 63); d = np.diff(np.ascontiguousarray(V[:, :6]).view("<i2").astype(np.int64), axis=0, prepend=np.zeros((1, 3), np.int64)).astype(np.int16).astype(np.int64)
    brut = b"".join((octets(zz(d), "<u2").T.tobytes(), V[:, 6:].T.tobytes(), octets(zz(np.diff(I, prepend=0)), "<u4").T.tobytes()))      # le rangement de maillage.paquet
    J["decor"].update(verts=int(nv), indices=int(ni), models=X); J["flore"] = JF; f = os.path.join(D, "ville.bin.gz"); open(f, "wb").write(gzip.compress(brut + vivants + pres, 9, mtime=0)); json.dump(J, open(os.path.join(D, "ville.json"), "w"), separators=(",", ":"), default=int)
    F = JF["moules"]; print("FLORE", len(ESPECES), "plantes ;", nv, "sommets,", ni // 3, "triangles ;", len(F), "moules,", sum(q[0] for q in F), "sommets,", JF["poses"], "poses ;", os.path.getsize(f) // 1024, "Ko, dont de près", len(gzip.compress(pres, 9)) // 1024)
    for k in ESPECES: v = X[k]; print(f"  {k:12s} {compte[k][0]:6d} {compte[k][2]:6d} {v[11] // 3:6d} tri   trait {compte[k][1]:6d} {compte[k][3]:6d} {v[13] // 3:6d}   {v[14]}")
if __name__ == "__main__": greffer(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "site", "assets", "art"))
