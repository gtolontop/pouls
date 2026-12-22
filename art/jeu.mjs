// Pouls contre « premier arrivé, premier servi », sur les mêmes gardes.   node art/jeu.mjs [gardes = 200] [graine de départ = 1] [niveaux = tous]
// Les graines de art/reglage.mjs (50000 à 53000) sont à éviter ici : Pouls y a été réglé.
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { build, layout } from "../site/assets/jeu/hopital.js";
import { tirer } from "../site/assets/jeu/garde.js";
import { createSim } from "../site/assets/jeu/moteur.js";
import { pouls, file } from "../site/assets/jeu/pouls.js";
const NIV = ["express", "calme", "normal", "dur", "crise"], m = (a) => a.reduce((x, y) => x + y, 0) / a.length, q = (a, u) => [...a].sort((x, y) => x - y)[Math.floor(u * (a.length - 1))];
// Deux hôpitaux, un par partie : le moteur écrit dessus.
const jouer = (g, f) => { const S = createSim(g, build(g.seed, layout(g.seed, g.taille))); let ms = 0, n = 0, pire = 0; S.policy = (S) => { const t = performance.now(); f(S); const d = performance.now() - t; ms += d; n++; pire = Math.max(pire, d); }; S.advance(g.duree); return { ...S.score(), ms, dec: n, pire }; };
if (!isMainThread) { parentPort.on("message", ({ s, niv }) => { const g = tirer(s, niv); parentPort.postMessage({ niv, s, taille: g.taille, aff: g.affluence, file: jouer(g, file), pouls: jouer(g, pouls()) }); }); }
else {
  const N = +(process.argv[2] || 200), A = +(process.argv[3] || 1), L = process.argv[4] ? process.argv[4].split(",") : NIV, R = [], file_ = L.flatMap((niv) => Array.from({ length: N }, (_, i) => ({ s: A + i, niv })));
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 2) }, () => new Promise((fin) => { const w = new Worker(new URL(import.meta.url), { argv: [] }), va = () => { const x = file_.shift(); if (x) w.postMessage(x); else { w.terminate(); fin(); } }; w.on("message", (r) => { R.push(r); va(); }); w.on("error", (e) => { throw e; }); va(); })));
  const ligne = (l) => { const d = l.map((r) => r.file.wait - r.pouls.wait), a = (c, k) => m(l.map((r) => r[c][k])), g = d.filter((x) => x > .05).length, e = d.filter((x) => Math.abs(x) <= .05).length; return { gardes: l.length, patients: a("file", "n").toFixed(1), "attente file": a("file", "wait").toFixed(1), "attente Pouls": a("pouls", "wait").toFixed(1), "écart %": (100 * (a("pouls", "wait") / a("file", "wait") - 1)).toFixed(1), "gagnées %": (100 * g / l.length).toFixed(0), "égales %": (100 * e / l.length).toFixed(0), "pesée file": a("file", "ww").toFixed(1), "pesée Pouls": a("pouls", "ww").toFixed(1), "retards file": a("file", "late").toFixed(2), "retards Pouls": a("pouls", "late").toFixed(2), "aggravés file": a("file", "worse").toFixed(2), "aggravés Pouls": a("pouls", "worse").toFixed(2), "partis file": a("file", "psa").toFixed(2), "partis Pouls": a("pouls", "psa").toFixed(2) }; };
  const T = {}; for (const niv of L) { const l = R.filter((r) => r.niv === niv); T[niv] = ligne(l); for (const t of ["petit", "moyen", "grand"]) if (l.some((r) => r.taille === t)) T[`${niv}, ${t}`] = ligne(l.filter((r) => r.taille === t)); if (niv === "express") for (const f of ["calme", "soutenue", "chargee", "debordee"]) { const z = l.filter((r) => r.aff === f); if (z.length) T[`express, ${f}`] = ligne(z); } }
  console.table(T); for (const niv of L) { const l = R.filter((r) => r.niv === niv), d = l.map((r) => r.file.wait - r.pouls.wait); console.log(niv, ": minutes gagnées par patient, médiane", q(d, .5).toFixed(1), "dixièmes", q(d, .1).toFixed(1), q(d, .9).toFixed(1), "; par décision (tous les cœurs occupés)", (l.reduce((a, r) => a + r.pouls.ms, 0) / l.reduce((a, r) => a + r.pouls.dec, 0)).toFixed(2), "ms, au pire", Math.max(...l.map((r) => r.pouls.pire)).toFixed(0)); }
}
