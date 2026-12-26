// Regarde vivre le service comme le joueur le voit (jeu/vue.js), sans navigateur ni carte graphique, plus vite que l'horloge, et compte ce qui
// se touche : brancard contre brancard, quelqu'un dans un brancard, deux personnes l'une dans l'autre ; puis les arrêts brusques, les bonds, les attentes.
//   node art/contacts.mjs [gardes = 1-8, ou 113,31,15] [niveau = express] [secondes vues par garde = toute la garde] [vitesse = 1]
//   QUI=1 pour chaque contact ; SORTIE=fichier.json pour tout garder ; OUVRIERS=1 pour un seul fil, 4 sinon
import { readFileSync, writeFileSync } from "node:fs";
import { createVue } from "../site/assets/jeu/vue.js";
import { tirer } from "../site/assets/jeu/garde.js";
import { build, layout } from "../site/assets/jeu/hopital.js";
import { createSim } from "../site/assets/jeu/moteur.js";
import { pouls } from "../site/assets/jeu/pouls.js";
import { raconter } from "../site/assets/jeu/pourquoi.js";
import { ouvriers } from "./ouvriers.mjs";
const [, , plage = "1-8", niveau = "express", SEC = "0", VIT = "1"] = process.argv, vit = +VIT, D = 1 / 60, FIN = (+SEC || 1e9) / D, { abs, cos, sin, max, min, hypot } = Math, lit = (f) => JSON.parse(readFileSync(new URL("../site/assets/art/" + f, import.meta.url)));

/* ---------- La garde, sans le dessin ---------- */
globalThis.innerWidth = 1366; globalThis.innerHeight = 768; let lib = null;
/** Le même hasard à chaque garde : deux essais donnent les mêmes images. */
const hasard = () => { let s = 12345; Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** Ce que vue.js attend de gl.js : les os, une table de lignes où écrire, et rien au bout. */
const muet = () => { const rien = () => {}, rows = new Float32Array(240 * 1024); let n = 0; return { lib, rows, pr: 2, riche: true, snow: 0, pluie: 0, sec: 0, temps: 0, hall: 0, size: [1366, 768], layout: [], ville: null, begin() { n = 0; }, row: () => (n < 1024 ? n++ * 240 : -1), draw: rien, screen: rien, pool: rien, halo: rien, couvrir: rien, render: rien }; };
const ouvrir = (seed, niv) => {
  if (!lib) { lib = lit("models.json"); Object.assign(lib.rigs, lit("ville.json").vivants.rigs); } hasard();
  const garde = tirer(seed, niv), H = build(garde.seed, layout(garde.seed, garde.lieu || garde.taille)), vue = createVue(muet()), S = raconter(createSim(garde, H, { on: (k, o) => { vue.on(k, o); if (k === "transfert") vue.on("amb", { p: { pt: true, id: o.p.id, info: o.i }, C: o.C }); } })); S.policy = pouls(); vue.load(S, { fresh: false });
  // Le pas de partie.js : le moteur avance, puis la scène, par tranches de 50 ms au plus.
  return { S, H, garde, vue, image(dt, v = 1) { const d = dt * v; S.advance(min(garde.duree, S.now + d * .36)); for (const s of S.staff) { const a = vue.actorOf(s); if (a) a.hide = !!s.dehors; } let q = d, premier = true; do { vue.frame(min(.05, q), { vis: () => false, reel: premier && d ? dt : 0, night: seed % 2 ? .5 : 0, rate: .36, suite: q - .05 > .001 && q - .05 < 1 }); q -= .05; premier = false; } while (q > .001 && q < 1); } };
};

/* ---------- Ce qui se touche ---------- */
/** De combien deux rectangles tournés [x, y, cap, demi-longueur, demi-largeur, décalage] se mordent ; 0 : ils ne se touchent pas. */
const mord = (p, q) => { const c = cos(p[2]), s = sin(p[2]), C = cos(q[2]), Q = sin(q[2]), dx = q[0] + q[5] * C - p[0] - p[5] * c, dy = q[1] + q[5] * Q - p[1] - p[5] * s, k = abs(c * C + s * Q), z = abs(c * Q - s * C); return max(0, min(p[3] + q[3] * k + q[4] * z - abs(dx * c + dy * s), p[4] + q[3] * z + q[4] * k - abs(dx * s - dy * c), q[3] + p[3] * k + p[4] * z - abs(dx * C + dy * Q), q[4] + p[3] * z + p[4] * k - abs(dx * Q - dy * C))); };
/** Le cadre d'un brancard, et ses barrières, plus larges au milieu. */
const contour = (C) => (C.wheel ? [[C.x, C.y, C.h, 3.6, 3, 0]] : [[C.x, C.y, C.h, 9.55, 3.03, 0], [C.x, C.y, C.h, 3.55, 3.5, 1.5]]), contact = (C, D) => { let m = 0; for (const p of contour(C)) for (const q of contour(D)) m = max(m, mord(p, q)); return m; };
const nom = (C) => (C.wheel ? "fauteuil" : C.av || C.rentre ? "secours au quai" : C.pro ? "secours" : C.c?.id > 1e8 || String(C.c?.id).startsWith("couloir") ? "rangé" : "brancard") + (C.v0 > 1 || C.v > 1 ? " qui roule" : ""), qui = (a) => (a.p ? "patient" : a.s ? a.s.role : a.role || String(a.key).replace(/[0-9.]+/g, "#")) + "/" + a.pose;
const regarder = (seed) => {
  const J = ouvrir(seed, niveau), { S, H, vue } = J, E = new Map(), fin = [], T = new Map(), st = { brusques: [], bonds: [], coinces: [], roule: 0, attente: 0, pireAttente: 0, retard: 0, pireRetard: 0 }, lieu = (x, y) => H.modAt(x, y)?.id || (x < 0 ? "dehors" : "couloir"); let n = 0;
  const note = (sorte, k, a, b, prof, x, y) => { k = sorte + k; let e = E.get(k); if (!e) E.set(k, (e = { sorte, t: vue.t, prof: 0, n: 0 })); e.vu = n; e.n++; if (prof > e.prof) Object.assign(e, { prof, a, b, x, y, lieu: lieu(x, y) }); };
  while (S.now < J.garde.duree - .01 && n < FIN) {
    J.image(D, vit); if (++n < 90) continue;      // la scène se pose
    const Cs = [...vue.carts.values()].filter((C) => C.x != null && C.al > .5), ranges = vue.foule.ranges.filter((C) => C.x != null), gens = vue.all.filter((a) => a.tx != null && a.al > .5 && !a.hide && !(a.lying || a.on || a.porte || a.pas));
    for (let i = 0; i < Cs.length; i++) for (const B of [...Cs.slice(i + 1), ...ranges]) { const C = Cs[i]; if (abs(C.x - B.x) + abs(C.y - B.y) > 30 || !C.tenu !== !B.tenu) continue; const p = contact(C, B); if (p > .05) note("brancards", C.c.id + "/" + B.c.id, nom(C), nom(B), p, C.x, C.y); }
    for (const a of gens) { const r = .62 * a.R_ || 1.7; for (const C of [...Cs, ...ranges]) { const rx = a.x - C.x, ry = a.y - C.y; if (abs(rx) > 14 || abs(ry) > 14 || C.tenu || C.av || C.rentre || (a.p && a.p.cart === C.c)) continue; const f = abs(rx * cos(C.h) + ry * sin(C.h)), g = abs(rx * sin(C.h) - ry * cos(C.h)), sien = C.pusher === a || C.crew?.includes(a), p = C.wheel ? (sien ? 0 : min(3.6 + r - f, 3 + r - g)) : min(9.55 + r - f, 3.03 + r - g); if (p > .5 * r) note("brancard et personne", a.key + "/" + C.c.id, qui(a), nom(C) + (sien ? " (le sien)" : ""), p / r, a.x, a.y); } }
    if (n % 2 === 0) { gens.sort((a, b) => a.x - b.x); for (let i = 0; i < gens.length; i++) for (let j = i + 1; j < gens.length && gens[j].x - gens[i].x < 5; j++) { const a = gens[i], b = gens[j], d = hypot(a.x - b.x, a.y - b.y), e = (a.R_ || 2.7) + (b.R_ || 2.7); if (d < .62 * e && abs((a.haut || 0) - (b.haut || 0)) < 2) note("personnes", [a.key, b.key].sort().join("/"), qui(a), qui(b), 1 - d / e, a.x, a.y); } }
    for (const C of Cs) {
      if (C.av || C.rentre || C.tenu) continue; let q = T.get(C); if (!q) T.set(C, (q = { v: [], x: C.x, y: C.y, arret: 0, brusque: -99 })); const d = hypot(C.x - q.x, C.y - q.y), v = d / D / vit, ou = [+vue.t.toFixed(1), nom(C), lieu(C.x, C.y), Math.round(C.x), Math.round(C.y)]; if (d > 84 * D * vit + .5) st.bonds.push(ou);
      q.x = C.x; q.y = C.y; q.v.push(v); if (q.v.length > 7) q.v.shift(); if (q.v.length > 6 && q.v[0] > 10 && v < q.v[0] - 12 && v < 5 && n - q.brusque > 30) { q.brusque = n; st.brusques.push(ou); }
      const lag = C.lag || 0; if (!C.c.mv && !(lag > .5)) continue; st.roule++; st.retard += lag; st.pireRetard = max(st.pireRetard, lag); if (v < .5 && lag > .5) { st.attente++; if (++q.arret === 360) st.coinces.push(ou); st.pireAttente = max(st.pireAttente, q.arret); } else q.arret = 0;
    }
    for (const [k, e] of E) if (n - e.vu > 6) { E.delete(k); fin.push(e); }
  }
  return { garde: seed + "-" + niveau, salles: H.mods.length, images: n, ordres: S.cmds.length, score: S.score(), st, contacts: [...fin, ...E.values()].map(({ vu, n, ...e }) => ({ ...e, s: n * D * (e.sorte === "personnes" ? 2 : 1) })) };
};

const { seul, repartir } = ouvriers(import.meta.url, regarder);
if (!seul) {
  const gardes = plage.split(",").flatMap((p) => { const [a, b = a] = p.split("-").map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); }), R = [], t0 = performance.now(), tab = {}, bilan = (l) => { const f = (k) => l.filter((e) => e.sorte === k), dit = (l) => `${l.length} (${l.reduce((a, e) => a + e.s, 0).toFixed(1)} s, au pire ${max(0, ...l.map((e) => e.prof)).toFixed(2)})`; return Object.fromEntries(["brancards", "brancard et personne", "personnes"].map((k) => [k, dit(f(k))])); };
  const ligne = (l, som = (f) => l.reduce((a, r) => a + f(r.st), 0)) => ({ ...bilan(l.flatMap((r) => r.contacts)), "arrêts brusques": som((s) => s.brusques.length), bonds: som((s) => s.bonds.length), coincés: som((s) => s.coinces.length), "roule s": Math.round(som((s) => s.roule) * D), "attend s": +(som((s) => s.attente) * D).toFixed(1), "au pire s": +(max(...l.map((r) => r.st.pireAttente)) * D).toFixed(1) });
  for await (const r of repartir(gardes)) { R.push(r); tab[r.garde] = { salles: r.salles, images: r.images, ...ligne([r]) }; } if (R.length > 1) tab.toutes = { images: R.reduce((a, r) => a + r.images, 0), ...ligne(R) };
  console.table(tab); const l = R.flatMap((r) => r.contacts.map((e) => ({ g: r.garde, ...e }))), pires = process.env.QUI ? l : ["brancards", "brancard et personne", "personnes"].flatMap((k) => l.filter((e) => e.sorte === k).sort((a, b) => b.prof * b.s - a.prof * a.s).slice(0, 5));
  for (const e of pires) console.log(`${e.g} t=${e.t.toFixed(1)} ${e.sorte} : ${e.a} | ${e.b}  ${e.prof.toFixed(2)} pendant ${e.s.toFixed(2)} s, ${e.lieu} (${Math.round(e.x)},${Math.round(e.y)})`); for (const r of R) for (const [k, t] of [["bond", r.st.bonds], ["coincé", r.st.coinces]]) for (const [s, c, u, x, y] of t) console.log(`${r.garde} t=${s} ${k} : ${c}, ${u} (${x},${y})`);
  console.log(`${R.length} gardes en ${((performance.now() - t0) / 1000).toFixed(0)} s`); if (process.env.SORTIE) writeFileSync(process.env.SORTIE, JSON.stringify(R));
}
