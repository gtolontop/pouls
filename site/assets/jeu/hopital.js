// L'hôpital d'une garde : les modules de modules.js, posés au hasard d'une graine, puis les couloirs qui les relient.
// Trois rangées de salles, chacune ouverte sur le couloir devant elle. L'entrée et les ambulances sont à l'ouest.
import { MODULES, D, PITCH, AXIS } from "./modules.js";

export const U = 20, COLS = 23, X1 = U * COLS, Y1 = PITCH * 3;
export const FL = 1.21;
export const BOUNDS = [-122, -62, X1 + 68, Y1 + 64], FRAME = [-10, -6, X1 + 6, Y1 + 2];
const N = -Math.PI / 2, S = Math.PI / 2, E = 0, O = Math.PI;
/** La hauteur du sol : la rue, le trottoir (abaissé devant les ambulances), le bâtiment. */
export const floorZ = (x, y) => {
  const up = (v, a) => Math.max(0, Math.min(1, (v - a) / 1.2)), west = y > -30 && y < 66 ? up(x, -7) : up(x, -17.2);
  if (x < -60) return 1.2 * Math.min(up(x, -117.2), up(-x, 98.8)); return FL * (x < 1 ? west : Math.min(up(y, -6.2), up(-y, -Y1 - 6.2), up(-x, -X1 - 6.2)));
};
export const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

// Ce qui est vivant dehors.
export const trees = [], plants = [];
{
  const T = (m, x, y, s = 1) => trees.push({ m, x, y, s });
  for (let i = 0, x = 12; x < X1 + 60; x += 36, i++) T(["treeRound", "treeTall", "treeCherry"][i % 3], x, -26 - (i % 2) * 7, .95 + .1 * (i % 3));
  for (let i = 0, x = 20; x < X1 + 60; x += 40, i++) T(["treeCherry", "treeRound", "treeTall"][i % 3], x, Y1 + 28 + (i % 2) * 9, 1 + .08 * (i % 3));
  for (let i = 0, y = 12; y < Y1 + 10; y += 38, i++) T(["treeTall", "treeCherry", "treeRound"][i % 3], X1 + 26 + (i % 2) * 8, y, 1.02);
  T("treeCherry", -13.4, 178, .9); T("treeTall", -13.4, 224, .9); T("treeRound", -13.2, -52, .85);
  for (let i = 0, x = 6; x < X1; x += 23, i++) if (i % 4 !== 3) T("bush", x, Y1 + 9, 1 + .15 * (i % 2));
  for (let i = 0, y = 8; y < Y1; y += 25, i++) if (i % 3 !== 2) T("bush", X1 + 9, y, 1.05);
  for (let i = 0, x = 8; x < X1; x += 27, i++) if (i % 3 !== 1) T("bush", x, -8, .95);
  T("bush", -9, 146, .9); T("bush", -9, 168, 1);
}

/* ---------- Le tirage du plan ----------
   Les urgences restent près de l'entrée ; tout le reste se mélange. Chaque rangée est remplie exactement. */
const NEAR = ["urgA", "urgB", "dechoc", "logis"], REST = ["bloc", "rea", "cardio", "chir", "med", "mater", "pedia", "radio", "scan", "irm", "labo", "reveil", "geria", "psy", "dialyse", "onco", "consult", "kine", "poste", "pharma", "pause"];
const units = (id) => MODULES[id].w / U;
export const layout = (seed) => {
  const r = rng(seed * 7919 + 13), shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  for (;;) {
    const c1 = 9 + Math.floor(r() * 5), c2 = 8 + Math.floor(r() * 6), slots = [{ row: 0, x: 0, n: COLS }, { row: 1, x: 3, n: c1 - 3 }, { row: 1, x: c1 + 1, n: COLS - 1 - c1 - 1 }, { row: 2, x: 0, n: c2 }, { row: 2, x: c2 + 1, n: COLS - 1 - c2 - 1 }];
    // Le poste de soins vers le milieu, le bloc et son réveil voisins si possible ; un tirage qui ne tombe pas juste est refait.
    const out = [{ id: "hall", row: 1, u: 0 }, { id: "passage", row: 1, u: c1 }, { id: "passage", row: 1, u: COLS - 1 }, { id: "passage", row: 2, u: c2 }, { id: "passage", row: 2, u: COLS - 1 }];
    const near = shuffle(NEAR), pool = shuffle(REST), fill = slots.map((s) => ({ ...s, left: s.n, ids: [] }));
    fill[1].ids.push("tri"); fill[1].left -= units("tri");      // le tri, juste à côté de l'accueil
    for (const id of near) { const c = fill.filter((f, i) => (i === 0 || i === 1 || i === 3) && f.left - units(id) !== 1 && f.left >= units(id) && f.ids.reduce((a, q) => a + units(q), 0) < 8); const f = c[Math.floor(r() * c.length)]; if (f) { f.ids.push(id); f.left -= units(id); } else pool.push(id); }
    for (const id of pool) { const c = fill.filter((f) => f.left >= units(id) && f.left - units(id) !== 1); const f = c[Math.floor(r() * c.length)]; if (!f) break; f.ids.push(id); f.left -= units(id); }
    if (fill.some((f) => f.left)) continue;
    for (const f of fill) { let u = f.x; for (const id of f.ids) { out.push({ id, row: f.row, u }); u += units(id); } }
    return out;
  }
};

/* ---------- L'hôpital prêt à vivre ---------- */
export const build = (seed, plan = layout(seed)) => {
  const mods = [], byId = {}, nodes = {}, edges = [], places = [], doors = [];
  const node = (id, x, y) => { nodes[id] = [x, y]; return id; }, link = (a, b) => edges.push([a, b]);
  const rows = [0, 1, 2].map((r) => [["w" + r, 7]]); for (const r of [0, 1, 2]) node("w" + r, 7, r * PITCH + AXIS);
  for (const [i, q] of plan.entries()) {
    const M = MODULES[q.id], ox = q.u * U, oy = q.row * PITCH, id = M.pass ? "pass" + i : q.id, n = node("n" + i, ox + M.door, oy + AXIS); rows[q.row].push([n, ox + M.door]);
    const inst = { id, m: M, row: q.row, u: q.u, x: ox, y: oy, w: M.w, node: n, name: M.name }; mods.push(inst); byId[id] = inst;
    if (M.pass || q.id === "hall") { const up = node("u" + i, ox + M.door, oy - PITCH + AXIS); rows[q.row - 1].push([up, ox + M.door]); link(up, n); }
    const loc = (l) => ({ n, h: l.h, in: l.in.map(([x, y]) => [x + ox, y + oy]) }), W = ([x, y]) => [x + ox, y + oy], conv = (v) => (Array.isArray(v) ? v.map((z) => (z?.in ? loc(z) : W(z))) : v?.in ? loc(v) : v);
    for (const p of M.places) { const o = { ...p, mod: inst, id: id + inst.m.places.indexOf(p) }; for (const k of Object.keys(o)) if (o[k]?.in) o[k] = loc(o[k]); for (const k of ["bed", "sit", "mon"]) if (o[k]) o[k] = W(o[k]); if (o.tube != null) o.tube += ox; o.name ||= M.name; places.push(o); }
    inst.spots = Object.fromEntries(Object.entries(M.spots).map(([k, v]) => [k, conv(v)])); inst.seats = (M.seats || []).map((s) => ({ ...s, pos: W(s.pos), loc: loc(s.loc) })); inst.stands = (M.stands || []).map((s) => ({ ...s, pos: W(s.pos), loc: loc(s.loc) }));
    if (!M.open) doors.push({ ax: "x", x: ox + M.door, y: oy + D, w: M.dw, glass: M.dw > 16 || /urg/.test(q.id), mod: inst, o: 0 });
  }
  for (const row of rows) { row.sort((a, b) => a[1] - b[1]); for (let i = 1; i < row.length; i++) if (row[i][0] !== row[i - 1][0]) link(row[i - 1][0], row[i][0]); }
  // Dehors : la porte des ambulances au bout du couloir du haut, l'entrée au bout de celui du milieu.
  node("amb", -8, AXIS); link("amb", "w0"); node("out", -10, PITCH + AXIS); link("out", "w1"); node("outS", -10, 206); node("outF", -10, 262); link("out", "outS"); link("outS", "outF"); node("ruN", -5, -62); link("amb", "ruN");
  doors.push({ ax: "y", x: 0, y: AXIS, w: 17, glass: 1, o: 0 }, { ax: "y", x: 0, y: PITCH + AXIS, w: 17, glass: 1, o: 0 });
  const ids = Object.keys(nodes), idx = Object.fromEntries(ids.map((k, i) => [k, i])), n = ids.length, dist = new Float64Array(n * n).fill(1e9), nxt = new Int16Array(n * n).fill(-1);
  for (let i = 0; i < n; i++) { dist[i * n + i] = 0; nxt[i * n + i] = i; }
  for (const [a, b] of edges) { const i = idx[a], j = idx[b], d = Math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1]); dist[i * n + j] = dist[j * n + i] = d; nxt[i * n + j] = j; nxt[j * n + i] = i; }
  for (let m = 0; m < n; m++) for (let i = 0; i < n; i++) { const a = dist[i * n + m]; if (a > 1e8) continue; for (let j = 0; j < n; j++) if (a + dist[m * n + j] < dist[i * n + j]) { dist[i * n + j] = a + dist[m * n + j]; nxt[i * n + j] = nxt[i * n + m]; } }
  const seglen = (pts) => { let d = 0; for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return d; };
  const inlen = (l) => (l.il ??= Math.hypot(l.in[0][0] - nodes[l.n][0], l.in[0][1] - nodes[l.n][1]) + seglen(l.in));
  /** La longueur d'un trajet, sans le tracer : c'est elle que le moteur et Pouls utilisent. */
  const length = (a, b) => (a === b ? 0 : a.n === b.n ? local(a, b).len : inlen(a) + dist[idx[a.n] * n + idx[b.n]] + inlen(b));
  // Dans une même salle, on ne ressort pas : on repart du dernier point commun.
  const local = (a, b) => { let i = 0; while (i < a.in.length - 1 && i < b.in.length - 1 && a.in[i][0] === b.in[i][0] && a.in[i][1] === b.in[i][1]) i++; const pts = [...a.in.slice(Math.max(0, i ? i - 1 : 0)).reverse(), ...(i ? [] : [nodes[a.n]]), ...b.in.slice(i)]; return { pts, len: seglen(pts) }; };
  /** Le trajet, point par point ; hall : ceux qui sont dans un couloir, où chacun tient sa droite. */
  const route = (a, b) => {
    if (a === b) return { pts: [endOf(a)], hall: [false], len: 0 };
    if (a.n === b.n) { const q = local(a, b); return { pts: q.pts, hall: q.pts.map(() => false), len: q.len, n0: a.in.length - 1, n1: b.in.length }; }
    const mid = []; for (let i = idx[a.n], j = idx[b.n]; ; i = nxt[i * n + j]) { mid.push(nodes[ids[i]]); if (i === j) break; }
    const pts = [...a.in.slice().reverse(), ...mid, ...b.in]; return { pts, hall: pts.map((_, i) => i >= a.in.length && i < a.in.length + mid.length), len: seglen(pts), n0: a.in.length, n1: b.in.length };
  };
  const at = (nid, h, ...pts) => ({ n: nid, h, in: pts });
  const west = { amb: at("amb", E, [-8, AXIS]), street: at("outF", N, [-10, 262]), exit: at("outF", S, [-10, 262]), staff: at("ruN", N, [-5, -62]), corr: [[12, AXIS - 4.6], [34, AXIS - 4.6], [56, AXIS - 4.6]].map((q) => at("w0", E, q)) };
  const h = { seed, plan, mods, byId, nodes, places, doors, length, route, west, at, of: (k) => places.filter((p) => p.kind === k) };
  h.labels = mods.filter((m) => m.name).map((m) => ({ x: m.x + m.w / 2, y: m.y, text: m.name, col: m.m.col, mod: m }));
  h.plants = mods.filter((m) => !m.m.open && m.w === 60).map((m) => [m.x + 3, m.y + 63.4]).concat([[56, PITCH + 3], [3.5, PITCH * 2 - 2.6]]).map(([x, y]) => ({ x, y }));
  return h;
};
export const endOf = (l) => l.in[l.in.length - 1];
export const DIR = { N, S, E, O };
