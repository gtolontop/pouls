"""Les figurines de la page : art/figurines.html les dessine, ce fichier les range en feuilles webp et écrit leur index.

    python art/figurines.py              toutes les scènes, dans site/assets/figurines/
    python art/figurines.py nom nom      quelques-unes
    ... --planche dossier                en plus, une planche par scène sur blanc et sur gris, pour juger
"""
import base64, functools, http.server, json, math, pathlib, sys, threading
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright

RACINE = pathlib.Path(__file__).resolve().parent.parent
SORTIE = RACINE / "site/assets/figurines"
QUALITE = 58

class Muet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header("Cache-Control", "no-store"); super().end_headers()

def ranger(d, planche):
    """Une feuille : les images serrées sur leur cadre commun, les doubles retirés ; ordre dit laquelle montrer."""
    im = [np.frombuffer(base64.b64decode(b), np.uint8).reshape(d["h"], d["w"], 4) for b in d.pop("im")]
    a = np.max([i[..., 3] for i in im], axis=0) > 5
    ys, xs = np.where(a.any(1))[0], np.where(a.any(0))[0]
    if ys[0] == 0 or xs[0] == 0 or ys[-1] == d["h"] - 1 or xs[-1] == d["w"] - 1: print("   ATTENTION, coupé :", d["nom"], xs[0], ys[0], d["w"] - 1 - xs[-1], d["h"] - 1 - ys[-1])
    x0, y0, x1, y1 = xs[0] & ~1, ys[0] & ~1, (xs[-1] + 2) & ~1, (ys[-1] + 2) & ~1
    # Le sol est là où posent les semelles ; sur un bord, l'ombre s'arrête à l'arête.
    if d["bas"]: d["oy"] = d["bas"] - 2
    if d["genre"] in ("marche", "pose", "bord", "bout"): im = [i.copy() for i in im]; [i[int(d["oy"]) + 2:].__setitem__(i[int(d["oy"]) + 2:][..., 3] < 64, 0) for i in im]
    im = [i[y0:y1, x0:x1] for i in im]; w, h = x1 - x0, y1 - y0
    if d["genre"] != "ilot":      # l'ombre s'efface avant le bord de l'image, au lieu d'y être coupée net
        im = [i.copy() for i in im]; fondu = np.clip((w - 1 - np.arange(w)) / 28, 0, 1)
        for i in im: A = i[..., 3]; i[..., 3] = np.where(A < 110, A * fondu, A).astype(np.uint8)
    uniques, ordre = [], []
    for i in im:
        f = i.astype(np.int16)
        for k, u in enumerate(uniques):
            if np.abs(f - u).max() < 26 and np.abs(f - u).mean() < .12: ordre.append(k); break
        else: ordre.append(len(uniques)); uniques.append(f)
    n = len(uniques); cols = min(n, max(1, min(4000 // w, math.ceil(math.sqrt(n * h / w))))); rangs = math.ceil(n / cols)
    F = np.zeros((rangs * h, cols * w, 4), np.uint8)
    for k, u in enumerate(uniques): F[k // cols * h:(k // cols + 1) * h, k % cols * w:(k % cols + 1) * w] = u
    SORTIE.mkdir(exist_ok=True); f = SORTIE / (d["nom"] + ".webp"); Image.fromarray(F).save(f, quality=QUALITE - 6 * (d["genre"] == "ilot"), alpha_quality=100, method=6)
    q = dict(g=d["genre"], w=int(w // 2), h=int(h // 2), x=round((d["ox"] - x0) / 2, 1), y=round((d["oy"] - y0) / 2, 1), c=cols, r=rangs, n=len(ordre), s=round(d["T"], 3), o=f.stat().st_size)
    if ordre != list(range(len(ordre))): q["i"] = ordre
    if d.get("suite"): q["suite"] = d["suite"]
    if d["pas"]: q["p"] = round(d["pas"], 2)
    if planche:
        p = pathlib.Path(planche); p.mkdir(parents=True, exist_ok=True); m = min(8, len(im)); P = Image.new("RGB", (m * w, h), "white")
        for k in range(m): i = Image.fromarray(im[k * len(im) // m]); P.paste(i, (k * w, 0), i)
        from PIL import ImageDraw; ImageDraw.Draw(P).line([(0, d["oy"] - y0), (m * w, d["oy"] - y0)], fill="#ff0000"); P.save(p / (d["nom"] + ".png"))
    return q

if __name__ == "__main__":
    args = sys.argv[1:]; planche = None
    if "--planche" in args: k = args.index("--planche"); planche = args[k + 1]; del args[k:k + 2]
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Muet, directory=str(RACINE))); threading.Thread(target=srv.serve_forever, daemon=True).start()
    idx = SORTIE / "index.json"; I = json.loads(idx.read_text("utf8")) if args and idx.exists() else {}
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]); pg = b.new_page()
        pg.on("console", lambda m: print("   ", m.text) if m.type == "error" else None); pg.on("pageerror", lambda e: print("   ", e))
        pg.goto(f"http://127.0.0.1:{srv.server_port}/art/figurines.html"); pg.wait_for_function("document.title==='prêt'", timeout=60000)
        noms = pg.evaluate("noms")
        for n in args or noms:
            I[n] = ranger(pg.evaluate("n => rendre(n)", n), planche); q = I[n]; print(f"{n:16} {q['g']:7} {q['w']}x{q['h']} {q['n']:3} images {q['o'] / 1000:.0f} ko", flush=True)
            idx.write_text(json.dumps({k: I[k] for k in noms if k in I}, separators=(",", ":")), "utf8")
        for f in SORTIE.glob("*.webp"):
            if f.stem not in noms: f.unlink()
        b.close()
    print("total", round(sum(q["o"] for q in I.values()) / 1000), "ko")
