// Règle les poids de Pouls (K, dans pouls.js) : une recherche au hasard autour du meilleur, sur des gardes que art/jeu.mjs ne regarde pas.
//   node art/reglage.mjs [essais = 300]
import { build } from "../site/assets/jeu/hopital.js";
import { tirer, DUREE } from "../site/assets/jeu/garde.js";
import { createSim } from "../site/assets/jeu/moteur.js";
import { pouls, K } from "../site/assets/jeu/pouls.js";
const E = +(process.argv[2] || 300), set = []; for (let i = 0; i < 90; i++) set.push([tirer(50000 + i, ["normal", "dur", "calme"][i % 3]), build(50000 + i)]);
const val = (k, n = 90) => { let v = 0; for (const [g, H] of set.slice(0, n)) { const S = createSim(g, H); S.policy = pouls(null, k); S.advance(DUREE); const s = S.score(); v += s.wait + .35 * s.ww + 2 * s.late + s.worse + s.psa; } return v / n; };
let best = { ...K }, bv = val(best), sd = .45; console.log("départ", bv.toFixed(2));
for (let e = 0; e < E; e++) { const k = { ...best }; for (const n of Object.keys(k)) if (Math.random() < .3) k[n] = k[n] ? k[n] * Math.exp(sd * (Math.random() + Math.random() - 1) * 1.6) : .1 * Math.random(); const v = val(k); if (v < bv) { bv = v; best = k; console.log(e, bv.toFixed(2)); } if (e % 100 === 99) sd *= .8; }
console.log(JSON.stringify(Object.fromEntries(Object.entries(best).map(([a, b]) => [a, +b.toFixed(3)]))));
