// Votre hôpital : trois nombres, soixante gardes simulées deux fois, et ce que cela donne. Le calcul est dans jeu/mesure.js, joué par des
// travailleurs : la page reste libre. Rien n'est envoyé, rien n'est enregistré.
import { CHAMPS, GARDES, ASSEZ, GRAINE, DUREE, habituel, suppose, valider, comparer, resumer } from "./jeu/mesure.js";
import { nb, signe, pl, chiffres, verdict, etendue, nuage, RANGS } from "./resultat.js";
import { cout } from "./cout.js";
import { rapport, sansRapport } from "./rapport.js";

const $ = (s, e = document) => e.querySelector(s), NB = "\u00a0", form = $(".saisie"), marche = $(".marche"), dit = $(".dit"), sortie = $("#resultat");

/* ---------- La saisie ---------- */
const champ = (k) => form.elements[k], NOMS = Object.keys(CHAMPS), touches = new Set(), lire = () => Object.fromEntries(NOMS.map((k) => [k, champ(k).value.trim()]));
const AIDE = { visites: () => `De ${CHAMPS.visites.join(" à ")}. La moitié des services en reçoivent plus de 71 (d'après la DREES, 2023).`, box: () => `De ${CHAMPS.box.join(" à ")}, sans compter le déchocage. Un box pour huit passages est notre hypothèse.`, doc: (h) => `De ${CHAMPS.doc.join(" à ")}. Médiane des services de cette taille : ${h.doc} (d'après la DREES, 2023).`, ide: (h) => `De ${CHAMPS.ide.join(" à ")}. Médiane des services de cette taille : ${h.ide} (d'après la DREES, 2023).`, br: () => `De ${CHAMPS.br.join(" à ")}. Dans la simulation, eux seuls poussent les brancards.` };
const bon = (k) => { const s = champ(k).value.trim(), x = Number(s); return s !== "" && Number.isInteger(x) && x >= CHAMPS[k][0] && x <= CHAMPS[k][1]; };
const aider = (k, h, montre = false) => { const p = $("#a-" + k), ok = bon(k), mal = !ok && montre; champ(k).setAttribute("aria-invalid", mal); p.className = mal ? "faute" : ""; p.textContent = mal ? `Un nombre entier, de ${CHAMPS[k][0]} à ${CHAMPS[k][1]}.` : AIDE[k](h).replace(/ ([:?!])/g, NB + "$1"); return ok; };
// Tant que l'on n'a pas touché un champ, il suit le nombre de passages.
const suivre = (montre) => {
  const ok = bon("visites"), n = ok ? +champ("visites").value : 70, h = habituel(n); if (ok) for (const k in h) if (!touches.has(k)) champ(k).value = h[k]; for (const k of NOMS) aider(k, h, montre === true || montre === k || champ(k).getAttribute("aria-invalid") === "true");
  const s = suppose(n), v = lire(); $("#suppose").textContent = `Pour le reste, nous supposons${NB}: ${touches.has("ide") || touches.has("br") ? "" : `${pl(v.ide, "infirmier")}, ${pl(v.br, "brancardier")}, `}${pl(s.ash, "agent d'entretien", "agents d'entretien")}, ${pl(s.sauv, "place")} de déchocage, ${pl(s.radio, "salle")} de radio, ${pl(s.scan, "scanner")}, ${s.irm ? pl(s.irm, "IRM", "IRM") : "pas d'IRM"}, ${pl(s.lits, "lit")} d'étage dont un tiers de libres.`;
};
for (const k of NOMS) { champ(k).addEventListener("input", () => { if (k !== "visites") touches.add(k); suivre(); }); champ(k).addEventListener("change", () => suivre(k)); }

/* ---------- Le calcul ---------- */
let partie = null; const premieres = (l) => { l = [...l].sort((a, b) => a.seed - b.seed); const n = l.findIndex((r, i) => r.seed !== GRAINE + i); return n < 0 ? l : l.slice(0, n); };
const arreter = () => { for (const w of partie?.w || []) w.terminate(); partie = null; marche.hidden = true; form.hidden = false; };
const lancer = (v) => {
  arreter(); sansRapport(); sortie.hidden = true; form.hidden = true; marche.hidden = false; const J = (partie = { v, w: [], R: [], i: 0, t: performance.now() }), barre = $("progress", marche), mot = $("p", marche), stop = $("button", marche); barre.value = 0; mot.textContent = "Les premières gardes commencent."; stop.textContent = "Arrêter"; dit.textContent = "Simulation en cours."; stop.focus({ preventScroll: true });
  const recu = (r) => {
    if (partie !== J) return false; J.R.push(r); const n = J.R.length, s = (performance.now() - J.t) / 1000 * (GARDES - n) / n; barre.value = n; mot.textContent = `${n}${NB}gardes sur ${GARDES}, jouées deux fois.${n > 5 && s > 3 ? ` Encore ${s > 90 ? pl(Math.round(s / 60), "minute") : pl(Math.ceil(s / 5) * 5, "seconde")} environ.` : ""}`; if (premieres(J.R).length >= ASSEZ) stop.textContent = `S'arrêter là`;
    if (n < GARDES) return true; finir(J, J.R); return false;
  };
  // Autant de travailleurs que l'appareil en supporte, en lui laissant de quoi respirer. Sans eux, une garde à la fois, entre deux images.
  const seul = async () => { while (partie === J && J.i < GARDES) { await new Promise((f) => setTimeout(f, 30)); if (partie !== J || !recu(comparer(GRAINE + J.i++, v))) return; } }, secours = () => { if (partie !== J || J.seul) return; J.seul = true; for (const w of J.w) w.terminate(); J.w = []; J.R = []; J.i = 0; seul(); };
  try { for (let k = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 2) - 1)); k--;) { const w = new Worker("/assets/jeu/mesure-worker.js", { type: "module" }), va = () => { if (J.i < GARDES) w.postMessage({ seed: GRAINE + J.i++, v }); }; J.w.push(w); w.onmessage = ({ data }) => { if (recu(data)) va(); }; w.onerror = (e) => { e.preventDefault?.(); secours(); }; va(); } } catch { secours(); }
};
// Arrêtée en route : on ne garde que les premières gardes, dans l'ordre. Les plus courtes finissent avant les autres ; les prendre toutes fausserait la moyenne.
$("button", marche).addEventListener("click", () => { const J = partie; if (!J) return; const R = premieres(J.R); if (R.length >= ASSEZ) return finir(J, R); arreter(); dit.textContent = "Simulation arrêtée."; $("button", form).focus(); });
const finir = (J, R) => { R.sort((a, b) => a.seed - b.seed); const v = J.v; arreter(); montrer(v, resumer(R)); };
form.addEventListener("submit", (e) => { e.preventDefault(); suivre(true); const v = valider(lire()); if (v) return lancer(v); const k = NOMS.find((k) => !bon(k)); if (k === "ide" || k === "br") $(".affiner").open = true; champ(k).focus(); });

/* ---------- Le résultat ---------- */
const montrer = (v, q) => {
  const { a, b, g, pc } = chiffres(q), nul = q.verdict !== "gain";
  sortie.innerHTML = `<div class="tete"><h2>${verdict(q)}</h2><p>${nb(b)}${NB}min avec Pouls, ${nb(a)}${NB}min sans, en moyenne sur ${q.gardes}${NB}gardes simulées de trois heures. Pour ${v.visites}${NB}passages par jour, ${v.box}${NB}box et ${pl(v.doc, "médecin")}.</p></div>
  ${q.deborde ? `<p class="alerte">Avec ces nombres, le service simulé déborde : des patients repartent sans soins ou ne sont toujours pas sortis quatre heures après la dernière arrivée. Il manque des places ou des soignants, et changer l'ordre ne suffit pas.</p>` : nul ? `<p class="alerte">${q.verdict === "moins" ? "L'équipe est trop chargée ou trop réduite pour que l'ordre aide : prévoir la suite n'apporte rien, et peut coûter un peu." : Math.abs(q.gain) >= 1 ? "D'une garde à l'autre, l'écart part dans un sens puis dans l'autre. Ces soixante gardes ne permettent pas de dire que Pouls fait gagner du temps, ni qu'il en fait perdre." : "Soit personne n'attend vraiment, soit ce sont les places ou les soignants qui manquent. Dans les deux cas, changer l'ordre n'y fait pas grand-chose."}</p>` : ""}
  <dl class="chiffres"><div><dt>d'attente simulée par patient : ${nb(b)}${NB}min au lieu de ${nb(a)}, avec la même équipe et les mêmes patients.</dt><dd>${signe(-pc, 0)}${NB}%</dd></div></dl>
  <div class="cadre colle">${nuage(q)}<p class="source">${etendue(q)} Ce sont des gardes simulées, pas des mesures faites chez vous.</p>
  <table class="tab mesures"><caption>Les mêmes patients, deux façons de choisir</caption><thead><tr><th scope="col">Simulé</th><th scope="col">Sans Pouls</th><th scope="col">Avec Pouls</th></tr></thead><tbody>${RANGS.map(([n, f]) => `<tr><th scope="row">${n}</th><td>${f(q.sans)}</td><td>${f(q.avec)}</td></tr>`).join("")}</tbody></table></div>
  <div class="btns bloc colle fin"><a class="btn" href="/#chez=${NOMS.map((k) => v[k]).join("-")}">Jouer dans cet hôpital</a><button class="btn alt" type="button" data-refaire>Changer les nombres</button></div>`.replace(/ ([:;?!])/g, NB + "$1");
  cout(q, sortie); rapport(v, q, sortie);
  $("[data-refaire]", sortie).addEventListener("click", () => { $("#nombres").scrollIntoView(); champ("visites").focus({ preventScroll: true }); });
  sortie.hidden = false; dit.textContent = "Simulation terminée. " + verdict(q); sortie.focus({ preventScroll: true }); sortie.scrollIntoView();
  if (new URLSearchParams(location.search).has("test")) window.__mesure = { v, q };
};
suivre();
