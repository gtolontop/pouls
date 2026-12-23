// Règle les poids de Pouls (K, dans pouls.js) : une recherche au hasard autour du meilleur, sur des gardes que art/jeu.mjs ne regarde pas.
//   node art/reglage.mjs [minutes = 10]
// Le but : l'attente par patient, celle pesée par la gravité, les urgences vitales en retard, les aggravés et les partis, rapportés à la règle « premier arrivé ».
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { build, layout } from "../site/assets/jeu/hopital.js";
import { tirer } from "../site/assets/jeu/garde.js";
import { createSim } from "../site/assets/jeu/moteur.js";
import { pouls, file, K } from "../site/assets/jeu/pouls.js";
const MIX = [["express", 150, .7, 50000], ["normal", 22, .2, 51000], ["dur", 8, .1, 52000]], FIXE = ["essais", "tirages", "pen", "seuil", "dn", "vmax"];
if (!isMainThread) {
  const set = [], jouer = (g, H, f) => { const S = createSim(g, H); S.policy = f; S.advance(g.duree); return S.score(); }, somme = (f) => { const R = {}; for (const [g, H, niv] of set) { const q = jouer(g, H, f), b = (R[niv] ??= { w: 0, ww: 0, l: 0, x: 0 }); b.w += q.wait; b.ww += q.ww; b.l += q.late; b.x += q.worse + q.psa; } return R; };
  for (const [niv, n, , s0] of MIX) for (let i = 0; i < n; i++) { const g = tirer(s0 + i, niv); set.push([g, build(g.seed, layout(g.seed, g.lieu || g.taille)), niv]); }
  const B = somme(file); parentPort.on("message", (k) => { const R = somme(pouls(null, k)); let v = 0; for (const [niv, n, w] of MIX) { const r = R[niv], b = B[niv]; v += w * (r.w / b.w + .25 * r.ww / b.ww + (.02 * r.l + .006 * r.x) / n); } parentPort.postMessage(v); }); parentPort.postMessage(null);
} else {
  const fin = Date.now() + 6e4 * (process.argv[2] || 10); let best = { ...K }, bv = 1e9, sd = .5, sans = 0, premier = true;
  // Moins de tirages pendant la recherche : c'est plus vite, et le classement des réglages ne change guère.
  const essai = () => { const k = { ...best, tirages: 5 }; if (premier) { premier = false; return k; } const cles = Object.keys(K).filter((n) => !FIXE.includes(n)); let n = 0; while (!n) for (const c of cles) if (Math.random() < 3 / cles.length) { k[c] *= Math.exp(sd * (Math.random() + Math.random() - 1) * 1.7); n++; } return k; };
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, () => new Promise((ok) => { const w = new Worker(new URL(import.meta.url), { argv: [] }); let k = null; w.on("message", (v) => { if (v != null) { if (v < bv - 1e-5) { bv = v; best = k; sans = 0; console.log(v.toFixed(4)); } else if (++sans > 400) { sans = 0; sd = Math.max(.08, sd * .75); } } if (Date.now() > fin) { w.terminate(); return ok(); } w.postMessage((k = essai())); }); })));
  console.log(JSON.stringify(Object.fromEntries(Object.entries({ ...best, tirages: K.tirages }).map(([a, b]) => [a, +b.toPrecision(3)]))));
}
