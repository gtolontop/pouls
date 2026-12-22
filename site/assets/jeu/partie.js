// La partie : d'abord Pouls tient l'hôpital, en vitrine ; puis c'est à vous, sur une garde tirée au sort ; à la fin, le bilan
// et la même garde rejouée par Pouls. Ce fichier tient la caméra, les gestes, les panneaux et l'enchaînement des écrans.
import { createGL } from "../hero/gl.js";
import { createVue, label, bref } from "./vue.js";
import { createReperes, anchor } from "./reperes.js";
import { tirer, SCENARIOS, NIVEAUX } from "./garde.js";
import { build, layout, FL, floorZ } from "./hopital.js";
import { createSim, appliquer, nomDe, gravVue } from "./moteur.js";
import { ageDit, lignes, parleur } from "./contexte.js";
import { pouls } from "./pouls.js";
import { METIER, GRAV, svg } from "./icones.js";
import { fantome, tranches, page, resume, quoi, hm, min1 } from "./bilan.js";
import { jouer, son, basculer, vibrer } from "./son.js";
import { triLevel } from "../hero/data.js";
import { ANNONCES, PAROLES, FAMILLES, TAILLE, un, mots, bas, motifDe, plainteDe } from "./textes.js";

const V = "?v=51", RATE = .36, C30 = Math.cos(Math.PI / 6), clampv = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (u) => u * u * (3 - 2 * u), esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const mem = { get: (k, d) => { try { return JSON.parse(localStorage.getItem("pouls-" + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem("pouls-" + k, JSON.stringify(v)); } catch {} } };
// L'hôpital d'une garde : son plan dépend de la graine et de la taille tirée avec elle. cle : son nom dans la mémoire du navigateur ; le 2 écarte les scores d'avant, quand les mêmes graines donnaient d'autres gardes.
const hopital = (g) => build(g.seed, layout(g.seed, g.taille)), cle = (g) => "2:" + g.seed + g.niveau, alea = (l) => l[Math.floor(Math.random() * l.length)];
/** Ce que fait quelqu'un : le geste qui a son propre nom le garde. */
const fait = (T, mot = label) => (T.nom ? bas(T.nom) + (T.p ? ", " + T.p.nom : "") : mot(T));
const app = document.querySelector(".jeu"); if (app) start().catch((e) => { console.warn(e); app.classList.add("still"); });

async function start() {
  const $ = (s) => app.querySelector(s), scene = $(".scene"), cv = $("canvas.gl"), ov = $("canvas.ov"), gl = await createGL(cv, "/assets/art/", V, true); if (!gl) { app.classList.add("still"); const b = document.querySelector("[data-jouer]"); if (b) { b.textContent = "Voir les urgences"; b.href = "/urgences/"; } return; }
  const vue = createVue(gl), rep = createReperes(ov.getContext("2d")), calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  app.insertAdjacentHTML("beforeend", `
  <div class="tl pan"><div class="heure"><b>08:00</b><i><u></u></i></div><div class="vit"><button data-v="0" aria-label="Pause (espace)">${svg("pause")}</button><button data-v="1" class="on">×1</button><button data-v="2">×2</button><button data-v="4">×4</button></div></div>
  <div class="tr pan"><div class="sc moi"><small>Attente, vous</small><b>0<span> min</span></b></div><div class="sc lui"><small>Pouls</small><b>0<span> min</span></b></div><div class="sc n"><small>Rentrés</small><b>0</b></div><div class="sc n pire"><small>Aggravés</small><b>0</b></div><button class="ic" data-a="son" aria-label="Son">${svg(son.on ? "son" : "muet")}</button><button class="ic" data-a="quitter" aria-label="Quitter la partie">${svg("x")}</button></div>
  <div class="liste pan" aria-label="Tâches en attente"><h3>À faire <b></b></h3><ol></ol></div>
  <button class="suite pan" data-a="suite"></button><div class="equipe pan" aria-label="Votre équipe"></div><div class="moment pan" role="status"></div><div class="choix pan" role="dialog" aria-label="Qui envoyer ?"></div><div class="fiche pan" aria-live="polite"></div><div class="annonce" role="status"></div>
  <div class="vitrine"><p aria-live="off"></p><button class="b1" data-a="jouer">Jouer</button><button data-a="autre" aria-label="Un autre hôpital">${svg("des")}</button></div>
  <div class="choc"></div><div class="voile"><div class="carte"></div></div>`);
  const E = { heure: $(".heure b"), fil: $(".heure u"), moi: $(".moi b"), lui: $(".lui b"), sor: $(".tr .n b"), pire: $(".pire b"), liste: $(".liste ol"), nb: $(".liste h3 b"), eq: $(".equipe"), choix: $(".choix"), fiche: $(".fiche"), ann: $(".annonce"), suite: $(".suite"), mom: $(".moment"), choc: $(".choc"), voile: $(".voile"), carte: $(".carte") };

  let S = null, H = null, garde = null, etat = "vitrine", vitesse = 1, sel = null, hov = null, fant = null, W = 0, Hh = 0, courbe = [], ordres = 0, chips = [], last = 0, visible = true, portraits = new Map(), revue = null, seedV = Math.floor(Math.random() * 9000) + 1;

  /* ---------- La caméra ---------- */
  const cam = { x: 0, y: 0, k: 2, user: false, to: null }, iso = (x, y, z = 0) => [(x - y) * C30, (x + y) / 2 - z];
  const boxOf = ([a, b, c, d]) => { const l = [[a, b], [c, b], [a, d], [c, d]].map((q) => iso(...q)), u = l.map((q) => q[0]), v = l.map((q) => q[1]); return [Math.min(...u), Math.min(...v) - 12, Math.max(...u), Math.max(...v)]; };
  let ALL = [0, 0, 1, 1], LIM = ALL; const cadre = () => { const [a, b, c, d] = H.frame; ALL = boxOf(H.frame); LIM = boxOf([a - 50, b - 16, c + 14, d + 18]); };
  // Un téléphone se joue couché, comme un écran de PC : tenu debout, c'est la page qui se tourne (tourne). court : peu de hauteur.
  let pad = [8, 8, 8, 8], kMin = 1, tourne = false, court = false; const tactile = matchMedia("(pointer: coarse)").matches; const jeuOn = () => etat === "jeu" || etat === "revoir";
  const mid = () => [pad[3] + (W - pad[3] - pad[1]) / 2, pad[0] + (Hh - pad[0] - pad[2]) / 2], toScreen = (x, y, z = 0) => { const [u, v] = iso(x, y, z), [cx, cy] = mid(); return [cx + (u - cam.x) * cam.k, cy + (v - cam.y) * cam.k]; };
  const fitK = () => Math.min((W - pad[1] - pad[3]) / (ALL[2] - ALL[0]), (Hh - pad[0] - pad[2]) / (ALL[3] - ALL[1])), clamp = () => { cam.k = clampv(cam.k, kMin, 14); cam.x = clampv(cam.x, LIM[0], LIM[2]); cam.y = clampv(cam.y, LIM[1], LIM[3]); };
  // En jeu, on s'ouvre assez près pour voir les gens, sur l'aile des urgences ; ailleurs, sur tout l'hôpital.
  const cadrer = (doux = false) => { const f = fitK(), k = Math.max(f, jeuOn() ? (court ? 1.75 : 2.05) : 1), m = H.byId.hall, q = [(ALL[0] + ALL[2]) / 2, (ALL[1] + ALL[3]) / 2], z = iso(m.x + 105, m.y + 30), u = k > f * 1.02 ? .75 : 0; q[0] += (z[0] - q[0]) * u; q[1] += (z[1] - q[1]) * u; cam.user = false; if (doux) cam.to = { x: q[0], y: q[1], k }; else { [cam.x, cam.y] = q; cam.k = k; cam.to = null; } };
  const aller = (x, y, k = cam.k) => { const [u, v] = iso(x, y, 6); cam.to = { x: u, y: v, k }; };
  // Trop lent : la finesse baisse d'un cran, mais seulement entre deux gardes ; en pleine partie, le changement se verrait.
  const FIN = [2, 1.5]; let fin = 0, lent = 0, nb = 0, veut = 0; const pace = (ms) => { if (ms > 250 || !vue.built) return; lent += ms; if (++nb < 180) return; if (lent / nb > 24) veut = 1; lent = nb = 0; };
  const mesurer = () => {
    const grand = app.classList.contains("plein"), tour = grand && tactile && innerHeight > innerWidth && innerWidth < 760; if (tour !== tourne) { tourne = tour; app.classList.toggle("tourne", tour); } app.style.width = tour ? innerHeight + "px" : ""; app.style.height = tour ? innerWidth + "px" : "";
    const cs = getComputedStyle(E.choc), en = ["Top", "Right", "Bottom", "Left"].map((k) => parseFloat(cs["padding" + k]) || 0), w0 = scene.clientWidth, h0 = scene.clientHeight; if (w0 < 60 || h0 < 60) return; W = w0; Hh = h0; court = grand && Hh < 520; const mob = W < 760 && !court, on = jeuOn(); pad = on ? (court ? [48, 6, 54, 6] : mob ? [64, 6, 104, 6] : [66, W > 1080 && etat === "jeu" ? 262 : 10, 96, 10]) : etat === "vitrine" ? (mob ? [10, 6, 74, 6] : [8, 8, 8, 8]) : etat === "intro" ? [14, 14, 14, 14] : [66, 10, 20, 10];
    if (grand) pad = pad.map((v, i) => v + en[i]); kMin = Math.max(.5, fitK() * .85); const d = Math.min(2, devicePixelRatio || 1); ov.width = W * d; ov.height = Hh * d; if (!cam.user && etat !== "vitrine") cadrer(); clamp();
  };
  new ResizeObserver(mesurer).observe(scene); addEventListener("resize", mesurer);
  const vis = (x, y, m = 30) => { const [a, b] = toScreen(x, y, 6), p = m * cam.k; return a > -p && a < W + p && b > -p && b < Hh + p * 1.4; };
  const NUIT = [[0, .66, .72, .98], [5, .68, .74, .98], [7, 1, .93, .88], [9, 1, 1, 1], [17.5, 1, 1, 1], [19.5, 1, .9, .84], [21.5, .74, .76, .98], [24, .66, .72, .98]];
  const jour = () => { const h = (((garde.start + S.now) / 60) % 24 + 24) % 24; for (let i = 1; i < NUIT.length; i++) if (h <= NUIT[i][0]) { const a = NUIT[i - 1], b = NUIT[i], u = (h - a[0]) / (b[0] - a[0]); return [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * u); } return [1, 1, 1]; };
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
    if (!F.T) { dit(`<b>Pouls</b> tient cet hôpital : ${S.staff.length} soignants, ${S.pts.filter((p) => p.on_ && !p.old).length} patients à la fois.`); if (F.t > F.fin && vue.built) { const T = prochain(); if (T) { film = { T, s: T.by, t: 0, la: 0 }; vus = [T.p, T.by, ...vus].slice(0, 6); prises++; traits.push({ s: T.by, T, t: performance.now() / 1000 }); } } }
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
  // Devant ou derrière Pouls : dit seulement quand l'écart est net, et pas à tout bout de champ.
  let devant = 0, devantT = 0, bientot = false; const duelDe = (c, l) => {
    if (guide || S.now < garde.duree * .15 || l == null) return; const d = l - c, n = d > .6 ? 1 : d < -.6 ? -1 : 0; if (!n || n === devant || S.now - devantT < garde.duree * .14) return; const prem = !devant; devant = n; devantT = S.now; E.moi.parentNode.classList.toggle("mene", n > 0); if (prem && n < 0) return;
    annonce(n > 0 ? "<b>Vous passez devant Pouls</b>" : "<b>Pouls repasse devant</b>", n > 0 ? "vert" : ""); jouer(n > 0 ? "devant" : "derriere"); rejoue((n > 0 ? E.moi : E.lui).parentNode, "bond");
  };
  const evt = (k, o) => {
    vue.on(k, o); if (k === "transfert") vue.on("amb", { p: { pt: true, id: o.p.id, info: o.i }, C: o.C }); if (!jeuOn() || !S || duel) return; const p = o?.pt ? o : o?.p;
    if (k === "incident") return incident(o); if (k === "begin" && p) parle(o, p); if (k === "task" && o.dit) dire_(p, o.dit, 3.4);
    if (k === "task") jouer("pop"); if (k === "done" && o.by && !garde.seul.includes(o.role)) { if ((o.kind === "arret" || o.kind === "rea") && p && !p.late) { if (!p.sauve) { p.sauve = true; reussi(p, "Pris à temps", "sauve"); } } else { effet(anchor(vue, o), o.role === "ash" ? "#B88700" : METIER[o.role].c); jouer("ok"); } }
    if (k === "home") { reussi(p, p.info.f ? "Soignée" : "Soigné", "soigne"); rejoue(E.sor.parentNode, "bond"); } if (k === "worse" || k === "late") rejoue(E.pire.parentNode, "bond");
    if (k === "amb") { annonce(mot(p.info.grav === 4 ? "smur" : "amb", p), p.info.grav === 4 ? "rouge" : ""); jouer("amb"); } if (k === "arret") { annonce(mot("arret", p), "rouge", p); jouer("alerte"); }
    if (k === "worse") { annonce(mot("worse", p), "orange", p); rate(p, "S'aggrave"); } if (k === "late") { annonce(mot("late", p), "rouge", p); rate(p, "Trop tard"); } if (k === "psa") { annonce(mot("psa", p), "orange", p); dire_(p, alea(PAROLES.psa), 2.6); rate(p, p.info.f ? "Partie" : "Parti"); } if (k === "baby") { annonce(mot("baby", p), "vert", p); jouer("bebe"); }
    if (k === "panne") annonce(mot((o.on ? "on_" : "off_") + o.mod.id), o.on ? "orange" : "vert");
  };
  /** Une annonce, dans une de ses variantes : toujours la même pour la même garde. q : un patient ou un soignant. */
  const mot = (k, q = null, x = {}) => { const i = q?.pt ? q.info : null, m = i ? motifDe(i) : ""; return mots(un(ANNONCES[k], garde.seed + (q?.id ?? 0) * 7 + Math.floor(S.now)), q && (i ? i.f : q.f), { n: q && `<b>${esc(q.pt ? q.nom : q.nom.split(" ")[0])}</b>`, a: i && ageDit(i), l: q?.bed ? esc(bas(q.bed.name)) : "dans les étages", M: esc(m), m: m && esc(bas(m)), ...x }); };
  /** Une phrase au-dessus de quelqu'un. Un petit enfant laisse parler ses parents (sa fiche) ; qui est inconscient se tait. */
  const dire_ = (q, s, t = 3, ton = "") => { const a = q && vue.actorOf(q); if (a && s) vue.say(a, mots(s, q.pt ? q.info.f : q.f), t, ton); };
  const parle = (T, p) => { if ((T.kind === "tri" || (T.kind === "exam" && !T.nom && p.on_ && !p.old)) && p.info.age >= 7 && p.info.motif !== 15 && gravVue(p) < 4 && !p.info.ctx?.b.langue) dire_(p, plainteDe(p.info), 3.4); };
  // Les incidents : une annonce, un mot de l'intéressé, et l'équipe à jour. Tout vient du moteur, rien n'est décidé ici.
  const ABS = { smur: "smur_" }, incident = (o) => {
    const { k, p, s } = o; if (k === "alerte") { annonce(mot(o.cle, null, { k: o.n }), "orange"); return jouer("amb"); }
    if (k === "panne" || k === "coupure" || k === "lits") return annonce(mot((o.on ? "on_" : "off_") + (o.quoi || k)), o.on ? "orange" : "vert"); if (k === "fuite") return annonce(mot(k), "orange");
    if (s) { if (k === "renfort") faireEquipe(); if (sel?.sig) choix(sel); annonce(mot(k === "absence" ? ABS[o.cause] || o.cause : k, s), k === "absence" ? "orange" : "vert"); if (k !== "absence") dire_(s, alea(PAROLES[k]), 2.6, "good"); return; }
    annonce(mot(k, p), ["colere", "fugue", "chute"].includes(k) ? "orange" : "", p); if (PAROLES[k]) dire_(p, alea(PAROLES[k]), 3.6, k === "colere" ? "bad" : "");
  };
  const poser = (seed, niveau, { fresh = true, force = null } = {}) => { if (veut !== fin) gl.pr = FIN[fin = veut]; garde = tirer(seed, niveau, force); H = hopital(garde); cadre(); S = null; const s = createSim(garde, H, { on: evt }); S = s; vue.load(s, { fresh: fresh && !calm }); sel = hov = null; portraits = new Map(); chips = []; courbe = [0]; file.length = 0; annT = 0; traits = []; effets = []; guide = null; app.classList.remove("guide"); E.mom.dataset.m = ""; devant = 0; devantT = 0; bientot = false; E.moi.parentNode.classList.remove("mene"); ncmd = 0; duel = null; E.mom.classList.remove("on"); return s; };
  // Ce que Pouls décide, au moment où il le décide : un trait, de celui qui part à celui qui l'attend.
  let traits = [], ncmd = 0, duel = null; const ordresDe = () => { const t = performance.now() / 1000; for (; ncmd < S.cmds.length; ncmd++) { const c = S.cmds[ncmd]; if (c.by === "pouls" && c.k === "a" && etat === "revoir") traits.push({ s: c.S, T: c.T, t }); } traits = traits.filter((q) => t - q.t < 1.7); effets = effets.filter((q) => t - q.t < (q.mot ? 2.1 : .8)); };
  const vitrine = (fresh = true) => { etat = "vitrine"; app.dataset.etat = etat; seedV = (seedV * 7 + 13) % 9973; poser(seedV, "normal", { fresh: false }); vue.lively = false; S.policy = pouls(); S.advance(14 + 30 * Math.random()); ncmd = S.cmds.length; vue.load(S, { fresh }); vue.lively = true; vitesse = 1; cam.user = false; cam.to = null; film = null; prises = 0; vus = []; ress.x = ress.y = ress.k = 0; mesurer(); cam.k = Math.max(fitK() * .97, 1.5); cam.x = (ALL[0] + ALL[2]) / 2; cam.y = (ALL[1] + ALL[3]) / 2; fermer(); };

  /* ---------- Les écrans ---------- */
  const carte = (html, cls = "") => { E.carte.className = "carte " + cls; E.carte.innerHTML = html; app.classList.add("voilee"); E.carte.scrollTop = 0; E.carte.querySelector(".b1")?.focus({ preventScroll: true }); }, fermer = () => { app.classList.remove("voilee"); choix(null); };
  const plein = (on) => { app.classList.toggle("plein", on); document.documentElement.classList.toggle("jeu-plein", on); son.actif = on; mesurer(); };
  // Sur un téléphone : le plein écran et le mode paysage quand le navigateur le permet ; sinon la page se tourne toute seule.
  const ecran = async (on) => { if (!tactile) return; try { if (on) { await document.documentElement.requestFullscreen?.({ navigationUI: "hide" }); await screen.orientation?.lock?.("landscape"); } else if (document.fullscreenElement) await document.exitFullscreen(); } catch {} mesurer(); };
  const passe = (g) => mem.get("gardes", []).find((q) => q.k === cle(g)); let defi = 0;
  let choisi = { seed: 1, niveau: "express", force: null };
  const intro = (seed = Math.floor(Math.random() * 8999) + 1, niveau = choisi.niveau, fresh = true) => {
    etat = "intro"; app.dataset.etat = etat; choisi = { seed, niveau, force: null }; plein(true); poser(seed, niveau, { fresh }); fant = null; mesurer(); cadrer(); const C = SCENARIOS[garde.scenario];
    const old = passe(garde), rec = defi ? `À battre : <b>${min1(defi)} min</b> d'attente par patient.` : old?.w ? `Votre meilleur : <b>${min1(old.w)} min</b> par patient. Pouls : ${min1(old.l)}.` : "";
    carte(`<small>${nomGarde(garde)}, ${hm(garde.start)} – ${hm(garde.start + garde.duree)}</small><h2>${defi ? "On vous lance un défi." : "Votre garde commence."}</h2><p>${rec || un(C.dits, garde.seed)}</p><footer><button class="b1" data-a="partir">Commencer</button></footer>`, "intro");
  };
  const nomGarde = (g) => `${un(TAILLE[g.taille], g.seed)}, ${bas(SCENARIOS[g.scenario].nom)}`;
  // Jouer : la garde s'ouvre tout de suite, sans écran entre les deux. La toute première fois, on vous accompagne.
  const lancer = (seed = Math.floor(Math.random() * 8999) + 1, niveau = "express") => { plein(true); const g = !mem.get("guide", 0); poser(g ? GUIDE : seed, g ? "guide" : niveau); fant = null; partir(); if (g) guide = { e: 0, n: 0, p: null, T: null, t: 0 }; else annonce(`<b>${nomGarde(garde)}.</b> ${un(SCENARIOS[garde.scenario].dits, garde.seed)}`); app.classList.toggle("guide", g); };
  /* La première garde : un patient arrive, on le suit pas à pas. L'horloge attend chaque geste. */
  let guide = null; const GUIDE = 101, BUT = { tri: "Il faut l'évaluer à l'accueil.", bilan: "Il faut l'installer et faire sa prise de sang.", exam: "Un médecin doit l'examiner.", syn: "Il faut lui donner ses résultats.", soin: "Il faut faire ses soins.", move: "Il faut l'emmener passer un examen.", back: "Il faut le ramener." };
  const dire = (html, seul = false) => { html = html.replace(/ ([:!?])/g, "\u00a0$1"); if (E.mom.dataset.m === html) return; E.mom.dataset.m = html; E.mom.innerHTML = `<p>${html}</p>${seul ? "" : `<button data-a="passer">Passer</button>`}`; E.mom.classList.add("on"); }, finGuide = () => { guide = null; mem.set("guide", 1); app.classList.remove("guide"); E.mom.classList.remove("on"); E.mom.dataset.m = ""; if (etat === "jeu" && !vitesse) vit(1); };
  const viser = (T) => { const q = anchor(vue, T); if (q) { const [u, v] = iso(...q), k = Math.max(cam.k, court ? 2.8 : 3.4); cam.to = { x: u + (court ? 60 : 0) / k, y: v + (court ? 25 : 50) / k, k }; } };
  const suivreGuide = (dt) => {
    const G = guide; if (!G || etat !== "jeu" || !vue.built) return; G.t += dt; const va = (e, v) => { G.e = e; G.t = 0; vit(v); }, p = G.p, nom = p && `<b>${esc(p.nom)}</b>`, prochaine = () => S.open.find((T) => T.p === p && T.state === "open" && !garde.seul.includes(T.role));
    if (G.e === 0) { G.p ||= S.pts.find((q) => q.info === garde.evs[0].i) || null; const a = G.p && vue.actorOf(G.p); if (a?.tx == null) return dire("Votre garde commence."); dire(`Oh, un patient arrive ! C'est <b>${esc(G.p.nom)}</b>.`); const [u, v] = iso(a.x, a.y, 6), k = court ? 3 : 3.6; const v_ = G.t < 2.5 ? 1 : 5; if (vitesse !== v_) vit(v_); cam.to = { x: u, y: v + 40 / k, k }; if (G.t > 3 && prochaine()) va(1, 0); }
    else if (G.e === 1) { if (!G.T) { G.T = prochaine(); if (!G.T) return va(4, 5); viser(G.T); } dire(`${BUT[G.T.kind] || "On a besoin de vous."} <b>Touchez sa bulle.</b>`); if (sel === G.T) va(2, 0); if (G.T.by) va(3, 4); }
    else if (G.e === 2) { const s = S.staff.filter((q) => q.role === G.T.role).sort((a, b) => eta(G.T, a) - eta(G.T, b))[0]; dire(`Qui y va ? <b>${esc(s.nom.split(" ")[0])}</b> est ${s.f ? "la" : "le"} plus proche : <b>touchez son nom.</b>`); if (G.T.by) va(3, 4); else if (sel !== G.T) va(1, 0); }
    else if (G.e === 3) { if (G.T.by) G.qui = G.T.by; dire(`Parfait, <b>${esc((G.qui?.nom || "").split(" ")[0])}</b> s'en occupe.`); if (G.n && G.t > 2.5) { G.T = null; va(5, 1); } else if (!S.open.includes(G.T)) { G.T = null; G.n++; va(4, 5); } }
    else if (G.e === 4) { dire(`Bien joué ! ${nom} rejoint un box.`); if (!S.pts.includes(p) || p.gone || G.t > 25) return va(5, 1); if (prochaine()) { if (vitesse !== 1) vit(1); viser(prochaine()); if ((G.pret = (G.pret || 0) + dt) > 4) va(1, 0); } }
    else { dire("Vous savez tout. D'autres patients arrivent. Gris : pas encore trié. <b>Rouge et orange d'abord. À vous !</b>", true); if (G.t < .2) cadrer(true); if (G.t > 7) finGuide(); }
  };
  const partir = () => {
    if (!document.fullscreenElement) ecran(true);
    fermer(); etat = "jeu"; app.dataset.etat = etat; if (garde.seul.length) S.policy = pouls(garde.seul); vitesse = 1; ordres = 0; courbe = [0]; faireEquipe(); vit(1); mesurer(); cadrer(); jouer("debut"); const g = garde; setTimeout(() => { if (garde === g && etat === "jeu") fant = fantome(g, hopital(g)); }, 900);
    history.replaceState(null, "", `?garde=${garde.seed}-${garde.niveau}`);
  };
  const quitter = () => { E.mom.classList.remove("on"); ecran(false); plein(false); history.replaceState(null, "", location.pathname); vitrine(); };
  let resultat = null; const attendre = () => new Promise((r) => setTimeout(r));
  const finir = async () => {
    etat = "bilan"; app.dataset.etat = etat; choix(null); effets = []; jouer("fin"); const moi = S, vous = moi.score(); carte(`<header><small>Fin de garde</small><h2>Pouls rejoue votre garde</h2><p>Mêmes patients, mêmes minutes.</p></header><div class="jauge"><i></i></div>`, "calcul"); const j = E.carte.querySelector(".jauge i"); await attendre();
    fant ||= fantome(garde, hopital(garde)); while (!fant.avancer(14)) await attendre(); const cmds = moi.cmds.filter((c) => c.by !== "pouls"), g = tranches(garde, hopital(garde), cmds, garde.seul); let r = g.next(); while (!r.done) { j.style.width = r.value * 100 + "%"; await attendre(); r = g.next(); }
    const lui = fant.S.score(), old = passe(garde), hist = mem.get("gardes", []).filter((q) => q.k !== cle(garde)); hist.push({ k: cle(garde), d: Math.round((vous.wait - lui.wait) * 10) / 10, w: Math.min(old?.w || 1e9, Math.round(vous.wait * 10) / 10), l: Math.round(lui.wait * 10) / 10 }); mem.set("gardes", hist.slice(-60)); await new Promise((q) => setTimeout(q, 500)); if (etat !== "bilan") return;
    detail = false; resultat = { garde, S: moi, F: fant, vous, lui, fins: r.value.fins, cmds, defi, stats: { n: hist.length, m: hist.reduce((a, q) => a + q.d, 0) / hist.length }, courbes: [courbe, fant.c] }; montrer();
  };
  let detail = false; const montrer = () => { etat = "bilan"; app.dataset.etat = etat; mesurer(); if (detail) carte(page(resultat), "bilan"); else carte(resume(resultat, nomGarde(resultat.garde)), "fin"); };
  // Un moment du bilan : la scène telle que vous l'aviez laissée, votre choix, celui de Pouls. Puis on le laisse faire.
  const moment = (i) => {
    const R = resultat, q = R.fins[i]; fermer(); poser(R.garde.seed, R.garde.niveau, { fresh: false }); revue = R; vue.lively = false; if (garde.seul.length) S.policy = pouls(garde.seul); appliquer(S, R.cmds, q.t); ncmd = S.cmds.length; vue.load(S, { fresh: false }); vue.lively = true; etat = "revoir"; app.dataset.etat = etat; faireEquipe(); vit(0); mesurer();
    const T = S.task(q.key), s = S.staff[q.s], v = q.by != null && q.by !== q.s ? S.staff[q.by] : null; duel = { T, s, v }; vue.frame(.01, { vis: () => true, night: 0, rate: RATE }); const a = vue.actorOf(s), b = T && anchor(vue, T); if (a && b) { const z = v && vue.actorOf(v), pt = [iso(a.x, a.y, 6), iso(b[0], b[1], 6), ...(z?.tx != null ? [iso(z.x, z.y, 6)] : [])], u0 = Math.min(...pt.map((q) => q[0])), u1 = Math.max(...pt.map((q) => q[0])), v0 = Math.min(...pt.map((q) => q[1])), v1 = Math.max(...pt.map((q) => q[1])); cam.user = true; cam.to = { x: (u0 + u1) / 2, y: (v0 + v1) / 2 + 6, k: clampv(Math.min(W * .62 / (Math.abs(u1 - u0) + 20), Hh * .42 / (Math.abs(v1 - v0) + 20)), Math.max(1.8, kMin), 7) }; }
    E.mom.innerHTML = `<p><b>${hm(garde.start + q.t)}</b> ${esc(q.texte)}</p><button class="b1" data-a="suivre">${svg("play")}Voir la suite</button><button data-a="quitter">Retour au bilan</button>`; E.mom.classList.add("on");
  };
  const suivre = () => { duel = null; ncmd = S.cmds.length; E.mom.classList.remove("on"); S.policy = pouls(); ordresDe(); vit(1); };
  const revoir = () => { const R = resultat; fermer(); revue = R; poser(R.garde.seed, R.garde.niveau); S.policy = pouls(); etat = "revoir"; app.dataset.etat = etat; faireEquipe(); vit(2); mesurer(); cadrer(); };

  /* ---------- L'équipe et la liste ---------- */
  const enCours = (s, mot = label) => { if (s.off) return [{ smur: "Au SMUR", malaise: "Se repose" }[s.off] || "Absent" + (s.f ? "e" : ""), 0]; if (!s.cur) return ["libre", 1]; const T = s.cur; if (T.apres) return [T.apres, 0]; return [T.state === "wait" ? (T.pret && !T.pret.on ? "Attend le patient" : "Attend un collègue") : fait(T, mot).replace(/^./, (c) => c.toUpperCase()), 0]; };
  const faireEquipe = () => {
    E.eq.replaceChildren(); chips = S.staff.filter((s) => !garde.seul.includes(s.role)).map((s, i) => { const b = document.createElement("button"); b.className = "chip"; b.style.setProperty("--m", METIER[s.role].c); b.innerHTML = `<canvas width="88" height="88"></canvas><span><b>${esc(s.nom.split(" ")[0])}</b><small></small></span><i class="av"><u></u></i><em></em>`; b.title = `${s.f && METIER[s.role].unf || METIER[s.role].un} · touche ${(i + 1) % 10}`; b.addEventListener("click", () => surEquipe(s)); E.eq.append(b); const p = portraits.get(s.id); if (p) b.querySelector("canvas").getContext("2d").drawImage(p, 0, 0); return { s, b, cv: b.querySelector("canvas"), st: b.querySelector("small"), av: b.querySelector("u"), q: b.querySelector("em"), k: "" }; });
  };
  const min_ = (v) => (v < .75 ? "tout de suite" : `${Math.max(1, Math.round(v))} min`), couleur = (T) => (T.p && GRAV[gravVue(T.p)]) || "#CBD5E1";
  const coupe = (T, s) => T.hurry && S.coupable(s) && s.cur !== T, eta = (T, s) => { if (coupe(T, s)) return S.travel(S.pos(s), T); const a = S.freeOf(s) ? { t: 0, loc: S.pos(s) } : S.avail(s); return a.t + S.travel(a.loc, T); };
  // Ce que l'on retarde en envoyant s : la tâche la plus pressante qui reste, et les minutes qu'elle y perd.
  const perte = (T, s, l) => { const o = S.open.filter((q) => q !== T && q.role === T.role && q.state === "open" && !q.by && q.p).sort(tri)[0]; if (!o) return null; const avant = Math.min(...l.map((z) => eta(o, z))), apres = Math.min(...l.filter((z) => z !== s).map((z) => eta(o, z)), eta(T, s) + T.est + S.travel(S.target(T), o)); return apres - avant >= 2.5 ? { o, m: Math.round(apres - avant) } : null; };
  // Le plus grave d'abord, d'après ce que l'on sait : avant le tri, un patient passe juste après les orange.
  const presse = (T) => (T.p ? gravVue(T.p) || 1.6 : T.kind === "clean" ? 1.5 : .5), tri = (a, b) => presse(b) - presse(a) || a.t0 - b.t0;
  const rows = new Map(); let hudT = 0;
  const hud = (dt) => {
    const c = S.score(), put = (e, v) => { if (e.textContent !== v) e.textContent = v; }; put(E.heure, hm(garde.start + S.now)); E.fil.style.transform = `scaleX(${Math.min(1, S.now / garde.duree)})`; const mn = (e, v) => { const s = min1(v); if (e.dataset.v !== s) { e.dataset.v = s; e.innerHTML = `${s}<span> min</span>`; } };
    const F = etat === "revoir" ? null : fant; mn(E.moi, etat === "revoir" ? revue.courbes[0][Math.min(garde.duree, Math.floor(S.now))] ?? c.wait : c.wait); const m = Math.min(garde.duree, Math.floor(S.now)), lu = F && F.c[Math.min(m, F.c.length - 1)]; mn(E.lui, etat === "revoir" ? c.wait : lu || 0); if (etat === "jeu" && F) { if (F.c.length > m) duelDe(c.wait, lu); if (!bientot && S.now > garde.duree - 10) { bientot = true; annonce("Fin de garde dans <b>10 minutes</b>"); } } put(E.sor, String(c.out)); put(E.pire, String(c.worse + c.late)); E.pire.parentNode.classList.toggle("mal", c.worse + c.late > 0);
    while (courbe.length <= Math.min(garde.duree, Math.floor(S.now))) courbe.push(c.wait); if (!jeuOn()) return;
    for (const q of chips) { const { s } = q, [txt, lib] = enCours(s, bref); put(q.st, txt); const T = s.cur, f = T?.state === "doing" ? clampv((S.now - T.t1) / (T.dur || T.est || 1), 0, 1) : T && s.mv ? clampv((S.now - s.mv.t0) / (s.mv.t1 - s.mv.t0 || 1), 0, 1) : 0, k = `${lib}${T?.state === "doing"}${sel === s}${sel?.sig && sel.role === s.role}${s.queue.length}${s.off}`; q.av.style.transform = `scaleX(${f})`; if (k !== q.k) { q.k = k; q.b.className = `chip${lib ? " libre" : ""}${T?.state === "doing" ? " fait" : ""}${sel === s ? " sel" : ""}${s.off || (sel?.sig && sel.role !== s.role) ? " non" : ""}`; q.q.textContent = s.queue.length ? "+" + s.queue.length : ""; } }
    if (etat !== "jeu") return; const l = S.open.filter((T) => T.state === "open" && !T.by && !garde.seul.includes(T.role)).sort(tri), n = Hh > 640 ? Math.floor((Hh - 250) / 46) : 5; put(E.nb, l.length ? String(l.length) : ""); app.classList.toggle("rien", !l.length); put(E.suite, l.length ? `${l.length} à faire` : "Tout est lancé"); const vu = new Set();
    l.slice(0, n).forEach((T, i) => { vu.add(T.id); let r = rows.get(T.id); if (!r) { r = document.createElement("li"); r.innerHTML = `<button style="--m:${METIER[T.role].c};--t:${METIER[T.role].t}"><i>${svg(T.kind)}</i><span><b>${nomDe(T)}</b><small>${esc(T.p ? T.p.nom + (T.place ? " · " + T.place.name : "") : T.place ? T.place.name : "Dans le couloir")}</small></span><time></time></button>`; r.firstChild.addEventListener("click", () => { const q = anchor(vue, T); choisir(T); if (q) { const [x, y] = toScreen(...q); if (x < pad[3] + 40 || x > W - pad[1] - 40 || y < pad[0] + 40 || y > Hh - pad[2] - 90) aller(q[0], q[1]); } }); r.firstChild.addEventListener("pointerenter", () => (hov = T)); r.firstChild.addEventListener("pointerleave", () => { if (hov === T) hov = null; }); rows.set(T.id, r); }
      r.style.setProperty("--g", couleur(T)); const w = S.now - T.t0; put(r.querySelector("time"), w < 1 ? "" : `${Math.floor(w)} min`); r.classList.toggle("tard", w > (T.p && gravVue(T.p) >= 3 ? 6 : 14)); r.classList.toggle("on", sel === T); if (E.liste.children[i] !== r) E.liste.insertBefore(r, E.liste.children[i] || null); });
    for (const [id, r] of rows) if (!vu.has(id)) { r.remove(); rows.delete(id); } if (sel?.sig && (sel.state === "done" || sel.state === "gone" || sel.state === "doing")) choisir(null);
  };
  /** Qui envoyer : ceux du bon métier, le premier sur place en tête. */
  const choix = (T) => {
    if (!T || etat !== "jeu") { E.choix.classList.remove("on"); return; } const eq = S.staff.filter((s) => s.role === T.role), l = S.staff.filter((s) => s.role === T.role).map((s) => ({ s, t: eta(T, s) })).sort((a, b) => a.t - b.t);
    E.choix.innerHTML = `<h3>${nomDe(T)}<small>${esc(T.p ? T.p.nom : T.place ? T.place.name : "Dans le couloir")}${T.mate ? ` · il faut aussi ${T.mate.role === "doc" ? "un médecin" : "un infirmier"}` : ""}</small></h3>${T.by ? `<p>${esc(T.by.nom)} s'en occupe.</p>` : ""}`; for (const { s, t } of l) { const b = document.createElement("button"), c = document.createElement("canvas"); c.width = c.height = 88; const p = portraits.get(s.id); if (p) c.getContext("2d").drawImage(p, 0, 0); b.style.setProperty("--m", METIER[s.role].c); b.append(c); b.insertAdjacentHTML("beforeend", `<span><b>${esc(s.nom)}</b><small>${s.off || s.part ? "absent" + (s.f ? "e" : "") : T.by === s ? "déjà prévu" : complet(T, s) ? "a déjà la suite" : coupe(T, s) ? `laisse ${esc(s.cur.p.nom)} en plan` : S.freeOf(s) ? "libre" : s.queue.length ? `${s.queue.length + 1} tâches avant` : "finit d'abord sa tâche"}</small></span><time>${s.off || s.part ? "" : min_(t)}</time>`); const x = s.off || s.part || T.by === s || T.hurry ? null : perte(T, s, eq); if (x) b.insertAdjacentHTML("beforeend", `<em>${esc(x.o.p.nom)} attendra ${x.m} min de plus</em>`); b.disabled = !!(s.off || s.part) || T.by === s || complet(T, s); b.addEventListener("click", (e) => envoyer(T, s, e.shiftKey)); E.choix.append(b); }
    if (T.by) { const b = document.createElement("button"); b.className = "rl"; b.textContent = "Remettre à faire"; b.addEventListener("click", () => { S.drop(T); jouer("tap"); choisir(null); }); E.choix.append(b); } E.choix.classList.add("on"); if (court) { const q = anchor(vue, T); if (q) { const [x, y] = toScreen(...q); if (x > W - 270 || x < 40 || y < 80 || y > Hh - 80) { const [u, v] = iso(...q), k = Math.max(cam.k, 2.4); cam.to = { x: u + 125 / k, y: v, k }; } } } else if (W < 760) { const q = anchor(vue, T); if (q) { const [u, v] = iso(...q); cam.to = { x: u, y: v + (E.choix.offsetHeight + 80 - 104) / 2 / Math.max(cam.k, 2.6), k: Math.max(cam.k, 2.6) }; } } placer();
  };
  const placer = () => { if (!sel?.sig || !E.choix.classList.contains("on") || W < 760 || court) { if (court) E.choix.style.transform = ""; return; } const q = rep.where(sel); if (!q) return; const w = E.choix.offsetWidth, h = E.choix.offsetHeight, x = q.x + 26 + w > W - 8 ? q.x - 26 - w : q.x + 26, y = clampv(q.y - 30, pad[0], Math.max(pad[0], Hh - pad[2] - h - 6)); E.choix.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`; };
  const choisir = (o) => { sel = o; choix(o?.sig ? o : null); };
  const complet = (T, s) => !T.hurry && !!s.cur && s.queue.length >= NIVEAUX[garde.niveau].file && T.by !== s;
  const envoyer = (T, s, front = false) => {
    if (complet(T, s)) { jouer("no"); vibrer(30); const a = vue.actorOf(s), q = chips.find((c) => c.s === s); if (a) vue.say(a, alea(PAROLES.plein), 1.6, "bad"); if (q) rejoue(q.b, "refus"); return false; }
    if (!S.assign(T, s, { front, coupe: coupe(T, s) })) { jouer("no"); return false; } ordres++; jouer("go"); vibrer(12); traits.push({ s, T, t: performance.now() / 1000, c: METIER[s.role].c }); const a = vue.actorOf(s); if (a) { a.hop = .35; if (s.queue.length && Math.random() < .5) vue.say(a, alea(PAROLES.ensuite), 1.6); else if (Math.random() < .5) vue.say(a, alea(PAROLES.oui), 1.4); } if (sel === T) choisir(null); return true;
  };
  const surEquipe = (s) => { if (etat === "revoir") { const a = vue.actorOf(s); if (a) aller(a.x, a.y, Math.max(cam.k, 4.5)); return; } if (etat !== "jeu") return; jouer("tap"); if (sel?.sig && sel.role === s.role) return envoyer(sel, s); if (sel === s) { const a = vue.actorOf(s); if (a) aller(a.x, a.y, Math.max(cam.k, 4.5)); return choisir(null); } choisir(s); };
  const surTache = (T) => { if (etat !== "jeu") return; if (guide && guide.e < 5 && guide.T !== T) return; jouer("tap"); if (sel?.staff && sel.role === T.role && T.by !== sel) { envoyer(T, sel); return; } if (sel === T && !T.by) { const s = S.staff.filter((q) => q.role === T.role && !q.off && !q.part && !complet(T, q)).sort((a, b) => eta(T, a) - eta(T, b))[0]; if (s) return envoyer(T, s); jouer("no"); return; } if (T.state === "doing") return choisir(T.p || null); choisir(sel === T ? null : T); };

  /* ---------- Ce que l'on annonce, ce que l'on explique ---------- */
  const file = []; let annT = 0, dernier = null; const annonce = (html, cls = "", p = null) => { if (guide) return; const q = { html, cls, p, t: S.now }; if (cls === "rouge") { file.unshift(q); if (dernier?.cls !== "rouge") annT = 0; } else { file.push(q); if (file.length > 3) file.splice(file.findIndex((z) => z.cls !== "rouge"), 1); } };
  const annoncer = (dt) => { if ((annT -= dt) > 0) return; let q; do q = file.shift(); while (q && q.cls !== "rouge" && S.now - q.t > 5); if (!q) { dernier = null; E.ann.classList.remove("on"); return; } dernier = q; E.ann.innerHTML = q.html; E.ann.className = `annonce on ${q.cls}`; annT = 4.2; }; E.ann.addEventListener("click", () => { const a = dernier?.p && vue.actorOf(dernier.p); if (a) aller(a.x, a.y, Math.max(cam.k, 4)); });
  // Au doigt, la caméra cherche pour vous : rien de choisi, aucun geste depuis trois secondes, et la tâche la plus pressante est hors champ ? Elle y va.
  let repos = 0; const veille = (dt) => {
    if (!tactile || etat !== "jeu" || guide || sel || doigts.size || cam.to || !vitesse) { repos = 0; return; } if (performance.now() - touche < 3000 || (repos += dt) < .8) return; repos = 0; const T = S.open.filter((q) => q.state === "open" && !q.by && !garde.seul.includes(q.role)).sort(tri)[0], q = T && anchor(vue, T); if (!q) return; const [x, y] = toScreen(...q); if (x > pad[3] + 30 && x < W - pad[1] - 30 && y > pad[0] + 30 && y < Hh - pad[2] - 10) return; const [u, v] = iso(...q); cam.to = { x: u, y: v, k: clampv(cam.k, court ? 1.75 : 2, 3) };
  };
  // Ce qu'il a dit en arrivant ; dans les étages, ce qu'il demande, ou ce que demandent les siens.
  const dits = (p) => { const T = p.old && S.open.find((q) => q.p === p && (q.dit || q.famille)), s = T ? T.dit || un(FAMILLES, p.id) : p.old || !p.known || p.belly || p.baby != null || p.info.ctx?.b.langue || (p.place && !/box|sauv|sas/.test(p.place.kind)) ? "" : plainteDe(p.info); return s && s !== "…" ? `<q>${T?.famille ? "Sa famille : " : !p.old && p.info.age < 7 ? parleur(p.info) + " : " : ""}«\u00a0${esc(s)}\u00a0»</q>` : ""; };
  const fiche = () => {
    const p = sel?.pt ? sel : !sel?.sig && hov?.pt ? hov : null, s = sel?.staff ? sel : hov?.staff ? hov : null, autre = hov && !hov.pt && !hov.staff && !hov.sig ? hov : null; let h = "";
    if (p && !p.gone) { const i = p.info, need = p.need === "box" && !p.place ? S.H.places.filter((q) => q.kind === "box" && q.dirty).length : 0, ctx = p.old ? "" : lignes(p).map((s) => mots(s, i.f)).join(" · "); h = `<b>${esc(p.nom)}, ${ageDit(i)}</b>${p.known && !p.old && gravVue(p) ? `<i style="--g:${GRAV[p.grav]}">Tri ${triLevel({ ...i, grav: p.grav })}</i>` : ""}<p>${p.old ? "Hospitalisé" + (i.f ? "e" : "") : p.belly || p.baby != null ? "Maternité" : !p.known ? "Motif à préciser au tri" : p.st === "consult" || p.place?.kind === "consult" ? "Consultation" : esc(motifDe(i))}</p>${p.dx ? `<p>${esc(p.dx)}</p>` : dits(p)}${ctx ? `<small>${esc(ctx)}</small>` : ""}<small>${esc((p.acts && p.acts.by ? `${p.acts.by.nom} : ${fait(p.acts)}` : p.doing || "attend").replace(/^./, (c) => c.toUpperCase()))}${need ? `, ${need} à désinfecter` : ""}${p.wait > 1 && !p.old ? `<br>${Math.round(p.wait)} min d'attente au total` : ""}</small>`; }
    else if (s) { h = `<b>${esc(s.nom)}</b><p>${(s.f && METIER[s.role].unf) || METIER[s.role].un}</p><small>${enCours(s)[0].replace(/^./, (c) => c.toUpperCase())}</small>${s.queue.length ? `<ol>${s.queue.map((T) => `<li>${nomDe(T)}${T.p ? ", " + esc(T.p.nom) : ""}</li>`).join("")}</ol>` : ""}`; }
    else if (autre) h = `${autre.nom ? `<b>${esc(autre.nom)}</b>` : ""}<small>${esc((autre.doing || "").replace(/^./, (c) => c.toUpperCase()))}</small>`;
    if (E.fiche.dataset.h !== h) { E.fiche.dataset.h = h; if (h) E.fiche.innerHTML = h; E.fiche.classList.toggle("on", !!h); }
  };

  /* ---------- Les gestes ---------- */
  const doigts = new Map(), rel = (e) => { if (tourne) return [e.clientY, innerWidth - e.clientX]; const r = scene.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; let drag = null;
  const zoom = (sx, sy, k) => { touche = performance.now(); const [cx, cy] = mid(), wx = cam.x + (sx - cx) / cam.k, wy = cam.y + (sy - cy) / cam.k; cam.k = clampv(k, kMin, 14); cam.x = wx - (sx - cx) / cam.k; cam.y = wy - (sy - cy) / cam.k; cam.user = true; cam.to = null; clamp(); };
  const quelqu = (sx, sy, m) => { let b = null, bd = m; for (const a of vue.all) { if (a.off || a.al < .4) continue; const q = a.body, [hx, hy] = toScreen(q.hx ?? a.x, q.hy ?? a.y, q.hz ?? 14), [x, y] = toScreen(a.x, a.y, FL), u = clampv(((sx - x) * (hx - x) + (sy - y) * (hy - y)) / ((hx - x) ** 2 + (hy - y) ** 2 || 1), 0, 1), d = Math.hypot(x + (hx - x) * u - sx, y + (hy - y) * u - sy); if (d < bd) { bd = d; b = a; } } return b && (b.s || b.p || b); };
  const debut = (bouge = 0) => { const l = [...doigts.values()]; drag = { bouge, x: cam.x, y: cam.y, k: cam.k, p: l.map((q) => [...q]) }; if (l.length === 2) { drag.d = Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]); drag.m = [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2]; drag.bouge = 99; } };
  scene.addEventListener("pointerdown", (e) => { if (etat === "vitrine" && e.pointerType !== "mouse") return; touche = performance.now(); scene.setPointerCapture(e.pointerId); doigts.set(e.pointerId, rel(e)); debut(); });
  scene.addEventListener("pointermove", (e) => {
    if (!doigts.has(e.pointerId)) { if (e.pointerType === "mouse") { const [x, y] = rel(e), q = jeuOn() || etat === "vitrine" ? rep.at(x, y) : null; hov = q ? q.T : quelqu(x, y, 13); scene.classList.toggle("vise", !!hov); } return; }
    doigts.set(e.pointerId, rel(e)); const l = [...doigts.values()]; if (l.length === 1 && drag.p.length === 1) { const dx = l[0][0] - drag.p[0][0], dy = l[0][1] - drag.p[0][1]; drag.bouge = Math.max(drag.bouge, Math.hypot(dx, dy)); if (drag.bouge > 6) { cam.x = drag.x - dx / cam.k; cam.y = drag.y - dy / cam.k; cam.user = true; cam.to = null; clamp(); scene.classList.add("tire"); } }
    else if (l.length === 2 && drag.d) { const d = Math.hypot(l[0][0] - l[1][0], l[0][1] - l[1][1]), m = [(l[0][0] + l[1][0]) / 2, (l[0][1] + l[1][1]) / 2], k = clampv(drag.k * d / drag.d, kMin, 14), [cx, cy] = mid(); cam.k = k; cam.x = drag.x + (drag.m[0] - cx) / drag.k - (m[0] - cx) / k; cam.y = drag.y + (drag.m[1] - cy) / drag.k - (m[1] - cy) / k; cam.user = true; cam.to = null; clamp(); }
  });
  const lache = (e) => {
    touche = performance.now();     if (!doigts.delete(e.pointerId)) return; if (doigts.size) return debut(99); scene.classList.remove("tire"); if (!drag || drag.bouge > 6 || e.type !== "pointerup") return; const [x, y] = rel(e), touch = e.pointerType !== "mouse", q = rep.at(x, y);
    if (etat === "jeu" && q) return surTache(q.T); const w = quelqu(x, y, touch ? 26 : 14); if (!w) return choisir(null); if (w.staff && etat === "jeu") return garde.seul.includes(w.role) ? choisir(w) : surEquipe(w); if (w.staff || w.pt) { if (etat === "jeu" && w.pt) { const T = S.open.filter((o) => o.p === w && !o.by && o.state === "open").sort(tri)[0]; if (T) return surTache(T); } return choisir(sel === w ? null : w); } choisir(null);
  };
  scene.addEventListener("pointerup", lache); scene.addEventListener("pointercancel", lache); scene.addEventListener("pointerleave", () => { if (!doigts.size) hov = null; });
  scene.addEventListener("wheel", (e) => { if (etat === "vitrine" && !e.ctrlKey) return; e.preventDefault(); zoom(...rel(e), cam.k * Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0014))); }, { passive: false }); scene.addEventListener("dblclick", (e) => { if (!rep.at(...rel(e))) zoom(...rel(e), cam.k * 1.6); });
  const vit = (v) => { vitesse = v; for (const b of app.querySelectorAll(".vit button")) b.classList.toggle("on", +b.dataset.v === v); app.classList.toggle("arret", !v); }; let avant = 1; const pause = () => { if (vitesse) { avant = vitesse; vit(0); } else vit(avant || 1); jouer("tap"); };
  const lien = async (b) => { const u = `${location.origin}${location.pathname}?garde=${garde.seed}-${garde.niveau}&defi=${Math.round(resultat.vous.wait * 10) / 10}`; try { await navigator.clipboard.writeText(u); } catch {} const s = b.querySelector("span"); if (s) { s.textContent = "Lien copié"; setTimeout(() => (s.textContent = "Lancer un défi"), 1800); } };
  const suite = (sens = 1) => { const l = S.open.filter((T) => T.state === "open" && !T.by && !garde.seul.includes(T.role)).sort(tri); if (!l.length || etat !== "jeu") return; const T = l[(l.indexOf(sel) + (sens > 0 ? 1 : l.length - 1)) % l.length], q = anchor(vue, T); choisir(T); if (q && W >= 760 && !court) aller(q[0], q[1]); };
  const FAIRE = { suite: () => { jouer("tap"); suite(); }, moment: (b) => moment(+b.dataset.i), suivre, jouer: () => { son.actif = true; jouer("tap"); ecran(true); defi = 0; lancer(); }, passer: () => { jouer("tap"); finGuide(); }, detail: () => { jouer("tap"); detail = !detail; montrer(); }, autre: () => vitrine(true), partir, neuve: () => { jouer("tap"); defi = 0; lancer(); }, encore: () => { jouer("tap"); garde.niveau === "guide" ? lancer() : lancer(garde.seed, garde.niveau); }, revoir, quitter: () => (etat === "revoir" ? (revue = null, duel = null, E.mom.classList.remove("on"), montrer()) : quitter()), son: (b) => { b.innerHTML = svg(basculer() ? "son" : "muet"); }, lien };
  for (const b of document.querySelectorAll("[data-jouer]")) b.addEventListener("click", (e) => { e.preventDefault(); FAIRE.jouer(); });
  app.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.a) FAIRE[b.dataset.a]?.(b); else if (b.dataset.v) { vit(+b.dataset.v); jouer("tap"); } });
  addEventListener("keydown", (e) => {
    if (!app.classList.contains("plein") || e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key; if (guide && k === " ") return e.preventDefault(); if (k === "Escape") { if (sel) choisir(null); else if (jeuOn() && vitesse) pause(); else if (etat === "revoir") FAIRE.quitter(); else if (etat === "bilan" || etat === "intro") quitter(); return; } if (!jeuOn()) return;
    if (k === " ") { e.preventDefault(); if (document.activeElement?.tagName === "BUTTON") document.activeElement.blur(); return pause(); } if (/^[0-9]$/.test(k) && etat === "jeu") { const q = chips[(+k + 9) % 10]; if (q) surEquipe(q.s); return; }
    if (k === "Tab" && etat === "jeu" && !e.target.closest?.(".pan")) { e.preventDefault(); suite(e.shiftKey ? -1 : 1); } if (k === "Enter" && sel?.sig && document.activeElement?.tagName !== "BUTTON") surTache(sel);
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k]; if (d) { e.preventDefault(); cam.x += d[0] * 60 / cam.k; cam.y += d[1] * 60 / cam.k; cam.user = true; cam.to = null; clamp(); } if (k === "+" || k === "=") zoom(...mid(), cam.k * 1.25); if (k === "-") zoom(...mid(), cam.k / 1.25);
  });

  /* ---------- Le temps ---------- */
  // Le portrait de chacun, pris sur place : une image de la scène, cadrée sur le visage.
  const photo = () => { if (!vue.built) return; const s = S.staff.find((q) => !portraits.has(q.id)); if (!s) return; const c = vue.portrait(s, 88); if (!c) return; portraits.set(s.id, c); const q = chips.find((z) => z.s === s); if (q) q.cv.getContext("2d").drawImage(c, 0, 0); };
  const image = (now) => {
    requestAnimationFrame(image); if (!visible || document.hidden || !W) { last = 0; return; } const d0 = last ? (now - last) / 1000 : 1 / 60; last = now; pace(d0 * 1000); const dt = Math.min(.05, d0); let d = dt * (etat === "vitrine" ? (calm ? 0 : 1) : vitesse);
    if (etat === "bilan") d = 0; else if (etat === "intro") d = dt; if (etat !== "intro" && etat !== "bilan" && (etat !== "jeu" || vue.built)) { S.advance(Math.min(garde.duree + .01, S.now + d * (etat === "vitrine" ? .3 : RATE))); ordresDe(); }
    if (S.now >= garde.duree) { if (etat === "jeu") { finir(); d = 0; } else if (etat === "revoir") { revue = null; return montrer(); } else if (etat === "vitrine") return vitrine(); }
    if (cam.to) { const u = 1 - Math.exp(-dt * 5); cam.x += (cam.to.x - cam.x) * u; cam.y += (cam.to.y - cam.y) * u; cam.k *= (cam.to.k / cam.k) ** u; if (Math.hypot(cam.to.x - cam.x, cam.to.y - cam.y) < .3 && Math.abs(cam.to.k / cam.k - 1) < .004) cam.to = null; clamp(); } if (etat === "vitrine") cinema(dt); if (jeuOn()) photo(); if (etat === "jeu" && fant && vitesse) fant.avancer(3); for (const s of S.staff) { const a = vue.actorOf(s); if (a) a.hide = !!s.dehors; }
    const n = jour(), [cx, cy] = mid(); let q = d, first = true; do { vue.frame(Math.min(.05, q), { vis, night: n[0] < .92 ? 1 - n[0] + .3 : 0, rate: etat === "vitrine" ? .3 : RATE }); q -= .05; first = false; } while (q > .001 && !first && q < 1); gl.render([W, Hh], { k: cam.k, ox: cx - cam.x * cam.k, oy: cy - cam.y * cam.k }, n);
    rep.draw({ W, H: Hh, d: ov.width / W, k: cam.k, S, vue, toScreen, sel: etat === "vitrine" ? sel || film?.s || null : sel, hov, jeu: etat === "jeu" ? true : etat === "intro" ? "nu" : false, pad, traits, duel, effets, calme: calm, cible: guide?.T }); if ((hudT -= dt) < 0) { hudT = .1; hud(.1); fiche(); suivreGuide(.1); veille(.1); } placer(); annoncer(dt);
  };
  new IntersectionObserver((l) => (visible = l[0].isIntersecting)).observe(app);
  const g = new URLSearchParams(location.search).get("garde")?.match(/^(\d{1,5})-(guide|express|calme|normal|dur|crise)$/); vitrine(!g); defi = Math.max(0, Math.min(999, parseFloat(new URLSearchParams(location.search).get("defi")) || 0)); if (g) intro(+g[1], g[2]); requestAnimationFrame(image); setTimeout(() => app.classList.add("pret"), 60);
  if (new URLSearchParams(location.search).has("test")) window.__jeu = { get S() { return S; }, get etat() { return etat; }, cam, vue, rep, vit, envoyer, choisir, eta, aller, gl, avance: (m) => { S.advance(Math.min(garde.duree, S.now + m)); }, get resultat() { return resultat; }, get garde() { return garde; }, get guide() { return guide; } };
}
