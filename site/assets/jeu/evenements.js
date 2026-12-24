// Les événements rares : un accident de car, une vague de chaleur, une épidémie de grippe, une longue panne du scanner.
// Une garde sur douze environ en porte un, tiré de sa graine par un tirage à part : les autres gardes restent exactement ce qu'elles étaient.
// L'événement s'ajoute à la garde déjà tirée (garde.js) : le joueur et Pouls reçoivent les mêmes patients et les mêmes pannes, et Pouls ne l'apprend qu'à la minute où il commence (art/triche.mjs).
// Adresse d'essai : ?garde=12-express&evenement=car (ou canicule, grippe, scanner, helico, non).
import { rng } from "./hopital.js";
import { CAUSES } from "./textes.js";

export const PART = .085;
/** poids : sa part ; si(c) : s'il est plausible ce jour-là ; saison : celle que prend la ville. */
export const EVENEMENTS = {
  car: { poids: 3, si: (c) => c.gros && !c.C.vague },
  canicule: { poids: 2, saison: "chaud", si: (c) => c.sc !== "canicule" && c.sais !== "froid" && c.sais !== "doux" && c.h >= 10 && c.h < 18 },
  grippe: { poids: 2, saison: "froid", si: (c) => !/^(grippe|bronchiolite)$/.test(c.sc) && c.sais !== "chaud" && c.sais !== "doux" },
  scanner: { poids: 2, si: (c) => c.scans === 1 && !c.C.panne && !c.panneScan },
};
/** L'événement de cette garde, ou null. Le choix ne regarde que la garde ; il ne tire rien dans ses hasards à elle. */
export const evenementDe = (seed, c, force = null) => {
  if (force === false || force === "non") return null; if (force) return EVENEMENTS[force] && (force !== "scanner" || c.scans) ? force : null;
  const r = rng(seed * 6151 + 19); if (r() >= PART) return null; const l = Object.keys(EVENEMENTS).filter((k) => EVENEMENTS[k].si(c)); let u = r() * l.reduce((a, k) => a + EVENEMENTS[k].poids, 0); for (const k of l) if ((u -= EVENEMENTS[k].poids) < 0) return k; return null;
};
/** Ce qu'il change. o : les outils de garde.js, qui tirent alors dans le tirage de l'événement. Rend la minute où il commence et celle où il finit. */
export const jouerEvenement = (cle, r, o) => {
  const entre = (a, b) => a + (b - a) * r(), un = (l) => l[Math.floor(r() * l.length)], N = (n) => Math.max(3, Math.round(n * (.55 + .45 * o.taille))), t = entre(6.5, 12);
  // Les secours préviennent, puis les blessés arrivent serrés : d'abord les plus graves, ensuite les plaies et les entorses.
  if (cle === "car") {
    const n = Math.min(9, N(entre(6, 8))); let a = t + 5; o.dire(t, "evt_car", n);
    for (let k = 0; k < n; k++) { const amb = k < 2 || k % 3 < 2; o.arrive(a, amb, o.ed(amb, k < 2 ? 19 : un([8, 1, 9, 49, 18, 40, 0]), { grav: k < 1 ? 3 : k < 2 ? 2 : 0, ages: k < 2 ? null : [16, 78], cause: "car", burst: true }), { burst: true }); a += k ? entre(.9, 1.9) : 1.2; }
    o.dire(a + 1.5, "evt_car_fin", n); return { t, fin: a + 1.5 };
  }
  // Une heure de chaleur : des personnes âgées surtout, et des chambres où il faut passer plus souvent.
  if (cle === "canicule") {
    const n = N(5); o.dire(t, "evt_canicule"); for (let k = 0; k < n; k++) { const amb = r() < .6; o.arrive(t + 1.5 + (k + r()) * 30 / n, amb, o.ed(amb, un([37, 37, 6, 22, 7]), { ages: [68, 95] })); }
    for (let k = 0; k < 4; k++) o.sonne(t + 2 + (k + r()) * 8, k % 2 ? "Contrôler la tension" : "Changer la perfusion"); return { t, fin: o.D };
  }
  // Des fièvres et des toux, à pied ; et un soignant qui rentre chez lui, malade à son tour.
  if (cle === "grippe") {
    const n = N(6); o.dire(t, "evt_grippe"); for (let k = 0; k < n; k++) o.arrive(t + 1 + (k + r()) * 28 / n, r() < .15, o.ed(false, un([5, 5, 12, 5, 7]), { ages: un([[3, 14], [20, 60], [66, 92]]) }));
    o.part(t + entre(5, 12), o.ides > 2 ? "ide" : "br", "evt_malade", o.D); return { t, fin: o.D };
  }
  // Le seul scanner s'arrête pour de bon : une demi-heure, le temps qu'un technicien vienne. Deux patients qui en ont besoin arrivent pendant ce temps.
  const m = entre(27, 35); o.panne(t, "scan", m);
  for (const k of [0, 1]) { const i = o.ed(!k, un(k ? [8, 11, 43] : [14, 2]), { grav: k ? 2 : 3 }); i.scan = true; o.arrive(t + entre(2, 6) + 7 * k, !k, i); }
  return { t, fin: t + m };
};
/** L'hélicoptère (helico.js) : dans un grand hôpital, il amène parfois une urgence vitale que la garde avait déjà, à la même minute. Rien d'autre n'y change. */
export const helicoDe = (g, force = null) => {
  if (force === false || force === "non" || g.taille !== "grand") return null; const l = g.evs.filter((e) => e.k === "amb" && e.i.grav === 4 && !e.burst && e.t > 14.5 && e.i.age > 9), r = rng(g.seed * 9173 + 29); if (!l.length || (r() >= .3 && force !== "helico")) return null; return l[Math.floor(r() * l.length)];
};
/** Ce que racontent les blessés du car, par motif (CAUSES, textes.js, en connaît déjà deux). */
Object.assign(CAUSES.car, {
  1: [["Main coupée par une vitre du car", "Avant-bras entaillé, accident de car"], ["La vitre a éclaté.", "Ça ne s'arrête pas de saigner.", "Je suis sorti{e} par la lunette arrière."]],
  9: [["Poignet douloureux, accident de car", "Chute dans l'allée du car"], ["J'ai mis la main en avant.", "Je ne peux plus tourner la main.", "Nous étions debout pour descendre."]],
  49: [["Côtes douloureuses, choc contre l'accoudoir", "Choc sur le thorax, accident de car"], ["Ça me coupe le souffle.", "La ceinture m'a retenu{e}, heureusement.", "Le car s'est couché d'un coup."]],
  18: [["Cheville déformée, coincée sous un siège", "Cheville écrasée dans le car"], ["Mon pied était sous le siège.", "Les pompiers m'ont dégagé{e}.", "Le pied part de travers."]],
  40: [["Arcade ouverte contre le siège de devant", "Front ouvert, accident de car"], ["Je dormais quand c'est arrivé.", "Ça saigne beaucoup, c'est grave ?", "Et les autres, comment vont-ils ?"]],
  0: [["Cheville tordue en sortant du car", "Cheville gonflée, saut depuis le car"], ["Il a fallu sauter.", "Ça a doublé de volume.", "Occupez-vous des autres d'abord."]],
});
/** Leurs annonces, dans le ton de ANNONCES (textes.js). {k} : combien ; {n} : qui. */
export const MOTS = {
  evt_car: ["Accident de car : le SAMU annonce {k} blessés", "Un car s'est renversé : {k} blessés en route"], evt_car_fin: ["Dernier blessé du car arrivé", "Le SAMU lève l'alerte : tous les blessés du car sont là"],
  evt_canicule: ["Alerte canicule : des patients âgés vont arriver", "Vigilance canicule : hydratez, rafraîchissez, surveillez"],
  evt_grippe: ["Pic de grippe : masques pour tous", "La grippe arrive en ville : masques à l'accueil"], evt_malade: ["{n} a de la fièvre et doit rentrer", "{n} est malade à son tour"],
  evt_helico: ["Hélicoptère du SAMU en approche", "Le SAMU arrive en hélicoptère"],
  evt_scanner: ["Scanner en panne : un technicien intervient", "Le scanner s'arrête, un technicien est en route"],
};
