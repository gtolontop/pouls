// Le chemin que l'on voit : la ligne brisée du moteur, décalée vers la droite dans les couloirs (chacun tient sa droite), puis
// arrondie aux angles. Et la manœuvre d'un brancard, poussé côté pieds : on le tire hors de sa place, on le tourne dans le
// couloir, on le pousse la tête la première, on le tourne devant la porte, et on l'y pousse droit.
import { endOf } from "./hopital.js";
/** Math.hypot, au bit près, sans son appel : une image en demande des dizaines de milliers. */
export const hyp = (x, y) => { let a = Math.abs(x), b = Math.abs(y); if (a < b) { const c = a; a = b; b = c; } if (a === 0) return 0; b /= a; return Math.sqrt(1 + b * b) * a; };
const min = Math.min, clamp = (v, a, b) => Math.max(a, min(b, v));

const measure = (P) => { P.c = [0]; for (let i = 1; i < P.p.length; i++) P.c.push(P.c[i - 1] + hyp(P.p[i][0] - P.p[i - 1][0], P.p[i][1] - P.p[i - 1][1])); P.len = P.c[P.c.length - 1]; return P; };

/** mv : { from, to } ; lane : l'écart à l'axe du couloir ; rr : le rayon des virages ; back : on finit en marche arrière. */
export const buildPath = (H, mv, lane, rr, back = false) => {
  // Au comptoir, on entre par la file et on en ressort par le côté : personne ne remonte le courant. (Le moteur, lui, compte toujours le même trajet.)
  { const h = H.byId?.hall, x = h && mv.from !== mv.to && (mv.from === h.spots.desk ? 13 : mv.from === h.spots.desk2 ? 24.6 : 0); if (x) { const e = h.glo(29.6, 47); mv = { ...mv, from: { ...mv.from, in: [e, e, h.glo(29.6, 26.5), h.glo(x, 25.2), endOf(mv.from)] } }; } }
  const r = H.route(mv.from, mv.to), P = [], F = [];
  for (let i = 0; i < r.pts.length; i++) if (!i || hyp(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]) > .05) { P.push(r.pts[i]); F.push(r.hall[i]); } else F[F.length - 1] ||= r.hall[i];
  if (P.length < 2) return measure({ p: [P[0] || endOf(mv.to)], b: [0] });
  const seg = []; let last = -1;
  for (let i = 1; i < P.length; i++) { const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], l = hyp(dx, dy), hall = F[i] && F[i - 1]; if (hall) last = i - 1; seg.push({ x: dx / l, y: dy / l, l, k: hall ? lane : 0, a: P[i - 1], b: P[i] }); }
  seg.forEach((s, i) => { s.back = back && i > last ? 1 : 0; });
  const off = (s, q) => [q[0] - s.y * s.k, q[1] + s.x * s.k], Q = [off(seg[0], seg[0].a)], B = [seg[0].back];
  for (let i = 1; i < seg.length; i++) {
    const a = seg[i - 1], b = seg[i], cr = a.x * b.y - a.y * b.x, A = off(a, a.b), C = off(b, b.a);
    if (Math.abs(cr) > .2) { const u = ((C[0] - A[0]) * b.y - (C[1] - A[1]) * b.x) / cr; Q.push([A[0] + a.x * u, A[1] + a.y * u]); B.push(b.back); }
    else { Q.push(A); B.push(b.back); if (hyp(A[0] - C[0], A[1] - C[1]) > .5) { const m = min(7, b.l * .5); Q.push([C[0] + b.x * m, C[1] + b.y * m]); B.push(b.back); } }
  }
  const z = seg[seg.length - 1]; Q.push(off(z, z.b)); B.push(z.back);
  const p = [Q[0]], bk = [B[0]];
  for (let i = 1; i < Q.length - 1; i++) {
    const [ax, ay] = Q[i - 1], [x, y] = Q[i], [bx, by] = Q[i + 1], la = hyp(ax - x, ay - y) || 1, lb = hyp(bx - x, by - y) || 1, m = min(rr, la * .48, lb * .48), sx = x + (ax - x) / la * m, sy = y + (ay - y) / la * m, ex = x + (bx - x) / lb * m, ey = y + (by - y) / lb * m;
    for (let k = 0; k <= 6; k++) { const u = k / 6, v = 1 - u; p.push([v * v * sx + 2 * u * v * x + u * u * ex, v * v * sy + 2 * u * v * y + u * u * ey]); bk.push(k < 3 ? B[i - 1] : B[i]); }
  }
  p.push(Q[Q.length - 1]); bk.push(B[B.length - 1]); return measure({ p, b: bk });
};
/** Un brancard arrêté en travers du chemin : on en fait le tour, par le bout libre. B : { x, y, h (les pieds), bout (1 : par les pieds, -1 : par la tête) }. */
export const contourner = (P, B) => {
  const A = 11.2, G = 4.9; let mieux = false; for (const b of B) {
    const ux = Math.cos(b.h), uy = Math.sin(b.h), loc = ([x, y]) => [(x - b.x) * ux + (y - b.y) * uy, (x - b.x) * uy - (y - b.y) * ux], monde = (f, g) => [b.x + ux * f + uy * g, b.y + uy * f - ux * g], dans = ([f, g]) => Math.abs(f) < A - .1 && Math.abs(g) < G - .1;
    for (let i = 1; i < P.p.length; i++) {
      const p = loc(P.p[i - 1]), q = loc(P.p[i]); if (dans(p) || dans(q)) continue; let u0 = 0, u1 = 1; for (const [k, m] of [[0, A - .1], [1, G - .1]]) { const d = q[k] - p[k]; if (Math.abs(d) < 1e-6) { if (Math.abs(p[k]) >= m) u1 = -1; continue; } const s = (-m - p[k]) / d, t = (m - p[k]) / d; u0 = Math.max(u0, min(s, t)); u1 = min(u1, Math.max(s, t)); } if (u1 - u0 < .02) continue;
      const F = b.bout * A, l = []; if (Math.abs(p[1]) < Math.abs(q[1]) || p[1] * q[1] < 0 || p[0] * b.bout < A) { if (p[0] * b.bout < A) l.push([F, Math.sign(p[1] || 1) * G]); } if (q[0] * b.bout < A) { const g = Math.sign(q[1] || 1) * G; if (!l.length || l[0][1] !== g) l.push([F, g]); } if (!l.length) continue;
      P.p.splice(i, 0, ...l.map(([f, g]) => monde(f, g))); P.b.splice(i, 0, ...l.map(() => P.b[i - 1])); i += l.length; mieux = true;
    }
  }
  return mieux ? measure(P) : P;
};
/** À s unités du départ : [x, y, dx, dy, en arrière]. */
export const locate = (P, s) => {
  if (P.p.length < 2) return [P.p[0][0], P.p[0][1], 0, 0, 0];
  s = clamp(s, 0, P.len); let i = P.i || 1; if (P.c[i - 1] > s) i = 1; while (i < P.p.length - 1 && P.c[i] < s) i++; P.i = i;
  const a = P.p[i - 1], b = P.p[i], l = P.c[i] - P.c[i - 1] || 1e-6, u = (s - P.c[i - 1]) / l; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, (b[0] - a[0]) / l, (b[1] - a[1]) / l, P.b[i]];
};
/** Le cap d'un marcheur : il regarde un peu devant lui, et prend son virage au lieu de pivoter à l'angle. */
export const capMarche = (P, s) => { const i = P.i; let x = 0, y = 0; for (let k = -2; k <= 4; k++) { const q = locate(P, clamp(s + k * 1.5, .01, P.len - .01)), g = 4 - Math.abs(k - 1); x += q[2] * g; y += q[3] * g; } P.i = i; return Math.atan2(y, x); };
/** On ne part pas à pleine vitesse, on ne s'arrête pas net : u et le résultat vont de 0 à 1, r est la part du temps passée à accélérer. */
export const allure = (u, r) => { const v = 1 / (1 - r); return u < r ? v * u * u / (2 * r) : u > 1 - r ? 1 - v * (1 - u) ** 2 / (2 * r) : v * (u - r / 2); };
/** Le cap d'un brancard : la moyenne de ce qu'il vient de faire et de ce qu'il va faire. Il pivote en roulant. */
export const headAlong = (P, s) => { let x = 0, y = 0; for (let k = -2; k <= 2; k++) { const q = locate(P, clamp(s + k * 3.4, .01, P.len - .01)), g = (q[4] ? -1 : 1) * (1 + .02 * k); x += q[2] * g; y += q[3] * g; } return Math.atan2(y, x); };

/* ---------- La manœuvre d'un brancard ----------
   Une suite de poses { x, y, h (le côté des pieds), r (on le tire) } et ce que chacune coûte de temps : tourner sur place compte
   comme rouler. avant : les points par lesquels il sort d'une ambulance. */
const PI = Math.PI, TOUR = 13, QUAI = 3.5, wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
export const manoeuvre = (H, mv, lane, avant = null) => {
  const r = H.route(mv.from, mv.to), Z = { p: [], h: [], b: [], c: [] }; let len = 0;
  const add = (x, y, h, b = 0) => { const n = Z.p.length; if (n) { const [a, c] = Z.p[n - 1], d = hyp(x - a, y - c), g = Math.abs(wrap(h - Z.h[n - 1])); if (d < .02 && g < .01) return; len += Math.max(d, g / (PI / 2) * TOUR); } Z.p.push([x, y]); Z.h.push(h); Z.b.push(b); Z.c.push(len); };
  const tourner = (h) => { const n = Z.p.length - 1, h0 = Z.h[n], g = wrap(h - h0); if (Math.abs(g) < .02) return; for (let k = 1; k <= 8; k++) { const u = k / 8; add(...Z.p[n], h0 + g * u * u * (3 - 2 * u)); } };
  // Un bout de ligne droite : tiré (les pieds devant) en sortant, poussé (la tête devant) ensuite.
  const droit = (a, b, tire) => { const dx = b[0] - a[0], dy = b[1] - a[1]; if (hyp(dx, dy) < .3) return; const h = Math.atan2(dy, dx) + (tire ? 0 : PI); if (!Z.p.length) add(a[0], a[1], h, tire ? 1 : 0); else tourner(h); add(b[0], b[1], h, tire ? 1 : 0); };
  const mid = []; r.pts.forEach((q, i) => { if (i >= r.n0 && i < r.pts.length - r.n1) mid.push(q); }); const dedans = (q, l = null) => (q[0] < 0 ? q : l?.v ? [q[0] - QUAI, q[1]] : [q[0], q[1] - QUAI]);      // v : une salle posée en travers, sa porte est à l'ouest du couloir
  if (avant) { for (let i = 1; i < avant.length; i++) droit(avant[i - 1], avant[i], true); }
  else { const s = [...mv.from.in].reverse(); for (let i = 1; i < s.length; i++) droit(s[i - 1], s[i], true); droit(s[s.length - 1], dedans(mid[0], mv.from), true); }
  // Le couloir : les points alignés n'en font qu'un, chacun tient sa droite, les angles sont arrondis.
  const L = [...(avant ? [avant[avant.length - 1]] : []), ...mid].filter((q, i, l) => !i || hyp(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) > .3); const M = L.filter((q, i) => !i || i === L.length - 1 || Math.abs((q[0] - L[i - 1][0]) * (L[i + 1][1] - q[1]) - (q[1] - L[i - 1][1]) * (L[i + 1][0] - q[0])) > .01);
  if (M.length > 1) {
    const S = M.slice(1).map((q, i) => { const x = q[0] - M[i][0], y = q[1] - M[i][1], l = hyp(x, y); return { x: x / l, y: y / l, l, a: M[i], b: q }; }), n = S.length, dec = (s, q, k) => [q[0] - s.y * k, q[1] + s.x * k], Q = [];
    for (let i = 1; i < n; i++) { const a = S[i - 1], b = S[i], cr = a.x * b.y - a.y * b.x, A = dec(a, a.b, lane), C = dec(b, b.a, lane), u = Math.abs(cr) > .2 ? ((C[0] - A[0]) * b.y - (C[1] - A[1]) * b.x) / cr : 0; Q.push([A[0] + a.x * u, A[1] + a.y * u]); }
    const d0 = Z.p.length ? Z.p[Z.p.length - 1] : dedans(M[0], mv.from), d1 = dedans(M[M.length - 1], mv.to), cap = (s) => Math.atan2(s.y, s.x) + PI;
    if (!Z.p.length) add(d0[0], d0[1], cap(S[0])); else tourner(cap(S[0]));
    for (let i = 0; i < n; i++) {
      const s = S[i], h = cap(s), pre = i ? 10 : 0, post = i < n - 1 ? 10 : 0, k = min(16, s.l * .4);
      if (!i && (s.l > 26 || post)) add(...dec(s, [s.a[0] + s.x * k, s.a[1] + s.y * k], lane), h);
      if (i === n - 1) { if (s.l > 26 || pre) add(...dec(s, [s.b[0] - s.x * k, s.b[1] - s.y * k], lane), h); add(d1[0], d1[1], h); }
      else { const b = S[i + 1], q = Q[i], m = min(10, s.l * .45, b.l * .45), g = wrap(cap(b) - h), A = [q[0] - s.x * m, q[1] - s.y * m], C = [q[0] + b.x * m, q[1] + b.y * m]; for (let j = 0; j <= 10; j++) { const u = j / 10, v = 1 - u; add(v * v * A[0] + 2 * u * v * q[0] + u * u * C[0], v * v * A[1] + 2 * u * v * q[1] + u * u * C[1], h + g * u); } }
    }
  }
  { const e = mv.to.in; let a = Z.p[Z.p.length - 1] || dedans(mid[0], mv.from); for (const q of e) { droit(a, q, false); a = q; } }
  if (!Z.p.length) add(...endOf(mv.to), mv.to.h); Z.len = len; return lisser(Z);
};
// Quatre roues folles : un brancard tourne en roulant. On fond les pivots dans l'avancée, le cap plus largement que la position, puis on
// compte le temps d'après celui qui pousse : au bout du brancard, il parcourt plus de chemin que le milieu.
const PAS = .8, lisser = (Z) => {
  if (Z.p.length < 2 || Z.len < 2) return Z; const n = Math.ceil(Z.len / PAS), P = []; let h = Z.h[0];
  for (let i = 0; i <= n; i++) { const q = poseA(Z, Z.len * i / n); h += wrap(q[2] - h); P.push([q[0], q[1], h, q[3]]); }
  const flou = (j, r) => P.map((_, i) => { const m = min(r, i, n - i); let a = 0, w = 0; for (let k = -m; k <= m; k++) { const g = 1 + Math.cos(PI * k / (m + 1)); a += P[i + k][j] * g; w += g; } return a / w; }), X = flou(0, 6), Y = flou(1, 6);
  // Les roues du milieu ne dérapent pas : là où il avance, il pointe où il va. Il se met en biais pour changer de file, au lieu de glisser de côté.
  { const K = flou(2, 19), D = K.map((k, i) => { const j = min(n, i + 2), m = Math.max(0, i - 2), x = X[j] - X[m], y = Y[j] - Y[m], l = hyp(x, y); if (l < .6) return 0; const e = wrap(Math.atan2(y, x) + (P[i][3] ? 0 : PI) - k); return Math.abs(e) > 1 ? 0 : clamp(.7 * e, -.3, .3) * min(1, l / 2.4); }); for (let i = 0; i <= n; i++) P[i][2] = K[i] + D[i] * min(1, i / 8, (n - i) / 8); }
  const H = flou(2, 9), O = { p: [], h: H, b: [], c: [0], len: 0 };
  for (let i = 0; i <= n; i++) { O.p.push([X[i], Y[i]]); O.b.push(P[i][3]); if (i) { const d = hyp(X[i] - X[i - 1], Y[i] - Y[i - 1]), e = hyp(X[i] + 12.4 * Math.cos(H[i]) - X[i - 1] - 12.4 * Math.cos(H[i - 1]), Y[i] + 12.4 * Math.sin(H[i]) - Y[i - 1] - 12.4 * Math.sin(H[i - 1])); O.len += Math.max(d, e * .8, 1e-4); O.c.push(O.len); } }
  return O;
};
/** Sa pose après s de chemin : [x, y, cap, on le tire]. */
export const poseA = (Z, s) => { s = clamp(s, 0, Z.len); let i = 1; while (i < Z.p.length - 1 && Z.c[i] < s) i++; if (Z.p.length < 2) return [...Z.p[0], Z.h[0], 0]; const l = Z.c[i] - Z.c[i - 1] || 1e-6, u = clamp((s - Z.c[i - 1]) / l, 0, 1), [a, b] = Z.p[i - 1], [c, d] = Z.p[i]; return [a + (c - a) * u, b + (d - b) * u, Z.h[i - 1] + wrap(Z.h[i] - Z.h[i - 1]) * u, Z.b[i]]; };
