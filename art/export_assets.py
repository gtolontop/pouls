# Range les rendus Blender dans le site : le décor en WebP, sa profondeur en PNG sans perte.
#   python art/export_assets.py [dossier du rendu, art/out par défaut]
import os, shutil, sys
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, "out")
DST = os.path.join(HERE, "..", "site", "assets", "art")
os.makedirs(DST, exist_ok=True)
Image.open(os.path.join(SRC, "scene.png")).convert("RGB").save(os.path.join(DST, "scene.webp"), "WEBP", quality=86, method=6)
Image.open(os.path.join(SRC, "depth.png")).convert("RGB").save(os.path.join(DST, "depth.png"), optimize=True)
shutil.copy(os.path.join(SRC, "scene.json"), os.path.join(DST, "scene.json"))
print("assets", round(sum(os.path.getsize(os.path.join(DST, f)) for f in os.listdir(DST)) / 1e6, 2), "Mo")
