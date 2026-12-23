// Les couloirs, tels qu'ils sont dans un vrai hôpital : des lignes de couleur au sol qui mènent aux services, des sièges, un chariot,
// un extincteur, une borne de gel, et, certains jours, des patients qui attendent sur un brancard le long du mur.
//
// Tout ce qui prend de la place se range contre le mur du fond (aucune porte n'y donne), à l'écart des portes où un brancard tourne.
// Rien ici ne touche au moteur : c'est du décor, et la vue fait passer tout le monde au large (serre).
import { buildPath } from "./chemins.js";
import { pansGalerie } from "./hopital.js";
const D = 46, PITCH = 72, AXIS = 59, S_ = Math.PI / 2, N = -S_, E = 0, O = Math.PI, max = Math.max, min = Math.min, abs = Math.abs;
const h1 = (v) => { const x = Math.sin(v * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Les pans de mur libres. a, b : d'où à où, le long du couloir ; v : le mur longe une galerie (1 : il est à l'ouest, 2 : à l'est), sinon un couloir de salles (au sud ; portes : celui du nord, avec les portes). */
const pansDe = (H, portes) => {
  const l = [], hall = H.byId.hall, ajoute = (X0, X1, trous, o) => { let u = X0; for (const [a, c] of trous.sort((a, c) => a[0] - c[0]).concat([[X1, X1]])) { if (min(a, X1) - u > 4) l.push({ a: u, b: min(a, X1), ...o }); u = max(u, c); } };
  for (const { k, q, x: bx, w: bw, y } of H.plan.rangs) {
    const mods = H.mods.filter((m) => m.k === k && m.row === q); if (!mods.length) continue; const trous = [];
    for (const m of mods) { if (m.m.open) trous.push([m.x - 2, m.x + m.w + 2]); for (const d of m.m.doors) { const c = m.x + d.x, p = portes ? d.w / 2 + 1.4 : d.w > 13 ? 14.5 : 8.5; trous.push([c - p, c + p]); } }
    if (!portes) { if (k === hall.k && q === hall.row - 1) trous.push([hall.x + hall.m.door - 15, hall.x + hall.m.door + 15]); for (const p of H.plants) if (abs(p.y - y - 67) < 5) trous.push([p.x - 5, p.x + 5]); }
    ajoute(bx + (portes ? (k ? 5 : 26) : k ? 15 : 26), bx + bw - (portes ? 6 : 15), trous, { mur: y + (portes ? D + .9 : PITCH - .9), r: k + "." + q });
  }
  for (const [k, g] of H.galeries.entries()) {
    // Là où un couloir débouche, un brancard tourne : rien le long du mur d'en face.
    const S = H.mods.filter((m) => m.v && m.x + D === g.x), virages = H.plan.rangs.filter((l) => abs(l.f - g.x) < 1 || abs(l.x - g.x - 26) < 1).map((l) => [l.y + AXIS - 25, l.y + AXIS + 25]); if (portes) { for (const m of S) ajoute(m.y, m.y + m.w, m.m.doors.map((d) => [m.y + d.x - d.w / 2 - 1.4, m.y + d.x + d.w / 2 + 1.4]), { mur: g.x + .9, v: 1, r: "a" + k }); continue; }
    for (const e of g.aile ? [0, 1] : [0]) for (const [a, b] of pansGalerie(H, g, e)) ajoute(a + (g.aile ? 6 : a === g.y0 ? 25 : 5), b - 6, (e ? S.flatMap((m) => m.m.doors.map((d) => { const p = d.w > 13 ? 14.5 : 8.5; return [m.y + d.x - p, m.y + d.x + p]; })) : []).concat(virages), { mur: e ? g.x + 25.1 : g.x + .9, v: e ? 2 : 1, g, r: "g" + k + "." + e + a });
  }
  return l;
};

/** Ce qui meuble les couloirs d'une garde. charge (0 à 1) : plus il y a de monde, plus on attend dans le couloir. */
export const meubler = (H, charge = 0) => {
  const g = H.seed, meubles = [], attente = [], sieges = [], blocs = []; let n = 0; const de = () => h1(g * 1.37 + ++n * 2.71), P = pansDe(H, false);
  // Un point le long du pan p, à d du mur ; un bloc : L le long du mur, R en profondeur.
  const en = (p, u, d) => (p.v ? [p.mur + (p.v > 1 ? -d : d), u] : [u, p.mur - d]), face = (p) => (p.v ? (p.v > 1 ? O : E) : N), bloc = (p, u, d, L, R) => { const [x, y] = en(p, u, d); blocs.push({ x, y, v: p.v, u, d, L, R, g: p.g ? (p.v > 1 ? "E" + p.g.k : p.g) : p.r }); }, pose = (m, p, u, d, o = {}) => { const [x, y] = en(p, u, d); meubles.push({ m, x, y, h: face(p), ...o }); };
  /* Les brancards d'abord : pas dans tous les hôpitaux, et côte à côte, près des urgences. */
  const urg = H.mods.filter((m) => /^(sas|urg|dechoc|radio|scan)/.test(m.sorte)), loin = (p) => { const [x, y] = en(p, (p.a + p.b) / 2, 4); return min(...urg.map((m) => Math.hypot(x - m.x - m.w / 2, y - m.y - 50))) + 24 * h1(g + p.a * .7); }, cap = { petit: 2, moyen: 4, grand: 6 }[H.taille] || 4;
  let reste = h1(g * 3.3) > .32 + .5 * charge ? 0 : max(1, Math.round(cap * (.4 + .6 * charge) * (.55 + .45 * h1(g * 5.1))));
  for (const p of [...P].sort((a, b) => loin(a) - loin(b))) while (reste > 0 && !p.v && p.b - p.a >= 23) { /* jamais dans une galerie : tout le monde y passe */
    const chaise = p.b - p.a >= 30 && de() < .8, u = p.a + 13, no = attente.length + 1, [x, y] = en(p, u, 3.7), h = p.v ? (de() < .7 ? S_ : N) : de() < .5 ? E : O; attente.push({ x, y, h, no, face: face(p), seed: h1(g + no * 7.7), ide: en(p, u - 12.4, 7.4), chaise: chaise ? en(p, u + 13.4, 3.4) : null }); bloc(p, u, 3.7, 7, 3.1);
    if (chaise) { pose("stool", p, u + 13.4, 3.4, { o: { hex: "#3E8FC4" } }); bloc(p, u + 13.4, 3, 0, 2.2); } p.a += chaise ? 30 : 23; reste--;
  }
  /* Le reste : un groupe par pan de mur, jamais deux fois le même de suite, et des murs laissés nus. */
  let avant = ""; for (const p of P) while (p.b - p.a > 6) {
    const w = p.b - p.a; if (de() < .3) { p.a += 14; continue; }
    const l = [["sieges", 18, p.v ? 6 : 3], ["fauteuils", 13, 1.6], ["soins", 8, 1.2], ["linge", 11, 1.2], ["repas", 8, .7], ["gel", 5, 1]].filter(([k, u]) => u <= w && k !== avant && !(k === "repas" && meubles.some((q) => q.m === "repas"))); if (!l.length) break; let t = de() * l.reduce((s, q) => s + q[2], 0); const [k, L] = l.find((q) => (t -= q[2]) <= 0) || l[0], u = p.a + L / 2; avant = k;
    if (k === "sieges") { pose("sieges3", p, u, 2.5); bloc(p, u, 2.4, 6, 2.3); for (const i of [-1, 1]) sieges.push({ pos: en(p, u + 5.5 * i, 2.9), h: face(p), u: de() }); }
    else if (k === "fauteuils") for (const i of [-1, 1]) { pose("wheelchair", p, u + 3.2 * i, 4.4, { nb: 2 }); bloc(p, u + 3.2 * i, 3.9, 0, 3.1); }
    else if (k === "soins") { pose("cart", p, u, 3); bloc(p, u, 3, 0, 2.8); }
    else if (k === "linge") { pose("sacs", p, u, 2.6); bloc(p, u, 2.5, 2.5, 2.2); }
    else if (k === "repas") { pose("repas", p, u, 2.7); bloc(p, u, 2.6, .6, 2.4); }
    else { pose("gelpied", p, u, 1.8); bloc(p, u, 1.8, 0, 1.7); }
    p.a += L + 3 + 12 * de();
  }
  /* Au mur des portes : plat, donc hors du passage. Un extincteur tous les quinze mètres, du gel près d'une porte sur trois, un tableau. */
  let ext = "", xe = -1e9, tb = 0; for (const { a, b, mur, v, r } of pansDe(H, true)) { const pose = (m, u) => meubles.push(v ? { m, x: mur, y: u, h: E } : { m, x: u, y: mur, h: S_ });
    if (r !== ext) { ext = r; xe = -1e9; tb = 0; } let u = a + 1.6; if (de() < .35) { pose("gelmur", u); u += 3; }
    if (a - xe > 150 && b - u > 3) { pose("extincteur", u + .8); xe = a; u += 4; } if (b - u > 12 && !tb && de() < .6) { pose("affichage", (u + b) / 2); tb = 1; }
  }
  return { meubles, attente, sieges, blocs, large: passage(H, blocs) };
};
/** Où passer : le point (x, y), poussé vers le milieu du couloir quand un meuble dépasse du mur. r : sa demi-largeur, rx : sa demi-longueur, pente : combien
    de côté par pas en avant (on s'écarte avant, on revient après) ; dx, dy : où l'on va (dans une galerie, qui ne fait que la traverser ne s'écarte pas). */
const passage = (H, blocs) => {
  const rangs = new Map(); for (const b of blocs) { const k = b.g; (rangs.get(k) || rangs.set(k, []).get(k)).push([b.u - b.L - b.R, b.u + b.L + b.R, PITCH - D - .9 - b.d - b.R]); } for (const l of rangs.values()) l.sort((a, b) => a[0] - b[0]);
  // De combien il faut reculer, pour qui est à v du mur d'en face.
  const recul = (l, u, v, r, rx, pente) => { let w = v; const P = 9 / pente; for (const [a, b, f] of l) { if (a - rx - u > P) break; const d = max(a - rx - u, u - b - rx, 0); if (d < P) w = min(w, f - r + d * pente); } return v - w; };
  /* Le mur du sud et celui de l'est sont entre nous et le couloir : qui les longe a les jambes cachées, on le croirait dans le mur. À pied, on s'en tient loin.
     v : la distance au mur d'en face ; on resserre la moitié sud vers le milieu, sans que deux files se touchent. */
  const vu = (v) => { const u = max(0, min(1, (v - 7) / 11)); return -3.4 * u * u * (3 - 2 * u); };
  return (x, y, { r = 2.8, rx = r, pente = .9, dx = 0, dy = 0, voie = 0 } = {}) => {
    const G = H.galeries.find((g) => x > g.x && x < g.x + 26 && y > g.y0 && y < g.y1);
    // voie : un brancard. L'écart se mesure à sa file ; en face, on se serre de la moitié.
    const pas = (l, u, v) => { if (!voie) return -recul(l, u, v, r, rx, pente); const e = recul(l, u, voie, r, rx, pente); return v > 13 ? min(0, voie - e - v) : -.45 * e * max(0, min(1, (13 - v) / 4)); };
    if (G) { const l = rangs.get(G), e = rangs.get("E" + G.k), t = Math.hypot(dx, dy); if (!t || (voie && !l && !e)) return [x, y]; const k = max(0, min(1, (abs(dy) / t - .4) / .5)); if (!voie) x += vu(x - G.x) * k; return [x + ((e ? pas(e, y, x - G.x) : 0) - (l ? pas(l, y, 26 - (x - G.x)) : 0)) * k, y]; }
    const R = x > 2 && H.plan.rangs.find((q) => x >= q.x && x <= q.f && y >= q.y + D && y < q.y + PITCH), l = R && rangs.get(R.k + "." + R.q); if (R && !voie) { const t = Math.hypot(dx, dy); if (t) y += vu(y - R.y - D) * max(0, min(1, (abs(dx) / t - .4) / .5)) * max(0, min(1, (R.f - x) / 14)) * max(0, min(1, R.k ? (x - R.x) / 14 : 1)); } return l ? [x, y + pas(l, x, y - R.y - D)] : [x, y];
  };
};

/* ---------- Au sol ---------- */
export const TEINTES = { rouge: "#E5686B", bleu: "#4C93D9", vert: "#55B98C" };
/** Les virages, adoucis : chaque angle est coupé deux fois, jamais à plus d'une unité ; de tout près la courbe reste une courbe. */
const adoucir = (l) => { for (let k = 0; k < 2; k++) l = l.flatMap((q, i) => { const a = l[i - 1], b = l[i + 1]; if (!a || !b) return [q]; const u = [a[0] - q[0], a[1] - q[1]], v = [b[0] - q[0], b[1] - q[1]], m = Math.hypot(...u), n = Math.hypot(...v); if (!m || !n || Math.abs(u[0] * v[1] - u[1] * v[0]) < .02 * m * n) return [q];
  const c = Math.min(.25, 1 / m), d = Math.min(.25, 1 / n); return [[q[0] + u[0] * c, q[1] + u[1] * c], [q[0] + v[0] * d, q[1] + v[1] * d]]; }); return l; };
/** Les lignes à suivre depuis l'entrée : une couleur par destination, jusqu'à la porte. [{ col, pts }] */
export const guides = (H) => {
  if (H.guides_) return H.guides_; const hall = H.byId.hall, dep = { n: hall.node, h: 0, m: null, in: [[hall.x + hall.m.door, hall.y + AXIS]] }, vers = (re) => H.mods.filter((m) => re.test(m.sorte) && !m.m.open).sort((a, b) => H.length(dep, porte(a)) - H.length(dep, porte(b)))[0], porte = (m) => ({ n: m.node, h: N, m: m.id, in: [m.glo(m.m.door, D + 3.4)] }), l = [];
  for (const [col, re, k] of [["rouge", /^(urg|box|dechoc|sauv)/, -1.5], ["bleu", /^(radio|scan|irm|echo)/, 0], ["vert", /^(med|chir|geria|cardio|consult|mater)/, 1.5]]) { const m = vers(re); if (!m) continue; const P = buildPath(H, { from: dep, to: porte(m) }, k, 5); if (P.len > 20) l.push({ col, pts: adoucir(P.p) }); } return (H.guides_ = l);
};
