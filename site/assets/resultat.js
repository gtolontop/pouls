// Votre hôpital : comment un résultat se dit, à l'écran et dans le rapport. Les nombres viennent de resumer (jeu/mesure.js).
const NB = "\u00a0";
export const r1 = (v) => Math.round(v * 10) / 10 || 0, nb = (v, d = 1) => r1(v).toLocaleString("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d }).replace("-", "−"), signe = (v, d = 1) => (r1(v) > 0 ? "+" : "") + nb(v, d), pl = (n, un, des = un + "s") => `${n}${NB}${n > 1 ? des : un}`;

/** Les nombres à montrer, arrondis une fois pour toutes : l'écart affiché est toujours la différence des deux nombres affichés. */
export const chiffres = (q) => { const a = r1(q.sans.attente), b = r1(q.avec.attente); return { a, b, g: r1(a - b), pc: a ? Math.round(100 * (a - b) / a) : 0 }; };
/** Le verdict, en une phrase. Un gain nul ou négatif se dit aussi simplement qu'un gain. */
export const verdict = (q) => { const { g } = chiffres(q); return q.verdict === "gain" ? `${nb(g)}${NB}minutes d'attente en moins par patient.` : q.verdict === "moins" ? "Ici, Pouls fait moins bien que la règle simple." : Math.abs(q.gain) >= 1 ? "Ici, l'écart se confond avec le hasard." : "Ici, Pouls ne change presque rien."; };
export const etendue = (q) => { const [x, y] = q.etendue.map(r1), dire = (m) => (m < 0 ? `${nb(-m)}${NB}min perdues` : `${nb(m)}${NB}min gagnées`); return `Dans huit gardes sur dix, l'écart va de ${dire(x)} à ${dire(y)} par patient. Pouls fait mieux dans ${q.mieux}${NB}gardes sur ${q.compte}, moins bien dans ${q.pire}.`; };
/** Deux lignes de points, un par garde : on voit la moyenne, et tout ce qu'elle cache. */
export const nuage = (q) => {
  const M = Math.ceil(Math.max(10, ...q.points.flat()) / 10) * 10, pas = M > 120 ? 60 : M > 60 ? 30 : M > 30 ? 20 : 10, { a, b } = chiffres(q), ligne = (i, nom, m) => `<div class="rang ${i ? "p" : ""}"><span>${nom}</span><div>${q.points.map((p, j) => `<i style="left:${(100 * p[i] / M).toFixed(1)}%;top:${18 + (j * 37 % 60)}%"></i>`).join("")}<b style="left:${(100 * m / M).toFixed(1)}%"></b></div><strong>${nb(m)}${NB}min</strong></div>`;
  return `<figure class="nuage"><figcaption>Attente par patient, en minutes. Un point par garde, un trait à la moyenne.</figcaption><div role="img" aria-label="Sans Pouls, ${nb(a)} minutes en moyenne ; avec Pouls, ${nb(b)} minutes. ${etendue(q)}">${ligne(0, "Sans Pouls", a)}${ligne(1, "Avec Pouls", b)}<div class="rang axe"><span></span><div>${Array.from({ length: Math.floor(M / pas) + 1 }, (_, i) => `<small style="left:${100 * i * pas / M}%">${i * pas}</small>`).join("")}</div><strong></strong></div></div></figure>`;
};
const nb2 = (v) => v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const RANGS = [["Attente par patient", (c) => `${nb(c.attente)}${NB}min`], ["De l'arrivée à la sortie", (c) => `${Math.round(c.passage)}${NB}min`], ["Urgences vitales prises trop tard, par garde", (c) => nb2(c.retard)], ["Partis sans voir de médecin, par garde", (c) => nb2(c.partis)]];
