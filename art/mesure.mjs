// Les nombres de /votre-hopital/, recalculés sans navigateur ni page : les mêmes graines, les mêmes moyennes.
//   node art/mesure.mjs [visites-box-medecins-infirmiers-brancardiers …] [--gardes=60] [--graine=810001]
// La moyenne et l'erreur type sont refaites ici, sans passer par resumer() : si les deux diffèrent, le script le dit.
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { cpus } from "node:os";
import { comparer, resumer, habituel, valider, GARDES, GRAINE } from "../site/assets/jeu/mesure.js";

if (!isMainThread) parentPort.on("message", ({ seed, v }) => parentPort.postMessage(comparer(seed, v)));
else {
  const opt = (k, d) => +(process.argv.find((a) => a.startsWith(`--${k}=`))?.split("=")[1] ?? d), N = opt("gardes", GARDES), G0 = opt("graine", GRAINE), cas = process.argv.slice(2).filter((a) => /^\d/.test(a)), T = [];
  const ws = Array.from({ length: Math.max(1, cpus().length - 2) }, () => new Worker(new URL(import.meta.url)));
  for (const c of cas.length ? cas : ["30", "70", "110", "150", "220"]) {
    const [visites, box, doc, ide, br] = c.split("-").map(Number), h = habituel(visites), v = valider({ visites, box: box || h.box, doc: doc || h.doc, ide: ide || h.ide, br: br || h.br }); if (!v) { console.log(c, ": hors des bornes"); continue; }
    const R = []; let i = 0; await Promise.all(ws.map((w) => new Promise((ok, non) => { const va = () => (i < N ? w.postMessage({ seed: G0 + i++, v }) : ok()); w.removeAllListeners(); w.on("error", non); w.on("message", (r) => { R.push(r); va(); }); va(); })));
    R.sort((a, b) => a.seed - b.seed); const q = resumer(R), n = R.reduce((a, r) => a + r.sans.n, 0), moy = (k) => R.reduce((a, r) => a + r[k].attente * r[k].n, 0) / n; let ecart = Math.abs(moy("sans") - q.sans.attente) + Math.abs(moy("avec") - q.avec.attente); for (const r of R) if (r.sans.n !== r.avec.n) ecart = Infinity;
    const f = (x, d = 1) => x.toFixed(d); T.push({ hôpital: Object.values(v).join("-"), patients: f(q.patients), sans: f(q.sans.attente), avec: f(q.avec.attente), gain: f(q.gain), "± (95 %)": f(1.96 * q.se), "8 sur 10": q.etendue.map((x) => f(x)).join(" à "), "mieux / moins bien": `${q.mieux} / ${q.pire}`, "brancard h": f(q.brancard), "équipe h": f(q.equipe), "doc ide br h": ["doc", "ide", "br"].map((k) => f(q.par[k], 2)).join(" "), verdict: q.verdict + (q.deborde ? ", déborde" : ""), refait: ecart < 1e-9 ? "oui" : "NON" });
  }
  console.table(T); process.exit();
}
