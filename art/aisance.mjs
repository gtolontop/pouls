// Peut-on vivre dans chaque salle ? On y fait entrer quelqu'un par la porte, avec sa largeur, et l'on regarde où il arrive : devant
// chaque meuble qui sert, des deux côtés de chaque lit, à chaque poste de travail. Puis on suit les chemins du jeu.
// node art/aisance.mjs [salle ...]   Lit art/empreintes.json : relancer build.py --kit après avoir déplacé un meuble.
import { readFileSync } from "node:fs";
import { MODULES } from "../site/assets/jeu/modules.js";
const E = JSON.parse(readFileSync(new URL("./empreintes.json", import.meta.url))), R = 2.8, PAS = .5, D = 46;
// Ce qui ne gêne pas : au sol, au mur, posé sur un meuble. Un brancard, un fauteuil roulant sont ailleurs.
const PLAT = new Set(["tapis", "scale", "bayslot", "poster", "viewbox", "tele", "board", "callboard", "screen", "micro", "analyser", "oplight", "lamp", "bars", "mat"]);
// Ce qui sert, et de quel côté : S vers nous, N vers le fond ; NS : l'un ou l'autre ; N+S : les deux ; EO : les deux flancs ; E|O : un flanc. Puis la place qu'il y faut.
const SERT = { cabinet: ["S", 8], vending: ["S", 9], fountain: ["S", 8], fridge: ["S", 8], shelf: ["NSEO", 7], linen: ["NSEO", 7], sofa: ["S", 8], armchair: ["S", 8], chair: ["S", 8], bench: ["S", 9], banc: ["NS", 6], autoclave: ["S", 9], copieur: ["S", 8], casiers: ["S", 10], recueil: ["S", 7], toys: ["S", 7], rack: ["S", 7],
  desk: ["NS", 8], counter: ["N+S", 8], bench2: ["S", 9], inox: ["NSEO", 7], crash: ["S", 8], vitrine: ["N+S", 7], bed: ["E+O", 8], optable: ["E+O", 9], couch: ["NS", 9], recliner: ["E|O", 7], baignoire: ["E|O", 8] };
const veut = process.argv.slice(2); let n = 0;
for (const [id, M] of Object.entries(MODULES)) {
  if (veut.length && !veut.includes(id)) continue; const L = E[id] || [], dur = L.filter((q) => !PLAT.has(q[0])), W = M.w, nx = Math.ceil(W / PAS), ny = Math.ceil(72 / PAS), dit = [];
  // Les brancards à leur place comptent : on doit pouvoir passer à côté.
  for (const p of M.places) if (p.cart && p.bed && !p.fixed) dur.push(["brancard", p.bed[0] - 4.4, p.bed[1] - 10, p.bed[0] + 4.4, p.bed[1] + 10]);
  const loin = (x, y, l = dur) => { let d = M.open ? 99 : Math.min(x, W - x, y); for (const [, a, b, c, e] of l) d = Math.min(d, Math.hypot(Math.max(a - x, 0, x - c), Math.max(b - y, 0, y - e))); if (!M.open && Math.abs(y - D) < R && !M.doors.some((q) => Math.abs(x - q.x) < q.w / 2 - R + 1)) d = Math.min(d, Math.abs(y - D)); return d; };
  const ok = new Uint8Array(nx * ny), vu = new Uint8Array(nx * ny), p = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) ok[j * nx + i] = loin((i + .5) * PAS, (j + .5) * PAS) >= R;
  for (let i = 0; i < nx; i++) { const k = Math.floor(60 / PAS) * nx + i; vu[k] = 1; p.push(k); }
  while (p.length) { const k = p.pop(), i = k % nx, j = (k - i) / nx; for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]]) { const q = b * nx + a; if (a >= 0 && b >= 0 && a < nx && b < ny && ok[q] && !vu[q]) { vu[q] = 1; p.push(q); } } }
  const va = (x, y) => { for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const a = Math.floor(x / PAS) + i, b = Math.floor(y / PAS) + j; if (a >= 0 && b >= 0 && a < nx && b < ny && vu[b * nx + a]) return true; } return false; };
  // La place libre devant une face, à partir de son milieu, et si l'on y arrive.
  const face = (q, f, m) => { const [, a, b, c, e] = q, x = (a + c) / 2, y = (b + e) / 2, [ux, uy, ox, oy] = { S: [0, 1, x, e], N: [0, -1, x, b], E: [1, 0, c, y], O: [-1, 0, a, y] }[f]; let d = 0; const l = dur.filter((z) => z !== q); for (; d < 14; d += .5) { const X = ox + ux * (d + .4), Y = oy + uy * (d + .4); if ((!M.open && (X < .6 || X > W - .6 || Y < .6 || (Y > D - .4 && Y < D + .8))) || l.some(([, h, i, r, s]) => X > h && X < r && Y > i && Y < s)) break; } return d >= m && va(ox + ux * Math.max(R + .3, m / 2), oy + uy * Math.max(R + .3, m / 2)) ? null : `${f} ${d >= m ? "hors d'atteinte" : d.toFixed(1) + " au lieu de " + m}`; };
  for (const q of dur) { const s = SERT[q[0]]; if (!s) continue; const et = s[0].includes("+"), r = s[0].replace(/[+|]/g, "").split("").map((f) => face(q, f, s[1])).map((z) => z); if (et ? r.some(Boolean) : r.every(Boolean)) dit.push(`${q[0]} (${q[1].toFixed(0)}, ${q[2].toFixed(0)}) sans accès : ${r.filter(Boolean).join(" ; ")}`); }
  for (let i = 0; i < dur.length; i++) for (let j = 0; j < i; j++) { const [t, a, b, c, e] = dur[i], [u, A, B, C, F] = dur[j]; if (Math.min(c, C) - Math.max(a, A) > .3 && Math.min(e, F) - Math.max(b, B) > .3) dit.push(`${t} dans ${u}`); }
  // Les chemins du jeu : pas à travers un meuble, sauf l'arrivée contre celui qui sert.
  const lieux = []; const cherche = (o, nom) => { if (!o || typeof o !== "object") return; if (o.in && !o.roll) lieux.push([nom, o]); else for (const [k, v] of Object.entries(o)) if (k !== "in") cherche(v, nom + "." + k); }; cherche(M.spots, "spots"); cherche(M.places, "places"); cherche(M.seats, "sièges"); cherche(M.stands, "debout");
  for (const [nom, o] of lieux) { const l = [[o.nx, 60], ...o.in]; let pire = 9, ou = null; for (let i = 1; i < l.length; i++) for (let k = 0; k <= 20; k++) { const x = l[i - 1][0] + (l[i][0] - l[i - 1][0]) * k / 20, y = l[i - 1][1] + (l[i][1] - l[i - 1][1]) * k / 20, z = l[l.length - 1]; if (Math.hypot(x - z[0], y - z[1]) < 5) continue; const d = loin(x, y); if (d < pire) { pire = d; ou = [x, y]; } } if (pire < 2) dit.push(`${nom} passe à ${pire.toFixed(1)} d'un meuble ou d'un mur en (${ou.map((v) => v.toFixed(0))})`); }
  if (dit.length) { n += dit.length; console.log(`${id} (${M.name})\n  ` + dit.join("\n  ")); }
}
console.log(n ? `${n} gênes` : "aisance : on entre partout, et tout ce qui sert est accessible"); process.exitCode = n ? 1 : 0;
