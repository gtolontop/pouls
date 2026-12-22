// L'hôpital d'une garde : des ailes posées au hasard d'une graine, chacune faite de rangées de salles (modules.js), décalées les
// unes des autres et reliées par des galeries. Un couloir n'est donc jamais une ligne droite d'un bout à l'autre : il tourne.
// L'entrée et les ambulances sont toujours à l'ouest, côté rue.
import { MODULES, DECO, D, PITCH, AXIS, CORR } from "./modules.js";
import { courses, maille } from "./murs.js";

export const FL = 1.21, GAL = CORR, STEP = PITCH / 2;
/** Le terrain autour (art/build.py) : la rue à l'ouest, l'herbe ailleurs. */
export const BOUNDS = [-139, -140, 620, 440];
const N = -Math.PI / 2, S = Math.PI / 2, E = 0, O = Math.PI;
let bati = [];
/** Dit où est le bâtiment : la hauteur du sol en dépend. */
export const poserBati = (H) => { bati = H.rects; };
const up = (v, a) => Math.max(0, Math.min(1, (v - a) / 1.2));
export const floorZ = (x, y) => {
  if (x < -78) return 1.2 * Math.min(up(x, -134.2), up(-x, 115.8)); if (x < 1) return FL * (y > -30 && y < 72 ? up(x, -7) : up(x, -17.2));
  for (const [a, b, c, d] of bati) if (x > a - 1.4 && x < c + 1.4 && y > b - 1.4 && y < d + 1.4) return FL; return 0;
};
export const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

/* ---------- Le tirage du plan ----------
   Des ailes de trois à cinq rangées ; chaque aile monte ou descend d'une demi-rangée par rapport à sa voisine. Les urgences restent
   près de l'entrée ; tout le reste se mélange. Chaque rangée est remplie exactement : des services qui ne servent qu'au décor
   (DECO) complètent. Trois tailles ; chacune a au moins une salle de chaque sorte dont le moteur a besoin. */
const NEAR = ["urgA", "urgB", "dechoc", "logis"], REST = ["bloc", "rea", "cardio", "chir", "med", "mater", "pedia", "radio", "scan", "irm", "labo", "reveil", "geria", "psy", "dialyse", "onco", "consult", "kine", "poste", "pharma", "pause"];
const W = (id) => MODULES[id].w, sum = (l) => l.reduce((a, id) => a + W(id), 0), POOL = [...DECO, "patio", "familles", "reserve"];
// rows : les rangées d'une aile ; plus : la longueur de salles de décor que l'on ajoute ; forme : jusqu'où le plan s'étire (1 : un carré).
// Les largeurs se déduisent de celles des salles : on peut agrandir une salle sans rien régler ici.
export const TAILLES = {
  petit: { ailes: [2, 2, 3], rows: (r) => 3 + (r() < .3), max: 640, forme: 1.2, near: ["urgA", "dechoc", "logis"], rest: ["blocS", "rea", "chir", "med", "mere", "radio", "scan", "irm", "labo", "reveil", "jour", "consult", "kine", "poste", "pharma"], plus: [40, 160] },
  moyen: { ailes: [2, 3, 3, 3, 4], rows: (r) => 3 + (r() < .5), max: 640, forme: 1.16, near: NEAR, rest: REST, plus: [0, 140] },
  grand: { ailes: [3, 4, 4], rows: (r) => 4 + (r() < .5), max: 640, forme: 1.14, near: [...NEAR, "urgC"], rest: [...REST, "bloc", "reveil", "rea", "chir", "med", "radio", "scan", "consult", "dialyse", "poste"], plus: [240, 700] },
};
// Des salles de décor, sans répétition, qui font exactement cette largeur : autant que possible, puis au hasard.
const combler = (n, l) => { if (!n) return []; for (let i = 0; i < l.length; i++) if (W(l[i]) <= n) { const q = combler(n - W(l[i]), l.slice(i + 1)); if (q) return [l[i], ...q]; } return null; };
/** Le plan d'une graine. taille : "petit", "moyen" (le jeu d'origine) ou "grand". */
export const layout = (seed, taille = "moyen") => {
  const T = TAILLES[taille], r = rng(seed * 7919 + 13 + { petit: 101, moyen: 0, grand: 211 }[taille]), of = (a) => a[Math.floor(r() * a.length)], shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, BASE = sum([...T.near, ...T.rest, "hall", "tri", "sas"]);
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

/* ---------- L'hôpital prêt à vivre ---------- */
/** Une salle de plus d'une même sorte prend un numéro : scan, scan2… (byId.scan reste la première ; m.id dit toujours laquelle). */
export const build = (seed, plan = layout(seed)) => {
  const mods = [], byId = {}, nodes = {}, edges = [], places = [], doors = [], B = plan.blocs, last = B[B.length - 1]; let passage = null;
  const node = (id, x, y) => { nodes[id] = [x, y]; return id; }, link = (a, b) => edges.push([a, b]);
  const X1 = last.x + last.w, Y0 = Math.min(...B.map((b) => b.y)), Y1 = Math.max(...B.map((b) => b.y + b.rows * PITCH));
  const rows = B.map((b) => Array.from({ length: b.rows }, () => [])); for (const q of [0, 1]) rows[0][q].push([node("w" + q, 7, q * PITCH + AXIS), 7]);
  // La première d'une sorte est la plus proche de l'entrée.
  const num = new Map(); for (const id of new Set(plan.mods.map((q) => q.id))) plan.mods.filter((q) => q.id === id).sort((a, b) => a.x - b.x || a.y - b.y).forEach((q, i) => num.set(q, i + 1));
  for (const [i, q] of plan.mods.entries()) {
    const M = MODULES[q.id], ox = q.x, oy = q.y, no = num.get(q), id = q.id + (no > 1 ? no : ""), nom = (s) => (no > 1 && M.name ? s.replace(M.name, M.name + " " + no) : s), R = rows[q.k][q.row], N_ = new Map();
    const at = (x) => { const k = Math.round(x * 10); if (!N_.has(k)) { const n = node(`n${i}.${k}`, ox + x, oy + AXIS); N_.set(k, n); R.push([n, ox + x]); } return N_.get(k); }, n = at(M.door);
    const inst = { id, sorte: M.id, no, m: M, row: q.row, k: q.k, x: ox, y: oy, w: M.w, node: n, name: nom(M.name) }; mods.push(inst); byId[id] = inst;
    if (id === "hall") { const u = node("u" + i, ox + M.door, oy - PITCH + AXIS); rows[q.k][q.row - 1].push([u, ox + M.door]); link(u, n); passage = [u, n]; }
    const P = ([x, y]) => [x + ox, y + oy], loc = (l) => ({ n: at(l.nx ?? M.door), h: l.h, [l.roll ? "salle" : "m"]: M.open ? null : id, roll: l.roll, in: l.in.map(([x, y]) => [x + ox, y + oy]), ...(l.pose && { pose: l.pose, qui: l.qui }), ...((l.pos || l.siege) && { pos: P(l.pos || l.siege), z: l.z ?? l.assis }) }), conv = (v) => (Array.isArray(v) ? v.map((z) => (z?.in ? loc(z) : P(z))) : v?.in ? loc(v) : v);
    for (const p of M.places) { const o = { ...p, mod: inst, id: id + M.places.indexOf(p) }; for (const k of Object.keys(o)) if (o[k]?.in) o[k] = loc(o[k]); for (const k of ["bed", "sit", "mon", "perf"]) if (o[k]) o[k] = P(o[k]); if (o.tube != null) o.tube += ox; o.name = o.name ? (M.id === "bloc" || M.id === "reveil" ? o.name.replace(/\d+/, (v) => +v + 2 * (no - 1)) : nom(o.name)) : inst.name; places.push(o); }
    inst.spots = Object.fromEntries(Object.entries(M.spots).map(([k, v]) => [k, conv(v)])); inst.seats = (M.seats || []).map((s) => ({ ...s, pos: P(s.pos), loc: loc(s.loc) })); inst.stands = (M.stands || []).map((s) => ({ ...s, pos: P(s.pos), loc: loc(s.loc) }));
    for (const d of M.doors) doors.push({ ax: "x", x: ox + d.x, y: oy + D, w: d.w, glass: d.w > 13.5 && M.places.some((z) => z.bed), mod: inst, o: 0 });
  }
  /* Les galeries : leurs sols, mis bout à bout. Les murs, eux, se calculent d'un seul tenant (murs.js). */
  const decor = [], rects = B.map((b) => [b.x, b.y, b.x + b.w, b.y + b.rows * PITCH]), galeries = [], plants = [], pose = (m, x, y, o = {}) => decor.push({ m, x, y, ...o });
  for (let q = 2; q < B[0].rows; q++) plants.push([4.6, q * PITCH + 67.4]); for (let q = 0; q < last.rows; q++) plants.push([X1 - 4.6, last.y + q * PITCH + 67.4]);
  for (let k = 0; k + 1 < B.length; k++) {
    const a = B[k], b = B[k + 1], x = a.x + a.w, y0 = Math.min(a.y, b.y), a1 = a.y + a.rows * PITCH, b1 = b.y + b.rows * PITCH, y1 = Math.max(a1, b1), G = { x, y0, y1, cx: x + GAL / 2 }, at = new Map(); galeries.push(G); rects.push([x, y0, x + GAL, y1]);
    for (let y = y0; y < y1; y += STEP) if (y < a.y || y >= a1) pose("galF", x, y); for (let q = 0; q < a.rows; q++) { const y = a.y + q * PITCH; pose("galM", x, y); pose("galO", x, y + D, { gap: y + PITCH < y1 ? [-9, 99, 0, 0] : null }); }
    pose(["coin", "coin2", "coin3"][(seed + k) % 3], x, y0); plants.push([x + 4.4, y0 + 20.5], [x + GAL - 4.4, y0 + 20.5]);
    for (const [j, c] of [[k, a], [k + 1, b]]) for (let q = 0; q < c.rows; q++) { const y = c.y + q * PITCH + AXIS; if (!at.has(y)) at.set(y, node(`g${k}.${y}`, G.cx, y)); rows[j][q].push([at.get(y), G.cx]); }
    const l = [...at].sort((p, q) => p[0] - q[0]); for (let i = 1; i < l.length; i++) link(l[i - 1][1], l[i][1]);
  }
  for (const row of rows.flat()) { row.sort((a, b) => a[1] - b[1]); for (let i = 1; i < row.length; i++) if (row[i][0] !== row[i - 1][0]) link(row[i - 1][0], row[i][0]); }
  // Dehors : la porte des ambulances au bout du couloir du haut, l'entrée au bout du suivant.
  node("amb", -8, AXIS); link("amb", "w0"); node("out", -10, PITCH + AXIS); link("out", "w1"); node("outS", -10, 222); node("outF", -10, 292); link("out", "outS"); link("outS", "outF");
  doors.push({ ax: "y", x: 0, y: AXIS, w: 19, glass: 1, o: 0 }, { ax: "y", x: 0, y: PITCH + AXIS, w: 19, glass: 1, o: 0 });
  // Deux tables de distances : à pied, et avec un brancard, qui ne coupe pas par la salle d'attente.
  const ids = Object.keys(nodes), idx = Object.fromEntries(ids.map((k, i) => [k, i])), n = ids.length;
  const table = (sauf) => {
    const dist = new Float64Array(n * n).fill(1e9), nxt = new Int16Array(n * n).fill(-1); for (let i = 0; i < n; i++) { dist[i * n + i] = 0; nxt[i * n + i] = i; }
    for (const [a, b] of edges) { if (sauf && sauf.includes(a) && sauf.includes(b)) continue; const i = idx[a], j = idx[b], d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); dist[i * n + j] = dist[j * n + i] = d; nxt[i * n + j] = j; nxt[j * n + i] = i; }
    for (let m = 0; m < n; m++) for (let i = 0; i < n; i++) { const a = dist[i * n + m]; if (a > 1e8) continue; for (let j = 0; j < n; j++) if (a + dist[m * n + j] < dist[i * n + j]) { dist[i * n + j] = a + dist[m * n + j]; nxt[i * n + j] = nxt[i * n + m]; } } return { dist, nxt };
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
  const modAt = (x, y) => mods.find((m) => x >= m.x && x < m.x + m.w && y >= m.y && y < m.y + PITCH) || null, hall = (x, y) => { if (x < 0) return true; const m = modAt(x, y); return !m || y - m.y > 47; };
  const h = { seed, plan, taille: plan.taille || "moyen", mods, byId, nodes, places, doors, rects, galeries, X1, Y0, Y1, modAt, hall, length, route, west, at, of: (k) => places.filter((p) => p.kind === k) };
  // Les murs se calculent quand on les demande : le moteur, qui rejoue la garde en coulisse, n'en a pas besoin.
  courses(h); let tout = null; Object.defineProperty(h, "decor", { get: () => (tout ??= [...decor, ...maille(h)]) });
  h.labels = mods.filter((m) => m.name).map((m) => ({ x: m.x + m.w / 2, y: m.y, text: m.name, col: m.m.col, mod: m }));
  h.plants = [...plants, ...mods.flatMap((m) => (m.m.plants || []).map(([x, y]) => [m.x + x, m.y + y]))].map(([x, y]) => ({ x, y })); h.frame = [-10, Y0 - 6, X1 + 6, Y1 + 4]; h.trees = jardin(h); return h;
};
/* ---------- Ce qui pousse : autour du bâtiment, dans ses recoins, et dans le patio ---------- */
const jardin = (H) => {
  const l = [], T = (m, x, y, s = 1, z = 0) => l.push({ m, x, y, s, z }), haut = (x) => Math.min(...H.rects.filter((q) => x > q[0] - 9 && x < q[2] + 9).map((q) => q[1]), H.Y1), bas = (x) => Math.max(...H.rects.filter((q) => x > q[0] - 12 && x < q[2] + 12).map((q) => q[3]), H.Y0), K = ["treeRound", "treeTall", "treeCherry"], X = H.X1;
  for (let i = 0, x = 12; x < X + 60; x += 36, i++) { const y = x < X + 8 ? haut(x) : H.Y0; T(K[i % 3], x, y - 26 - (i % 2) * 7, .95 + .1 * (i % 3)); if (y > H.Y0 + 20) T(K[(i + 1) % 3], x + 9, y - 58, 1); }
  for (let i = 0, x = 20; x < X + 60; x += 40, i++) T(K[(i + 2) % 3], x, (x < X + 12 ? bas(x) : H.Y1) + 28 + (i % 2) * 9, 1 + .08 * (i % 3));
  for (let i = 0, y = H.Y0 + 12; y < H.Y1 + 10; y += 38, i++) T(K[(i + 1) % 3], X + 26 + (i % 2) * 8, y, 1.02);
  T("treeCherry", -13.4, 206, .9); T("treeTall", -13.4, 256, .9); T("treeRound", -13.2, -52, .85); T("bush", -9, 170, .9); T("bush", -9, 192, 1);
  for (let i = 0, x = 6; x < X; x += 23, i++) if (i % 4 !== 3) T("bush", x, bas(x) + 9, 1 + .15 * (i % 2)); for (let i = 0, x = 8; x < X; x += 27, i++) if (i % 3 !== 1) T("bush", x, haut(x) - 8, .95);
  for (const m of H.mods) for (const [n, x, y, s] of m.m.trees || []) T(n, m.x + x, m.y + y, s, FL); return l;
};
export const endOf = (l) => l.in[l.in.length - 1];
export const DIR = { N, S, E, O };
