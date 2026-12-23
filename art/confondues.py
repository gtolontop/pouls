"""Les faces confondues de ce que Blender a exporté : deux couleurs dans le même plan, tournées vers nous, à moins de `seuil` l'une de l'autre.
Le téléphone hésite alors entre les deux, d'une image à l'autre. Rend, par modèle, l'aire où cela arrive (en unités de jeu au carré).

    python art/confondues.py [dossier] [seuil]      # site/assets/art et 0.05 par défaut
"""
import gzip, json, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__)); VUE = np.array((1, 1, 1)) / 3 ** .5

def deplie(b, nv, ni):
    s = np.frombuffer(b, np.uint8); zz = lambda d: (d >> 1) ^ -(d & 1); V = np.empty((nv, 20), np.uint8)
    p = s[:6 * nv].reshape(6, nv).T.copy().view("<u2").astype(np.int64); P = np.cumsum(zz(p), 0).astype(np.int16)
    V = s[6 * nv:20 * nv].reshape(14, nv).T; i = s[20 * nv:20 * nv + 4 * ni].reshape(4, ni).T.copy().view("<u4").ravel().astype(np.int64)
    return P, V, np.cumsum(zz(i))

def aire_commune(p, q):
    """L'aire où deux triangles du plan se recouvrent (Sutherland-Hodgman)."""
    c = lambda a, b: a[0] * b[1] - a[1] * b[0]; s = 1 if c(q[1] - q[0], q[2] - q[0]) > 0 else -1; P = list(p)
    for i in range(3):
        a, d = q[i], q[(i + 1) % 3] - q[i]; o = []
        for j in range(len(P)):
            u, v = P[j], P[(j + 1) % len(P)]; x, y = s * c(d, u - a), s * c(d, v - a)
            if x >= 0: o.append(u)
            if (x >= 0) != (y >= 0): o.append(u + (v - u) * (x / (x - y)))
        P = o
        if len(P) < 3: return 0.
    return abs(sum(c(P[j], P[(j + 1) % len(P)]) for j in range(len(P)))) / 2

def cherche(P, T, C, seuil, sols=False):
    """P : les sommets, T : les triangles, C : ce qui distingue deux matières. Rend [(aire, couleur, couleur, écart, où, normale)]."""
    a = P[T]; n = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]); s = np.linalg.norm(n, axis=1); ok = s > .01; a, n, s, C = a[ok], n[ok] / s[ok, None], s[ok], C[ok]
    ok = (n @ VUE > .02) & (sols | (n[:, 2] < .995)); a, n, C = a[ok], n[ok], C[ok]; d = (a.mean(1) * n).sum(1); K = np.round(n * 25).astype(int); g = {}
    for i, k in enumerate(map(tuple, K)): g.setdefault(k, []).append(i)
    out = {}
    for ids in g.values():
        ids = np.array(ids); ids = ids[np.argsort(d[ids])]; m = n[ids[0]]; ax = np.argsort(np.abs(m))[:2]; f = abs(m[np.argsort(np.abs(m))[2]]); Q = a[ids][:, :, ax]; b0, b1 = Q.min(1), Q.max(1); D = d[ids]
        for i in range(len(ids)):
            j1 = np.searchsorted(D, D[i] + seuil); js = np.arange(i + 1, j1)
            if not len(js): continue
            js = js[(C[ids[js]] != C[ids[i]]) & (b0[js] < b1[i] - .01).all(1) & (b1[js] > b0[i] + .01).all(1)]
            for j in js:
                A = aire_commune(Q[i], Q[j]) / f
                if A > .002:
                    k = (*sorted((int(C[ids[i]]), int(C[ids[j]]))), *K[ids[i]]); o = out.setdefault(k, [0., 9., None]); o[0] += A; e = D[j] - D[i]
                    if e < o[1]: o[1], o[2] = e, a[ids[i]].mean(0).round(1).tolist()
    return sorted(((v[0], f"#{k[0] & 0xffffff:06x}", f"#{k[1] & 0xffffff:06x}", round(float(v[1]), 3), v[2], [round(float(x) / 25, 2) for x in k[2:]]) for k, v in out.items()), reverse=True)

if __name__ == "__main__":
    D = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "..", "site", "assets", "art"); seuil = float(sys.argv[2]) if len(sys.argv) > 2 else .05
    lit = lambda f: gzip.decompress(open(os.path.join(D, f), "rb").read()); js = lambda f: json.load(open(os.path.join(D, f))); R = []
    coul = lambda V, o: V[:, o].astype(np.int64) << 16 | V[:, o + 1].astype(np.int64) << 8 | V[:, o + 2] | V[:, o + 3].astype(np.int64) << 24
    if os.path.exists(os.path.join(D, "kit.bin.gz")):
        K = js("kit.json"); P, V, I = deplie(lit("kit.bin.gz"), K["verts"], K["indices"]); P = P / (50, 50, 400); C = coul(V, 6); vus = set()
        for nom, M in K["mods"].items():
            if M["parts"][0]["l"][0][0] in vus: continue
            vus.add(M["parts"][0]["l"][0][0]); T = np.concatenate([I[p["l"][0][0]:p["l"][0][0] + p["l"][0][1]] for p in M["parts"] if p["n"] != "glass"]).reshape(-1, 3); R += [("kit", nom, *q) for q in cherche(P, T, C[T[:, 0]], seuil)]
    def lot(nom, J, P, V, I, ech, o, os_):
        for m, l in J["models"].items():
            T = I[l[2]:l[2] + l[3]].reshape(-1, 3) + l[0]; C = coul(V, o); C = C ^ (V[:, 6].astype(np.int64) << 32 if os_ else 0); R.extend((nom, m, *q) for q in cherche(P / ech, T, C[T[:, 0]], seuil, True))
    if os.path.exists(os.path.join(D, "ville.bin.gz")):
        J = js("ville.json"); b = lit("ville.bin.gz"); d, v = J["decor"], J["vivants"]; na = d["verts"] * 20 + d["indices"] * 4; lot("ville", d, *deplie(b, d["verts"], d["indices"]), 50, 6, False); lot("vivants", v, *deplie(b[na:], v["verts"], v["indices"]), 100, 10, False)
    if os.path.exists(os.path.join(D, "models.bin.gz")): J = js("models.json"); lot("modeles", J, *deplie(lit("models.bin.gz"), J["verts"], J["indices"]), 100, 10, False)
    T = {}
    for q in R: k = T.setdefault(q[0], [0, 0.]); k[0] += 1; k[1] += q[2]
    for q in sorted(R, key=lambda q: -q[2])[:int(sys.argv[3]) if len(sys.argv) > 3 else 40]: print(f"{q[0]:8s}{q[1]:12s} {q[2]:8.2f}  {q[3]} {q[4]}  écart {q[5]}  en {q[6]}  normale {q[7]}")
    print({k: (n, round(a, 1)) for k, (n, a) in T.items()})
