"""Met le site en ligne. Deux façons :

    python deploy/deploy.py live     # chaque fichier de site/ enregistré ici est en ligne dans la seconde
    python deploy/deploy.py ship     # pousse les commits et aligne le serveur dessus : à faire pour finir

« live » garde une connexion SSH ouverte. Un fichier JavaScript qui ne se lit pas n'est pas envoyé : la version en ligne reste
la précédente. « ship » refuse d'écraser, sur le serveur, une modification qui n'est pas dans le commit.
Le serveur est l'hôte SSH « latitude-prod » (~/.ssh/config) ; POULS_HOST et POULS_DIR le remplacent.
"""
import base64, hashlib, json, os, subprocess, sys, tempfile, time
from pathlib import Path

HOST, DIR = os.environ.get("POULS_HOST", "latitude-prod"), os.environ.get("POULS_DIR", "/home/gtol/pouls")
REPO = Path(__file__).resolve().parent.parent
SITE = REPO / "site"
SSH = ["ssh", "-o", "BatchMode=yes", "-o", "ConnectTimeout=15", "-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=2", HOST]

# Ce qui tourne en face : il donne l'empreinte de ses fichiers, puis écrit ceux qu'on lui envoie, d'un seul coup chacun.
REMOTE = r'''
import hashlib, json, os, sys
from pathlib import Path
root = Path(sys.argv[1]).resolve(); site = root / "site"; tmp = root / ".git" / "live.tmp"; i, o = sys.stdin.buffer, sys.stdout
def say(x): o.write(json.dumps(x) + "\n"); o.flush()
say({f.relative_to(site).as_posix(): hashlib.sha256(f.read_bytes()).hexdigest() for f in site.rglob("*") if f.is_file()})
for line in iter(i.readline, b""):
    q = json.loads(line); f = (site / q["path"]).resolve(); data = i.read(q["size"]) if q["size"] is not None else None
    if site not in f.parents: say("refuse"); continue
    if data is None: f.unlink(missing_ok=True)
    else:
        f.parent.mkdir(parents=True, exist_ok=True); tmp.write_bytes(data); os.replace(tmp, f)
    say("ok")
'''
# Aligner le serveur sur origin/main, sauf s'il a des modifications que le commit ne contient pas.
ALIGN = r'''
set -e; cd "$1"; git fetch -q origin main; bad=""
while IFS= read -r -d '' f; do
  if [ -e "$f" ]; then [ "$(git hash-object "$f")" = "$(git rev-parse -q --verify "origin/main:$f" || true)" ] || bad="$bad\n  $f"
  elif git cat-file -e "origin/main:$f" 2>/dev/null; then bad="$bad\n  $f (supprimé)"; fi
done < <(git diff -z --name-only HEAD; comm -z -12 <(git ls-files -z -o --exclude-standard | sort -z) <(git ls-tree -r -z --name-only origin/main | sort -z))
if [ -n "$bad" ] && [ "$2" != force ]; then printf "Le serveur a des modifications hors du commit :$bad\n"; exit 3; fi
old=$(git rev-parse HEAD:deploy/serve.py); git reset -q --hard origin/main; git log -1 --format="En ligne : %h %s"
[ "$old" = "$(git rev-parse HEAD:deploy/serve.py)" ] || echo "deploy/serve.py a changé : redémarrer pouls-site sur le serveur."
'''


def files():
    return {f.relative_to(SITE).as_posix(): f for f in SITE.rglob("*") if f.is_file() and not f.name.endswith(("~", ".tmp", ".swp"))}


def valid(path, data):
    """Un script qui ne se lit pas casserait la page en ligne : on le garde ici."""
    if not path.endswith(".js"):
        return True
    with tempfile.TemporaryDirectory() as d:
        t = Path(d) / "essai.mjs"; t.write_bytes(data)
        try:
            r = subprocess.run(["node", "--check", str(t)], capture_output=True, text=True, encoding="utf-8")
        except FileNotFoundError:
            return True
    if r.returncode:
        print(f"  ✗ {path} : erreur de syntaxe, pas envoyé\n" + "\n".join("    " + x for x in r.stderr.splitlines()[1:5]), flush=True)
    return not r.returncode


class Link:
    def __init__(self):
        code = base64.b64encode(REMOTE.encode()).decode()
        self.p = subprocess.Popen([*SSH, f"python3 -c 'import base64;exec(base64.b64decode(\"{code}\"))' {DIR}"], stdin=subprocess.PIPE, stdout=subprocess.PIPE)
        self.there = self.read()

    def read(self):
        line = self.p.stdout.readline()
        if not line:
            raise ConnectionError("connexion perdue")
        return json.loads(line)

    def send(self, path, data):
        self.p.stdin.write(json.dumps({"path": path, "size": None if data is None else len(data)}).encode() + b"\n" + (data or b"")); self.p.stdin.flush()
        if self.read() != "ok":
            raise RuntimeError(path + " refusé par le serveur")
        if data is None: self.there.pop(path, None)
        else: self.there[path] = hashlib.sha256(data).hexdigest()

    def close(self):
        self.p.stdin.close(); self.p.wait(10)


def sync(link, known, changed, gone):
    t0, sent = time.time(), []
    # Les pages en dernier : elles arrivent quand leurs scripts et leurs images sont déjà là.
    for path in sorted(changed, key=lambda p: (p.endswith(".html"), p)):
        try:
            data = (SITE / path).read_bytes()
        except OSError:
            known.pop(path, None); continue     # en cours d'écriture : on le reprend au tour suivant
        if link.there.get(path) != hashlib.sha256(data).hexdigest() and valid(path, data):
            link.send(path, data); sent.append(path)
    for path in gone:
        if path in link.there:
            link.send(path, None); sent.append("− " + path)
    if sent:
        print(f"{time.strftime('%H:%M:%S')}  {', '.join(sent[:6])}{f' et {len(sent) - 6} autres' if len(sent) > 6 else ''}  ({time.time() - t0:.1f} s)", flush=True)


def live():
    seen = {}
    while True:
        try:
            link = Link(); now = files(); extra = sorted(set(link.there) - set(now) - set(seen))
            print("Connecté. Ce qui est enregistré dans site/ part en ligne. Ctrl+C pour arrêter.", flush=True)
            if extra: print(f"Sur le serveur seulement (« ship » fera le ménage) : {', '.join(extra[:5])}", flush=True)
            known = {}
            while True:
                stamp = {p: (f.stat().st_mtime_ns, f.stat().st_size) for p, f in files().items()}
                changed = [p for p in stamp if known.get(p) != stamp[p]]; gone = [p for p in {**known, **seen} if p not in stamp]
                known = dict(stamp)
                if changed or gone: sync(link, known, changed, gone)
                seen = dict(known)
                if link.p.poll() is not None: raise ConnectionError("connexion perdue")
                time.sleep(.2)
        except (ConnectionError, BrokenPipeError, OSError) as e:
            print(f"{e} ; nouvel essai dans 3 s", flush=True); time.sleep(3)


def ship():
    git = lambda *a: subprocess.run(["git", "-C", str(REPO), *a], capture_output=True, text=True, encoding="utf-8")
    if git("rev-parse", "--abbrev-ref", "HEAD").stdout.strip() != "main": sys.exit("Se placer d'abord sur main.")
    dirty = git("status", "--porcelain").stdout.rstrip()
    if dirty: sys.exit("À committer d'abord :\n" + dirty)
    r = git("push", "-q", "origin", "main")
    if r.returncode: sys.exit(r.stderr)
    r = subprocess.run([*SSH, f"bash -s -- {DIR} {'force' if '--force' in sys.argv else ''}"], input=ALIGN.encode())
    sys.exit(r.returncode)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8"); sys.stderr.reconfigure(encoding="utf-8")
    cmd = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        {"live": live, "ship": ship}.get(cmd, lambda: sys.exit(__doc__))()
    except KeyboardInterrupt:
        print("Arrêté.")
