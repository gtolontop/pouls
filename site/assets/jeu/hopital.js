// L'hôpital d'une garde : des ailes posées au hasard d'une graine, chacune faite de rangées de salles (modules.js), décalées les
// unes des autres et reliées par des galeries. Un couloir n'est donc jamais une ligne droite d'un bout à l'autre : il tourne.
// L'entrée et les ambulances sont toujours à l'ouest, côté rue.
import { MODULES, DECO, D, PITCH, AXIS, CORR } from "./modules.js";
import { courses, maille } from "./murs.js";

export const FL = 1.21, GAL = CORR, STEP = PITCH / 2;
const N = -Math.PI / 2, S = Math.PI / 2, E = 0, O = Math.PI;
let bati = [], dehors = () => 0, dessus = null;
/** Dit où est le bâtiment, et la hauteur du sol au-dehors (ville.js). */
export const poserBati = (H, sol) => { bati = H.rects; if (sol) dehors = sol; };
/** Un étage au-dessus du sol : la plateforme de l'hélicoptère et son monte-malade (helico.js). null : rien là. */
export const poserDessus = (f) => { dessus = f; };
export const floorZ = (x, y) => {
  const z = dessus && dessus(x, y); if (z != null) return z;
  for (const [a, b, c, d] of bati) if (x > a - 1.4 && x < c + 1.4 && y > b - 1.4 && y < d + 1.4) return FL; return dehors(x, y);
};
export const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

/* ---------- Le tirage du plan ----------
   Des ailes de trois à cinq rangées ; chaque aile monte ou descend d'une demi-rangée par rapport à sa voisine. Les urgences restent
   près de l'entrée ; tout le reste se mélange. Chaque rangée est remplie exactement : des services qui ne servent qu'au décor
   (DECO) complètent. Le premier tirage ne sert qu'à la toute première garde ; les autres hôpitaux viennent de profils.js, et de planLieu. */
const NEAR = ["urgA", "urgB", "dechoc", "logis"], REST = ["bloc", "rea", "cardio", "chir", "med", "mater", "pedia", "radio", "scan", "irm", "labo", "reveil", "geria", "psy", "dialyse", "onco", "consult", "kine", "poste", "pharma", "pause"];
const W = (id) => MODULES[id].w, sum = (l) => l.reduce((a, id) => a + W(id), 0), POOL = [...DECO, "patio", "familles", "reserve"];
// rows : les rangées d'une aile ; plus : la longueur de salles de décor que l'on ajoute ; forme : jusqu'où le plan s'étire (1 : un carré).
// Les largeurs se déduisent de celles des salles : on peut agrandir une salle sans rien régler ici.
export const TAILLES = {
  moyen: { ailes: [2, 3, 3, 3, 4], rows: (r) => 3 + (r() < .5), max: 640, forme: 1.16, near: NEAR, rest: REST, plus: [0, 140] },
};
// Des salles de décor, sans répétition, qui font exactement cette largeur : autant que possible, puis au hasard.
const combler = (n, l) => { if (!n) return []; for (let i = 0; i < l.length; i++) if (W(l[i]) <= n) { const q = combler(n - W(l[i]), l.slice(i + 1)); if (q) return [l[i], ...q]; } return null; };
/** Ce qui se regroupe : les services d'un même pôle se suivent dans un couloir. L'imagerie et le laboratoire restent près des urgences. */
export const POLE = { radio: "image", scan: "image", irm: "image", labo: "image", platre: "image", echo: "image", uhcd: "urg", samu: "urg", admissions: "urg", bloc: "bloc", blocS: "bloc", reveil: "bloc", rea: "bloc", steri: "bloc", endo: "bloc", brules: "bloc", chir: "chir", med: "med", cardio: "cardio", geria: "geria", palliatif: "geria", kine: "geria", mater: "enfant", pedia: "enfant", vaccin: "enfant", psy: "psy", dialyse: "jour", onco: "jour", consult: "jour" };
const alterne = (n, a, b) => Array.from({ length: n }, (_, i) => (i % 2 ? b : a));
/** Les silhouettes. Chacune rend, pour n ailes, combien de rangées a chaque aile (rows) et de combien de demi-rangées elle descend (y) ; s : 1 ou -1, vers le bas ou le haut. */
export const FORMES = {
  compact: { ailes: [2], f: (n, s) => ({ rows: [4, 4], y: [0, s] }) },                                                      // deux corps serrés
  barre: { ailes: [3, 4], f: (n, s) => ({ rows: Array(n).fill(3), y: alterne(n, 0, s) }), long: 1.35 },                      // tout en longueur, bas
  equerre: { ailes: [2], f: (n, s) => ({ rows: [3, 6], y: [0, s > 0 ? 0 : -6] }) },                                         // un L
  escalier: { ailes: [3, 4], f: (n, s) => ({ rows: Array(n).fill(3), y: Array.from({ length: n }, (_, i) => 2 * i * s) }) }, // chaque aile une rangée plus loin
  chevron: { ailes: [3], f: (n, s) => ({ rows: [3, 4, 3], y: [0, 3 * s, 0] }) },                                            // un V
  croix: { ailes: [3], f: () => ({ rows: [3, 7, 3], y: [0, -4, 0] }) },                                                     // un grand corps que traverse une aile basse
  tours: { ailes: [3], f: (n, s) => ({ rows: [4, 3, 7], y: [0, 1, s > 0 ? 0 : -6] }) },                                     // un socle, une tour au bout
  peigne: { ailes: [4], f: (n, s) => ({ rows: [4, 6, 3, 6], y: s > 0 ? [0, 0, 0, 0] : [0, -4, 0, -4] }) },                   // des dents d'un seul côté
  cour: { ailes: [3], f: (n, s) => ({ rows: [6, 3, 6], y: [0, s > 0 ? 0 : 6, 0] }) },                                       // un U
  pavillons: { ailes: [5, 4], f: (n, s) => ({ rows: Array(n).fill(3), y: alterne(n, 0, 3 * s) }), long: 1.35 },              // de petits corps, en quinconce large
  chapelet: { ailes: [4], f: (n, s) => ({ rows: [5, 4, 3, 2], y: [0, 2 * s + 1, 1, 2 * s + 3] }), long: 1.2 },               // de plus en plus petits
  quinconce: { ailes: [3], f: (n, s) => ({ rows: [4, 4, 4], y: [0, s, 0] }) },                                              // d'une demi-rangée
};
const melange = (r, a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
/** Le plan d'un hôpital décrit par profils.js (lieuDe) : ses salles, dans l'une de ses silhouettes. */
const planLieu = (seed, L) => {
  const r = rng(seed * 7919 + 1713), of = (a) => a[Math.floor(r() * a.length)], BASE = sum([...L.near, ...L.rest, "hall", "tri", "sas"]), forme = of(L.formes), Fo = FORMES[forme], s = of([1, -1]), T0 = W("hall") + W("tri");
  for (let k = 0; ; k++) {
    const mou = Math.floor(k / 60), n = of(Fo.ailes) - (mou > 2 && Fo.ailes.length > 1 ? 1 : 0), G = Fo.f(Math.max(2, n), s), but = BASE + L.plus[0] + r() * (L.plus[1] - L.plus[0]) + 40 * Math.min(6, mou), N_ = G.rows.length;
    // Trop de salles pour cette silhouette : une rangée de plus partout, tant que l'ensemble dépasse la largeur permise. Trop peu : une de moins à celles qui en ont beaucoup.
    let h = 0; const large = 600 * (Fo.long || 1), larg = () => but / (G.rows.reduce((a, b) => a + b + h, 0) / N_) + GAL * (N_ - 1); while (larg() > large) h++; const rows = G.rows.map((q, i) => Math.max(i ? 2 : 3, q + h));
    let c0 = Math.max(0, Math.round((but / rows.reduce((a, b) => a + b, 0) - T0) / 20 + 3 * (r() - .5))); if (c0 === 1) c0 = r() < .5 ? 0 : 2; const w0 = T0 + 20 * c0, m = (but - w0 * rows[0]) / rows.slice(1).reduce((a, b) => a + b, 0);
    // Une petite maison dans une grande forme : on retire des rangées aux ailes les plus hautes plutôt que d'en faire des couloirs.
    let q = [...rows], z = m; for (let i = 0; z < 80 && i < 12; i++) { const j = q.indexOf(Math.max(...q)); if (q[j] <= 3) break; q[j]--; z = (but - w0 * q[0]) / q.slice(1).reduce((a, b) => a + b, 0); } if (z < (mou ? 55 : 75)) continue;
    const B = q.map((b, i) => ({ w: i ? Math.max(60, 20 * Math.round(z / 20 + 3 * (r() - .5))) : w0, rows: b, y: 0, x: 0 })); let x = 0; for (const [i, b] of B.entries()) { b.x = x; x += b.w + GAL; b.y = (G.y[i] < 0 && G.rows[i] + h !== b.rows ? Math.min(0, G.y[i] + 2 * (G.rows[i] + h - b.rows)) : G.y[i]) * STEP; }
    if (x - GAL > (large + 90) * (1 + .08 * mou)) continue; const reste = B.reduce((a, b) => a + b.w * b.rows, 0) - BASE; if (reste < 0 || reste > L.plus[1] + 60 + 80 * mou) continue; const extra = combler(reste, melange(r, L.pool)), nb = L.near.length + L.rest.length + 3; if (!extra || nb + extra.length > Math.max(62, nb + 1 + mou)) continue;      // une soixantaine de salles, pas plus : le jeu doit rester fluide
    for (let essai = 0; essai < 24; essai++) {
      const F = []; for (const [k, b] of B.entries()) for (let q = 0; q < b.rows; q++) F.push({ k, q, left: b.w, ids: [], poles: {}, loin: b.x + Math.abs(b.y + (q - .5) * PITCH) });
      const met = (f, id) => { f.ids.push(id); f.left -= W(id); const p = POLE[id]; if (p) f.poles[p] = (f.poles[p] || 0) + 1; }, va = (f, id) => f.left >= W(id) && f.left - W(id) !== 20; met(F[0], "sas"); met(F[1], "hall"); met(F[1], "tri"); let ok = true;
      for (const id of melange(r, L.near).sort((a, b) => W(b) - W(a))) { const c = F.filter((f) => va(f, id)).sort((a, b) => a.loin - b.loin).slice(0, 2); if (!c.length) { ok = false; break; } met(of(c), id); }
      // Le reste, du plus large au plus étroit : l'imagerie au plus près, les autres avec leur pôle.
      const note = (f, id) => { const p = POLE[id]; return (p === "image" ? 1.4 * f.loin : p === "urg" ? f.loin : -.15 * f.loin) - 130 * Math.min(3, f.poles[p] || 0) + 260 * r() * (1 + essai / 8); };
      for (const id of ok ? melange(r, [...L.rest, ...extra]).sort((a, b) => W(b) - W(a)) : []) { let b = null, v = 1e9; for (const f of F) if (va(f, id)) { const u = note(f, id); if (u < v) { v = u; b = f; } } if (!b) { ok = false; break; } met(b, id); }
      if (!ok || F.some((f) => f.left)) continue;
      const mods = []; for (const f of F) { const b = B[f.k], fixe = f.k ? 0 : f.q === 0 ? 1 : f.q === 1 ? 2 : 0, rang = new Map(melange(r, [...new Set(f.ids.map((id) => POLE[id] || id))]).map((p, i) => [p, p === "image" ? -1 : i])); let u = b.x; for (const id of [...f.ids.slice(0, fixe), ...melange(r, f.ids.slice(fixe)).sort((a, b) => rang.get(POLE[a] || a) - rang.get(POLE[b] || b))]) { mods.push({ id, k: f.k, row: f.q, x: u, y: b.y + f.q * PITCH }); u += W(id); } }
      const loin = (m) => m.x + Math.abs(m.y - PITCH), M = mods.find((m) => m.id === "mortuaire"), z = M && mods.filter((m) => W(m.id) === W("mortuaire") && !L.near.includes(m.id)).sort((a, b) => loin(b) - loin(a))[0]; if (z && z !== M) { M.id = z.id; z.id = "mortuaire"; }
      return { taille: mods.length < 27 ? "petit" : mods.length < 42 ? "moyen" : "grand", forme, blocs: B, mods };
    }
  }
};
/** Le plan d'une graine. taille : l'hôpital que décrit profils.js (garde.lieu) ; sinon "moyen", celui de la première garde. */
export const layout = (seed, taille = "moyen") => {
  if (taille.near) return Object.assign(planLieu(seed, taille), { profil: taille.profil });
  const T = TAILLES[taille], r = rng(seed * 7919 + 13), of = (a) => a[Math.floor(r() * a.length)], shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, BASE = sum([...T.near, ...T.rest, "hall", "tri", "sas"]);
  const T0 = Math.max(W("hall") + W("tri"), W("sas") + 40), tetes = [0, 20, 40, 60, 80].map((v) => T0 + v).filter((v) => v - W("hall") - W("tri") !== 20 && v - W("sas") !== 20), total = 2 * T.forme * Math.sqrt((BASE + (T.plus[0] + T.plus[1]) / 2) * PITCH);
  // Trop de salles pour la largeur du terrain : des ailes plus hautes. Un tirage difficile finit par accepter un plan un peu plus étiré.
  const haut = Math.max(0, Math.ceil((BASE + (T.plus[0] + T.plus[1]) / 2) / (T.max - 90) - 5.2));
  for (let k = 0; ; k++) {
    const lache = 1 + .05 * Math.floor(k / 400);
    // La tête, puis les autres ailes : ce qu'il reste à loger, réparti à peu près également.
    const n = of(T.ailes), B = Array.from({ length: n }, () => ({ w: of(tetes), rows: T.rows(r) + haut, y: 0 })), but = BASE + T.plus[0] + r() * (T.plus[1] - T.plus[0]), m = (but - B[0].w * B[0].rows) / B.slice(1).reduce((a, b) => a + b.rows, 0); if (m < 60) continue; for (const b of B.slice(1)) b.w = Math.max(60, 20 * Math.round(m / 20 + 5 * (r() - .5)));
    const reste = B.reduce((a, b) => a + b.w * b.rows, 0) - BASE; if (reste < T.plus[0] || reste > T.plus[1]) continue; const extra = combler(reste, shuffle(POOL)); if (!extra) continue;
    let x = 0; for (const [i, b] of B.entries()) { b.x = x; x += b.w + GAL; if (i) b.y = B[i - 1].y + (Math.abs(B[i - 1].y) > STEP / 2 && r() < .7 ? -Math.sign(B[i - 1].y) : of([-1, 1])) * STEP; }
    const y0 = Math.min(...B.map((b) => b.y)), y1 = Math.max(...B.map((b) => b.y + b.rows * PITCH)); if (x - GAL + y1 - y0 > total * lache || x - GAL > T.max * Math.min(lache, 1.1)) continue;
    for (let essai = 0; essai < 40; essai++) {
      const F = []; for (const [k, b] of B.entries()) for (let q = 0; q < b.rows; q++) F.push({ k, q, left: b.w, ids: [], loin: b.x + Math.abs(b.y + (q - .5) * PITCH) });
      const met = (f, id) => { f.ids.push(id); f.left -= W(id); }, va = (f, id) => f.left >= W(id) && f.left - W(id) !== 20; met(F[0], "sas"); met(F[1], "hall"); met(F[1], "tri");
      let ok = true; for (const id of shuffle(T.near)) { const c = F.filter((f) => va(f, id)).sort((a, b) => a.loin - b.loin).slice(0, 3); if (!c.length) { ok = false; break; } met(of(c), id); }
      for (const id of ok ? shuffle([...T.rest, ...extra]).sort((a, b) => W(b) - W(a)) : []) { const c = F.filter((f) => va(f, id)); if (!c.length) { ok = false; break; } met(of(c), id); }
      if (!ok || F.some((f) => f.left)) continue;
      const mods = []; for (const f of F) { const b = B[f.k], fixe = f.k ? 0 : f.q === 0 ? 1 : f.q === 1 ? 2 : 0; let u = b.x; for (const id of [...f.ids.slice(0, fixe), ...shuffle(f.ids.slice(fixe))]) { mods.push({ id, k: f.k, row: f.q, x: u, y: b.y + f.q * PITCH }); u += W(id); } }
      // La chambre mortuaire ne se met pas près de l'accueil : elle échange sa place avec la salle de même largeur la plus éloignée de l'entrée.
      { const loin = (m) => m.x + Math.abs(m.y - PITCH), M = mods.find((m) => m.id === "mortuaire"), z = M && mods.filter((m) => W(m.id) === W("mortuaire") && !T.near.includes(m.id)).sort((a, b) => loin(b) - loin(a))[0]; if (z && z !== M) { M.id = z.id; z.id = "mortuaire"; } }
      return { taille, blocs: B, mods };
    }
  }
};

const BREF = { "Bloc opératoire": "Bloc op.", "Salle de réveil": "Réveil", "Salle de plâtre": "Plâtre", "Poste de soins": "Poste", "Salle de pause": "Pause" };
/* ---------- D'une grille à un vrai bâtiment ----------
   Sur les plans d'étage d'hôpitaux réels, rien ne s'aligne : des cours éclairent les ailes, les ailes n'ont pas la même longueur, un couloir
   se décale d'une aile à l'autre ou finit en impasse, et l'hospitalisation part en travers, le long de son propre couloir. On part des
   rangées tirées plus haut, et on les défait. L'entrée (l'aile ouest) garde ses rangées. Rend rangs [{ k, q, x, w, y, f }] (f : jusqu'où va le
   couloir, au-delà des salles), galeries [{ x, y0, y1, coin, aile }], et des salles couchées (v) le long des galeries qui ont une aile. */
/** Les salles que l'on sait poser en travers : le fond à l'ouest, les portes à l'est. Pour la caméra, c'est la même salle, vue dans un miroir. */
export const TOURNE = ["med", "chir", "cardio", "geria", "rea", "psy", "mater", "mere", "pedia", "uhcd", "palliatif", "isolement", "brules", "cadres", "archives", "steri"];
export const naturel = (seed, P) => {
  const r = rng(seed * 104729 + 71), of = (a) => a[Math.floor(r() * a.length)], n = P.blocs.length, large = (l) => l.reduce((a, id) => a + W(id), 0), libre = (id) => !/^(sas|hall|tri|urg|dechoc|logis|patio)/.test(id), aere = .25 + .5 * r();
  let L = P.blocs.flatMap((b, k) => Array.from({ length: b.rows }, (_, q) => ({ k, q, mods: P.mods.filter((m) => m.k === k && m.row === q).sort((a, c) => a.x - c.x).map((m) => m.id) }))); const de = (k) => L.filter((l) => l.k === k && l.mods.length);
  // Les ailes en travers : après un bloc du milieu, ou tout au bout. Chacune prend trois à six salles aux rangées, le même pôle d'abord.
  const ailes = new Map(), bouts = melange(r, Array.from({ length: n - 1 }, (_, i) => i + 1)); { const dispo = () => L.filter((l) => l.k).flatMap((l) => l.mods.filter((id) => TOURNE.includes(id)).map((id) => ({ l, id }))), part = .72 * large(dispo().map((q) => q.id)), nb = Math.min(bouts.length, part > 560 ? 3 : part > 280 ? 2 : 1); let pris = 0;
    for (const k of bouts.slice(0, nb)) { const but = Math.min(part / nb, 340) * (.75 + .5 * r()), ids = []; let pole = null; for (let t = 0; t < 12 && large(ids) < but; t++) {
      const c = melange(r, dispo()).filter(({ l }) => l.mods.length > 1 || de(l.k).length > 1), q = c.find((q) => POLE[q.id] === pole) || c[0]; if (!q || (pris + W(q.id) > part + 40 && ids.length > 1)) break; q.l.mods.splice(q.l.mods.indexOf(q.id), 1); ids.push(q.id); pris += W(q.id); pole = POLE[q.id]; }
      if (ids.length > 1) ailes.set(k, ids); else for (const id of ids) de(k)[0].mods.push(id); } }
  // Les impasses : une rangée du milieu perd sa dernière salle, qui va à la dernière aile ; celle-ci donne sur le jardin et s'arrête où elle veut.
  const pose = (id, sauf) => { const c = de(n - 1).filter((l) => l !== sauf && large(l.mods) < P.blocs[n - 1].w + 70).sort((a, b) => large(a.mods) - large(b.mods)); if (!c.length) return false; c[Math.floor(r() * Math.min(2, c.length))].mods.push(id); return true; };
  for (let k = 1; k < n - 1; k++) if (!ailes.has(k)) { let m = Math.floor(de(k).length / 2); for (const l of melange(r, de(k))) if (m > 0 && l.mods.length > 2 && libre(l.mods.at(-1)) && r() < .7) { const id = l.mods.pop(); if (pose(id)) m--; else l.mods.push(id); } }
  if (!ailes.has(n - 1)) for (const l of melange(r, de(n - 1))) if (l.mods.length > 1 && large(l.mods) - W(l.mods.at(-1)) >= 60 && libre(l.mods.at(-1)) && r() < .6) { const id = l.mods.pop(); if (!pose(id, l)) l.mods.push(id); }
  // Les places : les rangées d'un bloc se suivent, une cour entre deux de temps en temps.
  L = L.filter((l) => l.mods.length); let x = 0; const galeries = [], mods = [];
  for (const [k, b] of P.blocs.entries()) {
    let y = b.y + (k ? of([-24, -12, 0, 12, 24]) : 0), cours = 0; const l = de(k), w = Math.max(...l.map((q) => large(q.mods))); if (k && l.length < b.rows - 1) y += PITCH * Math.floor((b.rows - l.length) / 2);
    for (const [i, q] of l.entries()) { q.x = x; q.w = large(q.mods); q.y = y; q.f = x + q.w; y += PITCH; if (i < l.length - 1 && (k || i) && cours < 2 && r() < aere) { y += of([36, 48, 60]); cours++; } }
    const A = ailes.get(k); x += w + (A ? D : 0); if (k === n - 1 && !A) break; galeries.push({ x, k, coin: !A && r() < .5, aile: A || null });
    // Qui rejoint la galerie : avec une aile, une seule rangée la traverse ; sinon toutes les plus longues, et une partie des autres par une passerelle.
    if (A) [...l].sort((p, q) => Math.abs(p.y - PITCH) - Math.abs(q.y - PITCH))[0].f = x; else for (const q of l) if (!k || (q.f < x && r() < .55)) q.f = x; x += GAL;
  }
  const Y0 = Math.min(...L.map((l) => l.y)), Y1 = Math.max(...L.map((l) => l.y + PITCH));
  for (const [i, g] of galeries.entries()) {
    const t = L.filter((l) => l.f === g.x || l.x === g.x + GAL), h = t.map((l) => l.y + (g.coin ? 0 : D)), b = t.map((l) => l.y + PITCH);
    if (g.aile) { const c = L.find((l) => l.f === g.x); let u = c.y + D, d = c.y + PITCH, nh = 0; g.salles = []; for (const id of g.aile) { const w = W(id), haut = Math.max(0, Y0 - u + w) - Math.max(0, Y0 - u), bas = Math.max(0, d + w - Y1) - Math.max(0, d - Y1); if (haut < bas || (haut === bas && (nh ? r() < .5 : u - Y0 >= w))) { u -= w; nh++; g.salles.push({ id, y: u }); } else { g.salles.push({ id, y: d }); d += w; } } g.salles.sort((p, q) => p.y - q.y); h.push(u); b.push(d); for (const [j, s] of g.salles.entries()) mods.push({ id: s.id, v: 1, g: i, k: -1 - i, row: j, x: g.x - D, y: s.y }); }
    g.y0 = Math.min(...h); g.y1 = Math.max(...b);
  }
  for (const l of L) { let u = l.x; for (const id of l.mods) { mods.push({ id, k: l.k, row: l.q, x: u, y: l.y }); u += W(id); } }
  return { ...P, mods, rangs: L, galeries };
};
/** Les pans de mur d'une galerie, d'un côté : là où ne débouche aucun couloir et où ne s'ouvre aucune salle. est : le mur de droite. */
export const pansGalerie = (H, g, est) => { const X = est ? g.x + GAL : g.x, l = [], T = H.plan.rangs.filter((q) => (est ? q.x === X : q.f === X)).map((q) => [q.y + D, q.y + PITCH]); if (!est) for (const m of H.mods) if (m.v && m.x + D === X) T.push([m.y, m.y + m.w]); T.sort((a, b) => a[0] - b[0]); let u = g.y0; for (const [a, b] of T) { if (a > u) l.push([u, a]); u = Math.max(u, b); } if (u < g.y1) l.push([u, g.y1]); return l; };

/* ---------- L'hôpital prêt à vivre ---------- */
/** Une salle de plus d'une même sorte prend un numéro : scan, scan2… (byId.scan reste la première ; m.id dit toujours laquelle). */
export const build = (seed, plan = layout(seed)) => {
  const profil = plan.profil; if (!plan.rangs) plan = naturel(seed, plan); const mods = [], byId = {}, nodes = {}, edges = [], places = [], doors = [], RG = plan.rangs; let passage = null;
  const node = (id, x, y) => { nodes[id] = [x, y]; return id; }, link = (a, b) => edges.push([a, b]);
  const X1 = Math.max(...RG.map((l) => l.f), ...plan.galeries.map((g) => g.x + GAL)), Y0 = Math.min(...RG.map((l) => l.y), ...plan.galeries.map((g) => g.y0)), Y1 = Math.max(...RG.map((l) => l.y + PITCH), ...plan.galeries.map((g) => g.y1)), axes = plan.galeries.map(() => new Map());
  const rows = plan.blocs.map((b) => Array.from({ length: b.rows }, () => [])); for (const q of [0, 1]) rows[0][q].push([node("w" + q, 7, q * PITCH + AXIS), 7]);
  // La première d'une sorte est la plus proche de l'entrée.
  const num = new Map(); for (const id of new Set(plan.mods.map((q) => q.id))) plan.mods.filter((q) => q.id === id).sort((a, b) => a.x - b.x || a.y - b.y).forEach((q, i) => num.set(q, i + 1));
  // Deux sortes de blocs portent le même nom : leurs numéros, et ceux de leurs tables, se suivent. Un nom numéroté se raccourcit.
  const noms = new Map(), rangs = new Map(), tables = new Map(); let nt = 0; for (const q of [...plan.mods].sort((a, b) => a.x - b.x || a.y - b.y)) { const n = MODULES[q.id].name; if (!n) continue; const k = (noms.get(n) || 0) + 1; noms.set(n, k); rangs.set(q, k); if (n === "Bloc opératoire") { tables.set(q, nt); nt += MODULES[q.id].places.length; } }
  for (const [i, q] of plan.mods.entries()) {
    const M = MODULES[q.id], ox = q.x, oy = q.y, no = num.get(q), nn = rangs.get(q), id = q.id + (no > 1 ? no : ""), nom = (s) => (nn > 1 && M.name ? s.replace(M.name, (BREF[M.name] || M.name) + " " + nn) : s), v = !!q.v, R = v ? null : rows[q.k][q.row], N_ = new Map();
    // Le repère d'une salle : u le long de son couloir, d depuis son mur du fond. Couchée (v), elle échange x et y ; un cap se retourne de même.
    const glo = v ? (u, d) => [ox + d, oy + u] : (u, d) => [ox + u, oy + d], loc_ = v ? (x, y) => [y - oy, x - ox] : (x, y) => [x - ox, y - oy], cap = v ? (h) => S - h : (h) => h;
    const at = (x) => { const k = Math.round(x * 10); if (!N_.has(k)) { const [X, Y] = glo(x, AXIS), G = v ? axes[q.g] : null, n = G?.get(Y) || node(`n${i}.${k}`, X, Y); N_.set(k, n); if (v) G.set(Y, n); else R.push([n, X]); } return N_.get(k); }, n = at(M.door);
    const inst = { id, sorte: M.id, no, m: M, row: q.row, k: q.k, x: ox, y: oy, w: M.w, v, X: v ? PITCH : M.w, Y: v ? M.w : PITCH, glo, loc: loc_, cap, node: n, name: nom(M.name) }; mods.push(inst); byId[id] = inst;
    if (id === "hall") { const u = node("u" + i, ox + M.door, oy - PITCH + AXIS); rows[q.k][q.row - 1].push([u, ox + M.door]); link(u, n); passage = [u, n]; }
    const P = ([x, y]) => glo(x, y), loc = (l) => ({ n: at(l.nx ?? M.door), h: cap(l.h), v, [l.roll ? "salle" : "m"]: M.open ? null : id, roll: l.roll, in: l.in.map(P), ...(l.pose && { pose: l.pose, qui: l.qui }), ...((l.pos || l.siege) && { pos: P(l.pos || l.siege), z: l.z ?? l.assis }) }), conv = (v) => (Array.isArray(v) ? v.map((z) => (z?.in ? loc(z) : P(z))) : v?.in ? loc(v) : v);
    for (const p of M.places) { const o = { ...p, h: cap(p.h), mod: inst, id: id + M.places.indexOf(p) }; for (const k of Object.keys(o)) if (o[k]?.in) o[k] = loc(o[k]); for (const k of ["bed", "sit", "mon", "perf"]) if (o[k]) o[k] = P(o[k]); if (o.tube != null) o.tube += ox; o.name = o.name ? (M.id === "bloc" || M.id === "blocS" || M.id === "reveil" || M.id === "dechoc" ? o.name.replace(/\d+/, (v) => +v + (tables.get(q) ?? 2 * (no - 1))) : nom(o.name)) : inst.name; places.push(o); }
    inst.spots = Object.fromEntries(Object.entries(M.spots).map(([k, v]) => [k, conv(v)])); inst.seats = (M.seats || []).map((s) => ({ ...s, pos: P(s.pos), loc: loc(s.loc) })); inst.stands = (M.stands || []).map((s) => ({ ...s, pos: P(s.pos), loc: loc(s.loc) }));
    for (const d of M.doors) doors.push({ ax: v ? "y" : "x", x: glo(d.x, D)[0], y: glo(d.x, D)[1], w: d.w, glass: d.w > 13.5 && M.places.some((z) => z.bed), mod: inst, o: 0 });
  }
  /* Les galeries : leurs sols, mis bout à bout. Les murs, eux, se calculent d'un seul tenant (murs.js). */
  const decor = [], rects = [...RG.map((l) => [l.x, l.y, l.x + l.w, l.y + PITCH]), ...RG.filter((l) => l.f > l.x + l.w).map((l) => [l.x + l.w, l.y + D, l.f, l.y + PITCH]), ...mods.filter((m) => m.v).map((m) => [m.x, m.y, m.x + PITCH, m.y + m.w])], galeries = [], plants = [], pose = (m, x, y, o = {}) => decor.push({ m, x, y, ...o });
  const touche = (l, x) => l.f === x, carreaux = (m, a, b, f) => { let u = a; for (const [k, h] of m) while (b - u >= h - .01) { f(k, u); u += h; } }; for (const l of RG) { carreaux([["ponF", 40], ["ponD", 12], ["galP_", 2]], l.x + l.w, l.f, (m, u) => pose(m, u, l.y + D)); if (!l.k && l.q > 1) plants.push([4.6, l.y + 67.4]); if (!plan.galeries.some((g) => touche(l, g.x))) plants.push([l.f - 4.6, l.y + 67.4]); }
  for (const [k, g] of plan.galeries.entries()) {
    const { x, y0, y1 } = g, G = { x, y0, y1, cx: x + GAL / 2, k, aile: !!g.aile }, at = axes[k], L = [...RG.filter((l) => touche(l, x)).map((l) => ({ y: l.y, o: g.aile })), ...mods.filter((m) => m.v && m.x + D === x).map((m) => ({ y: m.y, v: m.w }))].sort((a, b) => a.y + (a.o ? D : 0) - b.y - (b.o ? D : 0)); galeries.push(G); rects.push([x, y0, x + GAL, y1]);
    // Le sol, en morceaux : devant une salle, devant un couloir, et ce qu'il faut entre les deux.
    const sol = (a, b) => carreaux([["galF", STEP], ["galD", 12], ["galP", 2]], a, b, (m, y) => pose(m, x, y));
    let u = y0; for (const l of L) { if (l.v) { sol(u, l.y); u = l.y + l.v; continue; } if (l.y >= u && !l.o) { sol(u, l.y); pose("galM", x, l.y); u = l.y + D; } if (l.y + D >= u) { sol(u, l.y + D); pose("galO", x, l.y + D, { gap: l.y + PITCH < y1 ? [-9, 99, 0, 0] : null }); u = l.y + PITCH; } } sol(u, y1);
    if (g.coin) { pose(["coin", "coin2", "coin3"][(seed + k) % 3], x, y0); plants.push([x + 4.4, y0 + 20.5], [x + GAL - 4.4, y0 + 20.5]); }
    for (const l of RG) if (touche(l, x) || l.x === x + GAL) { const y = l.y + AXIS; if (!at.has(y)) at.set(y, node(`g${k}.${y}`, G.cx, y)); rows[l.k][l.q].push([at.get(y), G.cx]); }
    const l = [...at].sort((p, q) => p[0] - q[0]); for (let i = 1; i < l.length; i++) link(l[i - 1][1], l[i][1]);
  }
  for (const row of rows.flat()) { row.sort((a, b) => a[1] - b[1]); for (let i = 1; i < row.length; i++) if (row[i][0] !== row[i - 1][0]) link(row[i - 1][0], row[i][0]); }
  // Dehors : la porte des ambulances au bout du couloir du haut, l'entrée au bout du suivant.
  node("amb", -8, AXIS); link("amb", "w0"); node("out", -10, PITCH + AXIS); link("out", "w1"); node("outS", -10, 222); node("outF", -10, 292); link("out", "outS"); link("outS", "outF");
  doors.push({ ax: "y", x: 0, y: AXIS, w: 19, glass: 1, o: 0 }, { ax: "y", x: 0, y: PITCH + AXIS, w: 19, glass: 1, o: 0 });
  // Deux tables de distances : à pied, et avec un brancard, qui ne coupe pas par la salle d'attente.
  const ids = Object.keys(nodes), idx = Object.fromEntries(ids.map((k, i) => [k, i])), n = ids.length;
  const table = (sauf) => {
    const dist = new Float64Array(n * n).fill(1e9), nxt = new Int16Array(n * n).fill(-1), V = Array.from({ length: n }, () => []); for (const [a, b] of edges) { if (sauf && sauf.includes(a) && sauf.includes(b)) continue; const i = idx[a], j = idx[b], d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); V[i].push(j, d); V[j].push(i, d); }
    // De chaque lieu vers tous les autres (Dijkstra) : les couloirs forment un réseau très clairsemé. nxt : par où partir de i pour aller en j.
    const ht = new Float64Array(8 * n), hk = new Int32Array(8 * n); for (let j = 0; j < n; j++) {
      const D = dist.subarray(j * n, j * n + n); let h = 1; D[j] = 0; nxt[j * n + j] = j; ht[0] = 0; hk[0] = j; while (h) {
        const t = ht[0], u = hk[0]; h--; const x = ht[h], y = hk[h]; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= h) break; if (c + 1 < h && ht[c + 1] < ht[c]) c++; if (ht[c] >= x) break; ht[i] = ht[c]; hk[i] = hk[c]; i = c; } ht[i] = x; hk[i] = y; if (t > D[u]) continue;
        const l = V[u]; for (let q = 0; q < l.length; q += 2) { const v = l[q], d = t + l[q + 1]; if (d < D[v] - 1e-9) { D[v] = d; nxt[v * n + j] = u; let i = h++; while (i > 0) { const p = (i - 1) >> 1; if (ht[p] <= d) break; ht[i] = ht[p]; hk[i] = hk[p]; i = p; } ht[i] = d; hk[i] = v; } }
      }
    } return { dist, nxt };
  }, pied = table(null), roule = table(passage), par = (a, b) => (a.roll && b.roll ? roule : pied);
  const seglen = (pts) => { let d = 0; for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return d; };
  const inlen = (l) => (l.il ??= Math.hypot(l.in[0][0] - nodes[l.n][0], l.in[0][1] - nodes[l.n][1]) + seglen(l.in));
  /** La longueur d'un trajet, sans le tracer : c'est elle que le moteur et Pouls utilisent. */
  const length = (a, b) => (a === b ? 0 : a.n === b.n ? local(a, b).len : a.m && a.m === b.m ? dedans(a, b).len : inlen(a) + par(a, b).dist[idx[a.n] * n + idx[b.n]] + inlen(b));
  // D'une porte à l'autre d'une même salle, on passe par l'intérieur, au pied des lits.
  const dedans = (a, b) => { const f = (l) => (l.in.length > 1 ? l.in.slice(1) : l.in), pts = [...f(a).slice().reverse(), ...f(b)]; return { pts, len: seglen(pts) }; };
  // Par une même porte, on ne ressort pas : on repart du dernier point commun.
  const local = (a, b) => { let i = 0; while (i < a.in.length - 1 && i < b.in.length - 1 && a.in[i][0] === b.in[i][0] && a.in[i][1] === b.in[i][1]) i++; const pts = [...a.in.slice(Math.max(0, i ? i - 1 : 0)).reverse(), ...(i ? [] : [nodes[a.n]]), ...b.in.slice(i)]; return { pts, len: seglen(pts) }; };
  /** Le trajet, point par point ; hall : ceux qui sont dans un couloir, où chacun tient sa droite. */
  const route = (a, b) => {
    if (a === b) return { pts: [endOf(a)], hall: [false], len: 0 };
    if (a.n === b.n) { const q = local(a, b); return { pts: q.pts, hall: q.pts.map(() => false), len: q.len, n0: a.in.length - 1, n1: b.in.length }; }
    if (a.m && a.m === b.m) { const q = dedans(a, b); return { pts: q.pts, hall: q.pts.map(() => false), len: q.len, dedans: true }; }
    const { nxt } = par(a, b), mid = []; for (let i = idx[a.n], j = idx[b.n]; ; i = nxt[i * n + j]) { mid.push(nodes[ids[i]]); if (i === j) break; }
    const pts = [...a.in.slice().reverse(), ...mid, ...b.in]; return { pts, hall: pts.map((_, i) => i >= a.in.length && i < a.in.length + mid.length), len: seglen(pts), n0: a.in.length, n1: b.in.length };
  };
  const at = (nid, h, ...pts) => ({ n: nid, h, in: pts });
  const west = { amb: { ...at("amb", E, [-8, AXIS]), roll: true }, street: at("outF", N, [-10, 292]), exit: at("outF", S, [-10, 292]), corr: byId.sas.spots.bays,
    // Quand le sas est plein, les brancards se rangent dehors l'un à côté de l'autre, les pieds vers le trottoir, en s'éloignant de la porte. À l'écart de l'entrée des piétons (y 131) et du passage des ambulances (x < -45).
    rang: [80, 93, 106, 119, 146, 159, 172, 185].map((y) => ({ ...at("amb", E, [-8, y], [-28, y]), roll: true, dehors: true })) };
  /** La salle où tombe un point (couloir compris) ; un point est-il dans un couloir ? */
  const modAt = (x, y) => mods.find((m) => x >= m.x && x < m.x + m.X && y >= m.y && y < m.y + m.Y) || null, hall = (x, y) => { if (x < 0) return true; const m = modAt(x, y); return !m || m.loc(x, y)[1] > 47; };
  const h = { seed, profil, plan, taille: plan.taille || "moyen", mods, byId, nodes, places, doors, rects, galeries, X1, Y0, Y1, modAt, hall, length, route, west, at, of: (k) => places.filter((p) => p.kind === k) };
  // Les murs se calculent quand on les demande : le moteur, qui rejoue la garde en coulisse, n'en a pas besoin.
  courses(h); let tout = null; Object.defineProperty(h, "decor", { get: () => (tout ??= [...decor, ...maille(h)]) });
  h.labels = mods.filter((m) => m.name).map((m) => ({ x: m.glo(m.w / 2, 0)[0], y: m.glo(m.w / 2, 0)[1], text: m.name, col: m.m.col, mod: m }));
  h.plants = [...plants, ...mods.flatMap((m) => (m.m.plants || []).map(([x, y]) => m.glo(x, y)))].map(([x, y]) => ({ x, y })); h.frame = [-10, Y0 - 6, X1 + 6, Y1 + 4]; h.trees = jardin(h); return h;
};
/* ---------- Ce qui pousse dans le patio ; dehors, c'est ville.js ---------- */
const jardin = (H) => {
  const l = [], T = (m, x, y, s = 1, z = 0) => l.push({ m, x, y, s, z });
  for (const m of H.mods) for (const [n, x, y, s] of m.m.trees || []) T(n, m.x + x, m.y + y, s, FL); return l;
};
export const endOf = (l) => l.in[l.in.length - 1];
export const DIR = { N, S, E, O };
