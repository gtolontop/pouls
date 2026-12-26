// Regarde rouler la ville, image par image, et mesure ce qui trahirait un faux véhicule : deux carrosseries l'une dans l'autre, une voiture qui
// glisse en crabe ou pivote sur place, un virage trop serré, un à-coup, une roue sur le trottoir, une roue qui patine. Rien n'est lu dans le
// calcul de ville.js : seulement où est chaque véhicule, son cap et ses roues, comme à l'écran.
//   node art/conduite.mjs [graines par profil = 3] [secondes = 240]      QUI=1 pour le détail
import { readFileSync } from "node:fs";
import { build, layout } from "../site/assets/jeu/hopital.js";
import { CLES, lieuDe } from "../site/assets/jeu/profils.js";
import { createDehors, villeDe } from "../site/assets/jeu/ville.js";
import { tirer } from "../site/assets/jeu/garde.js";
import { ouvriers } from "./ouvriers.mjs";
const N = +(process.argv[2] || 3), SEC = +(process.argv[3] || 240), D = 1 / 60, { abs, cos, sin, max, hypot, atan2, PI } = Math, lit = (f) => JSON.parse(readFileSync(new URL("../site/assets/art/" + f, import.meta.url)));
const rig = { ...lit("models.json").rigs, ...lit("ville.json").vivants.rigs }, ROULE = /^(route|cour|place)$/, wrap = (a) => atan2(sin(a), cos(a));
/** La carrosserie : demi-longueur devant et derrière l'origine, demi-largeur, voie ; ar et av : les essieux. */
const CORPS = { car: [20.4, 20.2, 8.8, 7.6], bus: [39.4, 39.2, 11.4, 10], cycliste: [8, 8, 1.6, 0], ambulance: [26, 29.5, 10.3, 9.2], vsav: [30, 29.5, 10.8, 9.2], smur: [29.8, 29.5, 10.1, 9.2] };
const boite = (c) => { const [a, b, w] = c.K, m = (a - b) / 2; return { x: c.x + cos(c.h) * m, y: c.y + sin(c.h) * m, L: (a + b) / 2, w, u: [cos(c.h), sin(c.h)] }; };
const mord = (p, q) => { const n = (r) => [-r.u[1], r.u[0]], dx = q.x - p.x, dy = q.y - p.y; let k = 1e9; for (const a of [p.u, n(p), q.u, n(q)]) { const e = (r) => r.L * abs(r.u[0] * a[0] + r.u[1] * a[1]) + r.w * abs(n(r)[0] * a[0] + n(r)[1] * a[1]); k = Math.min(k, e(p) + e(q) - abs(dx * a[0] + dy * a[1])); } return k; };      // de combien ils se mordent ; négatif : ils ne se touchent pas

let T = {}, chocs = {}, morsure = { m: 0 }, parcours = {}, dits = [], images = 0, autos = 0, cout = 0, tard = 0, garees = 0;
const serie = (g, k, v, ou) => { const s = ((T[g] ??= {})[k] ??= { l: [], ou: null, m: -1 }); s.l.push(v); if (v > s.m) { s.m = v; s.ou = ou; } };
const vivre = (g, H, V, nom) => {
  const place = (a, x, y, h) => Object.assign(a, { x, y, h }), E = createDehors(V, g.evs, { gl: {}, R: [], rig, actor: (key, look, seed, o) => ({ key, look, seed, x: 0, y: 0, h: 0, al: 0, ...o }), place, lookOf: () => ({ pal: [] }), thing() {}, assis: place, vis: () => true, decor: "" });
  let now = 0, vehs = []; const vu = new Set(), passe = new Map(), gardees = new Set(), avant = E.AVANT || 4.3;
  for (let i = 0; i < SEC / D; i++) {
    now += D * .36; for (const ev of g.evs) if (ev.k === "amb" && E.arrive.get(ev) - now < avant && ev.t > now - .1 && !vu.has(ev)) { vu.add(ev); const b = V.quais.find((q) => !vehs.some((v) => v.bay === q && !v.left)); if (b) vehs.push({ model: ["ambulance", "vsav", "smur"][vu.size % 3], bay: b, t0: ev.t, ev, h: 0, wd: 0, open: 0, C: null }); }
    for (const v of vehs) { if (now > v.t0 && !v.C) { v.C = {}; garees++; if (hypot(v.x - v.bay[0], v.y - v.bay[1]) > .5 || abs(wrap(v.h + PI / 2)) > .01) tard++; } if (v.C && now > v.t0 + 6) v.C.gone = true; }
    const t0 = performance.now(); E.step(D, now, vehs, 0); cout += performance.now() - t0; vehs = vehs.filter((v) => !v.dead); images++;
    const l = [...E.tout, ...vehs].filter((c) => c.x != null && c.al > .15); autos += l.length;
    for (const c of l) {
      c.K = CORPS[c.model]; const r = rig[c.model], a = -r[2][1], e = r[1][1] + a, X = c.x - cos(c.h) * a, Y = c.y - sin(c.h) * a, p = passe.get(c), gr = c.K === CORPS.car || c.model === "bus" || c.model === "cycliste" ? c.model : "ambulance", ou = `${nom} t=${(i * D).toFixed(1)} ${c.model} ${c.voie?.nom || ""}${c.etape ?? ""} (${c.x | 0},${c.y | 0})`; const q = { X, Y, h: c.h, wd: c.wd, i, v: null, av: null };
      if (p && p.i === i - 1) {
        const dx = X - p.X, dy = Y - p.Y, h = p.h + wrap(c.h - p.h) / 2, f = dx * cos(h) + dy * sin(h), lat = -dx * sin(h) + dy * cos(h), m = hypot(dx, dy), dh = abs(wrap(c.h - p.h)); q.v = f / D; parcours[gr] = (parcours[gr] || 0) + m;
        serie(gr, "saut", m, ou); if (m > .05) { serie(gr, "crabe", abs(atan2(lat, abs(f))) * 180 / PI, ou); serie(gr, "courbure", dh / max(.02, m), ou); } else serie(gr, "pivot", dh / D * 180 / PI, ou); serie(gr, "roue", abs(c.wd - p.wd - f), ou);
        if (p.v != null) { q.av = (q.v - p.v) / D; serie(gr, "accel", abs(q.av), ou); }
        // Les quatre roues sur la chaussée, tant qu'on est sur la maquette.
        if (i % 6 === 0) { let k = 0; for (const u of [0, e]) for (const s of [-1, 1]) { const w = c.K[3], x = X + cos(c.h) * u - sin(c.h) * w * s, y = Y + sin(c.h) * u + cos(c.h) * w * s, [x0, y0, x1, y1] = V.bornes; if (x > x0 && x < x1 && y > y0 && y < y1 && !ROULE.test(V.type(x, y) || "")) k = 1; } serie(gr, "dehors", k, ou); }
      } passe.set(c, q);
    }
    if (i % 3 === 0) { const B = l.map(boite); for (let a = 0; a < B.length; a++) for (let b = a + 1; b < B.length; b++) { if (abs(B[a].x - B[b].x) + abs(B[a].y - B[b].y) > 130) continue; const k = mord(B[a], B[b]); if (k > .2) { const n = [l[a], l[b]].map((c) => (c.bay ? "ambulance" : c.model)).sort().join(" / "); chocs[n] = (chocs[n] || 0) + 1; if (k > morsure.m) Object.assign(morsure, { m: k, ou: `${nom} t=${(i * D).toFixed(1)} ${n} ${l[a].voie?.nom || "amb"}${l[a].etape ?? ""} ${l[b].voie?.nom || "amb"}${l[b].etape ?? ""} (${l[a].x | 0},${l[a].y | 0})` }); if (process.env.QUI) { const id = [l[a].id ?? "a" + V.quais.indexOf(l[a].bay), l[b].id ?? "a" + V.quais.indexOf(l[b].bay)].join(); if (!gardees.has(id)) { gardees.add(id); dits.push(["  choc", nom, `t=${(i * D).toFixed(1)}`, n, l[a].voie?.nom || "", l[a].etape ?? "", "/", l[b].voie?.nom || "", l[b].etape ?? "", k.toFixed(1), l[a].x | 0, l[a].y | 0, "|", l[b].x | 0, l[b].y | 0]); } } } } }
  }
};
/** Une ville, seule : ses séries et ses comptes. */
const ville = ({ ta, s }) => {
  T = {}; chocs = {}; morsure = { m: 0 }; parcours = {}; dits = []; images = autos = cout = tard = garees = 0;
  const H = build(s, layout(s, ta === "moyen" ? ta : lieuDe(s, ta))); vivre(tirer(s, s % 2 ? "normal" : "dur", s % 3 ? null : "car", ta === "moyen" ? null : ta), H, villeDe(H), `${ta} ${s}`);
  for (const o of Object.values(T)) for (const s of Object.values(o)) s.l = Float64Array.from(s.l); return { T, chocs, morsure, parcours, dits, images, autos, cout, tard, garees };
};
const { seul, repartir } = ouvriers(import.meta.url, ville);
if (!seul) {
const A = { T: {}, chocs: {}, morsure: { m: 0 }, parcours: {}, images: 0, autos: 0, cout: 0, tard: 0, garees: 0 }, DE = +(process.env.DE || 1), plus = (o, r) => { for (const k in r) o[k] = (o[k] || 0) + r[k]; };
for await (const r of repartir(["moyen", ...CLES].flatMap((ta) => Array.from({ length: N }, (_, i) => ({ ta, s: DE + i }))))) {
  for (const l of r.dits) console.log(...l); plus(A.chocs, r.chocs); plus(A.parcours, r.parcours); if (r.morsure.m > A.morsure.m) A.morsure = r.morsure; for (const k of ["images", "autos", "cout", "tard", "garees"]) A[k] += r[k];
  for (const [g, o] of Object.entries(r.T)) for (const [k, z] of Object.entries(o)) { const s = ((A.T[g] ??= {})[k] ??= { l: [], ou: null, m: -1 }); s.l.push(z.l); if (z.m > s.m) { s.m = z.m; s.ou = z.ou; } }
}
({ T, chocs, morsure, parcours, images, autos, cout, tard, garees } = A);
for (const o of Object.values(T)) for (const s of Object.values(o)) { const l = new Float64Array(s.l.reduce((n, z) => n + z.length, 0)); let i = 0; for (const z of s.l) { l.set(z, i); i += z.length; } s.l = l; }
const q = (l, u) => { l.sort(); return l[Math.floor(u * (l.length - 1))]; }, LIB = { crabe: ["glissade de l'essieu arrière, degrés", 2], courbure: ["virage le plus serré, 1/rayon", 4], pivot: ["rotation à l'arrêt, degrés/s", 1], accel: ["accélération, unités/s²", 0], saut: ["avance en une image, unités", 2], roue: ["écart roue / distance", 3], dehors: ["une roue hors de la chaussée", 4] };
console.log(`${images} images, ${(autos / images).toFixed(1)} véhicules à la fois, ${(cout / images).toFixed(3)} ms par pas ; parcourus : ${Object.entries(parcours).map(([k, v]) => `${k} ${(v / 1e4).toFixed(1)} km`).join(", ")}`);
for (const [g, o] of Object.entries(T)) { console.log(g); for (const [k, s] of Object.entries(o)) { const [n, d] = LIB[k]; if (k === "dehors") console.log(`  ${n.padEnd(40)} ${(100 * s.l.reduce((a, b) => a + b, 0) / s.l.length).toFixed(2)} % du temps   ${s.m ? s.ou : ""}`); else console.log(`  ${n.padEnd(40)} médiane ${q(s.l, .5).toFixed(d)}  99 % ${q(s.l, .99).toFixed(d)}  99,9 % ${q(s.l, .999).toFixed(d)}  pire ${s.m.toFixed(d)}${k === "courbure" ? ` (rayon ${(1 / s.m).toFixed(0)})` : ""}   ${s.ou}`); } }
console.log(`carrosseries mêlées : ${Object.values(chocs).reduce((a, b) => a + b, 0)} instants sur ${images / 3 | 0} ${JSON.stringify(chocs)} ; la pire ${morsure.m.toFixed(1)} ${morsure.ou || ""}`); console.log(`ambulances en place à l'heure du moteur : ${garees - tard} sur ${garees}`);
}
