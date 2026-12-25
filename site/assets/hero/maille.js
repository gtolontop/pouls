// Les fichiers de maillage, dépliés : du calcul pur, sans carte graphique. L'ouvrier (relief.js) s'en charge pendant que la page répond ; s'il manque, gl.js le fait lui-même.
const gonfler = (blob) => new Response(blob.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
/** Les maillages arrivent rangés par colonnes : les positions en écarts, puis chaque octet du sommet, puis les écarts entre indices.
    La même chose sommet par sommet pèse dix fois plus une fois compressée. Rend les sommets (20 octets) puis les indices (w octets). */
const deplie = (buf, nv, ni, w) => {
  const s = new Uint8Array(buf), out = new ArrayBuffer(nv * 20 + ni * w), b = new Uint8Array(out), p = new Uint16Array(out, 0, nv * 10), I = w === 4 ? new Uint32Array(out, nv * 20, ni) : new Uint16Array(out, nv * 20, ni);
  for (let c = 0; c < 3; c++) for (let i = 0, a = 2 * c * nv, h = a + nv, v = 0; i < nv; i++) { const d = s[a + i] | s[h + i] << 8; v += (d >> 1) ^ -(d & 1); p[i * 10 + c] = v; }
  for (let c = 6; c < 20; c++) for (let i = 0, a = c * nv, k = c; i < nv; i++, k += 20) b[k] = s[a + i];
  for (let i = 0, a = 20 * nv, v = 0; i < ni; i++, a++) { const d = s[a] | s[a + ni] << 8 | s[a + 2 * ni] << 16 | s[a + 3 * ni] << 24; v += (d >>> 1) ^ -(d & 1); I[i] = v; }
  return out;
};

/** Les plantes (art/flore.py). Le fichier porte chaque forme une fois, un moule, et la liste de ses poses : une matrice, une place, une teinte. On les coule
    ici, à la suite des sommets et des indices de la ville, pour les deux niveaux que l'on voit de près ; le troisième y est déjà. som, idx : ceux de la
    ville, déjà dépliés. Rend les deux tableaux allongés, et pose dans models les plages d'indices de chaque plante. */
const eclore = (oct, F, som, idx, models) => {
  let p = 0; const col = (n, ecart) => { const a = new Int32Array(n); for (let i = 0, v = 0; i < n; i++) { const d = oct[p + i] | oct[p + n + i] << 8 | oct[p + 2 * n + i] << 16, x = (d >>> 1) ^ -(d & 1); a[i] = ecart ? (v += x) : x; } p += 3 * n; return a; };
  let nv = 0, ni = 0; for (const m of F.moules) { m.push(nv, ni); nv += m[0]; ni += m[1]; } const X = col(nv, true), Y = col(nv, true), Z = col(nv, true), I = col(ni, true), N = new Float32Array(nv * 3), A = Array.from({ length: 17 }, (_, i) => col(F.poses, i < 5)), mq = p;
  for (const [n, k, e, v, i0] of F.moules) for (let i = i0; i < i0 + k; i += 3) { const a = v + I[i], b = v + I[i + 1], c = v + I[i + 2], ux = X[b] - X[a], uy = Y[b] - Y[a], uz = Z[b] - Z[a], wx = X[c] - X[a], wy = Y[c] - Y[a], wz = Z[c] - Z[a], x = uy * wz - uz * wy, y = uz * wx - ux * wz, z = ux * wy - uy * wx; for (const q of [a, b, c]) { N[q * 3] += x; N[q * 3 + 1] += y; N[q * 3 + 2] += z; } }
  let sv = som.length / 20, si = idx.length, bv = sv, bi = si; for (const l of Object.values(F.modeles)) bi += 2 * ((l[7] || 0) + (l[9] || 0) + (l[11] || 0)); for (const m of A[0]) { bv += F.moules[m][0]; bi += F.moules[m][1]; }
  const S = new Uint8Array(bv * 20), T = new Uint32Array(bi), P = new Int16Array(S.buffer), B = new Int8Array(S.buffer); S.set(som); T.set(idx);
  const coule = (j) => {
    const [n, k, e, v0, i0] = F.moules[A[0][j]], t = F.teintes[A[1][j]], M = [5, 6, 7, 8, 9, 10, 11, 12, 13].map((i) => A[i][j] / 2000), [a, b, c, d, f, g, h, i, l] = M, C = [f * l - g * i, g * h - d * l, d * i - f * h, c * i - b * l, a * l - c * h, b * h - a * i, b * g - c * f, c * d - a * g, a * f - b * d], w = A[4][j] - 1, dep = sv;
    for (let q = 0; q < n; q++, sv++) {
      const v = v0 + q, x = X[v] * e, y = Y[v] * e, z = Z[v] * e, o = sv * 20, u = N[v * 3], r = N[v * 3 + 1], s = N[v * 3 + 2], nx = C[0] * u + C[1] * r + C[2] * s, ny = C[3] * u + C[4] * r + C[5] * s, nz = C[6] * u + C[7] * r + C[8] * s, m = 127 / (Math.hypot(nx, ny, nz) || 1);
      P[sv * 10] = Math.round((a * x + b * y + c * z + A[14][j] / 500) * 50); P[sv * 10 + 1] = Math.round((d * x + f * y + g * z + A[15][j] / 500) * 50); P[sv * 10 + 2] = Math.round((h * x + i * y + l * z + A[16][j] / 500) * 50);
      S[o + 6] = A[2][j] >> 2; S[o + 7] = A[2][j] & 3; B[o + 8] = Math.round(nx * m); B[o + 9] = Math.round(ny * m); B[o + 10] = Math.round(nz * m); S[o + 11] = A[3][j]; S[o + 12] = t[0]; S[o + 13] = t[1]; S[o + 14] = t[2]; S[o + 15] = t[3];
    }
    for (let q = 0; q < k; q += 3) if (w < 0 || oct[mq + w + (q / 3 >> 3)] >> (q / 3 & 7) & 1) { T[si++] = dep + I[i0 + q]; T[si++] = dep + I[i0 + q + 1]; T[si++] = dep + I[i0 + q + 2]; }      // ce qu'une voisine recouvre n'est pas dessiné
  }, copie = (v, a, n = 0) => { for (let i = 0; i < n; i++) T[si++] = v + T[a + i]; };
  for (const [nom, l] of Object.entries(F.modeles)) for (const j of [0, 1]) {      // d'abord ce qui n'a pas de trait ; avec chaque niveau, le bois et la terre que ville.py a faits
    const [p0, n, s] = l.slice(3 * j), M = models[nom], a = si; copie(M[0], l[6], l[7]); for (let i = p0; i < p0 + s; i++) coule(i); const b = si; copie(M[0], l[8], l[9]); const c = si; for (let i = p0 + s; i < p0 + n; i++) coule(i); const d = si; M[2 + 4 * j] = a; M[3 + 4 * j] = d - a;
    if (l[10] === l[8]) { M[4 + 4 * j] = b; M[5 + 4 * j] = d - b; } else { copie(M[0], l[10], l[11]); copie(0, c, d - c); M[4 + 4 * j] = d; M[5 + 4 * j] = si - d; } M[15] = 1;      // déjà rond : relief.js n'a rien à y refaire
  }
  return [S.subarray(0, sv * 20), T.subarray(0, si)];
};

/** Le fichier d'un tampon : les sommets puis les indices, de w octets. */
export const lire = async ({ blob, nv, ni, w }) => deplie(await gonfler(blob), nv, ni, w);
/** Le fichier de la ville : ce qui vit (A), les sommets et les indices du décor, plantes comprises (S, T), et ceux d'avant les plantes (q), que les rondeurs reprennent. */
export const lireVille = async ({ blob, meta }) => {
  const D = meta.decor, A = meta.vivants, vraw = await gonfler(blob), na = D.verts * 20 + D.indices * 4, vie = deplie(vraw.slice(na), A.verts, A.indices, 2), q = deplie(vraw.slice(0, na), D.verts, D.indices, 4);
  const I = new Uint32Array(q, D.verts * 20, D.indices); for (const [v0, , ...l] of Object.values(D.models)) for (const [a, n] of [...new Set([0, 2, 4, 6, 8, 10].map((j) => l[j] + ":" + l[j + 1]))].map((s) => s.split(":").map(Number))) for (let i = a; i < a + n; i++) if (!(I[i] & 0x80000000)) I[i] = (I[i] + v0) | 0x80000000; for (let i = 0; i < I.length; i++) I[i] &= 0x7fffffff;      // les morceaux se partagent des plages d'indices : chacune ne se décale qu'une fois
  const [S, T] = meta.flore ? eclore(new Uint8Array(vraw, na + A.verts * 20 + A.indices * 4), meta.flore, new Uint8Array(q, 0, D.verts * 20), I, D.models) : [new Uint8Array(q.slice(0, D.verts * 20)), I.slice()]; return { vie, S, T, models: D.models, q };
};
