// Les murs d'un hôpital, d'un seul tenant. On pose toutes les épaisseurs du plan sur une même grille et on n'en garde que le contour :
// deux murs qui se croisent, se touchent ou se suivent ne font plus qu'un. Rien ne se double, rien ne se traverse, rien ne scintille.
//
// La sortie a la forme du décor de Blender (art/build.py : 20 octets par sommet), rangée par morceaux : un par salle, qui tombe et
// s'éteint avec elle, et un par bout de galerie ou de façade. gl.js les envoie à la carte la première fois qu'il les dessine.
import { guides, TEINTES } from "./couloirs.js";
import { pansGalerie } from "./hopital.js";
const FL = 1.21, EP = 1.8, h = EP / 2, CADRE = .5, HAUT = 6.2, COIFFE = 6.7, CORR = 46;
const VIDE = 0, MUR = 1, HUIS = 3;                       // une huisserie compte comme du mur pour ses voisins, mais se dessine à part
const rgb = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), C = { mur: rgb("#FFFDF8"), fac: rgb("#FFF3E0"), pli: rgb("#9CCFD8"), plf: rgb("#E9A15B"), top: rgb("#34507A"), huis: rgb("#DCE4EC"), soc: rgb("#D9CFC0"), bois: rgb("#EFC48A"), inox: rgb("#9FB0C0"), rail: rgb("#C3CDD6"), nuit: rgb("#16205A"), fond: rgb("#E9ECEA"), liseré: rgb("#A9CBD3") };

/** Réunit les sommets pareils. Un sommet est une ligne de n entiers, que l'on écrit dans q ; met() rend son numéro, le même pour deux lignes égales. d : les lignes gardées, bout à bout. */
export const souder = (n, cap = 256) => {
  const q = new Int32Array(n); let d = new Int32Array(cap * n), t = new Int32Array(cap * 2), nb = 0;
  const cle = (l, o) => { let h = 0; for (let i = 0; i < n; i++) h = Math.imul(h ^ l[o + i], 16777619) + (h >>> 13) | 0; return (h ^ (h >>> 15)) & (t.length - 1); };
  return { q, get n() { return nb; }, get d() { return d; }, met: () => {
    let k = cle(q, 0); for (let j; (j = t[k] - 1) >= 0; k = (k + 1) & (t.length - 1)) { let i = 0; for (const o = j * n; i < n && d[o + i] === q[i];) i++; if (i === n) return j; }
    if (nb === cap) { cap *= 2; const e = new Int32Array(cap * n); e.set(d); d = e; t = new Int32Array(cap * 2); for (let j = 0; j < nb; j++) { let u = cle(d, j * n); while (t[u]) u = (u + 1) & (t.length - 1); t[u] = j + 1; } k = cle(q, 0); while (t[k]) k = (k + 1) & (t.length - 1); }
    d.set(q, nb * n); t[k] = ++nb; return nb - 1;
  } };
};

/** Le tracé : des lignes droites { ax, f (la coordonnée fixe), a, b, trous: [centre, largeur] }. C'est la seule description des murs. */
export const lignes = (H) => {
  const l = [], X = (f, a, b, trous = []) => l.push({ ax: "x", f, a, b, trous }), Y = (f, a, b, trous = []) => l.push({ ax: "y", f, a, b, trous }), G = H.galeries;
  for (const m of H.mods) { const M = m.m; if (m.v) { Y(m.x, m.y, m.y + m.w); X(m.y, m.x, m.x + CORR); X(m.y + m.w, m.x, m.x + CORR); Y(m.x + CORR, m.y, m.y + m.w, M.doors.map((d) => [m.y + d.x, d.w])); continue; } const seuil = M.id === "hall"; X(m.y, m.x, m.x + m.w, seuil ? [[m.x + M.door, 17]] : []); if (!seuil && M.id !== "sas") Y(m.x, m.y, m.y + CORR); if (!M.open) X(m.y + CORR, m.x, m.x + m.w, M.doors.map((d) => [m.x + d.x, d.w])); }
  for (const r of H.plan.rangs) {
    const x1 = r.x + r.w; Y(r.x, r.y, r.y + CORR); Y(x1, r.y, r.y + CORR); if (r.f > x1) X(r.y + CORR, x1, r.f); if (!r.k) Y(r.x, r.y + CORR, r.y + 72, r.q < 2 ? [[r.y + 59, 19]] : []); if (!G.some((g) => g.x === r.f)) Y(r.f, r.y + CORR, r.y + 72);
    // Le mur du fond : celui des salles d'en dessous, s'il y en a ; sinon il est à lui.
    let u = r.x; for (const m of H.mods.filter((m) => m.k === r.k && m.y === r.y + 72).sort((a, b) => a.x - b.x)) { if (m.x > u) X(r.y + 72, u, m.x); u = Math.max(u, m.x + m.w); } if (u < r.f) X(r.y + 72, u, r.f);
  }
  for (const g of G) { X(g.y0, g.x, g.x + 26); X(g.y1, g.x, g.x + 26); for (const e of [0, 1]) for (const [a, b] of pansGalerie(H, g, e)) Y(g.x + 26 * e, a, b); }
  return l;
};
/** La grille : ses lignes, et ce que contient chaque case. */
export const grille = (H) => {
  const L = lignes(H), R = []; for (const { ax, f, a, b, trous } of L) {
    const put = (u, v, t) => v - u > 1e-6 && R.push(ax === "x" ? [u, f - h, v, f + h, t] : [f - h, u, f + h, v, t]); let u = a - h;
    for (const [c, w] of [...trous].sort((p, q) => p[0] - q[0])) { put(u, c - w / 2 - CADRE, MUR); put(c - w / 2 - CADRE, c - w / 2, HUIS); put(c + w / 2, c + w / 2 + CADRE, HUIS); u = c + w / 2 + CADRE; } put(u, b + h, MUR);
  }
  const axe = (i) => [...new Set(R.flatMap((r) => [r[i], r[i + 2]]).map((v) => Math.round(v * 50) / 50))].sort((a, b) => a - b), xs = axe(0), ys = axe(1), ix = new Map(xs.map((v, i) => [v, i])), iy = new Map(ys.map((v, i) => [v, i])), nx = xs.length, ny = ys.length, g = new Uint8Array(nx * ny), Q = (v) => Math.round(v * 50) / 50;
  for (const [a, b, c, d, t] of R) for (let j = iy.get(Q(b)); j < iy.get(Q(d)); j++) for (let i = ix.get(Q(a)); i < ix.get(Q(c)); i++) g[j * nx + i] = Math.max(g[j * nx + i], t);
  return { L, xs, ys, nx, ny, g, at: (i, j) => (i < 0 || j < 0 || i >= nx - 1 || j >= ny - 1 ? VIDE : g[j * nx + i]) };
};
/** Jusqu'où un vantail peut glisser sans ressortir du mur : la porte d'à côté, ou le bout du mur. */
export const courses = (H, G = grille(H)) => {
  for (const d of H.doors) {
    const X = d.ax === "x", u = X ? G.xs : G.ys, v = X ? G.ys : G.xs, c = X ? d.x : d.y, f = X ? d.y : d.x, k = v.findIndex((z, i) => z <= f && v[i + 1] > f), plein = (i) => (X ? G.at(i, k) : G.at(k, i)) !== VIDE;
    let i = u.findIndex((z) => Math.abs(z - (c - d.w / 2)) < .03), j = u.findIndex((z) => Math.abs(z - (c + d.w / 2)) < .03); while (plein(i - 1)) i--; while (plein(j)) j++; d.a = u[i]; d.b = u[j];
  }
};

// La caméra regarde toujours depuis (1, 1, 1) et ne tourne jamais : le dos des murs n'est donc que leur trait. Un générateur : chaque yield est un endroit où l'on peut souffler (partie.js).
export const maille = function* (H) {
  const G = grille(H), { xs, ys, nx, ny, at } = G, dedans = (x, y) => H.rects.some((r) => x > r[0] - .02 && x < r[2] + .02 && y > r[1] - .02 && y < r[3] + .02);      // la couture entre une aile et sa galerie est dedans
  const chunks = new Map(), hotes = H.mods, chez = (x, y) => {
    for (const m of hotes) if (m.v ? x > m.x - h && x < m.x + CORR + h && y > m.y - h && y < m.y + m.w - h : x > m.x - h && x < m.x + m.w - h && y > m.y - h && y < m.y + CORR + h) return m; return null;
  }, chunk = (x, y) => {
    const m = chez(x, y); let k = m, ox, oy; if (m) { ox = m.x; oy = m.y; } else { const r = H.rects.findIndex((q) => x > q[0] - h && x < q[2] + h && y > q[1] - h && y < q[3] + h), R = H.rects[Math.max(0, r)], u = Math.max(0, Math.floor((x - R[0]) / 160)), v = Math.max(0, Math.floor((y - R[1]) / 72)); k = r * 1e4 + u * 100 + v; ox = R[0] + u * 160; oy = R[1] + v * 72; }
    let c = chunks.get(k); if (!c) chunks.set(k, (c = { hote: m, ox, oy, v: souder(11), l: [[], [], []] })); return c;
  };
  // Un sommet : sa place, sa normale, son trait, sa couleur. Un quadrilatère se tourne tout seul vers le côté que dit sa normale.
  const som = (c, p, n, col, k, a) => { const { q } = c.v; q[0] = Math.round((p[0] - c.ox) * 50); q[1] = Math.round((p[1] - c.oy) * 50); q[2] = Math.round(p[2] * 400); q[3] = k; for (let i = 0; i < 3; i++) { q[4 + i] = Math.round(n[i] * 127); q[7 + i] = col[i]; } q[10] = a; return c.v.met(); };
  const quad = (c, P, n, N, col, liste, k = 2, a = 255) => {
    const [p, q, r] = P, u0 = q[0] - p[0], u1 = q[1] - p[1], u2 = q[2] - p[2], w0 = r[0] - p[0], w1 = r[1] - p[1], w2 = r[2] - p[2], z = (u1 * w2 - u2 * w1) * n[0] + (u2 * w0 - u0 * w2) * n[1] + (u0 * w1 - u1 * w0) * n[2], t = c.l[liste];
    let i = som(c, p, N ? N[0] : n, col, k, a), j = som(c, q, N ? N[1] : n, col, k, a), l = som(c, r, N ? N[2] : n, col, k, a), m = som(c, P[3], N ? N[3] : n, col, k, a); if (z < 0) { [i, m] = [m, i]; [j, l] = [l, j]; }
    if (i !== j && j !== l && i !== l) t.push(i, j, l); if (i !== l && l !== m && i !== m) t.push(i, l, m);
  };
  // Vue dans l'axe de la caméra, une normale ne pousse le trait nulle part : ce sommet reste où il est.
  const FIXE = [.5774, .5774, .5774], uni = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
  /** Un pavé seul : ses trois faces vues, et les trois autres pour le trait. */
  const pave = (c, x0, y0, z0, x1, y1, z1, col, trait = 2) => {
    const S = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0], N = (x, y, z) => uni([x * 2 - 1, y * 2 - 1, z * 2 - 1]);
    for (const [n, q] of [[[1, 0, 0], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]]], [[0, 1, 0], [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]]], [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]]]) {
      quad(c, q.map((s) => S(...s)), n, null, col, 0, trait); if (trait) { const o = q.map((s) => s.map((v, i) => (n[i] ? 0 : v))); quad(c, o.map((s) => S(...s)), n.map((v) => -v), o.map((s) => N(...s)), col, 1, trait); }
    }
  };
  // Vers où le contour s'écarte à chaque nœud : droit devant le long d'un mur, en biais dans un angle.
  const ecart = (i, j) => { const a = at(i - 1, j - 1) ? 1 : 0, b = at(i, j - 1) ? 1 : 0, c = at(i - 1, j) ? 1 : 0, d = at(i, j) ? 1 : 0, s = a + b + c + d; return s === 0 || s === 4 ? [0, 0] : s === 2 && a === d ? [NaN, NaN] : [Math.sign(a + c - b - d), Math.sign(a + b - c - d)]; };
  const vu = new Uint8Array(nx * ny), su = new Uint8Array((nx + 2) * (ny + 2)); let noeuds = 0;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    if (!i) yield; if (at(i, j) !== MUR || vu[j * nx + i]) continue; const mid = (a, b) => [(xs[a] + xs[a + 1]) / 2, (ys[b] + ys[b + 1]) / 2], c = chunk(...mid(i, j));
    // Un mur droit se prend d'un bout à l'autre, tant que rien n'y touche.
    let i1 = i + 1, j1 = j + 1; if (!at(i, j - 1) && !at(i, j + 1)) while (at(i1, j) === MUR && !at(i1, j - 1) && !at(i1, j + 1) && chunk(...mid(i1, j)) === c && dehors(i1, j - 1) === dehors(i, j - 1) && dehors(i1, j + 1) === dehors(i, j + 1)) i1++; else if (!at(i - 1, j) && !at(i + 1, j)) while (at(i, j1) === MUR && !at(i - 1, j1) && !at(i + 1, j1) && chunk(...mid(i, j1)) === c && dehors(i - 1, j1) === dehors(i - 1, j) && dehors(i + 1, j1) === dehors(i + 1, j)) j1++;
    for (let b = j; b < j1; b++) for (let a = i; a < i1; a++) vu[b * nx + a] = 1;
    const V = (a, b) => { const e = ecart(a, b); if (Number.isNaN(e[0])) { noeuds++; return { p: [xs[a], ys[b]], e: [0, 0] }; } return { p: [xs[a], ys[b]], e, creux: !!at(a - 1, b - 1) + !!at(a, b - 1) + !!at(a - 1, b) + !!at(a, b) === 3 }; }, S = [V(i, j), V(i1, j), V(i1, j1), V(i, j1)], P = (s, o, z) => [s.p[0] + s.e[0] * o, s.p[1] + s.e[1] * o, z + FL];
    quad(c, S.map((s) => P(s, -.06, COIFFE)), [0, 0, 1], null, C.top, 0);
    for (const [A, B, n, a, b] of [[S[0], S[1], [0, -1, 0], i, j - 1], [S[1], S[2], [1, 0, 0], i1, j], [S[3], S[2], [0, 1, 0], i, j1], [S[0], S[3], [-1, 0, 0], i - 1, j]]) {
      if (at(a, b)) continue; const d = dehors(a, b), face = n[0] + n[1] > 0, mur = d ? C.fac : C.mur, pli = d ? C.plf : C.pli, nn = (s, z) => uni([...(s.creux ? n.slice(0, 2) : s.e), z]),      // dans un angle rentrant, le trait reste contre son mur
         bande = (o0, z0, o1, z1, col, m) => quad(c, [P(A, o0, z0), P(B, o0, z0), P(B, o1, z1), P(A, o1, z1)], m || n, null, col, 0), dos = (o0, z0, n0, o1, z1, n1, col, m) => quad(c, [P(A, o0, z0), P(B, o0, z0), P(B, o1, z1), P(A, o1, z1)], m || n, [nn(A, n0), nn(B, n0), nn(B, n1), nn(A, n1)], col, 1);
      if (face) {
        if (d) { bande(.4, .04 - FL, .4, .06, C.soc); bande(.4, .06, 0, .06, C.soc, [0, 0, 1]); } bande(.1, d ? .06 : 0, .1, 1.1, pli); bande(.1, 1.1, 0, 1.1, pli, [0, 0, 1]); bande(0, 1.1, 0, HAUT, mur); bande(.16, HAUT, .16, 6.5, C.top); bande(.16, 6.5, -.06, COIFFE, C.top, uni([n[0], n[1], 1]));
        const o = d ? .4 : .1, z = d ? .04 - FL : 0; dos(o, z, -1, -.5, z, -1, d ? C.soc : pli, [0, 0, -1]);
      } else { if (d && n[1]) dos(.4, .04 - FL, -1, .4, .06, 1, C.soc); dos(.1, 0, -1, .1, 1.1, 0, pli); dos(0, 1.1, 0, 0, HAUT, 0, mur); dos(.16, HAUT, 0, .16, 6.5, 1, C.top); dos(.16, 6.5, 1, -.06, COIFFE, 1, C.top, uni([n[0], n[1], 1])); quad(c, [P(A, -.1, COIFFE), P(B, -.1, COIFFE), P(B, -.06, COIFFE), P(A, -.06, COIFFE)], [0, 0, -1], [FIXE, FIXE, nn(B, 1), nn(A, 1)], C.top, 1); /* du dessus jusqu'au trait, sans jour : de près, on voyait le sol entre les deux, par points */ }
    }
  }
  // Une case est-elle dehors ? On ne le calcule qu'une fois (su : 1 dedans, 2 dehors).
  function dehors(a, b) { const k = (b + 1) * (nx + 2) + a + 1; return (su[k] ||= 1 + !dedans((a < 0 ? xs[0] - 1 : a >= nx - 1 ? xs[nx - 1] + 1 : (xs[a] + xs[a + 1]) / 2), (b < 0 ? ys[0] - 1 : b >= ny - 1 ? ys[ny - 1] + 1 : (ys[b] + ys[b + 1]) / 2))) > 1; }
  yield;
  // Les huisseries, un peu plus larges et plus hautes que le mur, et le rail au sol.
  for (const { ax, f, trous } of G.L) for (const [q, w] of trous) {
    const X = ax === "x", e = h + .22, c = X ? chunk(q, f) : chunk(f, q); for (const a of [q - w / 2 - CADRE, q + w / 2]) X ? pave(c, a, f - e, FL, a + CADRE, f + e, FL + COIFFE + .25, C.huis) : pave(c, f - e, a, FL, f + e, a + CADRE, FL + COIFFE + .25, C.huis);
    for (const [r, z, col] of [[.5, .035, C.rail], [.1, .05, C.inox]]) { const a = q - w / 2, b = q + w / 2, P = X ? [[a, f - r], [b, f - r], [b, f + r], [a, f + r]] : [[f - r, a], [f + r, a], [f + r, b], [f - r, b]]; quad(c, P.map((p) => [...p, FL + z]), [0, 0, 1], null, col, 0, 3); }
  }
  // La main courante de bois, le long des couloirs : d'une porte à la suivante, même d'une salle à l'autre.
  for (const y of new Set(H.mods.filter((m) => !m.m.open && !m.v).map((m) => m.y + CORR))) {
    const j = ys.findIndex((v) => Math.abs(v - (y - h)) < .03); for (let i = 0; i < nx - 1; i++) {
      if (at(i, j) !== MUR || at(i, j + 1)) continue; let k = i; while (at(k, j) === MUR && !at(k, j + 1)) k++; const a = xs[i] + .7, b = xs[k] - .7; i = k;
      if (b - a < 1.6 || dehors(i - 1, j + 1)) continue; const c = chunk((a + b) / 2, y); if (!hotes.some((m) => !m.m.open && !m.v && m.y + CORR === y && a > m.x - 3 && a < m.x + m.w)) continue;
      pave(c, a, y + h + .06, FL + 4, b, y + h + .42, FL + 4.75, C.bois); for (const q of b - a < 7.6 ? [(a + b) / 2] : [a + 1.1, (a + b) / 2, b - 1.1]) pave(c, q - .2, y + h, FL + 3.7, q + .2, y + h + .3, FL + 4, C.inox, 1);
    }
  }
  for (const m of H.mods) if (m.v) {
    const x = m.x + CORR, seul = (y, s) => !H.mods.some((q) => q.v && q.x === m.x && (s < 0 ? q.y + q.w === y : q.y === y)); let u = m.y + (seul(m.y, -1) ? 1.6 : 0); const fin = m.y + m.w - (seul(m.y + m.w, 1) ? 1.6 : 0);
    for (const [a, b] of [...m.m.doors].sort((p, q) => p.x - q.x).map((d) => [m.y + d.x - d.w / 2 - 1.2, m.y + d.x + d.w / 2 + 1.2]).concat([[fin, fin]])) { if (a - u > 1.6) { const c = chunk(m.x + CORR, (u + a) / 2); pave(c, x + h + .06, u, FL + 4, x + h + .42, a, FL + 4.75, C.bois); for (const q of a - u < 7.6 ? [(a + u) / 2] : [u + 1.1, (a + u) / 2, a - 1.1]) pave(c, x + h, q - .2, FL + 3.7, x + h + .3, q + .2, FL + 4, C.inox, 1); } u = b; }
  }
  yield;
  // Le sol des couloirs : la remontée de plinthe le long des murs, et les lignes à suivre depuis l'entrée.
  { const plat = (P, col, z) => quad(chunk((P[0][0] + P[2][0]) / 2, (P[0][1] + P[2][1]) / 2), P.map((p) => [...p, FL + z]), [0, 0, 1], null, col, 0, 3), bande = (x0, y0, x1, y1) => plat([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], C.liseré, .02);
    // Un fond pâle sous les sols : entre deux carreaux qui se touchent, un pixel vide montrait la terre, en pointillé.
    for (const [a, b, c, d] of H.rects) for (let y = b; y < d; y += 72) for (let x = a; x < c; x += 160) plat([[x, y], [Math.min(c, x + 160), y], [Math.min(c, x + 160), Math.min(d, y + 72)], [x, Math.min(d, y + 72)]], C.fond, -.1);
    for (const m of H.mods) if (m.v) bande(m.x + CORR + h, m.y, m.x + CORR + h + 1.5, m.y + m.w); else if (!m.m.open) bande(m.x, m.y + CORR + h, m.x + m.w, m.y + CORR + h + 1.5); for (const r of H.plan.rangs) if (r.f > r.x + r.w) bande(r.x + r.w + h, r.y + CORR + h, r.f - h, r.y + CORR + h + 1.5); const hall = H.byId.hall; for (const r of H.plan.rangs) if (hall.k !== r.k || hall.y !== r.y + 72) bande(r.x, r.y + 72 - h - 1.5, r.f, r.y + 72 - h);
    for (const g of H.galeries) for (const e of [0, 1]) for (const [a, b] of pansGalerie(H, g, e)) { const x = e ? g.x + 26 - h - 1.5 : g.x + h; bande(x, a + h, x + 1.5, b - h); }
    for (const [k, { col, pts }] of guides(H).entries()) {
      const e = .34, c = rgb(TEINTES[col]), z = .06 + .01 * k, P = []; for (const p of pts) { const q = P.at(-1); if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > .25) { for (let l = q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0, m = Math.ceil(l / 110), i = 1; i < m; i++) P.push([q[0] + (p[0] - q[0]) * i / m, q[1] + (p[1] - q[1]) * i / m]); P.push(p); } }
      // Un ruban d'un seul tenant : à chaque point, ses deux bords, en biais dans les virages.
      const n = P.length, B = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], u = uni([p[0] - a[0], p[1] - a[1]]), v = uni([b[0] - p[0], b[1] - p[1]]), t = uni([u[0] + v[0], u[1] + v[1]]), w = e / Math.max(.6, t[0] * (v[0] || u[0]) + t[1] * (v[1] || u[1])); return [[p[0] - t[1] * w, p[1] + t[0] * w], [p[0] + t[1] * w, p[1] - t[0] * w]]; });
      for (let i = 1; i < n; i++) plat([B[i - 1][0], B[i][0], B[i][1], B[i - 1][1]], c, z); const [x, y] = P[n - 1]; for (const s of [-1, 1]) plat([[x + s * e, y + .15], [x + s * 1.6, y + 1.5], [x + s * 1.6, y + 2.5], [x + s * e, y + 1.15]], c, z + .005);
    } }
  // L'ombre du bâtiment sur l'herbe, au nord et à l'est : une seule couche, même dans les angles.
  const O = []; for (const [x0, y0, x1, y1] of H.rects) O.push([x0 + .9, y0 - 7.2, x1 + 4.2, y0], [x1, y0 - 7.2, x1 + 4.2, y1 - 5.4]);
  const T = [...O, ...H.rects], ox = [...new Set(T.flatMap((r) => [r[0], r[2]]))].sort((a, b) => a - b), oy = [...new Set(T.flatMap((r) => [r[1], r[3]]))].sort((a, b) => a - b);
  for (let j = 0; j + 1 < oy.length; j++) for (let i = 0; i + 1 < ox.length; i++) { const on = (k) => { const x = (ox[k] + ox[k + 1]) / 2, y = (oy[j] + oy[j + 1]) / 2; return k + 1 < ox.length && O.some((r) => x > r[0] && x < r[2] && y > r[1] && y < r[3]) && !dedans(x, y); }; if (!on(i)) continue; const a = i; while (on(i + 1) && ox[i + 2] - ox[a] < 200) i++; const c = chunk((ox[a] + ox[i + 1]) / 2, oy[j + 1]); quad(c, [[ox[a], oy[j], .06], [ox[i + 1], oy[j], .06], [ox[i + 1], oy[j + 1], .06], [ox[a], oy[j + 1], .06]], [0, 0, 1], null, C.nuit, 2, 0, 51); }

  yield; let nv = 0, ni = 0; for (const c of chunks.values()) { nv += c.v.n; ni += c.l[0].length + c.l[1].length + c.l[2].length; }
  const buf = new ArrayBuffer(nv * 20), s16 = new Int16Array(buf), u8 = new Uint8Array(buf), s8 = new Int8Array(buf), idx = new Uint32Array(ni), lot = { buf, idx, noeuds }, out = []; let v0 = 0, i0 = 0;
  for (const c of chunks.values()) {
    const b = [1e9, 1e9, -1e9, -1e9, -1e9], parts = []; const q = c.v.d, n = c.v.n; for (let i = 0; i < n; i++) { const o = v0 + i, z = o * 20, e = i * 11, x = q[e], y = q[e + 1], w = q[e + 2]; s16[o * 10] = x; s16[o * 10 + 1] = y; s16[o * 10 + 2] = w; u8[z + 7] = q[e + 3]; s8[z + 8] = q[e + 4]; s8[z + 9] = q[e + 5]; s8[z + 10] = q[e + 6]; for (let k = 0; k < 3; k++) u8[z + 12 + k] = u8[z + 16 + k] = q[e + 7 + k]; u8[z + 15] = q[e + 10]; u8[z + 19] = 32; b[0] = Math.min(b[0], x / 50); b[1] = Math.min(b[1], y / 50); b[2] = Math.max(b[2], x / 50); b[3] = Math.max(b[3], y / 50); b[4] = Math.max(b[4], w / 400); }
    const l = c.l.map((t) => { const at = i0; for (const i of t) idx[i0++] = v0 + i; return at; }); v0 += n;
    if (c.l[0].length + c.l[1].length) parts.push({ n: "", b, l: Array(3).fill([l[0], c.l[0].length, c.l[1].length]) }); if (c.l[2].length) parts.push({ n: "glass", b, l: Array(3).fill([l[2], c.l[2].length, 0]) });
    out.push({ m: { lot, parts, hote: c.hote, light: [-1e4, -1e4, 1e4, 1e4], uv: [0, 0, 1, 1] }, x: c.ox, y: c.oy });
  }
  return out;
};
