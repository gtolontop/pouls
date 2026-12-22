// Le bilan d'une garde : vous, puis Pouls, sur les mêmes patients aux mêmes minutes. Tout est rejoué par le moteur, rien n'est
// estimé : pour savoir ce qu'a coûté un quart d'heure, on rejoue vos ordres jusque-là, puis on laisse Pouls finir la garde.
import { rejouer, gravVue } from "./moteur.js";
import { pouls, valeur, K, fileMain } from "./pouls.js";
import { BILANS, REMARQUES, un, mots, bas } from "./textes.js";
import { METIER, svg } from "./icones.js";
import { VERBE } from "./vue.js";
const INF = { tri: "trier", bilan: "installer", exam: "examiner", rea: "réanimer", syn: "donner ses résultats à", soin: "soigner", move: "emmener", back: "ramener", bloc: "confier au bloc", lit: "installer", bell: "répondre à", arret: "réanimer", nais: "accoucher", plug: "brancher", unplug: "débrancher", consult: "recevoir", kine: "emmener" };
// Les gestes qui ont leur propre nom : la phrase, avec le patient dedans. Les autres se disent « … de Mme Blanc ».
const DIRE = { "Répondre à la sonnette": "répondre à {n}", "Aider à se lever": "aider {n} à se lever", "Refaire un pansement": "refaire le pansement {d}", "Rassurer un patient": "rassurer {n}", "Donner le traitement": "donner son traitement à {n}", "Aider au repas": "aider {n} à manger", "Relever un patient": "relever {n}", "Examiner après une chute": "examiner {n} après sa chute", "Raccompagner un patient": "raccompagner {n}", "Calmer un patient": "calmer {n}", "Transmettre au bloc": "transmettre {n} au bloc", "Commencer le traitement": "commencer le traitement {d}", "Parler à la famille": "parler à la famille {d}", "Donner un avis": "donner un avis pour {n}", "Lire un électrocardiogramme": "lire l'électrocardiogramme {d}", "Relire un scanner": "relire le scanner {d}" };
const de = (n) => (/^[AEIOUYÉÈH]/.test(n) ? "d'" : "de ") + n;
// Pour chiffrer un quart d'heure, il faut finir la garde des dizaines de fois : Pouls y réfléchit un peu moins longtemps, toujours le même temps.
const VITE = { ...K, tirages: 3, essais: 4, vire: 0 };

export const hm = (m) => { m = Math.floor(((m % 1440) + 1440) % 1440); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
export const min1 = (v) => (Math.abs(v) < 10 ? (Math.round(v * 10) / 10).toFixed(1).replace(".", ",").replace(",0", "") : String(Math.round(v)));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Qui fait mieux : d'abord le moins d'urgences vitales en retard, ensuite seulement le moins d'attente. 1 : a ; -1 : b ; 0 : pareil, à marge minutes près. */
export const mieux = (a, b, marge = .05) => (a.late !== b.late ? (a.late < b.late ? 1 : -1) : Math.abs(a.wait - b.wait) <= marge ? 0 : a.wait < b.wait ? 1 : -1);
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
  const S = rejouer(garde, H, cmds, { until: best.t, auto }), n = S.cmds.length; S.policy = pouls(); let l = []; for (let k = 0; k < 12 && !l.length; k++) {
    l = S.cmds.slice(n).filter((c) => c.k === "a" && !vu.has(c.key) && !garde.seul.includes(c.T.role)).map((c) => { const u = vous.get(c.key) || { go: null, by: null }; return { c, u, x: valeur(S, c.T) }; }).filter(({ c, u }) => u.by !== c.s || u.go == null || u.go - c.t > 2.5 + S.travel(c.S.at, c.T)); if (!l.length) S.advance(S.now + .25);
  }
  if (!l.length) return null; const { c, u } = l.sort((a, b) => b.x - a.x)[0], T = c.T; c.trajet = S.travel(S.pos(c.S), T); const g = libre[c.s].find(([, a, b]) => c.t >= a && c.t < b);
  return { t: c.t, d: q.d, key: c.key, s: c.s, by: u.by, texte: phrase(S, c, u, g?.[0] === "idle") };
};
const lieu = (n) => { const m = n.match(/^(.+), lit (\d)$/); if (m) return `le lit ${m[2]} en ${m[1].toLowerCase()}`; const b = n.toLowerCase(); return /^(box|bloc)/.test(b) ? "le " + b : /^réveil/.test(b) ? "la place de " + b : "la salle de " + b; };
const court = (n) => n.split(" ")[0];
/** Une tâche, en clair, après un verbe : « examiner Mme Blanc ». */
export const quoi = (T) => (T.p && T.nom ? mots(DIRE[T.nom] || bas(T.nom) + " {d}", T.p.info.f, { n: T.p.nom, d: de(T.p.nom) }) : T.p ? `${INF[T.kind]} ${T.p.nom}` : T.kind === "clean" ? `désinfecter ${lieu(T.place.name)}` : "nettoyer le sol");
const phrase = (S, c, u, libre) => {
  const T = c.T, p = T.p, box = S.needs.filter((n) => n.kind === "box").length, acte = quoi(T), w = Math.round(S.now - T.t0), pl = (n, a, b) => `${n} ${n > 1 ? b : a}`;
  const r = T.hurry || (p && gravVue(p) === 4) ? "chaque minute compte" : T.mate?.state === "wait" ? "un collègue attendait déjà sur place" : T.kind === "clean" && box ? `${pl(box, "patient attendait", "patients attendaient")} un box` : p && gravVue(p) === 3 ? "un cas grave" : box && T.place && /box|sauv/.test(T.place.kind || "") ? `son box devait servir à ${pl(box, "autre patient", "autres patients")}` : w > 8 ? `${p ? "qui attendait" : "à refaire"} depuis ${w} min` : c.trajet < 2 ? `${c.S.f ? "elle" : "il"} était à deux pas` : "";
  const n = u.go == null || !u.nom ? 0 : Math.round(u.go - c.t), vous = u.go == null ? "Personne n'y est allé." : !u.nom ? "Vous l'avez laissé en plan pour une urgence." : u.by === c.s ? `Vous, ${n} min plus tard.` : `Vous avez envoyé ${court(u.nom)}${n > 1 ? `, ${n} min plus tard` : ""}.`;
  return `Pouls envoyait ${court(c.S.nom)} ${acte}${r ? " : " + r : ""}. ${vous}${libre && n > 2 ? ` ${court(c.S.nom)} était libre.` : ""}`;
};
const parts = (S) => { const o = { walk: 0, act: 0, wait: 0, idle: 0 }; let n = 0; for (const s of S.staff) for (const g of s.log) { if (g.k === "off") continue; const d = (g.t1 ?? S.now) - g.t0; o[g.k] += d; n += d; } for (const k in o) o[k] = Math.round(100 * o[k] / Math.max(1, n)); return o; };

const courbe = (vous, lui) => {
  const W = 560, H = 150, M = Math.max(4, ...vous, ...lui) * 1.08, x = (i, n) => (i / (n - 1) * W).toFixed(1), y = (v) => (H - v / M * H).toFixed(1), p = (l) => l.map((v, i) => `${i ? "L" : "M"}${x(i, l.length)} ${y(v)}`).join(""), aire = `${p(vous)}${lui.map((v, i) => `L${x(lui.length - 1 - i, lui.length)} ${y(lui[lui.length - 1 - i])}`).join("")}Z`;
  return `<svg class="courbe" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Attente moyenne par patient au fil de la garde, vous et Pouls"><path class="aire" d="${aire}"/><path class="v" d="${p(vous)}"/><path class="l" d="${p(lui)}"/></svg>`;
};
const ligne = (s, DUREE) => s.log.map((g) => { const a = g.t0 / DUREE * 100, w = ((g.t1 ?? DUREE) - g.t0) / DUREE * 100; return w < .12 || g.k === "idle" ? "" : g.k === "off" ? `<i class="off" style="left:${a.toFixed(2)}%;width:${w.toFixed(2)}%" title="absent${s.f ? "e" : ""}"></i>` : `<i class="${g.k}" style="left:${a.toFixed(2)}%;width:${w.toFixed(2)}%"${g.T && w > .8 ? ` title="${esc((g.k === "walk" ? "va : " : g.k === "wait" ? "attend : " : "") + (g.T.nom ? quoi(g.T) : VERBE[g.T.kind] + (g.T.p ? " " + g.T.p.nom : "")))}"` : ""}></i>`; }).join("");
const agenda = (A, B, { start, duree: D }) => `<div class="heures">${[0, 1, 2, 3].map((i) => `<span>${hm(start + D * i / 3)}</span>`).join("")}</div>` + A.staff.map((s, i) => `<div class="qui" style="--m:${METIER[s.role].c}"><b>${esc(s.nom)}</b><div><div class="l v">${ligne(s, D)}</div><div class="l p">${ligne(B.staff[i], D)}</div></div></div>`).join("");

/** Ce que l'on retient d'une garde : le verdict, puis ce qui l'explique. */
const verdict = (vous, lui, but, x) => {
  const B = (l, d) => mots(un(l, x), 0, { d: min1(d) }), pl = (n) => `${n} urgence${n > 1 ? "s" : ""} vitale${n > 1 ? "s" : ""}`, m = mieux(vous, but), bat = mieux(vous, lui, .5), dv = vous.late - but.late, dw = vous.wait - but.wait;
  // Le but : battre « premier arrivé, premier servi ». Battre Pouls est l'exploit. Une urgence vitale en retard pèse plus que toute l'attente.
  if (bat > 0) return { titre: vous.late < lui.late ? "Exploit : <em>mieux que Pouls</em> pour les plus graves." : B(BILANS.gagne, lui.wait - vous.wait), sous: B(BILANS.sousGagne) };
  const titre = m > 0 ? (dv < 0 ? `But atteint : <em>${pl(-dv)}</em> de moins en retard.` : B(BILANS.but, -dw)) : m < 0 ? (dv > 0 ? `But manqué : <em>${pl(dv)}</em> de plus en retard.` : B(BILANS.manque, dw)) : "But manqué d'un rien : <em>égalité.</em>";
  const dp = vous.wait - lui.wait, sous = vous.late > lui.late ? `Pouls aurait pris ${pl(vous.late - lui.late)} de plus à temps.` : dp > .5 ? B(BILANS.pouls, dp) : B(BILANS.sousEgal); return { titre, sous };
};
/** Une phrase sur votre garde, tirée de ce qui s'y est vraiment passé : le plus grave d'abord. */
const remarque = (garde, S, vous, lui) => {
  const p = parts(S), dit = (k, n = 0) => mots(un(REMARQUES[k], garde.seed), 0, { k: n, s: n > 1 ? "s" : "" });
  if (vous.late) return dit("retard", vous.late); if (vous.psa > 1) return dit("partis", vous.psa); if (p.wait >= 8) return dit("attente", p.wait); if (vous.wait - lui.wait > .5 && p.idle >= 25) return dit("libre", p.idle); if (p.walk >= 42) return dit("route", p.walk);
  if (garde.affluence === "debordee") return dit("deborde"); if (S.pts.some((q) => !q.old && q.grav === 4 && q.seen)) return dit("vitaux"); return garde.affluence === "calme" ? dit("calme") : "";
};
const defi_ = (defi, vous) => (defi ? `<p class="defi">Le défi était de ${min1(defi)} min par patient : ${vous.wait <= defi ? "<b>relevé.</b>" : `il vous manque ${min1(vous.wait - defi)} min.`}</p>` : "");
const rang = (nom, a, b, bas = true, c = null) => { const z = c ?? b; return `<tr><th>${nom}</th><td class="${a === z ? "" : (a < z) === bas ? "bon" : "moinsbien"}">${a}</td>${c == null ? "" : `<td>${c}</td>`}<td>${b}</td></tr>`; };
const rangs = (v, l, b) => rang("Vitales en retard", v.late, l.late, true, b.late) + rang("Rentrés soignés", v.out, l.out, false, b.out) + rang("Aggravés en attendant", v.worse, l.worse, true, b.worse) + rang("Partis sans soins", v.psa, l.psa, true, b.psa), tete = `<thead><tr><th></th><td>Vous</td><td>À battre</td><td>Pouls</td></tr></thead>`;
const fermer = `<button class="ferme" data-a="quitter" aria-label="Quitter">${svg("x")}</button>`;

/** La fin de garde, en une petite carte. */
export const resume = ({ garde, S, vous, lui, but, defi }, nom, mot = remarque(garde, S, vous, lui)) => `${fermer}<small>${nom}, ${hm(garde.start)} – ${hm(garde.start + garde.duree)}</small><h2>${verdict(vous, lui, but, garde.seed).titre}</h2>${defi_(defi, vous)}${mot ? `<p class="mot">${mot}</p>` : ""}
  <table>${tete}<tbody><tr class="att"><th>Attente par patient</th>${[vous, but, lui].map((q) => `<td>${min1(q.wait)}<span> min</span></td>`).join("")}</tr>${rangs(vous, lui, but)}</tbody></table>
  <footer><button class="b1" data-a="encore">Rejouer</button><button data-a="neuve">Autre garde</button><button data-a="detail">Détail</button></footer>`;
/** La toute première garde : ce qu'elle a donné, le but de la suivante, et rien à quoi se comparer. */
export const premiere = ({ garde, vous }) => `${fermer}<small>Première garde, ${hm(garde.start)} – ${hm(garde.start + garde.duree)}</small><h2>${vous.out > 1 ? `${vous.out} patients rentrés soignés.` : "Première garde terminée."}</h2><p class="mot">La prochaine a un but : faire mieux que « premier arrivé, premier servi ».</p>
  <table><tbody><tr class="att"><th>Attente par patient</th><td>${min1(vous.wait)}<span> min</span></td></tr></tbody></table><footer><button class="b1" data-a="neuve">Garde suivante</button></footer>`;

/** Le bilan complet, en HTML. stats : vos gardes précédentes. */
export const page = ({ garde, S, F, vous, lui, but, fins, stats, courbes, defi }) => {
  const { titre, sous } = verdict(vous, lui, but, garde.seed), pv = parts(S), pl = parts(F.S);
  return `${fermer}<header><small>${hm(garde.start)} – ${hm(garde.start + garde.duree)}, fin de garde</small><h2>${titre}</h2><p>${sous}</p>${defi_(defi, vous)}</header>
  <div class="cols"><section><h3>Attente par patient</h3><div class="grand"><div><b>${min1(vous.wait)}<span> min</span></b><small>vous</small></div><div class="p"><b>${min1(lui.wait)}<span> min</span></b><small>Pouls</small></div></div>${courbe(...courbes)}</section>
  <section><h3>La même garde</h3><table>${tete}<tbody>${rang("Attente, en minutes", min1(vous.wait), min1(lui.wait), true, min1(but.wait)).replace(/class="\w*"/, `class="${vous.wait < but.wait ? "bon" : "moinsbien"}"`)}${rangs(vous, lui, but)}</tbody></table><small>Équipe en soin : vous ${pv.act} %, Pouls ${pl.act} %. Libre : ${pv.idle} % et ${pl.idle} %.</small></section></div>
  ${fins.length ? `<section><h3>Ce qui a coûté le plus</h3><ol class="moments">${fins.map((q, i) => `<li><time>${hm(garde.start + q.t)}</time><p>${esc(q.texte)}</p><b>+${min1(q.d)} min<small> par patient</small></b><button data-a="moment" data-i="${i}">${svg("play")}Revoir</button></li>`).join("")}</ol></section>` : ""}
  <section><h3>L'emploi du temps de chacun <span class="leg"><i class="act"></i>en soin <i class="walk"></i>en route <i class="wait"></i>attend quelqu'un</span></h3><div class="agenda"><p class="cle"><span>en haut, vous</span><span>en bas, Pouls</span></p>${agenda(S, F.S, garde)}</div></section>
  <p class="note">À battre : « premier arrivé, premier servi », les urgences vitales connues d'abord, avec les mêmes patients et votre rythme, un ordre toutes les quatre secondes environ. Une urgence vitale est en retard si, pendant sept minutes (six pour un arrêt cardiaque), quelqu'un pouvait venir et n'est pas venu. Les minutes où tous les médecins ou tous les infirmiers en tenaient déjà une autre, où il n'y avait aucune place, et celles où l'on déplace le patient ne comptent pas : pour vous, pour la règle et pour Pouls. À la fin, le nombre de retards passe avant l'attente. ${stats.n > 1 ? `Sur vos ${stats.n} gardes, Pouls fait ${stats.m >= 0 ? "gagner" : "perdre"} ${min1(Math.abs(stats.m))} min par patient en moyenne. ` : ""}Pouls reçoit les mêmes patients aux mêmes minutes et ne connaît pas la suite. Avant le tri, ni vous ni lui ne connaissez la gravité. Les durées et les arrivées sont simulées. Pour tenir en une heure, les attentes du laboratoire, de l'imagerie et des spécialistes sont raccourcies ; la page Urgences garde des délais réalistes.</p>
  <footer><button class="b1" data-a="revoir">${svg("play")}Voir Pouls jouer cette garde</button><button data-a="encore">${svg("revoir")}Rejouer</button><button data-a="neuve">${svg("des")}Autre garde</button><button data-a="detail">Résumé</button><button data-a="lien">${svg("lien")}<span>Lancer un défi</span></button></footer>`;
};
