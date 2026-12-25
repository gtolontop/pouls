// Le bilan d'une garde : vous, puis Pouls, sur les mêmes patients aux mêmes minutes. Tout est rejoué par le moteur (rejeu.js), rien n'est estimé.
import { quoi } from "./rejeu.js";
import { BILANS, REMARQUES, un, mots } from "./textes.js";
import { METIER, svg } from "./icones.js";
import { VERBE } from "./vue.js";

export const hm = (m) => { m = Math.floor(((m % 1440) + 1440) % 1440); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
export const min1 = (v) => (Math.abs(v) < 10 ? (Math.round(v * 10) / 10).toFixed(1).replace(".", ",").replace(",0", "") : String(Math.round(v)));
/** Une attente dans un tableau : avec sa décimale quand, arrondis, vous et le but se confondraient. */
const net = (v, a, b) => (Math.abs(a.wait - b.wait) < 1.5 && a.wait >= 9.5 ? v.toFixed(1).replace(".", ",") : min1(v));
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Qui fait mieux : d'abord le moins d'urgences vitales en retard, ensuite seulement le moins d'attente. 1 : a ; -1 : b ; 0 : pareil, à marge minutes près. */
export const mieux = (a, b, marge = .05) => (a.late !== b.late ? (a.late < b.late ? 1 : -1) : Math.abs(a.wait - b.wait) <= marge ? 0 : a.wait < b.wait ? 1 : -1);
const parts = (S) => { const o = { walk: 0, act: 0, wait: 0, idle: 0 }; let n = 0; for (const s of S.staff) for (const g of s.log) { if (g.k === "off") continue; const d = (g.t1 ?? S.now) - g.t0; o[g.k] += d; n += d; } for (const k in o) o[k] = Math.round(100 * o[k] / Math.max(1, n)); return o; };

const courbe = (vous, lui) => {
  const W = 560, H = 150, M = Math.max(4, ...vous, ...lui) * 1.08, x = (i, n) => (i / (n - 1) * W).toFixed(1), y = (v) => (H - v / M * H).toFixed(1), p = (l) => l.map((v, i) => `${i ? "L" : "M"}${x(i, l.length)} ${y(v)}`).join(""), aire = `${p(vous)}${lui.map((v, i) => `L${x(lui.length - 1 - i, lui.length)} ${y(lui[lui.length - 1 - i])}`).join("")}Z`;
  return `<svg class="courbe" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Attente moyenne par patient au fil de la garde, vous et Pouls"><path class="aire" d="${aire}"/><path class="v" d="${p(vous)}"/><path class="l" d="${p(lui)}"/></svg>`;
};
const ligne = (s, DUREE) => s.log.map((g) => { const a = g.t0 / DUREE * 100, w = ((g.t1 ?? DUREE) - g.t0) / DUREE * 100; return w < .12 || g.k === "idle" ? "" : g.k === "off" ? `<i class="off" style="left:${a.toFixed(2)}%;width:${w.toFixed(2)}%" title="absent${s.f ? "e" : ""}"></i>` : `<i class="${g.k}" style="left:${a.toFixed(2)}%;width:${w.toFixed(2)}%"${g.T && w > .8 ? ` title="${esc((g.k === "walk" ? "va : " : g.k === "wait" ? "attend : " : "") + (g.T.nom ? quoi(g.T) : VERBE[g.T.kind] + (g.T.p ? " " + g.T.p.nom : "")))}"` : ""}></i>`; }).join("");
const agenda = (A, B, { start, duree: D }) => `<div class="heures">${[0, 1, 2, 3].map((i) => `<span>${hm(start + D * i / 3)}</span>`).join("")}</div>` + A.staff.map((s, i) => `<div class="qui" style="--m:${METIER[s.role].c}"><b>${esc(s.nom)}</b><div><div class="l v">${ligne(s, D)}</div><div class="l p">${ligne(B.staff[i], D)}</div></div></div>`).join("");

/** Ce que l'on retient d'une garde : le verdict, puis ce qui l'explique. */
const verdict = (vous, lui, but, x) => {
  const B = (l, d) => mots(un(l, x), 0, { d: min1(d) }), pl = (n) => `${n} urgence${n > 1 ? "s" : ""} vitale${n > 1 ? "s" : ""}`, m = mieux(vous, but), bat = mieux(vous, lui, .5), dv = vous.late - but.late, r1 = (v) => Math.round(v * 10) / 10, ecart = (a, b) => r1(a.wait) - r1(b.wait) || a.wait - b.wait, dw = ecart(vous, but);      // l'écart des nombres affichés
  // Le but : battre « premier arrivé, premier servi ». Battre Pouls est l'exploit. Une urgence vitale en retard pèse plus que toute l'attente.
  if (bat > 0) return { titre: vous.late < lui.late ? "Exploit : <em>mieux que Pouls</em> pour les plus graves." : B(BILANS.gagne, ecart(lui, vous)), sous: B(BILANS.sousGagne) };
  const titre = m > 0 ? (dv < 0 ? `But atteint : <em>${pl(-dv)}</em> de moins en retard.` : B(BILANS.but, -dw)) : m < 0 ? (dv > 0 ? `But manqué : <em>${pl(dv)}</em> de plus en retard.` : B(BILANS.manque, dw)) : "But manqué d'un rien : <em>égalité.</em>";
  const dp = ecart(vous, lui), sous = vous.late > lui.late ? `Pouls aurait pris ${pl(vous.late - lui.late)} de plus à temps.` : dp > .5 ? B(BILANS.pouls, dp) : B(BILANS.sousEgal); return { titre, sous };
};
/** Une phrase sur votre garde, tirée de ce qui s'y est vraiment passé : le plus grave d'abord. */
const remarque = (garde, S, vous, lui) => {
  const p = parts(S), dit = (k, n = 0) => mots(un(REMARQUES[k], garde.seed), 0, { k: n, s: n > 1 ? "s" : "" });
  if (vous.late) return dit("retard", vous.late); if (vous.psa > 1) return dit("partis", vous.psa); if (p.wait >= 8) return dit("attente", p.wait); if (vous.wait - lui.wait > .5 && p.idle >= 25) return dit("libre", p.idle); if (p.walk >= 42) return dit("route", p.walk);
  if (garde.affluence === "debordee") return dit("deborde"); if (S.pts.some((q) => !q.old && q.grav === 4 && q.seen)) return dit("vitaux"); return garde.affluence === "calme" ? dit("calme") : "";
};
const defi_ = (defi, vous) => (defi ? `<p class="defi">Le défi était de ${min1(defi)} min par patient : ${vous.wait <= defi ? "<b>relevé.</b>" : `il vous manque ${min1(vous.wait - defi)} min.`}</p>` : "");
const rang = (nom, a, b, bas = true, c = null) => { const z = c ?? b; return `<tr><th>${nom}</th><td class="${a === z ? "" : (a < z) === bas ? "bon" : "moinsbien"}">${a}</td>${c == null ? "" : `<td>${c}</td>`}<td>${b}</td></tr>`; };
// bref : sans les lignes où il ne s'est rien passé pour personne.
const rangs = (v, l, b, bref = false) => [["Vitales en retard", "late"], ["Rentrés soignés", "out"], ["Aggravés en attendant", "worse"], ["Partis sans soins", "psa"]].filter(([, k]) => !bref || k === "out" || v[k] || l[k] || b[k]).map(([nom, k]) => rang(nom, v[k], l[k], k !== "out", b[k])).join(""), tete = `<thead><tr><th></th><td>Vous</td><td>À battre</td><td>Pouls</td></tr></thead>`;
const fermer = `<button class="ferme" data-a="quitter" aria-label="Quitter">${svg("x")}</button>`;

/** La fin de garde, en une petite carte. */
export const resume = ({ garde, S, vous, lui, but, defi }, nom, mot = remarque(garde, S, vous, lui)) => `${fermer}<small>${nom}, <span class="h">${hm(garde.start)} – ${hm(garde.start + garde.duree)}</span></small><h2>${verdict(vous, lui, but, garde.seed).titre}</h2>${defi_(defi, vous)}${mot ? `<p class="mot">${mot}</p>` : ""}
  <table>${tete}<tbody><tr class="att"><th>Attente par patient</th>${[vous, but, lui].map((q) => `<td>${net(q.wait, vous, but)}<span> min</span></td>`).join("")}</tr>${rangs(vous, lui, but, true)}</tbody></table>
  <footer><button class="b1" data-a="encore">Rejouer</button><button data-a="neuve">Autre garde</button><button data-a="detail">Détail</button></footer>`;
/** La toute première garde : ce qu'elle a donné, le but de la suivante, et rien à quoi se comparer. */
export const premiere = ({ garde, vous }) => `${fermer}<small>Première garde, ${hm(garde.start)} – ${hm(garde.start + garde.duree)}</small><h2>${vous.out > 1 ? `${vous.out} patients rentrés soignés.` : "Première garde terminée."}</h2><p class="mot">La prochaine a un but : faire mieux que « premier arrivé, premier servi ».</p>
  <table><tbody><tr class="att"><th>Attente par patient</th><td>${min1(vous.wait)}<span> min</span></td></tr></tbody></table><footer><button class="b1" data-a="neuve">Garde suivante</button></footer>`;

/** Le bilan complet, en HTML. stats : vos gardes précédentes. */
export const page = ({ garde, S, F, vous, lui, but, fins, stats, courbes, defi }) => {
  const { titre, sous } = verdict(vous, lui, but, garde.seed), pv = parts(S), pl = parts(F.S);
  return `${fermer}<header><small>${hm(garde.start)} – ${hm(garde.start + garde.duree)}, fin de garde</small><h2>${titre}</h2><p>${sous}</p>${defi_(defi, vous)}</header>
  <div class="cols"><section><h3>Attente par patient</h3><div class="grand"><div><b>${min1(vous.wait)}<span> min</span></b><small>vous</small></div><div class="p"><b>${min1(lui.wait)}<span> min</span></b><small>Pouls</small></div></div>${courbe(...courbes)}</section>
  <section><h3>La même garde</h3><table>${tete}<tbody>${rang("Attente, en minutes", ...[vous, lui].map((q) => net(q.wait, vous, but)), true, net(but.wait, vous, but)).replace(/class="\w*"/, `class="${vous.wait < but.wait ? "bon" : "moinsbien"}"`)}${rangs(vous, lui, but)}</tbody></table><small>Équipe en soin : vous ${pv.act} %, Pouls ${pl.act} %. Libre : ${pv.idle} % et ${pl.idle} %.</small></section></div>
  ${fins.length ? `<section><h3>Ce qui a coûté le plus</h3><ol class="moments">${fins.map((q, i) => `<li><time>${hm(garde.start + q.t)}</time><p>${esc(q.texte)}</p><b>+${min1(q.d)} min<small> par patient</small></b><button data-a="moment" data-i="${i}">${svg("play")}Revoir</button></li>`).join("")}</ol></section>` : ""}
  <section><h3>L'emploi du temps de chacun <span class="leg"><i class="act"></i>en soin <i class="walk"></i>en route <i class="wait"></i>attend quelqu'un</span></h3><div class="agenda"><p class="cle"><span>en haut, vous</span><span>en bas, Pouls</span></p>${agenda(S, F.S, garde)}</div></section>
  <p class="note">À battre : « premier arrivé, premier servi », les urgences vitales connues d'abord, avec les mêmes patients et un ordre toutes les quatre secondes environ. Une urgence vitale est en retard si elle attend plus de sept minutes (six pour un arrêt cardiaque) alors que quelqu'un pouvait venir ; à la fin, les retards passent avant l'attente. Ni vous, ni Pouls, ni la règle ne connaissent la suite, ni la gravité avant le tri. ${stats.n > 1 ? `Sur vos ${stats.n} gardes, Pouls fait ${stats.m >= 0 ? "gagner" : "perdre"} ${min1(Math.abs(stats.m))} min par patient en moyenne. ` : ""}Les durées et les arrivées sont simulées ; les attentes du laboratoire, de l'imagerie et des spécialistes sont raccourcies pour tenir en une heure.</p>
  <footer><button class="b1" data-a="revoir">${svg("play")}Voir Pouls jouer cette garde</button><button data-a="encore">${svg("revoir")}Rejouer</button><button data-a="neuve">${svg("des")}Autre garde</button><button data-a="detail">Résumé</button><button data-a="lien">${svg("lien")}<span>Lancer un défi</span></button></footer>`;
};
