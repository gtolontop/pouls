// La partie : d'abord Pouls tient l'hôpital, en vitrine ; puis c'est à vous, sur une garde tirée au sort ; à la fin, le bilan
// et la même garde rejouée par Pouls. Ce fichier tient la caméra, les gestes, les panneaux et l'enchaînement des écrans.
import { createGL } from "../hero/gl.js";
import { attente as patienter, planDe } from "./attente.js";
import { createVue, label, bref, DIT, DIT_E, GEMIT } from "./vue.js";
import { createReperes, anchor } from "./reperes.js";
import { tirer, SCENARIOS, NIVEAUX } from "./garde.js";
import { FL, floorZ } from "./hopital.js";
import { profilDe, traitsDe } from "./profils.js";
import { villeDe, batirVille } from "./ville.js";
import { heureVue, lumiereA } from "./meteo.js";
import { createSim, appliquer, nomDe, gravVue } from "./moteur.js";
import { ageDit, lignes, parleur } from "./contexte.js";
import { pouls } from "./pouls.js";
import { garde as surMesure, valider } from "./mesure.js";
import { raconter, raisonDe } from "./pourquoi.js";
import { METIER, GRAV, svg } from "./icones.js";
import { page, resume, premiere, hm, min1 } from "./bilan.js";
import { rejeux, hopital, quoi } from "./rejeu.js";
import { jouer, son, basculer, vibrer, ecouter } from "./son.js";
import { triLevel } from "../hero/data.js";
import { personne, ligne, memoire, contexte, equipe, choisir as dialogue, seul, dire as accorde, plateau, SOUVENIRS } from "./dialogues.js";
import { MOTS } from "./evenements.js";
import { annonceDe, texteDe, PAROLES, FAMILLES, un, mots, bas, motifDe, plainteDe } from "./textes.js";

window.jeuLu = true; try { sessionStorage.removeItem("relance"); } catch {}
const V = "?v=70", RATE = .36, C30 = Math.cos(Math.PI / 6), clampv = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (u) => u * u * (3 - 2 * u), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const mem = { get: (k, d) => { try { return JSON.parse(localStorage.getItem("pouls-" + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem("pouls-" + k, JSON.stringify(v)); } catch {} } };
// Votre hôpital (/votre-hopital/) : ses nombres arrivent après le #, qui ne quitte pas le navigateur.
const chez = (g) => Object.values(g.lieu.mesure).join("-"), HOTE = (() => { const [visites, box, doc, ide, br] = location.hash.match(/^#chez=([\d-]+)$/)?.[1].split("-") || []; return valider({ visites, box, doc, ide, br }); })();
// cle : le nom d'une garde dans la mémoire du navigateur ; le 4 écarte les scores d'avant, quand les mêmes graines donnaient d'autres gardes.
const cle = (g) => "5:" + g.seed + g.niveau + (g.lieu?.mesure ? chez(g) : "") + (g.evenement?.cle || ""), alea = (l) => l[Math.floor(Math.random() * l.length)];
/** Ce que fait quelqu'un : le geste qui a son propre nom le garde. */
const fait = (T, mot = label) => (T.nom ? bas(T.nom) + (T.p && mot !== bref ? ", " + T.p.nom : "") : mot(T));
// Une garde au hasard, dans une sorte d'hôpital que l'on n'a pas vue depuis longtemps. GUIDE : la toute première.
const GUIDE = 101, neuve = (hasard = Math.random) => { const vus = mem.get("profils", []); let s = 1; for (let k = 0; k < 40; k++) { s = Math.floor(hasard() * 8999) + 1; if (!vus.includes(profilDe(s))) break; } return s; };
// Le plus gros d'une garde à préparer : le tirage, l'hôpital, sa ville, ses murs. Un générateur : d'un coup, ou par tranches entre deux images.
let auPlan = null; function* batir(seed, niveau, evt) { const garde = niveau === "mesure" ? surMesure(seed, HOTE, 60) : tirer(seed, niveau, null, null, evt); yield; const H = hopital(garde); auPlan?.(H); yield; yield* batirVille(H); yield* H.murer(); return { garde, H }; }
/** Un travail par étapes : pas() en fait une, et rend le résultat dès qu'il est là. */
const etapes = (g) => { const C = { fini: null, rate: null, pas: () => { if (C.rate) throw C.rate; if (!C.fini) try { const r = g.next(); if (r.done) C.fini = r.value; } catch (e) { throw (C.rate = e); } return C.fini; } }; return C; };
const attendre = () => new Promise((r) => setTimeout(r)), parTranches = async (C, ms, assez = null) => { do { await attendre(); const f = performance.now() + (document.hidden ? 1e9 : ms()); while (!C.pas() && performance.now() < f); } while (!C.fini && !assez?.()); };
const app = document.querySelector(".jeu"); if (app) start().catch((e) => { console.warn(e); window.sansJeu?.(); });

// Le cadrage de la première image, avant que la caméra existe : celui de vitrine, d'intro ou de cadrer.
const cadrage = (H, etat, W, Hh) => {
  const cs = getComputedStyle(app.querySelector(".attente")), grand = app.classList.contains("plein"), court = grand && Hh < 520, mob = W < 760 && !court, [a, b, c, d] = H.frame, X0 = (a - d) * C30, X1 = (c - b) * C30, Y0 = (a + b) / 2 - 12, Y1 = (c + d) / 2;
  const pad = (etat === "jeu" ? (court ? [48, 6, 54, 6] : mob ? [64, 6, 104, 6] : [66, W > 1080 ? 306 : 10, 96, 10]) : etat === "vitrine" ? (mob ? [8, 6, 50, 6] : [8, 8, 54, 8]) : [14, 14, 14, 14]).map((v, i) => v + (grand ? parseFloat(cs["padding" + ["Top", "Right", "Bottom", "Left"][i]]) || 0 : 0));
  const l = W - pad[1] - pad[3], h = Hh - pad[0] - pad[2], f = Math.min(l / (X1 - X0), h / (Y1 - Y0)), k = etat === "vitrine" ? Math.max(f * .97, 1.5) : Math.max(f, etat === "jeu" ? (court ? 1.75 : 2.05) : 1), m = H.byId.hall, u = etat !== "vitrine" && k > f * 1.02 ? .75 : 0, x = (X0 + X1) / 2, y = (Y0 + Y1) / 2;
  return { k, x: x + ((m.x + 105 - m.y - 30) * C30 - x) * u, y: y + ((m.x + 105 + m.y + 30) / 2 - 6 - y) * u, ox: pad[3] + l / 2, oy: pad[0] + h / 2 };
};

async function start() {
  // La première garde se bâtit pendant que les modèles arrivent : celle de l'adresse (?garde=12-express), ou la vitrine.
  const lu = new URLSearchParams(location.search), g0 = lu.get("garde")?.match(/^(\d{1,5})-(guide|express|calme|normal|dur|crise)$/), EVT0 = lu.get("evenement"), graine = Math.floor(Math.random() * 9000) + 1, apres = (s) => (s * 7 + 13) % 9973;
  // Un clic sur « Jouer » avant que tout soit là (veutJouer, dans la page) : c'est cette garde-là que l'on prépare.
  const veut = () => !g0 && !HOTE && !!window.veutJouer, aJouer = () => (mem.get("guide", 0) ? [neuve(), "express"] : [GUIDE, "guide"]), tot = veut() && aJouer();
  const A = patienter(app.querySelector(".scene"), (l, h) => cadrage(plan0, (g0 || HOTE) && !window.jeuPret ? "intro" : veut() || window.jeuPret ? "jeu" : "vitrine", l, h)); let plan0 = null; auPlan = (H) => { plan0 = H; A.plan(planDe(H)); };
  const base = etapes(g0 ? batir(+g0[1], g0[2], EVT0) : HOTE ? (function* () { return true; })() : tot ? batir(...tot, EVT0) : batir(apres(graine), "normal", false)); parTranches(base, () => 20).catch(() => {});
  const $ = (s) => app.querySelector(s), scene = $(".scene"), cv = $("canvas.gl"), ov = $("canvas.ov");
  // La carte graphique a lâché (un téléphone à court de mémoire) : même pendant le chargement, tout est à refaire, on recharge la page. Une fois par minute au plus ; au-delà, l'image de repli.
  cv.addEventListener("webglcontextlost", () => { const repartir = () => { if (document.hidden) return; document.removeEventListener("visibilitychange", repartir); const t = Date.now(); if (t - mem.get("lache", 0) < 6e4) return window.sansJeu?.(); mem.set("lache", t); location.reload(); }; document.addEventListener("visibilitychange", repartir); repartir(); });
  const gl = await createGL(cv, "/assets/art/", V, true); if (!gl) return window.sansJeu?.(); A.etape(.1);
  const vue = createVue(gl), rep = createReperes(ov.getContext("2d")), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  app.insertAdjacentHTML("beforeend", `
  <div class="tl pan"><div class="heure"><b>08:00</b><i><u></u></i></div><div class="vit"><button data-v="0" aria-label="Pause (espace)">${svg("pause")}</button><button data-v="1" class="on">×1</button><button data-v="2">×2</button><button data-v="4">×4</button></div></div>
  <div class="tr pan"><div class="sc moi"><small>Attente, vous</small><b>0<span>\u00a0min</span></b></div><div class="sc lui"><small title="Premier arrivé, premier servi">À battre</small><b>0<span>\u00a0min</span></b></div><div class="sc n"><small>Rentrés</small><b>0</b></div><div class="sc n pire"><small>Aggravés</small><b>0</b></div><button class="ic" data-a="son" aria-label="Son">${svg(son.on ? "son" : "muet")}</button><button class="ic" data-a="quitter" aria-label="Quitter la partie">${svg("x")}</button></div>
  <div class="liste pan" style="width:288px" aria-label="Tâches en attente"><h3>À faire <b></b></h3><ol></ol></div>
  <button class="suite pan" data-a="suite"></button><div class="equipe pan" aria-label="Votre équipe"></div><div class="moment pan" role="status"></div><div class="choix pan" role="dialog" aria-label="Qui envoyer ?"></div><div class="fiche pan" aria-live="polite"></div><div class="annonce" role="status"></div>
  <div class="vitrine"><p aria-live="off"></p><button data-a="autre" aria-label="Un autre hôpital">${svg("des")}<span>Un autre hôpital</span></button></div>
  <div class="choc"></div><div class="voile"><div class="carte"></div></div>`);
  const E = { heure: $(".heure b"), fil: $(".heure u"), moi: $(".moi b"), lui: $(".lui b"), luin: $(".lui small"), sor: $(".tr .n b"), pire: $(".pire b"), liste: $(".liste ol"), nb: $(".liste h3 b"), eq: $(".equipe"), choix: $(".choix"), fiche: $(".fiche"), ann: $(".annonce"), suite: $(".suite"), mom: $(".moment"), choc: $(".choc"), voile: $(".voile"), carte: $(".carte") };

  let S = null, H = null, garde = null, etat = "vitrine", vitesse = 1, sel = null, hov = null, fant = null, but = null, W = 0, Hh = 0, courbe = [], ordres = 0, chips = [], last = 0, visible = true, portraits = new Map(), revue = null, seedV = graine;

  /* ---------- La caméra ---------- */
  let murs = []; const cam = { x: 0, y: 0, k: 2, user: false, to: null }, iso = (x, y, z = 0) => [(x - y) * C30, (x + y) / 2 - z];
  const boxOf = ([a, b, c, d]) => { const l = [[a, b], [c, b], [a, d], [c, d]].map((q) => iso(...q)), u = l.map((q) => q[0]), v = l.map((q) => q[1]); return [Math.min(...u), Math.min(...v) - 12, Math.max(...u), Math.max(...v)]; };
  // La ville est une maquette (ville.js) : la caméra ne quitte pas son plateau, et le recul s'arrête quand on la voit entière.
  let ALL = [0, 0, 1, 1], LIM = [0, 0, 1, 1], TOUT = ALL; const cadre = () => { const [a, b, c, d] = villeDe(H).bornes; ALL = boxOf(H.frame); LIM = [a + 30, b + 30, c - 30, d - 30]; TOUT = boxOf([a, b, c, d]); TOUT[1] -= 70; };
  // Un téléphone se joue couché, comme un écran de PC : tenu debout, c'est la page qui se tourne (tourne). court : peu de hauteur.
  let pad = [8, 8, 8, 8], kMin = 1, tourne = false, court = false; const tactile = matchMedia("(pointer: coarse)").matches; const jeuOn = () => etat === "jeu" || etat === "revoir";
  const mid = () => [pad[3] + (W - pad[3] - pad[1]) / 2, pad[0] + (Hh - pad[0] - pad[2]) / 2], toScreen = (x, y, z = 0) => { const k = cam.k; return [pad[3] + (W - pad[3] - pad[1]) / 2 + ((x - y) * C30 - cam.x) * k, pad[0] + (Hh - pad[0] - pad[2]) / 2 + ((x + y) / 2 - z - cam.y) * k]; };
  const fitK = () => Math.min((W - pad[1] - pad[3]) / (ALL[2] - ALL[0]), (Hh - pad[0] - pad[2]) / (ALL[3] - ALL[1])), clamp = () => { cam.k = clampv(cam.k, kMin, 14); const p = cam.y + 6, d = cam.x / C30 / 2, [x, y] = [clampv(p + d, LIM[0], LIM[2]), clampv(p - d, LIM[1], LIM[3])]; if (x !== p + d || y !== p - d) [cam.x, cam.y] = iso(x, y, 6);
    // De loin, la maquette reste au milieu de l'écran, au lieu de filer dans un coin.
    for (const [n, i, v] of [["x", 0, W - pad[1] - pad[3]], ["y", 1, Hh - pad[0] - pad[2]]]) { const m = .45 * v / cam.k, a = TOUT[i] + m, b = TOUT[i + 2] - m; cam[n] = a < b ? clampv(cam[n], a, b) : (a + b) / 2; } };
  // En jeu, on s'ouvre assez près pour voir les gens, sur l'aile des urgences ; ailleurs, sur tout l'hôpital.
  const cadrer = (doux = false) => { const f = fitK(), k = Math.max(f, jeuOn() ? (court ? 1.75 : 2.05) : 1), m = H.byId.hall, q = [(ALL[0] + ALL[2]) / 2, (ALL[1] + ALL[3]) / 2], z = iso(m.x + 105, m.y + 30), u = k > f * 1.02 ? .75 : 0; q[0] += (z[0] - q[0]) * u; q[1] += (z[1] - q[1]) * u; cam.user = false; if (doux) cam.to = { x: q[0], y: q[1], k }; else { [cam.x, cam.y] = q; cam.k = k; cam.to = null; } };
  const aller = (x, y, k = cam.k) => { if (!suivi || sel?.p !== suivi) suivi = null; const [u, v] = iso(x, y, 6); cam.to = { x: u, y: v, k }; };
  // Suivre un patient : on le touche, la caméra reste avec lui jusqu'à sa sortie. Rien ne bouge tant qu'il est vers le milieu ; quand il
  // marche, un ressort amorti rattrape son pas sans à-coup. Glisser, pincer, la molette ou une flèche rendent la main ; le toucher à nouveau reprend.
  // Mouvements réduits : pas de glissement, un simple recadrage quand il sort du champ.
  let suivi = null; const elan = [0, 0], libre = () => { cam.user = true; cam.to = null; suivi = null; };
  const accompagner = (dt) => {
    if (!suivi) { elan[0] = elan[1] = 0; return; } if (suivi.gone) return choisir(null); const a = vue.actorOf(suivi); if (cam.to || doigts.size || sel !== suivi || !a || a.tx == null || a.hide) { elan[0] = elan[1] = 0; return; }
    const [u, v] = iso(a.x, a.y, 6 + floorZ(a.x, a.y)), l = W - pad[1] - pad[3], h = Hh - pad[0] - pad[2], q = [u - cam.x, v - cam.y], k = Math.max(cam.k, 1.9);
    if (calm) { if (Math.abs(q[0]) * cam.k > l * .4 || Math.abs(q[1]) * cam.k > h * .36) { cam.x = u; cam.y = v; clamp(); } return; }
    const m = [l * .07 / cam.k, h * .05 / cam.k], w = vitesse > 1 ? 3.4 : 2.4, vmax = Math.max(W, 520) * .7 / cam.k; if (k > cam.k * 1.001) cam.k *= (k / cam.k) ** (1 - Math.exp(-2.4 * dt));
    for (const i of [0, 1]) { const e = Math.sign(q[i]) * Math.max(0, Math.abs(q[i]) - m[i]); elan[i] = clampv(elan[i] + (w * w * e - 2 * w * elan[i]) * dt, -vmax, vmax); } cam.x += elan[0] * dt; cam.y += elan[1] * dt; clamp();
  };
  // Trop lent : la finesse baisse d'un cran, mais seulement entre deux gardes ; en pleine partie, le changement se verrait.
  // La finesse : si l'appareil ne suit pas deux fois de suite, l'image s'adoucit d'un cran ; elle ne remonte qu'à la garde suivante, pour ne pas osciller. Les deux secondes
  // qui suivent un chargement ne comptent pas : elles saccadent partout. On juge à la médiane : un accroc n'est pas une lenteur.
  // Un appareil vraiment à la peine garde d'abord sa finesse : le décor n'est plus redessiné à chaque image (gl.toile). Une image de plus d'un quart de seconde compte pour un quart de seconde.
  // Si c'est le calcul qui traîne, il se fait moins souvent, et les images se dessinent entre deux calculs (souple ; relais, plus bas).
  const FIN = gl.lent ? [2, 1] : [Math.max(2, Math.min(2.5, devicePixelRatio || 1)), 2, 1.5, 1.15]; let fin = 0, lots = [], total = 0, treve = 120, lourd = 0, calcul = 0, mou = 0, souple = false; const pace = (ms) => {
    if (!vue.built) return; const t0 = performance.now(); queueMicrotask(() => { calcul += (performance.now() - t0 - calcul) * .1; }); ms = Math.min(ms, 250);      // calcul : ce que l'image prend au processeur ; s'il est seul en cause, baisser la finesse n'y ferait presque rien : on attend longtemps
    if (treve > 0) { treve -= Math.max(1, ms / 16.7); return; } lots.push(ms); total += ms; if (lots.length < 90 && (total < 3000 || lots.length < 8)) return; const m = lots.sort((a, b) => a - b)[lots.length >> 1]; lots = []; total = 0;
    if (!souple) { mou = m > 26 && calcul > m * .3 ? mou + 1 : 0; if (mou > 1) { souple = true; relais.vider(); treve = 30; lourd = 0; return; } }
    if (m <= (souple ? 36 : 22)) { lourd = 0; return; } if (++lourd < (calcul > m * .75 ? 10 : 2)) return; const bas = fin > FIN.length - 2; if (gl.toile && bas) return; lourd = 0; treve = 30; if (!gl.toile && (m > 45 && calcul < m * .5 || bas)) { gl.toile = true; return; } gl.pr = FIN[++fin]; if (fin > 1) gl.riche = false; }; gl.pr = FIN[0];
  const mesurer = () => {
    const grand = app.classList.contains("plein"), tour = grand && tactile && innerHeight > innerWidth && innerWidth < 760; if (tour !== tourne) { tourne = tour; app.classList.toggle("tourne", tour); } app.style.width = tour ? innerHeight + "px" : ""; app.style.height = tour ? innerWidth + "px" : "";
    const cs = getComputedStyle(E.choc), en = ["Top", "Right", "Bottom", "Left"].map((k) => parseFloat(cs["padding" + k]) || 0), w0 = scene.clientWidth, h0 = scene.clientHeight; if (w0 < 60 || h0 < 60) return; W = w0; Hh = h0; court = grand && Hh < 520; const mob = W < 760 && !court, on = jeuOn(); pad = on ? (court ? [48, 6, 54, 6] : mob ? [64, 6, 104, 6] : [66, W > 1080 && etat === "jeu" ? 306 : 10, 96, 10]) : etat === "vitrine" ? (mob ? [8, 6, 50, 6] : [8, 8, 54, 8]) : etat === "intro" ? [14, 14, 14, 14] : [66, 10, 20, 10];
    if (grand) pad = pad.map((v, i) => v + en[i]); kMin = Math.min(fitK() * .85, (W - pad[1] - pad[3]) / (TOUT[2] - TOUT[0]), (Hh - pad[0] - pad[2]) / (TOUT[3] - TOUT[1])); const d = Math.min(2, devicePixelRatio || 1); ov.width = W * d; ov.height = Hh * d; if (!cam.user && etat !== "vitrine" && H) cadrer(); clamp();
  };
  new ResizeObserver(mesurer).observe(scene); addEventListener("resize", mesurer);
  const vis = (x, y, m = 30) => { const p = m * cam.k, a = pad[3] + (W - pad[3] - pad[1]) / 2 + ((x - y) * C30 - cam.x) * cam.k; if (!(a > -p && a < W + p)) return false; const b = pad[0] + (Hh - pad[0] - pad[2]) / 2 + ((x + y) / 2 - 6 - cam.y) * cam.k; return b > -p && b < Hh + p * 1.4; };      // toScreen, sans tableaux : une image en demande des milliers
  const jour = () => lumiereA((((garde.start + S.now) / 60) % 24 + 24) % 24);
  // En vitrine, la caméra suit Pouls : une décision, celui qu'il envoie, le geste auprès du patient, puis la suivante. De temps
  // en temps, l'hôpital entier. Un ressort amorti la porte : ni à-coup, ni coupe. La souris reprend la main ; au repos, le film repart.
  let film = null, prises = 0, vus = [], touche = 0; const ress = { x: 0, y: 0, k: 0 }, phrase = $(".vitrine p"), dit = (h) => { if (phrase.dataset.h !== h) { phrase.dataset.h = h; phrase.innerHTML = `<span>${h}</span>`; } };
  const BEAU = { arret: 9, nais: 8, rea: 8, bloc: 6, exam: 5, bilan: 5, soin: 5, move: 4, tri: 4, lit: 3, syn: 3, consult: 3, kine: 3, plug: 2, back: 2, bell: 2 };
  const prochain = () => {
    let b = null, bn = 0; for (const T of S.open) { if (!T.by || (T.state !== "go" && T.state !== "doing") || !T.p || !BEAU[T.kind]) continue; const a = vue.actorOf(T.by), q = anchor(vue, T); if (a?.tx == null || !q || (T.state === "doing" && S.now - T.t1 > .8)) continue; const n = BEAU[T.kind] + gravVue(T.p) * 1.5 + (T.state === "go" ? 3 : 0) - Math.hypot(a.x - q[0], a.y - q[1]) / 45 - (vus.includes(T.p) ? 5 : 0) - (vus.includes(T.by) ? 3 : 0); if (!b || n > bn) { b = T; bn = n; } } return b;
  };
  const cinema = (dt) => {
    if (calm) { dit("<b>Pouls</b> tient cet hôpital et choisit qui va où."); return; } if (cam.user) { if (performance.now() - touche < 6000 || doigts.size) return; cam.user = false; film = null; }
    const large = () => (film = { t: 0, fin: prises ? 6 : 3.2 }), etroit = W < 760, F = film ||= large(); F.t += dt; let x = (ALL[0] + ALL[2]) / 2, y = (ALL[1] + ALL[3]) / 2, k = Math.max(fitK() * .97, etroit ? 1 : 1.3);
    if (!F.T) { dit(`<b>Pouls</b> dirige ${S.staff.length} soignants pour ${S.pts.filter((p) => p.on_ && !p.old).length} patients.`); if (F.t > F.fin && vue.built) { const T = prochain(); if (T) { film = { T, s: T.by, t: 0, la: 0 }; vus = [T.p, T.by, ...vus].slice(0, 6); prises++; traits.push({ s: T.by, T, t: performance.now() / 1000 }); } } }
    else {
      const { T, s } = F, a = vue.actorOf(s), q = anchor(vue, T) || F.q; F.q = q; dit(`<b>Pouls</b> envoie ${esc(s.nom.split(" ")[0])} ${esc(quoi(T))}.`); const pres = clampv(Hh / (etroit ? 88 : 92), 3.2, 6);
      if (T.state === "doing" || T.state === "done" || T.state === "wait") F.la += dt; const [u1, v1] = iso(q[0], q[1], 8), [u0, v0] = a?.tx != null ? iso(a.x, a.y, 8) : [u1, v1], d = Math.max(Math.abs(u1 - u0) / (W * .55), Math.abs(v1 - v0) / (Hh * .42)); k = clampv(1 / Math.max(d, 1e-4), etroit ? 2.1 : 2.4, pres); const vers = T.state === "go" ? .42 : 1; x = u0 + (u1 - u0) * vers; y = v0 + (v1 - v0) * vers;
      if (F.la > 4.5 || F.t > 17 || (T.state === "gone" && F.t > 2) || (T.state === "done" && F.la > 2)) { const N = prises % 4 ? prochain() : null; if (N) { film = { T: N, s: N.by, t: 0, la: 0 }; vus = [N.p, N.by, ...vus].slice(0, 6); prises++; traits.push({ s: N.by, T: N, t: performance.now() / 1000 }); } else { if (prises % 4 === 0) prises++; large(); } }
    }
    // Un sujet lointain se rejoint en prenant du recul, et jamais à plus d'un demi-écran par seconde.
    const loin = Math.hypot(x - cam.x, y - cam.y); k = Math.min(k, Math.max(Math.min(W, Hh * 1.6) * .75 / Math.max(loin, 1), Math.min(k, 1.5)));
    const w = 1.9, port = (c, but, n) => { const e = (c - but) * w, v = ress[n]; ress[n] = v + (-2 * w * v - w * e) * dt; return c + ress[n] * dt; }, vmax = Math.max(W, 520) * .55 / cam.k, frein = Math.min(1, vmax / Math.max(loin * w * .37, 1e-6)); cam.x = port(cam.x, cam.x + (x - cam.x) * frein, "x"); cam.y = port(cam.y, cam.y + (y - cam.y) * frein, "y"); cam.k = Math.exp(port(Math.log(cam.k), Math.log(k), "k"));
  };

  /* ---------- Une garde ---------- */
  // Le retour de chaque chose, au moment et à l'endroit où elle arrive : rien n'est joué qui n'ait eu lieu dans la garde.
  let effets = []; const VERT = "#15803D", ROUGE = "#EF4444", rejoue = (e, c) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
  const effet = (o, c, mot = "", mal = false) => { if (!o || effets.length > 23) return; let t = performance.now() / 1000; if (mot) for (const q of effets) if (q.mot) t = Math.max(t, q.t + .8); effets.push({ o, c, mot, mal, a: Math.random() * 6, t }); };
  const tete = (p) => { const a = p && vue.actorOf(p); return a?.tx != null ? [a.body.hx ?? a.x, a.body.hy ?? a.y, a.body.hz ?? 14] : null; };
  const rate = (p, mot) => { effet(tete(p), ROUGE, mot, true); jouer("mal"); E.choc.className = "choc"; rejoue(E.choc, "mal"); if (!calm && etat === "jeu") rejoue(scene, "secoue"); if (etat === "jeu") vibrer([50, 40, 90]); };
  const reussi = (p, mot, k) => { effet(tete(p), VERT, mot); jouer(k); if (k === "sauve") { E.choc.className = "choc"; rejoue(E.choc, "bien"); if (etat === "jeu") vibrer([20, 30, 40]); } };
  // Devant ou derrière le but : dit seulement quand l'écart est net, et pas à tout bout de champ. Devancer Pouls se dit une fois.
  let devant = 0, devantT = 0, bientot = false, exploit = false; const duelDe = (c, l, P) => {
    if (guide || S.now < garde.duree * .15 || l == null) return; if (!exploit && P != null && S.now > garde.duree * .4 && c < P - .6) { exploit = true; annonce("<b>Vous devancez même Pouls</b>", "vert"); jouer("devant"); rejoue(E.moi.parentNode, "bond"); return; }
    const d = l - c, n = d > .6 ? 1 : d < -.6 ? -1 : 0; if (!n || n === devant || S.now - devantT < garde.duree * .14) return; const prem = !devant; devant = n; devantT = S.now; E.moi.parentNode.classList.toggle("mene", n > 0); if (prem && n < 0) return;
    annonce(n > 0 ? "<b>Vous êtes sous le temps à battre</b>" : "<b>Le temps à battre repasse devant</b>", n > 0 ? "vert" : ""); jouer(n > 0 ? "devant" : "derriere"); rejoue((n > 0 ? E.moi : E.lui).parentNode, "bond");
  };
  const evt_ = (k, o) => {
    vue.on(k, o); if (k === "transfert") vue.on("amb", { p: { pt: true, id: o.p.id, info: o.i }, C: o.C }); M.sur(k, o, S); parler(k, o); if (!jeuOn() || !S || duel) return; const p = o?.pt ? o : o?.p;
    if (k === "incident") return incident(o); if (k === "task" && o.dit) dire_(p, o.dit, 3);
    if (k === "task") jouer("pop"); if (k === "done" && o.by && !garde.seul.includes(o.role)) { if ((o.kind === "arret" || o.kind === "rea") && p && !p.late) { if (!p.sauve) { p.sauve = true; reussi(p, "Pris à temps", "sauve"); } } else { effet(anchor(vue, o), o.role === "ash" ? "#B88700" : METIER[o.role].c); jouer("ok"); } }
    if (k === "home") { reussi(p, p.info.f ? "Soignée" : "Soigné", "soigne"); rejoue(E.sor.parentNode, "bond"); } if (k === "worse" || k === "late") rejoue(E.pire.parentNode, "bond");
    if (k === "amb") { annonce(mot(p.info.grav === 4 ? "smur" : "amb", p), p.info.grav === 4 ? "rouge" : ""); jouer("amb"); } if (k === "arret") { annonce(mot("arret", p), "rouge", p); jouer("alerte"); }
    if (k === "worse") { annonce(mot("worse", p), "orange", p); rate(p, "S'aggrave"); } if (k === "late") { annonce(mot("late", p), "rouge", p); rate(p, "Trop tard"); } if (k === "psa") { annonce(mot("psa", p), "orange", p); dire_(p, PAROLES.psa, 3, "bad"); rate(p, p.info.f ? "Partie" : "Parti"); } if (k === "baby") { annonce(mot("baby", p), "vert", p); jouer("bebe"); }
    if (k === "panne") annonce(mot(o.on && o.mod.id === "scan" && garde.evenement?.cle === "scanner" ? "evt_scanner" : (o.on ? "on_" : "off_") + o.mod.sorte + (H.mods.filter((m) => m.sorte === o.mod.sorte).length > 1 && /^(radio|scan|irm)$/.test(o.mod.sorte) ? "1" : "")), o.on ? "orange" : "vert");
  };
  const heureLa = () => ((garde.start + S.now) / 60) % 24;
  /** Une annonce, dans une de ses variantes : toujours la même pour la même garde. q : un patient ou un soignant. */
  const mot = (k, q = null, x = {}) => { const i = q?.pt ? q.info : null, m = i ? motifDe(i) : ""; return mots(un(MOTS[k] || annonceDe(k, heureLa()), garde.seed + (q?.id ?? 0) * 7 + Math.floor(S.now)), q && (i ? i.f : q.f), { n: q && `<b>${esc(q.pt ? q.nom : q.nom.split(" ")[0])}</b>`, a: i && ageDit(i), l: q?.bed ? esc(bas(q.bed.name)) : "dans les étages", M: esc(m), m: m && esc(bas(m)), ...x }).replace(/\bde <b>(?=[AEIOUYÉÈÊÂÎÔH])/g, "d'<b>"); };
  /* ---------- Ce qu'ils se disent ----------
     Un dialogue (dialogues.js) quand deux personnes se rencontrent ; à défaut, un mot au vol. Rien n'est dit deux fois dans une garde, et rien ne change à son déroulé. */
  let M = memoire(), gens = new Map(), entendu = new Set(), anciens = mem.get("dits", []), fondT = 0, dernierFond = 0;
  const visible_ = (a) => { if (!a || a.tx == null || a.hide || a.al < .5 || cam.k <= (court ? 1.5 : 1.9)) return false; const [x, y] = toScreen(a.body.hx ?? a.x, a.body.hy ?? a.y, a.body.hz ?? 14), P = jeuOn() ? pad : [20, 0, 0, 0]; return x > P[3] + 10 && x < W - P[1] - 10 && y > P[0] + 14 && y < Hh - P[2] + 4; };
  const scene_ = () => plateau({ dit: vue.say, visible: visible_, places: () => (court || W < 760 ? 1 : 2) }); let plat = scene_();
  vue.parole = (a, l) => { if (duel || !plat.libre(a)) return null; const r = l.filter((s) => !entendu.has(s)), s = r.length ? alea(r) : null; if (s) entendu.add(s); return s; };
  const dire_ = (q, l, t = 2.6, ton = "") => { const a = q && vue.actorOf(q); if (a && l) vue.murmure(a, [].concat(l).map((s) => mots(s, q.pt ? q.info.f : q.f)), t, ton); };
  const qui = (p) => { let q = gens.get(p); if (!q) gens.set(p, (q = personne(p.info, { heure: ((garde.start + S.now) / 60) % 24, sc: garde.scenario, inn: !!p.old }))); return q; }, ctx = (p, sit) => contexte(p, qui(p), M, S, motifDe(p.info) + " " + plainteDe(p.info), sit);
  const urgent = (p) => !p.old && p.info.patience != null, role = (s, k = s.role) => ({ [k]: { a: vue.actorOf(s), f: s.f } }), famille = (p) => { const a = vue.actorOf(p); return a ? { p: { a, f: p.info.f, voix: urgent(p) ? qui(p).voix : "" }, ...(a.par ? { par: { a: a.par, f: a.par.f } } : {}), ...(a.par2?.al > .6 ? { par2: { a: a.par2, f: a.par2.f } } : {}) } : {}; };
  /** Joue le dialogue qui convient. gens_ : { p, par, ide, ... }, chacun { a : son corps dans la vue, f : une femme }. Rend vrai s'il commence. */
  const jouerScene = (sit, c, x, gens_, { sec = 99, valide } = {}) => {
    const la = Object.keys(gens_).filter((k) => gens_[k].a?.tx != null); if (!la.some((k) => visible_(gens_[k].a))) return false; const q = dialogue(sit, c, { x, sec, dispo: la, dits: entendu, anciens }); if (!q) return false;
    const L = q[1].map(([r, s]) => [gens_[r].a, accorde(s, { f: gens_.p?.f, fx: gens_[r].f, voix: r === "p" && !c.dur ? gens_.p.voix : "", x, o: { k: Math.round(c.w || 0), docx: gens_.doc?.f ? "e" : "" } }), sit === "sortie" && r === "p" ? "good" : sit === "colere" && r === "p" && !q[1].slice(0, q[1].findIndex((z) => z[1] === s)).some((z) => z[0] === "p") ? "bad" : ""]);
    if (!plat.jouer(sit, L, valide)) return false; entendu.add(q.id); dernierFond = vue.tr; return true;
  };
  const SITS = { tri: "tri", bilan: "bilan", syn: "resultat", consult: "consult", plug: "seance", rea: "vital", bloc: "bloc", move: "trajet", back: "retour" };
  const echange = (T) => {
    const p = T.p, s = T.by, i = p?.info; if (T.kind === "arret") return plat.silence(8); if (!p) return void (Math.random() < .5 && vue.murmure(vue.actorOf(s), DIT[T.kind], 2));
    const duo = T.kind === "rea" || T.kind === "bloc", sit = T.colere ? "colere" : T.famille ? "famille" : T.kind === "soin" ? (T.after ? "soin" : "debut") : T.kind === "lit" || (T.nom && p.old) ? "chambre" : T.kind === "exam" ? "examen" : SITS[T.kind], v = Math.max(1, allure()), c = sit && ctx(p, sit), R = { ...famille(p), ...role(s, sit === "soin" || sit === "debut" ? "ide" : s.role) }; if (duo && T.role !== "doc") return; if (T.kind === "rea") plat.silence(5);
    const o = { sec: T.est / RATE / v + 1.5, valide: () => !p.gone && (p.acts === T || T.state === "doing" || S.now - (T.t2 ?? S.now) < 1) }; if (duo) { if (T.mate.by) Object.assign(R, role(T.mate.by)); delete R.p; } if (sit === "famille") { const f = vue.actorOf(p)?.visit; if (f) R.fam = { a: f, f: f.f }; }
    if (sit) { c.nom = T.nom || (T.kind === "lit" ? "Installer au lit" : ""); if (sit === "trajet" || sit === "retour") { const k = (sit === "trajet" ? T.dest : T.place)?.kind; c.ex = k === "reveil" ? "" : k || ""; o.sec = Math.max(4, T.est / RATE / v); } if (jouerScene(sit, c, T.id, R, o)) return; }
    // Au tri, sans dialogue : une question, et sa plainte. Un petit enfant laisse parler l'adulte ; qui attend l'interprète, ou ne répond plus, se tait.
    if (T.kind === "tri" && !i.ctx?.b.langue && i.motif !== 15) { const d = plainteDe(i), k = i.age < 7 ? R.par : R.p, l = (i.age < 7 ? ["Qu'est-ce qui se passe ?", "Racontez-moi."] : i.age < 15 ? ["Alors, qu'est-ce qui t'arrive ?", "Raconte-moi."] : ["Qu'est-ce qui vous amène ?", "Racontez-moi.", "Dites-moi tout.", "Que vous arrive-t-il ?"]).filter((q) => !entendu.has(q)); if (k?.a && d !== "…" && l.length && plat.jouer("tri", [[R.ide.a, l[0]], [k.a, d]], o.valide)) { entendu.add(l[0]).add(d); return; } }
    if (Math.random() < .6) vue.murmure(R[sit === "soin" || sit === "debut" ? "ide" : s.role]?.a, (i.age < 15 && !p.old && DIT_E[T.kind]) || DIT[T.kind === "exam" && T.nom ? "bell" : T.kind], 2.2);
  };
  const parler = (k, o) => {
    if (!S || !vue.lively || !vue.built || duel) return; if (k === "arret") plat.silence(8); if (k === "begin" && o.by) return echange(o);
    if (k === "home" && urgent(o)) { const a = vue.actorOf(o); let s = null, m = 60; if (a?.tx != null) for (const q of S.staff) { const b = vue.actorOf(q), d = b?.tx != null && q.cur?.state !== "doing" && !q.off && plat.libre(b) ? Math.hypot(b.x - a.x, b.y - a.y) : 99; if (d < (q.cur ? Math.min(m, 30) : m)) { m = d; s = q; } } jouerScene("sortie", ctx(o, "sortie"), o.id, { ...famille(o), ...(s ? role(s, "s") : {}) }, { valide: () => !o.gone }); }
    if (k === "done" && o.kind === "arret" && o.role === "doc" && o.mate?.by) jouerScene("apres", { ...ctx(o.p), bon: +!o.p.late }, o.id, { ...role(o.by), ...role(o.mate.by) }); if (k === "done" && o.kind === "nais" && o.role === "doc" && o.mate?.by) jouerScene("naissance", ctx(o.p), o.id, { ...famille(o.p), ...role(o.by), ...role(o.mate.by) });
  };
  // Le fond : une fois par seconde, si rien ne se dit depuis un moment, un duo de voisins, un enfant, l'équipe au poste, ou quelqu'un tout seul.
  const fond = () => {
    if (!vue.lively || duel || guide || etat === "intro" || !vue.built) return; const x = Math.round(vue.tr), pres = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) < d;
    for (const p of S.pts) { if (p.pied === 1 && p.mv && !gens.get(p)?.apied) { if (jouerScene("apied", ctx(p), p.id, famille(p))) qui(p).apied = true; } if (p.amb && p.on_ && !p.place && !p.act && !gens.get(p)?.sec && p.info.motif !== 15 && gravVue(p) < 4) { const C = [...vue.carts.values()].find((C) => C.rider === vue.actorOf(p)), b = C?.crew?.[1]; if (b && jouerScene("secours", ctx(p), p.id, { ...famille(p), sec: { a: b, f: b.look.f } })) qui(p).sec = true; } }
    if (plat.en || vue.tr - dernierFond < (court ? 7 : 6)) return; const bout = S.now < 3 ? 0 : S.now > garde.duree - 5 ? 1 : null, poste = S.staff.filter((s) => { const a = vue.actorOf(s); return !s.cur && !s.off && !s.mv && visible_(a) && plat.libre(a); }), ok = () => { dernierFond = vue.tr; return true; };
    if (poste.length > 1 && (bout != null || x % 3 === 0)) for (let n = 0; n < poste.length; n++) { const p1 = poste[(x + n) % poste.length], a1 = vue.actorOf(p1), p2 = poste.find((q) => q !== p1 && pres(a1, vue.actorOf(q), 26)); if (!p2) continue; const rang = { ide: 0, doc: 1, br: 2, ash: 3 }, [a, b] = rang[p1.role] <= rang[p2.role] ? [p1, p2] : [p2, p1], k = b.role + (a.role === b.role ? "2" : ""), c = { ...equipe(b, M, S), q: k, bout }, o = { valide: () => [a, b].every((s) => !s.off && s.cur?.state !== "doing" && pres(vue.actorOf(a), vue.actorOf(b), 40)) }; if ((bout != null && jouerScene("releve", c, x, { ...role(a), ...role(b, k) }, o)) || jouerScene("collegues", c, x, { ...role(a), ...role(b, k) }, o)) return; }
    const la = S.pts.filter((p) => { const a = p.on_ && !p.old && !p.act && !p.moving && p.info.motif !== 15 && !p.gone && vue.actorOf(p); return a && !a.sleeping && a.pose !== "lieOut" && p.wait > 1.5 && plat.libre(a) && visible_(a); }), t0 = la.length ? x % la.length : 0;
    for (let n = 0; n < la.length; n++) {
      const p = la[(t0 + n) % la.length], c = ctx(p), R = famille(p), tient = (q) => () => ![p, q].some((z) => z.act || z.moving || z.gone); if (p.info.age < 15) { if (jouerScene("enfant", c, x, R, { valide: tient(p) })) return; continue; }
      if (p.sit && !p.sit.rec && !p.place) { const v = la.find((q) => q !== p && q.sit && !q.place && q.info.age >= 15 && q.info.motif !== 14 && !q.info.ctx?.b.langue && pres(R.p.a, vue.actorOf(q), 16)); if (v && jouerScene("voisins", { ...c, vm: v.known ? v.info.motif : -1 }, x, { ...R, v: { a: vue.actorOf(v), f: v.info.f } }, { valide: tient(v) })) return; }
      const q = seul(c, { x: x + n, dits: entendu }); if (q && (x + n) % 3 && plat.jouer("voisins", [[R.p.a, accorde(q[1], { f: p.info.f, o: { k: Math.round(p.wait) } })]])) { entendu.add(q.id); return ok(); }
      if (urgent(p) && p.known && !p.done && !p.su && !c.langue && GEMIT[p.info.motif] && vue.murmure(R.p.a, GEMIT[p.info.motif], 2.2)) return ok();
    }
  };
  const retenir = () => mem.set("dits", (anciens = [...new Set([...anciens, ...[...entendu].filter((q) => /^[a-z]+\d+$/.test(q))])].slice(-200)));
  // Les incidents : une annonce, un mot de l'intéressé, et l'équipe à jour. Tout vient du moteur, rien n'est décidé ici.
  const ABS = { smur: "smur_" }, incident = (o) => {
    const { k, p, s } = o; if (k === "alerte") { annonce(mot(o.cle, null, { k: o.n }), "orange"); return jouer("amb"); }
    if (k === "panne" || k === "coupure" || k === "lits") return annonce(mot((o.on ? "on_" : "off_") + (o.quoi || k)), o.on ? "orange" : "vert"); if (k === "fuite") return annonce(mot(k), "orange");
    if (s) { if (k === "renfort") faireEquipe(); if (sel?.sig) choix(sel); annonce(mot(k === "absence" ? ABS[o.cause] || o.cause : k, s), k === "absence" ? "orange" : "vert"); if (k !== "absence") dire_(s, PAROLES[k], 2.2, "good"); return; }
    annonce(mot(k === "transfert" && /^(scan|bloc|rea|psy|mater|pedia|lit)$/.test(o.pour) ? "transfert_" + o.pour : k, p), ["colere", "fugue", "chute"].includes(k) ? "orange" : "", p); if (PAROLES[k]) dire_(p, PAROLES[k], 3, k === "colere" ? "bad" : "");
  };
  // Un événement imposé par l'adresse (evenements.js) : il vaut pour toutes les gardes de la page, sauf la vitrine.
  let EVT = null;
  // Préparer une garde : la bâtir, puis ce qui s'y est déjà passé (mener).
  function* preparation(seed, niveau, evt, mener, base = etapes(batir(seed, niveau, evt))) {
    while (!base.pas()) yield; const { garde, H } = base.fini, M = memoire(); let s = null;
    // Tant que la garde n'est pas à l'écran, ses événements ne vont que dans sa mémoire.
    s = raconter(createSim(garde, H, { on: (k, o) => { if (s && S === s) return evt_(k, o); if (k === "done" && o.p) (o.p.fl ??= {})[o.kind] = 1; M.sur(k, o, s); } })); yield; if (mener) yield* mener(s); return { garde, H, M, s };
  }
  const chantier = (seed, niveau, evt = EVT, mener = null, base) => Object.assign(etapes(preparation(seed, niveau, evt, mener, base)), { seed, niveau, evt });
  // D'avance, pendant que l'image tourne : la garde que « Jouer » ouvrira, et la vitrine suivante. Prêtes ou non, elles s'ouvrent au clic : ce qui manque se finit alors d'un coup. Chaque tranche prend un cinquième de la durée d'une image.
  let prete = null, suivante = null, prepare = false, duree = 16; const sort_ = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
  const davance = async () => {
    if (prepare || !vue.built || vue.tr < 2 || (prete && suivante)) return; prepare = true; const g = !mem.get("guide", 0);
    try { await parTranches(prete ? (suivante = autreVitrine(sort_)) : (prete = chantier(g ? GUIDE : neuve(sort_), g ? "guide" : "express", EVT0)), () => clampv(duree / 5, 4, 20)); } finally { prepare = false; }
  };
  const poser = (seed, niveau, { fresh = true, C = null } = {}) => { if (!C && prete?.seed === seed && prete.niveau === niveau && prete.evt === EVT) { C = prete; prete = null; } C ||= chantier(seed, niveau); while (!C.pas()); treve = 120; lots = []; total = lourd = 0; if (souple) { souple = false; mou = 1; relais.vider(); } if (fin) gl.pr = FIN[--fin], gl.riche = fin < 2; else gl.toile = gl.lent; garde = C.fini.garde; H = C.fini.H; cadre(); suivi = null; M = C.fini.M; gens = new Map(); entendu = new Set(); plat = scene_(); fondT = dernierFond = 0; duel = null; const s = (S = C.fini.s); vue.load(s, { fresh: fresh && !calm }); sel = hov = null; portraits = new Map(); chips = []; for (const r of rows.values()) r.remove(); rows.clear(); hate = 1; creux = 0; app.classList.remove("file"); courbe = [0]; file.length = 0; annT = 0; traits = []; effets = []; guide = null; app.classList.remove("guide"); E.mom.dataset.m = ""; devant = 0; devantT = 0; bientot = exploit = false; but = null; E.luin.textContent = "À battre"; E.lui.style.color = "var(--ink)"; E.lui.parentNode.style.display = niveau === "guide" ? "none" : ""; E.moi.parentNode.classList.remove("mene"); ncmd = 0; duel = null; E.mom.classList.remove("on"); return s; };
  // Ce que Pouls décide, au moment où il le décide : un trait, de celui qui part à celui qui l'attend.
  let traits = [], ncmd = 0, duel = null; const ordresDe = () => { const t = performance.now() / 1000; for (; ncmd < S.cmds.length; ncmd++) { const c = S.cmds[ncmd]; if (c.by === "pouls" && c.k === "a" && etat === "revoir") traits.push({ s: c.S, T: c.T, t }); } traits = traits.filter((q) => t - q.t < 1.7); effets = effets.filter((q) => t - q.t < (q.mot ? 2.1 : .8)); };
  const autreVitrine = (hasard = Math.random, base) => chantier((seedV = apres(seedV)), "normal", false, function* (s) { s.policy = pouls(); const fin = 14 + 30 * hasard(); while (s.now < fin) { s.advance(Math.min(fin, s.now + .25)); yield; } }, base);
  const vitrine = (fresh = true, C = suivante || autreVitrine()) => { if (C === suivante) suivante = null; EVT = EVT0; etat = "vitrine"; app.dataset.etat = etat; poser(C.seed, C.niveau, { fresh, C }); ncmd = S.cmds.length; vitesse = 1; cam.user = false; cam.to = null; film = null; prises = 0; vus = []; ress.x = ress.y = ress.k = 0; mesurer(); cam.k = Math.max(fitK() * .97, 1.5); cam.x = (ALL[0] + ALL[2]) / 2; cam.y = (ALL[1] + ALL[3]) / 2; fermer(); };

  /* ---------- Les écrans ---------- */
  const carte = (html, cls = "") => { E.carte.className = "carte " + cls; E.carte.innerHTML = html; app.classList.add("voilee"); E.carte.scrollTop = 0; E.carte.querySelector(".b1")?.focus({ preventScroll: true }); }, fermer = () => { app.classList.remove("voilee"); choix(null); };
  const plein = (on) => { app.classList.toggle("plein", on); document.documentElement.classList.toggle("jeu-plein", on); son.actif = on; mesurer(); };
  // Sur un téléphone : le plein écran et le mode paysage quand le navigateur le permet ; sinon la page se tourne toute seule.
  const ecran = async (on) => { if (!tactile) return; try { if (on) { await document.documentElement.requestFullscreen?.({ navigationUI: "hide" }); await screen.orientation?.lock?.("landscape"); } else if (document.fullscreenElement) await document.exitFullscreen(); } catch {} mesurer(); };
  const passe = (g) => mem.get("gardes", []).find((q) => q.k === cle(g)); let defi = 0;
  let choisi = { seed: 1, niveau: "express", force: null };
  const intro = (seed = neuve(), niveau = choisi.niveau, fresh = true) => {
    etat = "intro"; app.dataset.etat = etat; choisi = { seed, niveau, force: null }; plein(true); poser(seed, niveau, { fresh }); fant = null; mesurer(); cadrer(); const C = SCENARIOS[garde.scenario];
    const old = passe(garde), rec = defi ? `À battre : <b>${min1(defi)}\u00a0min</b> d'attente par patient.` : old?.w ? `Votre record : <b>${min1(old.w)}\u00a0min</b> par patient. ${old.b != null ? `À battre : ${min1(old.b)}.` : ""}` : "";
    carte(`<small>${nomGarde(garde)}, <span class="h">${hm(garde.start)} – ${hm(garde.start + garde.duree)}</span></small><h2>${defi ? "On vous lance un défi." : "Votre garde commence."}</h2><p>${rec || texteDe(C, garde.seed, garde.start / 60)}</p>${mem.get("guide", 0) ? "" : `<p>Touchez une bulle, puis le soignant à envoyer. Le but\u00a0: moins d'attente que «\u00a0premier arrivé, premier servi\u00a0».</p>`}<footer><button class="b1" data-a="partir">Commencer</button></footer>`, "intro");
  };
  // Le nom de l'hôpital et ce qui le distingue : « Hôpital de montagne : 4 radios, pas d'IRM, 2 médecins ».
  const nomGarde = (g) => (g.lieu ? `${g.lieu.nom} : ${traitsDe(g.lieu, g.staff)}` : "Première garde");
  const vu = (g) => { if (g.profil) mem.set("profils", [...mem.get("profils", []).filter((k) => k !== g.profil), g.profil].slice(-9)); };
  // Jouer : la garde s'ouvre tout de suite, sans écran entre les deux. La toute première fois, on vous accompagne.
  const lancer = (seed = prete?.niveau === "express" ? prete.seed : neuve(), niveau = "express", fresh = true) => { plein(true); const g = !mem.get("guide", 0); poser(g ? GUIDE : seed, g ? "guide" : niveau, { fresh }); fant = null; partir(); if (g) guide = { i: 0, T: null, qui: null, t: 0 }; else { annonce(`<b>${nomGarde(garde)}.</b> ${texteDe(SCENARIOS[garde.scenario], garde.seed, garde.start / 60)}`); annonce("<b>À battre :</b> premier arrivé, premier servi"); }; app.classList.toggle("guide", g); };
  // Sur un appareil lent, ouvrir une garde fige la page un instant : le plan du nouvel hôpital s'affiche d'abord, et la scène vient par-dessus. cout : ce qu'a pris la première, en ms.
  let cout = 0, ouvre = false; const ouvrir = async () => {
    if (cout < 150) return lancer(); if (ouvre) return; ouvre = true; plein(true); fermer(); app.classList.remove("pret"); A.rouvrir(); plan0 = null; auPlan = (H) => { plan0 = H; A.plan(planDe(H)); }; const [s, n] = aJouer(), C = prete ||= chantier(s, n);
    try { await parTranches(C, () => 40); if (!plan0) auPlan(C.fini.H); auPlan = null; await new Promise((r) => setTimeout(r, 400)); lancer(C.seed, C.niveau, false); } finally { auPlan = null; ouvre = false; ouvert = false; }
  };
  /* La première garde : un geste par métier, puis une urgence vitale. L'horloge s'arrête à chaque question ; une phrase à la fois, et jamais d'autre écran. */
  let guide = null; const LECON = [
    { k: "syn", mot: "{n} attend ses résultats : c'est au médecin." }, { k: "move", mot: "{n} doit passer une radio : c'est au brancardier." },
    { k: "tri", mot: "{n} vient d'arriver : un infirmier l'évalue.", va: "Un patient arrive à pied." }, { k: "rea", role: "doc", mot: "Rouge, c'est vital : un médecin, tout de suite.", va: "Le SMUR amène une urgence vitale." }, { k: "rea", role: "ide", mot: "Il faut aussi un infirmier." }];
  const dire = (html, seul = false) => { html = html.replace(/ ([:;!?»])/g, "\u00a0$1"); if (E.mom.dataset.m === html) return; E.mom.dataset.m = html; E.mom.innerHTML = `<p>${html}</p>${seul ? "" : `<button data-a="passer">Passer</button>`}`; E.mom.classList.add("on"); }, finGuide = () => { guide = null; mem.set("guide", 1); app.classList.remove("guide"); E.mom.classList.remove("on"); E.mom.dataset.m = ""; if (etat === "jeu" && !vitesse) vit(1); };
  const viser = (T) => { const q = anchor(vue, T); if (q) { const [u, v] = iso(...q), k = Math.max(cam.k, court ? 2.8 : 3.4); cam.to = { x: u + (court ? 60 : 0) / k, y: v + (court ? 25 : 50) / k, k }; } };
  const suivreGuide = (dt) => {
    const G = guide; if (!G || etat !== "jeu" || !vue.built) return; G.t += dt; const L = LECON[G.i], v = (x) => vitesse !== x && vit(x);
    if (!L) { dire("Le plus grave d'abord : rouge, puis orange. <b>À vous !</b>", true); v(1); if (!G.fin) { G.fin = true; cadrer(true); } if (G.t > 5) finGuide(); return; }
    if (!G.i && G.t < 1.2 && !G.T) return v(1);
    // Envoyé : on le regarde partir, puis la suite.
    if (G.qui) { dire(`<b>${esc(G.qui.nom.split(" ")[0])}</b> y va.`); v(1); if (G.t > (L.k === "rea" ? 1 : 2)) { G.i++; G.qui = G.T = null; G.t = 0; } return; }
    if (!G.T) { G.T = S.open.find((T) => T.kind === L.k && T.state === "open" && (!L.role || T.role === L.role)) || null; if (!G.T || anchor(vue, G.T) == null) { G.T = null; if (L.va) dire(L.va); const a = L.k === "tri" && vue.actorOf(S.pts.find((q) => q.triT || (!q.old && !q.known && !q.amb)) || {}); if (a?.tx != null) { const [u, w] = iso(a.x, a.y, 6), k = court ? 2.6 : 3.2; cam.to = { x: u, y: w + 40 / k, k }; } v(G.t > 1 ? 4 : 1); return; } G.t = 0; viser(G.T); }
    if (G.T.by) { G.qui = G.T.by; G.t = 0; return; } if (!S.open.includes(G.T)) { G.T = null; G.i++; return; } v(0); const n = `<b>${esc(G.T.p.nom)}</b>`;
    if (sel === G.T) { const s = S.staff.filter((q) => q.role === G.T.role && !q.off).sort((a, b) => eta(G.T, a) - eta(G.T, b))[0]; dire(`<b>${esc(s.nom.split(" ")[0])}</b> est ${s.f ? "la" : "le"} plus proche : <b>touchez son nom.</b>`); } else dire(`${mots(L.mot, G.T.p.info.f, { n })} <b>Touchez sa bulle.</b>`);
  };
  let R = null; const suivreRegle = () => { R = rejeux(garde); but = R.but; fant = R.fant; };
  const adresse = () => (garde.lieu?.mesure ? `/#chez=${chez(garde)}` : `?garde=${garde.seed}-${garde.niveau}${EVT ? "&evenement=" + EVT : ""}`), partir = () => {
    if (!document.fullscreenElement) ecran(true);
    fermer(); etat = "jeu"; app.dataset.etat = etat; if (garde.seul.length) S.policy = pouls(garde.seul); vitesse = 1; ordres = 0; courbe = [0]; faireEquipe(); vit(1); mesurer(); cadrer(); jouer("debut"); const g = garde; setTimeout(() => { if (garde === g && etat === "jeu") { if (g.niveau !== "guide") suivreRegle(); } }, 900); vu(garde);
    history.replaceState(null, "", adresse());
  };
  const quitter = () => { retenir(); E.mom.classList.remove("on"); ecran(false); plein(false); history.replaceState(null, "", location.pathname); vitrine(); };
  let resultat = null;
  const finir = async () => {
    etat = "bilan"; app.dataset.etat = etat; choix(null); effets = []; retenir(); jouer("fin"); const moi = S, vous = moi.score(); mem.set("guide", 1); if (garde.niveau === "guide") { finGuide(); detail = false; resultat = { garde, S: moi, vous, premiere: true }; return montrer(); } carte(`<header><small>Fin de garde</small><h2>Pouls rejoue votre garde</h2><p>Mêmes patients, mêmes minutes.</p></header><div class="jauge"><i></i></div>`, "calcul"); const j = E.carte.querySelector(".jauge i"); await attendre();
    if (!but) suivreRegle(); while (!but.avancer(14)) await attendre(); while (!fant.avancer(14)) await attendre(); const cmds = moi.cmds.filter((c) => c.by !== "pouls"), g = R.tranches(cmds); let r = g.next(); while (!r.done) { j.style.width = r.value * 100 + "%"; await attendre(); r = g.next(); }
    const lui = fant.S.score(), regle = but.S.score(), old = passe(garde), hist = mem.get("gardes", []).filter((q) => q.k !== cle(garde)); hist.push({ k: cle(garde), d: Math.round((vous.wait - lui.wait) * 10) / 10, w: Math.min(old?.w || 1e9, Math.round(vous.wait * 10) / 10), l: Math.round(lui.wait * 10) / 10, b: Math.round(regle.wait * 10) / 10 }); mem.set("gardes", hist.slice(-60)); await new Promise((q) => setTimeout(q, 500)); if (etat !== "bilan") return;
    detail = false; resultat = { garde, S: moi, F: fant, vous, lui, but: regle, fins: r.value.fins, cmds, defi, stats: { n: hist.length, m: hist.reduce((a, q) => a + q.d, 0) / hist.length }, courbes: [courbe, fant.c] }; montrer();
  };
  let detail = false; const montrer = () => { etat = "bilan"; app.dataset.etat = etat; mesurer(); if (resultat.premiere) carte(premiere(resultat), "fin"); else if (detail) carte(page(resultat), "bilan"); else carte(resume(resultat, resultat.garde.lieu?.nom || "Première garde"), "fin"); };
  // Un moment du bilan : la scène telle que vous l'aviez laissée, votre choix, celui de Pouls. Puis on le laisse faire.
  const moment = (i) => {
    const R = resultat, q = R.fins[i]; fermer(); poser(R.garde.seed, R.garde.niveau, { fresh: false, C: chantier(R.garde.seed, R.garde.niveau, EVT, function* (s) { if (R.garde.seul.length) s.policy = pouls(R.garde.seul); appliquer(s, R.cmds, q.t); }) }); revue = R; ncmd = S.cmds.length; etat = "revoir"; app.dataset.etat = etat; E.luin.textContent = "Pouls"; E.lui.style.color = ""; faireEquipe(); vit(0); mesurer();
    E.mom.innerHTML = `<p><b>${hm(garde.start + q.t)}</b> ${esc(q.texte)}</p><button class="b1" data-a="suivre">${svg("play")}Voir la suite</button><button data-a="quitter">Retour au bilan</button>`; E.mom.classList.add("on");
    const T = S.task(q.key), s = S.staff[q.s], v = q.by != null && q.by !== q.s ? S.staff[q.by] : null; duel = { T, s, v }; vue.frame(.01, { vis: () => true, night: 0, rate: RATE }); const a = vue.actorOf(s), b = T && anchor(vue, T); if (a && b) { const z = v && vue.actorOf(v), pt = [iso(a.x, a.y, 6), iso(b[0], b[1], 6), ...(z?.tx != null ? [iso(z.x, z.y, 6)] : [])], u0 = Math.min(...pt.map((q) => q[0])), u1 = Math.max(...pt.map((q) => q[0])), v0 = Math.min(...pt.map((q) => q[1])), v1 = Math.max(...pt.map((q) => q[1])); libre(); const h = E.mom.offsetHeight + 10, k = clampv(Math.min(W * .62 / (u1 - u0 + 20), (Hh - pad[0] - pad[2] - h) * .8 / (v1 - v0 + 14)), kMin, 7); cam.to = { x: (u0 + u1) / 2, y: (v0 + v1) / 2 - 6 + h / 2 / k, k }; }
  };
  const suivre = () => { duel = null; ncmd = S.cmds.length; E.mom.classList.remove("on"); S.policy = pouls(); ordresDe(); vit(1); };
  const revoir = () => { const R = resultat; fermer(); revue = R; poser(R.garde.seed, R.garde.niveau); S.policy = pouls(); etat = "revoir"; app.dataset.etat = etat; E.luin.textContent = "Pouls"; E.lui.style.color = ""; faireEquipe(); vit(2); mesurer(); cadrer(); };

  /* ---------- L'équipe et la liste ---------- */
  const enCours = (s, mot = label) => { if (s.off) return [{ smur: "Au SMUR", malaise: "Se repose" }[s.off] || "Absent" + (s.f ? "e" : ""), 0]; if (!s.cur) return ["Libre", 1]; const T = s.cur; if (T.apres) return [T.apres, 0]; return [T.state === "wait" ? (T.pret && !T.pret.on ? "Attend le patient" : "Attend un collègue") : fait(T, mot).replace(/^./, (c) => c.toUpperCase()), 0]; };
  const faireEquipe = () => {
    E.eq.replaceChildren(); chips = S.staff.filter((s) => !garde.seul.includes(s.role)).map((s, i) => { const b = document.createElement("button"); b.className = "chip"; b.style.setProperty("--m", METIER[s.role].c); b.innerHTML = `<canvas width="88" height="128"></canvas><span><b>${esc(s.nom.split(" ")[0])}</b><small></small></span><i class="av"><u></u></i><em></em>`; b.title = `${s.f && METIER[s.role].unf || METIER[s.role].un} · touche ${(i + 1) % 10}`; b.addEventListener("click", () => surEquipe(s)); E.eq.append(b); const p = portraits.get(s.id); if (p) b.querySelector("canvas").getContext("2d").drawImage(p, 0, 0); return { s, b, cv: b.querySelector("canvas"), st: b.querySelector("small"), av: b.querySelector("u"), q: b.querySelector("em"), k: "" }; });
  };
  const min_ = (v) => (v < .75 ? "tout de suite" : `${Math.max(1, Math.round(v))}\u00a0min`), couleur = (T) => (T.p && GRAV[gravVue(T.p)]) || "#CBD5E1";
  const coupe = (T, s) => T.hurry && S.coupable(s) && s.cur !== T, eta = (T, s) => { if (coupe(T, s)) return S.travel(S.pos(s), T); const a = S.freeOf(s) ? { t: 0, loc: S.pos(s) } : S.avail(s); return a.t + S.travel(a.loc, T); };
  // Ce que l'on retarde en envoyant s : la tâche la plus pressante qui reste, et les minutes qu'elle y perd.
  const perte = (T, s, l) => { const o = S.open.filter((q) => q !== T && q.role === T.role && q.state === "open" && !q.by && q.p).sort(tri)[0]; if (!o) return null; const avant = Math.min(...l.map((z) => eta(o, z))), apres = Math.min(...l.filter((z) => z !== s).map((z) => eta(o, z)), eta(T, s) + T.est + S.travel(S.target(T), o)); return apres - avant >= 2.5 ? { o, m: Math.round(apres - avant) } : null; };
  // Le plus grave d'abord, d'après ce que l'on sait : avant le tri, un patient passe juste après les orange.
  const presse = (T) => (T.p ? gravVue(T.p) || 1.6 : T.kind === "clean" ? 1.5 : .5), tri = (a, b) => presse(b) - presse(a) || a.t0 - b.t0;
  const rows = new Map(), reste = document.createElement("li"); let hudT = 0, hate = 1, creux = 0; reste.style.cssText = "padding:0 14px;font-size:13px;line-height:34px;color:var(--mute)";
  // Le lieu, en assez court pour tenir sur la ligne : « Méd. 2, lit 1 ».
  const lieuBref = (n) => n.replace("Médecine", "Méd.").replace("Chirurgie", "Chir.").replace("Cardiologie", "Cardio").replace("Réanimation", "Réa").replace("Gériatrie", "Gér.").replace("Psychiatrie", "Psy").replace("Déchocage", "Déch.").replace("Consultation", "Consult.").replace("Oncologie, fauteuil", "Onco").replace(/^Oncologie (\d+), fauteuil/, "Onco $1,").replace(/^(Dialyse \d+), fauteuil/, "$1,").replace(/^Psychiatrie (\d+), lit 1/, "Psy $1").replace("Bloc op.", "Bloc").replace("Dialyse, fauteuil", "Dialyse").replace("Sas des ambulances", "Sas");
  // Plus rien à lancer : le temps passe plus vite, tout seul, jusqu'à la prochaine tâche ; le moteur, lui, compte les mêmes minutes. Un patient choisi, un soin
  // grave que personne ne peut prendre, ou la première leçon : l'allure ne change pas.
  const allure = () => vitesse && Math.max(vitesse, hate), filer = (l, dt) => { const vide = vitesse && !guide && !sel && !duel && !l.some((T) => (T.p && gravVue(T.p) >= 3) || S.staff.some((s) => s.role === T.role && !s.off && !s.part && !complet(T, s))); creux = vide ? creux + dt : 0; hate = creux < .5 ? 1 : Math.min(creux < 2.5 ? 3 : 5, hate + dt * 2.5); app.classList.toggle("file", hate > vitesse); };
  const hud = (dt) => {
    const c = S.score(), put = (e, v) => { if (e.textContent !== v) e.textContent = v; }; put(E.heure, hm(garde.start + S.now)); E.fil.style.transform = `scaleX(${Math.min(1, S.now / garde.duree)})`; const mn = (e, v) => { const s = min1(v); if (e.dataset.v !== s) { e.dataset.v = s; e.innerHTML = `${s}<span>\u00a0min</span>`; } };
    const F = etat === "revoir" ? null : but; mn(E.moi, etat === "revoir" ? revue.courbes[0][Math.min(garde.duree, Math.floor(S.now))] ?? c.wait : c.wait); const m = Math.min(garde.duree, Math.floor(S.now)), lu = F && F.c[Math.min(m, F.c.length - 1)]; mn(E.lui, etat === "revoir" ? c.wait : lu || 0); if (etat === "jeu" && F) { if (F.c.length > m) duelDe(c.wait, lu, fant?.c.length > m ? fant.c[m] : null); if (!bientot && S.now > garde.duree - 10) { bientot = true; annonce("Fin de garde dans <b>10 minutes</b>"); } } put(E.sor, String(c.out)); put(E.pire, String(c.worse + c.late)); E.pire.parentNode.classList.toggle("mal", c.worse + c.late > 0);
    while (courbe.length <= Math.min(garde.duree, Math.floor(S.now))) courbe.push(c.wait); if (!jeuOn()) return;
    for (const q of chips) { const { s } = q, [txt, lib] = enCours(s, bref); put(q.st, txt); const T = s.cur, f = T?.state === "doing" ? clampv((S.now - T.t1) / (T.dur || T.est || 1), 0, 1) : T && s.mv ? clampv((S.now - s.mv.t0) / (s.mv.t1 - s.mv.t0 || 1), 0, 1) : 0, k = `${lib}${T?.state === "doing"}${sel === s}${sel?.sig && sel.role === s.role}${s.queue.length}${s.off}`; q.av.style.transform = `scaleX(${f})`; if (k !== q.k) { q.k = k; q.b.className = `chip${lib ? " libre" : ""}${T?.state === "doing" ? " fait" : ""}${sel === s ? " sel" : ""}${s.off || (sel?.sig && sel.role !== s.role) ? " non" : ""}`; q.q.textContent = s.queue.length ? "+" + s.queue.length : ""; } }
    if (etat !== "jeu") return; const l = S.open.filter((T) => T.state === "open" && !T.by && !garde.seul.includes(T.role)).sort(tri), n0 = Hh > 640 ? Math.floor((Hh - 250) / 46) : 5, n = l.length > n0 ? n0 - 1 : n0; filer(l, dt); put(E.nb, l.length ? String(l.length) : ""); app.classList.toggle("rien", !l.length); put(E.suite, l.length ? `${l.length} à faire` : app.classList.contains("file") ? "Tout est lancé, avance rapide" : "Tout est lancé"); const vu = new Set();
    l.slice(0, n).forEach((T, i) => { vu.add(T.id); let r = rows.get(T.id); if (!r) { r = document.createElement("li"); r.innerHTML = `<button style="--m:${METIER[T.role].c};--t:${METIER[T.role].t}"><i>${svg(T.kind)}</i><span><b>${nomDe(T)}</b><small>${esc(T.p ? T.p.nom + (T.place ? " · " + lieuBref(T.place.name) : "") : T.place ? T.place.name : "Dans le couloir")}</small></span><time></time></button>`; r.firstChild.addEventListener("click", () => { const q = anchor(vue, T); choisir(T); if (q) { const [x, y] = toScreen(...q); if (x < pad[3] + 40 || x > W - pad[1] - 40 || y < pad[0] + 40 || y > Hh - pad[2] - 90) aller(q[0], q[1]); } }); r.firstChild.addEventListener("pointerenter", () => (hov = T)); r.firstChild.addEventListener("pointerleave", () => { if (hov === T) hov = null; }); rows.set(T.id, r); }
      r.style.setProperty("--g", couleur(T)); const w = S.now - T.t0; put(r.querySelector("time"), w < 1 ? "" : `${Math.floor(w)}\u00a0min`); r.classList.toggle("tard", w > (T.p && gravVue(T.p) >= 3 ? 6 : 14)); r.classList.toggle("on", sel === T); if (E.liste.children[i] !== r) E.liste.insertBefore(r, E.liste.children[i] || null); });
    for (const [id, r] of rows) if (!vu.has(id)) { r.remove(); rows.delete(id); } const plus = l.length - n; if (plus > 0) { put(reste, `et ${plus} autre${plus > 1 ? "s" : ""}`); if (E.liste.lastChild !== reste) E.liste.append(reste); } else reste.remove(); if (sel?.sig && (sel.state === "done" || sel.state === "gone" || sel.state === "doing")) choisir(suivi);
  };
  /** Qui envoyer : ceux du bon métier, le premier sur place en tête. */
  const choix = (T) => {
    if (!T || etat !== "jeu") { E.choix.classList.remove("on"); return; } const eq = S.staff.filter((s) => s.role === T.role), l = S.staff.filter((s) => s.role === T.role).map((s) => ({ s, t: eta(T, s) })).sort((a, b) => a.t - b.t);
    E.choix.innerHTML = `<h3>${nomDe(T)}<small>${esc(T.p ? T.p.nom : T.place ? T.place.name : "Dans le couloir")}${T.mate ? ` · avec ${T.mate.role === "doc" ? "un médecin" : "un infirmier"}` : ""}</small></h3>${T.by ? `<p>${esc(T.by.nom)} s'en occupe.</p>` : ""}`; for (const { s, t } of l) { const b = document.createElement("button"), c = document.createElement("canvas"); c.width = 88; c.height = 128; const p = portraits.get(s.id); if (p) c.getContext("2d").drawImage(p, 0, 0); b.style.setProperty("--m", METIER[s.role].c); b.append(c); b.insertAdjacentHTML("beforeend", `<span><b>${esc(s.nom)}</b><small>${s.off || s.part ? "absent" + (s.f ? "e" : "") : T.by === s ? "déjà prévu" : complet(T, s) ? "a déjà assez à faire" : coupe(T, s) ? `interrompt le soin de ${esc(s.cur.p.nom)}` : S.freeOf(s) ? "libre" : s.queue.length ? `${s.queue.length + 1} tâches avant` : "finit sa tâche"}</small></span><time>${s.off || s.part ? "" : min_(t)}</time>`); const x = s.off || s.part || T.by === s || T.hurry ? null : perte(T, s, eq); if (x) b.insertAdjacentHTML("beforeend", `<em>${esc(x.o.p.nom)} attendra ${x.m}\u00a0min de plus</em>`); b.disabled = !!(s.off || s.part) || T.by === s || complet(T, s); b.addEventListener("click", (e) => envoyer(T, s, e.shiftKey)); E.choix.append(b); }
    if (T.by) { const b = document.createElement("button"); b.className = "rl"; b.textContent = "Remettre à faire"; b.addEventListener("click", () => { S.drop(T); jouer("tap"); choisir(null); }); E.choix.append(b); } E.choix.classList.add("on"); if (court) { const q = anchor(vue, T); if (q) { const [x, y] = toScreen(...q); if (x > W - 270 || x < 40 || y < 80 || y > Hh - 80) { const [u, v] = iso(...q), k = Math.max(cam.k, 2.4); cam.to = { x: u + 125 / k, y: v, k }; } } } else if (W < 760) { const q = anchor(vue, T); if (q) { const [u, v] = iso(...q); cam.to = { x: u, y: v + (E.choix.offsetHeight + 80 - 104) / 2 / Math.max(cam.k, 2.6), k: Math.max(cam.k, 2.6) }; } } placer(true);
  };
  // Le panneau suit sa bulle, mais pas ses frémissements ni quand la souris est dessus : on doit pouvoir viser un nom.
  let pose = [0, 0]; const placer = (neuf = false) => { if (!sel?.sig || !E.choix.classList.contains("on") || W < 760 || court) { if (court) E.choix.style.transform = ""; return; } if (!neuf && E.choix.matches(":hover")) return; const q = rep.where(sel); if (!q || (!neuf && Math.hypot(q.x - pose[0], q.y0 - pose[1]) < 6)) return; pose = [q.x, q.y0]; const w = E.choix.offsetWidth, h = E.choix.offsetHeight, x = q.x + 26 + w > W - 8 ? q.x - 26 - w : q.x + 26, y = clampv(q.y0 - 30, pad[0], Math.max(pad[0], Hh - pad[2] - h - 6)); E.choix.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; };
  const choisir = (o) => { suivi = etat === "vitrine" || (guide && !guide.fin) ? null : o?.pt ? o : o?.sig && o.p === suivi ? suivi : null; sel = o; choix(o?.sig ? o : null); };
  const complet = (T, s) => !T.hurry && !!s.cur && s.queue.length >= (NIVEAUX[garde.niveau]?.file ?? 2) && T.by !== s;
  const envoyer = (T, s, front = false) => {
    if (complet(T, s)) { jouer("no"); vibrer(30); const a = vue.actorOf(s), q = chips.find((c) => c.s === s); if (a && plat.libre(a)) vue.say(a, alea(PAROLES.plein), 1.6, "bad"); if (q) rejoue(q.b, "refus"); return false; }
    if (!S.assign(T, s, { front, coupe: coupe(T, s) })) { jouer("no"); return false; } ordres++; jouer("go"); vibrer(12); traits.push({ s, T, t: performance.now() / 1000, c: METIER[s.role].c }); const a = vue.actorOf(s); if (a) { a.hop = .35; if (Math.random() < .34) vue.murmure(a, s.queue.length ? PAROLES.ensuite : PAROLES.oui, 1.4); } if (sel === T) choisir(suivi); return true;
  };
  const surEquipe = (s) => { if (etat === "revoir") { const a = vue.actorOf(s); if (a) aller(a.x, a.y, Math.max(cam.k, 4.5)); return choisir(sel === s ? null : s); } if (etat !== "jeu") return; jouer("tap"); if (sel?.sig && sel.role === s.role) return envoyer(sel, s); if (sel === s) { const a = vue.actorOf(s); if (a) aller(a.x, a.y, Math.max(cam.k, 4.5)); return choisir(null); } choisir(s); };
  const surTache = (T) => { if (etat !== "jeu") return; if (guide && !guide.fin && guide.T !== T) return; jouer("tap"); if (sel?.staff && sel.role === T.role && T.by !== sel) { envoyer(T, sel); return; } if (sel === T && !T.by) { const s = S.staff.filter((q) => q.role === T.role && !q.off && !q.part && !complet(T, q)).sort((a, b) => eta(T, a) - eta(T, b))[0]; if (s) return envoyer(T, s); jouer("no"); return; } if (T.state === "doing") return choisir(T.p || null); choisir(sel === T ? null : T); };

  /* ---------- Ce que l'on annonce, ce que l'on explique ---------- */
  const file = []; let annT = 0, dernier = null; const annonce = (html, cls = "", p = null) => { if (guide) return; const q = { html, cls, p, t: S.now }; if (cls === "rouge") { file.unshift(q); if (dernier?.cls !== "rouge") annT = 0; } else { file.push(q); if (file.length > 3) { const k = file.findIndex((z) => z.cls !== "rouge" && z.cls !== "orange"); file.splice(k < 0 ? file.findIndex((z) => z.cls !== "rouge") : k, 1); } } };
  // Une bulle pour plusieurs tâches : on va à la plus pressée, d'assez près pour que les autres se séparent. Rien ne part tant qu'on ne l'a pas vue.
  const surBulle = (q) => { if (q.n < 2 || (guide && !guide.fin)) return surTache(q.T); const a = anchor(vue, q.T); jouer("tap"); if (sel !== q.T && !(sel?.staff && sel.role === q.T.role)) choisir(q.T); if (a) { const k = Math.min(14, Math.max(cam.k * (q.out ? 1 : 1.7), court || W < 760 ? 3.4 : 3)); aller(a[0], a[1], k); if (sel === q.T && court) cam.to.x += 125 / k; } };
  const annoncer = (dt) => { if ((annT -= dt) > 0) return; let q; do q = file.shift(); while (q && q.cls !== "rouge" && S.now - q.t > (q.cls === "orange" ? 10 : 5)); if (!q) { dernier = null; E.ann.classList.remove("on"); return; } dernier = q; E.ann.innerHTML = q.html; E.ann.className = `annonce on ${q.cls}`; annT = 4.2; }; E.ann.addEventListener("click", () => { const a = dernier?.p && vue.actorOf(dernier.p); if (a) aller(a.x, a.y, Math.max(cam.k, 4)); });
  // Au doigt, la caméra cherche pour vous : rien de choisi, aucun geste depuis trois secondes, et la tâche la plus pressante est hors champ ? Elle y va.
  let repos = 0; const veille = (dt) => {
    if (!tactile || etat !== "jeu" || guide || sel || doigts.size || cam.to || !vitesse) { repos = 0; return; } if (performance.now() - touche < 3000 || (repos += dt) < .8) return; repos = 0; const T = S.open.filter((q) => q.state === "open" && !q.by && !garde.seul.includes(q.role)).sort(tri)[0], q = T && anchor(vue, T); if (!q) return; const [x, y] = toScreen(...q); if (x > pad[3] + 30 && x < W - pad[1] - 30 && y > pad[0] + 30 && y < Hh - pad[2] - 10) return; const [u, v] = iso(...q); cam.to = { x: u, y: v, k: clampv(cam.k, court ? 1.75 : 2, 3) };
  };
  // Ce qu'il a dit en arrivant, ou ce qui lui est arrivé depuis ; dans les étages, ce qu'il demande, ou ce que demandent les siens.
  const vecu = (p) => { if (p.old || p.place || p.act || p.info.age < 15) return ""; const V = M.de(p), q = SOUVENIRS.findLast(([k]) => V.has(k)); return q ? mots(q[1], p.info.f, { k: Math.round(p.wait) }) : ""; }, rdv = (p) => !p.old && p.info.patience == null;
  const dits = (p) => { const T = p.old && S.open.find((q) => q.p === p && (q.dit || q.famille)), s = T ? T.dit || un(FAMILLES, p.id) : p.old || !p.known || p.info.motif === 15 || rdv(p) || p.info.ctx?.b.langue || (p.place && !/box|sauv|sas/.test(p.place.kind)) ? "" : vecu(p) || plainteDe(p.info); return s && s !== "…" ? `<q>${T?.famille ? "Sa famille\u00a0: " : !p.old && p.info.age < 7 ? parleur(p.info) + "\u00a0: " : ""}«\u00a0${esc(s)}\u00a0»</q>` : ""; };
  // Ce qu'il attend, et de qui : lu dans les tâches ouvertes, donc toujours vrai. Sans tâche, une place, un examen ou un résultat.
  const POUR = { tri: "pour être trié{e}", bilan: "pour l'installer", exam: "pour l'examiner", rea: "pour le réanimer", syn: "pour ses résultats", soin: "pour ses soins", back: "pour revenir dans son box", bloc: "pour le confier au bloc", lit: "pour s'installer au lit", arret: "pour le réanimer", nais: "pour accoucher", plug: "pour commencer sa séance", unplug: "pour finir sa séance", consult: "pour sa consultation", kine: "pour sa rééducation" }, UN = { doc: "un médecin", ide: "un infirmier", br: "un brancardier" };
  const attente = (p) => {
    const maj = (s) => esc(s.replace(/^./, (c) => c.toUpperCase())); if (p.acts?.by) return maj(`${p.acts.by.nom} : ${fait(p.acts)}`); if (p.moving && p.doing) return maj(p.doing);
    const l = S.open.filter((T) => T.p === p && T.state !== "doing"); if (l.length) return l.map((T) => { const s = T.by, n = s?.nom.split(" ")[0], x = T.nom ? bas(T.nom) : T.kind === "move" ? (T.img ? "pour aller en imagerie" : (/^bloc/i.test(T.dest.name) ? "pour aller au " : "pour aller en ") + bas(T.dest.name)) : mots(POUR[T.kind] || "", p.info.f), y = p.info.f ? x.replace("pour le ", "pour la ") : x; return maj(`attend ${UN[T.role]}${T.nom ? " (" + y + ")" : " " + y}\u00a0: ${!s ? "personne n'est encore envoyé" : T.state === "queued" ? `${n} viendra ensuite` : T.state === "go" ? `${n} arrive` : `${n} est là`}`); }).join("<br>");
    const sale = p.need === "box" && !p.place ? S.H.places.filter((q) => q.kind === "box" && q.dirty).length : 0; return maj(p.doing || "se repose") + (sale ? `, ${sale} box à désinfecter` : "") + (p.need === "lit" && S.plein ? ", les étages sont pleins" : "");
  };
  // Touché, un patient ou un soignant que Pouls vient d'envoyer dit pourquoi, en une phrase.
  const pourquoi = (T) => { const r = raisonDe(T); return r ? `<small class="pq"><b>Choix de Pouls.</b> ${esc(r.replace(/^./, (c) => c.toUpperCase()))}.</small>` : ""; };
  const fiche = () => {
    const p = sel?.pt ? sel : !sel?.sig && hov?.pt ? hov : null, s = sel?.staff ? sel : hov?.staff ? hov : null, autre = hov && !hov.pt && !hov.staff && !hov.sig ? hov : null; let h = "";
    if (p && !p.gone) { const i = p.info, ctx = p.old ? "" : lignes(p).map((s) => mots(s, i.f)).join(" · "); h = `<b>${esc(p.nom)}, ${ageDit(i)}</b>${p.known && !p.old && gravVue(p) ? `<i style="--g:${GRAV[p.grav]}">Tri ${triLevel({ ...i, grav: p.grav })}</i>` : ""}<p>${p.old ? "Hospitalisé" + (i.f ? "e" : "") : p.belly || p.baby != null ? "Maternité" : !p.known ? "Motif à préciser au tri" : rdv(p) ? (i.motif === 16 ? "Consultation" : { dialyse: "Séance de dialyse", onco: "Séance de chimiothérapie" }[p.place?.kind || p.need] || "Séance programmée") : esc(motifDe(i))}</p>${p.known && urgent(p) && ligne(qui(p), i) ? `<small class="plus">${esc(ligne(qui(p), i))}</small>` : ""}${p.dx ? `<p>${esc(p.dx)}</p>` : dits(p)}${ctx ? `<small class="plus">${esc(ctx)}</small>` : ""}<small>${attente(p)}${p.wait > 1 && !p.old ? `<br>${Math.round(p.wait)}\u00a0min d'attente au total` : ""}</small>${pourquoi(S.open.find((T) => T.p === p && raisonDe(T)))}`; }
    else if (s) { h = `<b>${esc(s.nom)}</b><p>${(s.f && METIER[s.role].unf) || METIER[s.role].un}</p><small>${enCours(s)[0].replace(/^./, (c) => c.toUpperCase())}</small>${s.queue.length ? `<ol>${s.queue.map((T) => `<li>${nomDe(T)}${T.p ? ", " + esc(T.p.nom) : ""}</li>`).join("")}</ol>` : ""}${pourquoi(s.cur)}`; }
    else if (autre) h = `${autre.nom ? `<b>${esc(autre.nom)}</b>` : ""}<small>${esc((autre.doing || "").replace(/^./, (c) => c.toUpperCase()))}</small>`;
    if (E.fiche.dataset.h !== h) { E.fiche.dataset.h = h; if (h) E.fiche.innerHTML = h; E.fiche.classList.toggle("on", !!h); }
  };

  /* ---------- Les gestes ---------- */
  const doigts = new Map(), rel = (e) => { if (tourne) return [e.clientY, innerWidth - e.clientX]; const r = scene.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let drag = null;
  const zoom = (sx, sy, k) => { touche = performance.now(); const [cx, cy] = mid(), wx = cam.x + (sx - cx) / cam.k, wy = cam.y + (sy - cy) / cam.k; cam.k = clampv(k, kMin, 14); cam.x = wx - (sx - cx) / cam.k; cam.y = wy - (sy - cy) / cam.k; libre(); clamp(); };
  const quelqu = (sx, sy, m) => { let b = null, bd = m; for (const a of vue.all) { if (a.off || a.al < .4) continue; const q = a.body, [hx, hy] = toScreen(q.hx ?? a.x, q.hy ?? a.y, q.hz ?? 14), [x, y] = toScreen(a.x, a.y, FL), u = clampv(((sx - x) * (hx - x) + (sy - y) * (hy - y)) / ((hx - x) ** 2 + (hy - y) ** 2 || 1), 0, 1), d = Math.hypot(x + (hx - x) * u - sx, y + (hy - y) * u - sy); if (d < bd) { bd = d; b = a; } } return b && (b.s || b.p || b); };
  const debut = (bouge = 0) => { const l = [...doigts.values()]; drag = { bouge, x: cam.x, y: cam.y, k: cam.k, p: l.map((q) => [...q]) }; if (l.length === 2) { drag.d = Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]); drag.m = [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2]; drag.bouge = 99; } };
  scene.addEventListener("pointerdown", (e) => { if (etat === "vitrine" && e.pointerType !== "mouse") return; touche = performance.now(); scene.setPointerCapture(e.pointerId); doigts.set(e.pointerId, rel(e)); debut(); });
  scene.addEventListener("pointermove", (e) => {
    if (!doigts.has(e.pointerId)) { if (e.pointerType === "mouse") { const [x, y] = rel(e), q = jeuOn() || etat === "vitrine" ? rep.at(x, y) : null; hov = q ? q.T : quelqu(x, y, 13); scene.classList.toggle("vise", !!hov); } return; }
    doigts.set(e.pointerId, rel(e)); const l = [...doigts.values()]; if (l.length === 1 && drag.p.length === 1) { const dx = l[0][0] - drag.p[0][0], dy = l[0][1] - drag.p[0][1]; drag.bouge = Math.max(drag.bouge, Math.hypot(dx, dy)); if (drag.bouge > 6) { cam.x = drag.x - dx / cam.k; cam.y = drag.y - dy / cam.k; libre(); clamp(); scene.classList.add("tire"); } }
    else if (l.length === 2 && drag.d) { const d = Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]), m = [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2], k = clampv(drag.k * d / drag.d, kMin, 14), [cx, cy] = mid(); cam.k = k; cam.x = drag.x + (drag.m[0] - cx) / drag.k - (m[0] - cx) / k; cam.y = drag.y + (drag.m[1] - cy) / drag.k - (m[1] - cy) / k; libre(); clamp(); }
  });
  const lache = (e) => {
    touche = performance.now();     if (!doigts.delete(e.pointerId)) return; if (doigts.size) return debut(99); scene.classList.remove("tire"); if (!drag || drag.bouge > 6 || e.type !== "pointerup") return; const [x, y] = rel(e), touch = e.pointerType !== "mouse", q = rep.at(x, y);
    if (etat === "jeu" && q) return surBulle(q); const w = quelqu(x, y, touch ? 26 : 14); if (!w) return choisir(null); if (w.staff && etat === "jeu") return garde.seul.includes(w.role) ? choisir(w) : surEquipe(w); if (w.staff || w.pt) { if (etat === "jeu" && w.pt) { const T = S.open.filter((o) => o.p === w && !o.by && o.state === "open").sort(tri)[0]; if (T) return surTache(T); } return choisir(sel === w && (suivi || !w.pt || etat === "vitrine") ? null : w); } choisir(null);
  };
  scene.addEventListener("pointerup", lache); scene.addEventListener("pointercancel", lache); scene.addEventListener("pointerleave", () => { if (!doigts.size) hov = null; });
  scene.addEventListener("wheel", (e) => { if (etat === "vitrine" && !e.ctrlKey) return; e.preventDefault(); zoom(...rel(e), cam.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0014))); }, { passive: false }); scene.addEventListener("dblclick", (e) => { if (!rep.at(...rel(e))) zoom(...rel(e), cam.k * 1.6); });
  const vit = (v) => { vitesse = v; for (const b of app.querySelectorAll(".vit button")) b.classList.toggle("on", +b.dataset.v === v); app.classList.toggle("arret", !v); }; let avant = 1; const pause = () => { if (vitesse) { avant = vitesse; vit(0); } else vit(avant || 1); jouer("tap"); };
  const lien = async (b) => { const u = garde.lieu?.mesure ? location.origin + adresse() : `${location.origin}${location.pathname}${adresse()}&defi=${Math.round(resultat.vous.wait * 10) / 10}`; try { await navigator.clipboard.writeText(u); } catch {} const s = b.querySelector("span"); if (s) { s.textContent = "Lien copié"; setTimeout(() => (s.textContent = "Lancer un défi"), 1800); } };
  const suite = (sens = 1) => { const l = S.open.filter((T) => T.state === "open" && !T.by && !garde.seul.includes(T.role)).sort(tri); if (!l.length || etat !== "jeu") return; const T = l[(l.indexOf(sel) + (sens > 0 ? 1 : l.length - 1)) % l.length], q = anchor(vue, T); choisir(T); if (q && W >= 760 && !court) aller(q[0], q[1]); };
  const FAIRE = { suite: () => { jouer("tap"); suite(); }, moment: (b) => moment(+b.dataset.i), suivre, jouer: () => { son.actif = true; jouer("tap"); ecran(true); defi = 0; ouvrir(); }, passer: () => { jouer("tap"); finGuide(); }, detail: () => { jouer("tap"); detail = !detail; montrer(); }, autre: () => vitrine(false), partir, neuve: () => { jouer("tap"); defi = 0; ouvrir(); }, encore: () => { jouer("tap"); garde.niveau === "guide" ? lancer() : lancer(garde.seed, garde.niveau); }, revoir, quitter: () => (etat === "revoir" ? (revue = null, duel = null, E.mom.classList.remove("on"), montrer()) : quitter()), son: (b) => { b.innerHTML = svg(basculer() ? "son" : "muet"); }, lien };
  for (const b of document.querySelectorAll("[data-jouer]")) b.addEventListener("click", (e) => { e.preventDefault(); b.blur(); if (S && !app.classList.contains("plein")) FAIRE.jouer(); });
  app.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.a) FAIRE[b.dataset.a]?.(b); else if (b.dataset.v) { vit(+b.dataset.v); jouer("tap"); } });
  addEventListener("keydown", (e) => {
    if (!app.classList.contains("plein") || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key; if (guide && k === " ") return e.preventDefault(); if (k === "Escape") { if (sel) choisir(null); else if (jeuOn() && vitesse) pause(); else if (etat === "revoir") FAIRE.quitter(); else if (etat === "bilan" || etat === "intro") quitter(); return; } if (!jeuOn()) return;
    if (k === " ") { e.preventDefault(); if (document.activeElement?.tagName === "BUTTON") document.activeElement.blur(); return pause(); } if (/^[0-9]$/.test(k) && etat === "jeu") { const q = chips[(+k + 9) % 10]; if (q) surEquipe(q.s); return; }
    if (k === "Tab" && etat === "jeu" && !e.target.closest?.(".pan")) { e.preventDefault(); suite(e.shiftKey ? -1 : 1); } if (k === "Enter" && sel?.sig && document.activeElement?.tagName !== "BUTTON") surTache(sel);
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k]; if (d) { e.preventDefault(); cam.x += d[0] * 60 / cam.k; cam.y += d[1] * 60 / cam.k; libre(); clamp(); } if (k === "+" || k === "=") zoom(...mid(), cam.k * 1.25); if (k === "-") zoom(...mid(), cam.k / 1.25);
  });

  /* ---------- Le temps ---------- */
  // Le portrait de chacun, pris sur place : une image de la scène, cadrée sur le visage.
  const photo = () => { if (!vue.built) return; const s = S.staff.find((q) => !portraits.has(q.id)); if (!s) return; const c = vue.portrait(s, 88, 128); if (!c) return; portraits.set(s.id, c); const q = chips.find((z) => z.s === s); if (q) q.cv.getContext("2d").drawImage(c, 0, 0); };
  // Ce que l'on entend suit ce que l'on voit : le centre de l'écran, le zoom, l'heure, le temps qu'il fait.
  const entendre = () => { if (!son.actif) return; const p = cam.y + 6, d = cam.x / C30 / 2; ecouter({ S, H, vue, x: p + d, y: p - d, k: cam.k, W, Hh, ecran: toScreen, heure: heureVue(((garde.start + S.now) / 60 % 24 + 24) % 24), pluie: gl.pluie, neige: gl.snow, joue: jeuOn(), vif: jeuOn() && vitesse > 0 }); };
  let ouvert = false;
  /* ---------- Un appareil trop lent ----------
     La scène n'est plus calculée à chaque image, mais tous les PAS secondes de garde ; les images entre deux calculs se dessinent entre les deux derniers instants (gl.meler), avec
     un pas de retard. Le moteur (S) avance comme d'habitude. Entre deux calculs, chacun porte la place où on le voit : bulles, caméra et clics tombent juste. */
  const relais = (() => {
    let du = 0, duR = 0, nb = 0, corps = new Map(), ecarte = false, heures = [0, 0], tVu = 0, calcule = false, lente = 50, vive = 25, moitie = false, deux = false, avance = .03, devant_ = 0, vu = null, ample = 1, retenu = false;      // du : ce qui s'est joué depuis le dernier calcul ; nb : les calculs faits
    // ample : si la garde prenait du retard, chaque calcul couvre un peu plus de temps, plutôt que de la ralentir.
    const pas = () => (cam.k < 3.2 ? (vitesse > 2 ? .16 : vitesse > 1 ? .125 : .11) : .07) * ample, ici = (a) => [a.x, a.y, a.body.hx ?? a.x, a.body.hy ?? a.y, a.body.hz ?? 14];
    // corps : [x, y, tête x y z] à l'avant-dernier calcul, puis au dernier, puis pour de vrai. placer(u) : entre les deux ; sans u : pour de vrai.
    const placer = (u) => { if (u == null && !ecarte) return; ecarte = u != null; for (const [a, v] of corps) { const b = a.body, saute = Math.abs(v[0] - v[5]) + Math.abs(v[1] - v[6]) > 14, m = (i) => (u == null ? v[10 + i] : saute ? v[5 + i] : v[i] + (v[5 + i] - v[i]) * u); a.x = m(0); a.y = m(1); if (b.hx != null) { b.hx = m(2); b.hy = m(3); b.hz = m(4); } } };
    const situer = () => { const M = new Map(); for (const q of vue.all) { const a = Object.hasOwn(q, "key") ? q : Object.getPrototypeOf(q); if (a.x == null) continue; const n = ici(a); let v = corps.get(a); if (v) v.copyWithin(0, 5, 10); else (v = new Float64Array(15)).set(n); v.set(n, 5); v.set(n, 10); M.set(a, v); } corps = M; heures = [heures[1], vue.tr]; };
    const vider = () => { placer(null); corps = new Map(); du = duR = nb = 0; moitie = false; gl.oublier(); }, prendre = (p) => { du = Math.max(0, du - p); gl.garder(); situer(); nb++; ample = retenu ? Math.min(vitesse > 2 ? 1.25 : 1.5, ample * 1.06) : Math.max(1, ample * .98); retenu = false; };
    return {
      // La caméra court pendant le pas qui vient : on calcule d'avance ceux qu'elle va découvrir.
      vis: (x, y, m = 30) => vis(x, y, m + devant_), vider, vue: Object.create(vue, { tr: { get: () => tVu } }),
      /** Jamais deux calculs dans la même image : si l'appareil ne suit pas, la garde passe un peu moins vite, elle ne se fige pas. lente, vive : ce que dure une image avec et sans calcul, en ms. */
      frein(d) { if (nb < 2) return d; const q = Math.min(duree, 200); if (calcule) lente += (q - lente) * .12; else vive += (q - vive) * .12; const r = Math.max(0, Math.min(d, Math.min(duree, 200) * pas() / ((deux ? 2 : 1) * lente + (deux && vitesse > 1 ? 0 : vive)), 1.9 * pas() - du)); if (r < d * .98) retenu = true; return r; },
      /** Fait avancer la scène de d et prépare l'image ; faux tant que les salles se posent. */
      image(d, dt, o) {
        if (!vue.built) { if (nb) vider(); return false; } const p = pas(); du += d; duR += dt; calcule = false; if (vu) devant_ = Math.min(60, Math.max(Math.hypot(cam.x - vu[0], cam.y - vu[1]) / Math.max(.016, dt || .016) * .3, devant_ * .9)); if (devant_ < .5) devant_ = 0; vu = [cam.x, cam.y]; avance += (d - avance) * .1;
        // Un calcul se partage entre deux images (vue.js, view.partage) : où va chacun, puis son dessin. On garde alors l'avance qu'il faut pour que le dessin arrive à temps.
        if (moitie) { placer(null); vue.frame(0, { ...o, reel: 0 }); moitie = false; calcule = true; prendre(p); }
        else for (let n = nb < 2 ? 2 - nb : du >= p ? 1 : 0; n > 0; n--) { placer(null); vue.frame(p, { ...o, reel: duR, partage: nb > 1 }); duR = 0; calcule = true; moitie = deux = !!vue.moitie; if (moitie) for (const [a, v] of corps) v.set(ici(a), 10); else prendre(p); }
        const u = Math.max(0, Math.min(1, du / p - (deux ? Math.min(.6, avance / p) : 0))); gl.meler(u); placer(u); tVu = heures[0] + (heures[1] - heures[0]) * u; return true;
      },
    };
  })();
  const image = (now) => {
    requestAnimationFrame(image); if (!visible || document.hidden || !W) { last = 0; return; } const d0 = last ? (now - last) / 1000 : 1 / 60; last = now; duree = d0 * 1000; pace(duree); const dt = Math.min(souple ? .1 : .05, d0); let d = dt * (etat === "vitrine" ? (calm ? 0 : 1) : etat === "jeu" ? allure() : vitesse); if (souple) d = relais.frein(d);
    if (etat === "bilan") d = 0; else if (etat === "intro") d = dt; if (etat !== "intro" && etat !== "bilan" && (etat !== "jeu" || vue.built)) { S.advance(Math.min(garde.duree + .01, S.now + d * (etat === "vitrine" ? .3 : RATE))); ordresDe(); }
    if (S.now >= garde.duree) { if (etat === "jeu") { finir(); d = 0; } else if (etat === "revoir") { revue = null; return montrer(); } else if (etat === "vitrine") return vitrine(); }
    if (cam.to) { const u = 1 - Math.exp(-dt * 5); cam.x += (cam.to.x - cam.x) * u; cam.y += (cam.to.y - cam.y) * u; cam.k *= (cam.to.k / cam.k) ** u; if (Math.hypot(cam.to.x - cam.x, cam.to.y - cam.y) < .3 && Math.abs(cam.to.k / cam.k - 1) < .004) cam.to = null; clamp(); } accompagner(dt); if (etat === "vitrine") cinema(dt); if (jeuOn()) photo(); if (etat === "jeu" && fant && vitesse && (!but || but.avancer(2))) fant.avancer(3); for (const s of S.staff) { const a = vue.actorOf(s); if (a) a.hide = !!s.dehors; }
    const n = jour(), [cx, cy] = mid(); plat.pas(d ? dt : 0); if (d && (fondT += dt) > 1) { fondT = 0; fond(); } let mele = false; try { mele = souple && relais.image(d, d ? dt : 0, { vis: relais.vis, night: n[0] < .92 ? 1 - n[0] + .3 : 0, rate: etat === "vitrine" ? .3 : RATE }); let q = d, first = true; if (!mele) do { vue.frame(Math.min(.05, q), { suite: q > .051 && q < 1.05, vis, reel: first && d ? dt : 0, night: n[0] < .92 ? 1 - n[0] + .3 : 0, rate: etat === "vitrine" ? .3 : RATE }); q -= .05; first = false; } while (q > .001 && !first && q < 1); } catch (e) { (window.reportError || console.error)(e); } /* une faute dans la scène se signale, sans figer la page ni l'attente */ gl.render([W, Hh], { k: cam.k, ox: cx - cam.x * cam.k, oy: cy - cam.y * cam.k }, n); if (!ouvre && !A.finie) A.suivre(cam); if (!ouvert && !ouvre) { ouvert = true; A.etape(.1); requestAnimationFrame(() => { app.classList.add("pret"); app.removeAttribute("aria-busy"); A.finir(); }); }
    rep.draw({ murs, W, H: Hh, d: ov.width / W, k: cam.k, S, vue: mele ? relais.vue : vue, toScreen, sel: etat === "vitrine" ? sel || film?.s || null : sel, hov, jeu: etat === "jeu" ? true : etat === "intro" ? "nu" : false, pad, traits, duel, effets, calme: calm, court: court || W < 760, cible: guide?.T }); if ((hudT -= dt) < 0) { hudT = .1; hud(.1); if (etat === "vitrine" || etat === "bilan") davance(); entendre(); murs = [E.ann.classList.contains("on") && [E.ann, .5], [E.suite, 0], E.fiche.classList.contains("on") && [E.fiche, 0]].filter((q) => q && q[0].offsetWidth).map(([e, u]) => { const x = e.offsetLeft - u * e.offsetWidth, y = e.offsetTop; return [x, y, x + e.offsetWidth, y + e.offsetHeight]; }); if (vue.helico.annonce() && etat === "jeu") { annonce(mot("evt_helico"), "rouge"); jouer("amb"); } fiche(); suivreGuide(.1); veille(.1); } placer(); annoncer(dt);
  };
  new IntersectionObserver((l) => (visible = l[0].isIntersecting)).observe(app);
  // L'ouverture : tout se prépare par tranches, la page répond pendant ce temps ; un clic sur « Jouer » n'attend pas.
  EVT = EVT0; let C0 = null; if (g0 || HOTE) await parTranches((C0 = prete = g0 ? chantier(+g0[1], g0[2], EVT, null, base) : chantier(neuve(), "mesure")), () => 40);
  else for (let v = null, deja = 0; v !== veut(); deja++) { v = veut(); prete = null; if (v) C0 = prete = tot && !deja ? chantier(...tot, EVT, null, base) : chantier(...aJouer()); else C0 = suivante = autreVitrine(Math.random, tot || deja ? undefined : base); await parTranches(C0, () => 40, () => v !== veut()); } defi = Math.max(0, Math.min(999, parseFloat(lu.get("defi")) || 0)); const voulu = veut(), t0 = performance.now(); auPlan = null; window.jeuPret = true; if (g0 || HOTE) intro(C0.seed, C0.niveau, false); else if (voulu) lancer(C0.seed, "express", false); else { plein(false); vitrine(false); } cout = performance.now() - t0; requestAnimationFrame(image);
  if (lu.has("test")) window.__jeu = { get S() { return S; }, get etat() { return etat; }, cam, vue, rep, vit, envoyer, choisir, get suivi() { return suivi; }, pos: (a) => toScreen(a.x, a.y, 8), eta, aller, gl, avance: (m) => { S.advance(Math.min(garde.duree, S.now + m)); }, get resultat() { return resultat; }, get garde() { return garde; }, get guide() { return guide; } };
}
