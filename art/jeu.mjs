// Pouls contre « premier arrivé, premier servi », sur les mêmes gardes.   node art/jeu.mjs [gardes = 200] [graine de départ = 1]
import { build } from "../site/assets/jeu/hopital.js";
import { tirer } from "../site/assets/jeu/garde.js";
import { createSim } from "../site/assets/jeu/moteur.js";
import { pouls, file, K } from "../site/assets/jeu/pouls.js";
const N = +(process.argv[2] || 200), A = +(process.argv[3] || 1), q = (a, u) => [...a].sort((x, y) => x - y)[Math.floor(u * (a.length - 1))], m = (a) => a.reduce((x, y) => x + y, 0) / a.length;
export const jouer = (g, H, f) => { const S = createSim(g, H); S.policy = f; S.advance(g.duree); return S; };
for (const niv of ["express", "calme", "normal", "dur", "crise"]) {
  const R = { file: [], pouls: [] }; let ms = 0, wins = 0; const open = {}, util = {};
  for (let i = 0; i < N; i++) { const g = tirer(A + i, niv), H = build(A + i); const a = jouer(g, H, file).score(), t = performance.now(), S = jouer(g, H, pouls()), b = S.score(); ms += performance.now() - t; R.file.push(a); R.pouls.push(b); if (b.wait < a.wait) wins++; for (const T of S.open) open[T.kind] = (open[T.kind] || 0) + 1; for (const s of S.staff) for (const l of s.log) (util[s.role] ||= {})[l.k] = (util[s.role][l.k] || 0) + ((l.t1 ?? g.duree) - l.t0); }
  const line = (l) => ({ "attente/patient": m(l.map((x) => x.wait)).toFixed(1), "pesée": m(l.map((x) => x.ww)).toFixed(1), patients: m(l.map((x) => x.n)).toFixed(1), sortis: m(l.map((x) => x.out)).toFixed(1), partis: m(l.map((x) => x.psa)).toFixed(2), "aggravés": m(l.map((x) => x.worse)).toFixed(2), retards: m(l.map((x) => x.late)).toFixed(2), actes: m(l.map((x) => x.acts)).toFixed(0) });
  console.log(`\n${niv} : Pouls gagne ${(100 * wins / N).toFixed(0)} % des gardes ; ${(ms / N).toFixed(1)} ms par garde`); console.table({ file: line(R.file), pouls: line(R.pouls) });
  const g = R.file.map((a, i) => a.wait - R.pouls[i].wait); console.log("gagné par patient, min : moyenne", m(g).toFixed(1), "médiane", q(g, .5).toFixed(1), "dixièmes", q(g, .1).toFixed(1), q(g, .9).toFixed(1)); if (process.argv[4]) { console.log(open); for (const [r, u] of Object.entries(util)) { const s = Object.values(u).reduce((x, y) => x + y); console.log(r, Object.entries(u).map(([k, v]) => k + " " + (100 * v / s).toFixed(0) + "%").join(" ")); } }
}
