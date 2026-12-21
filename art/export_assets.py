# Range les rendus Blender dans le site : le décor en WebP, les profondeurs en PNG sans perte, les planches en WebP.
#   python art/export_assets.py
import json, os, shutil
from PIL import Image, ImageEnhance
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "out", "full")
SPRS = [os.path.join(HERE, "out", d) for d in ("s1", "s2", "s3")]      # les planches, rendues par trois Blender en parallèle
DST = os.path.join(HERE, "..", "site", "assets", "art")
os.makedirs(os.path.join(DST, "sprites"), exist_ok=True)
def vivid(im, b, c):
    """Plus clair, plus franc, sans toucher à la transparence."""
    al = im.getchannel("A"); im = ImageEnhance.Color(ImageEnhance.Brightness(im.convert("RGB")).enhance(b)).enhance(c); im.putalpha(al)
    return im
im = vivid(Image.open(os.path.join(SRC, "scene.png")).convert("RGBA"), 1.13, 1.35)
im.save(os.path.join(DST, "scene.webp"), "WEBP", quality=86, method=6)
z = Image.open(os.path.join(SRC, "depth.png")).convert("RGB"); z.save(os.path.join(DST, "depth.png"), optimize=True)
shutil.copy(os.path.join(SRC, "scene.json"), os.path.join(DST, "scene.json"))
index = {}
for SPR in SPRS:
    index.update(json.load(open(os.path.join(SPR, "index.json"))))
    for f in os.listdir(SPR):
        p = os.path.join(SPR, f)
        if f.endswith(".z.png"): Image.open(p).getchannel("R").point(lambda v: 0 if v == 0 else max(1, min(255, round(v / 3) * 3))).save(os.path.join(DST, "sprites", f), optimize=True)
        elif f.endswith(".png"): vivid(Image.open(p).convert("RGBA"), 1.14, 1.2).save(os.path.join(DST, "sprites", f[:-4] + ".webp"), "WEBP", quality=66, alpha_quality=80, method=6, exact=False)
json.dump(index, open(os.path.join(DST, "sprites", "index.json"), "w"), separators=(",", ":"))
tot = 0
for root, _, fs in os.walk(DST):
    for f in fs: tot += os.path.getsize(os.path.join(root, f))
print("assets", round(tot / 1e6, 2), "Mo")
