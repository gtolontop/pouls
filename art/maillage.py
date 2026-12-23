# Ce que build.py et models.py ont en commun à l'export : les détails selon la distance, les faces confondues, le rangement des octets.
import bpy, gzip
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

# Les trois détails. DROP : ce qui est plus fin (en unités de jeu) n'y est plus ; TOL : l'écart permis à la forme de départ.
# gl.js passe de l'un à l'autre quand ces tailles valent moins d'un pixel : seul ce qui ne ferait que scintiller s'en va.
DROP, TOL = (0, .1, .22), (0, .08, .18)
RATIOS = (.05, .08, .12, .18, .27, .4, .6)

def sommets(me): V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", V); return V.reshape(-1, 3)
def triangles(me): T = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get("vertices", T); return T.reshape(-1, 3)

def epaisseur(V, T):
    """La largeur visible d'un morceau, dans l'unité de V : l'étendue moyenne de sa boîte propre, ou moins s'il est long et courbe."""
    c = V - V.mean(0); _, R = np.linalg.eigh(c.T @ c); e = np.sort(np.ptp(V @ R, 0)); a = V[T]
    return float(min(e[1], np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1).sum() / 4 / max(e[2], 1e-9)))

def niveaux(items, unite, tol3=TOL):
    """items : des (maillage évalué, tolérance × k). Rend pour chacun son épaisseur et, par détail, ses triangles : la place et la normale
    de chaque coin, le sommet de départ le plus proche, et la normale du trait. Un détail réduit reprend autant que possible les sommets de départ."""
    out, todo, cache = [], [], {}
    for me, k in items:
        V, T = sommets(me) / unite, triangles(me); L = np.empty(len(T) * 3, np.int32); me.loop_triangles.foreach_get("loops", L); L = L.reshape(-1, 3); e = epaisseur(V, T)
        N = np.empty(len(me.loops) * 3, np.float32); me.corner_normals.foreach_get("vector", N); N = N.reshape(-1, 3); r = [e, (V[T], N[L], T, N[L]), None, None, V.min(0)]; out.append(r)
        cle = (np.round((V - r[4]) * 200).astype(np.int32).tobytes(), T.tobytes(), k)
        if cle in cache: cache[cle].append(r); continue
        cache[cle] = [r]
        if len(T) > 12 and e >= DROP[1]: todo.append((r, V, T, L, N, k))
    # Blender réduit tout d'un coup : un seul calcul de la scène pour des milliers de morceaux
    col = bpy.data.collections.new("reduits"); bpy.context.scene.collection.children.link(col); objs = []
    for r, V, T, L, N, k in todo:
        me = bpy.data.meshes.new("r"); me.from_pydata(V.tolist(), [], T.tolist()); row = []
        for q in RATIOS: o = bpy.data.objects.new("r", me); d = o.modifiers.new("d", "DECIMATE"); d.ratio = q; col.objects.link(o); row.append(o)
        objs.append(row)
    bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
    face = lambda p: np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    for (r, V, T, L, N, k), row in zip(todo, objs):
        kd = KDTree(len(V)); [kd.insert(v, i) for i, v in enumerate(V.tolist())]; kd.balance(); coins = [set() for _ in V]
        for t, l in zip(T.tolist(), L.tolist()):
            for a, b in zip(t, l): coins[a].add(b)
        sol = BVHTree.FromPolygons(V.tolist(), T.tolist()); essais = []; a = V[T] - V.mean(0); creux = abs(np.einsum("ij,ij->i", a[:, 0], np.cross(a[:, 1], a[:, 2])).sum()) / 6 / (np.linalg.norm(face(a), axis=1).sum() / 2 + 1e-9)
        tol = [min(tol3[j] * k, .22 * r[0], 1.2 * creux) for j in range(3)]      # creux : la moitié de l'épaisseur ; une feuille ne se traverse pas elle-même
        for o in row:
            ev = o.evaluated_get(dg); m = ev.to_mesh(); m.calc_loop_triangles(); W, t = sommets(m), triangles(m); ev.to_mesh_clear()
            if len(t) < 8: continue
            S = np.array([kd.find(v)[1] for v in W.tolist()]); n = face(W[t]); q = face(V[S][t]); plat = (S[t][:, 0] == S[t][:, 1]) | (S[t][:, 1] == S[t][:, 2]) | (S[t][:, 0] == S[t][:, 2])
            if ((n * q).sum(1)[~plat] > .5 * np.linalg.norm(n, axis=1)[~plat] * np.linalg.norm(q, axis=1)[~plat]).all(): W, t = V, S[t][~plat]      # sinon une feuille se retournerait
            if len(t) < 4: continue
            b = BVHTree.FromPolygons(W.tolist(), t.tolist()); err = max((b.find_nearest(v)[3] or 0) for v in V.tolist())
            P = W[t]; err = max(err, *((sol.find_nearest(v)[3] or 0) for v in np.concatenate((P.mean(1), ((P + P[:, [1, 2, 0]]) / 2).reshape(-1, 3))).tolist())); n = face(P); q = np.linalg.norm(n, axis=1)
            if err > tol[2] or q.sum() < .8 * np.linalg.norm(face(V[T]), axis=1).sum(): continue
            # La normale : celle de départ au même point ; sur un plan, celle du plan. Le trait en a une seule par sommet : sa coque reste fermée.
            n /= q[:, None] + 1e-12; src = t if W is V else S[t]; E = np.empty_like(P); C = np.empty_like(P)
            for i in range(len(t)):
                m_ = P[i].mean(0); mini = .985 if all(float(np.dot(sol.find_nearest((m_ + (q - m_) * .75).tolist())[1], n[i])) > .996 for q in P[i]) else .3
                for c in range(3): l = max(coins[src[i, c]], key=lambda l: float(N[l] @ n[i])); E[i, c] = N[list(coins[src[i, c]])].mean(0); C[i, c] = N[l] if N[l] @ n[i] > mini else n[i]
            essais.append((err, (P, C, src, E)))
        for j in (1, 2): r[1 + j] = next((q for d, q in essais if d <= tol[j]), None)
    for o in list(col.objects): bpy.data.objects.remove(o)
    bpy.data.collections.remove(col); [bpy.data.meshes.remove(m) for m in list(bpy.data.meshes) if m.name.startswith("r") and not m.users]
    for l in cache.values():
        for r in l[1:]: r[2:4] = [q and (q[0] - l[0][4] + r[4], q[1], q[2], q[3]) for q in l[0][2:4]]
    vide = (np.zeros((0, 3, 3)), np.zeros((0, 3, 3)), np.zeros((0, 3), np.int32), np.zeros((0, 3, 3))); res = []
    for e, l0, l1, l2, _ in out: l1 = l1 or l0; res.append((e, [l0, vide if e < DROP[1] else l1, vide if e < DROP[2] else l2 or l1]))
    return res

def confondues(faces, seuil=.07, ecart=.1, plat=.04):
    """Les faces de même plan qui se recouvrent, de couleurs différentes : sur un téléphone, on verrait tantôt l'une, tantôt l'autre.
    faces : par morceau (sommets, triangles, couleur, groupe), en unités de jeu ; ne regarde que les groupes égaux. Rend { morceau : décalage }
    pour le plus petit de chaque paire : devant s'il est devant ou à ras, plus loin derrière s'il est déjà derrière.
    Une face debout ou penchée : à moins de seuil l'une de l'autre, un téléphone les confond (il arrondit chaque sommet à une fraction de pixel) ;
    on les met à ecart. Une face à plat a une profondeur constante (gl.js, clip) : moins de .015 est confondu, plat suffit."""
    tri, nor, dist, own, aire = [], [], [], [], []
    for i, (V, T, c, g) in enumerate(faces):
        a = V[T].astype(np.float64); n = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); s = np.linalg.norm(n, axis=1); ok = s > .004; n = n[ok] / s[ok, None]; a = a[ok]
        tri.append(a); nor.append(n); dist.append((a.mean(1) * n).sum(1)); own.append(np.full(len(a), i)); aire.append(s.sum())
    tri, nor, dist, own = map(np.concatenate, (tri, nor, dist, own)); K = np.round(nor * 40).astype(int); groups = {}
    for i, k in enumerate(zip(K[:, 0], K[:, 1], K[:, 2], np.floor(dist / .25).astype(int), [faces[o][3] for o in own])):
        groups.setdefault(k, []).append(i)
        groups.setdefault((*k[:3], k[3] + 1, k[4]), []).append(i)      # à cheval sur deux tranches
    def touche(p, q):                                                  # deux triangles du plan : un axe les sépare-t-il ?
        for r in (p, q):
            for i in range(3):
                d = r[(i + 1) % 3] - r[i]; ax = np.array((-d[1], d[0])); l = np.linalg.norm(ax)
                if l < 1e-9: continue
                a, b = p @ ax / l, q @ ax / l
                if a.max() <= b.min() + .02 or b.max() <= a.min() + .02: return False
        return True
    res, vus, sup = {}, set(), np.where(np.abs(nor[:, 2]) > .98, .015, seuil)
    for ids in groups.values():
        if len(ids) < 2: continue
        ids = np.array(ids); n = nor[ids[0]]; ax = np.argsort(np.abs(n))[:2]; B0, B1 = tri[ids][:, :, ax].min(1), tri[ids][:, :, ax].max(1)
        for a in range(len(ids)):
            m = np.nonzero((own[ids] > own[ids[a]]) & (np.abs(dist[ids] - dist[ids[a]]) < sup[ids[a]]) & (B0 < B1[a] - .02).all(1) & (B1 > B0[a] + .02).all(1))[0]
            for b in m:
                i, j = own[ids[a]], own[ids[b]]
                if (i, j) in vus or faces[i][2] == faces[j][2]: continue
                if touche(tri[ids[a]][:, ax], tri[ids[b]][:, ax]): 
                    vus.add((i, j)); w = i if aire[i] < aire[j] else j; d = (dist[ids[a]] - dist[ids[b]]) * (1 if w == i else -1); e = plat if abs(nor[ids[a]][2]) > .98 else ecart
                    v = nor[ids[a]] * ((e - d) if d > -.012 else -(e + d))
                    if w not in res or np.linalg.norm(v) > np.linalg.norm(res[w]): res[w] = v
    return res

def paquet(raw, nv, idx):
    """Rangé par colonnes, en écarts : dix fois plus léger une fois compressé. gl.js (deplie) le remet en sommets."""
    zz = lambda a: (a << 1) ^ (a >> 63); V = np.frombuffer(bytes(raw), np.uint8).reshape(nv, 20); P = V[:, :6].copy().view("<i2").astype(np.int64); d = np.diff(P, axis=0, prepend=np.zeros((1, 3), np.int64)).astype(np.int16).astype(np.int64)
    p = zz(d).astype("<u2"); i = zz(np.diff(np.array(idx, np.int64), prepend=0)).astype("<u4")
    return gzip.compress(b"".join([p.view(np.uint8).reshape(nv, 6).T.tobytes(), V[:, 6:].T.tobytes(), i.view(np.uint8).reshape(-1, 4).T.tobytes()]), 9, mtime=0)
