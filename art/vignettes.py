# Les vignettes du site : des îlots isolés, sur fond transparent, dessinés par le vrai moteur.
#   python art/vignettes.py [--decor] [--rendu] [noms...]       sans option : tout. Sorties : site/assets/img/d-*.webp
# --decor : Blender pose les meubles et calcule la lumière des sols (art/out/vig/). --rendu : le moteur du jeu dessine, on détoure, on range.
# Chaque image est rendue sur blanc puis sur noir : la différence donne la transparence, au point près, ombres et vitres comprises.
import sys; sys.stdout.reconfigure(encoding="utf-8")
import base64, http.server, io, json, os, subprocess, sys, threading
import numpy as np
from PIL import Image
ART = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.join(ART, "..", "site"); VIG = os.path.join(ART, "out", "vig"); IMG = os.path.join(SITE, "assets", "img")
BLENDER = os.environ.get("BLENDER", r"C:\Program Files\Blender Foundation\Blender 5.0\blender.exe"); TMP = os.environ.get("VIG_TMP", VIG)

def decor(noms):
    """Une copie de build.py, à laquelle on ajoute les décors des vignettes ; elle ne touche à rien du jeu. Chaque scène a son dossier : on n'en refait qu'une à la fois."""
    os.makedirs(VIG, exist_ok=True)
    s = open(os.path.join(ART, "build.py"), encoding="utf-8").read(); plus = open(os.path.join(ART, "vignettes.decor.py"), encoding="utf-8").read()
    def change(a, b):
        nonlocal s
        assert a in s, "build.py a changé : " + a
        s = s.replace(a, b)
    change("os.path.dirname(os.path.abspath(__file__))", repr(ART)); change('os.path.join(HERE, "kit.json" if KIT', 'os.path.join(HERE, os.environ["VIG_SCENES"] if KIT'); change('os.path.join(HERE, "out", "kit", name', "os.path.join(OUT, name")
    a = s.index("# ---------------------------------------------------------------- le plan des urgences, ou les salles"); s = s[:a] + plus + "\n" + s[a:]
    a = s.index('    for f, neuf in (("empreintes"'); b = s.index('    open(os.path.join(OUT, "kit.bin.gz")', a); s = s[:a] + s[b:]
    f = os.path.join(VIG, "build_vig.py"); open(f, "w", encoding="utf-8").write(s)
    for n in noms:
        d = os.path.join(VIG, n); os.makedirs(d, exist_ok=True); sc = os.path.join(d, "scene.json"); open(sc, "wb").write(subprocess.run(["node", os.path.join(ART, "vignettes.mjs"), "json", n], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True).stdout)
        r = subprocess.run([BLENDER, "-b", "--factory-startup", "-P", f, "--", "--kit", "--out", d, "--samples", "128"], capture_output=True, text=True, encoding="utf-8", errors="replace", env={**os.environ, "VIG_SCENES": sc})
        if "KIT " not in r.stdout or "Traceback" in r.stdout + r.stderr: print(r.stdout[-800:], r.stderr[-2500:]); print("ÉCHEC", n, flush=True); continue
        [print("   ", l) for l in r.stdout.splitlines() if l.startswith("HEURT")]
        im = Image.open(os.path.join(d, n + ".png")).convert("RGB"); luts = []; K0 = json.load(open(sc))["modules"][n]      # comme export_assets.py : le plein soleil ramené à 235
        b, px = K0["light"], K0["px"]; sol = im.crop([round(v * px) for v in (-b[0], -b[1], b[2] - b[0] - 8, b[3] - b[1] - 8)])      # on règle sur le sol seul, pas sur le vide autour
        for ch in sol.split():
            h, q, k = ch.histogram(), 0, 255
            while q < sol.width * sol.height * .12: q += h[k]; k -= 1
            luts += [min(255, round(v * 235 / (k + 1))) for v in range(256)]
        im.point(luts).save(os.path.join(d, "kit.webp"), "WEBP", quality=92); K = json.load(open(os.path.join(d, "kit.json"))); K["mods"][n]["uv"] = [0, 0, 1, 1]; json.dump(K, open(os.path.join(d, "kit.json"), "w")); print("décor", n, flush=True)

class Serveur(http.server.SimpleHTTPRequestHandler):
    """Le site, art/ sous /art/, et sous /vig/ le décor de la scène en cours, à défaut les fichiers du jeu."""
    scene = ""
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript", ".mjs": "text/javascript"}
    def translate_path(self, path):
        path = path.split("?")[0].split("#")[0].lstrip("/")
        if path.startswith("art/"): return os.path.join(ART, path[4:])
        if path.startswith("vig/"): f = os.path.join(VIG, Serveur.scene, path[4:]); return f if os.path.exists(f) else os.path.join(SITE, "assets", "art", path[4:])
        return os.path.join(SITE, path[5:] if path.startswith("site/") else path)
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()
    def log_message(self, *a): pass

def rendu(noms):
    from playwright.sync_api import sync_playwright
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Serveur); threading.Thread(target=srv.serve_forever, daemon=True).start(); url = f"http://127.0.0.1:{srv.server_port}/art/vignettes.html"
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]); pg = b.new_page(viewport={"width": 700, "height": 520}); pg.on("pageerror", lambda e: print("ERREUR", str(e)[:400])); pg.on("console", lambda m: m.type == "error" and print("CONSOLE", m.text[:300]))
        for n in noms:
            Serveur.scene = n; pg.goto(url); pg.wait_for_function("window.pret", timeout=30000); S = pg.evaluate("n => choisir(n)", n)
            vue, pr = ([400, 400], 4) if S["carre"] else ([640, 480], 4); lire = lambda cam, c, l=True, o=True: pg.evaluate("a => dessiner(...a)", [vue, pr, cam, [c] * 3, l, o])
            png = lambda s: np.asarray(Image.open(io.BytesIO(base64.b64decode(s.split(",")[1]))).convert("RGB")).astype(np.float32)
            # On cadre : d'abord large pour trouver les bords, puis à la bonne taille, au milieu.
            cam = {"k": .9, "ox": vue[0] / 2, "oy": vue[1] * .45}; al = 255 - (png(lire(cam, 1, True, False)) - png(lire(cam, 0, True, False))).max(2); y, x = np.where((al > 6).any(1))[0] / pr, np.where((al > 6).any(0))[0] / pr; x0, x1, y0, y1 = x[0], x[-1], y[0], y[-1]
            m = S.get("marge") or .035; kmax = .9 * min(vue[0] * (1 - 2 * m) / (x1 - x0), vue[1] * (1 - 2 * m) / (y1 - y0)); base = 5.7 if S["carre"] else 6.05; k = S["k"] * base if S["k"] else kmax
            if k > kmax: print(f"  {n} : trop grand, {k:.2f} ramené à {kmax:.2f}"); k = kmax
            cx, cy = ((x0 + x1) / 2 - cam["ox"]) / .9, ((y0 + y1) / 2 - cam["oy"]) / .9; cam = {"k": k, "ox": vue[0] / 2 - cx * k, "oy": vue[1] / 2 - cy * k}
            for _ in range(24): lire(cam, 1, False); pg.wait_for_timeout(50)      # les rondeurs se refont en tâche de fond (relief.js)
            bl, no = png(lire(cam, 1)), png(lire(cam, 0)); al = np.clip(255 - (bl - no).max(2), 0, 255); al[al < 3] = 0; al[al > 252] = 255
            sa = np.clip(255 - (png(lire(cam, 1, True, False)) - png(lire(cam, 0, True, False))).max(2), 0, 255); sa[sa < 3] = 0; sa[sa > 252] = 255; no = no * (sa / np.maximum(al, 1))[:, :, None]; al = sa      # une ombre ne tombe pas dans le vide : hors de l'îlot, rien
            pm = np.dstack([np.where(al[:, :, None] > 0, no, 0), al])             # sur noir, la couleur est déjà multipliée par l'opacité : on réduit ainsi, sans liseré
            print(f"{n} k={k:.2f} (max {kmax:.2f})", end="")
            for w, h, f in ([(800, 800, n)] if S["carre"] else [(1280, 960, n + "-1280"), (640, 480, n + "-640")]):
                c = [np.asarray(Image.fromarray(pm[:, :, i].astype(np.float32)).resize((w, h), Image.LANCZOS)) for i in range(4)]; a = np.clip(c[3], 0, 255); rgb = np.stack([np.where(a > 0, np.clip(q / np.maximum(a, 1) * 255, 0, 255), 0) for q in c[:3]], 2)
                im = Image.fromarray(np.dstack([rgb, a]).round().astype(np.uint8)); p = os.path.join(IMG, f + ".webp"); qualite, limite = 82, 90 if w == 1280 else 50
                while im.save(p, "WEBP", quality=qualite, alpha_quality=90, method=6) or os.path.getsize(p) > limite * 1024 and qualite > 58: qualite -= 4
                print(f"  {f} {os.path.getsize(p) / 1024:.0f} ko", end="")
            print(flush=True)
        b.close()
    srv.shutdown()

def planche(noms, sortie, w=640, col=4):
    """Toutes les images, sur des fonds pastel."""
    FOND = ["#DDF1F8", "#E3F4EC", "#FFF0D6", "#FDE3DF", "#E9E3FA", "#E6EEFB"]; L = []
    for i, n in enumerate(noms):
        f = os.path.join(IMG, n + ".webp"); f = f if os.path.exists(f) else os.path.join(IMG, n + "-1280.webp")
        if not os.path.exists(f): continue
        im = Image.open(f).convert("RGBA"); im = im.resize((w - 10, (w - 10) * im.height // im.width), Image.LANCZOS); q = Image.new("RGBA", im.size, FOND[i % 6]); q.alpha_composite(im); L.append(q.convert("RGB"))
    H = max(q.height for q in L) + 10; P = Image.new("RGB", (min(col, len(L)) * w, -(-len(L) // col) * H), "#FFFFFF")
    for i, q in enumerate(L): P.paste(q, (i % col * w + 5, i // col * H + 5))
    os.makedirs(os.path.dirname(sortie), exist_ok=True); P.save(sortie); print(sortie, P.size)

if __name__ == "__main__":
    tous = list(json.loads(subprocess.run(["node", os.path.join(ART, "vignettes.mjs"), "json"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, check=True).stdout)["modules"]); a = sys.argv[1:]; noms = [n for n in tous if n in a or n[2:] in a] or tous; o = {q for q in a if q.startswith("--")} or {"--decor", "--rendu"}
    if "--decor" in o: decor(noms)
    if "--rendu" in o: rendu(noms)
    planche(noms, os.path.join(TMP, "planche.png" if noms == tous else "essai.png"), *((640, 4) if len(noms) > 4 else (900, 2)))
    if len(noms) == len(tous): planche(noms, os.path.join(TMP, "planche-300.png"), 310, 6)
