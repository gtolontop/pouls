// Les rondeurs, vues de près. Les maillages voyagent légers : un arbre, un pied de lampe, un angle de meuble n'ont que peu de facettes, et cela se
// voit au zoom. Ici, au chargement, chaque arête trop raide pour ce qu'elle courbe se coupe en deux, son milieu poussé sur l'arrondi que disent les
// normales de ses deux bouts (les triangles PN de Vlachos). Une arête droite, une face plate ne bougent pas : rien à télécharger, rien de changé de loin.
//
// La décision ne regarde que l'arête, jamais le triangle : deux voisins coupent la même au même endroit, aucun jour entre eux.
import { lire, lireVille } from "./maille.js";

const PAS = 20;
/** som : les sommets (20 octets : x y z en int16, normale en int8 à partir du 8e octet). idx : des triangles. ech : les unités par pas de x, y et z.
    tol : la flèche tolérée, en unités. Rend { som, idx } : les sommets nouveaux seulement (numérotés à partir de nv) et les triangles. */
export const arrondir = (som, nv, idx, a, n, ech, tol = .03, base = 0, passes = 3) => {
  const p16 = new Int16Array(som.buffer, som.byteOffset, nv * 10), n8 = new Int8Array(som.buffer, som.byteOffset, nv * PAS), u8 = new Uint8Array(som.buffer, som.byteOffset, nv * PAS);
  let T = Array.from(idx.subarray(a, a + n), (i) => i + base), out = new Uint8Array(1024 * PAS), o16 = new Int16Array(out.buffer), o8 = new Int8Array(out.buffer), k = 0;
  const lit = (i, q) => { const [b, c, j] = i < nv ? [p16, n8, i] : [o16, o8, i - nv]; q[0] = b[j * 10] * ech[0]; q[1] = b[j * 10 + 1] * ech[1]; q[2] = b[j * 10 + 2] * ech[2]; const x = c[j * PAS + 8], y = c[j * PAS + 9], z = c[j * PAS + 10], l = Math.hypot(x, y, z) || 1; q[3] = x / l; q[4] = y / l; q[5] = z / l; };
  const A = new Float64Array(6), B = new Float64Array(6);
  for (let passe = 0; passe < passes; passe++) {
    const coupe = new Map(); let coupes = 0;
    const milieu = (i, j) => {
      const c = i < j ? i * 4194304 + j : j * 4194304 + i, vu = coupe.get(c); if (vu !== undefined) return vu; i < j ? (lit(i, A), lit(j, B)) : (lit(j, A), lit(i, B)); let m = -1;
      const cs = A[3] * B[3] + A[4] * B[4] + A[5] * B[5], dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], wa = dx * A[3] + dy * A[4] + dz * A[5], wb = dx * B[3] + dy * B[4] + dz * B[5];
      // Le feuillage (8) est rond partout. Ailleurs, seul un vrai tour compte : de 25 à 53 degrés d'un bout à l'autre (63 pour une petite boule), et autant de chaque côté. Plus, c'est
      // l'angle d'une boîte ou le bout d'un tube ; moins, un grand pan qui penche d'un rien vers ses bords ; plus long que deux unités, le corps d'un tube.
      const l2 = dx * dx + dy * dy + dz * dz, feuille = (i < nv ? u8[i * PAS + 6] : out[(i - nv) * PAS + 6]) === 8; if (feuille ? cs > .3 && cs < .996 : l2 > 5 ? false : passe ? cs > .8 && cs < .975 && Math.abs(wa + wb) < .3 * Math.abs(wa - wb) : cs > (l2 < 3 ? .45 : .6) && cs < .9 && Math.abs(wa + wb) < .3 * Math.abs(wa - wb)) {
        const ex = (wb * B[3] - wa * A[3]) / 8, ey = (wb * B[4] - wa * A[4]) / 8, ez = (wb * B[5] - wa * A[5]) / 8, f = Math.hypot(ex, ey, ez);
        if (f > tol && f < .3 * Math.hypot(dx, dy, dz)) {
          if ((k + 1) * PAS > out.length) { const g = new Uint8Array(out.length * 2); g.set(out); out = g; o16 = new Int16Array(g.buffer); o8 = new Int8Array(g.buffer); }
          const s = Math.min(i, j), [src, q] = s < nv ? [u8, s] : [out, s - nv]; for (let b = 0; b < PAS; b++) out[k * PAS + b] = src[q * PAS + b];
          o16[k * 10] = Math.round(((A[0] + B[0]) / 2 + ex) / ech[0]); o16[k * 10 + 1] = Math.round(((A[1] + B[1]) / 2 + ey) / ech[1]); o16[k * 10 + 2] = Math.round(((A[2] + B[2]) / 2 + ez) / ech[2]);
          const x = A[3] + B[3], y = A[4] + B[4], z = A[5] + B[5], l = Math.hypot(x, y, z) || 1; o8[k * PAS + 8] = Math.round(x / l * 127); o8[k * PAS + 9] = Math.round(y / l * 127); o8[k * PAS + 10] = Math.round(z / l * 127); m = nv + k++; coupes++;
        }
      }
      coupe.set(c, m); return m;
    };
    const R = []; for (let t = 0; t < T.length; t += 3) {
      const a = T[t], b = T[t + 1], c = T[t + 2], x = milieu(a, b), y = milieu(b, c), z = milieu(c, a);
      if (x < 0 && y < 0 && z < 0) R.push(a, b, c);
      else if (x >= 0 && y >= 0 && z >= 0) R.push(a, x, z, x, b, y, z, y, c, x, y, z);
      else if (x >= 0 && y >= 0) R.push(x, b, y, a, x, y, a, y, c); else if (y >= 0 && z >= 0) R.push(y, c, z, b, y, z, b, z, a); else if (z >= 0 && x >= 0) R.push(z, a, x, c, z, x, c, x, b);
      else if (x >= 0) R.push(a, x, c, x, b, c); else if (y >= 0) R.push(b, y, a, y, c, a); else R.push(c, z, b, z, a, b);
    }
    T = R; if (!coupes) break;
  }
  return { som: out.subarray(0, k * PAS), k, idx: T };
};

/* ---------- À part ----------
   Le même fichier sert d'ouvrier : il déplie les maillages au départ (maille.js), les garde et arrondit un morceau à la fois, quand on s'en approche. La page, elle, ne
   calcule rien et n'attend rien : tant que le morceau n'est pas revenu, le maillage de départ reste à l'écran. */
if (typeof WorkerGlobalScope !== "undefined" && self instanceof WorkerGlobalScope) {
  const lots = {}, rendre = (id, r, l) => self.postMessage({ id, r }, l);
  self.onmessage = ({ data: d }) => faire(d).catch(() => self.postMessage({ id: d.id, rate: true }));
  const faire = async (d) => {
    if (d.faire === "lire") { const b = await lire(d); if (d.lot) { const c = b.slice(); lots[d.lot] = { som: new Uint8Array(c, 0, d.nv * PAS), idx: new Uint32Array(c, d.nv * PAS, d.ni), nv: d.nv, ech: d.ech }; } return rendre(d.id, b, [b]); }
    if (d.faire === "ville") { const { q, ...r } = await lireVille(d), D = d.meta.decor; lots[d.lot] = { som: new Uint8Array(q, 0, D.verts * PAS), idx: new Uint32Array(q, D.verts * PAS, D.indices), nv: D.verts, ech: d.ech }; return rendre(d.id, r, [r.vie, r.S.buffer, r.T.buffer]); }
    const L = lots[d.lot], P = [[d.a, d.f], [d.b, d.t]].map(([a, n]) => arrondir(L.som, L.nv, L.idx, a, n, L.ech, d.tol)), num = [new Map(), new Map()], n0 = P[0].idx.length, idx = new Uint32Array(n0 + P[1].idx.length); let k = 0, j = 0; const de = [];
    for (const [q, { idx: T }] of P.entries()) for (const i of T) { const m = num[i < L.nv ? 0 : q], c = i; let v = m.get(c); if (v === undefined) { m.set(c, (v = k++)); de.push(q, i); } idx[j++] = v; }
    const som = new Uint8Array(k * PAS); for (let i = 0; i < k; i++) { const q = de[2 * i], s = de[2 * i + 1]; som.set(s < L.nv ? L.som.subarray(s * PAS, s * PAS + PAS) : P[q].som.subarray((s - L.nv) * PAS, (s - L.nv) * PAS + PAS), i * PAS); }
    rendre(d.id, { cle: d.cle, som, idx, f: n0, t: idx.length - n0 }, [som.buffer, idx.buffer]);
  };
}
