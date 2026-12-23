// Les hôpitaux tirés se ressemblent-ils, et ressemblent-ils aux vrais ?   node art/hopitaux.mjs [hôpitaux = 1000] [graine de départ = 1]
//   1. Par profil : les salles, les effectifs, les formes, le temps de tracé.
//   2. Deux gardes de suite : la part de leurs salles qui diffère (au moins un tiers en médiane, sinon le code de sortie est 1).
//   3. Face aux sources (art/hopitaux.md) : la part des hôpitaux qui ont chaque équipement, chaque profil pesé par sa part réelle.
import { build, layout, FORMES } from "../site/assets/jeu/hopital.js";
import { tirer } from "../site/assets/jeu/garde.js";
import { CLES, PROFILS, profilDe, traitsDe } from "../site/assets/jeu/profils.js";
const N = +(process.argv[2] || 1000), A = +(process.argv[3] || 1), trie = (l) => [...l].sort((a, b) => a - b), q = (l, u) => trie(l)[Math.floor(u * (l.length - 1))], moy = (l) => l.reduce((a, b) => a + b, 0) / l.length;
const hopital = (s, profil = null) => {
  const g = tirer(s, "express", null, profil), t = performance.now(), H = build(s, layout(s, g.lieu)), ms = performance.now() - t, c = {}; for (const m of H.mods) c[m.sorte] = (c[m.sorte] || 0) + 1;
  return { s, profil: g.profil, n: g.lieu.n, forme: H.plan.forme, c, salles: H.mods.length, ms, boxes: H.of("box").length + H.of("sauv").length, eq: ["doc", "ide", "br", "ash"].map((r) => g.staff.filter((p) => p.role === r).length), dirige: g.staff.filter((p) => !g.seul.includes(p.role)).length, traits: traitsDe(g.lieu, g.staff), larg: Math.round(H.X1 / 10), haut: Math.round((H.Y1 - H.Y0) / 10) };
};
// La part des salles de la plus grande des deux maisons que l'autre n'a pas.
const ecart = (a, b) => { let k = 0; for (const id in a.c) k += Math.min(a.c[id], b.c[id] || 0); return 1 - k / Math.max(a.salles, b.salles); };

const L = Array.from({ length: N }, (_, i) => hopital(A + i)), T = {}, T2 = {}, SORTES = ["urg", "dechoc", "tri", "radio", "scan", "irm", "table", "rea", "cardio", "chir", "med", "geria", "pedia", "mater", "psy", "dialyse", "onco", "consult", "kine", "poste"];
for (const k of CLES) {
  const l = L.filter((h) => h.profil === k), et = (f) => { const v = l.map(f), a = Math.min(...v), b = Math.max(...v); return a === b ? String(a) : `${a}-${b}`; }; if (!l.length) continue;
  T[PROFILS[k].nom] = Object.fromEntries([["tirés %", +(100 * l.length / N).toFixed(1)], ["salles", et((h) => h.salles)], ...SORTES.map((s) => [s, et((h) => h.n[s])])]);
  T2[PROFILS[k].nom] = { médecins: et((h) => h.eq[0]), infirmiers: et((h) => h.eq[1]), brancardiers: et((h) => h.eq[2]), agents: et((h) => h.eq[3]), "à diriger": et((h) => h.dirige), box: et((h) => h.boxes), formes: [...new Set(l.map((h) => h.forme))].join(" "), mètres: et((h) => h.larg) + " × " + et((h) => h.haut), exemple: l[0].traits };
}
console.table(T); console.table(T2);

/* ---------- Deux gardes de suite ---------- */
const suite = L.slice(1).map((h, i) => ecart(L[i], h)), vus = [], joue = []; { let i = 0; while (i < L.length) { const h = L[i++]; if (vus.includes(h.profil)) continue; vus.push(h.profil); if (vus.length > 9) vus.shift(); joue.push(h); } }
const jeu = joue.slice(1).map((h, i) => ecart(joue[i], h)), meme = []; for (const k of CLES) { const l = L.filter((h) => h.profil === k); for (let i = 1; i < l.length; i++) meme.push(ecart(l[i - 1], l[i])); }
const pc = (v) => (100 * v).toFixed(0) + " %"; for (const [nom, l] of [["deux graines de suite", suite], ["deux gardes jouées de suite (jamais l'un des neuf derniers profils)", jeu], ["deux hôpitaux du même profil", meme]]) console.log(`${nom} : salles différentes, médiane ${pc(q(l, .5))}, dixièmes ${pc(q(l, .1))} et ${pc(q(l, .9))} ; moins d'un tiers : ${pc(l.filter((v) => v < 1 / 3).length / l.length)}`);
const fo = {}; for (const h of L) fo[h.forme] = (fo[h.forme] || 0) + 1; console.log(`${Object.keys(fo).length} silhouettes sur ${Object.keys(FORMES).length} : ${JSON.stringify(fo)}`);
const ms = L.slice(5).map((h) => h.ms); console.log(`tracé : ${moy(ms).toFixed(1)} ms en moyenne, 95 % sous ${q(ms, .95).toFixed(0)} ms, au pire ${Math.max(...ms).toFixed(0)} ms ; ${Math.max(...L.map((h) => h.salles))} salles au plus ; équipe à diriger : ${Math.min(...L.map((h) => h.dirige))} à ${Math.max(...L.map((h) => h.dirige))}`);

/* ---------- Face aux sources : SAE 2023, 618 établissements avec urgences ---------- */
const total = CLES.reduce((a, k) => a + PROFILS[k].part, 0), M = 60, P = CLES.map((k) => [PROFILS[k].part / total, Array.from({ length: M }, (_, i) => hopital(700000 + i, k))]), part = (f) => 100 * P.reduce((a, [w, l]) => a + w * l.filter(f).length / M, 0), quant = (f, u) => { const l = P.flatMap(([w, l]) => l.map((h) => [f(h), w / M])).sort((a, b) => a[0] - b[0]); let s = 0; for (const [v, w] of l) if ((s += w) >= u) return v; };
const V = {}; for (const [nom, k, reel] of [["scanner", "scan", 87.7], ["IRM", "irm", 71.8], ["radio", "radio", 89.3], ["bloc opératoire", "table", 88.0], ["réanimation adulte", "rea", 44.0], ["lits d'obstétrique", "mater", 62.9], ["pédiatrie", "pedia", 44.2], ["gériatrie", "geria", 53.4], ["psychiatrie", "psy", 19.6], ["dialyse en centre", "dialyse", 29.3], ["chimiothérapie", "onco", 56.1]]) V[nom] = { "part réelle %": reel, "part dans le jeu, parts réelles %": +part((h) => h.n[k] > 0).toFixed(1), "part au tirage %": +(100 * L.filter((h) => h.n[k] > 0).length / N).toFixed(1) };
console.table(V); const Q = {}; for (const [nom, k, r] of [["salles de radio", "radio", [0, 2, 3, 4, 6]], ["scanners", "scan", [0, 1, 1, 2, 3]], ["IRM", "irm", [0, 0, 1, 2, 2]]]) Q[nom] = { "réel 10/25/50/75/90": r.join(" / "), "jeu, parts réelles": [.1, .25, .5, .75, .9].map((u) => quant((h) => h.n[k], u)).join(" / ") };
console.table(Q); process.exitCode = q(jeu, .5) >= 1 / 3 && Object.keys(fo).length >= 8 ? 0 : 1;
