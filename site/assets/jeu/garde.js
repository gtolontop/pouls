// Une garde : trois heures (une seule en express) d'hôpital tirées d'une graine. La sorte d'hôpital (profils.js), l'affluence, la situation,
// qui arrive, quand, avec quoi ; l'équipe ; et les incidents, qui se combinent et s'enchaînent.
// Tout est tiré d'avance : le joueur et Pouls reçoivent exactement les mêmes patients, aux mêmes minutes. Pouls n'a pas accès à ce fichier.
import { draw } from "../hero/engine.js";
import { MOTIFS, TRAUMA, P } from "../hero/data.js";
import { rng } from "./hopital.js";
import { lieuDe, profilDe, PROFILS } from "./profils.js";
import { contexte, appliquerContexte, adulteDe } from "./contexte.js";
import { NOMS_FAMILLE, PRENOMS_ENFANTS, PRENOMS_EQUIPE, SCENARIOS, DEMANDES, SAISON, CONGE, varier } from "./textes.js";
import { evenementDe, jouerEvenement, helicoDe, EVENEMENTS } from "./evenements.js";

export const DUREE = 180;
// Le site ne propose qu'« express » (et « guide », la toute première garde : quatre patients choisis d'abord, le temps d'apprendre) ; les autres servent aux essais et aux anciens liens.
// Pour une équipe moyenne : l'équipe et l'affluence. Chaque profil a la sienne, et l'affluence la suit. file : les tâches que l'on peut mettre en attente derrière celle en cours, par personne. ed : patients des urgences ; la : ceux qui arrivent à la relève ; deja : ceux qui sont déjà en box, et où ils en sont ; amb : part en ambulance ; seul : ce que Pouls garde à sa charge ; aff : l'affluence, tirée au sort si elle manque ; inc : combien d'incidents.
export const NIVEAUX = {
  guide: { nom: "Première garde", duree: 60, file: 2, seule: 16, aff: "calme", inc: 0, ed: 11, la: 1, deja: [], amb: .2, doc: 2, ide: 3, br: 2, ash: 1, bell: 2, cs: 1, seul: ["ash"] },
  express: { nom: "Express", duree: 60, file: 2, ed: 11, la: 2, deja: [2, 0, 1, 3], amb: .32, doc: 2, ide: 3, br: 2, ash: 1, bell: 3, cs: 1, seul: ["ash"] },
  calme: { nom: "Calme", file: 2, aff: "calme", inc: 2, ed: 15, la: 1, deja: [2, 0], amb: .25, doc: 2, ide: 3, br: 1, ash: 1, bell: 4, cs: 2, seul: ["ash"] },
  normal: { nom: "Chargée", file: 1, aff: "soutenue", inc: 3, ed: 18, la: 2, deja: [2, 1, 0], amb: .3, doc: 2, ide: 4, br: 2, ash: 2, bell: 7, cs: 2, seul: [] },
  dur: { nom: "Saturée", file: 1, aff: "chargee", inc: 5, ed: 20, la: 4, deja: [2, 1, 2, 0], amb: .35, doc: 2, ide: 4, br: 2, ash: 2, bell: 9, cs: 3, seul: [] },
  crise: { nom: "Crise", file: 1, aff: "debordee", inc: 7, ed: 20, la: 5, deja: [2, 1, 2, 0], amb: .45, doc: 2, ide: 4, br: 2, ash: 2, bell: 10, cs: 3, seul: [] },
};
// L'affluence : combien de monde, et combien d'incidents en une heure. poids : sa part des gardes.
export const AFFLUENCES = { calme: { poids: .17, k: .72, inc: 1 }, soutenue: { poids: .31, k: 1.05, inc: 2 }, chargee: { poids: .3, k: 1.32, inc: 3 }, debordee: { poids: .22, k: 1.5, inc: 4 } };
export const WARD = [, , "chir", "cardio", "geria", "med", "cardio", "med", "chir", "chir", "chir", "med", "med", "med", "rea", "rea", "med", "chir", "chir", "chir", "med", "psy", "geria", "med", "med", "cardio", "med", "med", "med", "chir", "chir", "chir", "pedia", "chir", "cardio", "rea", "med", "med", "pedia", "chir", "chir", "chir", "med", "cardio", "med", "mater", "chir", "chir", "med", "chir"];

// Ce qui amène un enfant, et à quel âge : dans un hôpital d'enfants, tous les autres motifs deviennent l'un de ceux-là.
const ENFANT = { 0: [7, 14], 1: [2, 14], 2: [5, 14], 5: [0, 10], 8: [1, 13], 9: [5, 14], 12: [3, 13], 17: [1, 8], 18: [6, 14], 19: [4, 14], 20: [1, 10], 23: [2, 14], 26: [2, 14], 27: [1, 9], 29: [9, 14], 31: [1, 6], 32: [0, 0], 33: [3, 12], 34: [3, 13], 35: [3, 14], 36: [3, 14], 38: [0, 1], 39: [1, 4], 40: [2, 12], 41: [4, 14], 46: [6, 14], 47: [8, 14] };
/** La force d'une équipe : 1 pour deux médecins, trois infirmiers et deux brancardiers. L'affluence la suit. */
export const force_ = ([doc, ide, br]) => .45 * doc / 2 + .35 * ide / 3 + .2 * br / 2;
/** Le nombre de personnes que le joueur dirige au plus ; au-delà, Pouls garde les brancardiers. */
export const EQUIPE_MAX = 12;

/** L'équipe de ce jour-là : celle du profil, ajustée au niveau, une fois sur cinq plus courte, une fois sur cinq plus large. */
const equipeDe = (L, Q, N, r) => { const m = Q.equipe.map((l) => l[Math.floor(r() * l.length)]), X = NIVEAUX.express, u = r(), v = r(); [N.doc - X.doc, N.ide - X.ide, N.br - X.br, N.ash - X.ash].forEach((d, i) => { m[i] = Math.max(i === 1 ? 2 : 1, m[i] + d); }); const j = v < .3 ? 0 : v < .75 ? 1 : 2; if (u < .2 && m[j] > (j === 1 ? 2 : 1)) m[j]--; else if (u > .8) m[j]++; return m; };

/** force : une situation imposée ; profil : une sorte d'hôpital imposée (profils.js) ; evt : un événement imposé (evenements.js), false pour aucun. Sinon, c'est la graine qui les choisit. */
export const tirer = (seed, niveau = "normal", force = null, profil = null, evt = null) => {
  let r = rng(seed * 31 + 7); const N = NIVEAUX[niveau], D = N.duree || DUREE, guide = niveau === "guide", evs = [], pick = (a) => a[Math.floor(r() * a.length)], entre = (a, b) => a + (b - a) * r();
  const parmi = (o) => { let u = r() * Object.values(o).reduce((a, q) => a + q.poids, 0); for (const k in o) if ((u -= o[k].poids) < 0) return k; return Object.keys(o)[0]; };
  r(); const a0 = parmi(AFFLUENCES), keys = Object.keys(SCENARIOS), s0 = keys[Math.floor(r() * keys.length)], affluence = N.aff || a0;
  // L'hôpital : son profil, ses salles, et l'équipe de ce jour-là, qui peut être large ou courte. rl : son propre tirage, pour ne pas déranger celui de la première garde.
  let rl = rng(seed * 4001 + 61); const L = guide ? null : lieuDe(seed, profil || profilDe(seed)), Q = L && PROFILS[L.profil], un_ = (l) => l[Math.floor(rl() * l.length)], a_ = (k) => !L || !!L.n[k], moi = L && equipeDe(L, Q, N, rl), charge = L ? Q.charge * (.5 * force_(L.equipe) + .5 * force_(moi)) : 1;
  const taille = guide ? "moyen" : charge < .74 ? "petit" : charge > 1.3 ? "grand" : "moyen", T = L ? { ed: charge, bell: Math.min(1.7, charge) } : { ed: 1, bell: 1 }, A = AFFLUENCES[affluence];
  // La situation du jour convient à l'hôpital : pas de retour des pistes au bord de la mer, pas de scanner fragile là où il n'y en a pas.
  const convient = (k) => { const z = SCENARIOS[k], x = Q.sc?.[k]; if (x) return 1 + x; if (k === "ski" || k === "baignade" || (k === "scanner" && !L.n.scan) || (k === "naissances" && !L.n.mater) || (k === "smur" && moi[0] < 2) || (z.minus && moi[1] < 3)) return 0; return Q.enfants && (z.age || ["marathon", "champignons", "chantier", "reveillon", "match", "fete"].includes(k)) ? 0 : 1; };
  const sL = () => { let u = rl() * keys.reduce((a, k) => a + convient(k), 0); for (const k of keys) if ((u -= convient(k)) < 0) return k; return "ordinaire"; }, sc = force || (guide ? "ordinaire" : sL()), C = SCENARIOS[sc], AGE = C.age || Q?.age;
  const start = pick(C.heures || [8, 9, 10, 11, 13, 14, 15, 17, 18, 20, 23, 2, 5]) * 60, nuit = start >= 1260 || start < 420, melange = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }, names = melange(NOMS_FAMILLE), kids = melange(PRENOMS_ENFANTS); let nn = 0, nk = 0;
  // La saison et l'heure : ni coup de chaleur par temps de verglas ou en pleine nuit, ni baignade en hiver. Chaque patient les garde (i.sais, i.h), et ses mots s'y tiennent (textes.js).
  let sais = SAISON[sc] || ""; const heureA = (t) => ((start + t) / 60) % 24, exclu = (m, t) => { const h = heureA(t); return m === 37 ? sais !== "chaud" || h < 10 || h >= 21 : m === 35 ? sais === "froid" || h < 9 || h >= 21 : false; }, vus = new Set();
  const who = (i, { burst = false, ecole = false, simple = guide } = {}) => { i.nom = i.age < 15 ? kids[nk++ % kids.length][i.f ? 1 : 0] : `${i.f ? "Mme" : "M."} ${names[nn++ % names.length]}`; i.seed = r() * 1000; const ad = adulteDe(i, ecole); if (ad) i.adulte = ad; if (i.age < 2) i.porte = true; if (i.patience != null && !simple) appliquerContexte(i, contexte(i, i.amb, burst), nuit); if (i.motif === 41 && (i.cause === "vapeurs" || i.cause === "produit") && i.grav < 3) { i.grav = 3; i.reo = false; i.patience = Infinity; } /* un produit dans l'œil se rince tout de suite */ i.surg = i.hosp && (i.motif === 10 || [2, 9, 18, 19, 4, 29, 31, 33, 45, 47].includes(i.motif) ? r() < .6 : false); i.ward = i.age < 15 ? "pedia" : i.grav === 4 ? "rea" : WARD[i.motif] || "med"; i.irm = i.scan && [11, 14, 16, 48].includes(i.motif) && r() < .7; i.dit = r(); return i; };
  /** Un patient des urgences. grav : au moins cette gravité ; ages : entre ces deux âges ; burst : une arrivée groupée. */
  const ed = (amb, m = -1, { grav = 0, ages = null, t = 0, f = null, cause = null, ...o } = {}) => { if (Q?.enfants) { if (!ENFANT[m]) m = grav > 2 || m === 15 ? un_([26, 27, 19, 38]) : un_(Q.motifs); ages = ages && ages[1] < 15 && ![32, 38, 39].includes(m) ? ages : ENFANT[m]; } for (let e = 0; ; e++) { const i = draw(r, amb, m); if (m < 0 && (exclu(i.motif, t) || (ages && !Q?.enfants && [32, 38, 39, 45].includes(i.motif)) || (e < 12 && (taille === "petit" || affluence === "calme") && vus.has(i.motif)))) continue; if (f != null && i.f !== f && e < 30) continue; if (AGE && !ages && r() < .5 && i.age < AGE && e < 30) continue; if (Q?.femmes && !i.f && i.age > 14 && e < 9 && rl() < .5) continue; if (grav && i.grav < grav) { i.grav = grav; i.reo = false; if (grav > 2) i.patience = Infinity; if (grav > 3) i.hosp = i.bio = i.ecg = true; } if (ages) i.age = Math.round(entre(...ages)); if (cause) i.cause = cause; vus.add(i.motif); return who(i, o); } };
  // Un patient sur six s'aggrave s'il attend trop ; un cas léger sur sept perd patience, et il faut lui parler.
  const suites = (i) => { const a = r(), b = r(), c = r(); if (guide) return i; if (i.grav > 1 && i.grav < 4 && a < .17) i.agg = 9 + 26 * b; else if (i.grav < 3 && a > .84 && i.age > 15) i.col = 14 + 22 * c; if ([8, 14, 19, 2, 3].includes(i.motif) && i.hosp && b < (L ? { petit: .2, moyen: .07, grand: .03 }[taille] : .14)) i.transf = 9 + 12 * c; return i; };
  const arrive = (t, amb, i, o = {}) => evs.push({ t, k: amb ? "amb" : "walk", i: suites(i), ...o });

  /* ---------- Ceux qui viennent d'eux-mêmes ---------- */
  // Une urgence à onze heures ne ressemble pas à une urgence à trois heures : l'affluence suit l'heure (P.HOURS), en adouci pour que la nuit reste jouable.
  const FH = guide ? 1 : Math.max(.6, Math.min(1.1, Math.sqrt(P.HOURS[start / 60] / 4.17)));
  // La relève, puis le reste, qui s'étale ou se presse selon les gardes : au début, au milieu, à la fin, en deux vagues.
  // Un petit hôpital reçoit peu : ceux que la relève lui laisse ont déjà bien avancé, et l'on y voit donc des gens guérir et sortir.
  const deja = taille === "petit" ? [3, 2, 1].slice(0, Math.min(3, N.deja.length)) : taille === "grand" ? [...N.deja, ...N.deja.slice(0, 2)] : N.deja, h = D / 60, forme = pick([(u) => u, (u) => u ** 1.6, (u) => u ** .62, (u) => (u < .5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2), (u) => .5 + Math.sign(u - .5) * (.12 + .38 * Math.abs(2 * u - 1))]);
  const n = Math.max(taille === "petit" ? 5 : 4, Math.round(N.ed * T.ed * A.k * FH * (C.more || 1) * entre(.9, 1.1)) - (C.vague ? Math.round(C.vague.n * .5) : 0) - Math.floor(deja.length / 2)), q = Math.min(n, Math.max(1, Math.round(N.la * T.ed)));
  for (let k = 0; k < n; k++) { const t = k < q ? .2 + k * 1.6 + (k ? r() : 0) : q * 2 + 2 + forme((k - q + r()) / Math.max(1, n - q)) * (D * .84 - q * 2), amb = r() < N.amb && k >= q; const l = (C.motifs || []).filter((m) => !exclu(m, t)), l2 = Q ? Q.motifs.filter((m) => !exclu(m, t)) : []; arrive(t, amb, ed(amb, l.length && r() < (L ? .4 : .55) ? pick(l) : l2.length && rl() < Q.biais ? un_(l2) : -1, { t })); }
  // Parmi ceux qui sont déjà en box, l'un attend parfois un service qui n'existe pas ici : il partira vers un autre hôpital.
  for (const [k, st] of deja.entries()) { const part = st && st < 3 && r() < (taille === "petit" ? .3 : .1) && !Q?.enfants, i = ed(false, part ? pick([2, 3, 8]) : -1); i.grav = Math.min(3, Math.max(part ? 2 : 1, i.grav)); if (st === 1 && !i.scan) i.radio = 1; if (st === 2) i.bio = 1; if (part) { i.hosp = true; i.transf = 8 + 10 * r(); } else if (taille === "petit" && rl() < .6) i.hosp = i.surg = i.avis = i.social = false; evs.push({ t: .05 + k * .15, k: "deja", st, i }); }
  if (!guide || !N.seule) evs.push({ t: .5, k: "sale" });
  // Les rendez-vous, les étages, l'entretien. Les séances et les consultations sont de jour.
  const jour = start >= 420 && start < 1140, sup = Math.max(1, Math.round(h * T.ed)); const visite = (motif) => who({ age: Q?.enfants ? 3 + Math.round(11 * r()) : 20 + Math.round(60 * r()), f: r() < .5, grav: 1, motif, fe: 1, fr: 1 });
  // Un hôpital à soi : autant de rendez-vous que ses salles et son profil en appellent ; une naissance seulement s'il a une maternité, sauf surprise.
  const rdv = (k) => (a_(k) ? Math.min(L.n[k] * (k === "consult" ? 2 : 3), Math.floor((Q.jour[k] || 0) * (k === "consult" ? N.cs * Math.sqrt(T.ed) : h ** .6) + rl())) : 0);
  if (jour && L) { for (const [k, m] of [["consult", 16], ["dialyse", 22], ["onco", 22]]) for (let j = 0, q = rdv(k); j < q; j++) evs.push({ t: k === "consult" ? entre(4, D * .8) : 2 + (j + rl()) * D * .7 / q, k, i: visite(m) }); }
  const naiss = L ? C.births ?? (L.n.mater ? Q.naiss.reduce((a, p) => a + (rl() < p ? 1 : 0), 0) + (h > 1 && rl() < Q.naiss[0] ? 1 : 0) : !Q.enfants && rl() < .07 ? 1 : 0) : 0;
  if (jour && !L) for (let k = 0; k < Math.round(N.cs * T.ed); k++) evs.push({ t: entre(4, D * .8), k: "consult", i: visite(16) });
  if (jour && !L) for (const k of ["dialyse", "onco"]) for (let j = 0; j < Math.min(2, Math.ceil(h / 2)); j++) if (r() < .55) evs.push({ t: entre(3, D * .4) + j * D * .4, k, i: visite(22) });
  for (let j = 0; j < (L ? naiss : C.births ?? (r() < .1 + .15 * h ? 1 : 0)); j++) evs.push({ t: 5 + j * 9 * Math.sqrt(h) + entre(0, D * (L ? .3 : .4)), k: "birth", i: who({ age: 21 + Math.round(18 * r()), f: true, grav: 2, motif: 2, fe: 1, fr: 1 }) });
  { const m = Math.round(N.bell * T.bell); for (let j = 0; j < m; j++) evs.push({ t: j ? 4 + (j + r()) * (D - 14) / m : 1.2, k: "bell", u: r(), v: r() }); }
  for (let j = 0; j < Math.round(((C.spills || 0) + 1) * Math.sqrt(h) * .8); j++) evs.push({ t: entre(5, D * .85), k: "spill", u: r(), v: r(), what: C.spills ? "boue" : pick(["café", "eau", "boue"]) });
  if (start >= 540 && start < 1260) for (let j = 0; j < 2 * sup; j++) evs.push({ t: entre(4, D * .9), k: "sortie", u: r() }); if (L ? jour && L.n.kine : jour && r() < .5) for (let j = 0; j < (L ? L.n.kine : 1); j++) evs.push({ t: entre(8, D * .55), k: "kine", u: r() });

  /* ---------- Les incidents ----------
     Une vague arrive d'un coup ; un incident en appelle souvent un autre. Chacun est tiré une fois, sauf l'arrêt cardiaque. */
  // Une vague : n patients, à pied ou en ambulance, avec les mêmes motifs. Le SAMU prévient cinq minutes avant quand elle vient par la route.
  const vague = (t, { n: m, motifs, amb = true, pas = 1.5, cle, ...o }) => { m = Math.max(2, Math.round(m * (.6 + .4 * T.ed))); evs.push({ t: Math.max(.3, t - (amb ? 5 : 0)), k: "alerte", cle, n: m }); for (let k = 0; k < m; k++) arrive(t + k * pas, amb, ed(amb, pick(motifs), { ...o, burst: amb, ecole: cle === "ecole_", cause: cle }), { burst: amb }); };
  const grave = (t, m, grav) => arrive(t, true, ed(true, m, { grav })), arret = (t) => evs.push({ t, k: "arret", u: r() }), panne = (t, mod, m, tait) => evs.push({ t, k: "panne", mod, m: m * entre(.7, 1.3), tait }), part = (t, role, cause, m) => evs.push({ t, k: "absence", role, cause, u: r(), m: m * entre(.8, 1.25) }), etage = (t, k) => evs.push({ t, k, u: r(), v: r() });
  const gros = L ? moi[0] > 1 : taille !== "petit", VAGUES = [{ cle: "car", n: 4, motifs: [19] }, { cle: "incendie", n: 4, motifs: [36, 36, 17] }, { cle: "monoxyde", n: 4, motifs: [36], pas: 1.2, si: sais !== "chaud" }, { cle: "cantine", n: 5, motifs: [20], amb: false, pas: 1.1, h: [13, 23], si: start < 960 || start >= 1200 }, { cle: "bagarre", n: 4, motifs: [1, 8, 9], amb: false, ages: [18, 40], h: [17, 24], si: !Q?.enfants }, { cle: "ecole_", n: 5, motifs: [0, 9, 8, 1], amb: false, ages: [7, 12], h: [9, 18], si: !CONGE.includes(sc) }, { cle: "chantier", n: 3, motifs: [18, 8, 1], ages: [22, 58], h: [8, 19], si: !CONGE.includes(sc) && !Q?.enfants }, { cle: "carambolage", n: 5, motifs: [19, 8], pas: 2 }].filter((q) => q.si !== false && (!q.h || (start / 60 >= q.h[0] && start / 60 < q.h[1])));
  // [poids, affluence minimale, ce qui arrive]
  const rang = Object.keys(AFFLUENCES).indexOf(affluence), PAQUET = [
    [3, 1, (t) => { grave(t, 14, 3); grave(t + entre(2, 4), 3, 4); if (rang > 1) grave(t + entre(5, 8), pick([15, 7]), 4); }],            // des cas graves, coup sur coup
    [2, 2, (t) => { vague(t, pick(VAGUES)); arret(t + entre(2, 6)); }],                                                                    // un arrêt cardiaque en pleine arrivée groupée
    [a_("scan") ? 2 : 0, 0, (t) => { panne(t, "scan", 22); if (r() < .6) grave(t + entre(3, 7), 14, 3); }],                                                 // le scanner s'arrête, un AVC arrive
    [2, 0, (t) => panne(t, "radio", 18)], [2, 0, (t) => panne(t, "labo", 20)], [1.5, 0, (t) => panne(t, "asc", 22)],
    [2, 0, (t) => { panne(t, "info", 20); if (rang > 1) vague(t + entre(4, 9), pick(VAGUES)); }],                                          // les dossiers sur papier, et du monde
    [1, 1, (t) => evs.push({ t, k: "coupure", m: entre(3, 6) })],
    [gros ? 2.5 : 0, 1, (t) => { part(t, "doc", "smur", 22); grave(t + entre(5, 11), pick([15, 3, 14]), 4); }],                            // le SMUR emmène un médecin, et un cas grave se présente
    [gros ? 2 : 0, 0, (t) => part(t, pick(["ide", "br"]), pick(["rappel", "malaise", ...(start >= 480 && start < 1020 && !CONGE.includes(sc) ? ["ecole"] : [])]), 25)], [1.5, 1, (t) => part(t, "ide", "service", 16)],
    [1.5, 2, (t) => evs.push({ t, k: "renfort", role: pick(["ide", "ide", "doc", "br"]) })],
    [2.5, 0, (t) => { evs.push({ t, k: "lits", m: entre(16, 30) }); if (r() < .5) etage(t + entre(2, 6), "chute"); }],                     // plus un lit en aval, et quelqu'un tombe dans les étages
    [2, 0, (t) => { etage(t, "fugue"); if (r() < .6) etage(t + entre(1, 4), "famille"); }], [2, 0, (t) => etage(t, "famille")], [2, 0, (t) => etage(t, "chute")], [2.5, 0, (t) => { etage(t, "avis"); if (gros) etage(t + entre(3, 9), "avis"); }],
    [1, 0, (t) => { for (let k = 0; k < 3; k++) evs.push({ t: t + k * .4, k: "spill", u: r(), v: r(), what: "eau", fuite: !k }); }],
    [3, 0, (t) => arret(t)], [2, 2, (t) => { arret(t); arret(t + entre(6, 14)); }], [3, 1, (t) => vague(t, pick(VAGUES))], [2, 0, (t) => { const m = pick([5, 7, 20]); for (let k = 0; k < 3; k++) arrive(t + k * 2, false, ed(false, m, { ages: [1, 9] })); }],
  ].filter((z) => z[0] && z[1] <= rang);
  // Des suites plus longues, chacune une petite histoire. [poids, affluence minimale (0 à 3), condition, ce qui arrive à partir de la minute t]
  const H0 = start / 60, heure = (a, b) => (a < b ? H0 >= a && H0 < b : H0 >= a || H0 < b), dire = (t, cle, n) => evs.push({ t, k: "alerte", cle, n }), sonne = (t, nom) => evs.push({ t, k: "bell", u: r(), v: (DEMANDES.findIndex((q) => q[0] === nom) + .5) / DEMANDES.length });
  const SUITES = {
    detecteur: [2, 1, !Q?.enfants && sais !== "chaud", (t) => { const c = { cause: "detecteur" }, a = ed(false, 36, { ages: [28, 55], ...c }), l = [a, ed(false, 36, { ages: [28, 55], f: !a.f, ...c }), ed(true, 36, { grav: 3, ages: [60, 84], ...c }), ed(true, 36, { grav: 2, ages: [5, 14], ...c })]; for (const i of l.slice(1, 3)) i.nom = `${i.f ? "Mme" : "M."} ${i === l[2] ? "Y. " : ""}${a.nom.replace(/^\S+ /, "")}`; l.forEach((i, k) => arrive(t + [0, .6, 6, 7.5][k], k > 1, i)); dire(t + 3, "detecteur"); }],
    produit: [1.5, 0, gros && (!L || L.n.urg > 1), (t) => { dire(t, "produit"); evs.push({ t: t + .2, k: "spill", u: r(), v: r(), what: "eau" }); panne(t + .5, "urgB", 10, true); arrive(t + 2, false, ed(false, 41, { ages: [22, 60], cause: "produit" })); part(t + 1, "ide", "douche", 8); }],
    convulse: [2, 0, true, (t) => { dire(t, "convulse"); arrive(t + .5, true, ed(true, 27, { grav: 3 })); etage(t + 5, "famille"); }],
    visiteur: [2, 0, !Q?.enfants && heure(11, 20), (t) => { etage(t, "famille"); dire(t + 4, "visiteur"); arrive(t + 4.5, false, ed(false, 6, { grav: 2, ages: [45, 80], cause: "visiteur" })); }],
    oxygene: [1.5, 1, true, (t) => { dire(t, "oxygene"); for (let k = 0; k < 3; k++) sonne(t + .5 + k * .5, "Vérifier l'oxygène"); arrive(t + 6, true, ed(true, 26, { grav: 3 })); }],
    retourSmur: [2, 1, gros && !Q?.enfants, (t) => { part(t, "doc", "smur", 16); dire(t + 11, "retourSmur"); grave(t + 17, pick([3, 19, 15]), 4); }],
    fluidifie: [2, 0, a_("scan") && !Q?.enfants, (t) => { panne(t, "scan", 16); const i = ed(true, 8, { grav: 3, ages: [76, 92] }); i.scan = i.bio = true; if (i.ctx) { i.ctx.a.anticoag = true; i.ctx.a.aspirine = false; } dire(t + 3, "fluidifie"); arrive(t + 4, true, i); }],
    errance: [2, 0, heure(17, 8), (t) => { etage(t, "fugue"); etage(t + 7, "chute"); sonne(t + 9, "Rassurer un patient"); }],
    homonymes: [1.5, 0, !Q?.enfants, (t) => { const a = ed(false, -1, { ages: [30, 80], t }), b = ed(false, -1, { ages: [30, 80], f: a.f, t }); a.reo = b.reo = false; if (a.f === b.f) { const [c, n] = [a.nom.split(" ")[0], a.nom.replace(/^\S+ /, "")], x = r() < .5 ? ["A.", "L."] : ["C.", "M."]; a.nom = `${c} ${x[0]} ${n}`; b.nom = `${c} ${x[1]} ${n}`; evs.push({ t: t + 6, k: "alerte", cle: "homonymes", si: [a, b] }); } panne(t + 1, "info", 14); arrive(t, false, a); arrive(t + 2.5, false, b); }],
    contagion: [1.5, 1, gros, (t) => { for (let k = 0; k < 3; k++) arrive(t + k * 1.8, false, ed(false, 20)); part(t + 13, "ide", "malaise", 18); dire(t + 18, "contagion"); }],
    climatisation: [1.5, 0, heure(11, 19) && sais === "chaud", (t) => { dire(t, "climatisation"); panne(t + 2, "labo", 14); sonne(t + 3, "Contrôler la tension"); sonne(t + 5, "Contrôler la tension"); part(t + 8, "br", "malaise", 10); }],
    alarme: [1.5, 0, heure(9, 18), (t) => { dire(t, "alarme"); panne(t + .3, "asc", 7, true); sonne(t + 1, "Rassurer un patient"); sonne(t + 2, "Rassurer un patient"); etage(t + 3, "famille"); }],
    parking: [1, 0, !L || !!L.n.mater, (t) => { dire(t, "parking"); evs.push({ t: t + .4, k: "birth", i: who({ age: 22 + Math.round(16 * r()), f: true, grav: 3, motif: 45, fe: 1, fr: 1 }) }, { t: t + 4, k: "renfort", role: "ide" }); }],
    celluleLits: [2, 1, true, (t) => { evs.push({ t, k: "lits", m: 17 }); dire(t + 9, "celluleLits"); if (heure(9, 20)) for (let k = 0; k < 3; k++) evs.push({ t: t + 13 + k * 2, k: "sortie", u: r() }); }],
    fausseAlerte: [1.5, 0, true, (t) => { dire(t, "carambolage", 6); arrive(t + 6, true, ed(true, 19)); arrive(t + 9, true, ed(true, 19)); dire(t + 11, "fausseAlerte"); }],
  };
  for (const k in SUITES) { const [p0, rg, si, f] = SUITES[k]; if (si && rg <= rang) PAQUET.push([p0, rg, f]); }
  if (!guide) {
    const m = Math.round((N.inc ?? A.inc) * (taille === "petit" ? .8 : 1)), larg = (D * .78 - 6) / Math.max(1, m); for (let k = 0; k < m && PAQUET.length; k++) { let u = r() * PAQUET.reduce((a, z) => a + z[0], 0), j = 0; while (j < PAQUET.length - 1 && (u -= PAQUET[j][0]) > 0) j++; PAQUET.splice(j, 1)[0][2](6 + (k + r()) * larg); }
    if (C.vague) vague(D * entre(.14, .3), C.vague); if (C.panne) panne(D * entre(.08, .3), C.panne, 26); if (C.coupure) evs.push({ t: D * entre(.2, .5), k: "coupure", m: entre(4, 7) }); if (C.lits) evs.push({ t: D * entre(.05, .15), k: "lits", m: entre(28, 40) }); if (C.smur && gros) part(D * entre(.08, .2), "doc", "smur", 28); if (C.graves) for (let k = 0; k < C.graves; k++) grave(D * entre(.1, .7), pick([3, 14, 7, 15]), 3 + (r() < .4));
    if (C.etage) for (let k = 0; k < C.etage; k++) etage(D * (k + r()) / C.etage * .85 + 2, pick(["famille", "chute", "avis", "fugue"]));
    if (Q?.graves) for (let k = 0; k < Q.graves; k++) if (rl() < .7) grave(D * entre(.15, .7), un_([19, 18, 8, 49]), 3 + (r() < .5)); if (Q?.etages && rl() < .75) etage(D * entre(.1, .8), un_(Q.etages));
  }
  // La toute première garde : quatre patients, un par métier (des résultats à rendre, une radio, un tri), puis une urgence vitale ; les autres attendent qu'on ait appris.
  if (N.seule) {
    for (const e of evs) if (e.t < N.seule) e.t = N.seule + e.t * .5; const eleve = (amb, m, o) => who({ ...draw(r, amb, m), bio: false, ecg: false, radio: false, scan: false, hosp: false, reo: false, avis: false, uTri: .9, fe: 1, fr: 1, patience: Infinity, ...o });
    evs.push({ t: .05, k: "deja", st: 2, i: eleve(false, 24, { grav: 1, age: 29, bio: true }) }, { t: .1, k: "deja", st: 1, i: eleve(false, 18, { grav: 2, age: 47, radio: true }) }, { t: .2, k: "walk", i: eleve(false, 9, { grav: 2, age: 34, radio: true }) }, { t: 7, k: "amb", i: eleve(true, 15, { grav: 4, age: 61, hosp: true, bio: true }) });
  }
  const ranger = () => { for (let k = evs.length - 1; k >= 0; k--) if (evs[k].t > D - 2) evs.splice(k, 1); for (const e of evs) if (e.i) { e.i.h = heureA(e.t); e.i.sais = sais; } evs.sort((a, b) => a.t - b.t); }; ranger();

  /* ---------- L'équipe, et ceux qui sont déjà dans les étages ---------- */
  const staff = [], noms = Object.fromEntries(Object.entries(PRENOMS_EQUIPE).map(([k, l]) => [k, melange(l)])), un = (role) => { const [nom, f] = noms[role].shift(); return { role, nom, f: !!f, seed: 3 + staff.length * 17.3 + (seed % 97) }; };
  for (const [j, role] of ["doc", "ide", "br", "ash"].entries()) for (let k = 0, m = L ? Math.max(role === "ide" && C.minus ? 2 : 1, moi[j] - (nuit && role === "ide" && moi[1] > 3 ? 1 : 0) - (moi[j] > 1 && C.minus?.[role] || 0)) : N[role]; k < m; k++) staff.push(un(role));
  // Au-delà d'une douzaine de personnes à diriger, Pouls garde les agents, puis les brancardiers.
  const seul = [...N.seul]; for (const role of ["ash", "br"]) if (staff.filter((s) => !seul.includes(s.role)).length > EQUIPE_MAX && !seul.includes(role)) seul.push(role);
  for (const e of evs) if (e.k === "renfort") { e.qui = un(e.role); e.qui.seed += 331; }
  const inn = Array.from({ length: 60 }, (_, k) => ({ u: r(), i: who({ age: 25 + Math.round(65 * r()), f: r() < .5, grav: r() < .8 ? 1 : 2, motif: pick([5, 7, 4, 22, 24, 6]), fe: 1, fr: 1 }) }));
  // Ceux des étages ressemblent à l'hôpital : des enfants en pédiatrie, de jeunes mères en maternité, des anciens en gériatrie.
  if (L) { const lit = (k, age, f, motif) => { const n = Array.from({ length: 24 }, () => ({ u: rl(), i: who({ age: age[0] + Math.round((age[1] - age[0]) * rl()), f: f ?? rl() < .5, grav: 1, motif: un_(motif), fe: 1, fr: 1 }) })); inn[k] = n; }; lit("pedia", [2, 14], null, [5, 20, 26, 9]); lit("mater", [20, 41], true, [2]); lit("psy", [18, 74], null, [21]); lit("geria", [76, 97], null, [4, 22, 7]); }
  const g = { seed, niveau, lieu: L, profil: L?.profil || null, taille, affluence, duree: D, scenario: sc, start, evs, staff, inn, seul };
  // Un événement rare s'ajoute en dernier, avec ses propres tirages : la garde de base, elle, ne bouge pas.
  const cle = guide ? null : evenementDe(seed, { sc, C, sais, h: H0, gros, scans: L?.n.scan || 0, panneScan: evs.some((e) => e.k === "panne" && e.mod === "scan") }, evt);
  if (cle) { r = rl = rng(seed * 7451 + 83); sais = EVENEMENTS[cle].saison || sais; g.evenement = { cle, ...jouerEvenement(cle, r, { ed, arrive, dire, sonne, part, D, taille: T.ed, ides: staff.filter((s) => s.role === "ide").length, panne: (t, mod, m) => evs.push({ t, k: "panne", mod, m }) }) }; ranger(); }
  const vol = guide ? null : helicoDe(g, evt); if (vol) vol.helico = true; varier(evs.filter((e) => e.i?.patience != null).map((e) => e.i)); return g;
};
export { MOTIFS, TRAUMA, SCENARIOS };
