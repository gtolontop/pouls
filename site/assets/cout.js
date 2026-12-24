// Votre hôpital, le temps libéré : les heures de brancard et de soignants, comptées dans les gardes simulées. Aucun montant n'est proposé : les
// euros n'apparaissent que si l'on saisit ses propres coûts horaires, et le calcul s'écrit à côté. Rien n'est envoyé ni enregistré.
const NB = "\u00a0", MAX = 1000, taux = {};
const POSTES = [["doc", "Médecin", "Temps de médecin"], ["ide", "Infirmier", "Temps d'infirmier"], ["br", "Brancardier", "Temps de brancardier"], ["lit", "Brancard occupé", "Brancards occupés"]];
/** Des minutes entières, en clair : « 38 min », « 1 h 06 ». */
export const duree = (m) => { const a = Math.abs(m); return a < 60 ? `${a}${NB}min` : `${Math.floor(a / 60)}${NB}h${NB}${String(a % 60).padStart(2, "0")}`; };
const signee = (m) => (m > 0 ? "−" : m < 0 ? "+" : "") + duree(m), euros = (v) => v.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace("-", "−") + NB + "€";
/** Le temps libéré par garde, en minutes entières ; négatif : du temps en plus. Le total est la somme de ce qui est affiché. */
export const temps = (q) => { const m = (h) => Math.round(h * 60) || 0, t = { doc: m(q.par.doc), ide: m(q.par.ide), br: m(q.par.br), lit: m(q.brancard) }; return { ...t, equipe: t.doc + t.ide + t.br, equipeE: q.equipeE.map(m), litE: q.brancardE.map(m) }; };
/** Le calcul, ligne à ligne, pour les seuls coûts saisis. */
export const calcul = (q) => { const t = temps(q), l = POSTES.filter(([k]) => taux[k] != null).map(([k, , nom]) => ({ nom, min: t[k], taux: taux[k], euros: Math.round(t[k] / 60 * taux[k] * 100) / 100 })); return { lignes: l, total: Math.round(100 * l.reduce((a, x) => a + x.euros, 0)) / 100 }; };
export const enEuros = euros, avecSigne = (m) => (m < 0 ? "−" : "") + duree(m);
export const plage = ([a, b]) => { const f = (m) => (m < 0 ? `${duree(m)} en plus` : `${duree(m)} en moins`); return `de ${f(a)} à ${f(b)}`; };
/** Un service qui déborde laisse des soins non faits : ce temps-là n'est pas gagné. */
export const MANQUE = "Attention : ce service déborde, et une partie de l'écart peut venir de soins qui n'ont pas été donnés.";
export const RESERVE = "Du temps libéré n'est pas de l'argent économisé : tant que les postes et les horaires ne changent pas, la dépense reste la même. Ce montant dit seulement ce que vaut ce temps, à votre coût, s'il sert à d'autres patients.";

const lire = (s) => { const x = s.trim().replace(/[\s\u00a0\u202f€]/g, "").replace(",", "."); return x === "" ? null : /^\d+(\.\d{1,2})?$/.test(x) && +x <= MAX ? +x : NaN; };
/** Ajoute au résultat les heures libérées, à côté des minutes gagnées, puis les champs et le calcul. */
export const cout = (q, sortie) => {
  const t = temps(q), sens = (m) => (m < 0 ? "en plus" : "en moins"), role = (k, un) => `${un} ${signee(t[k])}`;
  sortie.querySelector(".chiffres").insertAdjacentHTML("beforeend", `<div><dt>de brancard occupé ${sens(t.lit)}, par garde simulée de trois heures.</dt><dd>${signee(t.lit)}</dd></div><div><dt>de travail ${sens(t.equipe)} pour les mêmes patients, par garde simulée. ${role("doc", "Médecins")}, ${role("ide", "infirmiers")}, ${role("br", "brancardiers")}.</dt><dd>${signee(t.equipe)}</dd></div>`);
  sortie.querySelector(".btns.fin").insertAdjacentHTML("beforebegin", `<section class="cout cadre colle" aria-labelledby="t-cout"><h3 id="t-cout">Ce que vaut ce temps, à vos coûts</h3>
    <p>D'une garde simulée à l'autre, huit fois sur dix : brancards, ${plage(t.litE)} ; soignants, ${plage(t.equipeE)}. Le temps de travail compte les soins, les trajets et l'attente d'un collègue.${q.deborde ? " " + MANQUE : ""}</p>
    <p>Nous ne proposons aucun montant. Si vous connaissez vos coûts horaires, saisissez-les : le calcul se fait ici, rien n'est envoyé ni enregistré.</p>
    <div class="taux">${POSTES.map(([k, nom]) => `<div class="champ"><label for="t-${k}">${nom} (€ par heure)</label><input id="t-${k}" data-taux="${k}" type="text" inputmode="decimal" autocomplete="off" maxlength="8" aria-describedby="m-${k}" value="${taux[k] == null ? "" : String(taux[k]).replace(".", ",")}"><p id="m-${k}"></p></div>`).join("")}</div>
    <div class="calcul" aria-live="polite"></div></section>`.replace(/ ([:;?!])/g, NB + "$1"));
  const zone = sortie.querySelector(".calcul"), dire = () => {
    const { lignes, total } = calcul(q); zone.innerHTML = lignes.length ? `<table class="tab"><caption>Par garde simulée de trois heures</caption><thead><tr><th scope="col">Temps libéré</th><th scope="col">Calcul</th><th scope="col">Valeur</th></tr></thead><tbody>${lignes.map((l) => `<tr><th scope="row">${l.nom}</th><td>${avecSigne(l.min)} × ${euros(l.taux)}/h</td><td>${euros(l.euros)}</td></tr>`).join("")}${lignes.length > 1 ? `<tr><th scope="row">Total</th><td></td><td><b>${euros(total)}</b></td></tr>` : ""}</tbody></table><p class="source">${RESERVE.replace(/ ([:;?!])/g, NB + "$1")} Une garde simulée dure trois heures, en journée${NB}: ne multipliez pas par huit pour obtenir un jour, la nuit n'est pas simulée.</p>` : "";
  };
  for (const e of sortie.querySelectorAll("[data-taux]")) e.addEventListener("input", () => { const k = e.dataset.taux, v = lire(e.value), mal = Number.isNaN(v), p = sortie.querySelector("#m-" + k); taux[k] = mal ? null : v; e.setAttribute("aria-invalid", mal); p.className = mal ? "faute" : ""; p.textContent = mal ? `Un nombre, de 0 à ${MAX}, deux décimales au plus.` : ""; dire(); });
  dire();
};
