// Vérifie le tirage des plans et la géométrie des murs : toutes les salles y sont, rien ne se chevauche, tout se rejoint, aucun mur
// n'en traverse un autre, aucune face ne se confond avec une autre, aucun trou.   node art/plans.mjs [plans par profil = 60]
import { readFileSync } from "node:fs";
import { build, layout } from "../site/assets/jeu/hopital.js";
import { CLES, lieuDe } from "../site/assets/jeu/profils.js";
import { MODULES } from "../site/assets/jeu/modules.js";
import { grille, maille } from "../site/assets/jeu/murs.js";
import { ouvriers } from "./ouvriers.mjs";
const N = +(process.argv[2] || 60), FL = 1.21, D = 46;
// Ce que tout hôpital a, quel que soit son profil ; le reste doit être exactement ce que le profil annonce.
const KINDS = ["tri", "box", "sauv", "dock", "radio", "lit"], IDS = ["sas", "hall", "tri", "logis", "poste", "pharma", "labo"];

/** Les faces des murs, telles qu'elles partent à la carte : une seule est permise à chaque endroit d'un même plan. */
const faces = (H) => {
  const plans = new Map(); let tri = 0; for (const q of H.decor) if (q.m.lot) for (const p of q.m.parts) {
    const [i0, nf, nt] = p.l[0], { buf, idx } = q.m.lot, P = new Int16Array(buf), Z = new Int8Array(buf); tri += (nf + nt) / 3;
    for (let t = i0; t < i0 + nf; t += 3) { const v = [0, 1, 2].map((k) => { const o = idx[t + k] * 10; return [P[o] / 50 + q.x, P[o + 1] / 50 + q.y, P[o + 2] / 400]; }), o = idx[t] * 20, n = [8, 9, 10].map((k) => Z[o + k]), a = n.findIndex((u) => Math.abs(u) > 126); if (a < 0) continue; const b = [0, 1, 2].filter((k) => k !== a), k = a + ":" + v[0][a].toFixed(2); let l = plans.get(k); if (!l) plans.set(k, (l = [])); const T = v.map((p) => [p[b[0]], p[b[1]]]); T.col = [16, 17, 18].map((q) => new Uint8Array(buf)[o + q]).join(); l.push(T); }
  }
  const separe = (p, q) => { for (const r of [p, q]) for (let i = 0; i < 3; i++) { const [x0, y0] = r[i], [x1, y1] = r[(i + 1) % 3], nx = y0 - y1, ny = x1 - x0, l = Math.hypot(nx, ny); if (l < 1e-6) return true; const f = (t) => t.map(([x, y]) => (x * nx + y * ny) / l), a = f(p), b = f(q); if (Math.max(...a) <= Math.min(...b) + .07 || Math.max(...b) <= Math.min(...a) + .07) return true; } return false; };
  let double = 0; for (const l of plans.values()) { const B = l.map((t) => [Math.min(...t.map((p) => p[0])), Math.max(...t.map((p) => p[0])), t]).sort((a, b) => a[0] - b[0]); for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length && B[j][0] < B[i][1] - .025; j++) if (B[i][2].col !== B[j][2].col && !separe(B[i][2], B[j][2])) double++; }      // de la même couleur, on ne voit rien
  // L'habit de dehors (le soubassement) ne se voit que dehors, et tout le tour y est.
  let habit = 0; for (const q of H.decor) if (q.m.lot) for (const p of q.m.parts) { const [i0, nf] = p.l[0], { buf, idx } = q.m.lot, P = new Int16Array(buf), U = new Uint8Array(buf), Z = new Int8Array(buf); for (let t = i0; t < i0 + nf; t += 3) { const o = idx[t]; if (U[o * 20 + 12] !== 0xE9 && U[o * 20 + 12] !== 0x9C || Z[o * 20 + 10] > 100) continue; const c = [0, 1].map((k) => (P[idx[t] * 10 + k] + P[idx[t + 1] * 10 + k] + P[idx[t + 2] * 10 + k]) / 150 + (k ? q.y : q.x) + Z[o * 20 + 8 + k] / 127 * .6), d = H.rects.some((r) => c[0] > r[0] - .1 && c[0] < r[2] + .1 && c[1] > r[1] - .1 && c[1] < r[3] + .1); if (d !== (U[o * 20 + 12] === 0x9C)) habit++; } }
  return { double, tri, habit };
};
/** L'eau versée dehors n'entre que par les portes : on les ferme, elle ne doit toucher aucun sol ; puis chaque salle fermée, de même. */
const trous = (H) => {
  const G = grille(H), X = G.nx + 1, Y = G.ny + 1, milieu = (l, n) => Array.from({ length: n - 1 }, (_, i) => (l[i] + l[i + 1]) / 2), mx = milieu(G.xs, G.nx), my = milieu(G.ys, G.ny), plein = new Uint8Array(X * Y); for (let j = 0; j < G.ny - 1; j++) for (let i = 0; i < G.nx - 1; i++) if (G.at(i, j)) plein[(j + 1) * X + i + 1] = 1;
  for (const { ax, f, trous: l } of G.L) { const [us, vs] = ax === "x" ? [mx, my] : [my, mx], pres = vs.flatMap((v, k) => (Math.abs(v - f) < .9 ? [k] : [])); for (const [c, w] of l) for (let k = 0; k < us.length; k++) if (Math.abs(us[k] - c) < w / 2) for (const q of pres) plein[ax === "x" ? (q + 1) * X + k + 1 : (k + 1) * X + q + 1] = 1; }
  const zone = new Int32Array(X * Y).fill(-1), verse = (k0, z) => { const p = [k0]; zone[k0] = z; while (p.length) { const k = p.pop(), i = k % X, j = (k - i) / X; for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { const q = b * X + a; if (a >= 0 && b >= 0 && a < X && b < Y && !plein[q] && zone[q] < 0) { zone[q] = z; p.push(q); } } } };
  verse(0, 0); let n = 0; for (let k = 0, z = 1; k < X * Y; k++) if (!plein[k] && zone[k] < 0) verse(k, z++);
  const chez = (x, y) => { const i = G.xs.findIndex((v) => v > x), j = G.ys.findIndex((v) => v > y); return zone[Math.max(0, j) * X + Math.max(0, i)]; }, vues = new Map();
  for (const m of H.mods) { const z = chez(...m.glo(m.w / 2, 23)); if (z === 0) n++; if (m.m.open) continue; if (vues.has(z)) n++; vues.set(z, m); } if (chez(H.galeries[0]?.cx ?? 20, 59) === 0) n++;
  return n;
};

/** Ce que chaque objet occupe (art/empreintes.json, écrit par build.py) : ni dans un mur, ni dans une porte, ni sur un chemin. */
const E = JSON.parse(readFileSync(new URL("./empreintes.json", import.meta.url))), POSES = ["tapis", "scale", "bayslot", "kids", "bars"], MURAL = ["poster", "viewbox", "horloge", "rideaux", "tele"], gene = [];
for (const [id, M] of Object.entries(MODULES)) {
  const L = E[id]; if (!L) { gene.push(id + " : absente du kit"); continue; }
  for (const [t, x0, y0, x1, y1] of L) {
    if (POSES.includes(t)) continue; if (!MURAL.includes(t) && (x0 < .75 || x1 > M.w - .75 || y0 < .55 || (y1 > D - .8 && !M.open))) gene.push(`${id} : ${t} dans un mur (${x0}, ${y0}, ${x1}, ${y1})`);
    for (const d of M.doors) if (y1 > D - 4 && x1 > d.x - d.w / 2 && x0 < d.x + d.w / 2) gene.push(`${id} : ${t} devant une porte`);
  }
  if (!M.deco) continue; const vus = new Set(); for (const s of Object.values(M.spots).flat()) if (s?.in) for (let i = 1; i < s.in.length; i++) { const [a, b] = [s.in[i - 1], s.in[i]]; for (let k = 0; k <= 20; k++) { const x = a[0] + (b[0] - a[0]) * k / 20, y = a[1] + (b[1] - a[1]) * k / 20; for (const [t, x0, y0, x1, y1] of L) if (!POSES.includes(t) && x > x0 - 1.2 && x < x1 + 1.2 && y > y0 - 1.2 && y < y1 + 1.2) vus.add(t); } } for (const t of vus) gene.push(`${id} : ${t} sur un chemin`);
}
/** Un plan, seul : ce qu'il mesure et ce qui cloche. */
const plan = ({ cle, s }) => {
    let vantaux = 0; const lieu = cle === "moyen" ? cle : lieuDe(s, cle); let t = performance.now(); const P = layout(s, lieu), H = build(s, P), ms = performance.now() - t; t = performance.now(); H.decor; const msM = performance.now() - t;
    const pourquoi = new Set(); for (const id of IDS) if (!H.byId[id]) pourquoi.add("sans " + id); for (const k of KINDS) if (!H.of(k).length) pourquoi.add("sans place " + k); if (lieu.n) for (const k of ["dechoc", "tri", "radio", "scan", "irm", "rea", "cardio", "chir", "med", "geria", "pedia", "mater", "psy", "dialyse", "onco", "consult", "kine", "poste"]) if (H.mods.filter((m) => m.sorte === k).length !== lieu.n[k]) pourquoi.add(`${k} : ${H.mods.filter((m) => m.sorte === k).length} au lieu de ${lieu.n[k]}`); const sols = H.decor.filter((q) => /^(gal[MOFDP]|gal._|pon.)$/.test(q.m)).map((q) => { const [w, h] = { galM: [26, 46], galO: [26, 26], galF: [26, 36], galD: [26, 12], galP: [26, 2], ponF: [40, 26], ponD: [12, 26], galP_: [2, 26] }[q.m]; return [q.x, q.y, q.x + w, q.y + h]; }), sur = (a, b) => a[0] < b[2] - .1 && b[0] < a[2] - .1 && a[1] < b[3] - .1 && b[1] < a[3] - .1; if (sols.some((a, i) => sols.some((b, j) => j > i && sur(a, b)) || H.mods.some((m) => sur(a, [m.x, m.y, m.x + m.X, m.y + m.Y])))) pourquoi.add("deux sols l'un sur l'autre"); if (H.mods.length > 66) pourquoi.add(H.mods.length + " salles"); if (new Set(H.places.map((p) => p.id)).size !== H.places.length) pourquoi.add("deux places du même nom");
    for (const a of H.mods) for (const b of H.mods) if (a !== b && a.x < b.x + b.X && b.x < a.x + a.X && a.y < b.y + b.Y && b.y < a.y + a.Y) pourquoi.add("salles qui se chevauchent");
    for (const a of H.mods) for (const r of H.plan.rangs) if (a.v && a.x < r.f && r.x < a.x + a.X && a.y < r.y + 72 && r.y + (a.x >= r.x + r.w ? 46 : 0) < a.y + a.Y) pourquoi.add("une aile mord une rangée");
    // Un couloir dessert des salles d'un bout à l'autre ; aucune n'est seule au bout du sien ; une cour est fermée sur ses quatre côtés.
    for (const l of H.plan.rangs) { if (l.mods.length < 2 || l.w < 100) pourquoi.add("une salle seule au bout de son couloir"); if (l.f - l.x - l.w > 46) pourquoi.add("un couloir qui ne dessert rien"); const s = H.plan.rangs.find((q) => q.k === l.k && q.q === l.q + 1); if (s && s.y > l.y + 72 && !H.galeries.some((g) => (g.x === l.x + l.w || g.x === l.x + l.w + 46) && g.y0 <= l.y + 72 && g.y1 >= s.y)) pourquoi.add("une cour ouverte"); }
    for (const p of H.places) if (!(H.length(H.west.amb, p.pat || p.cart) < 3000)) pourquoi.add("place injoignable"); for (const m of H.mods) if (!(H.length(H.west.exit, { n: m.node, h: 0, in: [H.nodes[m.node]] }) < 3000)) pourquoi.add("salle injoignable");
    for (const b of Object.values(layout(s, lieu).mods)) if (!P.mods.some((a) => a.id === b.id && a.x === b.x && a.y === b.y)) pourquoi.add("tirage instable");
    const F = faces(H), T = trous(H), z = H.decor.find((q) => q.m.lot).m.lot.noeuds; if (F.habit) pourquoi.add(F.habit + " pans de façade à l'intérieur, ou l'inverse"); if (F.double) pourquoi.add(F.double + " faces confondues"); if (T) pourquoi.add(T + " trous"); if (z) pourquoi.add(z + " angles qui se touchent");
    for (const d of H.doors) if (!(d.a <= (d.ax === "x" ? d.x : d.y) - d.w / 2 + .02 && d.b >= (d.ax === "x" ? d.x : d.y) + d.w / 2 - .02)) vantaux++;
    return { ms, msM, vantaux, forme: P.blocs.map((b) => [b.w, b.rows, b.y]).join("|"), W: H.X1, h: H.Y1 - H.Y0, salles: H.mods.length, loge: H.mods.filter((m) => /^(urg|dechoc)/.test(m.sorte)).every((m) => m.k === 0), ailes: H.galeries.filter((g) => g.aile).length, dbl: F.double, tri: F.tri, trou: T, noeuds: z, pourquoi: [...pourquoi].join(", ") };
};
const { seul, repartir } = ouvriers(import.meta.url, plan);
if (!seul) {
console.log(gene.length ? gene.join("\n") : "objets : aucun dans un mur, devant une porte ou sur un chemin de service");
const tableau = {}, cles = ["moyen", ...CLES], suite = repartir(cles.flatMap((cle) => Array.from({ length: N }, (_, i) => ({ cle, s: i + 1 }))));
for (const cle of cles) {
  const formes = new Set(); let ms = 0, pire = 0, msM = 0, bad = 0, W = 0, h = 0, salles = 0, dbl = 0, trou = 0, noeuds = 0, vantaux = 0, tri = 0, ailes = 0, loge = 0;
  for (let s = 1; s <= N; s++) {
    const r = (await suite.next()).value; ms += r.ms; pire = Math.max(pire, r.ms); msM += r.msM; formes.add(r.forme); W += r.W; h += r.h; salles += r.salles; dbl += r.dbl; tri += r.tri; trou += r.trou; noeuds += r.noeuds; vantaux += r.vantaux; ailes += r.ailes; loge += r.loge;
    if (r.pourquoi) { bad++; console.log(cle, "plan", s, ":", r.pourquoi); }
  }
  tableau[cle] = { plans: N, formes: formes.size, "à revoir": bad, "faces confondues": dbl, trous: trou, angles: noeuds, vantaux, salles: +(salles / N).toFixed(1), ailes: +(ailes / N).toFixed(1), "urgences d'un bloc %": Math.round(100 * loge / N), largeur: Math.round(W / N), hauteur: Math.round(h / N), "triangles des murs": Math.round(tri / N), "ms plan": +(ms / N).toFixed(1), pire: Math.round(pire), "ms murs": +(msM / N).toFixed(1) };
}
await suite.return(); console.table(tableau);
}
