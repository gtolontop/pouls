// Rejouer une garde : la règle à battre et Pouls sur les mêmes patients, puis ce qu'ont coûté les ordres du joueur. Rien n'est estimé : pour savoir ce qu'a
// coûté un quart d'heure, on rejoue vos ordres jusque-là, puis on laisse Pouls finir la garde.
//
// Tout cela se calcule dans un travailleur (rejeu-worker.js), pendant que vous jouez : l'image n'attend jamais. Sans lui, la page le fait elle-même, par petites tranches.
import { rejouer } from "./moteur.js";
import { pouls, valeur, K, fileMain } from "./pouls.js";
import { build, layout } from "./hopital.js";
import { batir } from "./mesure.js";
import { mots, bas } from "./textes.js";
import { raconter, raisonDe } from "./pourquoi.js";

/** L'hôpital d'une garde : son plan dépend de la graine et du profil tiré avec elle. */
export const hopital = (g) => (g.lieu?.mesure ? batir(g) : build(g.seed, layout(g.seed, g.lieu || g.taille)));

const INF = { tri: "trier", bilan: "installer", exam: "examiner", rea: "réanimer", syn: "donner ses résultats à", soin: "soigner", move: "emmener", back: "ramener", bloc: "confier au bloc", lit: "installer", bell: "répondre à", arret: "réanimer", nais: "accoucher", plug: "installer", unplug: "libérer", consult: "recevoir", kine: "emmener" };
// Les gestes qui ont leur propre nom : la phrase, avec le patient dedans. Les autres se disent « … de Mme Blanc ».
const DIRE = { "Répondre à la sonnette": "répondre à {n}", "Aider à se lever": "aider {n} à se lever", "Refaire un pansement": "refaire le pansement {d}", "Rassurer un patient": "rassurer {n}", "Donner le traitement": "donner son traitement à {n}", "Aider au repas": "aider {n} à manger", "Relever un patient": "relever {n}", "Examiner après une chute": "examiner {n} après sa chute", "Raccompagner un patient": "raccompagner {n}", "Calmer un patient": "calmer {n}", "Transmettre au bloc": "transmettre {n} au bloc", "Commencer le traitement": "commencer le traitement {d}", "Parler à la famille": "parler à la famille {d}", "Donner un avis": "donner un avis pour {n}", "Lire un électrocardiogramme": "lire l'électrocardiogramme {d}", "Relire un scanner": "relire le scanner {d}" };
const de = (n) => (/^[AEIOUÉÈH]/.test(n) ? "d'" : "de ") + n;
// Pour chiffrer un quart d'heure, il faut finir la garde des dizaines de fois : Pouls y réfléchit un peu moins longtemps, toujours le même temps.
const VITE = { ...K, tirages: 3, essais: 4, vire: 0 };

/** L'attente moyenne minute par minute, quand Pouls tient la garde ; ou, regle, quand on suit « premier arrivé, premier servi » à la main. avancer(ms) : la suite, sans bloquer l'image plus que cela ; sans argument, jusqu'au bout. */
export const fantome = (garde, H, regle = false) => { const S = rejouer(garde, H, [], { until: 0, auto: regle ? fileMain(garde.seul) : pouls() }), c = [0]; let n = 0; return { S, c, avancer: (ms = Infinity) => { const f = performance.now() + ms; while (c.length <= garde.duree) { S.advance(++n / 20); if (n % 20 === 0) c.push(S.score().wait); if (performance.now() > f) return false; } return true; } }; };
/** Ce qu'ont coûté vos ordres, par douzième de garde (un quart d'heure sur trois heures), en minutes d'attente par patient. Un générateur : la page respire entre deux. */
export function* tranches(garde, H, cmds, seul) {
  const PAS = garde.duree / 12, auto = seul.length ? pouls(seul) : null, V = []; for (let T = 0; T <= garde.duree; T += PAS) { V.push(rejouer(garde, H, cmds, { T0: T, policy: pouls(null, VITE), auto }).score().wait); yield V.length / 13; }
  const l = V.slice(1).map((v, i) => ({ a: i * PAS, b: (i + 1) * PAS, d: v - V[i], v: V[i] })), vu = new Set(), fins = []; if (!cmds.length && !seul.length) return { l, fins };
  // Les trois pires tranches : on y cherche l'instant précis, puis ce que Pouls ordonnait là où vous en étiez.
  const U = rejouer(garde, H, cmds, { auto }), sort = new Map([...U.done, ...U.open].map((T) => [T.key, { go: T.t1 ?? T.go ?? null, by: T.by?.id ?? null, nom: T.by?.nom }])), libre = U.staff.map((s) => s.log.map((g) => [g.k, g.t0, g.t1 ?? garde.duree]));
  for (const q of l.filter((z) => z.d > .15).sort((x, y) => y.d - x.d).slice(0, 5)) { if (fins.length === 3) break; const f = instant(garde, H, cmds, auto, q, sort, libre, vu); if (f) { vu.add(f.key); fins.push(f); } yield 1; }
  return { l, fins: fins.sort((x, y) => y.d - x.d) };
}
const instant = (garde, H, cmds, auto, q, vous, libre, vu) => {
  const u6 = (q.b - q.a) / 6; let p = q.v, best = null; for (let t = q.a + u6; t <= q.b + .01; t += u6) { const v = rejouer(garde, H, cmds, { T0: t, policy: pouls(null, VITE), auto }).score().wait; if (!best || v - p > best.d) best = { t: t - u6, d: v - p }; p = v; }
  const S = rejouer(garde, H, cmds, { until: best.t, auto }), n = S.cmds.length; raconter(S).policy = pouls(); let l = []; for (let k = 0; k < 12 && !l.length; k++) {
    l = S.cmds.slice(n).filter((c) => c.k === "a" && !vu.has(c.key) && !garde.seul.includes(c.T.role)).map((c) => { const u = vous.get(c.key) || { go: null, by: null }; return { c, u, x: valeur(S, c.T) }; }).filter(({ c, u }) => u.by !== c.s || u.go == null || u.go - c.t > 2.5 + S.travel(c.S.at, c.T)); if (!l.length) S.advance(S.now + .25);
  }
  if (!l.length) return null; const { c, u } = l.sort((a, b) => b.x - a.x)[0], T = c.T; c.trajet = S.travel(S.pos(c.S), T); const g = libre[c.s].find(([, a, b]) => c.t >= a && c.t < b);
  return { t: c.t, d: q.d, key: c.key, s: c.s, by: u.by, texte: phrase(c, u, g?.[0] === "idle") };
};
const lieu = (n) => { const m = n.match(/^(.+), lit (\d)$/); if (m) return `le lit ${m[2]} en ${m[1].toLowerCase()}`; const b = n.toLowerCase(); return /^(box|bloc)/.test(b) ? "le " + b : /^réveil/.test(b) ? "la place de " + b : "la salle de " + b; };
const court = (n) => n.split(" ")[0];
/** Une tâche, en clair, après un verbe : « examiner Mme Blanc ». */
export const quoi = (T) => (T.p && T.nom ? mots(DIRE[T.nom] || bas(T.nom) + " {d}", T.p.info.f, { n: T.p.nom, d: de(T.p.nom) }) : T.p ? `${INF[T.kind]} ${T.p.nom}` : T.kind === "clean" ? `désinfecter ${lieu(T.place.name)}` : "nettoyer le sol");
const phrase = (c, u, libre) => {
  const acte = quoi(c.T), r = raisonDe(c.T);
  const n = u.go == null || !u.nom ? 0 : Math.round(u.go - c.t), vous = u.go == null ? "Personne n'y est allé." : !u.nom ? "Vous avez interrompu ce geste pour une urgence." : u.by === c.s ? `Vous, ${n} min plus tard.` : `Vous avez envoyé ${court(u.nom)}${n > 1 ? `, ${n} min plus tard` : ""}.`;
  return `Pouls envoyait ${court(c.S.nom)} ${acte}${r ? " : " + r : ""}. ${vous}${libre && n > 2 ? ` ${court(c.S.nom)} était libre.` : ""}`;
};

/* ---------- À côté ---------- */
/** D'une garde finie, ce que le bilan en montre : les totaux, et l'emploi du temps de chacun. */
export const releve = (S) => ({ now: S.now, score: S.score(), staff: S.staff.map((s) => ({ nom: s.nom, f: s.f, role: s.role, log: s.log.map(({ k, t0, t1, T }) => ({ k, t0, t1, T: T && { kind: T.kind, nom: T.nom, p: T.p && { nom: T.p.nom, info: { f: T.p.info.f } }, place: T.place && { name: T.place.name } } })) })) });
let ouvrier = null, dernier = null;      // null : pas encore appelé ; false : il n'y en a pas
const appeler = () => {
  if (ouvrier == null) try { ouvrier = new Worker(new URL("./rejeu-worker.js", import.meta.url), { type: "module" }); ouvrier.onmessage = ({ data }) => (data.panne ? (ouvrier = false) : dernier?.recoit(data)); ouvrier.onerror = () => { ouvrier = false; }; } catch { ouvrier = false; }
};
/** Les rejeux d'une garde. but, fant : la règle et Pouls, { c, S, avancer } comme fantome ; tranches(cmds) : comme le générateur du même nom. */
export const rejeux = (garde) => {
  const R = {}, la = () => ouvrier && dernier === R, ombre = (regle) => { let seul = null; const F = { c: [0], S: null, avancer: (ms) => { if (F.S) return true; if (la()) return false; seul ||= fantome(garde, hopital(garde), regle); const fini = seul.avancer(ms); F.c = seul.c; if (fini) F.S = seul.S; return fini; } }; return F; };
  let part = 0, compte = null; const id = (R.id = (dernier?.id || 0) + 1); R.but = ombre(true); R.fant = ombre(false); dernier = R; appeler();
  const envoyer = (m) => { try { ouvrier && ouvrier.postMessage({ id, ...m }); } catch { ouvrier = false; } };
  R.recoit = (d) => { if (d.id !== id) return; if (d.cle) { const F = R[d.cle]; F.c.push(...d.c); if (d.fin) F.S = { ...d.fin, score: () => d.fin.score }; } else if (d.compte) compte = d.compte; else part = d.part; };
  R.tranches = (cmds) => { if (la()) envoyer({ cmds: cmds.map(({ t, k, key, s, front, by, coupe }) => ({ t, k, key, s, front, by, coupe })) }); let g = null; return { next: () => (compte ? { done: true, value: compte } : la() ? { done: false, value: part } : (g ||= tranches(garde, hopital(garde), cmds, garde.seul)).next()) }; };
  envoyer({ garde }); return R;
};
