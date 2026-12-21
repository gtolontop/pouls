// L'essai de la simulation, sans dessin :  node art/essai.mjs [minutes de jeu = 24]
// Vérifie que personne ne reste coincé, que chacun a une raison d'être là, et mesure les trajets qui calent le moteur.
import { createSim } from "../site/assets/hero/sim.js";
const H = +(process.argv[2] || 24), S = createSim(), dt = 1 / 30, stuck = new Map(), bad = new Set();
for (let i = 0; i < H * 60 / dt; i++) {
  S.tick(dt);
  if (i % 30) continue;
  for (const a of S.folk) {
    if (!Number.isFinite(a.x + a.y + a.h)) bad.add("NaN " + (a.role || a.st));
    if (!a.doing && a.role) bad.add("sans raison " + a.role);
    const k = a.id, s = `${a.x.toFixed(0)},${a.y.toFixed(0)},${a.pose},${a.doing}`, e = stuck.get(k); if (!e || e.s !== s) stuck.set(k, { s, n: 0 }); else if (++e.n === 400) bad.add(`figé 400 s : ${a.role || "patient " + a.st} | ${a.pose} | ${a.doing} | need ${a.need} place ${a.place?.name} exam ${!!a.examined} ide ${!!a.ideDone} path ${a.path.length} push ${!!a.pushing}`);
  }
}
console.log([...bad].slice(0, 25).join("\n") || "personne n'est coincé");
const st = {}; for (const p of S.folk) if (p.pt) st[p.st] = (st[p.st] || 0) + 1;
console.log("horloge", S.hm(S.clock), "gens", S.folk.length, "scénarios", S.tasks.length, "attente", S.fmt(S.waitAvg), "en attente d'étage", S.avalQ.length); console.log(st, S.ds);
for (const [k, e] of Object.entries(S.meter)) console.log(k.padEnd(10), (e.s / e.n).toFixed(1), "min ×", e.n);
