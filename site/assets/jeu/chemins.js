// Le chemin que l'on voit : la ligne brisée du moteur, décalée vers la droite dans les couloirs (chacun tient sa droite), puis
// arrondie aux angles. Et le cap d'un brancard, qui entre dans une chambre en marche arrière.
import { endOf } from "./hopital.js";
const hyp = Math.hypot, min = Math.min, clamp = (v, a, b) => Math.max(a, min(b, v));

const measure = (P) => { P.c = [0]; for (let i = 1; i < P.p.length; i++) P.c.push(P.c[i - 1] + hyp(P.p[i][0] - P.p[i - 1][0], P.p[i][1] - P.p[i - 1][1])); P.len = P.c[P.c.length - 1]; return P; };

/** mv : { from, to } ; lane : l'écart à l'axe du couloir ; rr : le rayon des virages ; back : on finit en marche arrière. */
export const buildPath = (H, mv, lane, rr, back = false) => {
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
/** Ajoute un début au chemin. */
export const prepend = (P, pts) => { P.p.unshift(...pts); P.b.unshift(...pts.map(() => 0)); return measure(P); };
/** À s unités du départ : [x, y, dx, dy, en arrière]. */
export const locate = (P, s) => {
  if (P.p.length < 2) return [P.p[0][0], P.p[0][1], 0, 0, 0];
  s = clamp(s, 0, P.len); let i = P.i || 1; if (P.c[i - 1] > s) i = 1; while (i < P.p.length - 1 && P.c[i] < s) i++; P.i = i;
  const a = P.p[i - 1], b = P.p[i], l = P.c[i] - P.c[i - 1] || 1e-6, u = (s - P.c[i - 1]) / l; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, (b[0] - a[0]) / l, (b[1] - a[1]) / l, P.b[i]];
};
/** Le cap d'un brancard : la moyenne de ce qu'il vient de faire et de ce qu'il va faire. Il pivote en roulant. */
export const headAlong = (P, s) => { let x = 0, y = 0; for (let k = -2; k <= 2; k++) { const q = locate(P, clamp(s + k * 3.4, .01, P.len - .01)), g = (q[4] ? -1 : 1) * (1 + .02 * k); x += q[2] * g; y += q[3] * g; } return Math.atan2(y, x); };
