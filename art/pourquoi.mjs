// Les raisons que Pouls donne : combien, lesquelles, et sont-elles les siennes ?   node art/pourquoi.mjs [gardes par niveau = 10] [graine = 400000] [--dire=20]
//   1. Raconter ne change rien : les mêmes ordres, au même instant, avec ou sans.
//   2. Le compte est juste : la somme des termes racontés est la valeur que pouls.js a classée.
//   3. Les secrets : art/triche.mjs refait ses contrôles pendant que Pouls raconte (node art/triche.mjs 6 300000 raconte).
import { build, layout } from "../site/assets/jeu/hopital.js";
import { tirer } from "../site/assets/jeu/garde.js";
import { createSim } from "../site/assets/jeu/moteur.js";
import { pouls } from "../site/assets/jeu/pouls.js";
import { raconter, raisonDe, termes, cle } from "../site/assets/jeu/pourquoi.js";
const [N = 10, G = 400000] = process.argv.slice(2).filter((a) => !a.startsWith("--")).map(Number), D = +(process.argv.find((a) => a.startsWith("--dire="))?.split("=")[1] ?? 20), hop = (g) => build(g.seed, layout(g.seed, g.lieu || g.taille)), trace = (S) => S.cmds.map((c) => `${c.t}|${c.k}|${c.key}|${c.s}`).join("\n");
let memes = 0, gardes = 0, ordres = 0, muets = 0, faux = 0; const sortes = {}, dits = [];
for (const niv of ["express", "calme", "normal", "dur", "crise"]) for (let i = 0; i < N; i++) {
  const g = tirer(G + i, niv), A = createSim(g, hop(g)); A.policy = pouls(); A.advance(g.duree); const B = raconter(createSim(g, hop(g))), f = B.raconte; let suite = null;
  B.raconte = (d) => { let s = d.quand; if (s === "choix") { for (const x of d.l) if (Math.abs(Object.values(termes(B, x)).reduce((a, v) => a + v, 0) - Math.log(x.v)) > 1e-9) faux++; const o = d.l.find((x) => x.q !== d.b.q); s = !o ? "seule" : d.l[0].q !== d.b.q ? "suite simulée" : cle(B, d.b, o); } sortes[s] = (sortes[s] || 0) + 1; f(d); suite = [B.now, d.T || d.b.q]; dits.push([s, suite[1]]); };
  const p = pouls(); B.policy = (S) => { const n = S.cmds.length; p(S); for (const c of S.cmds.slice(n)) if (c.k === "a" && c.T.by === c.S) { ordres++; const r = raisonDe(c.T); if (!r) muets++; else c.mot = r; } }; B.advance(g.duree); gardes++; if (trace(A) === trace(B)) memes++; for (const c of B.cmds) if (c.mot) dits.push([c.S.nom.split(" ")[0], c.T.kind, c.T.p?.nom || c.T.place?.name || "", c.mot]);
}
console.log(`mêmes ordres, racontés ou non : ${memes} gardes sur ${gardes}\nordres tenus, sans raison : ${muets} sur ${ordres}\nvaleurs mal refaites : ${faux}`); const n = Object.values(sortes).reduce((a, v) => a + v, 0); console.table(Object.fromEntries(Object.entries(sortes).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, `${(100 * v / n).toFixed(1)} %`])));
const l = dits.filter((d) => d.length === 4), vus = new Set(); for (let i = 0, k = 0; i < l.length && k < D; i += 97) { const m = l[i], c = m[3].replace(/\d+|[A-ZÉ][\wéèïëü-]+/g, ""); if (vus.has(c)) continue; vus.add(c); k++; console.log(m.join(" | ")); }
process.exitCode = memes === gardes && !muets && !faux ? 0 : 1;
