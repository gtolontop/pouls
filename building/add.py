# Ajoute une capture au journal du chantier, puis régénère la page.
#   python building/add.py <fichier> "<titre>" "<légende>" [phase]
# Les images et vidéos sont copiées dans building/shots/, datées par l'heure du fichier.
import json, os, shutil, sys, datetime, html
HERE = os.path.dirname(os.path.abspath(__file__))
MAN = os.path.join(HERE, "manifest.json")

def load():
    return json.load(open(MAN, encoding="utf-8")) if os.path.exists(MAN) else []

def add(src, title, caption="", phase="", when=None):
    m = load()
    ts = datetime.datetime.fromtimestamp(when or os.path.getmtime(src))
    base = os.path.basename(src).replace("@", "_")
    name = ts.strftime("%Y-%m-%d_%H%M%S_") + base
    shutil.copy2(src, os.path.join(HERE, "shots", name))
    m = [e for e in m if e["file"] != name]
    m.append({"file": name, "date": ts.isoformat(timespec="seconds"), "title": title, "caption": caption, "phase": phase})
    m.sort(key=lambda e: e["date"])
    json.dump(m, open(MAN, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    page(m)
    return name

def page(m=None):
    m = m if m is not None else load()
    out, cur = [], None
    for e in m:
        if e["phase"] != cur:
            cur = e["phase"]; out.append(f'<h2>{html.escape(cur or "Divers")}</h2>')
        d = datetime.datetime.fromisoformat(e["date"])
        src = "shots/" + e["file"]
        media = f'<video src="{src}" controls muted loop preload="metadata"></video>' if src.endswith(".webm") else f'<a href="{src}" target="_blank"><img src="{src}" loading="lazy" alt=""></a>'
        out.append(f'<figure>{media}<figcaption><time>{d:%d/%m %H:%M}</time><b>{html.escape(e["title"])}</b><span>{html.escape(e["caption"])}</span></figcaption></figure>')
    doc = f"""<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Pouls · le chantier</title><style>
body{{margin:0;font:15px/1.45 system-ui,sans-serif;color:#0A1628;background:#F1F4F7}}
header{{padding:40px 6vw 8px}}h1{{margin:0;font-size:32px}}header p{{color:#55657A;margin:6px 0 0}}
main{{padding:0 6vw 60px}}h2{{margin:40px 0 14px;font-size:20px;border-bottom:2px solid #0A1628;padding-bottom:6px}}
section,main{{display:block}}.g{{display:grid;grid-template-columns:repeat(auto-fill,minmax(340px,1fr));gap:16px}}
figure{{margin:0 0 16px;background:#fff;border:1px solid #DCE4EB;display:inline-block;width:calc(50% - 12px);vertical-align:top;margin-right:8px}}
@media (max-width:900px){{figure{{width:100%}}}}
figure img,figure video{{display:block;width:100%;height:auto;background:repeating-conic-gradient(#E9EEF3 0 25%,#fff 0 50%) 0 0/16px 16px}}
figcaption{{padding:10px 12px;display:grid;gap:2px}}time{{color:#7F93A7;font-size:12px}}figcaption span{{color:#55657A}}
</style></head><body><header><h1>Pouls · le chantier</h1><p>Toutes les captures de test, dans l'ordre : de quoi montrer l'avancement. {len(m)} captures.</p></header>
<main>{"".join(out)}</main></body></html>"""
    open(os.path.join(HERE, "index.html"), "w", encoding="utf-8").write(doc)

if __name__ == "__main__":
    if len(sys.argv) < 3: page(); sys.exit()
    print(add(sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else "", sys.argv[4] if len(sys.argv) > 4 else ""))
