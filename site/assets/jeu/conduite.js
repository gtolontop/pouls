// Conduire : la route qu'un vrai véhicule peut suivre, et comment il la suit. Rien ici ne connaît la ville ni la garde.
//
// Une piste est le chemin de l'ESSIEU ARRIÈRE, le seul point d'une voiture qui ne glisse jamais de côté. Le cap de la voiture est la tangente de la
// piste, son braquage la courbure : atan(empattement × courbure). La courbure est continue (on tourne le volant, il ne saute pas), si bien que
// l'avant sort large et l'arrière coupe, comme en vrai, sans qu'on ait rien à truquer.
const { min, max, abs, hypot: hyp, cos, sin, tan, atan, atan2, sqrt, ceil, PI } = Math, clamp = (v, a, b) => max(a, min(b, v)), doux = (u) => u * u * (3 - 2 * u);
const PAS = 2;      // un point tous les 20 cm

/** Un gabarit. a : de l'origine du modèle à l'essieu arrière ; e : l'empattement ; av, ar : de l'essieu arrière aux pare-chocs ; w : demi-largeur ; acc, dec : ce que son
    conducteur demande en temps normal (10 unités/s² = 1 m/s²) ; rou, tan : ce que la caisse prend de roulis et de tangage. */
export const GABARIT = {
  car: { a: 12.4, e: 24.6, L: 20.6, w: 9, v: 64, acc: 24, dec: 24, rou: .00105, tan: .00085, h: 4 },
  bus: { a: 23, e: 47, L: 40, w: 11.8, v: 54, acc: 13, dec: 17, rou: .0008, tan: .0007, h: 6 },
  cycliste: { a: 5, e: 10, L: 8, w: 2.6, v: 34, acc: 14, dec: 20, rou: 0, tan: 0, h: 3, lat: 9.5 },
  secours: { a: 18, e: 36.8, L: 30, w: 10.8, v: 92, acc: 24, dec: 26, rou: .0009, tan: .0008, h: 5 },
}; for (const g of Object.values(GABARIT)) { g.av = g.a + g.L; g.ar = g.L - g.a; }
/** Celui d'une ambulance : ses essieux se lisent dans son modèle. */
const parModele = new Map(); export const gabaritDe = (model, os) => { let g = parModele.get(model); if (!g) { const s = GABARIT.secours, a = os?.[2] ? -os[2][1] : s.a, e = os?.[2] ? os[1][1] - os[2][1] : s.e; parModele.set(model, (g = { ...s, a, e, av: a + s.L, ar: s.L - a })); } return g; };

/* ---------- La piste ---------- */
/** Un virage d'angle f : le volant se tourne sur l longueurs, se tient au rayon r, se redresse. T : ce qu'il prend sur chaque ligne droite. */
const virages = new Map(), virage = (f, r, l) => {
  const cle = `${round4(f)},${round4(r)},${round4(l)}`; let v = virages.get(cle); if (v) return v;
  const a = abs(f); let arc = a * r - l, k = 1 / r; if (arc < 0) { arc = 0; k = a / l; } const L = 2 * l + arc, n = ceil(L / .5), d = L / n, g = Math.sign(f), P = [[0, 0, 0, 0, 0]]; let x = 0, y = 0, h = 0;
  for (let i = 0; i < n; i++) { const s = (i + .5) * d, q = k * (s < l ? doux(s / l) : s > L - l ? doux((L - s) / l) : 1), e = (i + 1) * d; h += q * d / 2; x += cos(h) * d; y += sin(h) * d; h += q * d / 2; P.push([x, y * g, h * g, g * k * (e < l ? doux(e / l) : e > L - l ? doux((L - e) / l) : 1), e]); }
  for (const p of P) p[2] *= a / h; if (virages.size > 400) virages.clear(); virages.set(cle, (v = { P, L, T: x - y / tan(a) })); return v;
}, round4 = (v) => Math.round(v * 1e4);
/** La piste qui passe par des points, [x, y, rayon, longueur de volant]. Si la place manque entre deux virages, ils se resserrent ; rmin dit jusqu'où. */
export const piste = (P, r0 = 32, l0 = 18, lat = 27) => {
  const n = P.length, D = [], F = P.map(() => 0), q = P.map((p) => [p[2] || r0, p[3] || l0]), V = P.map(() => null); for (let i = 0; i < n - 1; i++) D.push([P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]]);
  const lg = D.map((d) => hyp(...d)), cap = D.map((d) => atan2(d[1], d[0])); for (let i = 1; i < n - 1; i++) F[i] = atan2(sin(cap[i] - cap[i - 1]), cos(cap[i] - cap[i - 1])); const fait = (i) => { V[i] = abs(F[i]) > 1e-4 ? virage(F[i], ...q[i]) : { P: [], L: 0, T: 0 }; };
  for (let i = 1; i < n - 1; i++) fait(i); for (let k = 0; k < 60; k++) { let bon = true; for (let i = 0; i < n - 1; i++) if ((V[i]?.T || 0) + (V[i + 1]?.T || 0) > lg[i] + .01) { bon = false; for (const j of [i, i + 1]) if (V[j]) { q[j] = q[j].map((v) => v * .97); fait(j); } } if (bon) break; }
  // Des points serrés, puis un tous les PAS.
  const X = [P[0][0]], Y = [P[0][1]], H = [cap[0]], K = [0], S = [0], met = (x, y, h, k, s) => { if (s - S[S.length - 1] < 1e-6) return; X.push(x); Y.push(y); H.push(h); K.push(k); S.push(s); }, coudes = []; let s = 0, h = cap[0];
  for (let i = 0; i < n - 1; i++) {
    const a = V[i]?.T || 0, b = V[i + 1]?.T || 0, d = lg[i] - a - b, u = [cos(cap[i]), sin(cap[i])]; if (d > 0) { s += d; met(P[i][0] + u[0] * (a + d), P[i][1] + u[1] * (a + d), h, 0, s); }
    const v = V[i + 1]; if (v?.L) { const x0 = P[i + 1][0] - u[0] * v.T, y0 = P[i + 1][1] - u[1] * v.T; for (const p of v.P) met(x0 + p[0] * u[0] - p[1] * u[1], y0 + p[0] * u[1] + p[1] * u[0], h + p[2], p[3], s + p[4]); coudes.push({ s0: s, s1: s + v.L, g: Math.sign(F[i + 1]), f: abs(F[i + 1]) }); s += v.L; h += F[i + 1]; }
  }
  const N = max(1, ceil(s / PAS)), pas = s / N, pts = [], ab = [], R = new Float64Array((N + 1) * 5); for (let i = 0, j = 0; i <= N; i++) { const u = i === N ? s : i * pas; while (j < S.length - 2 && S[j + 1] < u) j++; const w = S.length > 1 ? clamp((u - S[j]) / (S[j + 1] - S[j]), 0, 1) : 0, m = (T) => T[j] + ((T[j + 1] ?? T[j]) - T[j]) * w; R.set([m(X), m(Y), m(H), m(K), 1e3], i * 5); pts.push([R[i * 5], R[i * 5 + 1]]); ab.push(u); }
  // L'allure : lente avant le virage, libre après. On freine avant d'y entrer, pas dedans.
  for (let i = N; i >= 0; i--) { const o = i * 5, k = abs(R[o + 3]); R[o + 4] = min(sqrt(lat / max(k, 1e-5)), i < N ? sqrt(R[o + 9] ** 2 + 2 * 20 * pas) : 1e3); }
  return { pts, s: ab, len: s, R, N, pas, coudes, rmin: min(1e3, ...q.slice(1, -1).filter((_, i) => V[i + 1].L).map((v) => v[0])) };
};
const O = [0, 0, 0, 0, 0];
/** Où l'on est à l'abscisse u : x, y, cap, courbure, allure permise. Au-delà des bouts, tout droit. Le tableau rendu resservira. */
export const sur = (C, u) => {
  const { R, N, pas, len } = C, v = clamp(u, 0, len), i = min(N - 1, Math.floor(v / pas)), o = i * 5, d = v - i * pas, w = d / pas, k = (R[o + 7] - R[o + 2]) / pas, h = R[o + 2] + k * d / 2; O[2] = R[o + 2] + k * d; O[3] = u === v ? R[o + 3] + (R[o + 8] - R[o + 3]) * w : 0; O[4] = R[o + 4] + (R[o + 9] - R[o + 4]) * w;
  O[0] = R[o] + cos(h) * d; O[1] = R[o + 1] + sin(h) * d; if (u !== v) { O[0] += cos(O[2]) * (u - v); O[1] += sin(O[2]) * (u - v); } return O;
};

/* ---------- Le véhicule sur sa piste ---------- */
/** Pose c (essieu arrière à l'abscisse s, écarté de lat vers sa droite, lp la pente de cet écart, lc sa courbure) ; ar : il recule. */
export const poser = (c, C, s, G, ar = false) => {
  const p = sur(C, s), h = p[2], q = c.lat || 0, u = 1 - p[3] * q, x = p[0] - sin(h) * q, y = p[1] + cos(h) * q, cap = h + (c.lp ? atan(c.lp / u) : 0), k = (p[3] + (c.lc || 0)) / u; c.k = ar ? -k : k; c.h = ar ? cap + PI : cap; if (c.h > PI) c.h -= 2 * PI; else if (c.h < -PI) c.h += 2 * PI; c.x = x + cos(c.h) * G.a; c.y = y + sin(c.h) * G.a; c.br = atan(G.e * c.k); return c;
};
/** On se déporte en roulant, jamais à l'arrêt : un petit coup de volant, puis l'autre. vers : l'écart voulu ; ds : ce qu'on vient d'avancer. */
export const ecarter = (c, vers, ds) => { c.lp ??= 0; for (let r = ds; r > 0; r -= 1) { const d = min(1, r), k = clamp(.0018 * (vers - c.lat) - .085 * c.lp, -.009, .009); c.lc = (c.lc || 0) + clamp(k - (c.lc || 0), -.0012 * d, .0012 * d); c.lp += c.lc * d; c.lat += c.lp * d; } if (abs(c.lat - vers) < .003 && abs(c.lp) < 2e-4) { c.lat = vers; c.lp = c.lc = 0; } };
/** L'accélération que choisit un conducteur prudent (IDM) : va libre, serre devant un autre de moitié moins vite, s'arrête net sur une ligne. */
export const allure = (G, v, v0, ligne, ecart, va) => {
  let a = v < v0 ? G.acc * (1 - (v / max(v0, 1)) ** 4) : max(-70, (v0 - v) * 7);
  if (ecart < 400) { const e = max(.5, ecart), s = 9 + max(0, v * .65 + v * (v - va) / (2 * sqrt(G.acc * G.dec))); a = min(a, G.acc * (1 - (v / max(v0, 1)) ** 4 - (s / e) ** 2)); }
  if (ligne < 400) { const q = v * v / (2 * max(.2, ligne)); if (q > G.dec * .8 || ligne < 1.5) a = min(a, -q - (ligne < .6 ? 30 : 0)); else if (v * .5 > ligne * .6) a = min(a, 0); }
  return max(-130, a);
};
/** La caisse sur ses ressorts : elle pique au freinage, s'assoit à l'accélération, s'incline dehors en virage, et s'amortit. al, at : les accélérations en long et en travers. */
export const balancer = (c, G, d, al, at) => {
  c.tg ??= c.tv = c.rl = c.rv = 0; const W = 81, Z = 11.5, p = clamp(-al * G.tan, -.04, .04), r = clamp(at * G.rou, -.045, .045);
  for (let q = min(d, .3); q > 1e-4; q -= .02) { const e = min(q, .02); c.tv += ((p - c.tg) * W - c.tv * Z) * e; c.tg += c.tv * e; c.rv += ((r - c.rl) * W - c.rv * Z) * e; c.rl += c.rv * e; } if (abs(c.tg) + abs(c.tv) + abs(c.rl) + abs(c.rv) < 1e-4) c.tg = c.tv = c.rl = c.rv = 0;
};

/* ---------- Un trajet à heure fixe ----------
   Une ambulance doit être garée quand le moteur le dit. On calcule donc son allure d'avance, freinages et virages compris, et le temps qu'elle mettra. */
export const horaire = (C, { v0 = 0, v1 = 0, vm, acc, dec, lat }) => {
  const { N, pas, R } = C, V = new Float64Array(N + 1), t = new Float64Array(N + 1); for (let i = 0; i <= N; i++) V[i] = min(vm, sqrt(lat / max(1e-5, abs(R[i * 5 + 3])))); V[0] = min(V[0], v0); V[N] = min(V[N], v1);
  for (let i = N - 1; i >= 0; i--) V[i] = min(V[i], sqrt(V[i + 1] ** 2 + 2 * dec * pas)); for (let i = 1; i <= N; i++) V[i] = min(V[i], sqrt(V[i - 1] ** 2 + 2 * acc * pas)); for (let i = 1; i <= N; i++) t[i] = t[i - 1] + 2 * pas / max(.5, V[i] + V[i - 1]); return { C, V, t, T: t[N] };
};
/** L'abscisse et la vitesse au temps u. */
export const aTemps = ({ C, V, t, T }, u) => { if (u <= 0) return [0, u < 0 ? 0 : V[0]]; if (u >= T) return [C.len, 0]; let a = 0, b = C.N; while (b - a > 1) { const m = (a + b) >> 1; if (t[m] <= u) a = m; else b = m; } const d = u - t[a], q = (V[b] - V[a]) / (t[b] - t[a]); return [min((a + 1) * C.pas, a * C.pas + V[a] * d + q * d * d / 2), V[a] + q * d]; };

/** Braque les roues d'un essieu : l'os i porte les deux. Chacune tourne autour de son propre pivot ; comme leur axe est celui des x, il suffit de coucher
    l'avant de l'os de l'angle d : la roue pivote. À fond, elle sort un peu de l'aile : sinon le fond du passage de roue, au ras de la tôle, la couperait en deux. */
export const braquer = (R, o, i, pv, d) => { if (abs(d) < 1e-4) return; const q = o + i * 12, c = cos(d), s = sin(d), e = 1 + .27 * s * s; for (let j = q; j < q + 12; j += 4) { const y = R[j + 1] * c - R[j] * s; R[j + 3] += pv[1] * (R[j + 1] - y); R[j + 1] = y; R[j] *= e; } };
