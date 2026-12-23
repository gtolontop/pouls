// Le bâtiment de /urgences/, sans son ancien terrain :  node art/urgences.mjs
// Lit site/assets/art/set.json et set.bin.gz (art/build.py), garde ce qui est dans les murs, et l'écrit au format des salles du jeu (kit.json) :
// urgences.json et urgences.bin.gz. La rue, le trottoir et le jardin viennent alors de la même ville que le jeu (jeu/ville.js).
// À relancer après chaque export du décor. La lumière du sol reste light.webp.
import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync, gzipSync } from "node:zlib";
const D = new URL("../site/assets/art/", import.meta.url), meta = JSON.parse(readFileSync(new URL("set.json", D))), s = gunzipSync(readFileSync(new URL("set.bin.gz", D))), nv = meta.verts, ni = meta.indices;
// Déplier, comme deplie dans gl.js : 20 octets par sommet, les positions en écarts, les indices en écarts.
const V = new Uint8Array(nv * 20), P = new Uint16Array(V.buffer), I = new Uint32Array(ni);
for (let c = 0; c < 3; c++) for (let i = 0, a = 2 * c * nv, v = 0; i < nv; i++) { const d = s[a + i] | s[a + nv + i] << 8; v += (d >> 1) ^ -(d & 1); P[i * 10 + c] = v; }
for (let c = 6; c < 20; c++) for (let i = 0; i < nv; i++) V[i * 20 + c] = s[c * nv + i];
for (let i = 0, a = 20 * nv, v = 0; i < ni; i++, a++) { const d = s[a] | s[a + ni] << 8 | s[a + 2 * ni] << 16 | s[a + 3 * ni] << 24; v += (d >>> 1) ^ -(d & 1); I[i] = v; }
const Q = new Int16Array(V.buffer), M = 1.6, dedans = (t) => t.every((k) => { const x = Q[k * 10] / 50, y = Q[k * 10 + 1] / 50; return x > -M && x < 304 + M && y > -M && y < 182 + M; });
// Garder, triangle par triangle ; les niveaux de détail qui se partageaient une plage se la partagent encore.
const som = [], idx = [], fait = new Map(), plage = (a, n) => { const cle = a + ":" + n; if (!fait.has(cle)) { const d = idx.length; for (let i = a; i < a + n; i += 3) { const t = [I[i], I[i + 1], I[i + 2]]; if (dedans(t)) idx.push(...t); } fait.set(cle, [d, idx.length - d]); } return fait.get(cle); };
const parts = []; let avant = 0, apres = 0;
for (const p of meta.parts) {
  const l = p.l.map(([a, f, t]) => { const cle = "l" + a + ":" + f + ":" + t; if (!fait.has(cle)) { const d = idx.length; fait.delete(a + ":" + f); fait.delete(a + f + ":" + t); const [, nf] = plage(a, f), [, nt] = t ? plage(a + f, t) : [0, 0]; fait.set(cle, [d, nf, nt]); } return fait.get(cle); }); avant += p.l[0][1]; apres += l[0][1]; if (!l.some((q) => q[1] + q[2])) continue;
  const b = [1e9, 1e9, -1e9, -1e9, 0]; for (const [a, f, t] of l) for (let i = a; i < a + f + t; i++) { const k = idx[i] * 10, x = Q[k] / 50, y = Q[k + 1] / 50; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); b[4] = Math.max(b[4], Q[k + 2] / 400); } parts.push({ n: p.n, l, b: b.map((v) => +v.toFixed(4)) });
}
// Les sommets gardent leur ordre : les écarts restent petits, et le fichier aussi.
const neuf = new Map(); for (const k of [...new Set(idx)].sort((a, b) => a - b)) { neuf.set(k, som.length); som.push(k); } for (let i = 0; i < idx.length; i++) idx[i] = neuf.get(idx[i]);
const n = som.length, m = idx.length, o = new Uint8Array(n * 20 + m * 4), zz = (d) => (d << 1) ^ (d >> 31);
for (let c = 0; c < 3; c++) for (let i = 0, a = 2 * c * n, v = 0; i < n; i++) { const x = Q[som[i] * 10 + c], d = zz(((x - v) << 16) >> 16) & 65535; o[a + i] = d; o[a + n + i] = d >> 8; v = x; }
for (let c = 6; c < 20; c++) for (let i = 0; i < n; i++) o[c * n + i] = V[som[i] * 20 + c];
for (let i = 0, a = 20 * n, v = 0; i < m; i++, a++) { const d = zz(idx[i] - v); o[a] = d; o[a + m] = d >>> 8; o[a + 2 * m] = d >>> 16; o[a + 3 * m] = d >>> 24; v = idx[i]; }
const z = gzipSync(o, { level: 9 }); writeFileSync(new URL("urgences.bin.gz", D), z); writeFileSync(new URL("urgences.json", D), JSON.stringify({ verts: n, indices: m, mods: { service: { parts, light: meta.light, uv: [0, 0, 1, 1] } } }));
console.log(`${apres / 3} triangles sur ${avant / 3}, ${parts.length} morceaux, ${Math.round(z.length / 1024)} Ko`);
