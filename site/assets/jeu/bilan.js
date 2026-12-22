// Le bilan d'une garde : vous, puis Pouls, sur les mêmes patients aux mêmes minutes. Tout est rejoué par le moteur, rien n'est
// estimé : pour savoir ce qu'a coûté un quart d'heure, on rejoue vos ordres jusque-là, puis on laisse Pouls finir la garde.
import { DUREE } from "./garde.js";
import { rejouer } from "./moteur.js";
import { pouls } from "./pouls.js";
import { METIER, svg } from "./icones.js";
import { VERBE } from "./vue.js";
const INF = { tri: "trier", bilan: "installer", exam: "examiner", rea: "réanimer", syn: "donner ses résultats à", soin: "soigner", move: "emmener", back: "ramener", bloc: "opérer", lit: "installer", bell: "répondre à", arret: "réanimer", nais: "accoucher", plug: "brancher", unplug: "débrancher", consult: "recevoir", kine: "emmener" };

export const hm = (m) => { m = Math.floor(((m % 1440) + 1440) % 1440); return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
export const min1 = (v) => (Math.abs(v) < 10 ? (Math.round(v * 10) / 10).toFixed(1).replace(".", ",").replace(",0", "") : String(Math.round(v)));
const PAS = 15, esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** L'attente moyenne minute par minute, quand Pouls tient la garde. */
export const fantome = (garde, H) => { const S = rejouer(garde, H, [], { until: 0, auto: pouls() }), c = [0]; for (let t = 1; t <= DUREE; t++) { S.advance(t); c.push(S.score().wait); } return { S, c }; };
/** Ce qu'ont coûté vos ordres, quart d'heure par quart d'heure, en minutes d'attente par patient. Un générateur : la page respire entre deux. */
export function* tranches(garde, H, cmds, seul) {
  const auto = seul.length ? pouls(seul) : null, V = []; for (let T = 0; T <= DUREE; T += PAS) { V.push(rejouer(garde, H, cmds, { T0: T, policy: pouls(), auto }).score().wait); yield V.length / (DUREE / PAS + 1); }
  return V.slice(1).map((v, i) => ({ a: i * PAS, b: (i + 1) * PAS, d: v - V[i] }));
}
/** Pourquoi : la tâche qui a le plus attendu alors que quelqu'un était libre pour la faire. */
export const pourquoi = (S, a, b) => {
  let best = null; for (const T of [...S.done, ...S.open]) {
    const t0 = Math.max(a, T.t0), t1 = Math.min(b + 5, T.go ?? T.t1 ?? S.now); if (t1 - t0 < 1) continue;
    for (const s of S.staff) if (s.role === T.role) { let lib = 0; for (const g of s.log) if (g.k === "idle") lib += Math.max(0, Math.min(t1, g.t1 ?? S.now) - Math.max(t0, g.t0)); if (lib > 1 && (!best || lib > best.lib)) best = { T, s, lib, att: (T.go ?? T.t1 ?? S.now) - T.t0 }; }
  }
  if (best) { const { T, s, lib } = best, quoi = T.p ? `${INF[T.kind]} ${T.p.nom}` : T.kind === "clean" ? `désinfecter ${T.place.name.replace(/^(\p{Lu})(?=\p{Ll})/u, (c) => c.toLowerCase())}` : "nettoyer le sol"; return `Personne pour ${quoi}, alors qu${/^[AEIOUYHÉÈ]/.test(s.nom) ? "'" : "e "}${s.nom} était libre${Math.round(lib) < 2 ? "" : ` pendant ${Math.round(lib)} min`}.`; }
  let l = null; for (const T of [...S.done, ...S.open]) { const w = Math.min(b, T.t1 ?? S.now) - Math.max(a, T.t0); if (w > 2 && (!l || w > l.w)) l = { T, w }; }
  return l ? `${l.T.p ? l.T.p.nom : l.T.place?.name || "Un sol"} a attendu ${Math.round(l.w)} min : toute l'équipe était prise, l'ordre des tâches a compté.` : "L'ordre des tâches a fait la différence.";
};
const parts = (S) => { const o = { walk: 0, act: 0, wait: 0, idle: 0 }; let n = 0; for (const s of S.staff) for (const g of s.log) { const d = (g.t1 ?? S.now) - g.t0; o[g.k] += d; n += d; } for (const k in o) o[k] = Math.round(100 * o[k] / n); return o; };

const courbe = (vous, lui) => {
  const W = 560, H = 150, M = Math.max(4, ...vous, ...lui) * 1.08, x = (i, n) => (i / (n - 1) * W).toFixed(1), y = (v) => (H - v / M * H).toFixed(1), p = (l) => l.map((v, i) => `${i ? "L" : "M"}${x(i, l.length)} ${y(v)}`).join(""), aire = `${p(vous)}${lui.map((v, i) => `L${x(lui.length - 1 - i, lui.length)} ${y(lui[lui.length - 1 - i])}`).join("")}Z`;
  return `<svg class="courbe" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Attente moyenne par patient au fil de la garde, vous et Pouls"><path class="aire" d="${aire}"/><path class="v" d="${p(vous)}"/><path class="l" d="${p(lui)}"/></svg>`;
};
const ligne = (s) => s.log.map((g) => { const a = g.t0 / DUREE * 100, w = ((g.t1 ?? DUREE) - g.t0) / DUREE * 100; return w < .12 || g.k === "idle" ? "" : `<i class="${g.k}" style="left:${a.toFixed(2)}%;width:${w.toFixed(2)}%"${g.T && w > .8 ? ` title="${esc((g.k === "walk" ? "va : " : g.k === "wait" ? "attend : " : "") + VERBE[g.T.kind] + (g.T.p ? " " + g.T.p.nom : ""))}"` : ""}></i>`; }).join("");
const agenda = (A, B, start) => `<div class="heures"><span>${hm(start)}</span><span>${hm(start + 60)}</span><span>${hm(start + 120)}</span><span>${hm(start + 180)}</span></div>` + A.staff.map((s, i) => `<div class="qui" style="--m:${METIER[s.role].c}"><b>${esc(s.nom)}</b><div><div class="l v">${ligne(s)}</div><div class="l p">${ligne(B.staff[i])}</div></div></div>`).join("");

/** Le bilan complet, en HTML. stats : vos gardes précédentes. */
export const page = ({ garde, S, F, vous, lui, moments, stats, courbes }) => {
  const g = vous.wait - lui.wait, r = (nom, a, b, bas = true) => `<tr><th>${nom}</th><td class="${a === b ? "" : (a < b) === bas ? "bon" : "pas"}">${a}</td><td>${b}</td></tr>`, pv = parts(S), pl = parts(F.S);
  const titre = g > .5 ? `Pouls fait gagner <em>${min1(g)}&nbsp;min</em> à chaque patient.` : g < -.5 ? `Vous battez Pouls de <em>${min1(-g)}&nbsp;min</em> par patient.` : "Égalité avec Pouls.";
  const sous = g > .5 ? `Sur la même garde, c'est ${Math.round(vous.total - lui.total) > 0 ? `${Math.round(vous.total - lui.total).toLocaleString("fr-FR")} minutes d'attente en moins au total` : "moins d'attente pour chacun"}.` : g < -.5 ? "Rare. Pouls décide sans connaître l'avenir, et parfois une intuition vaut mieux." : "Mêmes patients, même équipe, même résultat à une demi-minute près.";
  const m = moments.filter((q) => q.d > .15).sort((a, b) => b.d - a.d).slice(0, 3);
  return `<header><small>${hm(garde.start)} – ${hm(garde.start + DUREE)}, fin de garde</small><h2>${titre}</h2><p>${sous}</p></header>
  <div class="cols"><section><h3>Attente par patient</h3><div class="grand"><div><b>${min1(vous.wait)}<span> min</span></b><small>vous</small></div><div class="p"><b>${min1(lui.wait)}<span> min</span></b><small>Pouls</small></div></div>${courbe(...courbes)}</section>
  <section><h3>La même garde</h3><table><thead><tr><th></th><td>Vous</td><td>Pouls</td></tr></thead><tbody>${r("Rentrés chez eux, soignés", vous.out, lui.out, false)}${r("Aggravés pendant l'attente", vous.worse, lui.worse)}${r("Urgences vitales en retard", vous.late, lui.late)}${r("Partis sans soins", vous.psa, lui.psa)}${r("Temps de l'équipe en soin", pv.act + " %", pl.act + " %", false).replace(/class="(bon|pas)"/, pv.act === pl.act ? "" : `class="${pv.act > pl.act ? "bon" : "pas"}"`)}${r("Temps libre", pv.idle + " %", pl.idle + " %").replace(/class="(bon|pas)"/, "")}</tbody></table></section></div>
  ${m.length ? `<section><h3>Ce qui a coûté le plus</h3><ol class="moments">${m.map((q) => `<li><time>${hm(garde.start + q.a)}</time><p>${esc(pourquoi(S, q.a, q.b))}</p><b>+${min1(q.d)} min<small> par patient</small></b></li>`).join("")}</ol></section>` : ""}
  <section><h3>L'emploi du temps de chacun <span class="leg"><i class="act"></i>en soin <i class="walk"></i>en route <i class="wait"></i>attend quelqu'un</span></h3><div class="agenda"><p class="cle"><span>en haut, vous</span><span>en bas, Pouls</span></p>${agenda(S, F.S, garde.start)}</div></section>
  <p class="note">${stats.n > 1 ? `Sur vos ${stats.n} gardes, Pouls fait ${stats.m >= 0 ? "gagner" : "perdre"} ${min1(Math.abs(stats.m))} min par patient en moyenne. ` : ""}Pouls reçoit les mêmes patients aux mêmes minutes et ne connaît pas la suite. Les durées et les arrivées sont simulées.</p>
  <footer><button class="b1" data-a="revoir">${svg("play")}Voir Pouls jouer cette garde</button><button data-a="encore">${svg("revoir")}Rejouer</button><button data-a="neuve">${svg("des")}Autre garde</button><button data-a="lien">${svg("lien")}<span>Copier le lien</span></button></footer>`;
};
