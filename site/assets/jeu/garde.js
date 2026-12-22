// Une garde : trois heures d'hôpital tirées d'une graine. Qui arrive, quand, avec quoi ; l'équipe ; les imprévus.
// Tout est tiré d'avance : le joueur et Pouls reçoivent exactement les mêmes patients, aux mêmes minutes.
import { draw } from "../hero/engine.js";
import { MOTIFS, TRAUMA } from "../hero/data.js";
import { rng } from "./hopital.js";

export const DUREE = 180;
// L'équipe et l'affluence. ed : patients des urgences ; la : ceux qui arrivent à la relève ; deja : ceux qui sont déjà en box, et où ils en sont ; amb : part en ambulance ; seul : ce que Pouls garde à sa charge.
export const NIVEAUX = {
  calme: { nom: "Calme", ed: 11, la: 1, deja: [2, 0], amb: .25, doc: 2, ide: 3, br: 1, ash: 1, bell: 4, cs: 2, seul: ["ash"] },
  normal: { nom: "Chargée", ed: 17, la: 2, deja: [2, 1, 0], amb: .3, doc: 2, ide: 4, br: 2, ash: 2, bell: 7, cs: 2, seul: [] },
  dur: { nom: "Saturée", ed: 25, la: 4, deja: [2, 1, 2, 0], amb: .35, doc: 2, ide: 4, br: 2, ash: 2, bell: 9, cs: 3, seul: [] },
};
const P = (nom, texte, o = {}) => ({ nom, texte, ...o });
export const SCENARIOS = {
  ordinaire: P("Journée ordinaire", "Rien d'annoncé. Pour l'instant."),
  car: P("Accident de car", "Six blessés d'un coup, dans la première heure.", { burst: [35, 6, 19] }),
  grippe: P("Épidémie de grippe", "Une vague de fièvres et de toux.", { more: 1.25, motifs: [5, 12, 7] }),
  canicule: P("Canicule", "Malaises et déshydratations, surtout des anciens.", { more: 1.15, motifs: [6, 22, 7], age: 74 }),
  verglas: P("Verglas", "Des chutes, des fractures, et de la boue dans les couloirs.", { more: 1.1, motifs: [0, 9, 18, 4], spills: 4 }),
  scanner: P("Scanner en panne", "Le scanner s'arrête une heure. Personne ne sait quand au juste.", { panne: "scan" }),
  naissances: P("Naissances", "Trois futures mamans, le même après-midi.", { births: 3 }),
  match: P("Soir de match", "Des plaies, des entorses, des esprits échauffés.", { motifs: [1, 0, 8, 13], start: 20 }),
  absents: P("Équipe réduite", "Une infirmière et un brancardier manquent à l'appel.", { minus: { ide: 1, br: 1 } }),
};
const NAMES = [["Léo", "Lina"], ["Noé", "Inès"], ["Adam", "Jade"], ["Malo", "Zoé"], ["Sami", "Rose"], ["Hugo", "Nour"], ["Tom", "Lou"], ["Ilyès", "Mia"], ["Jules", "Anna"], ["Marius", "Alma"]];
const LAST = ["Petit", "Benali", "Moreau", "Diallo", "Garcia", "Nguyen", "Leroy", "Rossi", "Faure", "Traoré", "Lambert", "Haddad", "Girard", "Costa", "Marchand", "Kaya", "Dubois", "Mercier", "Roux", "Blanc", "Colin", "Perrin", "Aubry", "Vidal", "Meunier", "Lopez", "Brun", "Schmitt", "Caron", "Renard"];
const EQUIPE = { doc: ["Camille Roy", "Karim Alaoui", "Hélène Weber", "Paul Ndiaye"], ide: ["Inès", "Marc", "Sofia", "Yann", "Lucie", "Amadou"], br: ["Théo", "Rachid", "Jo"], ash: ["Fatou", "Denis"] };
const FEM = { doc: [1, 0, 1, 0], ide: [1, 0, 1, 0, 1, 0], br: [0, 0, 1], ash: [1, 0] };
export const WARD = [, , "chir", "cardio", "geria", "med", "cardio", "med", "chir", "chir", "chir", "med", "med", "med", "rea", "rea", "med", "chir", "chir", "chir", "med", "psy", "geria", "med", "med", "cardio"];

export const tirer = (seed, niveau = "normal", force = null) => {
  const r = rng(seed * 31 + 7), N = NIVEAUX[niveau], keys = Object.keys(SCENARIOS), sc = force || keys[Math.floor(r() * keys.length)], C = SCENARIOS[sc], pick = (a) => a[Math.floor(r() * a.length)], evs = [];
  const start = (C.start ?? pick([8, 9, 10, 13, 14, 15, 17, 20, 23, 2])) * 60, names = [...LAST].sort(() => r() - .5); let nn = 0;
  const who = (i) => { i.nom = i.age < 15 ? pick(NAMES)[i.f ? 1 : 0] : `${i.f ? "Mme" : "M."} ${names[nn++ % names.length]}`; i.seed = r() * 1000; i.surg = i.hosp && ([2, 9, 18, 19, 4].includes(i.motif) ? r() < .6 : false); i.ward = i.age < 15 ? "pedia" : i.grav === 4 ? "rea" : WARD[i.motif] || "med"; i.irm = i.scan && [11, 14, 16].includes(i.motif) && r() < .7; return i; };
  const ed = (amb, m = -1) => { for (;;) { const i = draw(r, amb, m); if (C.age && r() < .5 && i.age < C.age) continue; return who(i); } };
  const n = Math.round(N.ed * (C.more || 1)) - (C.burst ? 4 : 0) - N.deja.length;
  // La relève : quelques patients se présentent d'emblée, le reste s'étale sur la garde.
  const q = N.la; for (let k = 0; k < n; k++) { const u = r(), t = k < q ? .2 + k * 1.6 + (k ? u : 0) : q * 2 + 4 + (k - q + u * .9) * (148 - q * 2) / (n - q), amb = r() < N.amb && k >= q; evs.push({ t, k: amb ? "amb" : "walk", i: ed(amb, C.motifs && r() < .55 ? pick(C.motifs) : -1) }); }
  for (const [k, st] of N.deja.entries()) { const i = ed(false); i.grav = Math.min(3, Math.max(1, i.grav)); if (st === 1 && !i.scan) i.radio = 1; if (st === 2) i.bio = 1; evs.push({ t: .05 + k * .15, k: "deja", st, i }); }
  evs.push({ t: .5, k: "sale" });
  if (C.burst) for (let k = 0; k < C.burst[1]; k++) evs.push({ t: C.burst[0] + k * 1.6, k: "amb", i: ed(true, C.burst[2]), burst: true });
  for (let k = 0; k < N.cs; k++) evs.push({ t: 12 + k * 150 / N.cs + 20 * r(), k: "consult", i: who({ age: 20 + Math.round(60 * r()), f: r() < .5, grav: 1, motif: 16, fe: 1, fr: 1 }) });
  for (const k of ["dialyse", "onco"]) for (let j = 0; j < 2; j++) if (r() < .8) evs.push({ t: 3 + 60 * j + 25 * r(), k, i: who({ age: 40 + Math.round(40 * r()), f: r() < .5, grav: 1, motif: 22, fe: 1, fr: 1 }) });
  for (let j = 0; j < (C.births ?? (r() < .6 ? 1 : 0)); j++) evs.push({ t: 15 + 45 * j + 25 * r(), k: "birth", i: who({ age: 23 + Math.round(15 * r()), f: true, grav: 2, motif: 2, fe: 1, fr: 1 }) });
  for (let j = 0; j < N.bell; j++) evs.push({ t: j ? 5 + (j + r()) * 165 / N.bell : 1.2, k: "bell", u: r() });
  for (let j = 0; j < (C.spills || 0) + 3; j++) evs.push({ t: 8 + 150 * r(), k: "spill", u: r(), v: r(), what: C.spills ? "boue" : pick(["café", "eau", "boue"]) });
  if (r() < .55) evs.push({ t: 40 + 100 * r(), k: "arret", u: r() });
  if (C.panne) evs.push({ t: 25 + 20 * r(), k: "panne", mod: C.panne, m: 50 + 25 * r() });
  for (let j = 0; j < 6; j++) evs.push({ t: 6 + (j + r()) * 24, k: "sortie", u: r() });
  if (r() < .7) evs.push({ t: 20 + 110 * r(), k: "kine", u: r() });
  evs.sort((a, b) => a.t - b.t);
  const staff = []; for (const role of ["doc", "ide", "br", "ash"]) for (let k = 0; k < N[role] - (C.minus?.[role] || 0); k++) staff.push({ role, nom: EQUIPE[role][k], f: !!FEM[role][k], seed: 3 + staff.length * 17.3 + (seed % 97) });
  // Ceux qui sont déjà dans les étages.
  const inn = Array.from({ length: 30 }, (_, k) => ({ u: r(), i: who({ age: 25 + Math.round(65 * r()), f: r() < .5, grav: r() < .8 ? 1 : 2, motif: pick([5, 7, 4, 22, 24, 6]), fe: 1, fr: 1 }) }));
  return { seed, niveau, scenario: sc, start, evs, staff, inn, seul: N.seul };
};
export { MOTIFS, TRAUMA };
