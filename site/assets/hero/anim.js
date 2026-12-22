// L'animation des gens. Une pose est une liste de nombres : le bassin, le buste, la tête, où sont les pieds, où sont
// les mains. Les genoux et les coudes s'en déduisent (cinématique inverse) : un pied posé ne glisse pas. Passer d'une pose
// à une autre, c'est passer d'une liste à l'autre en douceur, sans jamais sauter.
//
// Unités : 10 cm, dans le repère du personnage (il regarde +y, sa gauche est en +x, z vers le haut).
export const G = { RP: 0, RZ: 1, HX: 2, HY: 3, HZ: 4, HP: 5, HR: 6, HW: 7, CP: 8, CR: 9, CW: 10, NP: 11, NR: 12, NW: 13, LX: 14, LY: 15, LZ: 16, LP: 17, RX: 18, RY: 19, RZ_: 20, RPP: 21, AX: 22, AY: 23, AZ: 24, BX: 25, BY: 26, BZ: 27, EO: 28, MO: 29, BR: 30, EB: 31, ST: 32 };
export const NP = 33;
const HIPZ = 5.0, sin = Math.sin, cos = Math.cos, PI = Math.PI, TAU = PI * 2, max = Math.max, min = Math.min, abs = Math.abs;
const clamp = (v, a, b) => max(a, min(b, v)), ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const D = PI / 180;

/* ---------- Les briques ---------- */
const base = (p) => { p.fill(0); p[G.AX] = .35; p[G.AY] = .2; p[G.AZ] = -3.15; p[G.BX] = .35; p[G.BY] = .2; p[G.BZ] = -3.15; p[G.EO] = 1; };
const hands = (p, l, r = l) => { if (l) { p[G.AX] = l[0]; p[G.AY] = l[1]; p[G.AZ] = l[2]; } if (r) { p[G.BX] = r[0]; p[G.BY] = r[1]; p[G.BZ] = r[2]; } };   // [dehors, devant, haut] depuis l'épaule
const breathe = (p, t, k = 1) => { const b = sin(t * 1.9); p[G.CP] -= .018 * b * k; p[G.AZ] += .05 * b * k; p[G.BZ] += .05 * b * k; p[G.HZ] += .02 * b * k; };
const noise = (t, s) => sin(t * .73 + s * 7.1) * .6 + sin(t * 1.31 + s * 3.7) * .4;
const glance = (p, t, s, k = 1) => { const n = noise(t * .5, s); p[G.NW] += k * .75 * (n > .35 ? ss(.35, .55, n) : n < -.35 ? -ss(.35, .55, -n) : 0); };
const shift = (p, t, s) => { const w = clamp(noise(t * .35, s + 4) * 2, -1, 1); p[G.HX] += .22 * w; p[G.HR] += .05 * w; p[G.CR] -= .05 * w; };
/** Les deux pieds en (y devant, z au-dessus du sol), sans jamais étirer la jambe : trop loin, elle reste tendue vers ce point. */
const feetAt = (p, y, z) => { const h = 4.05 + p[G.HZ], d = Math.hypot(y, h - z), k = d > 4.3 ? 4.3 / d : 1; p[G.LY] = p[G.RY] = y * k; p[G.LZ] = p[G.RZ_] = h - (h - z) * k; };
/** Assis : le bassin à hauteur d'assise (z, dans les unités du personnage), les pieds devant. Si l'assise est trop haute, ils pendent. */
const seated = (p, a, feet = 2.6) => {
  const z = (a.seatZ ?? 4.5) / a.scale; p[G.HZ] = z + .95 - HIPZ; p[G.LX] = .15; p[G.RX] = -.15; const h = 4.05 + p[G.HZ]; hands(p, [-.35, 1.75, -2.0]);
  // Les jambes sont courtes : pour que la cuisse porte et que le pied touche, l'os s'allonge un peu (ST) et le talon se lève.
  if (h < 4.25) { p[G.ST] = .2; p[G.LY] = p[G.RY] = feet - .3; p[G.LZ] = p[G.RZ_] = .22; p[G.LP] = p[G.RPP] = .3; } else { p[G.LY] = p[G.RY] = 2.25; p[G.LZ] = p[G.RZ_] = h - 2.2; p[G.LP] = p[G.RPP] = .22; }
};
/** La marche : ph la phase (0..1), S la longueur d'appui, Du la part du temps où le pied est au sol. */
const gait = (p, ph, S, Du, lift = .75, only = null) => {
  for (const [i, off] of [[0, 0], [1, .5]]) {
    const q = (ph + off) % 1, y = i ? G.RY : G.LY; let fy, fz = 0, fp;
    if (q < Du) { const u = q / Du; fy = S * (.5 - u); fp = u > .62 ? .75 * ss(.62, 1, u) : -.28 * (1 - ss(0, .16, u)); fz = .5 * ss(.6, 1, u); }
    else { const u = (q - Du) / (1 - Du); fy = S * (-.5 + ss(0, 1, u)); fz = .5 * (1 - u) * (1 - u) + lift * sin(PI * u); fp = .75 * (1 - ss(0, .5, u)) - .28 * ss(.55, 1, u); }
    if (only === 1 - i) continue;
    p[y] = fy; p[y + 1] = fz; p[y + 2] = fp;
  }
  const c = cos(TAU * 2 * (ph - Du / 2)); p[G.HZ] = -.26 + .2 * c; const w = sin(TAU * (ph + .02));
  p[G.HX] = .16 * cos(TAU * (ph - Du / 2)); p[G.HR] = .07 * cos(TAU * (ph - Du / 2)); p[G.HW] = -.14 * cos(TAU * ph); p[G.CW] = .24 * cos(TAU * ph); p[G.CP] = .06; p[G.NW] = -.1 * cos(TAU * ph); p[G.NP] = -.02 + .03 * c; p[G.CR] = -.06 * w;
  const s = cos(TAU * ph); hands(p, [.5, .3 - 1.7 * s, -2.95 + .4 * s * s], [.5, .3 + 1.7 * s, -2.95 + .4 * s * s]);
};

/* ---------- Le mal ----------
   Ce que l'on a se voit : on frissonne, on titube, on se plie, on se gratte. Cela s'ajoute à la pose, en douceur ; les mains ne s'en mêlent
   que si elles sont libres (a.libre). c dit où l'on est : [assis, couché, en marche]. Chaque mal a ses crises (ep), jamais les mêmes d'une personne à l'autre. */
const ep = (t, T, d, o = 0) => { const q = (((t + o) % T) + T) % T; return ss(0, .4, q) * (1 - ss(d - .5, d, q)); };
const main = (p, i, x, y, z, k) => { p[i] += (x - p[i]) * k; p[i + 1] += (y - p[i + 1]) * k; p[i + 2] += (z - p[i + 2]) * k; };
const grimace = (p, k) => { p[G.EO] = min(p[G.EO], 1 - .85 * k); p[G.BR] -= .13 * k; p[G.MO] = max(p[G.MO], .62 * k); };
const L_ = G.AX, R_ = G.BX;
const MAL = {
  fievre: (p, t, a, l) => { const f = .35 + .65 * ep(t, 5.2, 2.6), k = ep(t, 8.6, 2.4, 3) * l, s = sin(t * 46) * f; p[G.HX] += .035 * s; p[G.CR] += .012 * s; p[G.NR] += .02 * sin(t * 39) * f; p[G.CP] += .1; p[G.NP] += .1; p[G.EO] = min(p[G.EO], .66); p[G.BR] -= .06; main(p, L_, -1.7, 1.55, -1.5, l * .9); main(p, R_, -1.7, 1.7, -1.75, l * .9); main(p, R_, -.95 + 1.0 * ((t * .7) % 1), 1.85, 2.15, k); },
  vertige: (p, t, a, l, c) => { const w = sin(t * 1.15), k = ep(t, 7.4, 2.8), m = c[1] ? .2 : 1; p[G.HR] += .05 * w * m; p[G.CR] += (.07 * w + .1 * k * sin(t * 2.4)) * m; p[G.HX] += .3 * w * m; p[G.NR] += .1 * sin(t * 1.15 + 1); p[G.CP] += .08 * cos(t * .9) * m; p[G.EO] = min(p[G.EO], .8 - .55 * k); main(p, R_, -.25, 1.75, 2.1, l * ep(t, 7.4, 3.4, -.3)); main(p, L_, 1.7, .9, -1.6, l * k * (c[0] || c[1] ? 0 : 1)); },
  nausee: (p, t, a, l, c) => { const k = ep(t, 7.8, 2.6), h = k * (.6 + .4 * sin(t * 8)); p[G.CP] += .12 + .34 * h * (c[1] ? .3 : 1); p[G.NP] += .1 + .16 * h; p[G.HZ] -= c[2] || c[0] || c[1] ? 0 : .3 * k; main(p, L_, -.95, 1.75, -1.9 + 1.0 * k, l); main(p, R_, -1.35, 1.5, -2.2, l * (1 - k)); main(p, R_, -.78, 1.8, .9, l * k); p[G.BR] -= .1; p[G.EO] = min(p[G.EO], .7 - .5 * k); p[G.MO] = max(p[G.MO], .75 * h); },
  souffle: (p, t, a, l, c) => { const b = sin(t * 5.2); p[G.CP] += (c[1] ? -.02 : c[0] ? .3 : .16) + .045 * b; p[G.NP] -= .14 - .04 * b; p[G.AZ] += .1 * b; p[G.BZ] += .1 * b; p[G.HZ] += .035 * b; p[G.MO] = max(p[G.MO], .5 + .28 * b); p[G.BR] += .05; if (c[0]) { main(p, L_, .15, 1.75, -2.15 + .1 * b, l); main(p, R_, .15, 1.75, -2.15 + .1 * b, l); } else main(p, R_, -1.45, 1.55, -.95 + .1 * b, l); },
  angoisse: (p, t, a, l, c) => { const b = sin(t * 7), u = noise(t * 1.6, a.seed * 9), r = sin(t * 6.3); p[G.CP] += .08 + .03 * b; p[G.NW] += .55 * u; p[G.EO] = max(p[G.EO], 1.08); p[G.BR] += .1; p[G.MO] = max(p[G.MO], .32 + .2 * b); main(p, L_, -1.55 + .1 * r, 1.75 + .1 * r, -1.2, l); main(p, R_, -1.5 - .1 * r, 1.85 - .1 * r, -1.05, l); if (c[0]) { p[G.LP] -= .3 * abs(sin(t * 9)); p[G.RPP] -= .3 * abs(sin(t * 9 + 1.4)); } },
  gratte: (p, t, a, l) => { const q = Math.floor(t / 3.1) % 4, r = sin(t * 21), k = l * ep(t, 3.1, 2.9); if (q === 0) { main(p, L_, -.9, 1.7, -1.75, k); main(p, R_, -1.75, 1.9 + .22 * r, -1.6 + .18 * r, k); } else if (q === 1) { main(p, R_, -.55, 1.1, .25 + .2 * r, k); p[G.NR] -= .16 * k; } else if (q === 2) { main(p, R_, -.7, 1.7, -1.75, k); main(p, L_, -1.75, 1.9 + .22 * r, -1.6 + .18 * r, k); } else { main(p, L_, -1.0, 1.55 , -2.1 + .25 * r, k); main(p, R_, -1.0, 1.55, -1.9 - .25 * r, k); } p[G.BR] -= .1; p[G.MO] = max(p[G.MO], .3 * k); p[G.CR] += .03 * r * k; },
  brulure: (p, t, a, l) => { const k = ep(t, 5.4, 2.5), s = ep(t, 5.4, 1.3, -3.3) * sin(t * 26); main(p, L_, -1.15 + .22 * s, 1.95, -.35 + .5 * k, l); main(p, R_, -1.45, 1.75, -1.35, l); p[G.NP] += .16 * k; p[G.MO] = max(p[G.MO], .42 * k); p[G.BR] -= .1; p[G.EO] = min(p[G.EO], 1 - .5 * abs(s)); },
  avc: (p, t, a, l, c) => { const m = c[1] ? .3 : 1; main(p, R_, .12, c[0] ? 1.0 : .12, c[0] ? -2.7 : -3.3, l); p[G.CR] -= .15 * m; p[G.NR] -= .17; p[G.HR] -= .05 * m; p[G.NP] += .1; p[G.EO] = min(p[G.EO], .68); p[G.MO] = max(p[G.MO], .3 + .1 * sin(t * 1.3)); main(p, L_, -.1, 1.9, -1.2 + .5 * ep(t, 6, 2.2), l * ep(t, 6, 2.4)); },
  colique: (p, t, a, l, c) => { const k = ep(t, 6.2, 3.6), r = sin(t * 2.7); p[G.CP] += (.14 + .24 * k) * (c[1] ? .3 : 1); p[G.CW] += .16 * r * (1 - .4 * k); p[G.CR] += .08 * r; main(p, L_, .15, -.75, -2.0, l * (c[1] ? 0 : 1)); main(p, R_, -1.2, 1.55, -2.2, l); if (c[0]) { p[G.LY] += .35 * r; p[G.RY] -= .35 * r; } grimace(p, .25 + .75 * k); p[G.NP] += .1 * k; },
  ventre: (p, t, a, l, c) => { const k = ep(t, 6.8, 2.8); p[G.CP] += (.1 + .26 * k + .03 * sin(t * 1.7)) * (c[1] ? .3 : 1); main(p, L_, -1.35, 1.5, -1.95, l); main(p, R_, -1.2, 1.6, -2.35, l); grimace(p, .15 + .8 * k); p[G.NP] += .12 * k; },
  migraine: (p, t, a, l) => { const k = ep(t, 8, 4.6); p[G.NP] += .14 + .14 * k; p[G.NR] += .06 * sin(t * .8); p[G.NW] *= .3; main(p, L_, -.12, 1.55, 1.95, l * k); main(p, R_, -.12, 1.55, 1.95, l * max(k, .92)); p[G.EO] = min(p[G.EO], .42 - .34 * k); p[G.BR] -= .1; p[G.CP] += .1; },
  gorge: (p, t, a, l) => { const k = ep(t, 4.6, 1.3); p[G.NP] += .05 + .16 * k; main(p, R_, -1.05, 1.35, .1 + .12 * k, l); grimace(p, .75 * k); p[G.MO] = min(p[G.MO], .2); },
  coeur: (p, t, a, l, c) => { const k = ep(t, 8.4, 3.8), d = max(0, sin(t * 7.5)) ** 4; p[G.CP] += .08 + .015 * d; main(p, R_, -1.5, 1.55 + .07 * d, -.95, l * (1 - k)); main(p, L_, -1.15, 1.85, -1.35, l * k); main(p, R_, -1.75, 1.95 + .04 * d, -1.2, l * k); p[G.NP] += .26 * k; p[G.NW] += .22 * k; p[G.BR] -= .07; p[G.EO] = min(p[G.EO], .85); },
  pressee: (p, t, a, l, c) => { const r = sin(t * 6.6), k = c[1] ? 0 : 1; p[G.LX] -= .42 * k * (c[2] ? .4 : 1); p[G.RX] += .42 * k * (c[2] ? .4 : 1); p[G.CP] += .14 * k; if (!c[2] && !c[1]) { p[G.HZ] -= .16 - .1 * abs(r); p[G.HX] += .13 * r; } if (c[0]) { p[G.LP] -= .25 * abs(r); p[G.RPP] -= .25 * abs(r); } main(p, L_, -1.35, 1.55, -2.55, l); main(p, R_, -1.3, 1.7, -2.7, l); p[G.BR] -= .09; p[G.MO] = max(p[G.MO], .2); },
  epuise: (p, t, a, l, c) => { const n = ss(0, .75, (t * .13) % 1) * (1 - ss(.88, .93, (t * .13) % 1)); p[G.CP] += c[1] ? .02 : .2; p[G.NP] += .1 + .26 * n; p[G.EO] = min(p[G.EO], .6 - .5 * n); p[G.AZ] -= .12; p[G.BZ] -= .12; p[G.NW] *= .4; p[G.MO] = max(p[G.MO], .15 * n); },
  choc: (p, t, a, l, c) => { const s = sin(t * 43); p[G.HX] += .022 * s; p[G.NR] += .012 * sin(t * 37); p[G.CP] += (.14 + .06 * sin(t * 1.5)) * (c[1] ? .3 : 1); p[G.NW] *= .15; p[G.EO] = max(p[G.EO], 1.06); p[G.BR] += .09; main(p, L_, -1.8, 1.55, -1.15, l); main(p, R_, -1.8, 1.7, -1.45, l); },
  pleure: (p, t, a, l) => { const k = ep(t, 5.6, 3), s = sin(t * 15) * (.5 + .5 * sin(t * 2.1)); p[G.CP] += .1 + .02 * s; p[G.HZ] += .03 * s; p[G.NP] += .14; main(p, L_, -.62, 1.85, 1.55 + .12 * s, l * k); main(p, R_, -.62, 1.85, 1.55 - .12 * s, l * k); p[G.EO] = min(p[G.EO], .3); p[G.BR] += .08; p[G.MO] = max(p[G.MO], .55 + .25 * sin(t * 3.1)); },
  main: (p, t, a, l) => { const k = ep(t, 6, 1.6); main(p, L_, -1.45, 1.9, -.75 + .1 * sin(t * 2), l); main(p, R_, -1.35, 2.0, -.5 + .1 * sin(t * 2), l); p[G.NP] += .12; grimace(p, .15 + .7 * k); p[G.CR] += .05 * k; },
  bras: (p, t, a, l) => { const k = ep(t, 7, 1.8); main(p, L_, -1.1, 1.75, -1.75, l); main(p, R_, -1.9, 1.95, -2.0, l); p[G.CR] -= .06 + .05 * k; p[G.NP] += .08; grimace(p, .1 + .75 * k); },
  dos: (p, t, a, l, c) => { const k = ep(t, 7.6, 2.4); if (!c[1]) { p[G.CP] += .26 - .34 * k; p[G.NP] -= .14; main(p, R_, -.55, -1.3, -2.5, l); main(p, L_, c[0] ? .1 : -.55, c[0] ? 1.6 : -1.3, c[0] ? -2.2 : -2.5, l * (c[0] ? 1 : k)); } grimace(p, .12 + .8 * k); },
  cheville: (p, t, a, l, c) => { const k = ep(t, 7.2, 2.8) * (c[0] ? 1 : 0), r = sin(t * 5); p[G.CP] += .5 * k; p[G.NP] += .1 * k; p[G.RY] += .7 * (c[0] || 0); p[G.RPP] -= .35 * (c[0] || 0); main(p, R_, -.1, 2.2 + .15 * r, -2.75, l * k); main(p, L_, -.9, 2.1 - .15 * r, -2.6, l * k); grimace(p, .1 + .6 * ep(t, 7.2, 1.2)); },
  perdu: (p, t, a, l) => { const u = noise(t * .55, a.seed * 5); p[G.NW] += .8 * u; p[G.NR] += .08 * sin(t * .7); p[G.BR] += .08; p[G.CP] += .08; main(p, R_, -.5, 1.7, .75, l * ep(t, 9, 3)); p[G.MO] = max(p[G.MO], .2 * ep(t, 5, 1.5)); },
};
/** Ce que le mal ajoute à la pose p, dosé par b.mk ; couché, le dos reste au matelas. */
const souffre = (b, a, p, pose, held, dt) => {
  const veut = MAL[a.mal] ? a.mal : null; if (b.mal !== veut) { b.mk = max(0, (b.mk || 0) - 3 * dt); if (!b.mk) b.mal = veut; } else b.mk = min(1, (b.mk || 0) + 2.2 * dt); if (!b.mal || !b.mk) return;
  const q = (b.mp ??= new Float32Array(NP)), lie = pose.startsWith("lie"), sit = /^(sit|ride|recl)/.test(pose), k = b.mk; b.ml = clamp((b.ml ?? 0) + (LIBRE.test(pose) && !held && !a.grip && !(a.cough > 0) && !a.mainsPrises ? 3 : -5) * dt, 0, 1); q.set(p); MAL[b.mal](q, b.t + (b.t0 ??= a.seed * 31 % 9), a, b.ml, [sit ? 1 : 0, lie ? 1 : 0, LOCO[pose] ? 1 : 0]);
  for (let i = 0; i < NP; i++) { if (lie && (i < 8 || (i > 13 && i < 22))) continue; p[i] += (q[i] - p[i]) * k; }
};
const LIBRE = /^(idle|listen|cross|walk|limp|petit|traine|raide|cloche|sit|sitWatch|sitTap|sitSlump|sitEdge|sitCross|sitCoudes|sitEtire|montre|baille|ride|rideLeg|recline|lie|lieHurt|lieSleep)$/;

/* ---------- Le répertoire ----------
   Chaque pose reçoit la liste à remplir, le temps, et la personne (a) : a.ph la phase du pas, a.sp sa vitesse, a.seed son grain. */
const HOLDS = {                                    // ce que l'on tient ou serre, par-dessus la marche ou l'attente
  belly: (p, t) => { hands(p, [-1.35, 1.5, -1.95], [-1.2, 1.6, -2.35]); p[G.CP] += .26; p[G.NP] += .12; p[G.BR] = -.12; p[G.MO] = .3 + .3 * max(0, sin(t * .9)); },
  chest: (p, t) => { p[G.BX] = -1.5; p[G.BY] = 1.55; p[G.BZ] = -.95; p[G.CP] += .12; p[G.BR] = -.12; p[G.CP] += .03 * sin(t * 3); },
  head: (p) => { p[G.BX] = -.2; p[G.BY] = 1.75; p[G.BZ] = 2.15; p[G.NP] += .16; p[G.NR] += .1; p[G.EO] = min(p[G.EO], .55); p[G.BR] = -.1; },
  back: (p) => { p[G.BX] = -.55; p[G.BY] = -1.3; p[G.BZ] = -2.5; p[G.CP] += .3; p[G.NP] -= .16; p[G.BR] = -.12; },
  arm: (p) => { hands(p, [-1.1, 1.75, -1.75], [-1.9, 1.95, -2.0]); p[G.CR] -= .05; p[G.BR] = -.1; },
  sling: (p) => { hands(p, [-1.35, 1.6, -1.65], null); p[G.AX] = -1.35; },
  hand: (p) => { hands(p, [-1.5, 1.95, -1.15], [-1.35, 2.0, -.9]); p[G.BR] = -.1; },
  tray: (p) => { hands(p, [-.4, 2.05, -1.65], [-.4, 2.05, -1.65]); }, one: (p) => { p[G.AX] = -.55; p[G.AY] = 2.0; p[G.AZ] = -1.6; }, sip: (p) => { p[G.BX] = -.5; p[G.BY] = 2.05; p[G.BZ] = -1.35; },
  bars: (p) => { hands(p, [.75, .7, -2.0]); p[G.CP] += .12; p[G.NP] += .12; },
  bag: (p) => { p[G.BX] = .55; p[G.BY] = .1; p[G.BZ] = -3.2; }, wrap: (p) => { hands(p, [-1.6, 1.5, -1.2], [-1.6, 1.6, -1.5]); p[G.CP] += .1; },
};
const M = {
  idle: (p, t, a) => { breathe(p, t); shift(p, t, a.seed); glance(p, t, a.seed); hands(p, [.4, .25 + .1 * sin(t * .8), -3.1]); breathe(p, t, .5); },
  walk: (p, t, a) => {
    const run = ss(27, 40, a.sp), old = a.old ? 1 : 0;
    gait(p, a.ph, a.S, a.Du, .85 + .5 * run - .35 * old + (a.kid ? .35 : 0)); p[G.CP] += .16 * run + .16 * old; p[G.NP] -= .1 * old + .08 * run;
    if (run > .1) { const s = cos(TAU * a.ph); hands(p, [.2, .9 - 1.5 * s, -2.1], [.2, .9 + 1.5 * s, -2.1]); }
    if (a.kid) p[G.HZ] += .25 * abs(sin(TAU * a.ph));
  },
  // Il boite : la mauvaise jambe (la droite) ne porte presque pas, le corps bascule vite sur l'autre.
  limp: (p, t, a) => { gait(p, a.ph, a.S * .9, a.Du, .4); const w = sin(TAU * a.ph + .6); p[G.HR] = .13 * w; p[G.CR] = -.17 * w; p[G.HZ] -= .22 * max(0, -w); p[G.HX] += .3 * max(0, w); p[G.BR] = -.12; p[G.MO] = .35 * ss(.3, .9, -w); p[G.RPP] = .5; },
  // À cloche-pied : tout sur la bonne jambe, l'autre pliée, les bras pour l'équilibre.
  cloche: (p, t, a) => { const q = a.ph % 1; gait(p, a.ph, a.S, a.Du, .9, 0); const u = clamp((q - a.Du) / (1 - a.Du), 0, 1), v = q < a.Du ? sin(PI * q / a.Du) : 0, h = sin(PI * u); p[G.HZ] = -.2 - .3 * v + .55 * h; p[G.HX] = .55; p[G.HR] = -.06; p[G.CR] = .08; p[G.RX] = .25; p[G.RY] = -1.2 + .3 * h; p[G.RZ_] = 1.5 + .4 * h; p[G.RPP] = .6; p[G.CP] = .16 + .08 * v; hands(p, [1.7, .5, -1.5 + .7 * h], [1.6, .5, -1.6 + .7 * h]); p[G.BR] = -.1; p[G.MO] = .3 + .3 * h; },
  // La jambe droite ne répond plus : elle fauche, la pointe racle le sol.
  traine: (p, t, a) => { gait(p, a.ph, a.S, a.Du, .35); const q = (a.ph + .5) % 1, u = clamp((q - a.Du) / (1 - a.Du), 0, 1), k = sin(PI * u); p[G.RX] -= .55 * k; p[G.RZ_] = .06 + .1 * k; p[G.RPP] = .4 * k; p[G.HR] -= .1 * k; p[G.CR] += .12 * k; p[G.CW] *= .5; p[G.HZ] += .1 * k; },
  // Des pas comptés : on ne bouge que ce qu'il faut.
  petit: (p, t, a) => { gait(p, a.ph, a.S, a.Du, .32); p[G.CW] *= .35; p[G.HW] *= .5; p[G.HX] *= .7; p[G.CP] += .14; for (const i of [G.AY, G.BY]) p[i] = .3 + (p[i] - .3) * .3; },
  // Un plâtre ou une botte de marche : la jambe reste droite, la hanche la hisse et la fait passer par le côté.
  raide: (p, t, a) => { gait(p, a.ph, a.S, a.Du, .4); const q = (a.ph + .5) % 1, u = clamp((q - a.Du) / (1 - a.Du), 0, 1), k = q < a.Du ? 0 : sin(PI * u), s = q < a.Du ? sin(PI * q / a.Du) : 0; p[G.RX] -= .5 * k; p[G.RZ_] = .45 * k; p[G.RPP] = 0; p[G.HR] = -.13 * k + .08 * s; p[G.HZ] += .16 * k + .12 * s; p[G.CR] = .13 * k - .1 * s; p[G.HX] += .22 * k - .2 * s; },
  // La canne, à droite, avance avec la jambe gauche.
  canne: (p, t, a) => { gait(p, a.ph, a.S, a.Du, .4); const c = cos(TAU * a.ph); p[G.CP] += .12; p[G.CW] *= .5; p[G.BX] = .75; p[G.BY] = .55 + .55 * c; p[G.BZ] = -2.75 + .16 * max(0, sin(TAU * a.ph + PI)); p[G.AY] = .3 + (p[G.AY] - .3) * .6; },
  // Derrière un déambulateur : penché, à petits pas, les mains posées (a.grip).
  roule: (p, t, a) => { gait(p, a.ph, a.S, a.Du, .3); p[G.CP] = .24; p[G.NP] = -.14; p[G.CW] *= .2; p[G.HW] *= .4; hands(p, [.35, 2.3, -2.5]); },
  // Les béquilles : les deux pointes d'abord, puis la bonne jambe passe entre elles ; l'autre ne touche pas terre.
  crutch: (p, t, a) => {
    const q = a.ph % 1, S = a.S * 1.15, sw = ss(.12, .55, q), y = S * (sw - q); p[G.LY] = y; p[G.LZ] = .7 * sin(PI * clamp((q - .12) / .43, 0, 1)); p[G.LP] = .3 * sin(PI * sw);
    p[G.HY] = .25 * sin(TAU * (q - .1)); p[G.HZ] = -.12 + .28 * sin(PI * clamp((q - .1) / .5, 0, 1)); p[G.RY] = -1.0 + .3 * sin(TAU * q); p[G.RZ_] = 1.35 + .15 * sin(TAU * q); p[G.RPP] = .45;
    const tip = q < .62 ? S * (.42 - q) : S * (.42 - .62 + (q - .62) / .38 * .62); hands(p, [1.0, .25 + .42 * tip, -2.75 + .2 * sin(PI * clamp((q - .62) / .38, 0, 1))]); p[G.CP] = .14; p[G.NP] = -.05;
  },
  crutchIdle: (p, t, a) => { breathe(p, t); p[G.RY] = -.9; p[G.RZ_] = 1.3; p[G.RPP] = .45; hands(p, [1.0, .5, -2.75]); glance(p, t, a.seed); p[G.CP] += .06; },
  // Sur le départ : on remercie, on montre son plâtre, on essaie ses béquilles, on souffle.
  merci: (p, t) => { const k = ep(t, 9, 1.5); breathe(p, t); p[G.CP] = .22 * k; p[G.NP] = .16 * k; main(p, G.BX, -1.45, 1.55, -.95, ep(t, 9, 1.9)); p[G.MO] = .45 * max(0, sin(t * 12)) * k; p[G.BR] = .08; },
  admire: (p, t) => { breathe(p, t); const r = sin(t * 3); hands(p, [-.6 + .25 * r, 2.05, -.55 + .2 * r], [.35, .3, -3.05]); p[G.NP] = .16; p[G.NW] = .22; p[G.NR] = .1 * r; p[G.BR] = .12; p[G.MO] = .3; },
  essaie: (p, t, a) => { M.crutchIdle(p, t, a); const k = abs(sin(t * 3.2)); p[G.HX] = .22 * sin(t * 3.2); p[G.HZ] += .1 * k; p[G.NP] = .3; p[G.NW] = 0; p[G.CP] += .06; p[G.MO] = .3; },
  soulage: (p, t) => { breathe(p, t, 2.5); const k = ep(t, 9, 1.7); p[G.CP] = -.12 * k; p[G.NP] = -.14 * k; p[G.AZ] += .3 * k; p[G.BZ] += .3 * k; p[G.EO] = 1 - .9 * k; p[G.MO] = .45 * k; },
  youpi: (p, t) => { const k = abs(sin(t * 6.5)); hands(p, null, [.3, .9, -1 + 3.2 * ss(.2, .8, k)]); p[G.HZ] = -.15 + .3 * k; p[G.LZ] = p[G.RZ_] = max(0, .3 * k - .15); p[G.BR] = .14; p[G.MO] = .7; },
  // L'attente, debout.
  montre: (p, t, a) => { M.idle(p, t, a); const k = ep(t, 5.4, 2.4); main(p, G.BX, -1.15, 1.9, -.9, k); p[G.NP] += .3 * k; p[G.NW] = p[G.NW] * (1 - k) - .25 * k; p[G.BR] = -.08 * k; },
  baille: (p, t, a) => { M.idle(p, t, a); const k = ep(t, 7, 2.6); main(p, G.BX, -.75, 1.85, .95, k); p[G.NP] -= .2 * k; p[G.CP] -= .06 * k; p[G.EO] = 1 - .96 * k; p[G.MO] = 1.1 * k; p[G.BR] = .1 * k; },
  etire: (p, t, a) => { M.idle(p, t, a); const k = ep(t, 7.5, 2.8), r = sin(t * 1.8); main(p, G.AX, .35, .5, 3.1, k); main(p, G.BX, .35, .5, 3.1, k); p[G.CP] -= .12 * k; p[G.CR] += .14 * r * k; p[G.HZ] += .16 * k; p[G.LP] += .3 * k; p[G.RPP] += .3 * k; p[G.LZ] += .22 * k; p[G.RZ_] += .22 * k; p[G.EO] = 1 - .9 * k; p[G.MO] = .4 * k; },
  gel: (p, t, a) => { M.idle(p, t, a); const u = t * 7; hands(p, [-1.35 + .2 * sin(u), 1.85 + .15 * cos(u), -1.35 + .1 * cos(u * .7)], [-1.35 - .2 * sin(u), 1.85 - .15 * cos(u), -1.3 - .1 * cos(u * .7)]); p[G.NP] = .14; },
  push: (p, t, a) => { gait(p, a.ph, a.S, a.Du, .55); p[G.CP] = .2; p[G.CW] *= .25; p[G.HW] *= .5; p[G.NP] = -.12; const z = -1.55 - p[G.HZ]; hands(p, [.15, 2.15, z]); },
  pushIdle: (p, t, a) => { breathe(p, t); p[G.CP] = .12; hands(p, [.15, 2.2, -1.55]); glance(p, t, a.seed, .8); },
  talk: (p, t, a) => { breathe(p, t); shift(p, t, a.seed); const k = t * 1.7 + a.seed * 9, g = .5 + .5 * sin(k), h = .5 + .5 * sin(k * .83 + 2); hands(p, [-.1, 1.3 + .7 * g, -2.4 + 1.0 * g], [-.1, 1.3 + .7 * h, -2.4 + 1.1 * h]); p[G.NP] = .06 * sin(t * 3.1 + a.seed); p[G.NR] = .07 * sin(t * 1.3); p[G.MO] = max(0, sin(t * 11 + a.seed)) * ss(-.4, .1, sin(t * 1.1 + a.seed * 5)); p[G.BR] = .06 * g; },
  listen: (p, t, a) => { M.idle(p, t, a); p[G.NW] *= .2; p[G.NP] = .1 * max(0, sin(t * 2.3 + a.seed)) ** 3; hands(p, [-.7, 1.35, -2.35], [-.7, 1.35, -2.35]); },
  cross: (p, t, a) => { M.idle(p, t, a); hands(p, [-1.9, 1.55, -1.5], [-1.9, 1.75, -1.75]); p[G.BR] = -.08; const f = sin(t * .5 + a.seed) > 0 ? abs(sin(t * 7)) : 0; p[G.RPP] = -.3 * f; },
  call: (p, t) => { breathe(p, t); const k = ss(0, .3, t % 3) * (1 - ss(1.3, 1.7, t % 3)), w = sin(t * 9) * (t % 3 > 1.4 && t % 3 < 2.6 ? 1 : 0); hands(p, [-.35, 1.5, -1.4], [.2 + .3 * w, 1.5 + .3 * k, -1 + 1.6 * k]); p[G.BX] = -.35 * k + .5 * (1 - k); p[G.CP] = .1 * k - .03; p[G.NP] = -.14 * k; p[G.MO] = k * (.55 + .45 * sin(t * 9)); p[G.BR] = .12; },
  raise: (p, t) => { breathe(p, t); const w = sin(t * 9); hands(p, null, [.7 + .5 * w, .6, 2.9]); p[G.CR] = .08; p[G.HZ] += .12 * abs(sin(t * 6)); p[G.BR] = .14; p[G.MO] = .5; },
  wave: (p, t) => { M.raise(p, t); p[G.HZ] = 0; },
  type: (p, t, a) => { breathe(p, t); const on = sin(t * .7 + a.seed * 3) > -.55 ? 1 : 0; hands(p, [-.35, 2.05, -1.95 + .16 * on * sin(t * 17)], [-.35, 2.05, -1.95 + .16 * on * sin(t * 15 + 1)]); p[G.CP] = .1; p[G.NP] = .12 + .06 * sin(t * .9); p[G.NW] = .2 * sin(t * .5 + a.seed) * on + (on ? 0 : .5); },
  write: (p, t, a) => { breathe(p, t); p[G.AX] = -.7; p[G.AY] = 1.75; p[G.AZ] = -1.6; const u = t * 5; hands(p, [-.7, 1.8, -1.65], [-1.45 + .16 * sin(u), 2.05 + .1 * cos(u * 1.3), -1.3]); p[G.NP] = .26 - .3 * ss(.75, .9, sin(t * .8 + a.seed)); p[G.CP] = .06; },
  read: (p, t, a) => { breathe(p, t); hands(p, [-.6, 1.95, -1.35], [-.6, 1.95, -1.35]); p[G.NP] = .24; p[G.NW] = .12 * sin(t * 1.4 + a.seed); },
  look: (p, t) => { breathe(p, t); hands(p, [.3, .3, -3.05], [-.2, 2.1, 1.0]); p[G.NP] = -.2; p[G.CP] = -.05; p[G.EO] = .8; },
  phoneCall: (p, t, a) => { M.idle(p, t, a); p[G.BX] = .15; p[G.BY] = 1.2; p[G.BZ] = 1.75; p[G.NR] = -.14; p[G.MO] = max(0, sin(t * 9)) * ss(-.2, .2, sin(t * .9 + a.seed)); hands(p, [-.2, 1.3 + .5 * sin(t * 1.3), -2.4 + .5 * sin(t * 1.3)], null); },
  drink: (p, t, a) => { M.idle(p, t, a); const k = ss(.55, .85, sin(t * .9 + a.seed)); hands(p, null, [-.55 - .35 * k, 2.0 - .2 * k, -1.4 + 2.35 * k]); p[G.NP] = -.16 * k; },
  buy: (p, t) => { breathe(p, t); const k = t % 3.4; const press = ss(.3, .7, k) * (1 - ss(1.1, 1.5, k)), grab = ss(2.0, 2.5, k) * (1 - ss(3.0, 3.4, k)); hands(p, null, [-.1, 1.2 + 1.2 * press + 1.2 * grab, -2.6 + 2.3 * press]); p[G.CP] = .7 * grab + .05; p[G.HY] = -.5 * grab; p[G.NP] = .1; },
  wash: (p, t) => { breathe(p, t); hands(p, [-.9 + .2 * sin(t * 6), 2.05, -2.1 + .12 * cos(t * 6)], [-.9 - .2 * sin(t * 6), 2.05, -2.1 - .12 * cos(t * 6)]); p[G.CP] = .24; p[G.NP] = .16; },
  // Les soins : le corps penché sur le patient.
  exam: (p, t, a) => { breathe(p, t); const k = floor3(t, 1.5); hands(p, [-.5, 1.7, -2.2], [-.9 + .5 * k, 2.45, -1.75 + .25 * sin(k * 2)]); p[G.CP] = .34; p[G.NP] = .08; p[G.HY] = -.2; p[G.NW] = .15 * sin(t * .9 + a.seed); },
  care: (p, t) => { breathe(p, t); const u = t * 2.4; hands(p, [-.75 + .3 * sin(u), 2.2 + .2 * cos(u), -1.95], [-.75 + .3 * sin(u + 2), 2.25 + .2 * cos(u + 2), -1.9]); p[G.CP] = .36; p[G.NP] = .16; p[G.HY] = -.25; },
  wrap: (p, t) => { breathe(p, t); const u = t * 5; hands(p, [-.7, 2.1 + .35 * cos(u), -2.2 + .35 * sin(u)], [-.7, 2.1 + .35 * cos(u + PI), -2.2 + .35 * sin(u + PI)]); p[G.HZ] = -1.3; p[G.HY] = -.5; p[G.CP] = .42; p[G.NP] = .12; p[G.LY] = .7; p[G.RY] = -.7; p[G.RPP] = .5; p[G.RZ_] = .3; },
  inject: (p, t) => { breathe(p, t, .4); const k = ss(.2, 1.4, t % 4) * (1 - ss(3, 3.6, t % 4)); hands(p, [-.7, 2.1, -2.0], [-.8, 1.7 + .7 * k, -1.75]); p[G.CP] = .32; p[G.NP] = .2; },
  drip: (p, t) => { breathe(p, t); hands(p, [-.1, 1.5, 2.0], [-.3 + .15 * sin(t * 8), 1.8, 1.6]); p[G.NP] = -.26; p[G.HZ] = .1; p[G.LP] = p[G.RPP] = .25; p[G.LZ] = p[G.RZ_] = .2; },
  cpr: (p, t) => { const k = sin(t * 11.5); hands(p, [-1.55, 1.75, -2.35], [-1.65, 1.85, -2.35]); p[G.CP] = .62 + .1 * k; p[G.HZ] = -.35 - .22 * k; p[G.HY] = -.5; p[G.NP] = -.2; p[G.BR] = -.1; p[G.LY] = .5; p[G.RY] = -.6; },
  wipe: (p, t) => { breathe(p, t); const u = t * 4.2; hands(p, [-.3, 1.6, -2.1], [-.4 + 1.1 * sin(u), 2.2 + .35 * cos(u * .5), -2.3]); p[G.CP] = .42; p[G.HY] = -.3; p[G.CW] = .15 * sin(u); p[G.NP] = .08; },
  sweep: (p, t, a) => { const s = a.sway || 0; breathe(p, t); p[G.CW] = .3 * s; p[G.HW] = .12 * s; p[G.CP] = .2; p[G.HX] = .24 * s; p[G.HR] = .05 * s; p[G.LY] = .6; p[G.RY] = -.6; p[G.LX] = .35; p[G.RX] = -.35; p[G.NP] = .2; p[G.NW] = .22 * s; p[G.HZ] = -.14; },
  mop: (p, t) => { const u = t * 2.5, s = sin(u); hands(p, [-.9 + .35 * s, 1.75, -1.35], [-.5 + .55 * s, 1.9, -2.35]); p[G.CW] = .34 * s; p[G.CP] = .24; p[G.HX] = .18 * s; p[G.LY] = .7; p[G.RY] = -.7; p[G.NP] = .16; p[G.NW] = .15 * s; p[G.HZ] = -.15; },
  lift: (p, t) => { hands(p, [.1, 1.9, -2.6]); p[G.CP] = .3; p[G.HZ] = -.6; p[G.LY] = .4; p[G.RY] = -.5; p[G.BR] = -.08; breathe(p, t); },
  salute: (p, t) => { breathe(p, t); hands(p, null, [.45, 1.15, 1.85]); },
  angry: (p, t) => { breathe(p, t, 2); const k = sin(t * 7); hands(p, [.6, 1.5, -.6 + .9 * k], [.6, 1.5, -.6 - .9 * k]); p[G.CP] = .1; p[G.BR] = -.18; p[G.MO] = .6 + .4 * sin(t * 13); p[G.NW] = .2 * sin(t * 5); p[G.HZ] = .1 * abs(k); },
  escort: (p, t, a) => { if (a.sp > 1) M.walk(p, t, a); p[G.BX] = -.6; p[G.BY] = 2.3; p[G.BZ] = -.6; },
  play: (p, t, a) => { M.sitFloor(p, t, a); hands(p, [-.6 + .3 * sin(t * 2.2), 2.1, -1.9 + .5 * max(0, sin(t * 3))], [-.6, 2.1 + .2 * cos(t * 2), -1.9 + .5 * max(0, sin(t * 3 + 2))]); p[G.NP] = .22 + .1 * sin(t * 1.4); p[G.MO] = .5 * max(0, sin(t * .7)); },
  jump: (p, t, a) => { const k = abs(sin(t * 5)); p[G.HZ] = -.4 + .9 * k; p[G.LZ] = p[G.RZ_] = max(0, .9 * k - .3); hands(p, [1.2, .4, -.8 + 2.2 * k]); p[G.MO] = .7; p[G.BR] = .12; p[G.LP] = p[G.RPP] = .5 * k; },
  // Assis.
  sit: (p, t, a) => { seated(p, a); breathe(p, t); glance(p, t, a.seed); const s = a.kid ? .8 * sin(t * 3.4 + a.seed) : 0; p[G.LY] += s; p[G.RY] -= s; },
  sitPhone: (p, t, a) => { seated(p, a); breathe(p, t); hands(p, [-.75, 1.9, -1.55], [-.55, 2.05, -1.2 + .05 * sin(t * 13)]); p[G.NP] = .36; p[G.CP] = .1; },
  sitSleep: (p, t, a) => { seated(p, a, 3.2); const k = (t * .16 + a.seed) % 1, n = ss(0, .7, k) * (1 - ss(.86, .9, k)); p[G.CP] = -.12; p[G.NP] = .12 + .42 * n; p[G.NR] = .2; p[G.EO] = .04; p[G.MO] = .45 * (.5 + .5 * sin(t * 1.6)); breathe(p, t, 1.8); hands(p, [-1.0, 1.55, -2.1]); },
  sitSlump: (p, t, a) => { seated(p, a); breathe(p, t); p[G.CP] = .5; p[G.NP] = .1; hands(p, [-.6, 1.6, -1.9]); glance(p, t, a.seed, .4); },
  sitTap: (p, t, a) => { seated(p, a); breathe(p, t); p[G.RPP] = -.35 * abs(sin(t * 8)); hands(p, [-1.9, 1.5, -1.55], [-1.9, 1.7, -1.8]); p[G.BR] = -.1; glance(p, t * 1.6, a.seed); },
  sitWatch: (p, t, a) => { seated(p, a); breathe(p, t); const k = ss(.2, .5, sin(t * .8 + a.seed)); hands(p, [-1.1, 1.75, -2 + 1.0 * k], null); p[G.NP] = .34 * k; p[G.NW] = .2 * k; },
  sitTalk: (p, t, a) => { M.talk(p, t, a); const h = [p[G.AX], p[G.AY], p[G.AZ], p[G.BX], p[G.BY], p[G.BZ]]; seated(p, a); for (let i = 0; i < 6; i++) p[G.AX + i] = h[i]; p[G.NW] = .55 * (a.toward ?? 1); },
  sitRead: (p, t, a) => { seated(p, a); breathe(p, t); hands(p, [-.6, 2.0, -1.45], [-.6, 2.0, -1.45]); p[G.NP] = .26; p[G.BZ] += .5 * ss(.96, 1, sin(t * .9 + a.seed)); },
  sitArm: (p, t, a) => { seated(p, a); breathe(p, t); const i = a.toward === 1 ? G.BX : G.AX; p[i] = .1; p[i + 1] = 2.2; p[i + 2] = -1.5; glance(p, t, a.seed, .5); },   // le bras tendu à qui le soigne
  sitCross: (p, t, a) => { seated(p, a); breathe(p, t); glance(p, t, a.seed); const s = sin(t * 2.6 + a.seed); p[G.RX] = 1.05; p[G.RY] = 2.75; p[G.RZ_] = p[G.HZ] + 2.05 + .1 * s; p[G.RPP] = .15 + .18 * s; p[G.CP] = -.05; hands(p, [-.9, 1.7, -1.85], [-1.0, 1.75, -1.7]); },   // les jambes croisées, le pied qui bat
  sitCoudes: (p, t, a) => { seated(p, a); breathe(p, t); const n = ss(.1, .5, sin(t * .45 + a.seed * 4)); p[G.CP] = .52; p[G.NP] = .1 + .16 * n; hands(p, [-.95, 1.95, -1.5 + 1.55 * n]); p[G.EO] = 1 - .6 * n; p[G.LX] = .4; p[G.RX] = -.4; },   // les coudes aux genoux, la tête dans les mains
  sitEtire: (p, t, a) => { seated(p, a); breathe(p, t); const k = ep(t, 9, 2.8), b = ep(t, 9, 2.6, -4); main(p, G.AX, .4, .4, 3, k); main(p, G.BX, .4, .4, 3, k); main(p, G.BX, -.75, 1.85, .95, b); p[G.CP] -= .16 * k; p[G.NP] -= .12 * (k + b); p[G.EO] = 1 - .94 * max(k, b); p[G.MO] = max(.4 * k, 1.1 * b); p[G.LY] += .5 * k; p[G.RY] += .5 * k; },
  // Au bord du lit, les jambes dans le vide : on s'y assoit avant de s'allonger, et avant de se relever.
  sitEdge: (p, t, a) => { seated(p, a); breathe(p, t); hands(p, [.45, .1, -2.75]); p[G.CP] = .1; p[G.NP] = .08; const s = .3 * sin(t * 3); p[G.LY] += s; p[G.RY] -= s; },
  sitLeg: (p, t, a) => { seated(p, a); breathe(p, t); p[G.RY] = 4.0; p[G.RZ_] = p[G.HZ] + 1.9; p[G.RPP] = -.5; hands(p, [.7, -.4, -2.5], [.7, -.4, -2.5]); p[G.CP] = -.1; p[G.NP] = .22; },
  sitFloor: (p, t, a) => { p[G.HZ] = -3.95; p[G.LY] = p[G.RY] = 2.7; p[G.LX] = .9; p[G.RX] = -.9; p[G.LP] = p[G.RPP] = -.9; p[G.LZ] = p[G.RZ_] = .15; breathe(p, t); p[G.CP] = .2; hands(p, [-.3, 1.9, -2.0]); },
  type2: (p, t, a) => { M.type(p, t, a); const h = [p[G.AX], p[G.AY], p[G.AZ], p[G.BX], p[G.BY], p[G.BZ]]; seated(p, a, 2.2); for (let i = 0; i < 6; i++) p[G.AX + i] = h[i]; },
  // À demi couché dans un fauteuil de soin.
  recline: (p, t, a) => { seated(p, a); feetAt(p, 4.1, 5.3 / a.scale - .75); p[G.LP] = p[G.RPP] = -1.0; p[G.CP] = -.07; p[G.NP] = .06; hands(p, [1.0, 1.1, -2.45]); breathe(p, t, 1.2); glance(p, t, a.seed, .6); },
  reclineSleep: (p, t, a) => { M.recline(p, t, a); p[G.EO] = .03; p[G.NR] = .22; p[G.NW] = .3; p[G.MO] = .3 * (.5 + .5 * sin(t * 1.5)); },
  // Dans le fauteuil roulant.
  ride: (p, t, a) => { seated(p, a); feetAt(p, 3.1 / a.scale, 1.15 / a.scale); p[G.LP] = p[G.RPP] = -.1; p[G.CP] = -.06; hands(p, [.4, 1.3, -2.15]); breathe(p, t); glance(p, t, a.seed, .7); },
  rideLeg: (p, t, a) => { M.ride(p, t, a); p[G.RY] = 4.3; p[G.RZ_] = p[G.HZ] + 2.1; p[G.RPP] = -.4; },
  // Couché : tout le corps bascule autour du bassin ; le buste suit le dossier (a.back).
  lie: (p, t, a) => { p[G.RP] = -PI / 2; const b = (a.back ?? .5); p[G.CP] = b * .62; p[G.HP] = 0; p[G.NP] = b * .25 + .1; breathe(p, t, .8); hands(p, [.35, .5, -2.9], [.35, .5, -2.9]); p[G.LP] = -.25 + .12 * max(0, sin(t * 1.1 + a.seed)); p[G.RPP] = -.25 - .1 * max(0, sin(t * .9 + a.seed + 2)); p[G.LX] = .25; p[G.RX] = -.25; p[G.LY] = p[G.RY] = -.45; const n = noise(t * .4, a.seed); p[G.NW] = .6 * ss(.3, .6, abs(n)) * Math.sign(n); },
  lieHurt: (p, t, a) => { M.lie(p, t, a); hands(p, [-1.2, 1.4, -2.1], [-1.2, 1.5, -2.4]); p[G.NR] = .07 * sin(t * .8); p[G.EO] = .3; p[G.BR] = -.14; p[G.MO] = .5 * max(0, sin(t * 1.3)); const k = max(0, sin(t * .5)); p[G.LY] = -.4 + .1 * k; p[G.LZ] = .5 + .9 * k; p[G.LP] = .1 + .4 * k; },   // un genou qui se plie, le talon reste posé
  lieSleep: (p, t, a) => { M.lie(p, t, a); p[G.EO] = .03; p[G.NW] = .4; p[G.NR] = .12; p[G.MO] = .35 * (.5 + .5 * sin(t * 1.5)); },
  lieOut: (p, t, a) => { M.lie(p, t, a); p[G.EO] = .03; p[G.NW] = .15; if (a.cpr) p[G.CP] += .05 * sin(t * 11.5); hands(p, [1.0, .1, -2.8]); },
  liePhone: (p, t, a) => { M.lie(p, t, a); hands(p, null, [-.6, 2.2, -.9]); p[G.NW] = 0; },
  lieBaby: (p, t, a) => { M.lie(p, t, a); hands(p, [-1.1, 1.75, -1.75], [-1.3, 1.9, -2.1]); p[G.NP] += .12; p[G.NW] = .18; p[G.MO] = .25 + .2 * max(0, sin(t * .8)); p[G.BR] = .12; },
  lieRead: (p, t, a) => { M.lie(p, t, a); hands(p, [-.6, 2.0, -1.35], [-.6, 2.0, -1.35]); p[G.NW] = .1 * sin(t * 1.4); },
  lieTalk: (p, t, a) => { M.lie(p, t, a); p[G.NW] = .75 * (a.toward ?? 1); p[G.MO] = max(0, sin(t * 11 + a.seed)) * ss(-.2, .2, sin(t * .9 + a.seed * 5)); hands(p, [.1, 1.2 + .5 * sin(t * 1.4), -2.2 + .5 * sin(t * 1.4)], null); },
  lieLabor: (p, t, a) => { M.lie(p, t, a); const k = ss(-.2, .8, sin(t * .9)); hands(p, [.9, .7, -2.9 + .2 * k], [-1.0, 1.7, -2.5]); p[G.CP] += .07 * k; p[G.EO] = 1 - .85 * k; p[G.BR] = -.14 * k; p[G.MO] = .3 + .5 * k; p[G.LY] = p[G.RY] = -.3; p[G.LZ] = p[G.RZ_] = 1.6; p[G.LP] = p[G.RPP] = .6; },
  lieArm: (p, t, a) => { M.lie(p, t, a); const q = [.9, .9, -2.7], d = a.toward ?? -1; hands(p, d > 0 ? null : q, d > 0 ? q : null); p[G.NW] = .5 * d; },
};
const floor3 = (t, d) => { const k = Math.floor(t / d) % 3, n = (k + 1) % 3, u = ss(.75, 1, (t / d) % 1); return (k + (n - k) * u) - 1; };
export const POSES = Object.keys(M);

/* ---------- Un corps ---------- */
export const newBody = () => ({ cur: new Float32Array(NP), from: new Float32Array(NP), tgt: new Float32Array(NP), name: "", bt: 1, bd: .3, t: 0, blink: 1 + Math.random() * 4, ph: Math.random(), sp: 0 });
const LOCO = { walk: 1, limp: 1, crutch: 1, push: 1, cloche: 1, traine: 1, petit: 1, raide: 1, canne: 1, roule: 1 }, PAS = { cloche: .72, traine: .72, petit: .58, raide: .82, canne: .8, roule: .66 };      // PAS : la foulée, par rapport à une marche libre

/** Avance un corps de dt : pose voulue, distance parcourue depuis l'image d'avant (en unités). */
export const animate = (b, a, pose, dt, moved, held) => {
  const v = dt > 0 ? abs(moved) / dt : 0; b.sp += (v - b.sp) * min(1, 10 * dt);
  a.sp = b.sp;
  // La foulée s'allonge avec la vitesse ; la phase avance avec la distance : le pied posé reste où il est.
  const u = b.sp / a.scale; let S = clamp(2.2 + .095 * u, 2.0, 5.2) ; const Du = u > 26 ? .42 : a.old ? .62 : .55; S *= (1 - .45 * (a.cote || 0)) * (PAS[pose] || 1) * (a.pas ?? 1); a.S = S; a.Du = Du;
  if (LOCO[pose]) b.ph = (((b.ph + moved / a.scale / (S / Du)) % 1) + 1) % 1;
  a.ph = b.ph;
  // Un rien d'élastique : le corps s'étire quand il monte, se tasse quand le pied reçoit.
  const sq = LOCO[pose] ? .032 * cos(TAU * 2 * (b.ph - Du / 2)) * min(1, u / 9) : pose.startsWith("lie") ? 0 : .007 * sin(b.t * 1.9); b.sq = (b.sq || 0) + (sq - (b.sq || 0)) * min(1, 16 * dt);
  if (b.name !== pose) { b.from.set(b.cur); if (!b.name) b.bt = 1; else b.bt = 0; b.bd = M[pose] && (pose.startsWith("lie") !== b.name.startsWith("lie")) ? .75 : pose.startsWith("lie") ? .9 : (pose.startsWith("sit") !== b.name.startsWith("sit")) ? .5 : LOCO[pose] && LOCO[b.name] ? .2 : .32; b.name = pose; b.t = 0; }
  else if ((b.held || null) !== (held || null)) { b.from.set(b.cur); b.bt = 0; b.bd = .35; }   // ce que l'on tient change : la main y va
  b.held = held;
  b.gw = clamp((b.gw || 0) + (a.grip ? 1 : -1) * dt * 4, 0, 1); if (a.grip) b.grip = a.grip; b.t += dt; b.bt = min(1, b.bt + dt / b.bd);
  const p = b.tgt; base(p); M[pose](p, b.t + a.seed * 10 * (pose === "call" || pose === "buy" ? 0 : 1), a);
  // À chacun sa marche : les bras, les hanches, le port, l'entrain.
  if (pose === "walk" && a.bras != null) { const k = a.bras; p[G.AY] = .3 + (p[G.AY] - .3) * k; p[G.BY] = .3 + (p[G.BY] - .3) * k; p[G.HX] *= a.hanche; p[G.HR] *= a.hanche; p[G.HW] *= a.hanche; p[G.CP] += a.port; p[G.NP] -= a.port * .7; p[G.LX] += a.ecart; p[G.RX] -= a.ecart; }
  if (held && HOLDS[held]) HOLDS[held](p, b.t + a.seed * 10);
  if (a.old && !pose.startsWith("lie")) { p[G.CP] += .16; p[G.NP] -= .08; }
  souffre(b, a, p, pose, held, dt);
  if (a.tuck) { p[G.LP] = p[G.RPP] = 1.0; p[G.LX] = .05; p[G.RX] = -.05; p[G.LY] = p[G.RY] = 0; p[G.LZ] = p[G.RZ_] = .1 * max(0, sin(b.t * .23 + a.seed * 9)); }   // sous la couette
  // Ce qui s'ajoute : une toux, un sursaut, un regard vers quelqu'un.
  if (a.cough > 0) { a.cough -= dt; b.toux = min(1, (b.toux || 0) + 5 * dt); const k = max(0, sin(a.cough * 14)) * min(1, a.cough * 3) * b.toux; p[G.CP] += .24 * k; p[G.NP] += .16 * k; const m = min(b.toux, a.cough * 4); p[G.BX] += (-.75 - p[G.BX]) * m; p[G.BY] += (1.75 - p[G.BY]) * m; p[G.BZ] += (.95 - p[G.BZ]) * m; p[G.MO] = k; p[G.EO] = min(p[G.EO], 1 - .8 * k); } else b.toux = 0;
  if (a.hop > 0) { a.hop -= dt; const k = sin(PI * clamp(a.hop / .35, 0, 1)); p[G.HZ] += .5 * k; p[G.LZ] += .5 * k; p[G.RZ_] += .5 * k; }
  if (a.gaze != null && !pose.startsWith("lie")) p[G.NW] = clamp(a.gaze, -1.1, 1.1);
  b.blink -= dt; if (b.blink < 0) b.blink = 1.6 + Math.random() * 4; if (b.blink < .13) p[G.EO] = min(p[G.EO], .06);
  if (b.bt < 1) { const e = b.bt * b.bt * (3 - 2 * b.bt), o = pose.startsWith("lie") ? e : e + .06 * sin(PI * e) * (1 - e); for (let i = 0; i < NP; i++) b.cur[i] = b.from[i] + (p[i] - b.from[i]) * o; } else b.cur.set(p);
  // Se lever ou s'allonger : le bassin monte un peu au passage, et les pieds passent par-dessus le bord.
  if (b.bt < 1 && b.bd === .75) { const k = sin(PI * b.bt), j = b.from[G.RP] || p[G.RP] ? 1.9 * sin(PI * b.bt ** .7) : 0; b.cur[G.HZ] += .6 * k; b.cur[G.LZ] += j; b.cur[G.RZ_] += j; }
};

/* ---------- Les pieds au sol ----------
   La pose dit où les pieds devraient être ; ici on les tient là où ils se sont posés, dans le monde. En marche, un pied posé ne bouge
   plus tant qu'il porte, même si le corps tourne ou se décale ; sur place, on ne pivote pas comme une toupie : un pied, puis l'autre. */
const wr = (v) => { while (v > PI) v -= TAU; while (v < -PI) v += TAU; return v; };
/** marche : la pose avance avec les pas ; d : la direction du pas, dans le repère du corps [dehors, devant] ; recule : la phase court à l'envers. */
export const poser = (b, a, x, y, h, dt, marche, d, recule) => {
  const p = b.cur, s = a.scale, c = cos(h - PI / 2) * s, n = sin(h - PI / 2) * s, F = (b.pl ??= [{ u: 1 }, { u: 1 }]); b.fw ??= [0, 0];
  for (const i of b.pied ? [1, 0] : [0, 1]) {
    const f = F[i], k = i ? G.RX : G.LX, side = PV[i ? 10 : 7][0], g = p[k + 1], lx = side + p[k] + (marche ? g * d[0] : 0), ly = marche ? g * d[1] : g, wx = x + c * lx - n * ly, wy = y + n * lx + c * ly;
    if (f.x == null || Math.hypot(f.x - wx, f.y - wy) > 7 * s) { f.x = wx; f.y = wy; f.w = h; f.u = 1; f.sol = false; f.ox = f.oy = f.ow = 0; }
    let X = f.x, Y = f.y, w = f.w;
    if (marche) {
      const q = (b.ph + i * .5) % 1; f.u = 1;
      if (q < a.Du) { f.sol = true; const e = Math.hypot(wx - X, wy - Y), m = 1.7 * s; if (e > m) { X += (wx - X) * (1 - m / e); Y += (wy - Y) * (1 - m / e); } const t = wr(h - w); if (abs(t) > .9) w = h - Math.sign(t) * .9; }
      else { if (f.sol !== false) { f.sol = false; f.ox = X - wx; f.oy = Y - wy; f.ow = wr(w - h); } let u = (q - a.Du) / (1 - a.Du); if (recule) u = 1 - u; const e = 1 - ss(0, .85, u); X = wx + f.ox * e; Y = wy + f.oy * e; w = h + f.ow * e; }
    } else {
      f.sol = null; const e = Math.hypot(wx - X, wy - Y), t = wr(h - w);
      if (f.u >= 1 && F[1 - i].u >= 1 && (e > .5 * s || abs(t) > .38)) { f.u = 0; f.ax = X; f.ay = Y; f.aw = w; b.pied = 1 - i; }
      if (f.u < 1) { f.u = min(1, f.u + dt / .23); const v = ss(0, 1, f.u); X = f.ax + (wx - f.ax) * v; Y = f.ay + (wy - f.ay) * v; w = f.aw + wr(h - f.aw) * v; p[k + 2] += .85 * sin(PI * f.u); p[k + 3] += .3 * sin(PI * f.u); }
      else if (e > 1.9 * s) { X += (wx - X) * (1 - 1.9 * s / e); Y += (wy - Y) * (1 - 1.9 * s / e); }
    }
    f.x = X; f.y = Y; f.w = w; const dx = X - x, dy = Y - y; p[k] = (c * dx + n * dy) / (s * s) - side; p[k + 1] = (c * dy - n * dx) / (s * s); b.fw[i] = wr(w - h);
  }
  // Le bassin suit les pieds, le buste reste au cap : on se dévisse en tournant.
  const v = clamp((b.fw[0] + b.fw[1]) * .5, -.7, .7) * .45; p[G.HW] += v; p[G.CW] -= v;
};
/** Assis, couché, emporté : les pieds ne tiennent plus le sol. */
export const lacher = (b) => { b.pl = null; if (b.fw) b.fw[0] = b.fw[1] = 0; };

/* ---------- Le squelette ---------- */
// Matrices 3 × 4, en ligne : [m00 m01 m02 tx, m10 ...].
const mul = (o, a, b) => { for (let r = 0; r < 12; r += 4) { const x = a[r], y = a[r + 1], z = a[r + 2]; const c0 = x * b[0] + y * b[4] + z * b[8], c1 = x * b[1] + y * b[5] + z * b[9], c2 = x * b[2] + y * b[6] + z * b[10], c3 = x * b[3] + y * b[7] + z * b[11] + a[r + 3]; o[r] = c0; o[r + 1] = c1; o[r + 2] = c2; o[r + 3] = c3; } return o; };
/** Rotation (penché p vers l'avant, incliné r sur le côté, tourné w) puis translation. */
const rot = (o, p, r, w, x, y, z) => {
  const cp = cos(p), sp = sin(p), cr = cos(r), sr = sin(r), cw = cos(w), sw = sin(w);
  // R = Rz(w) · Rx(p) · Ry(r), avec Rx : z -> y (vers l'avant).
  const a0 = cr, a1 = 0, a2 = sr, b0 = -sp * sr, b1 = cp, b2 = sp * cr, c0 = -cp * sr, c1 = -sp, c2 = cp * cr;
  o[0] = cw * a0 - sw * b0; o[1] = cw * a1 - sw * b1; o[2] = cw * a2 - sw * b2; o[3] = x; o[4] = sw * a0 + cw * b0; o[5] = sw * a1 + cw * b1; o[6] = sw * a2 + cw * b2; o[7] = y; o[8] = c0; o[9] = c1; o[10] = c2; o[11] = z; return o;
};
const mats = () => Array.from({ length: 16 }, () => new Float64Array(12));
const W = mats(), T = new Float64Array(12), T2 = new Float64Array(12), ROOT = new Float64Array(12);
/** Un membre à deux os, de A vers B, le pli tiré vers la direction k. Remplit o0 et o1 (repères au pli et à l'attache). */
const limb = (o0, o1, ax, ay, az, bx, by, bz, l0, l1, kx, ky, kz, sg, r0 = l0, r1 = l1) => {
  let dx = bx - ax, dy = by - ay, dz = bz - az, d = Math.hypot(dx, dy, dz) || 1e-6; const full = (l0 + l1) * .999; let st = 1;
  if (d > full) { st = min(1.22, d / full); if (d > full * st) { const q = full * st / d; dx *= q; dy *= q; dz *= q; d = full * st; } }
  const a = l0 * st, b = l1 * st; d = max(d, abs(a - b) + .02); const ux = dx / d, uy = dy / d, uz = dz / d;
  let kd = kx * ux + ky * uy + kz * uz, px = kx - ux * kd, py = ky - uy * kd, pz = kz - uz * kd, pl = Math.hypot(px, py, pz) || 1; px /= pl; py /= pl; pz /= pl;
  const m = (a * a - b * b + d * d) / (2 * d), h = Math.sqrt(max(0, a * a - m * m)), jx = ax + ux * m + px * h, jy = ay + uy * m + py * h, jz = az + uz * m + pz * h;
  // Chaque os : -z le long de l'os, +y vers l'avant du pli (sg : +1 un genou, -1 un coude).
  const set = (o, x0, y0, z0, x1, y1, z1, len, st) => {
    const vx = (x1 - x0) / len, vy = (y1 - y0) / len, vz = (z1 - z0) / len; let q = px * vx + py * vy + pz * vz, fx = (px - vx * q) * sg, fy = (py - vy * q) * sg, fz = (pz - vz * q) * sg; const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
    const zx = -vx, zy = -vy, zz = -vz, xx = fy * zz - fz * zy, xy = fz * zx - fx * zz, xz = fx * zy - fy * zx;
    o[0] = xx; o[1] = fx; o[2] = zx * st; o[3] = x0; o[4] = xy; o[5] = fy; o[6] = zy * st; o[7] = y0; o[8] = xz; o[9] = fz; o[10] = zz * st; o[11] = z0;
  };
  set(o0, ax, ay, az, jx, jy, jz, a, a / r0); set(o1, jx, jy, jz, ax + dx, ay + dy, az + dz, Math.hypot(ax + dx - jx, ay + dy - jy, az + dz - jz) || 1e-6, b / r1);
};
let PV = null;
export const setPivots = (lib) => { PV = lib.bones.map((n) => lib.pivots[n]); };
const HIPS = 0, CHEST = 1, HEAD = 2;
/** Écrit les os d'une personne dans rows à partir de o ; rend où est le haut de sa tête dans le monde. */
export const writeBody = (rows, o, b, a, x, y, z, h) => {
  const p = b.cur, s = a.scale, c = cos(h - PI / 2) * s, n = sin(h - PI / 2) * s, lg = a.large || 1, lm = 1 + (lg - 1) * .75;
  ROOT[0] = c; ROOT[1] = -n; ROOT[2] = 0; ROOT[3] = x; ROOT[4] = n; ROOT[5] = c; ROOT[6] = 0; ROOT[7] = y; ROOT[8] = 0; ROOT[9] = 0; ROOT[10] = s * (1 + (b.sq || 0)); ROOT[11] = z;
  if (p[G.RP]) {                                    // couché : bascule autour du bassin, le dos à la hauteur du matelas
    const r = p[G.RP], k = min(1, -r / (PI / 2)); rot(T, r, 0, 0, 0, 0, 0); const lz = ((a.bedZ ?? 7) / s + 1.25);
    // Le bassin debout est en (0, 0, HIPZ) ; couché, il est en (0, 0, lz).
    T[3] = 0; T[7] = -(T[6] * HIPZ); T[11] = (HIPZ + (lz - HIPZ) * k) - T[10] * HIPZ; mul(ROOT, ROOT, T);
  }
  const hx = p[G.HX], hy = p[G.HY], hz = HIPZ + p[G.HZ] + p[G.RZ], w = W;
  rot(w[HIPS], p[G.HP], p[G.HR], p[G.HW], hx, hy, hz);
  rot(T, p[G.CP], p[G.CR], p[G.CW], 0, 0, PV[1][2] - HIPZ); mul(w[CHEST], w[HIPS], T);
  const hs = a.head ?? 1; rot(T, p[G.NP], p[G.NR], p[G.NW], 0, 0, PV[2][2] - PV[1][2]); for (let i = 0; i < 12; i++) if (i % 4 < 3) T[i] *= hs; mul(w[HEAD], w[CHEST], T);
  // Les jambes : de la hanche à la cheville voulue, genou vers l'avant.
  for (const [k0, sx, f] of [[7, 1, G.LX], [10, -1, G.RX]]) {
    const pv = PV[k0], q = w[HIPS], rx = pv[0], rz = pv[2] - HIPZ, ax = q[0] * rx + q[2] * rz + q[3], ay = q[4] * rx + q[6] * rz + q[7], az = q[8] * rx + q[10] * rz + q[11];
    const e = 1 + p[G.ST], fw = b.fw ? b.fw[sx > 0 ? 0 : 1] : 0, gw = fw * .6; limb(w[k0], w[k0 + 1], ax, ay, az, pv[0] + p[f], p[f + 1], PV[k0 + 2][2] + p[f + 2], (pv[2] - PV[k0 + 1][2]) * e, (PV[k0 + 1][2] - PV[k0 + 2][2]) * e, sx * .12 - sin(gw), cos(gw), .15, 1, pv[2] - PV[k0 + 1][2], PV[k0 + 1][2] - PV[k0 + 2][2]);
    const sh = w[k0 + 1], L1 = PV[k0 + 1][2] - PV[k0 + 2][2]; rot(w[k0 + 2], p[f + 3], 0, fw - sx * .1, -sh[2] * L1 + sh[3], -sh[6] * L1 + sh[7], -sh[10] * L1 + sh[11]);
  }
  // Les bras : de l'épaule à la main voulue, dans le repère du buste, coude vers l'arrière et le dehors.
  for (const [k0, sx, f] of [[3, 1, G.AX], [5, -1, G.BX]]) {
    const pv0 = PV[k0], pv = [pv0[0] * lg, pv0[1], pv0[2]], sz = pv[2] - PV[1][2], gw = b.gw || 0, gp = gw && b.grip && b.grip[sx > 0 ? 0 : 1];
    // Une main posée sur quelque chose de précis (un manche, une poignée) : on vise ce point du monde, pas une pose.
    if (gp && gw > .01) {
      const q = w[CHEST], P3 = (x, y, z, r) => q[r] * x + q[r + 1] * y + q[r + 2] * z + q[r + 3], hx_ = pv[0] + sx * p[f], hy_ = p[f + 1], hz_ = sz + p[f + 2], dx = gp[0] - x, dy = gp[1] - y, s2 = s * s, gx = (c * dx + n * dy) / s2, gy = (-n * dx + c * dy) / s2, gz = (gp[2] - z) / s;
      const t0 = P3(hx_, hy_, hz_, 0), t1 = P3(hx_, hy_, hz_, 4), t2 = P3(hx_, hy_, hz_, 8);
      const g = gw * gw * (3 - 2 * gw); limb(w[k0], w[k0 + 1], P3(pv[0], 0, sz, 0), P3(pv[0], 0, sz, 4), P3(pv[0], 0, sz, 8), t0 + (gx - t0) * g, t1 + (gy - t1) * g, t2 + (gz - t2) * g, pv[2] - PV[k0 + 1][2], 1.72, sx * .55, -1, -.35, -1); continue;
    }
    limb(T, T2, pv[0], 0, sz, pv[0] + sx * p[f], p[f + 1], sz + p[f + 2], pv[2] - PV[k0 + 1][2], 1.72, sx * .55, -1, -.35, -1);
    mul(w[k0], w[CHEST], T); mul(w[k0 + 1], w[CHEST], T2);
  }
  // Le visage : les yeux se ferment, la bouche s'ouvre, les sourcils bougent.
  const face = (i, sz_, dz) => { const pv = PV[i], q = PV[HEAD]; T[0] = 1; T[1] = 0; T[2] = 0; T[3] = pv[0]; T[4] = 0; T[5] = 1; T[6] = 0; T[7] = pv[1] - q[1]; T[8] = 0; T[9] = 0; T[10] = sz_; T[11] = pv[2] - q[2] + dz; mul(w[i], w[HEAD], T); };
  face(13, p[G.EO], 0); face(14, .55 + p[G.MO], 0); face(15, 1, p[G.BR]);
  for (let i = 0; i < 16; i++) {
    const m = w[i], pv = PV[i], q = o + i * 12; mul(T, ROOT, m); if (lg !== 1 && i !== HEAD && i < 13 && i !== 9 && i !== 12) { const k = i < 2 ? lg : lm; for (let r = 0; r < 12; r += 4) { T[r] *= k; T[r + 1] *= k; } }      // la carrure : le tronc et les membres s'élargissent, pas les os ni la tête
    // Du repère de repos au repère de l'os : on retire le pivot.
    for (let r = 0; r < 3; r++) { const k = r * 4; rows[q + k] = T[k]; rows[q + k + 1] = T[k + 1]; rows[q + k + 2] = T[k + 2]; rows[q + k + 3] = T[k + 3] - T[k] * pv[0] - T[k + 1] * pv[1] - T[k + 2] * pv[2]; }
    if (i === HEAD) { b.hx = T[3] + T[2] * 5.2; b.hy = T[7] + T[6] * 5.2; b.hz = T[11] + T[10] * 5.2; b.mx = T[3] + T[2] * 1.4 + T[1] * 2.6; b.my = T[7] + T[6] * 1.4 + T[5] * 2.6; b.mz = T[11] + T[10] * 1.4 + T[9] * 2.6; }
  }
};

/** Un objet rigide : sa position, son cap (l'avant du modèle est +y), sa taille ; puis des os qui bougent autour de leur pivot. */
export const writeRigid = (rows, o, x, y, z, h, sx = 1, sy = sx, sz = sx, nb = 1) => {
  const c = cos(h - PI / 2), n = sin(h - PI / 2);
  for (let i = 0; i < nb; i++) { const q = o + i * 12; rows[q] = c * sx; rows[q + 1] = -n * sy; rows[q + 2] = 0; rows[q + 3] = x; rows[q + 4] = n * sx; rows[q + 5] = c * sy; rows[q + 6] = 0; rows[q + 7] = y; rows[q + 8] = 0; rows[q + 9] = 0; rows[q + 10] = sz; rows[q + 11] = z; }
};
/** Fait tourner l'os i autour de son pivot : p penche vers l'avant (roue, dossier), r penche sur le côté, w tourne à plat (porte). */
export const turnBone = (rows, o, i, pv, p, r = 0, w = 0, k = 1) => {
  const q = o + i * 12; for (let j = 0; j < 12; j++) T2[j] = rows[q + j]; rot(T, p, r, w, 0, 0, 0); for (let j = 0; j < 12; j++) if (j % 4 < 3) T[j] *= k;
  for (let j = 0; j < 3; j++) T[j * 4 + 3] = pv[j] - (T[j * 4] * pv[0] + T[j * 4 + 1] * pv[1] + T[j * 4 + 2] * pv[2]);
  mul(T2, T2, T); for (let j = 0; j < 12; j++) rows[q + j] = T2[j];
};
/** Un manche qui va du point du sol f au point t : l'os 0 est le manche, l'os 1 la semelle, à plat, tournée vers w. */
export const writeStick = (rows, o, f, t, w) => {
  let dx = t[0] - f[0], dy = t[1] - f[1], dz = t[2] - f[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  let ax = 1 - dx * dx, ay = -dx * dy, az = -dx * dz; const al = Math.hypot(ax, ay, az) || 1; ax /= al; ay /= al; az /= al; const bx = dy * az - dz * ay, by = dz * ax - dx * az, bz = dx * ay - dy * ax, c = cos(w), n = sin(w);
  rows.set([ax, bx, dx, f[0], ay, by, dy, f[1], az, bz, dz, f[2]], o); rows.set([c, -n, 0, f[0], n, c, 0, f[1], 0, 0, 1, f[2]], o + 12);
};
