// Pourquoi Pouls a choisi ce patient : une phrase par décision, tirée des termes qui l'ont faite.
//
// pouls.js classe les envois possibles par une valeur (un produit : gravité, geste, délai, attente, trajet...), puis déroule la suite pour les
// premiers (prevoir.js). Ici on refait ce produit terme à terme, pour l'envoi retenu et pour le meilleur envoi vers une autre tâche : le terme
// qui les sépare le plus est la raison. Si la suite déroulée a changé l'ordre, on dit que c'est elle. Rien n'est lu que Pouls ne lise déjà, et
// rien n'est écrit dans la garde : la même partie, racontée ou non, donne les mêmes ordres (art/pourquoi.mjs).
import { POIDS, LIMITE, gravVue } from "./moteur.js";
import { K, gravDe, poidsDe, presse, reste, valeur } from "./pouls.js";

const dits = new WeakMap(), ln = Math.log, NB = "\u00a0", enBox = (q) => q && (q.kind === "box" || q.kind === "sauv"), prenom = (s) => s.nom.split(" ")[0], min = (m) => (m < 1 ? `moins d'une${NB}minute` : `${Math.round(m)}${NB}min`), n_ = (n, un, des) => `${n} ${n > 1 ? des : un}`;
const nomme = (T) => (T.p ? T.p.nom : T.kind === "clean" ? "une place à désinfecter" : "un sol à nettoyer"), attendent = (S, T) => S.needs.filter((n) => (n.kind === "box" && enBox(T.place)) || (n.kind === "lit" && T.place?.ward));
/** Les termes de la valeur, en logarithmes : leur somme est celle de pouls.js. c : le trajet, ou l'attente du poste, en minutes. */
export const termes = (S, { s, q: T, c }, k = K) => {
  const t = { gravite: 0, geste: 0, delai: 0, collegue: 0, box: 0, attente: ln(1 + k.age * (S.now - T.t0)), temps: -k.spt * ln(k.c0 + c + k.dur * T.est) };
  if (T.kind === "clean" || T.kind === "spill") { t.geste = ln(valeur(S, T, k)) - t.attente; return t; }
  t.gravite = ln(POIDS[gravDe(T.p)]); t.geste = ln(poidsDe(T.kind, k, gravDe(T.p), T.p.old) * (T.p.act ? k.deja : 1)); t.delai = ln(presse(T.p, T, S.now, k)); if (T.mate?.state === "wait") t.collegue = ln(k.mate);
  if (enBox(T.place)) t.box = ln(valeur(S, T, k)) - t.gravite - t.geste - t.delai - t.collegue - t.attente; return t;
};
// Ce que chaque geste débloque : la raison de son poids.
const GESTE = { soin: (T) => (enBox(T.place) ? "ce soin est le dernier avant que son box se libère" : "ce soin est tout ce qui lui manque"), back: () => "le ramener rend la salle d'examen au suivant", syn: () => "ses résultats sont là, il n'attend plus que le médecin", exam: () => "tant qu'un médecin ne l'a pas vu, rien n'avance pour lui", bilan: () => "ses analyses ne partiront qu'après ce geste", tri: () => "avant le tri, personne ne sait si c'est grave", lit: () => "une fois installé dans son lit, il ne dépend plus des urgences", move: () => "son examen ou son lit est prêt, il ne manque que le trajet" };
const DIRE = {
  gravite: (S, a, b) => (!gravVue(a.q.p) ? "pas encore trié, il compte comme un cas courant, et l'autre choix est moins grave" : b.q.p ? (gravVue(b.q.p) ? `son état est plus grave que celui ${de(b.q.p.nom)}` : `son état est grave, celui ${de(b.q.p.nom)} n'est pas encore connu`) : "son état est grave"),
  geste: (S, { q: T }) => {
    if (T.kind === "clean") { const n = attendent(S, T).length, quoi = enBox(T.place) ? "un box" : "un lit"; return n ? `${n_(n, "patient attend", "patients attendent")} ${quoi}, et celui-ci est à désinfecter` : `il faut ${quoi} prêt pour le prochain patient`; }
    return T.kind === "spill" ? "le sol est à nettoyer, et rien d'autre n'est plus pressé" : GESTE[T.kind]?.(T) || "ce geste compte plus que les autres tâches ouvertes";
  },
  delai: (S, { q: T }) => { const p = T.p, m = S.now - (p.gT ?? p.c0), l = LIMITE[gravDe(p)]; return m > l ? `il a dépassé le délai où son état risque de s'aggraver (${l}${NB}min)` : `il approche du délai où son état risque de s'aggraver (${Math.round(m)}${NB}min sur ${l})`; },
  collegue: (S, { q: T }) => `${T.mate.by ? prenom(T.mate.by) : "un collègue"} l'attend déjà sur place, et il faut être deux`,
  box: (S) => { const n = S.needs.filter((q) => q.kind === "box").length; return `le faire avancer libère son box plus tôt, et ${n_(n, "patient en attend", "patients en attendent")} un`; },
  attente: (S, { q: T }, b) => `cette tâche attend depuis ${min(S.now - T.t0)}, celle ${de(nomme(b.q))} depuis ${min(S.now - b.q.t0)}`,
  trajet: (S, a, b) => `${prenom(a.s)} peut commencer dans ${min(a.c)}, contre ${min(b.c)} pour ${nomme(b.q)}`,
  duree: (S, a, b) => `c'est plus court, ${min(a.q.est)} environ contre ${min(b.q.est)} pour ${nomme(b.q)}`,
};
const de = (n) => (/^[AEIOUÉÈH]/i.test(n) ? "d'" : "de ") + n;
/** Le terme qui sépare le plus l'envoi a de l'envoi b. Le temps se partage entre le trajet et le geste. */
export const cle = (S, a, b, k = K) => { const x = termes(S, a, k), y = termes(S, b, k), d = {}; for (const i in x) if (i !== "temps") d[i] = x[i] - y[i]; const f = (c, e) => ln(k.c0 + c + k.dur * e); d.trajet = k.spt * (f(b.c, a.q.est) - f(a.c, a.q.est)); d.duree = k.spt * (f(b.c, b.q.est) - f(b.c, a.q.est)); return Object.keys(d).reduce((m, i) => (d[i] > d[m] ? i : m)); };
const phrase = (S, d) => {
  if (d.quand === "vitale") return `chaque minute compte, et ${prenom(d.s)} peut y être dans ${min(S.travel(S.pos(d.s), d.T))}${d.coupe ? ", quitte à laisser un soin qui peut attendre" : ""}`;
  if (d.quand === "echange") return `en échangeant leurs trajets, ${prenom(d.a)} et ${prenom(d.b)} marchent ${min(d.gain)} de moins`;
  if (d.quand === "relais") return `${prenom(d.s)} est libre et peut y être dans ${min(S.travel(S.pos(d.s), d.T))}, au lieu de ${min(d.a.mv.t1 - S.now)} pour ${prenom(d.a)}`;
  if (d.quand === "detour") return `${prenom(d.s)} était en route pour ${nomme(d.s.cur)} ; d'après la suite simulée, passer ici d'abord fait moins attendre`;
  const { l, b } = d, autre = l.find((x) => x.q !== b.q); if (!autre) return `c'est la seule tâche à prendre pour ${{ doc: "un médecin", ide: "un infirmier", br: "un brancardier", ash: "l'entretien" }[b.q.role]}`;
  if (l[0].q !== b.q) return `${nomme(l[0].q)} semblait passer avant, mais d'après la suite simulée, commencer ici fait moins attendre`;
  return DIRE[cle(S, b, autre)](S, b, autre);
};
const accorde = (t, p) => (p?.info.f ? t.replace(/^il /, "elle ").replace(/^le (?=faire|ramener)/, "la ").replace(/, il n'attend/, ", elle n'attend").replace("installé dans", "installée dans").replace(", il ne dépend", ", elle ne dépend").replace("pas encore trié, il", "pas encore triée, elle").replace("ne l'a pas vu,", "ne l'a pas vue,") : t);
/** Fait raconter ses décisions au Pouls de cette garde. À appeler avant de lui donner la main. */
export const raconter = (S) => { S.raconte = (d) => { const T = d.T || d.b.q; dits.set(T, { s: d.s || d.b.s, d: d.quand, mot: accorde(phrase(S, d), T.p) }); }; return S; };
/** La raison de l'envoi en cours vers cette tâche, ou rien si ce n'est pas Pouls qui l'a décidé. */
export const raisonDe = (T) => { const r = T && dits.get(T); return r && T.by === r.s ? r.mot : ""; };
