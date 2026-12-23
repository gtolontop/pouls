// Votre hôpital : un hôpital à la taille que l'on indique, trois heures d'arrivées, et les mêmes patients soignés deux fois. Une fois par une
// équipe qui prend toujours la tâche la plus ancienne (file), une fois par la même équipe conduite par Pouls. Ce fichier ne dessine rien : la
// page (votre-hopital.js) s'en sert dans des travailleurs (mesure-worker.js), le jeu pour ouvrir cet hôpital, art/mesure.mjs pour vérifier.
//
// Le moteur et Pouls sont ceux du jeu, sans un réglage de plus. Ce qui change : la taille, et l'absence d'incident.
import { draw } from "../hero/engine.js";
import { P } from "../hero/data.js";
import { build, layout, rng } from "./hopital.js";
import { lieuDe } from "./profils.js";
import { contexte, appliquerContexte, adulteDe } from "./contexte.js";
import { tirer, WARD } from "./garde.js";
import { createSim } from "./moteur.js";
import { pouls, file } from "./pouls.js";
import { NOMS_FAMILLE, PRENOMS_ENFANTS, PRENOMS_EQUIPE } from "./textes.js";

/** Ce que l'on demande, et entre quelles bornes. Au plus large, l'enquête de 2023 : 287 passages et 13 médecins (art/hopitaux.md). */
export const CHAMPS = { visites: [10, 300], box: [2, 30], doc: [1, 13], ide: [1, 20], br: [1, 8] };
// Par tranche de passages : l'équipe présente, puis les salles. Médecins et infirmiers : la médiane à 18 heures, enquête Urgences 2023, volet
// structure (art/hopitaux.md, S2). Brancardiers, agents et salles : des hypothèses.
const TRANCHES = [
  [40, { doc: 1, ide: 2, br: 1, ash: 1 }, "bourg", { radio: 2, scan: 1, irm: 0, dechoc: 1, tri: 1, table: 1, med: 2, chir: 1, geria: 1, cardio: 0, rea: 0, pedia: 0, mater: 0 }],
  [80, { doc: 2, ide: 4, br: 2, ash: 1 }, "ville", { radio: 2, scan: 1, irm: 1, dechoc: 1, tri: 1, table: 2, med: 2, chir: 1, geria: 1, cardio: 1, rea: 1, pedia: 1, mater: 1 }],
  [120, { doc: 3, ide: 6, br: 2, ash: 2 }, "ville", { radio: 3, scan: 1, irm: 1, dechoc: 1, tri: 1, table: 2, med: 3, chir: 2, geria: 1, cardio: 1, rea: 1, pedia: 1, mater: 1 }],
  [180, { doc: 4, ide: 9, br: 3, ash: 2 }, "grandch", { radio: 4, scan: 2, irm: 1, dechoc: 2, tri: 2, table: 3, med: 4, chir: 2, geria: 2, cardio: 1, rea: 1, pedia: 1, mater: 1 }],
  [Infinity, { doc: 6, ide: 11, br: 4, ash: 3 }, "chu", { radio: 6, scan: 3, irm: 2, dechoc: 2, tri: 2, table: 4, med: 5, chir: 3, geria: 2, cardio: 2, rea: 2, pedia: 2, mater: 1 }],
];
const borne = (k, v) => Math.max(CHAMPS[k][0], Math.min(CHAMPS[k][1], Math.round(v))), tranche = (visites) => TRANCHES.find(([m]) => visites <= m);
/** Ce que l'on propose pour tant de passages. Le nombre de box n'est publié nulle part : un pour huit passages, une hypothèse. */
export const habituel = (visites) => { const e = tranche(visites)[1]; return { box: borne("box", Math.max(3, visites / 8)), doc: e.doc, ide: e.ide, br: e.br }; };
/** Ce que l'on suppose du reste : agents, déchocages, imagerie, étages. */
export const suppose = (visites) => { const [, e, , n] = tranche(visites); return { ash: e.ash, sauv: 2 * n.dechoc, tri: 2 * n.tri, radio: n.radio, scan: n.scan, irm: n.irm, lits: 3 * (n.med + n.chir + n.cardio + n.rea + n.mater) + 2 * (n.geria + n.pedia) }; };
/** Des valeurs entières, dans les bornes ; null si l'une manque ou sort. */
export const valider = (o) => { const v = {}; for (const k in CHAMPS) { const x = Number(o[k]); if (o[k] === "" || o[k] == null || !Number.isInteger(x) || x < CHAMPS[k][0] || x > CHAMPS[k][1]) return null; v[k] = x; } return v; };

/** Ses salles : le bon nombre de box, au box près (batir retire ceux de trop). */
const lieu = (seed, v) => {
  const [, , profil, n] = tranche(v.visites), L = lieuDe(seed, profil), fois = (id, k) => Array(k).fill(id), u = Math.ceil(v.box / 3), m = { ...L.n, ...n, urg: u, reveil: Math.max(1, n.table >> 1), psy: 0, dialyse: 0, onco: 0, consult: 0, kine: 0, poste: v.visites > 120 ? 2 : 1, pause: 1 };
  const rest = ["labo", "pharma", ...fois("bloc", m.table >> 1), ...fois("blocS", m.table & 1), ...["radio", "scan", "irm", "reveil", "rea", "cardio", "chir", "med", "geria", "pedia", "mater", "poste", "pause"].flatMap((k) => fois(k, m[k]))];
  return { ...L, nom: "Votre hôpital", n: m, near: ["logis", ...Array.from({ length: u }, (_, i) => "urg" + "ABCD"[i % 4]), ...fois("dechoc", m.dechoc), ...fois("tri", m.tri - 1)], rest, plus: [0, 160], mesure: v };
};
/** Bâtit l'hôpital d'une garde sur mesure. À refaire pour chaque partie : le moteur écrit dessus. */
export const batir = (g) => { const H = build(g.seed, layout(g.seed, g.lieu)); let trop = H.of("box").length - g.lieu.mesure.box; for (let i = H.places.length - 1; i >= 0 && trop > 0; i--) if (H.places[i].kind === "box") { H.places.splice(i, 1); trop--; } return H; };

export const DUREE = 180, HEURES = [9, 16];      // trois heures, qui commencent entre 9 h et 16 h : la journée, quand arrivent près de deux patients sur trois
const SEJOUR = 50;                                // ce qu'un patient passe en box, en minutes de ce moteur : de quoi remplir le service à la première minute
/** Une garde : les arrivées suivent l'heure (hero/data.js), au hasard autour de leur moyenne. La même graine redonne les mêmes patients. */
export const garde = (seed, v, duree = DUREE) => {
  const L = lieu(seed, v), base = tirer(seed, "express", "ordinaire", L.profil, false), r = rng(seed * 7877 + 101), pick = (l) => l[Math.floor(r() * l.length)], start = (HEURES[0] + Math.floor(r() * (HEURES[1] - HEURES[0] + 1))) * 60, evs = [], h = (t) => ((start + t) / 60) % 24;
  // Le même habillage d'un patient que dans une garde du jeu : son nom, son contexte, le service où il irait.
  const qui = (amb, t, o = {}) => { let i; do i = { ...draw(r, amb), ...o }; while (i.motif === 37 || i.motif === 35); i.nom = i.age < 15 ? pick(PRENOMS_ENFANTS)[i.f ? 1 : 0] : `${i.f ? "Mme" : "M."} ${pick(NOMS_FAMILLE)}`; i.seed = r() * 1000; const ad = adulteDe(i, false); if (ad) i.adulte = ad; if (i.age < 2) i.porte = true; appliquerContexte(i, contexte(i, amb, false), false); i.surg = i.hosp && ([2, 9, 18, 19, 4, 29, 31, 33, 45, 47].includes(i.motif) ? r() < .6 : false); i.ward = i.age < 15 ? "pedia" : i.grav === 4 ? "rea" : WARD[i.motif] || "med"; i.irm = i.scan && [11, 14, 16, 48].includes(i.motif) && r() < .7; i.dit = r(); i.h = h(t); i.sais = ""; return i; };
  const debit = (t) => v.visites * P.HOURS[Math.floor(h(t))] / 100 / 60, suites = (i) => { const a = r(), b = r(); if (i.grav > 1 && i.grav < 4 && a < .17) i.agg = 9 + 26 * b; return i; };      // un sur six s'aggrave s'il attend trop, comme dans le jeu
  // Ceux qui sont déjà en box : autant qu'il en passe en un séjour, jamais plus que de box.
  const deja = Math.min(v.box, Math.round(debit(0) * SEJOUR)); for (let k = 0; k < deja; k++) { const i = qui(false, 0), st = k % 4; i.grav = Math.min(3, i.grav); if (st === 1 && !i.scan) i.radio = 1; if (st === 2) i.bio = 1; evs.push({ t: .05 + k * .1, k: "deja", st, i }); }
  for (let t = 0; ;) { t -= Math.log(1 - r()) / debit(t); if (t >= duree) break; const amb = r() < P.AMB; evs.push({ t, k: amb ? "amb" : "walk", i: suites(qui(amb, t)) }); }
  // Dans les étages, on sort aussi : des lits se libèrent au rythme où l'on hospitalise.
  for (let t = 0; ;) { t -= Math.log(1 - r()) / (debit(t) * .16); if (t >= duree) break; evs.push({ t, k: "sortie", u: r() }); }
  evs.sort((a, b) => a.t - b.t);
  const staff = [], pris = {}; for (const [role, m] of [["doc", v.doc], ["ide", v.ide], ["br", v.br], ["ash", suppose(v.visites).ash]]) for (let k = 0; k < m; k++) { const l = PRENOMS_EQUIPE[role], j = (pris[role] ??= Math.floor(r() * l.length)) + k, [nom, f] = l[j % l.length]; staff.push({ role, nom, f: !!f, seed: 3 + staff.length * 17.3 + (seed % 97) }); }
  const seul = ["ash", "br"]; if (v.doc + v.ide > 12) seul.push("ide");      // au plus une douzaine de personnes à diriger, pour le joueur
  return { ...base, seed, niveau: "mesure", lieu: L, profil: null, taille: "moyen", affluence: "soutenue", duree, start, evs, staff, seul };
};

const SORTIE = 240;      // après la dernière arrivée, on attend que tout le monde soit sorti, quatre heures au plus
/** Joue la garde jusqu'à la sortie du dernier patient, et compte. Les heures s'entendent en heures ; l'attente, en minutes par patient. */
export const jouer = (g, regle) => {
  const S = createSim(g, batir(g)), PAS = .5; S.policy = regle; let t = 0, brancard = 0; const miens = () => S.pts.filter((p) => !p.old);
  for (;;) { S.advance((t += PAS)); let reste = 0; for (const p of S.pts) if (!p.old) { if (p.cart && !p.cart.wheel) brancard += PAS; if (!p.end) reste++; } if (t >= g.duree + SORTIE || (t >= g.duree && !reste && !S.open.length && S.staff.every((s) => !s.cur))) break; }
  const c = S.score(), l = miens(), m = { soin: 0, route: 0, attend: 0 }, K = { act: "soin", walk: "route", wait: "attend" }; for (const s of S.staff) if (s.role !== "ash") for (const q of s.log) if (K[q.k]) m[K[q.k]] += (q.t1 ?? S.now) - q.t0;
  const par = {}; for (const s of S.staff) for (const q of s.log) if (K[q.k]) par[s.role] = (par[s.role] || 0) + ((q.t1 ?? S.now) - q.t0) / 60;
  return { n: l.length, attente: l.reduce((a, p) => a + p.wait, 0) / Math.max(1, l.length), passage: l.reduce((a, p) => a + (p.end ?? S.now) - p.c0, 0) / Math.max(1, l.length), brancard: brancard / 60, soin: m.soin / 60, route: m.route / 60, attend: m.attend / 60, par, retard: c.late, partis: c.psa, aggraves: c.worse, reste: l.filter((p) => !p.end).length, fin: S.now };
};
/** Une garde, des deux façons. */
export const comparer = (seed, v) => { const g = garde(seed, v); return { seed, start: g.start, sans: jouer(g, file), avec: jouer(g, pouls()) }; };

/* ---------- Ce que l'on en dit ---------- */
/** Les graines : toujours les mêmes, pour que les mêmes nombres donnent le même résultat. Aucune n'a servi à régler Pouls (art/reglage.mjs : 50000 à 53000). */
export const GARDES = 60, ASSEZ = 20, GRAINE = 810001;
export const quantile = (a, u) => { const l = [...a].sort((x, y) => x - y); return l.length ? l[Math.round(u * (l.length - 1))] : 0; };
/**
 * Les moyennes et leur étendue. L'attente est rapportée à tous les patients, toutes gardes confondues ; se : l'erreur type du gain (un rapport de
 * deux sommes, garde par garde). verdict : « nul » si le gain ne dépasse pas une minute ou se confond avec le hasard, « moins » si Pouls fait pire.
 */
export const resumer = (R) => {
  const N = R.length, s = (f) => R.reduce((a, r) => a + f(r), 0), P_ = Math.max(1, s((r) => r.sans.n)), pese = (c, k) => s((r) => r[c][k] * r[c].n) / P_, moy = (c, k) => s((r) => r[c][k]) / N, cote = (c) => ({ attente: pese(c, "attente"), passage: pese(c, "passage"), ...Object.fromEntries(["brancard", "soin", "route", "attend", "retard", "partis", "aggraves", "reste"].map((k) => [k, moy(c, k)])) });
  const sans = cote("sans"), avec = cote("avec"), gain = sans.attente - avec.attente, d = R.filter((r) => r.sans.n).map((r) => r.sans.attente - r.avec.attente), se = Math.sqrt(s((r) => ((r.sans.attente - r.avec.attente - gain) * r.sans.n) ** 2) / Math.max(1, N * (N - 1))) / (P_ / N), eq = (r) => ["soin", "route", "attend"].reduce((a, k) => a + r.sans[k] - r.avec[k], 0), et = (l) => [quantile(l, .1), quantile(l, .9)], par = {}; for (const k of ["doc", "ide", "br"]) par[k] = s((r) => (r.sans.par[k] || 0) - (r.avec.par[k] || 0)) / N;
  return { gardes: N, patients: P_ / N, sans, avec, gain, se, etendue: et(d), points: R.filter((r) => r.sans.n).map((r) => [r.sans.attente, r.avec.attente]), mieux: d.filter((x) => x > .05).length, pire: d.filter((x) => x < -.05).length, compte: d.length, brancard: sans.brancard - avec.brancard, brancardE: et(R.map((r) => r.sans.brancard - r.avec.brancard)), equipe: par.doc + par.ide + par.br, equipeE: et(R.map(eq)), par, deborde: (sans.partis + sans.reste) * N > .15 * P_, verdict: gain < -1 && -gain > 1.96 * se ? "moins" : gain < 1 || gain < 1.96 * se ? "nul" : "gain" };
};
