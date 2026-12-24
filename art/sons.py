# Les sons du jeu : de vrais enregistrements en CC0 (domaine public), coupés, nettoyés, mis au même niveau.   python art/sons.py [dossier des originaux]
# Les originaux se téléchargent une fois (freesound.org ; les sons de Kenney viennent d'opengameart.org) ; art/sons.md dit d'où vient chacun.
import io, subprocess, sys, urllib.request, zipfile
from pathlib import Path
import numpy as np

SR = 44100; ICI = Path(__file__).resolve().parent; SORTIE = ICI.parent / "site/assets/sons"; BRUT = Path(sys.argv[1] if len(sys.argv) > 1 else ICI / "out/sons")
KIT = {"jingles": "https://opengameart.org/sites/default/files/jingleSounds_Kenney.zip"}
# nom : (source, auteur, titre, début, durée, réglages). niv : le niveau des 400 ms les plus fortes, en dB ; hp, lp : coupe-bas et coupe-haut, en Hz ;
# a, r : fondus d'entrée et de sortie, en s ; ton : la hauteur, en demi-tons ; ch : 2 pour la stéréo ; debit : en kbit/s.
SONS = {
  # Les gestes : du bois, des lamelles, des cordes pincées.
  "tap": ("692828_5309408", "hollandm", "Woodblock-soft", 0, .25, {"niv": -24, "r": .12}),
  "non": ("692828_5309408", "hollandm", "Woodblock-soft", 0, .4, {"niv": -20, "ton": -9, "r": .2, "deux": .13}),
  "go": ("373586_2475994", "sgossner", "Marimba - F#5", 0, .9, {"niv": -20, "r": .5}),
  "ok": ("691805_5309408", "hollandm", "G4 soft - kalimba", 0, 1.2, {"niv": -21, "ton": 6, "r": .7}),
  "pop": ("573153_12947664", "fleurescence", "Mouth pop", 0, .2, {"niv": -24, "r": .08}),
  "soigne": ("542009_6856600", "Rob_Marion", "GASP_Marimba_Correct_2", 0, 1.35, {"niv": -18, "r": .4}),
  "sauve": ("jingles:PIZZA10", "Kenney", "jingles_PIZZA10", 0, 1.2, {"niv": -15, "r": .1}),
  "devant": ("jingles:PIZZA15", "Kenney", "jingles_PIZZA15", 0, 1.2, {"niv": -17, "r": .1}),
  "derriere": ("jingles:PIZZA11", "Kenney", "jingles_PIZZA11", 0, 1.2, {"niv": -18, "r": .1}),
  "mal": ("jingles:PIZZA07", "Kenney", "jingles_PIZZA07", 0, 1.4, {"niv": -16, "ton": -3, "r": .1}),
  "debut": ("jingles:PIZZA02", "Kenney", "jingles_PIZZA02", 0, 1.2, {"niv": -16, "r": .1}),
  "fin": ("578406_10522382", "nomiqbomi", "Vibraphone Sting", 0, 3.6, {"niv": -18, "r": 1.6}),
  "annonce": ("588718_13288396", "collierhs_colinlib", "Elevator Ding", 0, .67, {"niv": -21, "r": .45}),
  # L'hôpital.
  "alarme": ("617170_2467044", "SonoRec", "Hospital infusion pump. Alarm", .25, 2.75, {"niv": -19, "hp": 250, "r": .3}),
  "bebe": ("690629_3554529", "blaubeerbenno", "Newborn baby cry", .35, 5.6, {"niv": -19, "hp": 180, "a": .05, "r": .9}),
  "telephone": ("868411_13329025", "DavidKronberg", "Panasonic Phone Ringing", 2, 1.75, {"niv": -24, "hp": 250, "lp": 6500, "r": .15}),
  "porte": ("377891_6988448", "almalaut", "Puertas automaticas", 1, 2.6, {"niv": -24, "hp": 140, "a": .08, "r": .8}),
  "touxF": ("87412_485650", "bowlingballout", "woman cough", .15, 1.7, {"niv": -22, "hp": 120, "r": .2}),
  "touxH": ("401334_6652552", "ckvoiceover", "Man Coughing", 0, 1.35, {"niv": -22, "hp": 100, "r": .2}),
  "touxH2": ("536778_1415754", "egomassive", "CoughM", 0, 1.6, {"niv": -22, "hp": 100, "r": .15}),
  "touxE": ("470120_9981560", "The_coolguy78", "Child coffing", .65, 1.5, {"niv": -22, "hp": 150, "r": .15}),
  "roues": ("481111_2524442", "craigsmith", "R18-28 Hospital Gurney", 12, 9, {"niv": -24, "hp": 90, "a": .02, "r": .02}),
  # Dehors.
  "pompiers": ("139324_630368", "Mxsmanic", "Parisian fire truck siren", .38, 4.5, {"niv": -19, "hp": 250, "a": .15, "r": 1}),
  "smur": ("541595_9159316", "Breviceps", "German Ambulance #2", 1.4, 9, {"niv": -19, "hp": 250, "a": .6, "r": 3}),
  "ambulance": ("773364_5287430", "Sadiquecat", "Thuir Utilitaire SAMU", 5.5, 8, {"niv": -22, "hp": 90, "a": 1.6, "r": 2.6}),
  "helico": ("188822_2737063", "peridactyloptrix", "Helicopter landing (London's Air Ambulance)", 50, 14, {"niv": -20, "hp": 60, "a": .02, "r": .02}),
  # Les fonds, en boucle : son.js enchaîne la fin sur le début.
  "calme": ("614805_6803900", "rthijs", "hospital_hallway_waiting_room", 40, 45, {"niv": -26, "hp": 120, "lp": 7000, "ch": 2, "debit": 80, "egal": 1}),
  "foule": ("256629_257367", "tompallant", "Hospital_Ambience_waiting rom_crowd_002", 20, 40, {"niv": -24, "hp": 140, "lp": 6000, "debit": 64, "egal": 1}),
  "soins": ("739651_401348", "phonoflora", "Hospital A&E", 7.2, 17, {"niv": -26, "hp": 200, "lp": 7000, "debit": 64, "egal": 1}),
  "jour": ("330285_2104797", "deleted_user_2104797", "EXT Park urban with birds morning", 60, 45, {"niv": -26, "hp": 160, "ch": 2, "debit": 80, "egal": 1}),
  "nuit": ("522298_9084007", "Defelozedd94", "Crickets At Night", 10, 35, {"niv": -30, "hp": 200, "ch": 2, "debit": 80, "egal": 1}),
  "pluie": ("557376_6652872", "khenshom", "Rain sounds from a first floor window in city building", 20, 35, {"niv": -26, "hp": 150, "ch": 2, "debit": 80, "egal": 1}),
}

def original(src):
    BRUT.mkdir(parents=True, exist_ok=True); aller = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"}), timeout=90).read()
    if ":" in src:
        kit, nom = src.split(":"); f = BRUT / f"{kit}.zip"; f.exists() or f.write_bytes(aller(KIT[kit])); z = zipfile.ZipFile(io.BytesIO(f.read_bytes())); return z.read(next(n for n in z.namelist() if n.endswith(nom + ".ogg")))
    i, u = src.split("_"); f = BRUT / f"{i}.mp3"; f.exists() or f.write_bytes(aller(f"https://cdn.freesound.org/previews/{int(i) // 1000}/{i}_{u}-hq.mp3")); return f.read_bytes()
def ffmpeg(entree, *a): return subprocess.run(["ffmpeg", "-v", "error", *a], input=entree, capture_output=True, check=True).stdout
def db(v): return 20 * np.log10(v + 1e-9)
def fort(x): n = min(len(x), int(.4 * SR)); c = np.concatenate([[0], np.cumsum((x.astype(np.float64) ** 2).mean(1))]); return db(np.sqrt((c[n:] - c[:-n]).max() / n))

def fabrique(nom, src, t0, d, o):
    ch = o.get("ch", 1); f = [f"atrim={t0}:{t0 + d + .5}", "asetpts=PTS-STARTPTS"]
    if o.get("ton"): f.append(f"asetrate={round(SR * 2 ** (o['ton'] / 12))},aresample={SR}")
    if o.get("hp"): f += [f"highpass=f={o['hp']}"] * 2
    if o.get("lp"): f.append(f"lowpass=f={o['lp']}")
    if o.get("egal"): f.append("dynaudnorm=f=500:g=15:m=4:p=0.5")      # un fond ne doit pas sursauter
    x = np.frombuffer(ffmpeg(original(src), "-i", "-", "-ar", str(SR), "-ac", str(ch), "-af", f"aresample={SR}," + ",".join(f), "-f", "f32le", "-"), np.float32).reshape(-1, ch).copy()
    if not o.get("egal"): s = np.abs(x).max(1); k = np.argmax(s > .02 * s.max()); x = x[max(0, k - 60):]      # pas de blanc avant l'attaque : le son part avec le geste
    x = x[:int(d * SR)]
    if o.get("deux"): n = int(o["deux"] * SR); y = np.zeros((len(x) + n, ch), np.float32); y[:len(x)] += x; y[n:] += .8 * x; x = y
    a, r = int(o.get("a", .002) * SR), int(o.get("r", .02) * SR); x[:a] *= np.linspace(0, 1, a)[:, None]; x[-r:] *= (np.cos(np.linspace(0, np.pi, r))[:, None] + 1) / 2
    x *= 10 ** ((o["niv"] - fort(x)) / 20); pic = np.abs(x).max()
    if pic > .8: x = np.tanh(x / .8) * .8 if pic < 1.6 else x * .8 / pic
    f = SORTIE / f"{nom}.mp3"; f.write_bytes(ffmpeg(x.astype(np.float32).tobytes(), "-f", "f32le", "-ar", str(SR), "-ac", str(ch), "-i", "-", "-b:a", f"{o.get('debit', 80)}k", "-map_metadata", "-1", "-f", "mp3", "-")); print(f"{nom:10} {len(x) / SR:5.2f} s  fort {fort(x):6.1f} dB  crête {db(np.abs(x).max()):6.1f} dB  {f.stat().st_size / 1024:6.0f} ko")

if __name__ == "__main__":
    SORTIE.mkdir(parents=True, exist_ok=True)
    for nom, (src, _, _, t0, d, o) in SONS.items(): fabrique(nom, src, t0, d, o)
    l = ["# D'où viennent les sons", "", "Tous sont en [CC0](https://creativecommons.org/publicdomain/zero/1.0/deed.fr) : usage commercial permis, sans condition. Merci quand même à leurs auteurs. Tableau écrit par `art/sons.py`.", "", "| Son | Titre | Auteur | Source |", "|:-|:-|:-|:-|"]
    for nom, (src, qui, titre, *_) in SONS.items(): l.append(f"| `{nom}` | {titre} | {qui} | " + (f"<https://freesound.org/s/{src.split('_')[0]}/> |" if ":" not in src else "<https://opengameart.org/content/85-short-music-jingles> |"))
    (ICI / "sons.md").write_text("\n".join(l) + "\n", encoding="utf8", newline="\n")
