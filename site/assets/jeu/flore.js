// Ce qui pousse en ville. ville.js dit où : ici, un arbre ; là, un buisson, une haie, un bac. Ce fichier dit quoi. Chaque ville a son climat (celui
// du profil de l'hôpital, ou un tirage), et de là sa palette : quatre à six arbres, autant d'arbustes, une haie, un arbre d'alignement par sens de
// rue. Puis chaque plante est choisie dans cette palette selon l'endroit et la place libre, et habillée selon la saison de la garde.
//
//   planter(V, H)       choisit les espèces ; ne déplace rien, n'ajoute que du bas (roseaux, prairie, lierre sur un mur aveugle).
//   enSaison(V, decor)  la même ville, ses couleurs du moment : fleurs, feuillage roux, branches nues.
import { rng } from "./hopital.js";
import { SAISON } from "./textes.js";
const { max, min, abs, floor, sin, cos, hypot: hyp, PI } = Math;

/* ---------- Les espèces ----------
   Le nom est celui du modèle (art/ville.py). h, r : sa hauteur et son rayon. c : le feuillage d'été ; p, a : au printemps, en automne ; sans a,
   il ne roussit pas. f : les fleurs ou les fruits, par saison (pas de fleurs : la couleur des feuilles). nu : sa silhouette d'hiver ; sans elle,
   il garde ses feuilles. e : l'écorce, que l'hiver découvre. petit : il tient dans un jardin ; eau : il aime les berges. */
export const ARBRES = {
  platane: { h: 40, r: 14, c: ["#8CC46E", "#7DBA68", "#9ACB78"], a: ["#D9A441", "#C9923F", "#B9B354"], nu: "nu", e: "#CDC3A4" },
  mail: { h: 30, r: 10, c: ["#86C06C", "#79B766"], a: ["#D9A441", "#C9A047"], nu: "nu", e: "#CDC3A4" },
  tilleul: { h: 43, r: 9.5, c: ["#6BBF7F", "#62B676", "#78C681"], a: ["#F0C94E", "#E6B843", "#C9C75A"], nu: "nuHaut", e: "#7E6A55" },
  chene: { h: 36, r: 16.5, c: ["#5FA868", "#6BAF62", "#579E66"], a: ["#C88A45", "#B97A3F", "#A99A4C"], nu: "nu", e: "#6F5842" },
  erable: { h: 37.2, r: 13, c: ["#7CC68D", "#86C870", "#72BE86"], a: ["#E8663D", "#F08A3C", "#DB5442"], nu: "nu", e: "#8A7763" },
  bouleau: { h: 43, r: 9, c: ["#A8D67A", "#B4DB84", "#9CCF76"], a: ["#F5D04F", "#EFC445"], nu: "nuHaut", e: "#F4F1E8" },
  peuplier: { h: 52, r: 5.2, c: ["#86BE58", "#7BB557"], a: ["#F2C23F", "#E3B23A"], nu: "nuHaut", e: "#8C7F6A" },
  cypres: { h: 39, r: 4.1, c: ["#3F8A6B", "#4A9470", "#3A8068"] },
  epicea: { h: 49, r: 10.4, c: ["#3F9379", "#4A9C80", "#398870"] },
  cedre: { h: 41, r: 14, c: ["#6BA79B", "#74AEA0"] },
  pinParasol: { h: 37.5, r: 14.7, c: ["#58A56C", "#63AC70"] },
  saule: { h: 35, r: 13, c: ["#98C468", "#A3CC72"], a: ["#D9C850", "#CDBE56"], nu: "nuPleureur", e: "#B99A4E", eau: 1 },
  palmier: { h: 36, r: 14, c: ["#5FB26A", "#6BBA6C"], petit: 1 },
  olivier: { h: 25, r: 9, c: ["#A6BD9C", "#B1C5A6", "#9BB594"], petit: 1 },
  magnolia: { h: 28, r: 9.5, c: ["#5DAA74", "#66B27A"], p: ["#9CCB7E", "#A6D088"], f: { printemps: ["#F2A9C6", "#F7C3D6"], ete: ["#FFF8EC"], automne: null }, petit: 1 },
  cerisier: { h: 27.5, r: 11.5, c: ["#74BF6E", "#7FC679"], p: ["#F7B9CB", "#F9C6D5", "#F4ABC2"], a: ["#EE7F55", "#E89A4F"], nu: "nu", e: "#80594F", petit: 1 },
  prunus: { m: "cerisier", h: 27.5, r: 11.5, c: ["#A4627F", "#9A5A7B"], p: ["#EFA3C0", "#EBB0C8"], a: ["#8E4A62"], nu: "nu", e: "#5F4548", petit: 1 },
  fruitier: { h: 22, r: 8.5, c: ["#86C870", "#92CE78"], p: ["#FBEDEE", "#F9DFE6"], a: ["#E0B04C", "#C9B850"], f: { ete: ["#E5484D", "#F0913C", "#FFCB47"], automne: ["#E5484D", "#F0913C"] }, nu: "nu", e: "#8B6B4E", petit: 1 },
  boule: { h: 33.5, r: 8.5, c: ["#66B97C", "#72C184"], a: ["#E9B64C", "#D9A845"], nu: "nu", e: "#8B6B4E" },
};
/** Les arbustes, dans le même langage. */
export const ARBUSTES = {
  arbuste: { h: 8, c: ["#6BBF7F", "#7CC68D", "#86C870"], a: ["#D98A4A", "#C9A04C"], f: { printemps: ["#F4F0FF", "#FFD35C", "#F7A8C0"], ete: ["#F4796B", "#FFCB47", "#B7A3E8"] } },
  laurier: { h: 10.5, c: ["#4E9E6C", "#58A673"], f: { printemps: ["#FFFFFF"], ete: ["#F2789F", "#FFFFFF"], hiver: ["#D9534A"] } },
  buis: { h: 8.5, c: ["#5AA56B", "#64AD70"] }, topiaire: { h: 12.5, c: ["#4F9C69", "#5AA56B"] },
  hortensia: { h: 7.5, c: ["#63B073", "#6CB878"], a: ["#9FAE62"], v: ["#A08A6C"], f: { ete: ["#6F9BE8", "#E88BB4", "#A78BE0"], automne: ["#B98CA8", "#9A93BE"], hiver: ["#C7A889"] } },
  lavande: { h: 6.5, c: ["#9DB89A", "#A8C0A2"], p: ["#8CC47A", "#98CB82"], f: { printemps: ["#7DBE62", "#8AC76C"], ete: ["#8E7BD6", "#9C86E0"], automne: ["#9F93B8"], hiver: ["#A8A79C"] } },
  rosier: { h: 9.5, c: ["#5DA868", "#69B06C"], v: ["#93996C"], f: { printemps: ["#F7B3C2", "#FFE08A"], ete: ["#E5484D", "#F78FA7", "#FFF3E0", "#FFC94D"], automne: ["#D9534A"] } },
  fusain: { h: 8, c: ["#6FB463", "#79BC68"], f: { printemps: ["#F2E27C"], ete: ["#EFDF74"], automne: ["#EBCB5E"], hiver: ["#E3D67E"] } },
  bambou: { h: 18.5, c: ["#A3CF6B", "#98C766"] },
  graminee: { h: 12.5, c: ["#B5CF7E", "#A6C577"], a: ["#DDBE6E"], v: ["#D3B982"], f: { printemps: ["#C9D99A"], ete: ["#F1DDB0", "#E7C6C0"], automne: ["#E9C98F"], hiver: ["#E2D0A6"] } },
  agave: { h: 7.5, c: ["#86B5A6", "#93BFAE"] }, fougere: { h: 5.2, c: ["#7CC264", "#70B95F"], a: ["#C9964A"], v: ["#A98556"] },
  genet: { h: 10, c: ["#7FA95C", "#88B163"], f: { printemps: ["#FFD23F"], ete: ["#F5C93E"] } },
};
const LARGE = { arbuste: 6.6, laurier: 7.6, buis: 4.2, topiaire: 3.8, hortensia: 7.6, lavande: 7, bambou: 8.1, graminee: 7 };      // la demi-largeur des plus étalés
/** Les haies. Celle du laurier reste la plus commune. */
export const HAIES = { haie: { c: ["#6BBF7F", "#5DB88C", "#7CC68D"] }, haieBuis: { c: ["#5AA56B", "#64AD70"] }, haieThuya: { c: ["#5B9E72", "#68A877"] }, haieFleurie: { c: ["#74B96C", "#7FC277"], a: ["#A6AE58", "#B9A552"], v: ["#8FA36A"], f: { printemps: ["#FFD35C", "#F7A8C0"], ete: ["#F78FA7", "#FFFFFF", "#B7A3E8"] } } };

/* ---------- Les climats ----------
   Ce qui pousse bien là : un poids par espèce. Le quartier pèse ensuite sur ces poids ; ce que l'un des deux ignore reste rare. */
const CLIMATS = {
  plaine: { a: { platane: 3, tilleul: 3, chene: 3, erable: 3, bouleau: 2.4, peuplier: 1.6, cerisier: 2.4, prunus: 1.8, fruitier: 2, magnolia: 1.8, saule: 1.6, cedre: 2.2 }, b: { hortensia: 2, rosier: 3, buis: 2, fusain: 2.4, arbuste: 2.4, graminee: 2, laurier: 1.6, topiaire: 1.4, bambou: 1, lavande: 1.2 }, h: { haie: 3, haieBuis: 2, haieFleurie: 2, haieThuya: 1.5 } },
  nord: { a: { peuplier: 3, saule: 2.4, bouleau: 3, tilleul: 3, erable: 3, chene: 2, fruitier: 2, cerisier: 2, prunus: 1.5, platane: 1.4 }, b: { hortensia: 2.4, rosier: 2.6, fusain: 2.4, buis: 2, arbuste: 2.4, topiaire: 1.4, graminee: 1.8, fougere: 1 }, h: { haie: 2, haieBuis: 2, haieFleurie: 2, haieThuya: 2 } },
  ouest: { a: { chene: 4, magnolia: 3, fruitier: 3, erable: 2, saule: 1.6, pinParasol: 1.2, cedre: 1.6, tilleul: 1.6, bouleau: 1.4, cerisier: 1.6 }, b: { hortensia: 6, fougere: 3, genet: 2.4, rosier: 1.6, arbuste: 1.6, graminee: 1.6, laurier: 1.4 }, h: { haie: 2, haieFleurie: 3, haieBuis: 1.4, haieThuya: 1 } },
  est: { a: { tilleul: 3.4, erable: 3.4, epicea: 2.4, bouleau: 2.6, fruitier: 3, chene: 2, cerisier: 2.2, cedre: 1.6 }, b: { rosier: 2.6, arbuste: 2.6, hortensia: 1.6, fusain: 2, buis: 2, topiaire: 1.4, fougere: 1.6 }, h: { haie: 2, haieBuis: 2, haieThuya: 2.4, haieFleurie: 1.6 } },
  sud: { a: { pinParasol: 4, cypres: 4, olivier: 4, platane: 4, fruitier: 1.6, palmier: 1.2, magnolia: 1, chene: 1.2 }, b: { lavande: 6, laurier: 3, rosier: 1.6, buis: 1.6, agave: 1.4, graminee: 1.6, topiaire: 1 }, h: { haie: 2.4, haieBuis: 2.4, haieFleurie: 1.4 } },
  campagne: { a: { chene: 4, fruitier: 4, peuplier: 3.2, tilleul: 2, saule: 2, bouleau: 1.6, cerisier: 2, erable: 1.6 }, b: { arbuste: 3, rosier: 3, hortensia: 2, genet: 1.6, fougere: 2, lavande: 1, buis: 1.4 }, h: { haieFleurie: 4, haie: 2, haieThuya: 1 } },
  montagne: { a: { epicea: 7, bouleau: 4, erable: 3, fruitier: 1.6, tilleul: 1.4, cerisier: 1.2, chene: .8 }, b: { fougere: 4, genet: 2.4, arbuste: 2.6, rosier: 1.4, fusain: 1.4, graminee: 1.4 }, h: { haieThuya: 3, haie: 2, haieFleurie: 1.4 } },
  littoral: { a: { pinParasol: 6, palmier: 2.6, cypres: 1.8, olivier: 2.2, chene: 1.6, magnolia: 1.6, cerisier: .8 }, b: { graminee: 4, hortensia: 2.4, laurier: 2.4, lavande: 2.4, agave: 2, genet: 2, rosier: 1.4 }, h: { haie: 3, haieFleurie: 2, haieBuis: 1.4 } },
  ile: { a: { palmier: 7, pinParasol: 2.6, olivier: 2.6, magnolia: 2, cypres: 1.2, fruitier: 1.4 }, b: { agave: 4, laurier: 4, bambou: 2.6, graminee: 2.6, fougere: 1.4, arbuste: 2 }, h: { haieFleurie: 3, haie: 2.4 } },
};
const LIEUX = { campagne: ["campagne"], proximite: ["campagne", "nord", "ouest", "est"], montagne: ["montagne"], littoral: ["littoral"], ile: ["ile"], banlieue: ["plaine", "nord", "plaine", "sud"] }, PARTOUT = ["plaine", "plaine", "plaine", "nord", "ouest", "est", "sud", "sud"];
const QUARTIERS = {
  pavillons: { a: { fruitier: 2.4, cerisier: 2.2, prunus: 2, bouleau: 1.8, magnolia: 1.8, erable: 1.4, olivier: 1.6, palmier: 1.4, platane: .4, peuplier: .4, cedre: .5, mail: 0 }, b: { rosier: 1.6, hortensia: 1.6, bambou: 1.4 } },
  bourg: { a: { tilleul: 2, platane: 2.2, fruitier: 1.4, chene: 1.2, magnolia: 1.2, cypres: 1.3 }, b: { rosier: 1.8, buis: 1.6, topiaire: 1.4, lavande: 1.3, bambou: .3 } },
  centre: { a: { platane: 1.8, tilleul: 1.8, magnolia: 1.6, prunus: 1.6, erable: 1.4, cedre: 1.2, saule: .3, fruitier: .4, peuplier: .6 }, b: { buis: 1.8, topiaire: 1.8, graminee: 1.8, bambou: 1.8, fusain: 1.4, genet: .4, fougere: .6 } },
  parc: { a: { chene: 2.2, cedre: 2.6, erable: 1.8, bouleau: 1.6, saule: 1.6, tilleul: 1.4, epicea: 1.4, pinParasol: 1.4, fruitier: .4 }, b: { hortensia: 1.6, fougere: 1.8, graminee: 1.5, topiaire: 1.2 } },
  canal: { a: { saule: 5, peuplier: 4, platane: 2.6, cerisier: 1.4, bouleau: 1.2, chene: .6 }, b: { graminee: 1.8, rosier: 1.4, hortensia: 1.3 } },
};
// L'arbre des trottoirs : étroit ou taillé, à l'échelle dite. Il vient de la palette s'il s'y prête, sinon de ce que la ville a toujours taillé.
const RUES = { platane: ["mail", 1], tilleul: ["tilleul", .84], erable: ["erable", .84], cerisier: ["cerisier", .86], prunus: ["prunus", .86], magnolia: ["magnolia", 1], bouleau: ["bouleau", .84], palmier: ["palmier", .74], olivier: ["olivier", 1.05], pinParasol: ["pinParasol", .74], epicea: ["boule", 1], chene: ["boule", 1] }, TAILLE = { pavillons: "boule", bourg: "mail", centre: "boule", parc: "tilleul", canal: "mail" };
const FLEURS = [["#F4796B", "#FFCB47"], ["#B7A3E8", "#FFFFFF"], ["#F78FA7", "#FFFFFF"], ["#5B8DEF", "#FFE08A"], ["#FFCB47", "#FFFFFF"], ["#E5484D", "#F78FA7"]];

/* ---------- Le choix ---------- */
const h2 = (x, y, k = 0) => { const v = sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453; return v - floor(v); };
/** n clés tirées sans remise, les plus lourdes d'abord ; leur rang fait leur part de la ville : la première domine. */
const palette = (z, poids, n) => Object.entries(poids).filter((q) => q[1] > 0).map(([k, w]) => [k, z() ** (1 / w)]).sort((a, b) => b[1] - a[1]).slice(0, n).map((q) => q[0]);
const PART = [1, .72, .5, .36, .26, .2], pese = (p, q = {}) => Object.fromEntries(Object.entries(p).map(([k, w]) => [k, w * (q[k] ?? 1)]));
const tire = (l, u) => { let s = l.reduce((a, q) => a + q[1], 0) * u; for (const [k, w] of l) if ((s -= w) < 0) return k; return l[0]?.[0]; };

export const planter = (V, H) => {
  const z = rng(V.graine * 911 + 307), de = (l) => l[floor(z() * l.length)], R = H.rects, [XW, YN, XE, YS] = V.campus, Q = QUARTIERS[V.cle], climat = de(LIEUX[H.profil] || PARTOUT), C = CLIMATS[climat];
  const pa = pese(C.a, Q.a), la = palette(z, pa, 4 + floor(z() * 3)), lb = palette(z, pese(C.b, Q.b), 4 + floor(z() * 2)), lh = palette(z, C.h, 2);
  // Il faut toujours de quoi planter un petit jardin et, au bord d'un canal, un arbre d'eau.
  if (!la.some((k) => ARBRES[k].petit)) la[la.length - 1] = palette(z, Object.fromEntries(Object.entries(pa).filter(([k]) => ARBRES[k].petit)), 1)[0]; if (V.canal && C.a.saule && !la.includes("saule")) la[la.length - 1 - (ARBRES[la.at(-1)].petit ? 1 : 0)] = "saule";
  const rues = la.filter((k) => RUES[k]).map((k) => RUES[k]), al = [rues[0] || [TAILLE[V.cle], 1], rues[1] || [TAILLE[V.cle], 1]], bacs = climat === "sud" || climat === "littoral" ? ["bacOlivier", "bac", "bacHerbes"] : ["bac", "bac", "bacBuis", "bacHerbes"], bac = de(bacs), fl = de(FLEURS), bande = z() < .5, pied = V.cle === "centre" ? "grillePied" : "fosse";
  const F = { climat, arbres: la, arbustes: lb, haies: lh, rues: al.map((q) => q[0]), replis: ["boule"], saison: de(/^(ile|littoral|sud)$/.test(climat) ? ["printemps", "ete", "ete"] : ["printemps", "ete", "ete", "automne"]), fl }, dansR = (r, x, y, e) => x > r[0] - e && x < r[2] + e && y > r[1] - e && y < r[3] + e, dehors = (x, y) => x < XW || x > XE || y < YN || y > YS;
  /** Ce qui monte à h en (x, y) cacherait-il l'hôpital ? La même question que dans ville.js, avec la vraie hauteur. */
  const cache = (x, y, h) => R.some((q) => max(0, x - q[2] - 1, y - q[3] - 1) < min(h, x - q[0] + 1, y - q[1] + 1));
  const pres = (x, y) => { let d = 1e9; const va = (x0, y0, x1, y1) => { const a = max(x0 - x, 0, x - x1), b = max(y0 - y, 0, y - y1); if (a < d && b < d) d = min(d, hyp(a, b)); }; for (const b of V.batiments) va(b.x0, b.y0, b.x1, b.y1); for (const r of R) va(r[0], r[1], r[2], r[3]); return d; };
  const eaux = V.zones.filter((q) => q[0] === "eau"), berge = (x, y) => eaux.some((q) => dansR(q.slice(1), x, y, 30)), clos = (x, y) => R.some((r) => r[2] < x && r[1] < y && r[3] > y) && R.some((r) => r[0] > x && r[1] < y && r[3] > y);
  /** Un arbre : ses voisins sont souvent les mêmes que lui ; il tient dans la place libre et ne cache rien. */
  const arbre = (q) => {
    const d = pres(q.x, q.y), u = h2(floor(q.x / 74), floor(q.y / 74), V.graine), v = h2(q.x, q.y), eau = berge(q.x, q.y), s0 = q.s || 1, jardin = q.lieu === "jardin", va = (k, s) => { const e = ARBRES[k]; return d > e.r * s + 1.5 && !cache(q.x, q.y, e.h * s + 1); };
    const l = la.map((k, i) => [k, PART[i] * (ARBRES[k].eau ? (eau ? 5 : .25) : 1) * (jardin ? (ARBRES[k].petit ? 2 : .5) : q.lieu === "parc" && !ARBRES[k].petit ? 1.8 : 1)]).filter(([k]) => va(k, s0)); let k = l.length ? tire(l, v < .6 ? u : h2(q.x, q.y, 3)) : null;
    if (!k) { k = ["fruitier", "olivier", "magnolia"].find((n) => la.includes(n) && va(n, s0 * .8)) || tire(la.map((n, i) => [n, PART[i]]), u); q.jeune = 1; } else { const w = h2(q.x, q.y, 5); if (w < .1 && !ARBRES[k].petit) q.jeune = 1; else if (w > .9 && va(k, s0 * 1.2)) q.s = s0 * 1.2; }
    q.esp = k; if (q.jeune && cache(q.x, q.y, 27 * s0)) q.s = .6;
  };
  const arbuste = (q) => {
    const c = clos(q.x, q.y) && !dehors(q.x, q.y), d = pres(q.x, q.y), l = lb.map((k, i) => [k, PART[i] * (c && /fougere|bambou|hortensia|graminee/.test(k) ? 2 : 1) * (k === "bambou" ? .5 : 1)]).filter(([k]) => !cache(q.x, q.y, ARBUSTES[k].h * (q.s || 1) + 1) && d > (LARGE[k] || 5.6) * (q.s || 1)), v = h2(q.x, q.y, 7);
    q.esp = l.length ? tire(l, v < .65 ? h2(floor(q.x / 46), floor(q.y / 46), V.graine + 1) : h2(q.x, q.y, 9)) : "fougere";
  };
  // Un sentier se marche : ce qui tomberait dessus ne se plante pas.
  V.objets.splice(0, V.objets.length, ...V.objets.filter((q) => !/^(arbre|arbuste)$/.test(q.m) || !/^(sentier|allee)$/.test(V.type(q.x, q.y))));
  // Deux houppiers se frôlent, ils ne se confondent pas ; un feuillage ne traverse ni un toit d'abri, ni une lanterne, ni un mur : on prend plus jeune, sinon rien.
  const mis = [], HAUTS = { abribus: 19, lampeB: 1.5, lampe: 2.5, feu: 2, gloriette: 17, totem: 8, abrivelo: 18, drapeau: 7, peniche: 9, balancoire: 8 }, hauts = V.objets.filter((q) => HAUTS[q.m]).map((o) => ({ x: o.x, y: o.y, c: cos(o.h || 0), d: sin(o.h || 0), w: HAUTS[o.m] })), couvert = (q) => (q.jeune ? 4.6 : ARBRES[q.esp].r) * (q.s || 1);
  const serre = (q) => { const r = couvert(q); return mis.some((m) => { const e = (m[2] + r) * .8, X = m[0] - q.x, Y = m[1] - q.y; return abs(X) < e && abs(Y) < e && hyp(X, Y) < e; }) || hauts.some(({ x, y, c, d, w }) => { const X = x - q.x, Y = y - q.y, l = c * X + d * Y, t = c * Y - d * X; return max(abs(X), abs(Y)) < r + 1.5 * w && hyp(max(0, abs(l) - w), max(0, abs(t) - (w > 6 ? 6 : w))) < r * .92; }); };
  const place = (q, sur) => { if (serre(q)) { if (!sur && q.lieu !== "jardin") return false; if (!q.jeune) { q.jeune = 1; q.s = min(q.s || 1, 1); } if (serre(q)) { if (!sur) return false; q.s = (q.s || 1) * .8; } } mis.push([q.x, q.y, couvert(q)]); return true; };
  const plus = [], ajoute = (m, x, y, h, o) => plus.push({ m, x, y, h, z: null, r: h2(x, y, 11), ...o }), haieV = de(lh), couleur = {};
  for (const q of V.objets) {
    q.u = h2(q.x, q.y, 13);
    if (q.m === "arbre" && q.s < .56) { q.m = "arbuste"; q.s = .62; delete q.arbre; }      // le carré de terre devant une maison de rang : un arbuste, pas un arbre nain
    if (q.m === "arbre") { arbre(q); if (!place(q)) q.m = null; }
    else if (q.m === "arbreRue") {      // sur un trottoir, l'espèce de la rue ; ailleurs, sur le parvis ou un îlot de parking, une petite
      const rue = q.arbre, [k, s] = rue ? al[V.rues.some((r) => r.ax === "x" && abs(q.y - r.c) < 42) ? 0 : 1] : [la.find((k) => ARBRES[k].petit && k !== "palmier") || "boule", .82]; q.esp = k; q.s = (rue ? .94 + .1 * q.u : 1) * s; if (rue || q.pied) ajoute(pied, q.x, q.y, 0, { z: q.z, c0: "#7CC68D", c2: fl[0], ombre: false }); if (cache(q.x, q.y, ARBRES[k].h * q.s + 1)) { q.jeune = 1; q.s = .7; } place(q, true);
    } else if (q.m === "arbuste") arbuste(q);
    else if (q.m === "haie") { q.esp = dehors(q.x, q.y) ? (h2(floor(q.x / 90), floor(q.y / 90), 5) < .6 ? lh[0] : lh[1] || lh[0]) : haieV; q.m = q.esp; q.u = couleur[q.esp] ??= z(); }
    else if (q.m === "bac") { q.m = bac; q.c0 = ARBUSTES.buis.c[0]; }
    else if (q.m === "potager") { if (q.u < .5) q.m = "potagerB"; }
    else if (q.m === "fleurs") q.c2 = fl[q.u < .6 ? 0 : 1];
    else if (q.m === "massif") { q.c2 = fl[q.u < .6 ? 0 : 1]; if (bande && q.seul) { q.m = "massifB"; q.c0 = "#74B96C"; q.c1 = fl[1]; } }
  }
  V.objets.splice(0, V.objets.length, ...V.objets.filter((q) => q.m));
  // La prairie fleurie, par plaques, là où l'herbe de l'hôpital est vide.
  const pris = V.objets.map((q) => [q.x, q.y, /^(arbuste|fleurs|herbes)$/.test(q.m) ? 7 : 12]), herbe = (x, y) => [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].every(([a, b]) => V.type(x + a, y + b) === "herbe"); let np = 0;
  for (let y = YN + 16; y < YS - 14; y += 19) for (let x = XW + 16; x < XE - 14; x += 19) { const X = x + 5 * h2(x, y, 1), Y = y + 5 * h2(x, y, 2); if (np < 26 && .5 + .5 * sin(X * .021 + V.graine) * cos(Y * .027 - V.graine) > .62 && herbe(X, Y) && pres(X, Y) > 18 && !pris.some((p) => abs(p[0] - X) < p[2] && abs(p[1] - Y) < p[2] && hyp(p[0] - X, p[1] - Y) < p[2])) { np++; ajoute("prairie", X, Y, 6 * h2(x, y), { s: .85 + .3 * h2(x, y, 4), esp: "prairie", ombre: false }); } }
  // Les roseaux : au fond des étangs, contre la berge ; dans le canal, quelques touffes.
  for (const [, a, b, c, d] of eaux) { const can = V.canal && b < V.canal.y0 + 1, n = can ? floor((c - a) / 90) : 5; for (let i = 0; i < n; i++) { const t = (i + .25 + .5 * h2(i, a)) / n, [x, y] = can ? [a + (c - a) * t, b + 5] : i % 3 !== 2 ? [a + 14 + (c - a - 28) * t, i === 4 ? d - 4 : b + 4] : [a + 4, b + 14 + (d - b - 28) * t]; if (V.type(x, y) === "eau") ajoute("roseaux", x, y, 6 * h2(x, y), { z: -2.4, zs: -2.3, s: .8 + .3 * h2(x, y, 2), esp: "roseaux" }); } }
  // Sur les murs : le lierre d'un pignon aveugle, la glycine d'une façade qui nous regarde.
  for (const b of V.batiments) if (b.nom === "rang" && h2(b.x0, b.y0) < .7) { const X = b.x1 - b.x0 > b.y1 - b.y0, t = 14 * h2(b.x0, b.y0, 2) - 7; if (V.batiments.some((o) => o !== b && (X ? o.x0 > b.x1 - 1 && o.x0 < b.x1 + 14 && o.y1 > b.y0 && o.y0 < b.y1 : o.y0 > b.y1 - 1 && o.y0 < b.y1 + 14 && o.x1 > b.x0 && o.x0 < b.x1))) continue; X ? ajoute("lierre", b.x1 - .4, (b.y0 + b.y1) / 2 + t * .8, -PI / 2, { z: 1.2, esp: "lierre" }) : ajoute("lierre", (b.x0 + b.x1) / 2 + t * .8, b.y1 - .4, 0, { z: 1.2, esp: "lierre" }); }
  if (climat !== "montagne") for (const q of V.objets) if (q.m === "maisonB" && (abs(q.h) < .01 || abs(q.h + PI / 2) < .01) && q.u < .5) ajoute("glycine", q.x - sin(q.h) * 17, q.y + cos(q.h) * 17, q.h, { z: 1.2, esp: "glycine" });
  V.objets.push(...plus);
  // Le patio, dans l'hôpital : son arbre et ses massifs changent d'une maison à l'autre. Il reste petit, on voit par-dessus.
  const PATIO = { sud: ["olivier", "magnolia"], littoral: ["olivier", "palmier", "magnolia"], ile: ["palmier", "magnolia"], montagne: ["bouleau", "cerisier"] }[climat] || ["cerisier", "magnolia", "erable", "bouleau", "prunus"];
  V.cour = H.trees.map((q) => { const k = de(PATIO), b = de(lb.filter((n) => ARBUSTES[n].h < 11)) || "buis", u = z(); return q.m === "bush" ? { m: "arbuste", esp: b, x: q.x, y: q.y, z: q.z, zs: q.z + .08, h: 6 * u, u, r: u, s: 4.6 / ARBUSTES[b].h } : { m: "arbre", esp: k, x: q.x, y: q.y, z: q.z, zs: q.z + .08, h: 6 * u, u, r: u, s: 21 / ARBRES[k].h }; });
  V.flore = F; return V;
};

/* ---------- La saison ----------
   Celle de la garde quand elle en a une (textes.js) ; sinon celle que la ville a tirée. */
const DITE = { chaud: "ete", froid: "hiver" }, DOUX = { rentree: "automne", champignons: "automne" }, PRE = { printemps: ["#E5605A", "#6F8FE8"], ete: ["#FFD35C", "#8E7BD6"], automne: ["#D9A45E", "#C98A9A"], hiver: ["#C9B48A", "#B8A884"] };
export const saisonDe = (V, decor) => DITE[SAISON[decor]] || (SAISON[decor] === "doux" ? DOUX[decor] || "printemps" : V.flore.saison);
const RIEN = "#000000";      // hors floraison : gl.js ne dessine pas les fleurs de cette teinte
const NUS = { nu: 38, nuHaut: 42.3, nuPleureur: 28.4 }, melange = (a, b, k) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("");
export const enSaison = (V, decor = "") => {
  const s = saisonDe(V, decor), chutes = [], un = (l, u) => l[floor(u * 997) % l.length];
  /** Les trois teintes d'une plante : feuillage, écorce (ou cœur des fleurs), fleurs. */
  const teintes = (e, u) => { let c = un(s === "printemps" && e.p || s === "automne" && e.a || s === "hiver" && e.v || e.c, u); if (s === "printemps" && !e.p && e.a) c = melange(c, "#D2F08C", .28); if (s === "automne" && e.a && !e.v && u % .1 < .022) c = melange(e.c[0], e.a[0], .4); const f = e.f?.[s] && un(e.f[s], floor(u * 31) / 31); return { c0: c, c1: e.e || (!f ? RIEN : s === "hiver" ? melange(f, "#8A6A4C", .4) : /^#FF[C-F]/.test(f) && parseInt(f.slice(5), 16) < 160 ? "#F0913C" : "#FFD35C"), c2: f || RIEN }; };
  const objets = [...V.objets, ...V.cour].map((q) => {
    if (s === "hiver" && (q.m === "fleurs" || q.m === "prairie")) return { ...q, m: "herbes", s: (q.s || 1) * (q.m === "prairie" ? 1.9 : 1.2), c0: "#A9BE84" };      // l'hiver, il ne reste que l'herbe
    if (!q.esp) return q; const k = q.esp;
    if (k === "prairie") return { ...q, c0: s === "ete" ? "#A9C76B" : "#9CCB74", c1: PRE[s][1], c2: PRE[s][0] };
    if (k === "roseaux") return { ...q, c0: s === "hiver" ? "#CDB67C" : s === "automne" ? "#C4B565" : "#93B964" };
    if (k === "lierre") return { ...q, c0: s === "automne" && q.u < .5 ? "#C9573F" : s === "printemps" ? "#7DBE6C" : "#559C66" };
    if (k === "glycine") return { ...q, ...(s === "hiver" ? { c0: "#A09078", c2: RIEN } : { c0: s === "automne" ? "#D9B94F" : "#86C06E", c2: s === "printemps" ? "#B79BEA" : RIEN }) };
    if (HAIES[k]) return { ...q, ...teintes(HAIES[k], q.u) }; if (ARBUSTES[k]) return { ...q, m: k, ...teintes(ARBUSTES[k], q.u) };
    const e = ARBRES[k], t = teintes(e, q.u), g = q.s || 1; if (s === "hiver" && e.nu) { const h = (q.jeune ? 24 : e.h) * g; return { ...q, m: e.nu, ...t, c2: melange(e.e, "#C9B49E", .4), s: h / NUS[e.nu] }; }
    if ((s === "printemps" && /^(cerisier|prunus|fruitier)$/.test(k)) || (s === "automne" && e.a)) chutes.push([q.x, q.y, t.c0]);
    return { ...q, m: q.jeune ? "jeune" : e.m || k, ...t };
  });
  return { ...V, objets, saison: s, chutes };
};
