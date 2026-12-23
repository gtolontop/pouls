// Le ciel d'une garde : clair le plus souvent, parfois la pluie, la neige seulement l'hiver. La graine décide, donc une garde rejouée retrouve son
// temps ; l'heure, elle, vient de l'horloge de la garde. Pour les essais, l'adresse force l'un et l'autre : ?temps=clair|pluie|neige, ?heure=jour|soir|nuit.
const q = new URLSearchParams(globalThis.location?.search || ""), force = { temps: q.get("temps"), heure: { jour: 13, soir: 19.8, nuit: 23 }[q.get("heure")] };
/** L'heure qu'on voit dehors ; h, celle de la garde, sauf si l'adresse en veut une autre. */
export const heureVue = (h) => force.heure ?? h;

// La lumière du dehors, heure par heure : l'aube rose, le plein jour, l'or du soir, l'heure bleue, la nuit. Assez claire pour tout lire.
const CIEL = [[0, .54, .62, .87], [4.6, .55, .63, .88], [6, .80, .76, .90], [7.5, 1, .90, .84], [9, 1, 1, 1], [17, 1, 1, 1], [18.4, 1, .92, .80], [19.4, .97, .81, .71], [20.4, .78, .71, .84], [21.6, .56, .63, .88], [24, .54, .62, .87]];
export const lumiereA = (h) => { h = heureVue(h); for (let i = 1; i < CIEL.length; i++) if (h <= CIEL[i][0]) { const a = CIEL[i - 1], b = CIEL[i], u = (h - a[0]) / (b[0] - a[0]); return [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * u); } return [1, 1, 1]; };

const SEC = /^(canicule|baignade|concert|fete|marathon|pont|match|cyclisme|tournoi|vacances)$/, NEIGE = /^(verglas|ski)$/, PLUIE = /^orage$/;
const h1 = (n) => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
/** Le temps qu'il fait : "clair", "pluie" ou "neige". saison : celle que la ville porte ce jour-là (flore.js). */
export const tempsDe = ({ seed, scenario: s, niveau }, saison) => {
  if (/^(clair|pluie|neige)$/.test(force.temps)) return force.temps; if (NEIGE.test(s)) return "neige"; if (PLUIE.test(s)) return "pluie"; if (SEC.test(s) || niveau === "guide") return "clair";
  const u = h1(seed); if (saison === "hiver") return u < .24 ? "neige" : u < .40 ? "pluie" : "clair"; return u < ({ printemps: .14, ete: .06, automne: .20 }[saison] ?? .1) ? "pluie" : "clair";
};
