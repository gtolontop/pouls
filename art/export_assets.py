# Range les rendus Blender dans le site : le décor en WebP, les profondeurs en PNG sans perte, les planches en WebP.
#   python art/export_assets.py
import json, os, shutil
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
SRC, SPR = os.path.join(HERE, "out", "full"), os.path.join(HERE, "out", "sprites")
DST = os.path.join(HERE, "..", "site", "assets", "art")
os.makedirs(os.path.join(DST, "sprites"), exist_ok=True)
Image.open(os.path.join(SRC, "scene.png")).convert("RGBA").save(os.path.join(DST, "scene.webp"), "WEBP", quality=86, method=6)
z = Image.open(os.path.join(SRC, "depth.png")).convert("RGB"); z.save(os.path.join(DST, "depth.png"), optimize=True)
shutil.copy(os.path.join(SRC, "scene.json"), os.path.join(DST, "scene.json"))
for f in os.listdir(SPR):
    p = os.path.join(SPR, f)
    if f.endswith(".z.png"): Image.open(p).getchannel("R").save(os.path.join(DST, "sprites", f), optimize=True)
    elif f.endswith(".png"): Image.open(p).convert("RGBA").save(os.path.join(DST, "sprites", f[:-4] + ".webp"), "WEBP", quality=90, method=6, exact=False)
shutil.copy(os.path.join(SPR, "index.json"), os.path.join(DST, "sprites", "index.json"))
tot = 0
for root, _, fs in os.walk(DST):
    for f in fs: tot += os.path.getsize(os.path.join(root, f))
print("assets", round(tot / 1e6, 2), "Mo")
