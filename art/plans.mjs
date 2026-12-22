// Vérifie le tirage des plans : toutes les salles y sont, rien ne se chevauche, tout se rejoint.   node art/plans.mjs [plans = 300]
import { build, layout } from "../site/assets/jeu/hopital.js";
import { ALL } from "../site/assets/jeu/modules.js";
const N = +(process.argv[2] || 300), formes = new Set(); let ms = 0, pire = 0, bad = 0, W = 0, h = 0;
for (let s = 1; s <= N; s++) {
  const t = performance.now(), P = layout(s), H = build(s, P), d = performance.now() - t; ms += d; pire = Math.max(pire, d); formes.add(P.blocs.map((b) => [b.w, b.rows, b.y]).join("|")); W += H.X1; h += H.Y1 - H.Y0;
  const base = ALL.filter((id) => !["patio", "familles", "reserve"].includes(id)); let ko = base.some((id) => !H.byId[id]);
  for (const a of H.mods) for (const b of H.mods) if (a !== b && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + 72 && b.y < a.y + 72) ko = true;
  for (const p of H.places) { const l = H.length(H.west.amb, p.pat || p.cart); if (!(l < 2500)) ko = true; } if (ko) { bad++; console.log("plan", s, "à revoir"); }
}
console.log({ plans: N, formes: formes.size, "à revoir": bad, "ms par plan": +(ms / N).toFixed(1), pire: Math.round(pire), largeur: Math.round(W / N), hauteur: Math.round(h / N) });
