// site/assets/jeu/contexte.js : ce que chacun apporte avec lui. Tout vient de la graine du patient (i.seed) : aucun tirage de plus
// dans garde.js, et le joueur comme Pouls ont le même patient. Pouls n'en lit rien : il ne connaît que le niveau de tri. Toutes les probabilités sont des hypothèses [H], à relire par un médecin.
const h = (s, n) => { const v = Math.sin(s * 12.9898 + n * 78.233) * 43758.5453; return v - Math.floor(v); };
// Les tranches d'âge : moins de 15 ans, 15 à 44, 45 à 64, 65 à 74, 75 à 84, 85 et plus.
const tranche = (a) => (a < 15 ? 0 : a < 45 ? 1 : a < 65 ? 2 : a < 75 ? 3 : a < 85 ? 4 : 5);
// [probabilité par tranche, ce que l'on lit, quand on l'apprend]
export const ANTECEDENTS = {
  anticoag: [[0, .005, .03, .08, .17, .24], "Sous anticoagulant", "tri"], aspirine: [[0, .01, .08, .16, .22, .22], "Aspirine au long cours", "tri"],
  diabete: [[.004, .02, .09, .17, .2, .19], "Diabète", "tri"], respi: [[.09, .07, .07, .1, .12, .11], "Asthme ou bronchite chronique", "tri"],
  coeur: [[.005, .01, .06, .14, .22, .32], "Antécédent cardiaque", "tri"], immuno: [[.003, .01, .03, .05, .05, .03], "Défenses affaiblies par un traitement", "tri"],
  betabloquant: [[0, .01, .08, .17, .24, .28], "Traitement qui ralentit le cœur", "exam"], rein: [[.002, .005, .02, .06, .12, .22], "Reins fragiles", "exam"],
  allergie: [[.03, .06, .07, .08, .08, .08], "Allergie à un médicament", "exam"], grossesse: [[0, .04, 0, 0, 0, 0], "Grossesse en cours", "tri"],
};
export const BARRIERES = {
  langue: [[.03, .05, .05, .04, .03, .02], "Interprète par téléphone", "accueil"], surdite: [[.003, .005, .02, .05, .12, .25], "Entend mal", "accueil"], cognitif: [[0, 0, .005, .02, .1, .28], "Troubles de la mémoire", "exam"],
};
const SEUL = [0, .14, .17, .25, .38, .5];
export const VENUE = { smur: "Amené{e} par le SMUR", vsav: "Amené{e} par les pompiers", ambulance: "Amené{e} en ambulance", lettre: "Vient avec une lettre de son médecin", quinze: "Envoyé{e} par le 15", proche: "Déposé{e} par un proche", seul: "Venu{e} par ses propres moyens" };
// Qui accompagne un enfant : un moins de 15 ans ne vient jamais seul.
const ADULTES = { parent: ["Un parent est là", "Son parent"], parents: ["Ses deux parents sont là", "Ses parents"], grand: ["Un grand-parent est là", "Son grand-parent"], ecole: ["Un adulte de l'école est là", "L'adulte de l'école"] };
/** L'adulte à côté d'un enfant : { qui, f, age, seed }, de quoi le dessiner ; rien pour les autres. ecole : une sortie de classe. */
export const adulteDe = (i, ecole = false) => {
  if (i.age >= 15) return null; const v = h(i.seed, 22), qui = ecole || (i.age > 6 && v >= .94) ? "ecole" : v < .7 ? "parent" : v < .85 ? "parents" : "grand", w = h(i.seed, 23);
  return { qui, f: h(i.seed, 24) < .58, age: qui === "grand" ? 58 + Math.round(16 * w) : 24 + Math.round(20 * w), seed: 40 + 60 * h(i.seed, 25) };
};
/** Celui qui parle pour lui : « Son parent », « L'adulte de l'école »… */
export const parleur = (i) => ADULTES[i.adulte?.qui || "parent"][1];
/** Le contexte d'un patient. amb : il vient en ambulance ; burst : dans une arrivée groupée. Le véhicule suit la même règle que moteur.js (ambulance). */
export const contexte = (i, amb = false, burst = false) => {
  const s = i.seed, t = tranche(i.age), u = (n) => h(s, n), a = {}, b = {}; let n = 1;
  for (const k in ANTECEDENTS) a[k] = u(n++) < ANTECEDENTS[k][0][t]; for (const k in BARRIERES) b[k] = u(n++) < BARRIERES[k][0][t];
  a.grossesse = i.motif === 45 || (i.f && i.age >= 18 && i.age < 45 && a.grossesse); if (i.motif === 28) a.diabete = u(30) < .85; if (i.motif === 26) a.respi = true; if (a.anticoag) a.aspirine = a.aspirine && u(31) < .1; if (i.motif === 14 && a.anticoag) a.anticoag = u(32) < .4;
  const seul = u(20) < SEUL[t], venue = amb ? (i.grav === 4 ? "smur" : burst || s % 2 < 1 ? "vsav" : "ambulance") : i.adulte?.qui === "ecole" ? "proche" : u(21) < .09 ? "lettre" : u(21) < .19 ? "quinze" : t === 0 || u(21) < (t > 2 ? .8 : .45) ? "proche" : "seul";
  const v = u(22), avec = i.adulte ? ADULTES[i.adulte.qui][0] : amb ? (v < .25 ? "Un proche suit en voiture" : "") : venue === "seul" ? "" : t > 3 ? (v < .35 ? "Son conjoint est là" : v < .75 ? "Un de ses enfants est là" : "") : v < .5 ? "Un proche est là" : "";
  return { a, b, seul, venue, avec };
};
/** Ce que le contexte change au parcours. À appeler une fois, dans who(), avant i.surg et i.ward. nuit : retour chez soi difficile. */
export const appliquerContexte = (i, c, nuit = false) => {
  const { a, b } = c, u = (n) => h(i.seed, n), m = i.motif, dans = (...l) => l.includes(m); let k = 1; i.ctx = c; i.app = i.grav;
  // Ce que l'on demande au tri, et qui change le niveau : i.grav monte, i.app garde le niveau apparent jusqu'au tri.
  if (a.anticoag && dans(8, 4, 19)) { i.scan = i.bio = true; const g = m === 8 ? 3 : 2; if (i.grav < g) i.grav = g; }              // choc à la tête sous anticoagulant : scanner, et vite
  if (m === 5 && !i.age && u(50) < .1) { i.bio = true; if (i.grav < 3) i.grav = 3; }                      // fièvre avant trois mois (ageDit) : jamais en attente
  if (a.anticoag && dans(1, 30, 40, 44)) { i.bio = true; k *= 1.1; }
  if (a.immuno && m === 5) { i.bio = true; if (i.grav < 3) i.grav = 3; if (u(40) < .5) i.hosp = true; }    // fièvre sous chimiothérapie : antibiotique dans l'heure
  if (a.grossesse && dans(2, 5, 10)) { i.bio = true; i.radio = false; if (i.grav < 2) i.grav = 2; }        // une échographie remplace le scanner quand c'est possible
  if (a.coeur && dans(3, 6, 7, 25)) { i.ecg = true; if (i.grav < 2) i.grav = 2; }
  // Ce que l'on ne découvre qu'à l'examen : i.cache est le vrai niveau.
  if (i.grav < 3 && ((a.betabloquant && dans(5, 19, 44, 3) && u(41) < .2) || (a.diabete && m === 3 && u(42) < .15) || (i.age > 74 && dans(2, 4, 5, 22) && u(43) < .12))) i.cache = i.grav + 1;
  // Les examens et les durées.
  if (a.rein && i.scan) { i.bio = true; i.fr *= 1.1; } if (a.diabete && dans(17, 33, 47)) k *= 1.1; if (b.langue) k *= 1.2; if (b.surdite) k *= 1.1; if (b.cognitif) k *= 1.2; if (c.venue === "lettre") k *= .92;
  i.fe *= Math.min(1.35, k);
  // Rentrer seul, âgé, la nuit ou sans repères : un lit pour une raison sociale.
  if (!i.hosp && i.age > 74 && i.grav > 1 && c.seul && u(44) < (b.cognitif ? .3 : nuit ? .2 : .1)) { i.hosp = true; i.social = true; }
  if (i.grav > 2) i.patience = Infinity; if (i.grav > 1) i.reo = false; return i;
};
/** Ce que la fiche a le droit de montrer, en une ligne : ce que l'on voit à l'accueil, puis ce qu'il dit au tri, puis ce que trouve l'examen. Le plus utile aux soins d'abord. p : le patient du moteur. */
export const lignes = (p, n = 3) => {
  const c = p.info.ctx; if (!c) return []; const su = { accueil: true, tri: p.known, exam: p.vu }, l = []; for (const [T, o] of [[ANTECEDENTS, c.a], [BARRIERES, c.b]]) for (const k in T) if (o[k] && su[T[k][2]] && !(k === "surdite" && p.info.age < 3)) l.push(T[k][1]);
  if (p.vu && c.seul && p.info.age > 64) l.push("Vit seul{e}"); if (c.avec) l.push(c.avec); if (!c.avec || c.venue !== "proche") l.push(VENUE[c.venue]); return l.slice(0, n);
};
/** L'âge à dire : en mois avant deux ans. */
export const ageDit = (i) => { if (i.age > 1) return `${i.age} ans`; const u = h(i.seed, 50); return `${i.age ? 12 + Math.floor((i.motif === 38 ? 5 : 12) * u) : i.motif === 32 ? 1 + Math.floor(3 * u) : 2 + Math.floor(10 * u)} mois`; };
