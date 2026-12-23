# Range la lumière des sols dans le site : la partie en plein soleil ramenée à 235, le reste en proportion.
#   python art/export_assets.py          le plan des urgences : light.webp
#   python art/export_assets.py kit      les salles du jeu, dans une seule image : kit.webp, et la place de chacune dans kit.json
import json, os, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); DST = os.path.join(HERE, "..", "site", "assets", "art")
def table(im):
    luts = []
    for ch in im.split():
        h, n, k = ch.histogram(), 0, 255
        while n < im.width * im.height * .3: n += h[k]; k -= 1          # la valeur du plein soleil : le tiers le plus clair
        luts += [min(255, round(v * 235 / (k + 1))) for v in range(256)]
    return luts
def save(im, name): assert max(im.size) <= 8192, f"{name} {im.size} : un téléphone refuse une image de plus de 8192 points de côté, et les sols deviennent noirs"; p = os.path.join(DST, name); im.save(p, "WEBP", quality=88, method=6); print(name, im.size, os.path.getsize(p) // 1024, "Ko")
if "kit" in sys.argv:
    f = os.path.join(DST, "kit.json"); K = json.load(open(f)); ims = {n: Image.open(os.path.join(HERE, "out", "kit", n + ".png")).convert("RGB") for n in K["mods"]}
    lut, W, x, y, h, pos = table(ims["site"]), 4096, 0, 0, 0, {}
    for n in sorted(ims, key=lambda n: (-ims[n].height, -ims[n].width)):
        w, hh = ims[n].size
        if x + w > W: x, y, h = 0, y + h, 0
        pos[n] = (x, y); x += w; h = max(h, hh)
    A = Image.new("RGB", (W, y + h), (235, 235, 235))
    for n, (x, y) in pos.items(): A.paste(ims[n].point(lut), (x, y)); K["mods"][n]["uv"] = [x / A.width, y / A.height, (x + ims[n].width) / A.width, (y + ims[n].height) / A.height]
    json.dump(K, open(f, "w"), separators=(",", ":")); save(A, "kit.webp")
else:
    im = Image.open(os.path.join(HERE, "out", "light.png")).convert("RGB"); save(im.point(table(im)), "light.webp")
