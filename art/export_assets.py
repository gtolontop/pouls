# Range la lumière des sols dans le site : la partie en plein soleil ramenée à 235, le reste en proportion.
#   python art/export_assets.py
import os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); DST = os.path.join(HERE, "..", "site", "assets", "art")
im = Image.open(os.path.join(HERE, "out", "light.png")).convert("RGB"); luts = []
for ch in im.split():
    h, n, k = ch.histogram(), 0, 255
    while n < im.width * im.height * .3: n += h[k]; k -= 1          # la valeur du plein soleil : le tiers le plus clair
    print("soleil", k + 1); luts += [min(255, round(v * 235 / (k + 1))) for v in range(256)]
im.point(luts).save(os.path.join(DST, "light.webp"), "WEBP", quality=88, method=6)
print("lumière", os.path.getsize(os.path.join(DST, "light.webp")) // 1024, "Ko")
