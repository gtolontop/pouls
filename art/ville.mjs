// Vérifie la ville qui entoure l'hôpital : les rues se rejoignent et vont jusqu'au bord, tout ce qui roule reste sur la chaussée, aucun
// bâtiment ne déborde ni ne cache l'hôpital, chaque porte donne sur la rue. Puis on laisse vivre quelques villes : personne ne se heurte.
//   node art/ville.mjs [villes par profil = 15] [villes animées par profil = 2]
import { readFileSync } from "node:fs";
import { isMainThread } from "node:worker_threads";
import { build, layout } from "../site/assets/jeu/hopital.js";
import { CLES, lieuDe } from "../site/assets/jeu/profils.js";
import { AMBIANCES, createDehors, surCourbe, tracer, villeDe } from "../site/assets/jeu/ville.js";
import { GABARIT, poser } from "../site/assets/jeu/conduite.js";
import { ARBRES, ARBUSTES, enSaison } from "../site/assets/jeu/flore.js";
import { tirer } from "../site/assets/jeu/garde.js";
import { ouvriers } from "./ouvriers.mjs";
const N = +(process.argv[2] || 15), VIE = +(process.argv[3] ?? 2), { abs, cos, sin, max, floor } = Math, M = JSON.parse(readFileSync(new URL("../site/assets/art/ville.json", import.meta.url))).decor.models;
const ROULE = /^(route|cour|place)$/, MARCHE = /^(trottoir|parvis|dalle|allee|sentier)$/, GARE = /^(auto|citadine|fourgon|camion|quai|barriere|guerite|recharge)$/, fautes = {}, vues = {}, pleins = [], visites = [0, 0], dire = (k, m) => { fautes[k] = (fautes[k] || 0) + 1; if ((vues[k] = (vues[k] || 0) + 1) < 5) console.log("  ", k, m); };
let dits = null; const note = (k, m) => (dits ? dits.push([k, m]) : dire(k, m)), qui = (...l) => dits.push([null, l]);      // une ville garde ses défauts pour elle ; ils se disent dans l'ordre des villes
const coupe = (a, b, e = 0) => a[0] < b[2] - e && a[2] > b[0] + e && a[1] < b[3] - e && a[3] > b[1] + e;

/** Ce que l'on atteint depuis (x, y) sans quitter les sols permis. */
const atteint = (V, ok, x, y, pas = 3) => {
  const [x0, y0, x1, y1] = V.bornes, nx = floor((x1 - x0) / pas), ny = floor((y1 - y0) / pas), vu = new Uint8Array(nx * ny), p = [floor((y - y0) / pas) * nx + floor((x - x0) / pas)]; vu[p[0]] = 1;
  while (p.length) { const k = p.pop(), i = k % nx, j = (k - i) / nx; for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { const q = b * nx + a; if (a < 0 || b < 0 || a >= nx || b >= ny || vu[q] || !ok(x0 + (a + .5) * pas, y0 + (b + .5) * pas)) continue; vu[q] = 1; p.push(q); } }
  return (x, y, r = 2) => { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) { const i = floor((x - x0) / pas) + a, j = floor((y - y0) / pas) + b; if (i >= 0 && j >= 0 && i < nx && j < ny && vu[j * nx + i]) return true; } return false; };
};
/* ---------- Les parkings ----------
   Chaque place s'ouvre sur une allée, les allées ne font qu'un réseau, rien ne se chevauche ; une voiture garée tient dans sa case, rien ne
   traîne dans une allée, et la voiture du visiteur passe partout sans toucher personne. */
const garage = (H, V, p, n) => {
  const [XW, YN, XE, YS] = V.campus, cases = p.places.map((k) => (abs(sin(k.h)) > .5 ? [k.x - 12, k.y - 22, k.x + 12, k.y + 22] : [k.x - 22, k.y - 12, k.x + 22, k.y + 12])), dedans = (r, x, y, e = 0) => x > r[0] - e && x < r[2] + e && y > r[1] - e && y < r[3] + e;
  if (p.places.length < (p === V.pk ? 14 : 8)) note("parking trop petit", `${n} ${p.places.length}`);
  for (const [i, c] of cases.entries()) { const k = p.places[i], x = k.x - cos(k.h) * 28, y = k.y - sin(k.h) * 28; if (!p.sol.some((a) => dedans(a, x, y))) note("place sans allée", `${n} ${k.x | 0},${k.y | 0}`); if (p.sol.some((a) => coupe(a, c, .1))) note("place sur une allée", `${n} ${k.x | 0},${k.y | 0}`); if (c[0] < XW || c[1] < YN || c[2] > XE || c[3] > YS || H.rects.some((r) => coupe(c, [r[0] - 6, r[1] - 6, r[2] + 6, r[3] + 6]))) note("place hors du terrain", `${n} ${k.x | 0},${k.y | 0}`); for (const o of cases.slice(i + 1)) if (coupe(c, o, .1)) note("places mêlées", n); }
  const vu = new Set([0]), pile = [0]; while (pile.length) { const a = p.sol[pile.pop()]; for (const [j, b] of p.sol.entries()) if (!vu.has(j) && coupe(a, b, -.1)) { vu.add(j); pile.push(j); } } if (vu.size < p.sol.length) note("allée isolée", n);
  for (const a of p.sol) for (const [x, y] of [[a[0], a[1]], [a[2], a[1]], [a[0], a[3]], [a[2], a[3]], [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2]]) { const t = V.type(x + ((a[0] + a[2]) / 2 > x ? 9 : -9), y + ((a[1] + a[3]) / 2 > y ? 9 : -9)); if (t !== "cour" && !(p === V.pk && t === "trottoir")) note("allée encombrée", `${n} ${x | 0},${y | 0} ${t}`); }
  const B = p.boite, l = V.objets.filter((o) => dedans(B, o.x, o.y, 4)), autos = l.filter((o) => /^(auto|citadine)$/.test(o.m)), corps = autos.map((o) => { const m = M[o.m][14]; return { x: o.x, y: o.y, L: m[3] - .3, w: m[2], u: [-sin(o.h), cos(o.h)] }; }), coins = (c) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [c.x + c.u[0] * c.L * a - c.u[1] * c.w * b, c.y + c.u[1] * c.L * a + c.u[0] * c.w * b]);
  for (const [i, c] of corps.entries()) { const k = cases.find((r) => dedans(r, c.x, c.y)); if (!k || coins(c).some(([x, y]) => !dedans(k, x, y, .25))) note("voiture hors de sa case", `${n} ${c.x | 0},${c.y | 0}`); for (const o of corps.slice(i + 1)) if (mord(c, o)) note("voitures mêlées", n); }
  const R = { lampe: 1.5, guerite: 5.4, barriere: 1.6, recharge: 1.3, panneauP: 2 }, large = (o) => (o.arbre || ARBRES[o.esp] ? 2 : ARBUSTES[o.esp] ? 4 : R[o.m]); for (const o of l) { const r = large(o); if (!r) continue; if (corps.some((c) => mord(c, { x: o.x, y: o.y, L: r, w: r, u: [1, 0] }))) note("voiture contre un objet", `${n} ${o.m}`); if (o.m !== "barriere" && p.sol.some((a, i) => (p !== V.pk || i < p.sol.length - 1) && dedans(a, o.x, o.y, r - 1))) note("objet dans une allée", `${n} ${o.m}`); }
  const plein = autos.length / p.places.length; pleins.push(plein); if (p === V.pk && (plein < .6 || plein > .95)) note("remplissage", `${n} ${plein.toFixed(2)}`);
  if (p !== V.pk) return; if (!p.va) return note("visiteur sans place", n);
  const durs = [...corps, ...l.filter((o) => ARBRES[o.esp] || /^(guerite|barriere|lampe|recharge)$/.test(o.m)).map((o) => ({ x: o.x, y: o.y, L: large(o), w: large(o), u: [1, 0] }))];
  for (const k of ["va", "recule", "part"]) for (let s = 0, c = { lat: 0 }; s <= p[k].len; s += 2) { poser(c, p[k], s, GABARIT.car, k === "recule"); const q = { x: c.x, y: c.y, L: 20.2, w: 8.6, u: [cos(c.h), sin(c.h)] }, o = durs.find((o) => mord(q, o)); if (o) { note("le visiteur accroche", `${n} ${k} ${c.x | 0},${c.y | 0} contre ${o.x | 0},${o.y | 0}`); break; } }
};
/* ---------- Ce qui pousse ----------
   Une ville a son caractère : quelques espèces, pas toutes ; en aucune saison un modèle inconnu ; les trottoirs ne portent pas plus d'arbres
   qu'avant : un tous les sept mètres, d'un seul côté. Un gros houppier ne traverse pas un mur, rien ne pousse sur un passage. */
const especes = {}, rue = [0, 0, 0], flore = (H, V, n) => {
  const F = V.flore, A = V.objets.filter((o) => o.arbre), vues = new Set(A.map((o) => o.esp)); if (F.arbres.length < 4 || F.arbres.length > 6 || new Set(F.arbres).size < F.arbres.length) note("palette", `${n} ${F.arbres}`); if ([...vues].some((k) => !F.arbres.includes(k) && !F.rues.includes(k) && !F.replis.includes(k))) note("espèce hors palette", `${n} ${[...vues]}`);
  for (const d of ["canicule", "champignons", "pollen", "verglas", ""]) for (const o of enSaison(V, d).objets) if (!M[o.m] || (o.esp && !/^#[0-9A-Fa-f]{6}$/.test(o.c0))) note("plante mal habillée", `${n} ${d} ${o.m} ${o.c0}`);
  const T = V.objets.filter((o) => o.arbre && !o.lieu), long = V.rues.reduce((a, r) => a + (r.ax === "x" ? V.bornes[2] - V.bornes[0] : V.bornes[3] - V.bornes[1]), 0); rue[0] += T.length; rue[1] += long; rue[2]++; if (T.length > long / 72) note("trop d'arbres sur les trottoirs", `${n} ${T.length}`);
  for (const o of V.objets) if (o.esp && o.m !== "roseaux" && !/^haie/.test(o.m) && /^(allee|sentier)$/.test(V.type(o.x, o.y)) && !o.pied) note("plante sur un chemin", `${n} ${o.esp} ${V.type(o.x, o.y)}`);
  for (const o of A) { especes[o.esp] = (especes[o.esp] || 0) + 1; const e = ARBRES[o.esp], g = (o.jeune ? 4.4 : e.r) * o.s; for (const b of [...V.batiments, ...H.rects.map(([x0, y0, x1, y1]) => ({ x0, y0, x1, y1, nom: "hôpital" }))]) { const dx = max(b.x0 - o.x, 0, o.x - b.x1), dy = max(b.y0 - o.y, 0, o.y - b.y1); if (Math.hypot(dx, dy) < g * .6) { note("arbre dans un mur", `${n} ${o.esp} ${b.nom}`); break; } } }
};
if (isMainThread) for (const [k, e] of [...Object.entries(ARBRES), ...Object.entries(ARBUSTES)]) { const m = M[e.m || k]; if (!m) note("modèle inconnu", k); else if (abs(m[14][4] - e.h) > 1.2 || m[14][4] > e.h + .5) note("hauteur", `${k} ${m[14][4]} et non ${e.h}`); }
const tracee = (H, V0, q) => {
  const V = enSaison({ ...V0, cour: [] }, "canicule"), [x0, y0, x1, y1] = V.bornes, dans = (x, y) => x > x0 && x < x1 && y > y0 && y < y1, W = V.rues.find((r) => r.id === "W");
  // Les rues : chacune coupe toutes celles qui la croisent et va d'un bord à l'autre.
  for (const r of V.rues) { for (let u = 2; u < 1e4; u += 6) { const [x, y] = r.ax === "x" ? [x0 + u, r.c] : [r.c, y0 + u]; if (!dans(x, y)) break; if (V.type(x, y) !== "route") { note("rue interrompue", `${q} ${r.id} ${x | 0},${y | 0} ${V.type(x, y)}`); break; } } }
  if (V.carrefours.length !== V.rues.filter((r) => r.ax === "x").length * V.rues.filter((r) => r.ax === "y").length || V.rues.length < 3) note("carrefour manquant", q);
  const sens = new Set(V.voies.map((v) => v.nom)); for (const r of V.rues) for (const d of [1, -1]) if (!sens.has(r.id + d)) note("voie manquante", q + " " + r.id + d); if (!sens.has("depose")) note("voie manquante", q + " dépose-minute");
  const roule = atteint(V, (x, y) => ROULE.test(V.type(x, y) || ""), W.c, (y0 + y1) / 2); for (const [n, l] of [["ambulances", V.quais], ["parking", V.parkings.flatMap((k) => k.places).map((p) => [p.x, p.y])], ["livraisons", [[V.lg.x0 + 60, V.lg.y0 + 14]]]]) for (const [x, y] of l) if (!roule(x, y)) note("accès coupé", q + " " + n);
  // Tout ce qui roule, avec sa largeur, reste sur la chaussée.
  const suit = (C, l, n) => { for (let s = 0; s <= C.len; s += 5) { const [x, y] = surCourbe(C, s), [a, b] = surCourbe(C, s + 1), [c, d] = surCourbe(C, s - 1), k = Math.hypot(a - c, b - d) || 1; for (const e of [-l, l]) { const X = x - (b - d) / k * e, Y = y + (a - c) / k * e; if (dans(X, Y) && !ROULE.test(V.type(X, Y) || "")) return note("hors de la chaussée", `${q} ${n} ${X | 0},${Y | 0} ${V.type(X, Y)}`); } } };
  for (const v of V.voies) suit(v.C, 8.5, v.nom); for (const [i, e] of V.voie.entree.entries()) { suit(e.av, 10, "ambulance " + i); suit(e.ar, 10, "ambulance " + i); suit(V.voie.sortie[i], 10, "sortie " + i); } if (V.pk.va) for (const k of ["va", "recule", "part"]) suit(V.pk[k], 7.6, "parking " + k);
  // Les bâtiments.
  for (const [i, b] of V.batiments.entries()) {
    const r = [b.x0, b.y0, b.x1, b.y1], n = `${q} ${b.nom} ${r.map(Math.round)}`; if (b.x0 < x0 - .5 || b.y0 < y0 - .5 || b.x1 > x1 + .5 || b.y1 > y1 + .5) note("hors de la maquette", n);
    for (const s of V.rues) { const e = 41.9, z = s.ax === "x" ? [x0, s.c - e, x1, s.c + e] : [s.c - e, y0, s.c + e, y1]; if (coupe(r, z)) note("bâtiment sur la rue", n + " " + s.id); } if (!b.dedans && coupe(r, V.campus)) note("bâtiment dans l'enceinte", n);
    for (const h of H.rects) { if (coupe(r, [h[0] - 4, h[1] - 4, h[2] + 4, h[3] + 4])) note("bâtiment sur l'hôpital", n); if (Math.max(0, r[0] - h[2], r[1] - h[3]) < Math.min(b.h, r[2] - h[0], r[3] - h[1])) note("cache l'hôpital", n); }
    for (const o of V.batiments.slice(i + 1)) if (coupe(r, [o.x0, o.y0, o.x1, o.y1], .6)) note("bâtiments mêlés", n + " / " + o.nom);
  }
  // Le mobilier : rien sur la chaussée, rien dans l'hôpital, rien devant les portes ni sur les brancards qui attendent dehors.
  const garde = [...H.doors.filter((d) => d.x <= .5 && d.ax === "y").map((d) => [d.x - 30, d.y - 8, d.x, d.y + 8]), ...H.west.rang.map((l) => { const [x, y] = l.in.at(-1); return [x - 9, y - 6, x + 9, y + 6]; })];
  for (const o of V.objets) { if (!M[o.m]) { note("modèle inconnu", o.m); continue; } if (!dans(o.x, o.y)) { note("objet hors de la maquette", `${q} ${o.m}`); continue; } const t = V.type(o.x, o.y); if (t === "route" || (/^(cour|place)$/.test(t) && !GARE.test(o.m) && o.m !== "caserne")) note("objet sur la chaussée", `${q} ${o.m} ${o.x | 0},${o.y | 0} ${t}`); if (H.rects.some((r) => o.x > r[0] - 3 && o.x < r[2] + 3 && o.y > r[1] - 3 && o.y < r[3] + 3)) note("objet dans l'hôpital", `${q} ${o.m} ${o.x | 0},${o.y | 0}`); if (garde.some((r) => o.x > r[0] && o.x < r[2] && o.y > r[1] && o.y < r[3])) note("objet devant une porte", `${q} ${o.m} ${o.x | 0},${o.y | 0}`); if (o.esp && H.rects.some((r) => Math.max(6, o.x - r[2], o.y - r[3]) < Math.min(M[o.m][14][4] * (o.s || 1), o.x - r[0], o.y - r[1]))) note("plante devant l'hôpital", `${q} ${o.x | 0},${o.y | 0}`); }
  flore(H, V0, q); for (const p of V.parkings) garage(H, V, p, `${q} ${p.nom}`);
  // Les portes : à pied, sans quitter les trottoirs, jusqu'à la rue ; et de là, au parking et à l'arrêt de bus.
  const pied = atteint(V, (x, y) => MARCHE.test(V.type(x, y) || ""), -8, 131); for (const d of H.doors) if (d.x <= .5 && d.ax === "y") if (!pied(d.x - 7, d.y, 3)) note("porte isolée", `${q} ${d.y}`); for (const [n, x, y] of [["trottoir", W.c + 38, V.passage.y], ["sortie", ...H.nodes.outF], ["arrêt de bus", V.bus.x, V.bus.y - 20], ...V.pk.passages.map(([x, y]) => ["parking", x, y])]) if (!pied(x, y, 3)) note("chemin coupé", q + " " + n);
};

/* ---------- Quelques minutes de rue ---------- */
const boite = (c, r = 0) => ({ x: c.x, y: c.y, L: (c.L || 28) - 1 - r, w: (c.w || 10.5) - .5 - r, u: [cos(c.h), sin(c.h)] }), mord = (p, q) => { const n = (r) => [-r.u[1], r.u[0]], dx = q.x - p.x, dy = q.y - p.y; for (const a of [p.u, n(p), q.u, n(q)]) { const e = (r) => r.L * abs(r.u[0] * a[0] + r.u[1] * a[1]) + r.w * abs(n(r)[0] * a[0] + n(r)[1] * a[1]); if (abs(dx * a[0] + dy * a[1]) > e(p) + e(q)) return false; } return true; };
const vivre = (g, H, V, secondes) => {
  const place = (a, x, y, h) => Object.assign(a, { x, y, h }), D = createDehors(V, g.evs, { gl: {}, R: [], rig: {}, actor: (key, look, seed, o) => ({ key, look, seed, x: 0, y: 0, h: 0, al: 0, ...o }), place, lookOf: () => ({ pal: [] }), thing() {}, assis: place, vis: () => true, decor: "" });
  let now = 0, vehs = [], choc = 0, n = 0; const vu = new Set(), venus = new Set(), repartis = new Set(); for (let i = 0; i < secondes * 20; i++) {
    now += .018; for (const ev of g.evs) if (ev.k === "amb" && D.arrive.get(ev) - now < D.AVANT && ev.t > now - .1 && !vu.has(ev)) { vu.add(ev); const b = V.quais.find((q) => !vehs.some((v) => v.bay === q && !v.left)); if (b) vehs.push({ bay: b, t0: ev.t, ev, h: 0, wd: 0, open: 0, C: null }); } for (const v of vehs) { if (now > v.t0 && !v.C) v.C = {}; if (v.C && now > v.t0 + 6) v.C.gone = true; }
    D.step(.05, now, vehs, 0); vehs = vehs.filter((v) => !v.dead); for (const c of D.tout) if (c.etape != null) { venus.add(c); if (c.etape === 2 && c.y > V.campus[3] + 20) repartis.add(c); } if (i % 4) continue; n++; const l = [...D.tout, ...vehs].filter((c) => c.al > .3), B = l.map((c) => boite(c)); let k = false; for (let a = 0; a < B.length; a++) { for (let b = a + 1; b < B.length; b++) k ||= mord(B[a], B[b]); for (const p of D.passants) k ||= p.al > .3 && mord(B[a], { x: p.x, y: p.y, L: .6, w: .6, u: [1, 0] }); } if (k) { choc++; if (process.env.QUI) for (let a = 0; a < B.length; a++) { for (let b = a + 1; b < B.length; b++) if (mord(B[a], B[b])) qui("   ", l[a].model, l[a].voie?.nom, l[a].etape, "/", l[b].model, l[b].voie?.nom, l[b].etape, l[b].x | 0, l[b].y | 0); for (const p of D.passants) if (p.al > .3 && mord(B[a], { x: p.x, y: p.y, L: .6, w: .6, u: [1, 0] })) qui("   ", l[a].model, l[a].voie?.nom, l[a].etape, "/ passant", p.x | 0, p.y | 0, V.campus.map(Math.round).join()); } }
  } visites[0] += venus.size; visites[1] += repartis.size; if (!repartis.size) note("visiteur jamais reparti", `${H.seed} ${venus.size} venus`); return [choc, n];
};

const de = (s, ta) => layout(s, ta === "moyen" ? ta : lieuDe(s, ta));
/** Une ville, seule : ses défauts, dans l'ordre où on les trouve, et ses comptes. */
const ville = ({ ta, s }) => {
  dits = []; pleins.length = 0; visites.fill(0); rue.fill(0); for (const k in especes) delete especes[k];
  const H = build(s, de(s, ta)), a = performance.now(), V = tracer(H), ms = performance.now() - a; let images = 0, chocs = 0; tracee(H, V, `${ta} ${s}`);
  if (s % 25 === 1) { const Z = tracer(build(s, de(s, ta))); if (JSON.stringify(Z.objets) !== JSON.stringify(V.objets) || Buffer.compare(Buffer.from(Z.terrain.buf), Buffer.from(V.terrain.buf))) note("tirage instable", `${ta} ${s}`); }
  if (s <= VIE) { const [c, n] = vivre(tirer(s, s % 2 ? "normal" : "dur", s % 3 ? null : "car", ta === "moyen" ? null : ta), H, villeDe(H), 240); chocs = c; images = n; if (c > n * .02) note("circulation", `${ta} ${s} ${c} images sur ${n}`); }
  const r = { dits, ms, cle: V.cle, images, chocs, pleins: [...pleins], visites: [...visites], rue: [...rue], especes: { ...especes } }; dits = null; return r;
};
const { seul, repartir } = ouvriers(import.meta.url, ville);
if (!seul) {
const t0 = performance.now(), quartiers = {}, T = { especes: {}, pleins: [], visites: [0, 0], rue: [0, 0, 0] }; let nb = 0, pire = 0, images = 0, chocs = 0;
const cas = ["moyen", ...CLES].flatMap((ta) => Array.from({ length: N }, (_, i) => ({ ta, s: i + 1 })));
for await (const r of repartir(cas)) {
  const { ta, s } = cas[nb++]; for (const [k, m] of r.dits) k ? dire(k, m) : console.log(...m); if (s > 3) pire = max(pire, r.ms); (quartiers[ta] ??= {})[r.cle] = (quartiers[ta][r.cle] || 0) + 1; images += r.images; chocs += r.chocs;
  T.pleins.push(...r.pleins); for (const k of ["visites", "rue"]) r[k].forEach((v, i) => (T[k][i] += v)); for (const k in r.especes) T.especes[k] = (T.especes[k] || 0) + r.especes[k];
}
pleins.length = 0; pleins.push(...T.pleins); Object.assign(visites, T.visites); Object.assign(rue, T.rue); for (const k in especes) delete especes[k]; Object.assign(especes, T.especes);
const total = Object.values(fautes).reduce((a, b) => a + b, 0); console.log(`${nb} villes en ${((performance.now() - t0) / 1000).toFixed(1)} s, tracé le plus long ${pire.toFixed(0)} ms ; quartiers ${JSON.stringify(quartiers)}`); console.log(`${pleins.length} parkings, remplis à ${(100 * pleins.reduce((a, b) => a + b, 0) / pleins.length).toFixed(0)} % en moyenne ; ${visites[0]} visiteurs venus, ${visites[1]} repartis`); console.log(`${images} instants de rue, ${chocs} où deux silhouettes se frôlent`);
console.log(`arbres : ${Object.entries(especes).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(", ")} ; ${(rue[0] / rue[2]).toFixed(1)} sur les trottoirs par ville, un tous les ${(rue[1] / rue[0] / 10).toFixed(0)} m de rue`);
if (Object.keys(AMBIANCES).length < 4) note("ambiances", "moins de quatre"); console.log(total ? `${total} défauts ${JSON.stringify(fautes)}` : "aucun défaut"); process.exitCode = total ? 1 : 0;
}
