// Pouls triche-t-il ? Cinq vérifications, sur des gardes de tous les niveaux.   node art/triche.mjs [gardes par niveau = 40] [graine de départ = 300000]
//   1. L'avenir : on remplace tout ce qui arrive après la minute T par la suite d'une autre garde. Aucune décision d'avant T ne doit changer.
//   2. Les secrets : pendant qu'il décide, chaque donnée que l'écran ne montre pas (ou pas encore) est piégée ; la lire se voit.
//      La règle « file », à laquelle on le compare, passe le même contrôle : les deux ignorent la gravité avant le tri.
//   3. L'aléa : même garde, même Pouls, mêmes ordres et même résultat ; et ses ordres, rejoués sans lui, donnent ce même résultat.
//   « raconte » en troisième argument : Pouls donne aussi ses raisons (pourquoi.js) pendant le contrôle ; elles ne doivent rien lire de plus.
//   4. Les mêmes patients : le joueur et Pouls reçoivent les mêmes arrivées, aux mêmes instants, quoi que chacun décide.
//   5. Les événements rares (evenements.js) : avec ou sans l'accident de car, la canicule, la grippe ou la panne, mêmes décisions jusqu'à la minute où il commence ; et rien de caché n'est lu ensuite.
import { build, layout } from "../site/assets/jeu/hopital.js";
import { tirer } from "../site/assets/jeu/garde.js";
import { EVENEMENTS } from "../site/assets/jeu/evenements.js";
import { createSim, rejouer } from "../site/assets/jeu/moteur.js";
import { pouls, file } from "../site/assets/jeu/pouls.js";
import { raconter } from "../site/assets/jeu/pourquoi.js";
import { ouvriers } from "./ouvriers.mjs";
const N = +(process.argv[2] || 40), A = +(process.argv[3] || 300000), hop = (g) => build(g.seed, layout(g.seed, g.lieu || g.taille)), trace = (S, T = Infinity) => S.cmds.filter((c) => c.t <= T).map((c) => `${c.t}|${c.k}|${c.key}|${c.s}|${c.front}|${c.coupe}`).join("\n");
const jouer = (g, f, T = g.duree, on) => { const S = createSim(g, hop(g), { on }); S.policy = f; S.advance(T); return S; };
// Ce que l'écran ne dit jamais, puis ce qu'il dit à partir d'un certain moment : le motif et la gravité au tri (ou quand on le voit s'aggraver), les examens après le médecin, la suite après les résultats.
const JAMAIS = ["fe", "fr", "patience", "agg", "col", "transf", "worsen", "uTri", "avis", "cache", "social", "app", "ctx", "cause", "sais", "h"], QUAND = { motif: (p) => p.known, grav: (p) => p.known, bio: (p) => p.vu, ecg: (p) => p.vu, radio: (p) => p.vu, scan: (p) => p.vu, irm: (p) => p.vu, reo: (p) => p.known, hosp: (p) => p.su, surg: (p) => p.su, ward: (p) => p.su };
const pieges = (g0, f) => {
  const vus = {}; let decide = false, S = null; const note = (k) => { if (decide) vus[k] = (vus[k] || 0) + 1; }, cache = (o, k, ok) => { let v = o[k]; Object.defineProperty(o, k, { configurable: true, enumerable: true, get() { if (decide && !ok?.()) note(k); return v; }, set(x) { v = x; } }); };
  const g = { ...g0, evs: g0.evs.map((e) => { const o = { ...e }; if (o.i) { const i = (o.i = { ...e.i }), qui = () => S?.pts.find((p) => p.info === i); for (const k of JAMAIS) cache(i, k); for (const k in QUAND) cache(i, k, () => { const p = qui(); return p && (p.old || QUAND[k](p)); }); } for (const k of ["t", "u", "v", "m", "helico"]) cache(o, k); return o; }) };
  // La durée vraie d'un geste (dur) est cachée ; sa durée habituelle (est) est affichée.
  S = createSim(g, hop(g), { on: (k, T) => { if (k === "task") cache(T, "dur"); } }); if (process.argv[4]) raconter(S); const nu = (n) => { const h = S[n]; S[n] = (...a) => { const d = decide; decide = false; try { return h(...a); } finally { decide = d; } }; }; nu("assign"); nu("drop");
  Object.defineProperty(S, "garde", { get() { note("garde"); return g; } }); const vu_ = new WeakSet(); S.policy = (S) => { for (const p of S.pts) if (!vu_.has(p)) { vu_.add(p); cache(p, "grav", () => p.known || p.old || p.worse); } decide = true; try { f(S); } finally { decide = false; } }; S.advance(g.duree); return { vus, S };
};
let rate = 0; const dire = (nom, bon, total, plus = "") => { if (bon !== total) rate++; console.log(`${bon === total ? "oui" : "NON"}  ${nom} : ${bon} sur ${total}${plus}`); };
/** Une garde, seule : ce que chaque vérification y trouve. */
const ordinaire = ({ niv, i }) => {
  let ff = 0, a = 0, an = 0, dec = 0, s = 0, sn = 0, d = 0, d2 = 0, m = 0; const lus = {}, g = tirer(A + i, niv), autre = tirer(A + 7000 + i, niv), P = jouer(g, pouls()), ref = trace(P);
  for (const u of [.25, .5, .75]) { const T = g.duree * u, h = { ...g, evs: [...g.evs.filter((e) => e.t <= T), ...autre.evs.filter((e) => e.t > T)] }, Q = jouer(h, pouls(), T); an++; dec += Q.cmds.length; if (trace(Q, T) === trace(P, T)) a++; }
  if (!Object.keys(pieges(g, file).vus).length) ff++; const z = pieges(g, pouls()); sn++; if (!Object.keys(z.vus).length && trace(z.S) === ref) s++; for (const k in z.vus) lus[k] = (lus[k] || 0) + z.vus[k];
  if (trace(jouer(g, pouls())) === ref) d++; const R = rejouer(g, hop(g), P.cmds).score(), W = P.score(); if (Math.abs(R.wait - W.wait) < 1e-9 && R.late === W.late) d2++;
  const arr = (f) => { const l = []; const S = createSim(g, hop(g)); S.policy = f; for (let t = 0; t <= g.duree; t += 1) S.advance(t); for (const p of S.pts) if (!p.old && g.evs.some((e) => e.i === p.info)) l.push(p.nom + "|" + p.info.seed); return l.sort().join(); }; if (arr(file) === arr(pouls())) m++;
  return { ff, a, an, dec, s, sn, d, d2, m, lus };
};
const rare = ({ cle, niv, i }) => {
  const g = tirer(A + i, niv, null, null, cle), nu = tirer(A + i, niv, null, null, false); if (!g.evenement) return null; let av = 0, ord = 0, sec = 0, mm = 0; const t = g.evenement.t - 1e-6, P = jouer(g, pouls()), Q = jouer(nu, pouls(), t); ord += trace(P, t) ? trace(P, t).split("\n").length : 0; if (trace(P, t) === trace(Q, t)) av++;
  const z = pieges(g, pouls()); if (!Object.keys(z.vus).length && trace(z.S) === trace(P)) sec++; const arr = (S) => S.pts.filter((p) => !p.old && g.evs.some((e) => e.i === p.info)).map((p) => p.nom + p.info.seed).sort().join(); if (arr(P) === arr(jouer(g, file))) mm++;
  return { av, ord, sec, mm };
};
const { seul, repartir } = ouvriers(import.meta.url, (c) => (c.cle ? rare(c) : ordinaire(c)));
if (!seul) {
const G = Array.from({ length: N }, (_, i) => i), CLES = Object.keys(EVENEMENTS), suite = repartir([...["guide", "express", "calme", "normal", "dur", "crise"].flatMap((niv) => G.map((i) => ({ niv, i }))), ...CLES.flatMap((cle) => G.flatMap((i) => ["express", "dur"].map((niv) => ({ cle, niv, i }))))]);
let ff = 0, a = 0, an = 0, dec = 0, s = 0, sn = 0, d = 0, d2 = 0, m = 0; const lus = {};
for (let k = 0; k < 6 * N; k++) { const r = (await suite.next()).value; ff += r.ff; a += r.a; an += r.an; dec += r.dec; s += r.s; sn += r.sn; d += r.d; d2 += r.d2; m += r.m; for (const k in r.lus) lus[k] = (lus[k] || 0) + r.lus[k]; }
dire("changer l'avenir ne change aucune décision passée", a, an, ` (${dec} ordres comparés)`); dire("aucune donnée cachée n'est lue pendant une décision", s, sn, Object.keys(lus).length ? " ; lues : " + JSON.stringify(lus) : ""); dire("la règle « file » n'en lit pas davantage", ff, sn); dire("même garde, mêmes ordres", d, sn); dire("ses ordres rejoués donnent le même résultat", d2, sn); dire("mêmes arrivées pour la règle et pour Pouls", m, sn);
for (const cle of CLES) {
  let n = 0, av = 0, ord = 0, sec = 0, mm = 0; for (let k = 0; k < 2 * N; k++) { const r = (await suite.next()).value; if (!r) continue; n++; av += r.av; ord += r.ord; sec += r.sec; mm += r.mm; }
  dire(`${cle} : rien n'est deviné avant qu'il commence`, av, n, ` (${ord} ordres comparés)`); dire(`${cle} : aucune donnée cachée n'est lue`, sec, n); dire(`${cle} : mêmes arrivées pour la règle et pour Pouls`, mm, n);
}
// Le test sait-il voir un tricheur ? Un faux Pouls qui regarde la durée vraie et la prochaine arrivée doit être pris.
{ const g = tirer(A, "express"), t = pieges(g, (S) => { const n = S.garde.evs.find((e) => e.t > S.now); for (const T of S.open) if (T.dur > 5 && n) break; pouls()(S); }); dire("un tricheur est bien repéré", Object.keys(t.vus).length ? 1 : 0, 1, " ; il lit : " + Object.keys(t.vus).join(", ")); }
await suite.return(); process.exitCode = rate ? 1 : 0;
}
